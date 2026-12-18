"use client";

import { useEffect, useState } from "react";
import { ATTEMPT_POINTS } from "@/lib/constants";
import { Panel } from "@/components/cartoon/Panel";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { cn } from "@/lib/utils";
import { AvatarBadge } from "@/components/game/AvatarBadge";
import { IconCheck, IconX } from "@/components/pixel/icons";
import { fetchPreview, sendAction } from "@/lib/gameClient";
import type { GameAction, RoomStateResponse } from "@/lib/game/types";

// Self-host controller (PRD §9 Self Host flow): the selected player's phone
// previews questions, displays them, and judges spoken answers.
export function HostController({
  code,
  state,
  playerToken,
  demoPreview,
}: {
  code: string;
  state: RoomStateResponse;
  playerToken?: string;
  /** tutorial demo: show this instead of fetching the real preview */
  demoPreview?: { index: number; text: string; answer: string };
}) {
  const session = state.session!;
  const [preview, setPreview] = useState<{ index: number; text: string; answer: string } | null>(demoPreview ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (demoPreview) return;
    if (session.state === "QUESTION_PREVIEW" || session.state === "BUZZ_OPEN" || session.state === "PLAYER_BUZZED") {
      fetchPreview(code, playerToken)
        .then((p) => {
          if (!cancelled) setPreview(p);
        })
        .catch((err) => {
          if (!cancelled) setError((err as Error).message);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [code, playerToken, session.state, session.questionIndex, demoPreview]);

  async function act(action: GameAction) {
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, action, playerToken, session.phaseId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const buzzer = state.players.find((p) => p.id === session.payload.buzz?.playerId);
  const live = session.state === "QUESTION_PREVIEW" || session.state === "BUZZ_OPEN" || session.state === "PLAYER_BUZZED";
  const skipLabel =
    session.state === "QUESTION_PREVIEW" ? "Skip question" : session.state === "BUZZ_OPEN" ? "Nobody knows · reveal" : "Reveal answer";

  return (
    <div className="flex w-full flex-col gap-5">
      {/* the host's cue card: only they can see the answer */}
      <Panel tape className="w-full px-5 pb-5 pt-7 md:px-8 md:pb-7 md:pt-9">
        <div className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-score text-xs uppercase tracking-[0.2em] md:text-sm" style={{ color: "var(--p-mustard-4)" }}>
            You&apos;re the host
          </span>
          <span className="font-score text-right text-xs uppercase tracking-[0.2em] md:text-sm" style={{ color: "var(--ink-label)" }}>
            Question {session.questionIndex + 1} / {session.questionCount}
          </span>
        </div>
        {live && preview?.index === session.questionIndex ? (
          <>
            <p className="font-display mt-4 text-pretty text-2xl leading-tight md:text-4xl" style={{ color: "var(--ink)" }}>
              {preview.text}
            </p>
            <div
              className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 md:px-4 md:py-3"
              style={{ background: "var(--p-mustard-2)", color: "var(--p-ink-5)" }}
            >
              <span className="font-score text-xs uppercase tracking-[0.2em] md:text-sm">Answer</span>
              <span className="font-display text-xl leading-tight md:text-3xl">{preview.answer}</span>
            </div>
          </>
        ) : (
          <p className="font-hand mt-4 text-xl md:text-2xl" style={{ color: "var(--ink-body)" }}>
            {live ? "Loading the question…" : "Eyes on the big screen."}
          </p>
        )}
      </Panel>

      {error && (
        <p role="alert" className="font-hand text-center text-lg" style={{ color: "var(--coral)" }}>
          {error}
        </p>
      )}

      {session.state === "BUZZ_OPEN" && (
        <p className="px-blink font-hand text-center text-xl md:text-2xl">Buzzing is open, waiting…</p>
      )}

      {session.state === "PLAYER_BUZZED" && buzzer && (
        <div
          className="nameplate px-pop flex items-center justify-center gap-3 p-4"
          style={{ "--frame": "var(--p-mustard-3)" } as React.CSSProperties}
        >
          <AvatarBadge avatarId={buzzer.avatarId} expression="buzzed" />
          <div>
            <p className="font-display text-lg md:text-2xl">{buzzer.username} is answering</p>
            {session.payload.buzz && (
              <p className="font-score text-xs uppercase" style={{ color: "var(--cream-muted)" }}>
                Try {session.payload.buzz.attempt} · {ATTEMPT_POINTS[session.payload.buzz.attempt - 1]} pts
              </p>
            )}
          </div>
        </div>
      )}

      {session.state === "PLAYER_BUZZED" && buzzer && (
        <div className="grid grid-cols-2 gap-3">
          <RoughButton
            className="gap-2 py-4 text-xl md:text-2xl"
            color="var(--p-leaf-3)"
            disabled={busy}
            onClick={() => act({ type: "MARK_CORRECT" })}
          >
            <IconCheck size={32} /> Correct
          </RoughButton>
          <RoughButton
            className="gap-2 py-4 text-xl md:text-2xl"
            color="var(--tomato)"
            textColor="var(--cream)"
            disabled={busy}
            onClick={() => act({ type: "MARK_INCORRECT" })}
          >
            <IconX size={32} /> Wrong
          </RoughButton>
        </div>
      )}

      {live && (
        <div className={cn("grid gap-3", session.state === "QUESTION_PREVIEW" && "md:grid-cols-[2fr_1fr]")}>
          {session.state === "QUESTION_PREVIEW" && (
            <RoughButton className="py-4 text-xl md:text-2xl" disabled={busy || preview?.index !== session.questionIndex} onClick={() => act({ type: "DISPLAY_QUESTION" })}>
              Display question
            </RoughButton>
          )}
          <RoughButton
            className="py-3 text-base md:text-lg"
            color="var(--p-ink-3)"
            textColor="var(--cream)"
            disabled={busy}
            onClick={() => act({ type: "SKIP_QUESTION" })}
          >
            {skipLabel}
          </RoughButton>
        </div>
      )}

      {/* Between questions the main screen advances itself, the host just
          sees a greyed-out countdown until the next question is ready. */}
      {(session.state === "SHOW_ANSWER" || session.state === "SCOREBOARD") && (
        <AutoAdvanceWait
          key={session.state}
          state={session.state}
          isLast={session.questionIndex + 1 >= session.questionCount}
        />
      )}
    </div>
  );
}

function AutoAdvanceWait({ state, isLast }: { state: "SHOW_ANSWER" | "SCOREBOARD"; isLast: boolean }) {
  const total = state === "SHOW_ANSWER" ? 6 : 4;
  const [secondsLeft, setSecondsLeft] = useState(total);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [state, total]);

  return (
    <RoughButton className="py-4 text-xl md:text-2xl" color="var(--p-ink-3)" textColor="var(--cream-muted)" disabled>
      {isLast
        ? "Final results coming up…"
        : state === "SHOW_ANSWER"
          ? `Scores in ${secondsLeft}…`
          : `Next question in ${secondsLeft}…`}
    </RoughButton>
  );
}
