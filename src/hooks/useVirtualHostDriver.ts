"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ackHostLine, fetchHostLine, fetchRoomState, sendAction, type HostLine } from "@/lib/gameClient";
import type { GameAction, RoomStateResponse } from "@/lib/game/types";
import { phaseTimer } from "@/lib/game/phaseTimer";
import { isOptionalMoment, type HostStyle } from "@/lib/ai/hostRules";
import { deriveCue } from "@/lib/ai/hostCues";

// An optional joke that isn't ready this long after its cue starts is dropped,
// never queued behind the game.
const OPTIONAL_BUDGET_MS = 5000;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// VirtualHostController (PRD §11): in AI-hosted games the room owner's main
// screen is the controller. It reacts to official state changes by speaking
// host lines (voice via ElevenLabs when configured, captions always) and then
// dispatching the next game action. The server still validates every action,
// so a stalled or refreshed screen just picks up where the state machine is.

export function useVirtualHostDriver(
  code: string,
  state: RoomStateResponse | null,
  enabled: boolean,
  opts: { voiceMuted?: boolean; style?: HostStyle } = {}
) {
  const [caption, setCaption] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [stallBreaker, setStallBreaker] = useState(0);
  const runningRef = useRef(false);
  const doneKeys = useRef(new Set<string>());
  const skipRef = useRef<(() => void) | null>(null);
  const reading = useRef<AbortController | null>(null);
  const answerTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  // set when a player buzzes while the host is mid-sentence; consumed once
  const interruptedRef = useRef(false);
  // the phase on screen right now: a line fetched for an older phase is dropped
  const latestPhase = useRef<string | undefined>(undefined);
  const prefs = useRef(opts);
  useEffect(() => {
    latestPhase.current = state?.session?.phaseId;
    prefs.current = opts;
  });

  const [failed, setFailed] = useState<{ phase: string; action: GameAction } | null>(null);
  const advance = useCallback(async (phase: string, action: GameAction) => {
    // A response may be lost after the server commits. Recheck before retrying,
    // and send the original phase on every attempt, even across two host tabs.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (attempt) {
          await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
          if ((await fetchRoomState(code)).session?.phaseId !== phase) return;
        }
        await sendAction(code, action, undefined, phase);
        return;
      } catch {
        if (attempt === 2) setFailed({ phase, action });
      }
    }
  }, [code]);

  const playClip = useCallback((audioUrl: string | null, text: string) => {
    return new Promise<void>((resolve) => {
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(watchdog);
        skipRef.current = null;
        resolve();
      };
      if (audioUrl) {
        const audio = new Audio(audioUrl);
        skipRef.current = () => {
          audio.pause();
          finish();
        };
        watchdog = setTimeout(() => { audio.pause(); finish(); }, 20000);
        audio.onended = finish;
        audio.onerror = finish;
        void audio.play().catch(() => {
          // autoplay blocked: fall back to caption-timed display
          const ms = Math.min(Math.max(text.length * 55, 1500), 6000);
          setTimeout(finish, ms);
        });
      } else {
        const ms = Math.min(Math.max(text.length * 55, 1500), 6000);
        const timer = setTimeout(finish, ms);
        skipRef.current = () => {
          clearTimeout(timer);
          finish();
        };
      }
    });
  }, []);

  // A fast room may finish voting before the host finishes reading. Cancel
  // that question's pending text or clip so the reveal can start immediately.
  useEffect(() => {
    if (!enabled || !["WYR_CHOOSING", "COLLECTING", "VOTING"].includes(state?.session?.state ?? "")) return;
    const controller = new AbortController();
    reading.current = controller;
    return () => {
      controller.abort();
      reading.current = null;
      skipRef.current?.();
    };
  }, [enabled, state?.session?.state, state?.session?.phaseId]);

  useEffect(() => {
    if (!enabled || !state?.session?.phaseId) return;
    const phase = state.session.phaseId;
    // The scoring engines claim REVEAL before writing its final payload.
    const { gameType, payload, state: stage } = state.session;
    if ((stage === "REVEAL" || stage === "HOL_REVEAL") &&
        !Object.hasOwn(payload, `${gameType}Reveal`)) return;
    const cue = deriveCue(state, interruptedRef.current);
    if (!cue || runningRef.current || doneKeys.current.has(cue.key)) return;
    // Consume the interrupted flag after it has shaped the cue
    if (interruptedRef.current) interruptedRef.current = false;
    doneKeys.current.add(cue.key);
    runningRef.current = true;
    setSpeaking(true);

    const signal = reading.current?.signal;
    const stale = () => Boolean(signal?.aborted) || latestPhase.current !== phase;
    void (async () => {
      try {
        // Commentary off: optional banter isn't even requested.
        const items = cue.moments
          .map((item) => (typeof item === "string" ? { moment: item } : item))
          .filter((item) => !(prefs.current.style === "off" && isOptionalMoment(item.moment)));
        // Fetch every line of the cue at once (voice included), play in order.
        const lines = items.map((item): Promise<HostLine | null> => {
          const request = fetchHostLine(
            code,
            item.moment,
            { phaseId: phase, statementId: item.statementId, voice: !prefs.current.voiceMuted },
            signal
          ).catch(() => null); // a failed line must never stall the game
          return isOptionalMoment(item.moment) ? Promise.race([request, sleep(OPTIONAL_BUDGET_MS).then(() => null)]) : request;
        });
        for (const [i, item] of items.entries()) {
          if (stale()) break;
          if (item.preDelayMs) {
            setCaption(null);
            await sleep(item.preDelayMs);
          }
          const line = await lines[i];
          if (stale()) break;
          if (!line?.text) continue;
          setCaption(line.text);
          if (line.key) ackHostLine(code, line.key);
          await playClip(prefs.current.voiceMuted ? null : line.audioUrl, line.text);
        }
        if (cue.pauseMs) await new Promise((r) => setTimeout(r, cue.pauseMs));
        if (cue.action) {
          await advance(phase, cue.action);
        }
      } finally {
        setCaption(null);
        setSpeaking(false);
        runningRef.current = false;
        // Trigger a re-check in case state changed while this cue was running
        // (e.g. a buzz came in mid-read and is waiting to be processed).
        setStallBreaker((s) => s + 1);
      }
    })();
  }, [enabled, state, code, playClip, stallBreaker, advance]);

  // When a player buzzes while the host is still talking, stop the audio and
  // flag the interruption so the next cue fires buzz_interrupted instead.
  // Steals (attempt > 1) are NOT interruptions: the host is announcing a wrong
  // answer, and the queued player just became active — don't cut that off.
  useEffect(() => {
    if (!enabled || state?.session?.state !== "PLAYER_BUZZED") return;
    if (!runningRef.current) return;
    if ((state.session?.payload.buzz?.attempt ?? 1) > 1) return;
    interruptedRef.current = true;
    skipRef.current?.();
  }, [enabled, state?.session?.state, state?.session?.payload.buzz?.attempt]);

  // Safety nets so an idle player can't stall the game: every timed phase
  // moves on when its on-screen clock (phaseTimer) runs out, a buzzed player
  // who never answers gets skipped, and a TTAL vote closes once everyone's in.
  // Deadlines come from the phase's openedAt, so refetches never restart them;
  // the host never gets cut off mid-line (it waits for the line to finish).
  useEffect(() => {
    if (answerTimeout.current) {
      clearTimeout(answerTimeout.current);
      answerTimeout.current = null;
    }
    if (!enabled || !state?.session) return;
    const session = state.session;
    const phase = session.phaseId;
    if (!phase || failed?.phase === phase) return;
    const fire = (action: GameAction, delayMs: number) => {
      answerTimeout.current = setTimeout(() => {
        if (runningRef.current && session.state !== "WYR_CHOOSING" && session.gameType !== "ttal") return; // re-armed when speech ends
        void advance(phase, action);
      }, Math.max(delayMs, 500));
    };

    const timer = phaseTimer(session);
    if (timer?.onExpire) {
      const deadline = new Date(timer.openedAt).getTime() + timer.seconds * 1000 - (timer.usedMs ?? 0);
      const allIn = session.state === "VOTING" && state.ttal && state.ttal.votesIn >= state.ttal.votersNeeded;
      const remaining = deadline - Date.now();
      fire(timer.onExpire, allIn && !runningRef.current ? Math.min(1500, remaining) : remaining);
    }
    return () => {
      if (answerTimeout.current) clearTimeout(answerTimeout.current);
    };
  }, [enabled, code, state, speaking, advance, failed]);

  const skip = useCallback(() => skipRef.current?.(), []);

  const retry = failed && failed.phase === state?.session?.phaseId ? () => {
    setFailed(null);
    void advance(failed.phase, failed.action);
  } : null;
  return { caption, skip, speaking, retry };
}
