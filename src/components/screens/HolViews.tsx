"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Panel, TapedLabel } from "@/components/cartoon/Panel";
import { Stamp, StampPop } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { Mascot } from "@/components/cartoon/Mascot";
import { fx, hitStop, shake, aboveHead, atFeet } from "@/components/pixel/fx";
import { IconArrowDown, IconArrowUp } from "@/components/pixel/icons";
import { LockedStamp, RollIn } from "@/components/screens/NumViews";
import { sendAction } from "@/lib/gameClient";
import type { RoomStateResponse, GameAction } from "@/lib/game/types";

// ── Main screen ───────────────────────────────────────────────────────────────

export function HolVotingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players, hol } = state;
  const round = session!.payload.holRound;
  if (!round) return null;
  const voted = hol?.submittedVoterIds.length ?? 0;
  const total = players.length;

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <p className="px-pop px-plate font-score text-center text-base uppercase tracking-[0.2em]">Is the right value higher or lower?</p>

      {/* both cards stretch to the taller one and share one layout: label, unit, value chip */}
      <div className="grid w-full max-w-4xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-3 sm:gap-6">
        {/* Left item */}
        <Panel className="px-pop px-stagger flex h-full min-w-0 flex-col items-center gap-2 break-words px-3 py-6 text-center sm:px-6">
          <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--ink-label)" }}>Left</p>
          <p className="font-display text-2xl leading-tight">{round.leftLabel}</p>
          <span className="font-hand mt-auto text-lg" style={{ color: "var(--ink-label)" }}>{round.leftUnit}</span>
          <span className="px-frame font-score px-3 py-2 text-base tabular-nums" style={{ background: "var(--mustard)" }}>
            {round.leftValue !== null ? round.leftValue.toLocaleString() : "?"}
          </span>
        </Panel>

        {/* VS */}
        <div className="px-pop flex flex-col items-center justify-center gap-1" style={{ "--i": 1 } as React.CSSProperties}>
          <span className="font-score text-[32px]" style={{ color: "var(--mustard)" }}>VS</span>
        </div>

        {/* Right item */}
        <div className="px-pop flex" style={{ "--i": 2 } as React.CSSProperties}>
        <Panel className="flex w-full min-w-0 flex-col items-center gap-2 break-words px-3 py-6 text-center sm:px-6">
          <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--ink-label)" }}>Right</p>
          <p className="font-display text-2xl leading-tight">{round.rightLabel}</p>
          <span className="font-hand mt-auto text-lg" style={{ color: "var(--ink-label)" }}>{round.rightUnit}</span>
          <span className="px-frame px-dark font-score px-3 py-2 text-base" style={{ background: "var(--p-ink-3)", color: "var(--mustard)" }}>?</span>
        </Panel>
        </div>
      </div>

      <PhaseTimerBar state={state} />

      <div className="px-plate font-hand text-xl">{voted} / {total} voted</div>

      {isOwner && (
        <RoughButton onClick={() => act({ type: "REVEAL_ROUND" })} className="px-8 py-3 text-xl">
          Reveal →
        </RoughButton>
      )}
    </div>
  );
}

export function HolRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const reveal = session!.payload.holReveal;
  const round = session!.payload.holRound;
  const [landed, setLanded] = useState(false);
  const arrowRef = useRef<HTMLDivElement>(null);
  const votersRef = useRef<HTMLDivElement>(null);
  const beatKey = `${session!.questionIndex}:${round?.openedAt}`;

  // the right number rolls up, then the arrow slams down and the voters react
  useEffect(() => {
    const t = setTimeout(() => setLanded(true), 900);
    return () => clearTimeout(t);
  }, [beatKey]);
  useEffect(() => {
    if (!landed || !reveal) return;
    const t = setTimeout(() => {
      hitStop(75);
      shake(1);
      fx.at(arrowRef.current, "shockwave", { color: reveal.majority === reveal.correctAnswer ? "teal" : "tomato" });
      votersRef.current?.querySelectorAll<HTMLElement>("[data-pid]").forEach((el) => {
        fx.at(el.dataset.right ? aboveHead(el) : atFeet(el), el.dataset.right ? "sparkle" : "smoke", el.dataset.right ? { color: "leaf", count: 8 } : {});
      });
    }, 40);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once when the arrow lands
  }, [landed]);

  if (!reveal) return null;

  const isLast = session!.questionIndex + 1 >= session!.questionCount;
  const correct = reveal.majority !== "tie" && reveal.majority === reveal.correctAnswer;
  const tone = correct ? "var(--teal)" : "var(--coral)";
  const right = new Set(reveal.correctVoterIds);

  return (
    <div className="flex w-full flex-col items-center gap-6">
      {/* both cards stretch to the taller one and share one layout: label, unit, value chip */}
      <div className="grid w-full max-w-4xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-3 sm:gap-6">
        <Panel className="flex min-w-0 flex-col items-center gap-2 break-words px-3 py-6 text-center sm:px-6">
          <p className="font-display text-xl">{round?.leftLabel}</p>
          <span className="px-frame font-score px-3 py-2 text-2xl tabular-nums" style={{ background: "var(--card-white)" }}>
            {reveal.leftValue.toLocaleString()}
          </span>
          <span className="font-hand text-lg" style={{ color: "var(--ink-label)" }}>{round?.leftUnit}</span>
        </Panel>

        <div ref={arrowRef} className="flex h-16 w-16 items-center justify-center">
          {landed && (
            <span className="px-pop" style={{ color: tone }}>
              {reveal.correctAnswer === "higher" ? <IconArrowUp size={64} outline="var(--p-ink-4)" /> : <IconArrowDown size={64} outline="var(--p-ink-4)" />}
            </span>
          )}
        </div>

        <Panel className="flex min-w-0 flex-col items-center gap-2 break-words px-3 py-6 text-center sm:px-6">
          <p className="font-display text-xl">{round?.rightLabel}</p>
          <span
            className="px-frame font-score px-3 py-2 text-2xl tabular-nums"
            style={{ background: landed ? tone : "var(--card-white)" }}
          >
            <RollIn value={reveal.rightValue} />
          </span>
          <span className="font-hand text-lg" style={{ color: "var(--ink-label)" }}>{round?.rightUnit}</span>
        </Panel>
      </div>

      {reveal.votes.length > 0 && (
        <div ref={votersRef} className="flex flex-wrap justify-center gap-5">
          {reveal.votes.map((v, i) => {
            const p = players.find((pl) => pl.id === v.playerId);
            if (!p) return null;
            const ok = right.has(v.playerId);
            return (
              <div
                key={v.playerId}
                data-pid={v.playerId}
                data-right={ok ? "" : undefined}
                className="px-pop flex flex-col items-center gap-1"
                style={{ "--i": i } as React.CSSProperties}
              >
                <Mascot avatarId={p.avatarId} size={64} expression={!landed ? "idle" : ok ? "correct" : "incorrect"} className="px-tv3" />
                <span className="chip inline-flex items-center gap-1">
                  {v.vote === "higher" ? <IconArrowUp size={16} /> : <IconArrowDown size={16} />}
                  {p.username}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {landed &&
        (reveal.majority !== "tie" ? (
          <StampPop color={correct ? "green" : "red"}>
            {correct ? `Majority got it! +${reveal.voterPoints} pts` : `Majority was wrong!`}
          </StampPop>
        ) : (
          <StampPop color="mustard">It&apos;s a tie, no points!</StampPop>
        ))}

      {isOwner && (
        <RoughButton onClick={() => act({ type: "SHOW_SCOREBOARD" })} className="mt-2 px-8 py-3 text-xl">
          {isLast ? "Final scores →" : "Scores →"}
        </RoughButton>
      )}
    </div>
  );
}

// ── Player phone ──────────────────────────────────────────────────────────────

export function HolVotePanel({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const round = state.session!.payload.holRound;
  const myVote = state.me?.myHolVote;

  const [voteError, setVoteError] = useState("");
  async function vote(v: "higher" | "lower", el: HTMLElement) {
    if (myVote) return;
    fx.at(el, "sparkle", { color: "mustard", count: 8 });
    el.classList.add("px-pop");
    setVoteError("");
    try {
      await sendAction(code, { type: "VOTE_HOL", vote: v }, token, state.session?.phaseId);
    } catch (err) {
      setVoteError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col items-center gap-5">
      {voteError && <p role="alert" className="font-hand text-center">{voteError}</p>}
      <TapedLabel color="var(--cream)" className="px-pop mb-2 text-center max-w-xs">
        <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--ink-label)" }}>Right side ({round?.rightUnit})</p>
        <p className="font-display text-xl">{round?.rightLabel}</p>
      </TapedLabel>

      <p className="font-hand text-center text-lg opacity-80">
        {round?.leftValue !== null
          ? `Left is ${round?.leftValue?.toLocaleString()} ${round?.leftUnit}, is the right value…`
          : "Is the right value…"}
      </p>

      <div className="flex w-full gap-4">
        {(["higher", "lower"] as const).map((v) => (
          <motion.button
            key={v}
            whileTap={{ scale: 0.92 }}
            onClick={(e) => void vote(v, e.currentTarget)}
            disabled={!!myVote}
            className="btn-rough flex flex-1 flex-col items-center gap-1 py-4 text-2xl uppercase tracking-wider"
            style={{
              background: myVote === v ? "var(--mustard)" : myVote ? "var(--p-ink-2)" : "var(--cream)",
              color: myVote && myVote !== v ? "var(--p-cream-4)" : "var(--ink)",
            }}
          >
            {v === "higher" ? <IconArrowUp size={32} /> : <IconArrowDown size={32} />}
            {v === "higher" ? "Higher" : "Lower"}
          </motion.button>
        ))}
      </div>

      {myVote && <p className="font-hand text-center text-base" style={{ color: "var(--cream-muted)" }}>Locked in. Waiting for reveal…</p>}
    </div>
  );
}

export function HolRevealPanel({ state }: { state: RoomStateResponse }) {
  const reveal = state.session!.payload.holReveal;
  const myVote = state.me?.myHolVote;
  if (!reveal) return <p className="font-hand text-center text-xl opacity-70">Revealing…</p>;

  const iCorrect = myVote && myVote === reveal.correctAnswer && reveal.majority !== "tie";

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className="font-hand text-xl opacity-80">
        The right side was {reveal.correctAnswer}!
      </p>
      <RollIn value={reveal.rightValue} className="font-score text-2xl tabular-nums" style={{ color: "var(--mustard)" }} />
      {iCorrect ? (
        <LockedStamp>+{reveal.voterPoints} pts!</LockedStamp>
      ) : (
        <div className="px-shake"><Stamp color="red" size="lg">
          {myVote ? (myVote !== reveal.correctAnswer ? "Wrong side!" : "Tie, no points") : "No vote"}
        </Stamp></div>
      )}
    </div>
  );
}
