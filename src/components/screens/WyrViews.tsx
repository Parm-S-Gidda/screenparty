"use client";

import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { AvatarBadge } from "@/components/game/AvatarBadge";
import { sendAction } from "@/lib/gameClient";
import type { GameAction, RoomStateResponse } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { PixelCounter, fx, hitStop, shake } from "@/components/pixel/fx";

// Majority Would You Rather, main screen + phone views.

// flat screen-print paper colours per side
const SIDE_FILL = { a: "var(--teal)", b: "var(--tomato)" } as const;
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
  const answered = state.wyr?.submittedPlayerIds.length ?? 0;

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <h2 className="font-display text-center text-3xl uppercase tracking-wide sm:text-5xl">Would you rather…</h2>
      <div className="grid w-full max-w-4xl grid-cols-1 items-stretch gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <OptionPanel side="a" text={round.optionA} />
        <div className="font-display flex items-center justify-center text-4xl" style={{ color: "var(--mustard)" }}>
          VS
        </div>
        <OptionPanel side="b" text={round.optionB} />
      </div>
      <PhaseTimerBar state={state} />
      <p className="px-plate font-hand text-center text-xl sm:text-2xl">
        Pick your side and call the majority on your phone!
      </p>
      <div className="flex flex-wrap items-center justify-center gap-6">
        <p className="px-plate font-score text-base uppercase tracking-wider tabular-nums sm:text-xl">
          <PixelCounter value={answered} /> of {state.players.length} answered
        </p>
        {isOwner && session.hostMode === "self" && answered > 0 && (
          <Button variant="outline" onClick={() => act({ type: "REVEAL_ROUND" })}>
            Reveal now
          </Button>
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
      className="panel-paper px-dark px-pop relative flex min-h-28 min-w-0 items-center justify-center p-4 text-center sm:min-h-36 sm:p-6"
      style={dim ? SIDE_DIM[side] : { background: SIDE_FILL[side], color: "var(--cream)" }}
    >
      <p className="font-display text-balance break-words text-2xl leading-tight sm:text-3xl md:text-4xl">
        {text}
      </p>
      {pct !== undefined && (
        <span
          className="px-badge px-pop font-score absolute -right-3 -top-4 px-2 py-0.5 text-2xl tabular-nums"
          style={{ background: dim ? "var(--cream)" : "var(--mustard)", color: "var(--ink)", "--i": 8 } as React.CSSProperties}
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

  const sideOf = (side: "a" | "b") =>
    reveal.choices.filter((c) => c.choice === side).map((c) => c.playerId);
  const totalVotes = reveal.countA + reveal.countB;
  const pctOf = (count: number) => (totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0);

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center gap-8">
      <h2 className="font-display text-center text-3xl uppercase tracking-wide sm:text-4xl">
        {reveal.majority === "tie" ? "It's a dead tie!" : "The majority says…"}
      </h2>

      <div className="grid w-full max-w-4xl grid-cols-1 items-stretch gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {(["a", "b"] as const).map((side, i) => (
          <div key={side} className={cn("flex min-w-0 flex-col gap-3", i === 1 && "order-3")}>
            <OptionPanel
              side={side}
              text={side === "a" ? round.optionA : round.optionB}
              dim={reveal.majority !== "tie" && reveal.majority !== side}
              pct={pctOf(side === "a" ? reveal.countA : reveal.countB)}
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
              <div className="flex flex-wrap justify-center gap-2">
                {sideOf(side).map((playerId) => {
                  const p = state.players.find((pl) => pl.id === playerId);
                  return p ? <AvatarBadge key={playerId} avatarId={p.avatarId} size="sm" className="px-s2 px-tv3" /> : null;
                })}
              </div>
            </motion.div>
          </div>
        ))}
        <div className="font-display order-2 flex items-start justify-center text-4xl sm:pt-12" style={{ color: "var(--mustard)" }}>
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
        transition={{ delay: 1 }}
        className="px-plate font-hand text-center text-xl sm:text-2xl"
      >
        {!reveal.teamMajorities && reveal.majority === "tie" ? (
          <span className="text-muted-foreground">No majority, nobody scores this round!</span>
        ) : (
          <span style={{ color: "var(--p-leaf-2)" }}>
            {reveal.correctPredictorIds.length} called it (+{reveal.predictorPoints} each)
          </span>
        )}
      </motion.p>

      {isOwner && session.hostMode === "self" && (
        <Button size="lg" className="font-bold" onClick={() => act({ type: "SHOW_SCOREBOARD" })}>
          {isLast ? "Final results" : "Show scoreboard"}
        </Button>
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

  if (state.me?.hasSubmitted) {
    const answered = state.wyr?.submittedPlayerIds.length ?? 0;
    return (
      <div className="px-pop flex flex-col items-center gap-3 text-center">
        <p ref={lockedRef} className="font-display text-3xl uppercase">Locked in!</p>
        <p className="font-hand animate-pulse text-xl text-muted-foreground">
          Waiting for the rest… {answered} of {state.players.length}
        </p>
      </div>
    );
  }

  async function submit() {
    if (!choice || !prediction || busy) return;
    fx.at(lockRef.current, "dust");
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, { type: "SUBMIT_WYR", choice, prediction }, token);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="font-display text-center text-2xl uppercase tracking-wide">Which would YOU rather?</p>
        <div className="flex gap-2">
          <OptionButton text={round.optionA} side="a" selected={choice === "a"} onPick={() => setChoice("a")} />
          <OptionButton text={round.optionB} side="b" selected={choice === "b"} onPick={() => setChoice("b")} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="font-display text-center text-2xl uppercase tracking-wide">
          {teamsEnabled
            ? `What will ${otherTeamName} pick?`
            : "What will the majority pick?"}
        </p>
        <div className="flex gap-2">
          <OptionButton text={round.optionA} side="a" selected={prediction === "a"} onPick={() => setPrediction("a")} />
          <OptionButton text={round.optionB} side="b" selected={prediction === "b"} onPick={() => setPrediction("b")} />
        </div>
      </div>

      {error && <p className="text-center text-sm text-destructive">{error}</p>}
      <Button
        ref={lockRef}
        size="lg"
        className="h-14 text-lg font-bold"
        disabled={!choice || !prediction || busy}
        onClick={submit}
      >
        {busy ? "Sending…" : "Lock it in"}
      </Button>
    </div>
  );
}

function OptionButton({
  side,
  text,
  selected,
  onPick,
}: {
  side: "a" | "b";
  text: string;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={cn("panel-paper font-hand min-h-11 min-w-0 flex-1 break-words p-3 text-center text-base leading-snug active:translate-y-1 sm:text-lg", selected && "px-dark px-pop")}
      style={selected ? { background: SIDE_FILL[side], color: "var(--cream)" } : { background: "var(--cream)", color: "var(--ink)" }}
    >
      {text}
    </button>
  );
}

// Phone result held back briefly so the main screen's reveal (dim, counts,
// percentages) lands first and nobody's phone spoils it.
const WYR_UNVEIL_MS = 4000;

export function WyrRevealPanel({ state }: { state: RoomStateResponse }) {
  const [unveiled, setUnveiled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setUnveiled(true), WYR_UNVEIL_MS);
    return () => clearTimeout(timer);
  }, []);
  const session = state.session!;
  const reveal = session.payload.wyrReveal;
  if (!reveal) return null;

  if (!unveiled) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <motion.p
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          className="font-display text-3xl uppercase"
        >
          The votes are in…
        </motion.p>
        <p className="font-hand animate-pulse text-xl text-muted-foreground">
          Eyes on the big screen!
        </p>
      </div>
    );
  }
  const me = state.me?.playerId ?? "";
  const myChoice = reveal.choices.find((c) => c.playerId === me)?.choice;
  const calledIt = reveal.correctPredictorIds.includes(me);
  const withMajority = reveal.majority !== "tie" && myChoice === reveal.majority;
  const teams = Boolean(reveal.teamMajorities);

  return (
    <div className="px-pop flex flex-col items-center gap-4 text-center">
      {!teams && reveal.majority === "tie" ? (
        <p className="font-display text-3xl uppercase text-muted-foreground">Dead tie, no points!</p>
      ) : calledIt ? (
        <p className="font-display text-3xl uppercase" style={{ color: "var(--p-leaf-2)" }}>
          You called {teams ? "the other team" : "the majority"}! +{reveal.predictorPoints}
        </p>
      ) : (
        <p className="font-display text-3xl uppercase text-destructive">
          {teams ? "The other team surprised you…" : "Majority went the other way…"}
        </p>
      )}
      {myChoice && reveal.majority !== "tie" && (
        <p className="font-hand text-xl text-muted-foreground">
          {withMajority ? "You voted with the crowd" : "You went your own way"}
        </p>
      )}
    </div>
  );
}
