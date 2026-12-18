"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, MotionConfig } from "framer-motion";
import { useRoomState } from "@/hooks/useRoomState";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { cn } from "@/lib/utils";
import { ATTEMPT_POINTS } from "@/lib/constants";
import { sendAction, setHostPrefs } from "@/lib/gameClient";
import { clearPlayerSession, loadPlayerSession, type PlayerSession } from "@/lib/playerSession";
import { Scoreboard, finalPlayersAndScores, rankPlayers } from "@/components/game/Scoreboard";
import { Confetti } from "@/components/game/Confetti";
import { HostController } from "./HostController";
import {
  TtalHostControls,
  TtalRevealPanel,
  TtalStatementForm,
  TtalVotePanel,
} from "./TtalPlayerViews";
import { WyrChoosePanel, WyrRevealPanel } from "./WyrViews";
import { MltRevealPanel, MltVotePanel } from "./MltViews";
import { HolRevealPanel, HolVotePanel } from "./HolViews";
import { GtpAnswerForm, GtpGuessPanel, GtpRevealPanel } from "./GtpViews";
import { TankInvestPhone, TankPitchPhone, TankRevealPhone } from "./TankViews";
import { CharadesActPhone, CharadesGuessPhone, CharadesRevealPhone } from "./CharadesViews";
import { NumGuessPhone, NumRevealPhone, NumSubmitPhone } from "./NumViews";
import { Mascot } from "@/components/cartoon/Mascot";
import { Panel, TapedLabel } from "@/components/cartoon/Panel";
import { Stamp } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { ScribbleUnderline } from "@/components/cartoon/Doodles";
import { PixelBackdrop } from "@/components/pixel/backdrops/PixelBackdrop";
import { FxLayer, PixelCounter, fx } from "@/components/pixel/fx";
import type { RoomStateResponse } from "@/lib/game/types";

export function PlayerScreen({ code, initialSession }: { code: string; initialSession?: PlayerSession }) {
  const router = useRouter();
  const [player, setPlayer] = useState<PlayerSession | null | undefined>(initialSession ?? undefined);

  useEffect(() => {
    if (initialSession) return;
    const session = loadPlayerSession(code);
    const timer = setTimeout(() => setPlayer(session), 0);
    if (!session) router.replace(`/join?code=${encodeURIComponent(code)}`);
    return () => clearTimeout(timer);
  }, [code, router, initialSession]);

  if (player === undefined) return <PhoneShell>Loading…</PhoneShell>;
  if (player === null) return <PhoneShell>Sending you to the join page…</PhoneShell>;
  return <PlayerScreenInner code={code} player={player} />;
}

function PlayerScreenInner({ code, player }: { code: string; player: PlayerSession }) {
  const router = useRouter();
  const { state, gone } = useRoomState(code, player.token);
  // private: ask the Virtual Host not to make jokes about you
  const [teaseOverride, setTeaseOverride] = useState<boolean | null>(null);

  async function leave() {
    try {
      await fetch(`/api/rooms/${code}/leave`, {
        method: "POST",
        headers: { "x-player-token": player.token },
      });
    } finally {
      clearPlayerSession();
      router.push("/");
    }
  }

  if (gone) {
    return (
      <PhoneShell>
        <p className="font-display text-3xl">This room is gone</p>
        <p className="font-hand mt-2 text-xl opacity-70">The game ended or the room expired.</p>
        <RoughButton className="mt-6" onClick={() => { clearPlayerSession(); router.push("/"); }}>
          Back to home
        </RoughButton>
      </PhoneShell>
    );
  }
  if (!state || !state.session) return <PhoneShell>Loading…</PhoneShell>;

  if (state.me?.kicked || (state.me === null && state.session.state !== "LOBBY")) {
    return (
      <PhoneShell>
        <p className="font-display text-3xl">You were removed from the room</p>
        <RoughButton className="mt-6" onClick={() => { clearPlayerSession(); router.push("/"); }}>
          Back to home
        </RoughButton>
      </PhoneShell>
    );
  }

  const session = state.session;
  const isHost = state.me?.isHost ?? false;
  const inGame = session.state !== "LOBBY" && session.state !== "GAME_OVER";

  return (
    <MotionConfig reducedMotion="user">
      <main className="stage pixel stage-backdrop relative flex min-h-screen w-full flex-col overflow-hidden p-4">
        {/* same place as the big screen, dimmed so phone controls stay crisp */}
        <PixelBackdrop
          scene={session.state === "LOBBY" || session.payload.endedByHost ? "lobby" : session.state === "GAME_OVER" ? "podium" : session.gameType}
          className="opacity-60"
        />
        <FxLayer />

        <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col md:max-w-xl">
        <PlayerHeader state={state} player={player} />

        <div className="relative z-10 flex flex-1 flex-col justify-center py-6">
          {session.state === "LOBBY" && (
            <div className="flex flex-col items-center gap-4 text-center">
              <Mascot avatarId={player.avatarId} expression="idle" size={128} />
              <p className="font-display text-3xl uppercase tracking-wide">{player.username}</p>
              {isHost ? (
                <TapedLabel color="var(--mustard)">
                  <span className="font-display text-lg" style={{ color: "var(--ink)" }}>
                    {session.gameType === "ttal"
                      ? "You're the host! You play too, the round controls pop up here."
                      : "You're the host! Run it from here."}
                  </span>
                </TapedLabel>
              ) : (
                <p className="font-hand animate-pulse text-2xl opacity-70">
                  You&apos;re in! Eyes on the big screen…
                </p>
              )}
              <button onClick={leave} className="font-score mt-2 min-h-11 px-3 text-xs uppercase tracking-[0.25em] text-[var(--cream-muted)]">
                leave room
              </button>
            </div>
          )}

          {/* trivia: the host runs the show instead of playing. TTAL: the host
              plays like everyone else with the pacing controls underneath */}
          {inGame && isHost && session.gameType === "buzz_trivia" && (
            <HostController code={code} state={state} playerToken={player.token} />
          )}

          {inGame && (!isHost || session.gameType !== "buzz_trivia") && (
            <PlayerGameView code={code} state={state} player={player} />
          )}

          {inGame && isHost && session.gameType === "ttal" && (
            <TtalHostControls key={session.phaseId} code={code} token={player.token} state={state} />
          )}

          {/* a TTAL host plays like everyone else, so they get a real result */}
          {session.state === "GAME_OVER" && session.payload.endedByHost && (
            <div className="flex flex-col items-center gap-4 text-center">
              <Mascot avatarId={player.avatarId} expression="idle" size={128} />
              <p className="font-display text-4xl uppercase">Game ended</p>
              <p className="font-hand text-2xl">The host ended the game.</p>
              <RoughButton className="mt-2 px-8 py-3 text-xl" onClick={leave}>
                Leave game
              </RoughButton>
            </div>
          )}
          {session.state === "GAME_OVER" && !session.payload.endedByHost && (
            <GameOverPhone
              state={state}
              onLeave={leave}
              isHost={isHost && session.gameType === "buzz_trivia"}
            />
          )}
        </div>

        {session.hostMode === "virtual" && (inGame || session.state === "LOBBY") && (
          <button
            type="button"
            role="switch"
            aria-checked={!(teaseOverride ?? state.me?.teaseOptOut ?? false)}
            onClick={() => {
              const optOut = !(teaseOverride ?? state.me?.teaseOptOut ?? false);
              setTeaseOverride(optOut);
              setHostPrefs(code, { teaseOptOut: optOut }, player.token).catch(() => setTeaseOverride(null));
            }}
            title="Only you can see this. The host still says your name and your scores."
            className="font-score mx-auto min-h-11 w-fit px-3 text-xs uppercase tracking-[0.3em] text-[var(--cream-muted)] hover:text-[var(--cream)]"
          >
            host jokes about me: {(teaseOverride ?? state.me?.teaseOptOut ?? false) ? "off" : "on"}
          </button>
        )}
        {inGame && (
          <button
            onClick={leave}
            className="font-score mx-auto mb-1 min-h-11 w-fit px-3 text-xs uppercase tracking-[0.3em] text-[var(--cream-muted)] hover:text-[var(--cream)]"
          >
            leave game
          </button>
        )}
        </div>
      </main>
    </MotionConfig>
  );
}

function PhoneShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="stage pixel stage-backdrop relative flex min-h-screen flex-col items-center justify-center overflow-hidden p-6 text-center">
      <PixelBackdrop scene="lobby" className="opacity-60" />
      <div className="relative z-10 flex flex-col items-center">{children}</div>
    </main>
  );
}

function PlayerHeader({ state, player }: { state: RoomStateResponse; player: PlayerSession }) {
  // at game over ranks come from the frozen standings, so leavers don't
  // promote everyone still in the room
  const { players, scores } = finalPlayersAndScores(state);
  const ranked = rankPlayers(players, scores);
  const mine = ranked.find((p) => p.id === state.me?.playerId);
  const inGame = state.session!.state !== "LOBBY";
  const team = state.players.find((p) => p.id === state.me?.playerId)?.team;

  return (
    <header
      className="panel-paper relative z-10 flex items-center justify-between px-3 py-2 md:px-5 md:py-3"
      style={{
        background: "var(--cream)",
        ["--frame" as string]: team === "red" ? "var(--tomato)" : team === "blue" ? "var(--sky)" : undefined,
      }}
    >
      <div className="flex items-center gap-2">
        <Mascot avatarId={player.avatarId} size={32} animate={false} />
        <span className="font-display text-lg uppercase tracking-wide md:text-2xl" style={{ color: "var(--ink)" }}>
          {player.username}
        </span>
      </div>
      {inGame && state.me?.isHost && state.session!.gameType === "buzz_trivia" ? (
        // the trivia host runs the show, they don't score
        <span className="px-badge font-score px-2 py-0.5 text-sm uppercase tracking-widest md:text-lg" style={{ background: "var(--mustard)", color: "var(--ink)" }}>
          Host
        </span>
      ) : inGame && mine && !state.session?.payload.ttalReveal ? (
        <div className="flex items-center gap-2">
          <span className="font-score text-xs uppercase" style={{ color: "var(--ink-label)" }}>
            {ordinal(mine.place)}
          </span>
          <span className="px-badge font-score px-2 py-0.5 text-base md:text-2xl" style={{ background: "var(--mustard)", color: "var(--ink)" }}>
            <PixelCounter value={mine.score} />
          </span>
        </div>
      ) : (
        <span className="font-display text-base tracking-[0.2em] md:text-xl" style={{ color: "var(--ink-label)" }}>
          {state.room.code}
        </span>
      )}
    </header>
  );
}

export function PlayerGameView({
  code,
  state,
  player,
}: {
  code: string;
  state: RoomStateResponse;
  player: PlayerSession;
}) {
  const session = state.session!;
  const payload = session.payload;
  const myBuzzOrder = state.me?.buzzOrder ?? null;
  const iAmAnswering = session.currentPlayerId === state.me?.playerId;
  // my buzz was spent on a wrong answer: out until the next question
  const iAmOut = !iAmAnswering && Boolean(state.buzzes?.find((b) => b.playerId === state.me?.playerId)?.usedAttempt);

  switch (session.state) {
    case "COLLECTING":
      // keyed by turn index so each new round starts with a blank form
      return (
        <TtalStatementForm
          key={session.questionIndex}
          code={code}
          token={player.token}
          state={state}
        />
      );
    case "VOTING":
      return <TtalVotePanel key={session.phaseId} code={code} token={player.token} state={state} />;
    case "WYR_CHOOSING":
      return <WyrChoosePanel key={session.questionIndex} code={code} token={player.token} state={state} />;
    case "MLT_VOTING":
      return <MltVotePanel code={code} token={player.token} state={state} />;
    case "HOL_VOTING":
      return <HolVotePanel code={code} token={player.token} state={state} />;
    case "HOL_REVEAL":
      return <HolRevealPanel state={state} />;
    case "GTP_ANSWERING":
      return <GtpAnswerForm key={session.questionIndex} code={code} token={player.token} state={state} />;
    case "GTP_GUESSING":
      return <GtpGuessPanel code={code} token={player.token} state={state} />;
    case "TANK_PITCHING":
      return <TankPitchPhone state={state} />;
    case "TANK_INVESTING":
      return <TankInvestPhone code={code} token={player.token} state={state} />;
    case "CHARADES_ACTING": {
      const charadesRound = session.payload.charadesRound;
      if (state.me?.playerId === charadesRound?.actorId) {
        return <CharadesActPhone state={state} />;
      }
      return <CharadesGuessPhone code={code} token={player.token} state={state} />;
    }
    case "NUM_SUBMITTING":
      return <NumSubmitPhone code={code} token={player.token} state={state} />;
    case "NUM_GUESSING":
      return <NumGuessPhone code={code} token={player.token} state={state} />;
    case "REVEAL":
      if (session.gameType === "wyr") return <WyrRevealPanel state={state} />;
      if (session.gameType === "mlt") return <MltRevealPanel state={state} />;
      if (session.gameType === "gtp") return <GtpRevealPanel state={state} />;
      if (session.gameType === "tank") return <TankRevealPhone state={state} />;
      if (session.gameType === "charades") return <CharadesRevealPhone state={state} />;
      if (session.gameType === "num") return <NumRevealPhone state={state} />;
      return <TtalRevealPanel state={state} />;
    case "QUESTION_PREVIEW":
      // Keep the buzzer in place but inactive until the question lands.
      if (session.gameType === "buzz_trivia") {
        return (
          <BuzzButton
            code={code}
            token={player.token}
            buzzOrder={myBuzzOrder}
            avatarId={player.avatarId}
            hint={`Get ready for question ${session.questionIndex + 1}…`}
          />
        );
      }
      return (
        <div className="flex flex-col items-center gap-3 text-center">
          <Mascot avatarId={player.avatarId} size={96} />
          <p className="font-hand animate-pulse text-2xl opacity-80">
            Get ready for question {session.questionIndex + 1}…
          </p>
        </div>
      );
    case "BUZZ_OPEN":
    case "PLAYER_BUZZED": {
      const attempt = payload.buzz?.attempt ?? (payload.results?.length ?? 0) + 1;
      const points = ATTEMPT_POINTS[attempt - 1];
      const turn = `${attempt === 1 ? "You're up!" : "Your steal!"} · ${points} pts`;
      if (iAmAnswering) {
        if (session.hostMode === "virtual") {
          return (
            <AnswerInput
              state={state}
              turn={turn}
              code={code}
              token={player.token}
              phaseId={session.phaseId}
              open={Boolean(payload.buzz?.answerOpen)}
              avatarId={player.avatarId}
            />
          );
        }
        return (
          <div className="px-pop flex flex-col items-center gap-3 text-center">
            <Mascot avatarId={player.avatarId} expression="buzzed" size={128} />
            <motion.p
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ repeat: Infinity, duration: 0.9, ease: (t) => Math.round(t * 4) / 4 }}
              className="font-display text-4xl uppercase"
              style={{ color: "var(--mustard)" }}
            >
              {turn}
            </motion.p>
            <p className="font-hand text-2xl">{payload.question?.text}</p>
            <p className="font-hand text-xl opacity-80">Say it out loud!</p>
          </div>
        );
      }
      const answering = state.players.find(p => p.id === session.currentPlayerId);
      if (answering && !iAmOut && (!session.settings.retriesEnabled || attempt >= session.settings.maxRetries)) {
        return <div className="text-center" role="status">
          <Mascot avatarId={answering.avatarId} expression="buzzed" size={96} className="mx-auto" />
          <p className="font-display text-2xl">{answering.username} is answering</p>
          <p className="font-hand text-xl">No steals left this question.</p>
        </div>;
      }
      return (
        <BuzzButton code={code} token={player.token} buzzOrder={myBuzzOrder} avatarId={player.avatarId}
          out={iAmOut} questionIndex={session.questionIndex}
          hint={answering ? `${answering.username} is up. Buzz to queue for a steal!` : `Buzz for ${points} points!`} />
      );
    }
    case "SHOW_ANSWER": {
      const mineResult = (payload.results ?? (payload.lastResult ? [payload.lastResult] : []))
        .find(r => r.playerId === state.me?.playerId);
      return (
        <div className="flex flex-col items-center gap-4 text-center">
          {mineResult ? (
            mineResult.correct ? (
              <div className="px-pop flex flex-col items-center gap-4">
                <FxOnMount preset="sparkle" color="leaf" />
                <Mascot avatarId={player.avatarId} expression="correct" size={128} />
                <Stamp color="green" size="lg">+{mineResult.points}!</Stamp>
              </div>
            ) : (
              <div className="px-shake flex flex-col items-center gap-4">
                <Mascot avatarId={player.avatarId} expression="incorrect" size={128} />
                <Stamp color="red" size="lg">
                  {mineResult.points < 0 ? `${mineResult.points}!` : "Nope!"}
                </Stamp>
              </div>
            )
          ) : (
            <p className="font-hand text-2xl opacity-70">The answer was…</p>
          )}
          <TapedLabel color="var(--p-leaf-1)">
            <span className="font-display text-3xl" style={{ color: "var(--ink)" }}>
              {payload.answer?.text}
            </span>
          </TapedLabel>
        </div>
      );
    }
    case "SCOREBOARD":
      return (
        <div className={session.gameType === "ttal" && state.players.length > 5 ? "max-h-[48dvh] overflow-y-auto p-2" : ""}>
          <h2 className="font-display mb-3 text-center text-3xl uppercase">Scores</h2>
          <Scoreboard
            players={state.players}
            scores={state.scores}
            highlightPlayerId={state.me?.playerId}
            compact
          />
        </div>
      );
    default:
      return null;
  }
}

// Virtual host mode: the buzzed player types their answer (PRD §9, §17).
// Typing stays locked (server-enforced) until the host finishes talking.
function AnswerInput({
  state,
  turn,
  phaseId,
  code,
  token,
  open,
  avatarId,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
  turn: string;
  phaseId?: string;
  open: boolean;
  avatarId: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, { type: "SUBMIT_ANSWER", text: text.trim() }, token, phaseId);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="px-pop flex flex-col items-center gap-3 text-center">
        <Mascot avatarId={avatarId} expression="buzzed" size={128} />
        <motion.p
          className="font-display text-3xl uppercase leading-tight"
          style={{ color: "var(--mustard)" }}
        >
          {turn}
        </motion.p>
        <p className="font-hand animate-pulse text-2xl opacity-80">
          Shh… the host is talking
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-center gap-4">
      <motion.p
        className="font-display text-center text-3xl uppercase leading-tight"
        style={{ color: "var(--mustard)" }}
      >
        {turn}
      </motion.p>
      <PhaseTimerBar state={state} />
      <p className="font-hand text-center text-xl leading-tight">{state.session?.payload.question?.text}</p>
      <Panel className="w-full p-3">
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={120}
          aria-label="Your answer"
          placeholder="your answer…"
          autoComplete="off"
          autoCorrect="off"
          className="font-hand h-12 w-full bg-transparent text-center text-2xl outline-none placeholder:opacity-40"
          style={{ color: "var(--ink)" }}
        />
        <ScribbleUnderline className="mx-auto w-4/5" color="var(--teal)" />
      </Panel>
      <RoughButton type="submit" className="w-full py-4 text-2xl" disabled={busy || !text.trim()}>
        {busy ? "Checking…" : "Send it!"}
      </RoughButton>
      {error && <p className="font-hand text-lg" style={{ color: "var(--coral)" }}>{error}</p>}
    </form>
  );
}

function BuzzButton({
  code,
  token,
  buzzOrder,
  avatarId,
  out = false,
  hint,
  questionIndex,
}: {
  questionIndex?: number;
  code: string;
  token: string;
  buzzOrder: number | null;
  avatarId: string;
  out?: boolean;
  hint?: string;
}) {
  const [cooldown, setCooldown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buzzed = buzzOrder !== null;
  const disabled = questionIndex === undefined || buzzed || cooldown;

  const btnRef = useRef<HTMLButtonElement>(null);
  async function buzz() {
    if (disabled) return;
    fx.at(btnRef.current, "dust");
    setCooldown(true);
    setError(null);
    // 2-second visual cooldown so it can't be spammed (PRD §17)
    const cooldownTimer = setTimeout(() => setCooldown(false), 2000);
    try {
      await sendAction(code, { type: "BUZZ_IN", questionIndex }, token);
    } catch (err) {
      const message = (err as Error).message;
      if (message.includes("Not allowed in state")) {
        // jumped the gun before buzzing opened, no penalty, no noise
        clearTimeout(cooldownTimer);
        setCooldown(false);
      } else if (!message.includes("already buzzed")) {
        setError(message);
      }
    }
  }

  if (buzzed || out) return <BuzzedCard order={buzzOrder ?? 0} avatarId={avatarId} out={out} />;

  // stays "BUZZ!" even while someone else is answering, buzzing then simply
  // queues you for the steal (which only matters when retries are on)
  return (
    <div className="flex flex-col items-center gap-5">
      {/* the big physical button: base ring + cap that visibly depresses */}
      <button
        ref={btnRef}
        onClick={buzz}
        disabled={disabled}
        aria-label="Buzz"
        className="px-btn buzz-btn font-display relative h-60 w-60 select-none text-5xl uppercase tracking-wide md:h-72 md:w-72 md:text-6xl"
        data-state={cooldown ? "cooldown" : undefined}
      >
        <span className="px-4 leading-tight">BUZZ!</span>
      </button>
      {hint && (
        <p className="font-hand px-plate text-center text-xl">{hint}</p>
      )}
      {error && <p className="font-hand text-lg" style={{ color: "var(--coral)" }}>{error}</p>}
    </div>
  );
}

// medal colours by buzz place: gold, silver, bronze, then grape
const BUZZ_RAMPS = ["mustard", "steel", "rust"] as const;

/** After buzzing: a pixel medal with your place in the queue (or "out" after a miss). */
function BuzzedCard({ order, avatarId, out }: { order: number; avatarId: string; out: boolean }) {
  const ramp = out ? "steel" : (BUZZ_RAMPS[order - 1] ?? "grape");
  const line = out
    ? "One try per question. Watch for the answer!"
    : order === 1
      ? "You're first! Get ready to answer."
      : `Stay ready! You’re in line for a steal.`;
  return (
    <div className="px-pop flex flex-col items-center gap-6 text-center" role="status">
      <Mascot avatarId={avatarId} expression={out ? "incorrect" : "buzzed"} size={128} />
      <div
        className="px-frame px-light buzz-medal"
        data-out={out ? "" : undefined}
        style={{
          ["--m1" as string]: `var(--p-${ramp}-1)`,
          ["--m2" as string]: `var(--p-${ramp}-2)`,
          ["--m3" as string]: `var(--p-${ramp}-3)`,
          ["--m4" as string]: `var(--p-${ramp}-4)`,
        }}
      >
        <span className="font-score buzz-medal-label">{out ? "Missed it" : "You buzzed"}</span>
        <span className="font-score buzz-medal-rank">{out ? "OUT" : ordinal(order)}</span>
      </div>
      <p className="px-plate font-hand max-w-xs text-xl leading-snug">{line}</p>
    </div>
  );
}

function GameOverPhone({
  state,
  onLeave,
  isHost,
}: {
  state: RoomStateResponse;
  onLeave: () => void;
  isHost: boolean;
}) {
  // rank against the frozen final standings so leavers don't shift placings
  const { players, scores } = finalPlayersAndScores(state);
  const ranked = rankPlayers(players, scores);
  const mine = ranked.find((p) => p.id === state.me?.playerId);
  const won = mine?.place === 1 && !isHost;
  const myAvatar = players.find((p) => p.id === state.me?.playerId)?.avatarId;

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {won && <Confetti count={50} />}
      {myAvatar && (
        <Mascot avatarId={myAvatar} expression={won ? "winner" : "idle"} size={128} />
      )}
      <p className="font-display text-4xl uppercase">Game over!</p>
      {mine && !isHost && (
        <p className="font-hand text-2xl">
          You finished <span className="font-display" style={{ color: "var(--mustard)" }}>{ordinal(mine.place)}</span>{" "}
          with <PixelCounter value={mine.score} className="font-display" /> points
        </p>
      )}
      <div className={cn("w-full", ["wyr", "ttal"].includes(state.session!.gameType) && players.length > 5 && "max-h-[38dvh] overflow-y-auto p-2")}>
        <Scoreboard players={players} scores={scores} highlightPlayerId={state.me?.playerId} compact />
      </div>
      <RoughButton className="mt-2 px-8 py-3 text-xl" onClick={onLeave}>
        Leave game
      </RoughButton>
    </div>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

// fires one FX preset at its parent once, on mount (phones: sparkles/pops only, never shake)
function FxOnMount({ preset, color }: { preset: "sparkle" | "dust"; color?: "leaf" | "mustard" }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    fx.at(ref.current?.parentElement, preset, { color });
  }, [preset, color]);
  return <span ref={ref} hidden />;
}
