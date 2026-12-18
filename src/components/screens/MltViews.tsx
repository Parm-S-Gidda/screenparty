"use client";

import { DoneCheck } from "@/components/cartoon/DoneCheck";
import { motion, AnimatePresence } from "framer-motion";
import { Panel, TapedLabel } from "@/components/cartoon/Panel";
import { Stamp, StampPop } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Mascot } from "@/components/cartoon/Mascot";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { useEffect, useRef, useState } from "react";
import { fx, hitStop, shake, aboveHead } from "@/components/pixel/fx";
import { IconCheck } from "@/components/pixel/icons";
import { LockedStamp, useLockInSparkle } from "@/components/screens/NumViews";
import { sendAction } from "@/lib/gameClient";
import { cn } from "@/lib/utils";
import type { RoomStateResponse, GameAction } from "@/lib/game/types";

// ── Main screen ───────────────────────────────────────────────────────────────

export function MltVotingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players, mlt } = state;
  const payload = session!.payload;
  const prompt = payload.mltRound?.promptText ?? "";
  const submittedIds = new Set(mlt?.submittedVoterIds ?? []);
  const total = players.length;
  const voted = submittedIds.size;
  const isVirtual = session!.hostMode === "virtual";
  const rowRef = useRef<HTMLDivElement>(null);
  useLockInSparkle(rowRef, mlt?.submittedVoterIds ?? []);

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <Panel tape className="px-pop w-full max-w-3xl px-10 py-6 text-center">
        <p className="font-score mb-2 text-base uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>
          Most Likely To…
        </p>
        <p className="font-display text-4xl leading-tight md:text-5xl">
          {prompt}
        </p>
      </Panel>

      <PhaseTimerBar state={state} />

      <div className="px-plate font-hand text-xl">
        <span className="font-score text-base">{voted}/{total}</span> voted
      </div>

      <div ref={rowRef} className="flex flex-wrap justify-center gap-4">
        <AnimatePresence>
          {players.map((p, i) => (
            <motion.div
              key={p.id}
              data-pid={p.id}
              className="px-pop relative flex flex-col items-center gap-1"
              style={{ "--i": i } as React.CSSProperties}
            >
              <Mascot avatarId={p.avatarId} size={64} animate={false} className="px-tv3" />
              <span className="nameplate font-display max-w-28 truncate px-2 py-0.5 text-sm uppercase">{p.username}</span>
              {submittedIds.has(p.id) && (
                <DoneCheck />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {isOwner && !isVirtual && (
        <RoughButton onClick={() => act({ type: "REVEAL_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          Reveal →
        </RoughButton>
      )}
    </div>
  );
}

export function MltRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const reveal = session!.payload.mltReveal;
  const round = session!.payload.mltRound;
  const rowRef = useRef<HTMLDivElement>(null);
  const topKey = `${session!.questionIndex}:${reveal?.topPlayerIds.join(",") ?? ""}`;
  // the pick lands: burst + spotlight sparkle on each top player
  useEffect(() => {
    if (!reveal?.topPlayerIds.length) return;
    const t = setTimeout(() => {
      hitStop(75);
      shake(1);
      rowRef.current?.querySelectorAll("[data-top]").forEach((el) => {
        fx.at(aboveHead(el), "burst", { color: "mustard" });
        fx.at(el, "shockwave", { color: "mustard" });
        fx.at(aboveHead(el), "sparkle", { color: "cream" });
      });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per reveal
  }, [topKey]);
  if (!reveal) return null;

  const topIds = new Set(reveal.topPlayerIds);
  const voteCounts = new Map<string, number>();
  for (const v of reveal.votes) {
    voteCounts.set(v.targetId, (voteCounts.get(v.targetId) ?? 0) + 1);
  }

  const sorted = [...players].sort(
    (a, b) => (voteCounts.get(b.id) ?? 0) - (voteCounts.get(a.id) ?? 0)
  );

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <TapedLabel color="var(--mustard)" className="px-pop text-center">
        <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--p-mustard-5)" }}>Most Likely To…</p>
        <p className="font-display text-3xl">{round?.promptText}</p>
      </TapedLabel>

      <div ref={rowRef} className="flex flex-wrap items-end justify-center gap-5">
        {sorted.map((p, i) => {
          const count = voteCounts.get(p.id) ?? 0;
          const isTop = topIds.has(p.id);
          return (
            <div
              key={p.id}
              data-top={isTop ? "" : undefined}
              className="px-pop relative flex flex-col items-center gap-1"
              style={{ "--i": i } as React.CSSProperties}
            >
              <Mascot avatarId={p.avatarId} size={isTop ? 96 : 64} expression={isTop ? "correct" : "idle"} animate={isTop} className={isTop ? "px-tv4" : "px-tv3"} />
              <span className={cn("nameplate font-display max-w-32 truncate uppercase", isTop ? "px-3 text-lg" : "px-2 py-0.5 text-sm")} style={isTop ? { color: "var(--mustard)" } : undefined}>{p.username}</span>
              {count > 0 && (
                <span
                  className={isTop ? "px-badge px-2 py-1 text-xs tabular-nums" : "chip tabular-nums"}
                  style={isTop ? { background: "var(--mustard)", color: "var(--ink)" } : undefined}
                >
                  {count} vote{count !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {reveal.topPlayerIds.length === 1 && (
        <StampPop color="green">
          <span className="font-score text-sm">
            {players.find((p) => p.id === reveal.topPlayerIds[0])?.username} wins!
          </span>
        </StampPop>
      )}
      {reveal.topPlayerIds.length > 1 && (
        <StampPop color="mustard">
          <span className="font-score text-sm">It&apos;s a tie, no points!</span>
        </StampPop>
      )}

      {isOwner && session!.hostMode !== "virtual" && (
        <RoughButton onClick={() => act({ type: "NEXT_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          {session!.questionIndex + 1 >= session!.questionCount ? "Scores →" : "Next →"}
        </RoughButton>
      )}
    </div>
  );
}

// ── Player phone ──────────────────────────────────────────────────────────────

export function MltVotePanel({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const { players, me } = state;
  const myId = me?.playerId;
  const myVote = me?.myMltVoteTarget;
  const [voteError, setVoteError] = useState("");
  async function vote(targetId: string, el: HTMLElement) {
    if (myVote) return;
    fx.at(el, "sparkle", { color: "mustard", count: 8 });
    setVoteError("");
    try {
      await sendAction(code, { type: "VOTE_MLT", targetPlayerId: targetId }, token, state.session?.phaseId);
    } catch (err) {
      setVoteError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {voteError && <p role="alert" className="font-hand text-center">{voteError}</p>}
      <TapedLabel color="var(--mustard)" className="px-pop mb-2 text-center">
        <p className="font-display text-xl">
          {state.session!.payload.mltRound?.promptText}
        </p>
      </TapedLabel>
      <p className="font-hand text-center text-lg opacity-80">Tap who fits best!</p>
      <div className="grid grid-cols-2 gap-3">
        {players
          .filter((p) => p.id !== myId)
          .map((p) => {
            const chosen = myVote === p.id;
            return (
              <button
                key={p.id}
                onClick={(e) => void vote(p.id, e.currentTarget)}
                disabled={!!myVote}
                className={`panel-paper relative flex flex-col items-center gap-1 p-3 active:translate-y-[var(--px)] ${chosen ? "px-pop" : ""}`}
                style={{
                  // opaque palette dim for the ones you didn't pick
                  background: chosen ? "var(--mustard)" : myVote ? "var(--p-cream-3)" : "var(--cream)",
                }}
              >
                <Mascot avatarId={p.avatarId} size={64} animate={false} expression={chosen ? "correct" : "idle"} />
                <span className="font-hand min-w-0 max-w-full truncate text-base">{p.username}</span>
                {chosen && <span className="px-badge absolute -right-2 -top-2 p-1" style={{ background: "var(--teal)", color: "var(--ink)" }}><IconCheck size={16} /></span>}
              </button>
            );
          })}
      </div>
      {myVote && (
        <p className="font-hand text-center text-base" style={{ color: "var(--cream-muted)" }}>Locked in. Waiting for others…</p>
      )}
    </div>
  );
}

export function MltRevealPanel({ state }: { state: RoomStateResponse }) {
  const { session, players, me } = state;
  const reveal = session!.payload.mltReveal;
  if (!reveal) return <p className="font-hand text-center text-xl opacity-70">Revealing…</p>;

  const myVote = me?.myMltVoteTarget;
  const isTie = reveal.topPlayerIds.length > 1;
  const iWonWithVote = !isTie && myVote && reveal.winnerVoterIds.includes(me!.playerId);
  const topName = isTie
    ? "It's a tie!"
    : (players.find((p) => p.id === reveal.topPlayerIds[0])?.username ?? "");

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {topName ? (
        <>
          <p className="font-hand text-xl opacity-80">The group picked…</p>
          <Stamp color={isTie ? "mustard" : iWonWithVote ? "green" : "ink"} size="lg">{topName}!</Stamp>
          {isTie ? (
            <p className="font-hand text-lg opacity-70">No points for a tie!</p>
          ) : iWonWithVote ? (
            <LockedStamp>+{reveal.voterPoints} pts!</LockedStamp>
          ) : (
            <p className="font-hand text-lg opacity-70">
              {myVote === reveal.topPlayerIds[0] ? "You called it!" : "Better luck next round!"}
            </p>
          )}
        </>
      ) : (
        <p className="font-hand text-xl opacity-70">Nobody voted, no points!</p>
      )}
    </div>
  );
}
