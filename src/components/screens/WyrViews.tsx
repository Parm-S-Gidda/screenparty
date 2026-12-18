"use client";

import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { IconCheck } from "@/components/pixel/icons";
import { WYR_POINTS } from "@/lib/constants";
import { AvatarBadge } from "@/components/game/AvatarBadge";
import { sendAction } from "@/lib/gameClient";
import type { GameAction, RoomStateResponse } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { PixelCounter, fx, hitStop, shake } from "@/components/pixel/fx";

// Majority Would You Rather, main screen + phone views.

// flat screen-print paper colours per side
const SIDE_FILL = { a: "var(--p-teal-4)", b: "var(--p-tomato-4)" } as const;
// losing side: same hue two ramp steps down, opaque (never opacity, QA #6)
const SIDE_DIM = {
  a: { background: "var(--p-teal-5)", color: "var(--p-teal-2)" },
  b: { background: "var(--p-tomato-5)", color: "var(--p-tomato-2)" },
} as const;

// --- main screen -------------------------------------------------------------

export function WyrChoosingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const session = state.session!;
  const round = session.payload.wyrRound;
  if (!round) return null;
  const submitted = new Set(state.wyr?.submittedPlayerIds);
  const waiting = state.players.filter((p) => !submitted.has(p.id));
  const answered = state.players.length - waiting.length;

  return (
    <div className="flex w-full flex-col items-center gap-5">
      <h2 className="font-display text-center text-3xl uppercase tracking-wide sm:text-5xl">
        Would you rather…
      </h2>
      <div className="grid w-full max-w-4xl grid-cols-1 items-stretch gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <OptionPanel side="a" text={round.optionA} />
        <div
          className="font-display flex items-center justify-center text-4xl"
          style={{ color: "var(--mustard)" }}
        >
          VS
        </div>
        <OptionPanel side="b" text={round.optionB} />
      </div>
      <PhaseTimerBar state={state} />
      <p className="px-plate font-hand text-center text-xl sm:text-2xl">
        Pick your side, then predict {session.settings.teamsEnabled ? "the other team" : "the majority"} for{" "}
        {WYR_POINTS.correctPrediction} points!
      </p>
      <div className="flex flex-wrap items-center justify-center gap-6">
        <p className="px-plate font-score text-base uppercase tracking-wider tabular-nums sm:text-xl">
          <PixelCounter value={answered} /> of {state.players.length} answered
        </p>
        {answered > 0 && waiting.length > 0 && waiting.length <= 3 && (
          <p className="px-plate font-hand text-xl">
            Waiting for {waiting.map((p) => p.username).join(", ")}
          </p>
        )}
        {isOwner && session.hostMode === "self" && (
          <RoughButton className="min-h-12" onClick={() => act({ type: "REVEAL_ROUND" })}>
            Reveal now
          </RoughButton>
        )}
      </div>
    </div>
  );
}

function OptionPanel({
  side,
  text,
  dim,
  pct,
}: {
  side: "a" | "b";
  text: string;
  dim?: boolean;
  // vote share shown at the top-right corner once the majority is revealed
  pct?: number;
}) {
  return (
    <div
      data-side={side}
      className="panel-paper px-dark px-pop relative flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 p-4 text-center sm:min-h-36 sm:px-6"
      style={dim ? SIDE_DIM[side] : { background: SIDE_FILL[side], color: "var(--cream)" }}
    >
      <span className="font-score text-base uppercase tracking-widest">{side.toUpperCase()}</span>
      <p
        className={cn(
          "font-display max-w-full text-balance leading-tight [overflow-wrap:anywhere]",
          text.length > 56 ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl",
        )}
      >
        {text}
      </p>
      {pct !== undefined && (
        <span
          className="px-badge px-pop font-score absolute -right-3 -top-4 px-2 py-0.5 text-2xl tabular-nums"
          style={
            {
              background: dim ? "var(--cream)" : "var(--mustard)",
              color: "var(--ink)",
              "--i": 8,
            } as React.CSSProperties
          }
        >
          <PixelCounter value={pct} />%
        </span>
      )}
    </div>
  );
}

export function WyrRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const session = state.session!;
  const round = session.payload.wyrRound;
  const reveal = session.payload.wyrReveal;
  // majority lands (once per round): freeze, shockwave + confetti burst from
  // the winning side; a tie just puffs dust over both
  const rootRef = useRef<HTMLDivElement>(null);
  const majority = reveal?.majority;
  const roundIdx = session.questionIndex;
  useEffect(() => {
    if (!majority) return;
    const t = setTimeout(() => {
      const panel = (side: string) => rootRef.current?.querySelector(`[data-side="${side}"]`);
      if (majority === "tie") {
        fx.at(panel("a"), "dust");
        fx.at(panel("b"), "dust");
        return;
      }
      hitStop(75);
      fx.at(panel(majority), "shockwave", { color: "mustard" });
      fx.at(panel(majority), "confetti");
      shake(1);
    }, 500);
    return () => clearTimeout(t);
  }, [majority, roundIdx]);
  if (!round || !reveal) return null;
  const isLast = session.questionIndex + 1 >= session.questionCount;

  const sideOf = (side: "a" | "b") => reveal.choices.filter((c) => c.choice === side).map((c) => c.playerId);
  const totalVotes = reveal.countA + reveal.countB;
  const pctA = totalVotes ? Math.round((100 * reveal.countA) / totalVotes) : 0;
  const winners = state.players.filter((p) => reveal.correctPredictorIds.includes(p.id));
  const calledIt =
    winners.length <= 3 ? winners.map((p) => p.username).join(", ") : `${winners.length} players`;

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center gap-5">
      <h2 className="font-display text-center text-3xl uppercase tracking-wide sm:text-4xl">
        {!totalVotes
          ? "No votes this round"
          : reveal.majority === "tie"
            ? "It’s a tie!"
            : `${reveal.majority.toUpperCase()} wins the vote!`}
      </h2>

      <div className="grid w-full max-w-4xl grid-cols-1 items-stretch gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {(["a", "b"] as const).map((side, i) => (
          <div key={side} className={cn("flex min-w-0 flex-col gap-3", i === 1 && "order-3")}>
            <OptionPanel
              side={side}
              text={side === "a" ? round.optionA : round.optionB}
              dim={reveal.majority !== "tie" && reveal.majority !== side}
              pct={totalVotes ? (side === "a" ? pctA : 100 - pctA) : undefined}
            />
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="flex flex-col items-center gap-2"
            >
              <PixelCounter
                value={side === "a" ? reveal.countA : reveal.countB}
                className={cn("font-score text-5xl", reveal.majority === side && "text-[var(--mustard)]")}
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {sideOf(side)
                  .slice(0, 6)
                  .map((playerId) => {
                    const p = state.players.find((pl) => pl.id === playerId);
                    return p ? (
                      <span key={playerId} title={p.username} className="flex flex-col items-center">
                        <AvatarBadge avatarId={p.avatarId} size="sm" />
                        {totalVotes <= 6 && (
                          <span className="px-plate font-hand max-w-28 truncate">{p.username}</span>
                        )}
                      </span>
                    ) : null;
                  })}
                {sideOf(side).length > 6 && (
                  <span className="px-plate font-score">+{sideOf(side).length - 6}</span>
                )}
              </div>
            </motion.div>
          </div>
        ))}
        <div
          className="font-display order-2 flex items-start justify-center text-4xl sm:pt-12"
          style={{ color: "var(--mustard)" }}
        >
          VS
        </div>
      </div>

      {reveal.teamMajorities && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="font-hand flex flex-wrap justify-center gap-4 text-xl sm:text-2xl"
        >
          <span className="px-plate" style={{ color: "var(--p-tomato-2)" }}>
            Red picked{" "}
            {reveal.teamMajorities.red === "tie"
              ? "a split"
              : reveal.teamMajorities.red === "a"
                ? round.optionA
                : round.optionB}
          </span>
          <span className="px-plate" style={{ color: "var(--p-sky-2)" }}>
            Blue picked{" "}
            {reveal.teamMajorities.blue === "tie"
              ? "a split"
              : reveal.teamMajorities.blue === "a"
                ? round.optionA
                : round.optionB}
          </span>
        </motion.div>
      )}

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.45 }}
        className="px-plate font-hand text-center text-xl sm:text-2xl"
      >
        {!totalVotes ? (
          "Nobody locked in. No points."
        ) : !reveal.teamMajorities && reveal.majority === "tie" ? (
          "No majority. Nobody scores."
        ) : winners.length ? (
          <span style={{ color: "var(--p-leaf-1)" }}>
            {calledIt} called it! +{reveal.predictorPoints}
            {winners.length > 1 && " each"}
          </span>
        ) : (
          "Nobody predicted it. No points."
        )}
      </motion.p>

      {isOwner && session.hostMode === "self" && (
        <RoughButton className="min-h-12" onClick={() => act({ type: "SHOW_SCOREBOARD" })}>
          {isLast ? "Final results" : "Show scoreboard"}
        </RoughButton>
      )}
    </div>
  );
}

// --- phone ---------------------------------------------------------------------

export function WyrChoosePanel({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const round = state.session!.payload.wyrRound;
  const teamsEnabled = state.session!.settings.teamsEnabled ?? false;
  const myTeam = state.players.find((p) => p.id === state.me?.playerId)?.team;
  const otherTeamName = myTeam === "red" ? "Team Blue" : "Team Red";
  const [choice, setChoice] = useState<"a" | "b" | null>(null);
  const [prediction, setPrediction] = useState<"a" | "b" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // locked in: dust off the button, sparkle on the stamp (phones never shake)
  const lockRef = useRef<HTMLButtonElement>(null);
  const lockedRef = useRef<HTMLParagraphElement>(null);
  const locked = Boolean(state.me?.hasSubmitted);
  const wasLocked = useRef(locked);
  useEffect(() => {
    if (!locked || wasLocked.current) return;
    wasLocked.current = true;
    fx.at(lockedRef.current, "sparkle", { count: 4, color: "mustard" });
  }, [locked]);
  if (!round) return null;

  if (locked) {
    return (
      <div className="px-pop flex flex-col items-center gap-4 text-center" role="status">
        <p ref={lockedRef} className="font-display text-3xl uppercase text-[var(--mustard)]">
          Locked in!
        </p>
        <Ballot state={state} />
        <p className="px-plate font-hand text-xl">
          {state.wyr?.submittedPlayerIds.length ?? 0} of {state.players.length} locked in
        </p>
        <PhaseTimerBar state={state} />
      </div>
    );
  }

  async function submit() {
    if (!choice || !prediction || busy) return;
    fx.at(lockRef.current, "dust");
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, { type: "SUBMIT_WYR", choice, prediction }, token, state.session?.phaseId);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <PhaseTimerBar state={state} />
      {(["pick", "predict"] as const).map((step) => {
        const personal = step === "pick";
        const label = personal
          ? "Your pick"
          : teamsEnabled
            ? `Predict ${otherTeamName}`
            : "Predict the majority";
        return (
          <fieldset key={step} disabled={busy} className="min-w-0">
            <legend className="font-display mb-2 w-full text-center text-xl">
              {label}
              {!personal && (
                <span className="block font-score text-sm uppercase text-[var(--mustard)]">
                  +{WYR_POINTS.correctPrediction} if correct
                </span>
              )}
            </legend>
            <div className="flex gap-3">
              {(["a", "b"] as const).map((side) => {
                const selected = (personal ? choice : prediction) === side;
                return (
                  <button
                    key={side}
                    type="button"
                    onClick={() => (personal ? setChoice(side) : setPrediction(side))}
                    aria-pressed={selected}
                    className={cn(
                      "panel-paper flex min-h-20 min-w-0 flex-1 flex-col items-center justify-center gap-2 px-2 py-3 text-center active:translate-y-1 focus-visible:outline-4 focus-visible:outline-[var(--mustard)]",
                      selected && "px-dark px-pop",
                    )}
                    style={
                      selected
                        ? { background: SIDE_FILL[side], color: "var(--cream)" }
                        : { background: "var(--cream)", color: "var(--ink)" }
                    }
                  >
                    <span
                      className="font-score flex items-center gap-2 uppercase"
                      style={{ color: selected ? "var(--cream)" : SIDE_FILL[side] }}
                    >
                      {side.toUpperCase()}
                      {selected && <IconCheck size={16} />}
                    </span>
                    <span className="font-hand max-w-full text-base leading-snug [overflow-wrap:anywhere]">
                      {side === "a" ? round.optionA : round.optionB}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      {error && (
        <p role="alert" className="px-plate text-center text-lg">
          {error}
        </p>
      )}
      <button
        type="button"
        ref={lockRef}
        className="btn-rough font-display min-h-14 w-full text-xl"
        style={{ background: "var(--mustard)", color: "var(--ink)" }}
        disabled={!choice || !prediction || busy}
        onClick={submit}
      >
        {busy ? "Sending…" : "Lock it in"}
      </button>
    </div>
  );
}

// Only the current player's state includes their private prediction.
function Ballot({ state }: { state: RoomStateResponse }) {
  const mine = state.me?.wyrBallot;
  const round = state.session?.payload.wyrRound;
  if (!mine || !round) return null;
  return (
    <div className="flex w-full flex-col gap-3">
      {(
        [
          ["Your pick", mine.choice],
          ["Your prediction", mine.prediction],
        ] as const
      ).map(([label, side]) => (
        <div
          key={label}
          className="panel-paper px-dark flex items-center gap-4 p-4 text-left"
          style={{ background: SIDE_FILL[side], color: "var(--cream)" }}
        >
          <span className="font-display text-3xl uppercase">{side.toUpperCase()}</span>
          <div className="min-w-0">
            <p className="font-score text-sm uppercase">{label}</p>
            <p className="font-hand text-lg leading-snug [overflow-wrap:anywhere]">
              {side === "a" ? round.optionA : round.optionB}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function WyrRevealPanel({ state }: { state: RoomStateResponse }) {
  const reveal = state.session?.payload.wyrReveal;
  if (!reveal) return null;
  const me = state.me?.playerId;
  const team = state.players.find((p) => p.id === me)?.team;
  const target = reveal.teamMajorities?.[team === "red" ? "blue" : "red"] ?? reveal.majority;
  const empty = !reveal.countA && !reveal.countB;
  const won = !!me && reveal.correctPredictorIds.includes(me);
  const title = empty
    ? "No votes"
    : !state.me?.wyrBallot
      ? "You sat out"
      : target === "tie"
        ? "It’s a tie!"
        : won
          ? "You called it!"
          : "Missed the call";
  return (
    <div className="px-pop flex flex-col items-center gap-4 text-center" role="status">
      <h2 className="font-display text-3xl" style={{ color: won ? "var(--p-leaf-1)" : "var(--mustard)" }}>
        {title}
      </h2>
      <p className="px-plate font-hand text-xl">
        {!empty &&
          (target === "tie"
            ? "No majority"
            : `${reveal.teamMajorities ? "Other team" : "Majority"} picked ${target.toUpperCase()}`)}
        {!empty && " · "}
        {won ? `+${reveal.predictorPoints}` : 0} points
      </p>
      <Ballot state={state} />
    </div>
  );
}
