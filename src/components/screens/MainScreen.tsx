"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TriviaReview } from "./TriviaReview";
import { IconX } from "@/components/pixel/icons";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, MotionConfig, useIsPresent } from "framer-motion";
import { useRoomState } from "@/hooks/useRoomState";
import { useVirtualHostDriver } from "@/hooks/useVirtualHostDriver";
import { CaptionBar } from "@/components/game/CaptionBar";
import { TutorialPlayer } from "@/components/tutorial/TutorialPlayer";
import { getTutorial } from "@/lib/tutorials";
import { sendAction, setHostPrefs } from "@/lib/gameClient";
import { HOST_STYLES, type HostStyle } from "@/lib/ai/hostRules";
import { Scoreboard, finalPlayersAndScores, rankPlayers } from "@/components/game/Scoreboard";
import { Podium } from "@/components/game/Podium";
import { Confetti } from "@/components/game/Confetti";
import {
  TtalCollectingView,
  TtalRevealView,
  TtalVotingView,
} from "@/components/screens/TtalMainViews";
import { WyrChoosingView, WyrRevealView } from "@/components/screens/WyrViews";
import { MltRevealView, MltVotingView } from "@/components/screens/MltViews";
import { HolRevealView, HolVotingView } from "@/components/screens/HolViews";
import { GtpAnsweringView, GtpGuessingView, GtpRevealView } from "@/components/screens/GtpViews";
import { TankInvestingView, TankPitchingView, TankRevealView } from "@/components/screens/TankViews";
import { CharadesActingView, CharadesRevealView } from "@/components/screens/CharadesViews";
import { NumGuessingView, NumRevealView, NumSubmittingView } from "@/components/screens/NumViews";
import { TEAM_META, TeamTotalsBar } from "@/components/game/TeamTotals";
import { Panel, RoundBanner, TapedLabel } from "@/components/cartoon/Panel";
import { StampPop } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Mascot, type MascotExpression } from "@/components/cartoon/Mascot";
import { PlayerStand } from "@/components/cartoon/PlayerStand";
import { ATTEMPT_POINTS } from "@/lib/constants";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { timerMsLeft } from "@/lib/game/phaseTimer";
import { Burst, ScribbleUnderline } from "@/components/cartoon/Doodles";
import { PixelBackdrop, type BackdropScene } from "@/components/pixel/backdrops/PixelBackdrop";
import { PixelSprite } from "@/components/pixel/PixelSprite";
import { FxLayer, PixelCounter, ScreenTransition, aboveHead, afterimage, atFeet, flash, fx, hitStop, shake } from "@/components/pixel/fx";
import { cn } from "@/lib/utils";
import {
  duckMusic,
  getMusicVolume,
  pauseMusic,
  playSfx,
  preloadSfx,
  setMusicVolume,
  startMusic,
  stopMusic,
} from "@/lib/sfx";
import type { GameAction, RoomStateResponse } from "@/lib/game/types";

// 4-step easing: phase swaps pop in frames, never tween (ScreenTransition does the wipe)
const STEP4 = (t: number) => Math.floor(t * 4) / 4;

// Each game's question/prompt phase: it pops in with its timer (stepped
// overshoot) instead of the pixel wipe. Reveals and between-round screens wipe.
const QUESTION_PHASES = new Set<string>([
  "BUZZ_OPEN", "COLLECTING", "VOTING", "WYR_CHOOSING", "MLT_VOTING", "HOL_VOTING", "GTP_ANSWERING",
  "GTP_GUESSING", "TANK_PITCHING", "TANK_INVESTING", "CHARADES_ACTING", "NUM_SUBMITTING", "NUM_GUESSING",
]);

const GAME_TITLES: Record<string, string> = {
  buzz_trivia: "Fact Frenzy",
  ttal: "Two Truths & a Lie",
  wyr: "Would You Rather",
  mlt: "Most Likely To",
  hol: "Higher or Lower",
  gtp: "Guess the Player",
  tank: "Shark Tank",
  charades: "Charades",
  num: "Number Crunch",
};

// Keep an escape hatch on the owner's screen when a phone goes offline.
function recoveryAction(s: NonNullable<RoomStateResponse["session"]>, progress: RoomStateResponse["ttal"]): { label: string; action: GameAction } | null {
  switch (s.state) {
    case "COLLECTING": return { label: "Finish writing", action: { type: "FORCE_COLLECT_DONE" } };
    case "GTP_ANSWERING": return { label: "Finish writing", action: { type: "REVEAL_ROUND" } };
    case "REVEAL": return s.gameType === "ttal" && s.hostMode === "self"
      ? { label: progress?.next === "final" ? "Final results" : "Show scores", action: { type: "SHOW_SCOREBOARD" } } : null;
    case "WYR_CHOOSING": return s.hostMode === "virtual" ? { label: "Reveal now", action: { type: "REVEAL_ROUND" } } : null;
    case "VOTING": return { label: "Close voting", action: { type: "REVEAL_ROUND" } };
    case "QUESTION_PREVIEW": return s.hostMode === "self" ? { label: "Show question", action: { type: "DISPLAY_QUESTION" } } : null;
    // no Skip question here: buzz phases time out (virtual) or the host's phone skips (self)
    case "SHOW_ANSWER": return s.hostMode === "self" ? { label: "Show scores", action: { type: "SHOW_SCOREBOARD" } } : null;
    case "SCOREBOARD": return s.gameType === "ttal" && s.hostMode === "self"
      ? { label: progress?.next === "player" ? "Next player" : progress?.next === "final" ? "Final results" : "Next round", action: { type: "NEXT_ROUND" } }
      : s.gameType === "buzz_trivia" && s.hostMode === "self"
      ? { label: "Next question", action: { type: "NEXT_QUESTION" } } : null;
    default: return null;
  }
}

export function MainScreen({ code, isOwner }: { code: string; isOwner: boolean }) {
  const { state, gone, error } = useRoomState(code);
  const phaseId = state?.session?.phaseId;
  const [actionError, setActionError] = useState<string | null>(null);
  // how-to-play demo runs on this screen between "Start the show!" and round 1
  const [inTutorial, setInTutorial] = useState(false);
  // leave the tutorial once the game has really started (or the start failed)
  // (adjusting state during render, React's pattern for state derived from props)
  if (inTutorial && (state?.session?.state !== "LOBBY" || actionError)) setInTutorial(false);
  const isVirtual = state?.session?.hostMode === "virtual";
  // Virtual Host controls on the TV: voice mute (per browser, separate from
  // music and commentary) and the commentary level (saved to the room)
  const [voiceMuted, setVoiceMuted] = useState(readVoiceMuted);
  const [styleOverride, setStyleOverride] = useState<HostStyle | null>(null);
  const hostStyle = styleOverride ?? state?.session?.hostStyle ?? "friendly";
  const { caption, moment, skip, retry } = useVirtualHostDriver(code, state, isOwner && isVirtual, {
    voiceMuted,
    style: hostStyle,
    // TTAL / WYR lobbies use the bottom of the stage, so he stays off them
    lobbyBanter: !inTutorial && !["ttal", "wyr"].includes(state?.session?.gameType ?? ""),
  });

  const act = useCallback(
    async (action: GameAction) => {
      setActionError(null);
      try {
        await sendAction(code, action, undefined, phaseId);
      } catch (err) {
        setActionError((err as Error).message);
      }
    },
    [code, phaseId]
  );

  // Manual votes are untimed. Writing has a deadline in both modes.
  const opened = state?.session?.payload.collectingOpenedAt;
  const seconds = state?.session?.settings.collectingSeconds;
  useEffect(() => {
    if (!isOwner || isVirtual || !opened || !seconds) return;
    const id = setTimeout(() => void act({ type: "FORCE_COLLECT_DONE" }), Date.parse(opened) + seconds * 1000 - Date.now());
    return () => clearTimeout(id);
  }, [isOwner, isVirtual, opened, seconds, act]);

  // Self-hosted trivia paces itself between questions: after the answer is
  // revealed, this screen automatically shows the scoreboard and then returns
  // to "waiting for host", no taps needed (the server still validates each
  // step). Deps are logical state only, so realtime refetches don't reset the
  // timers. Virtual mode is driven by useVirtualHostDriver instead.
  const sessState = state?.session?.state;
  const sessQ = state?.session?.questionIndex ?? -1;
  const sessGame = state?.session?.gameType;
  const sessHostMode = state?.session?.hostMode;
  useEffect(() => {
    if (!isOwner || sessGame !== "buzz_trivia" || sessHostMode !== "self") return;
    let delay: number;
    let action: GameAction;
    if (sessState === "SHOW_ANSWER") {
      delay = 6000;
      action = { type: "SHOW_SCOREBOARD" };
    } else if (sessState === "SCOREBOARD") {
      delay = 4000;
      action = { type: "NEXT_QUESTION" };
    } else {
      return;
    }
    const timer = setTimeout(() => void act(action), delay);
    return () => clearTimeout(timer);
  }, [isOwner, sessState, sessQ, sessGame, sessHostMode, act]);

  // background music per phase, lobby track, in-game loop, end-screen track -
  // ducked under the AI host's voice
  const musicTrack: "lobby" | "game" | "end" | null = !sessState || state?.session?.payload.endedByHost
    ? null
    : sessState === "LOBBY"
      ? "lobby"
      : sessState === "GAME_OVER"
        ? "end"
        : "game";
  useEffect(() => {
    if (!musicTrack) {
      stopMusic();
      return;
    }
    void startMusic(musicTrack);
    return () => stopMusic();
  }, [musicTrack]);
  useEffect(() => {
    duckMusic(Boolean(caption));
  }, [caption]);

  if (gone) {
    return (
      <Centered>
        <Panel className="px-10 py-8 text-center">
          <h1 className="font-display text-4xl" style={{ color: "var(--ink)" }}>
            {error ?? "This room has expired"}
          </h1>
          <p className="font-hand mt-2 text-xl" style={{ color: "var(--ink-body)" }}>
            Sign in as the host or join from your phone.
          </p>
        </Panel>
      </Centered>
    );
  }
  if (!state || !state.session) return <Loading />;

  const { session } = state;
  const fallback = recoveryAction(session, state.ttal);
  const rounds = session.settings.rounds ?? 1;
  const seats = session.questionCount / rounds;
  const ttalTitle = session.settings.variation === "two_lies" ? "Two Lies & a Truth" : GAME_TITLES.ttal;
  const tutorial = session.settings.tutorial !== false ? getTutorial(session.gameType, session.hostMode, session.settings) : null;
  const showTutorial = inTutorial && session.state === "LOBBY" && tutorial;
  // AI host: the bottom of the stage is kept clear for him and his bubble
  const hostStage = isVirtual && (!["ttal", "wyr"].includes(session.gameType) || session.state !== "LOBBY");
  const start = () => {
    setActionError(null); // a stale error would end the tutorial at once
    if (tutorial) setInTutorial(true);
    else void act({ type: "START_GAME" });
  };
  const endedByHost = session.state === "GAME_OVER" && session.payload.endedByHost;
  const scene: BackdropScene =
    (session.state === "LOBBY" && !showTutorial) || endedByHost
      ? "lobby"
      : session.state === "GAME_OVER"
        ? "podium"
        : session.gameType;
  // buzz-in and buzzed share one wipe group so the buzz impact is never covered
  const phaseKey = showTutorial
    ? "tutorial"
    : session.state === "PLAYER_BUZZED"
      ? "BUZZ_OPEN"
      : session.state;
  const reveals = ["SHOW_ANSWER", "REVEAL", "HOL_REVEAL"];
  const questionPhase = !showTutorial && QUESTION_PHASES.has(session.state);
  // a steal reopening the buzzers is the same question: no second pop
  const pop = questionPhase && !(session.state === "BUZZ_OPEN" && session.payload.lastResult);

  return (
    <MotionConfig reducedMotion="user">
      <main className="stage pixel stage-backdrop relative flex min-h-screen flex-col overflow-hidden p-5 md:p-7">
        <PixelBackdrop scene={scene} />
        <FxLayer />
        <ScreenTransition
          trigger={phaseKey}
          variant={questionPhase ? "none" : reveals.includes(session.state) ? "iris" : "dissolve"}
        />

        <header className="relative z-10 flex items-start justify-between gap-4">
          <RoundStart roundKey={`${session.questionIndex}-${session.state === "LOBBY" || session.state === "GAME_OVER" ? session.state : "game"}`}>
          <RoundBanner
            title={session.gameType === "ttal" ? ttalTitle : GAME_TITLES[session.gameType]}
            subtitle={
              session.state === "LOBBY"
                ? showTutorial ? "how to play" : "the lobby"
                : session.state === "GAME_OVER"
                  ? endedByHost ? "game ended" : "final results"
                  : session.state === "COLLECTING"
                    ? "writing time"
                    : session.gameType === "ttal"
                      ? `Round ${Math.floor(session.questionIndex / seats) + 1} of ${rounds}`
                    : `${session.gameType === "buzz_trivia" ? "question" : "round"} ${session.questionIndex + 1} of ${session.questionCount}`
            }
          />
          </RoundStart>
          <div className="flex items-start gap-3">
            {/* the lobby already shows the code big in the middle */}
            {session.state !== "LOBBY" && !endedByHost && (
              <TapedLabel color="var(--cream)">
                <span className="font-score block text-xs lg:text-base uppercase tracking-[0.3em]" style={{ color: "var(--ink-label)" }}>
                  room code
                </span>
                <span className="font-display text-3xl tracking-[0.25em]" style={{ color: "var(--ink)" }}>
                  {state.room.code}
                </span>
              </TapedLabel>
            )}
            {isOwner && fallback && (
              <button className="px-btn font-score bg-[var(--p-ink-3)] px-3 py-2 text-[var(--cream)]"
                onClick={() => void act(fallback.action)}>{fallback.label}</button>
            )}
            {isOwner && session.state !== "GAME_OVER" && <EndGameButton code={code} onError={setActionError} />}
            {session.gameType === "buzz_trivia" && session.state === "GAME_OVER" && !endedByHost && isOwner && (
              <TriviaReview state={state} />
            )}
            {session.state === "GAME_OVER" && !endedByHost && (
              <Link
                href={isOwner ? "/dashboard" : "/"}
                className="px-btn font-score mt-1 bg-[var(--p-ink-3)] px-2 py-1 text-xs lg:text-base uppercase tracking-widest text-[var(--cream)]"
              >
                {isOwner ? "← Dashboard" : "← Leave"}
              </Link>
            )}
          </div>
        </header>

        {retry && (
          <div role="alert" className="relative z-20 text-center">
            Host paused. <RoughButton onClick={retry}>Retry advance</RoughButton>
          </div>
        )}
        {actionError && (
          <p className="font-hand relative z-10 mt-2 text-center text-lg" style={{ color: "var(--coral)" }}>
            {actionError}
          </p>
        )}

        <div
          className={cn(
            "relative z-10 flex flex-1 flex-col items-center justify-center",
            // AI host: keep the stage clear of the fixed caption bubble at the
            // bottom so it never covers content (reserved even between lines
            // to avoid layout jumps). Two caption lines + tail ≈ 10rem; three on TV ≈ 12rem.
            (showTutorial || hostStage) && "pb-40 lg:pb-48"
          )}
        >
          {/* initial={false}: the first screen appears at once (no fade in after the boot) */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={showTutorial ? "tutorial" : session.state}
              initial={pop ? { opacity: 1, scale: 0.85 } : { opacity: 0 }}
              animate={pop ? { opacity: 1, scale: [0.85, 1.05, 1] } : { opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: pop ? 0.24 : 0.16, ease: STEP4 }}
              className="flex w-full max-w-5xl flex-col items-center"
            >
              {showTutorial ? (
                <TutorialPlayer
                  gameType={session.gameType}
                  hostMode={session.hostMode}
                  steps={tutorial}
                  settings={session.settings}
                  // the tutorial stays up until round 1 arrives (see the effect above);
                  // dropping back to the lobby first remounted it and re-fired every join puff
                  onDone={() => void act({ type: "START_GAME" })}
                />
              ) : (
                <StateView state={state} isOwner={isOwner} act={act} onStart={start} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* the host stands bottom-left between lines (the tutorial shows its own) */}
        <CaptionBar caption={caption} onSkip={skip} moment={moment} host={isOwner && hostStage && !showTutorial} />
        {isOwner && isVirtual && (
          <HostControls
            style={hostStyle}
            onStyle={(v) => {
              setStyleOverride(v);
              setHostPrefs(code, { hostStyle: v }).catch(() => setStyleOverride(null));
            }}
            voiceMuted={voiceMuted}
            onVoiceMuted={(v) => {
              setVoiceMuted(v);
              localStorage.setItem(VOICE_MUTED_KEY, v ? "1" : "0");
              if (v) skip();
            }}
          />
        )}
        <MusicVolumeSlider />
      </main>
    </MotionConfig>
  );
}

const VOICE_MUTED_KEY = "sp-host-voice-muted";
function readVoiceMuted(): boolean {
  return typeof window !== "undefined" && localStorage.getItem(VOICE_MUTED_KEY) === "1";
}

const STYLE_SHORT: Record<HostStyle, string> = { friendly: "friendly", teasing: "teasing", off: "quiet" };

// Corner controls for the Virtual Host, bottom right where the caption bubble
// never reaches. Captions stay on whatever is chosen; "quiet" keeps
// instructions and results only.
function HostControls({
  style,
  onStyle,
  voiceMuted,
  onVoiceMuted,
}: {
  style: HostStyle;
  onStyle: (v: HostStyle) => void;
  voiceMuted: boolean;
  onVoiceMuted: (v: boolean) => void;
}) {
  return (
    <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end opacity-40 transition hover:opacity-100 focus-within:opacity-100">
      <span className="font-score text-xs lg:text-base uppercase tracking-[0.3em]" style={{ color: "var(--cream)" }}>
        host
      </span>
      <div role="radiogroup" aria-label="Host commentary" className="flex flex-col items-end">
        {HOST_STYLES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={style === s.value}
            title={`${s.label}: ${s.desc}`}
            onClick={() => onStyle(s.value)}
            className="font-score min-h-8 px-1.5 text-xs uppercase tracking-[0.15em] lg:text-sm"
            style={{ color: style === s.value ? "var(--mustard)" : "var(--cream)", textDecoration: style === s.value ? "underline" : "none" }}
          >
            {STYLE_SHORT[s.value]}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={!voiceMuted}
        aria-label="Host voice"
        title="Mute or unmute the host's voice. Captions stay on."
        onClick={() => onVoiceMuted(!voiceMuted)}
        className="font-score min-h-8 px-1.5 text-xs uppercase tracking-[0.15em] lg:text-sm"
        style={{ color: voiceMuted ? "var(--tomato, var(--cream))" : "var(--cream)" }}
      >
        {voiceMuted ? "voice off" : "voice on"}
      </button>
    </div>
  );
}

// Corner control for the looping background music. Faint until hovered so it
// doesn't compete with the show; the level persists per browser.
function MusicVolumeSlider() {
  const [vol, setVol] = useState(() => getMusicVolume());
  return (
    <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 opacity-40 transition hover:opacity-100">
      <span className="font-score text-xs lg:text-base uppercase tracking-[0.3em]" style={{ color: "var(--cream)" }}>
        music
      </span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={vol}
        aria-label="Background music volume"
        onChange={(e) => {
          const v = Number(e.target.value);
          setVol(v);
          setMusicVolume(v);
        }}
        className="music-slider h-1.5 w-28 cursor-pointer"
        style={{
          background: `linear-gradient(to right, var(--mustard) ${vol * 100}%, var(--ink-soft) ${vol * 100}%)`,
        }}
      />
    </div>
  );
}

// Owner's End game: a full-screen "are you sure?" (music held silent while it's
// up), then ends it for everyone and takes the owner back to the dashboard;
// phones show "the host ended the game".
function EndGameButton({ code, onError }: { code: string; onError: (msg: string | null) => void }) {
  const router = useRouter();
  // the screen's root <main>: the header is its own stacking layer, so the
  // pop-up is portalled out to sit above everything while keeping the stage theme
  const [asking, setAsking] = useState<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!asking) return;
    pauseMusic(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAsking(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      pauseMusic(false);
      window.removeEventListener("keydown", onKey);
    };
  }, [asking]);

  const end = async () => {
    setBusy(true);
    onError(null);
    try {
      await sendAction(code, { type: "END_GAME" });
      router.push("/dashboard");
    } catch (err) {
      onError((err as Error).message);
      setBusy(false);
      setAsking(null);
    }
  };

  return (
    <>
      <button
        onClick={(e) => setAsking(e.currentTarget.closest("main"))}
        className="px-btn font-score mt-1 bg-[var(--p-ink-3)] px-2 py-1 text-xs lg:text-base uppercase tracking-widest text-[var(--cream)]"
      >
        End game
      </button>
      {asking &&
        createPortal(
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="end-game-title"
          className="fixed inset-0 z-[80] flex items-center justify-center p-6"
          // plain dark dim over the game, same as the verdict pop-ups
          style={{ background: "rgb(14 11 22 / 0.6)" }}
          onClick={(e) => e.target === e.currentTarget && !busy && setAsking(null)}
        >
          <Panel tape className="px-pop flex max-w-xl flex-col items-center gap-5 px-10 py-10 text-center md:px-16">
            <h2 id="end-game-title" className="font-display text-5xl uppercase md:text-6xl">
              End the game?
            </h2>
            <p className="font-hand text-2xl">Everyone gets sent home and this room closes. This can&apos;t be undone.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-4">
              <RoughButton autoFocus disabled={busy} onClick={() => setAsking(null)} className="px-8 py-3 text-xl">
                Keep playing
              </RoughButton>
              <RoughButton
                disabled={busy}
                onClick={end}
                color="var(--tomato)"
                textColor="var(--cream)"
                className="px-8 py-3 text-xl"
              >
                {busy ? "Ending…" : "Yes, end it"}
              </RoughButton>
            </div>
          </Panel>
        </div>,
          asking
        )}
    </>
  );
}

// Plain night until the room loads, so the start-game boot's black cuts straight
// to the lobby; the label only appears if loading is actually slow.
function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 800);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="stage pixel flex min-h-screen flex-col items-center justify-center bg-[var(--p-ink-5)] p-6 text-center">
      {slow && <p className="font-display animate-pulse text-3xl tracking-wide">Setting the stage…</p>}
    </main>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="stage pixel stage-backdrop flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <PixelBackdrop scene="lobby" />
      {children}
    </main>
  );
}

// Round start: the header banner re-pops (stepped) with speed lines behind it
// whenever the round/phase group changes, never on first paint.
function RoundStart({ roundKey, children }: { roundKey: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    fx.at(ref.current, "speedLines", { color: "mustard" });
  }, [roundKey]);
  return (
    <div ref={ref} key={roundKey} className="px-pop">
      {children}
    </div>
  );
}

// a contestant's stand inside `root` (ContestantsRail tags them), for fx.at
function standOf(root: HTMLElement | null, playerId: string | undefined) {
  return root && playerId ? root.querySelector<HTMLElement>(`[data-stand="${playerId}"]`) : null;
}

export function StateView({
  state,
  isOwner,
  act,
  onStart,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (action: GameAction) => Promise<void>;
  onStart: () => void;
}) {
  const session = state.session!;
  switch (session.state) {
    case "LOBBY":
      return <LobbyView state={state} isOwner={isOwner} act={act} onStart={onStart} />;
    case "QUESTION_PREVIEW":
      return <PreviewView state={state} />;
    case "BUZZ_OPEN":
      return <BuzzOpenView state={state} isOwner={isOwner} act={act} />;
    case "PLAYER_BUZZED":
      // re-keyed per buzz so a steal replays the buzz pop, sound and FX once
      return <BuzzedView key={`${session.payload.buzz?.playerId}-${session.payload.buzz?.attempt}`} state={state} />;
    case "SHOW_ANSWER":
      return <AnswerView state={state} />;
    case "COLLECTING":
      return <TtalCollectingView state={state} />;
    case "VOTING":
      return <TtalVotingView state={state} />;
    case "WYR_CHOOSING":
      return <WyrChoosingView state={state} isOwner={isOwner} act={act} />;
    // Most Likely To
    case "MLT_VOTING":
      return <MltVotingView state={state} isOwner={isOwner} act={act} />;
    // Higher or Lower
    case "HOL_VOTING":
      return <HolVotingView state={state} isOwner={isOwner} act={act} />;
    case "HOL_REVEAL":
      return <HolRevealView state={state} isOwner={isOwner} act={act} />;
    // Guess the Player
    case "GTP_ANSWERING":
      return <GtpAnsweringView state={state} />;
    case "GTP_GUESSING":
      return <GtpGuessingView state={state} isOwner={isOwner} act={act} />;
    // Shark Tank
    case "TANK_PITCHING":
      return <TankPitchingView state={state} isOwner={isOwner} act={act} />;
    case "TANK_INVESTING":
      return <TankInvestingView state={state} isOwner={isOwner} act={act} />;
    // Charades
    case "CHARADES_ACTING":
      return <CharadesActingView state={state} isOwner={isOwner} act={act} />;
    // Number Crunch
    case "NUM_SUBMITTING":
      return <NumSubmittingView state={state} isOwner={isOwner} act={act} />;
    case "NUM_GUESSING":
      return <NumGuessingView state={state} isOwner={isOwner} act={act} />;
    case "REVEAL":
      if (session.gameType === "wyr") return <WyrRevealView state={state} isOwner={isOwner} act={act} />;
      if (session.gameType === "mlt") return <MltRevealView state={state} isOwner={isOwner} act={act} />;
      if (session.gameType === "gtp") return <GtpRevealView state={state} isOwner={isOwner} act={act} />;
      if (session.gameType === "tank") return <TankRevealView state={state} isOwner={isOwner} act={act} />;
      if (session.gameType === "charades") return <CharadesRevealView state={state} isOwner={isOwner} act={act} />;
      if (session.gameType === "num") return <NumRevealView state={state} isOwner={isOwner} act={act} />;
      return <TtalRevealView state={state} />;
    case "SCOREBOARD":
      return <ScoreboardView state={state} isOwner={isOwner} act={act} />;
    case "GAME_OVER":
      if (session.payload.endedByHost) return <EndedByHostView isOwner={isOwner} />;
      return <GameOverView state={state} isOwner={isOwner} />;
    default:
      return null;
  }
}

function EndedByHostView({ isOwner }: { isOwner: boolean }) {
  return (
    <Panel tape className="flex flex-col items-center gap-4 px-10 py-8 text-center md:px-16">
      <h2 className="font-display text-5xl uppercase md:text-6xl">Game ended</h2>
      <p className="font-hand text-2xl">{isOwner ? "You ended the game for everyone." : "The host ended the game."}</p>
      <GameOverActions isOwner={isOwner} />
    </Panel>
  );
}

function GameOverActions({ isOwner }: { isOwner: boolean }) {
  return (
    <Link
      href={isOwner ? "/dashboard" : "/"}
      className="btn-rough inline-flex items-center px-8 py-3 text-xl"
      style={{ background: "var(--teal)", color: "var(--cream)" }}
    >
      {isOwner ? "Back to dashboard" : "Leave game"}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// LOBBY
// ---------------------------------------------------------------------------

function LobbyView({
  state,
  isOwner,
  act,
  onStart,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (action: GameAction) => Promise<void>;
  onStart: () => void;
}) {
  const session = state.session!;
  // trivia and TTAL self-host need a designated player-host; WYR is paced from here
  const needsHost =
    ["buzz_trivia", "ttal"].includes(session.gameType) &&
    session.hostMode === "self" &&
    !state.players.some((p) => p.isHost);
  const needMorePlayers = session.gameType === "buzz_trivia"
    ? session.hostMode === "self" && state.players.length < 2
    : state.players.length < 3;
  const joinUrl = typeof window !== "undefined" ? `${window.location.host}/join` : "/join";

  return (
    <div className={cn("flex w-full flex-col items-center", session.gameType === "ttal" ? "gap-4" : "gap-8")}>
      <Panel tape className="px-10 py-6 text-center md:px-16">
        <p className="font-hand text-2xl" style={{ color: "var(--ink-body)" }}>
          Grab your phone → <span style={{ color: "var(--ink)" }}>{joinUrl}</span>
        </p>
        <p className="font-display mt-1 text-7xl tracking-[0.18em] md:text-8xl" style={{ color: "var(--ink)" }}>
          {state.room.code}
        </p>
        <ScribbleUnderline className="mx-auto mt-1 w-2/3" />
      </Panel>

      {session.settings.teamsEnabled ? (
        <div className="grid w-full max-w-4xl grid-cols-2 gap-6">
          {(["red", "blue"] as const).map((team) => (
            <div
              key={team}
              className="px-frame px-dark p-4"
              style={{ background: team === "red" ? "var(--p-tomato-5)" : "var(--p-sky-5)" }}
            >
              <p
                className="font-display mb-3 text-center text-2xl uppercase tracking-wider"
                style={{ color: team === "red" ? "var(--p-tomato-2)" : "var(--p-sky-2)" }}
              >
                {TEAM_META[team].name}
              </p>
              <div className="flex min-h-28 flex-wrap items-end justify-center gap-4">
                <AnimatePresence>
                  {state.players
                    .filter((p) => p.team === team)
                    .map((player) => (
                      <LobbyPlayerCard key={player.id} player={player} state={state} isOwner={isOwner} act={act} />
                    ))}
                </AnimatePresence>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={cn("flex min-h-32 w-full flex-wrap items-end justify-center gap-5",
          session.gameType === "wyr" && "max-h-[36vh] overflow-y-auto p-4",
          session.gameType === "ttal" && "max-h-[30vh] overflow-y-auto p-4")}>
          <AnimatePresence>
            {state.players.map((player) => (
              <LobbyPlayerCard key={player.id} player={player} state={state} isOwner={isOwner} act={act} />
            ))}
          </AnimatePresence>
          {state.players.length === 0 && (
            <p className="font-hand animate-pulse self-center text-2xl" style={{ color: "var(--muted-foreground)" }}>
              Waiting for contestants…
            </p>
          )}
        </div>
      )}

      {isOwner && (
        <div className="flex flex-col items-center gap-3">
          <RoughButton
            className="px-12 py-4 text-3xl"
            disabled={state.players.length === 0 || needsHost || needMorePlayers}
            onClick={onStart}
          >
            Start the show!
          </RoughButton>
          {["wyr", "ttal"].includes(session.gameType) && state.players.length > 0 && (
            <p className="px-plate font-hand text-xl" role="status">
              {state.players.length} joined{needMorePlayers ? ` · Waiting for ${3 - state.players.length} more` : ""}
            </p>
          )}
          {needsHost && state.players.length > 0 && (
            <p className="font-hand text-lg" style={{ color: "var(--muted-foreground)" }}>
              Tap a player to make them the host -{" "}
              {session.gameType === "ttal"
                ? "they’ll play along and pace the rounds from their phone."
                : "they’ll run the game from their phone."}
            </p>
          )}
          {needMorePlayers && state.players.length > 0 && !["wyr", "ttal"].includes(session.gameType) && (
            <p className="font-hand text-lg" style={{ color: "var(--muted-foreground)" }}>
              {session.gameType === "buzz_trivia" ? "Invite one host and at least one contestant." : "This game needs at least 3 players!"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function LobbyPlayerCard({
  player,
  state,
  isOwner,
  act,
}: {
  player: RoomStateResponse["players"][number];
  state: RoomStateResponse;
  isOwner: boolean;
  act: (action: GameAction) => Promise<void>;
}) {
  const session = state.session!;
  const ref = useRef<HTMLDivElement>(null);
  // AnimatePresence keeps a leaving card mounted: it plays despawn, then fades
  const present = useIsPresent();
  useEffect(() => {
    fx.at(ref.current?.querySelector(".px-sprite"), present ? "spawnPoof" : "despawnPoof");
  }, [present]);
  // self-hosted games: the owner taps a contestant to make them the host
  const canPick =
    isOwner && ["buzz_trivia", "ttal"].includes(session.gameType) && session.hostMode === "self" && !player.isHost;
  const body = (
    <>
      {/* the wrapper bobs on hover; the sprite's own animation runs its frames */}
      <span className="pick-bob inline-block">
        <PixelSprite
          avatarId={player.avatarId}
          animation={present ? "spawn" : "despawn"}
          then={present ? "idle" : undefined}
          size={64}
        />
      </span>
      {/* the host is marked by a lit-up mustard plate, no badge */}
      <div
        className="nameplate mt-1.5 flex min-w-20 flex-col items-center px-3 py-1"
        data-team={player.team ?? undefined}
        data-host={player.isHost || undefined}
      >
        <span className="font-display max-w-28 truncate text-sm uppercase leading-tight tracking-wide">
          {player.username}
        </span>
        {player.isHost && <span className="sr-only">(host)</span>}
      </div>
    </>
  );
  return (
    <motion.div
      ref={ref}
      layout
      exit={{ opacity: 0, transition: { delay: 0.42, duration: 0 } }}
      className="px-tv3 group relative flex flex-col items-center"
    >
      {canPick ? (
        <button
          type="button"
          onClick={() => act({ type: "SELECT_HOST", playerId: player.id })}
          aria-label={`Make ${player.username} the host`}
          title="Make host"
          className="pick-host flex cursor-pointer flex-col items-center"
        >
          {body}
        </button>
      ) : (
        body
      )}
      {isOwner && (
        <div className="absolute -left-3 -top-2 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
          {session.settings.teamsEnabled && player.team && (
            <button
              onClick={() =>
                act({ type: "SET_TEAM", playerId: player.id, team: player.team === "red" ? "blue" : "red" })
              }
              className="px-btn font-score bg-[var(--paper)] px-1.5 py-0.5 text-xs lg:text-base uppercase text-[var(--ink)]"
            >
              ⇄
            </button>
          )}
          <button
            onClick={async () => {
              await fetch(`/api/rooms/${state.room.code}/kick`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ playerId: player.id }),
              });
            }}
            aria-label={`Kick ${player.username}`}
            title={`Kick ${player.username}`}
            className="px-btn flex items-center justify-center bg-[var(--tomato)] p-px text-[var(--cream)]"
          >
            <IconX size={16} />
          </button>
        </div>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// TRIVIA STATES
// ---------------------------------------------------------------------------

function ContestantsRail({ state }: { state: RoomStateResponse }) {
  const session = state.session!;
  const payload = session.payload;
  const scoreOf = new Map(state.scores.map((s) => [s.playerId, s.score]));

  const featured = [payload.buzz?.playerId, payload.lastResult?.playerId];
  const visible = state.players.length <= 6 ? state.players :
    [...state.players].sort((a,b) => Number(featured.includes(b.id)) - Number(featured.includes(a.id))).slice(0, 6);
  const expressionFor = (playerId: string): MascotExpression => {
    if (payload.lastResult && payload.lastResult.playerId === playerId && session.state === "SHOW_ANSWER") {
      return payload.lastResult.correct ? "correct" : "incorrect";
    }
    if (payload.buzz?.playerId === playerId) return "buzzed";
    return "idle";
  };

  return (
    <div className="mt-2 flex w-full flex-wrap items-end justify-center gap-4 md:gap-6">
      {visible.map((p) => (
        <div key={p.id} data-stand={p.id} className="px-tv3">
          <PlayerStand
            avatarId={p.avatarId}
            name={p.username}
            score={scoreOf.get(p.id) ?? 0}
            expression={expressionFor(p.id)}
            size={64}
            team={p.team}
            highlight={payload.buzz?.playerId === p.id && session.state === "PLAYER_BUZZED"}
          />
        </div>
      ))}
      {visible.length < state.players.length && <span className="font-score self-center">+{state.players.length - visible.length} more</span>}
    </div>
  );
}

function QuestionBoard({
  text,
  label,
  small = false,
}: {
  text: string;
  label: string;
  small?: boolean;
}) {
  return (
    <div className="relative w-full max-w-4xl">
      <TapedLabel
        color="var(--mustard)"
        className="absolute -top-5 left-8 z-10"
      >
        <span className="font-display text-lg uppercase tracking-wider" style={{ color: "var(--ink)" }}>
          {label}
        </span>
      </TapedLabel>
      <Panel tape className={cn("px-8 pb-8 pt-10 text-center md:px-14", small && "pb-6 pt-8")}>
        <h2
          className={cn(
            "font-display text-balance leading-tight",
            small ? "text-3xl md:text-4xl" : "text-4xl md:text-5xl"
          )}
          style={{ color: "var(--ink)" }}
        >
          {text}
        </h2>
      </Panel>
    </div>
  );
}

function PreviewView({ state }: { state: RoomStateResponse }) {
  const session = state.session!;
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div className="anim-wobble">
        <TapedLabel color="var(--cream)" className="px-8 py-4">
          <span className="font-display text-4xl" style={{ color: "var(--ink)" }}>
            Question {session.questionIndex + 1} of {session.questionCount}
          </span>
        </TapedLabel>
      </div>
      <p className="font-hand animate-pulse text-2xl" style={{ color: "var(--muted-foreground)" }}>
        {session.hostMode === "virtual" ? "Your host is clearing their throat…" : "Waiting for the host…"}
      </p>
      <ContestantsRail state={state} />
    </div>
  );
}

function BuzzOpenView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (action: GameAction) => Promise<void>;
}) {
  const session = state.session!;
  const payload = session.payload;
  const { autoSkip, autoSkipSeconds } = session.settings;
  const skipFired = useRef(false);

  useEffect(() => {
    if (!autoSkip || !payload.buzzOpenedAt) return;
    skipFired.current = false;
    const timer = { openedAt: payload.buzzOpenedAt, seconds: autoSkipSeconds, usedMs: payload.buzzElapsedMs };
    const check = () => {
      // the owner's screen is the timekeeper; server validates state anyway
      if (timerMsLeft(timer, Date.now()) === 0 && isOwner && !skipFired.current) {
        skipFired.current = true;
        void act({ type: "SKIP_QUESTION" });
      }
    };
    check();
    const interval = setInterval(check, 250);
    return () => clearInterval(interval);
  }, [autoSkip, autoSkipSeconds, payload.buzzOpenedAt, payload.buzzElapsedMs, isOwner, act]);

  const wrongResult = payload.lastResult && !payload.lastResult.correct;
  const wrongPlayer = wrongResult
    ? state.players.find((p) => p.id === payload.lastResult!.playerId)
    : null;

  // wrong answer reopened the buzzers: smoke puff on the missed player's stand
  const rootRef = useRef<HTMLDivElement>(null);
  const wrongAt = wrongPlayer ? payload.lastResult!.at : null;
  const wrongId = wrongPlayer?.id;
  useEffect(() => {
    if (!wrongAt) return;
    fx.at(atFeet(standOf(rootRef.current, wrongId)), "smoke");
    shake(1);
  }, [wrongAt, wrongId]);

  // question-revealed sting on a fresh question (not on steal reopens, which
  // get the wrong-answer pop instead)
  const freshQuestion = !payload.lastResult;
  useEffect(() => {
    if (freshQuestion) playSfx("question");
    preloadSfx("tick"); // decoded before the countdown needs it
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only sting
  }, []);

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center gap-6">
      <QuestionBoard text={payload.question?.text ?? ""} label={`Question ${session.questionIndex + 1}`} />
      {/* the clock ticks on the bar's own second edges, so sound and blocks match */}
      <PhaseTimerBar state={state} tick />

      {wrongPlayer && (
        <StampPop key={payload.lastResult!.at} color="red" sfx="wrong">
          Wrong!
        </StampPop>
      )}

      <motion.div
        animate={{ scale: [1, 1.07, 1] }}
        transition={{ repeat: Infinity, duration: 1.1, ease: (t) => Math.round(t * 4) / 4 }}
        className="text-center"
      >
        <p className="font-display text-4xl uppercase tracking-wider md:text-5xl" style={{ color: "var(--mustard)" }}>
          Buzz in now!
        </p>
        <ScribbleUnderline className="mx-auto w-52" color="var(--mustard)" />
      </motion.div>

      <ContestantsRail state={state} />
    </div>
  );
}

function BuzzedView({ state }: { state: RoomStateResponse }) {
  const session = state.session!;
  const payload = session.payload;
  const buzzer = state.players.find((p) => p.id === payload.buzz?.playerId);
  // direct steal: the previous player just missed and the floor passed straight
  // to the next queued buzzer, pop the verdict instead of a new buzz flash
  const directSteal = Boolean(
    (payload.buzz?.attempt ?? 1) > 1 &&
      payload.lastResult &&
      !payload.lastResult.correct &&
      (!payload.buzzOpenedAt || payload.buzzOpenedAt < payload.lastResult.at)
  );
  const bannerDelay = directSteal ? 1.45 : 1.65;

  // buzz lands (once per mount; StateView re-keys this view per buzz): freeze
  // frame, impact + speed lines on the buzzer's stand, a 1 art px shake. A direct
  // steal is a miss first: smoke on the player who just got it wrong.
  const rootRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const missedId = directSteal ? payload.lastResult?.playerId : undefined;
  const buzzerId = buzzer?.id;
  useEffect(() => {
    // let the phase enter (0.22s) settle so particles land on the stands
    const t = setTimeout(() => {
      const stand = standOf(rootRef.current, missedId ?? buzzerId);
      if (missedId) {
        fx.at(atFeet(stand), "smoke");
        shake(1);
        return;
      }
      hitStop(70);
      // around the buzzer, never over their face or nameplate
      fx.at(aboveHead(stand), "impactFlash", { color: "mustard" });
      fx.at(stand, "speedLines", { color: "mustard" });
      shake(1);
    }, 260);
    const a = setTimeout(() => afterimage(bannerRef.current, 250), bannerDelay * 1000);
    return () => {
      clearTimeout(t);
      clearTimeout(a);
    };
  }, [missedId, buzzerId, bannerDelay]);

  if (!buzzer) return (
    <div className="flex flex-col items-center gap-6 text-center">
      <QuestionBoard text={payload.question?.text ?? ""} label={`Question ${session.questionIndex + 1}`} />
      <p className="font-hand text-2xl">The buzzer left. The host can skip this question.</p>
      <PhaseTimerBar state={state} />
    </div>
  );

  return (
    <div ref={rootRef} className="relative flex w-full flex-col items-center gap-6">
      <div className="w-full max-w-4xl">
        <QuestionBoard text={payload.question?.text ?? ""} label={`Question ${session.questionIndex + 1}`} />
      </div>

      <PhaseTimerBar state={state} />
      <motion.div
        ref={bannerRef}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: bannerDelay }}
      >
        <Panel className="flex items-center gap-4 px-6 py-3">
          <Mascot avatarId={buzzer.avatarId} expression="buzzed" size={64} className="px-tv3" />
          <div className="text-left">
            <p
              className={cn(
                "font-display uppercase leading-none",
                buzzer.username.length > 10 ? "text-xl md:text-2xl" : "text-2xl md:text-3xl"
              )}
              style={{ color: "var(--ink)" }}
            >
              {directSteal ? `${buzzer.username}'s turn!` : `${buzzer.username} buzzed in!`}
            </p>
            <p className="font-hand animate-pulse text-xl leading-tight" style={{ color: "var(--p-tomato-4)" }}>
              {session.hostMode === "virtual"
                ? "waiting on their answer…"
                : "answer out loud!"}
            </p>
            <p className="font-score text-xs lg:text-base uppercase tracking-[0.25em]" style={{ color: "var(--ink-body)" }}>
              {ordinal(payload.buzz?.buzzOrder ?? 1)} to buzz
              {payload.buzz && ` · ${ATTEMPT_POINTS[payload.buzz.attempt - 1]} pts`}
            </p>
          </div>
        </Panel>
      </motion.div>

      <ContestantsRail state={state} />

      {directSteal ? (
        <StampPop color="red" sfx="wrong">
          Wrong!
        </StampPop>
      ) : (
        <StampPop color="mustard" holdMs={1400} sfx="buzz" subtitle={buzzer.username}>
          Buzz!
        </StampPop>
      )}
    </div>
  );
}

function AnswerView({ state }: { state: RoomStateResponse }) {
  const session = state.session!;
  const payload = session.payload;
  const result = payload.lastResult;
  const resultPlayer = result ? state.players.find((p) => p.id === result.playerId) : null;
  // the answer reveal waits for the verdict pop (hold + exit) to clear first
  const hasVerdictPop = payload.skipped || Boolean(resultPlayer && result);
  const revealDelay = hasVerdictPop ? 1.45 : 0.35;
  useEffect(() => {
    const timer = setTimeout(() => playSfx("reveal"), revealDelay * 1000);
    return () => clearTimeout(timer);
  }, [revealDelay]);

  // verdict FX on mount (in step with the StampPop sound), then a shockwave
  // on the answer card as it lands. Mounts once per SHOW_ANSWER.
  const rootRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const verdict = payload.skipped ? "skip" : resultPlayer && result ? (result.correct ? "right" : "wrong") : null;
  const verdictId = result?.playerId;
  useEffect(() => {
    const t = setTimeout(() => {
      const stand = standOf(rootRef.current, verdictId);
      if (verdict === "right") {
        // celebrate above the head: no white flash (reads as "hurt"), nothing over the nameplate
        const above = aboveHead(stand);
        hitStop(80);
        fx.at(above, "burst", { color: "mustard" });
        fx.at(above, "sparkle", { color: "leaf" });
      } else if (verdict === "wrong") {
        fx.at(atFeet(stand), "smoke");
        shake(1);
      }
    }, 260);
    const r = setTimeout(() => fx.at(answerRef.current, "shockwave", { color: "leaf" }), revealDelay * 1000 + 200);
    return () => {
      clearTimeout(t);
      clearTimeout(r);
    };
  }, [verdict, verdictId, revealDelay]);

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center gap-5">
      <div className="px-dim w-full max-w-3xl">
        <QuestionBoard small text={payload.question?.text ?? ""} label={`Question ${session.questionIndex + 1}`} />
      </div>

      {/* verdict pops big, then clears out of the way of the answer reveal */}
      {payload.skipped ? (
        <StampPop color="mustard" sfx="timesup">
          Time&apos;s up!
        </StampPop>
      ) : (
        resultPlayer &&
        result && (
          <StampPop color={result.correct ? "green" : "red"} sfx={result.correct ? "correct" : "wrong"}>
            {result.correct ? "Correct!" : "Nope!"}
          </StampPop>
        )
      )}
      {resultPlayer && result && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: revealDelay }}
          className="font-hand text-2xl"
          style={{ color: result.correct ? "var(--p-leaf-2)" : "var(--coral)" }}
        >
          {resultPlayer.username} · {result.points > 0 ? `+${result.points} points` : `${result.points} points`}
        </motion.p>
      )}

      {/* answer reveal */}
      <motion.div
        ref={answerRef}
        initial={{ y: 26, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: revealDelay, type: "spring", stiffness: 300, damping: 18 }}
        className="relative"
      >
        <TapedLabel color="var(--p-leaf-1)" className="px-8 py-4">
          <span className="font-score block text-xs lg:text-base uppercase tracking-[0.3em]" style={{ color: "var(--p-leaf-5)" }}>
            the answer
          </span>
          <span className="font-display text-4xl md:text-5xl" style={{ color: "var(--ink)" }}>
            {payload.answer?.text}
          </span>
        </TapedLabel>
      </motion.div>

      <ContestantsRail state={state} />
    </div>
  );
}

function ScoreboardView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (action: GameAction) => Promise<void>;
}) {
  const session = state.session!;
  // Two Truths has dedicated phone controls and the owner’s header fallback.
  const showNext = !["buzz_trivia", "ttal"].includes(session.gameType) && isOwner && session.hostMode === "self";
  useEffect(() => {
    playSfx("whoosh");
  }, []);
  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-4">
      <div className="relative">
        <h2 className="font-display text-5xl uppercase tracking-wide">Scoreboard</h2>
        <ScribbleUnderline className="w-full" color="var(--teal)" />
      </div>
      {session.settings.teamsEnabled && <TeamTotalsBar players={state.players} scores={state.scores} />}
      {["wyr", "ttal"].includes(session.gameType) && state.players.length > 5 ? (
        <div className="max-h-[44vh] w-full overflow-y-auto p-2" role="region" aria-label="All scores" tabIndex={0}>
          <Scoreboard players={state.players} scores={state.scores} compact />
        </div>
      ) : <Scoreboard players={state.players} scores={state.scores} />}
      {showNext && (
        <RoughButton className="mt-2 px-8 py-3 text-2xl" onClick={() => act({ type: "NEXT_ROUND" })}>
          Next round!
        </RoughButton>
      )}
    </div>
  );
}

function GameOverView({ state, isOwner }: { state: RoomStateResponse; isOwner: boolean }) {
  const payload = state.session!.payload;
  const podium = payload.podium ?? [];
  const teamResult = payload.teamResult;
  // results come from the frozen standings, not the live room, leavers stay
  const { players, scores } = finalPlayersAndScores(state);
  const winners = podium.find((e) => e.place === 1);
  const winnerNames = ["wyr", "ttal"].includes(state.session!.gameType) && winners && winners.playerIds.length > 2
    ? `${winners.playerIds.length} winners`
    : winners
    ? winners.playerIds
        .map((id) => players.find((p) => p.id === id)?.username)
        .filter(Boolean)
        .join(" & ")
    : null;
  const ranked = rankPlayers(players, scores);

  // winner moment, once on mount: burst + shockwave on the winner, one flash
  // and a shake, then a slow star drift while the podium stays up
  const winRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      flash();
      fx.at(aboveHead(winRef.current), "burst", { color: "mustard" });
      fx.at(winRef.current, "shockwave", { color: "mustard" });
      shake(2);
    }, 400);
    const stop = fx.ambient("stars");
    return () => {
      clearTimeout(t);
      stop();
    };
  }, []);

  if (teamResult) {
    const winnerTeam = teamResult.winner;
    return (
      <div className="flex w-full flex-col items-center gap-7">
        <Confetti />
        <div ref={winRef}>
        <Burst color={winnerTeam === "tie" ? "var(--teal)" : winnerTeam === "red" ? "var(--tomato)" : "var(--sky)"} className="min-w-80">
          <p className="font-display text-4xl uppercase leading-tight md:text-5xl" style={{ color: "var(--ink)" }}>
            {winnerTeam === "tie" ? "Dead heat!" : `${TEAM_META[winnerTeam].name} wins!`}
          </p>
        </Burst>
        </div>
        <div className="flex items-end gap-8">
          {(["red", "blue"] as const).map((team) => (
            <div
              key={team}
              className="px-frame px-dark flex w-64 flex-col items-center gap-3 p-6"
              style={{
                background: team === "red" ? "var(--tomato)" : "var(--sky)",
                outline: winnerTeam === team ? "var(--px) solid var(--mustard)" : undefined,
                outlineOffset: "calc(var(--px) * 2)",
              }}
            >
              <p className="font-display text-2xl uppercase" style={{ color: "var(--cream)" }}>
                {TEAM_META[team].name}
              </p>
              <PixelCounter value={teamResult.totals[team]} className="font-score text-5xl" />
              <div className="flex flex-wrap justify-center gap-1">
                {players
                  .filter((p) => p.team === team)
                  .map((p) => (
                    <Mascot
                      key={p.id}
                      avatarId={p.avatarId}
                      expression={winnerTeam === team ? "winner" : "incorrect"}
                      size={64}
                      className="px-tv3"
                    />
                  ))}
              </div>
            </div>
          ))}
        </div>
        <div className="w-full max-w-md">
          <p className="font-score mb-2 text-center text-xs lg:text-base uppercase tracking-[0.3em]" style={{ color: "var(--muted-foreground)" }}>
            top scorers
          </p>
          <Scoreboard players={players} scores={scores} compact />
        </div>
        <GameOverActions isOwner={isOwner} />
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <Confetti />
      <motion.div
        ref={winRef}
        initial={{ scale: 0.6, opacity: 0, y: 14 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 15 }}
        className="my-4 text-center"
      >
        {winnerNames && (
          <p className="font-hand text-2xl" style={{ color: "var(--mustard)" }}>
            {winners!.playerIds.length > 1 ? "it's a dead heat!" : "the winner is…"}
          </p>
        )}
        <h2
          className={cn(
            "font-display uppercase leading-tight",
            (winnerNames?.length ?? 0) > 12 ? "text-4xl md:text-6xl" : "text-6xl md:text-8xl"
          )}
          style={{ color: "var(--cream)" }}
        >
          {winnerNames ?? "Game over!"}
        </h2>
        {winnerNames && (
          <p className="font-display text-2xl uppercase md:text-3xl" style={{ color: "var(--mustard)" }}>
            {winners!.playerIds.length > 1 ? "tie for the win!" : "takes the crown!"}
          </p>
        )}
        <ScribbleUnderline className="mx-auto w-64" color="var(--mustard)" />
      </motion.div>
      <Podium podium={podium} players={players} />
      {ranked.length > 3 && ["wyr", "ttal"].includes(state.session!.gameType) ? (
        <details className="w-full max-w-md text-center">
          <summary className="px-plate font-hand cursor-pointer text-xl">All {ranked.length} scores</summary>
          <div className="mt-4 max-h-[50vh] overflow-y-auto p-2"><Scoreboard players={players} scores={scores} compact /></div>
        </details>
      ) : ranked.length > 3 && (
        <div className="w-full max-w-md">
          <Scoreboard players={players} scores={scores} compact />
        </div>
      )}
      <GameOverActions isOwner={isOwner} />
    </div>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}
