"use client";

import { motion } from "framer-motion";
import { Panel, TapedLabel } from "@/components/cartoon/Panel";
import { Stamp, StampPop } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Mascot } from "@/components/cartoon/Mascot";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { useEffect, useRef, useState } from "react";
import { fx, hitStop, shake, flash, aboveHead, atFeet } from "@/components/pixel/fx";
import { IconCheck, IconX } from "@/components/pixel/icons";
import { LockedStamp, RollIn } from "@/components/screens/NumViews";
import { sendAction } from "@/lib/gameClient";
import type { RoomStateResponse, GameAction } from "@/lib/game/types";

// ── Main screen ───────────────────────────────────────────────────────────────

export function TankPitchingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const tankRound = session!.payload.tankRound;
  if (!tankRound) return null;
  const pitcher = players.find((p) => p.id === tankRound.pitcherId);

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="px-pop flex flex-col items-center gap-2">
        {pitcher && <Mascot avatarId={pitcher.avatarId} size={96} expression="buzzed" className="px-tv4" />}
        <p className="px-plate font-score text-base uppercase tracking-[0.2em]">Now pitching</p>
        <p className="nameplate font-display px-4 text-3xl" style={{ color: "var(--mustard)" }}>
          {pitcher?.username ?? "?"}
        </p>
      </div>

      <Panel tape className="px-pop w-full max-w-3xl px-10 py-6 text-center" >
        <p className="font-score mb-1 text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>The pitch</p>
        <p className="font-display text-3xl leading-tight">{tankRound.productName}</p>
        <p className="font-hand mt-2 text-xl leading-snug" style={{ color: "var(--ink-body)" }}>{tankRound.tagline}</p>
      </Panel>

      <PhaseTimerBar state={state} />

      {isOwner && (
        <RoughButton onClick={() => act({ type: "REVEAL_ROUND" })} className="px-8 py-3 text-xl">
          Open Investing →
        </RoughButton>
      )}
    </div>
  );
}

export function TankInvestingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players, tank } = state;
  const tankRound = session!.payload.tankRound;
  if (!tankRound) return null;

  const pitcher = players.find((p) => p.id === tankRound.pitcherId);
  const investmentsIn = tank?.investmentsIn ?? 0;
  const investorsNeeded = tank?.investorsNeeded ?? 0;

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="px-pop flex items-center gap-4">
        {pitcher && <Mascot avatarId={pitcher.avatarId} size={64} className="px-tv3" />}
        <div className="px-plate">
          <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--cream-muted)" }}>Pitch by {pitcher?.username}</p>
          <p className="font-display text-2xl" style={{ color: "var(--cream)" }}>{tankRound.productName}</p>
        </div>
      </div>

      <Panel className="px-pop w-full max-w-3xl px-8 py-5 text-center">
        <p className="font-hand text-2xl" style={{ color: "var(--ink-body)" }}>{tankRound.tagline}</p>
      </Panel>

      <p className="px-pop font-display text-4xl uppercase" style={{ color: "var(--mustard)", "--i": 2 } as React.CSSProperties}>
        Do you invest?
      </p>

      <PhaseTimerBar state={state} />

      <div className="px-plate font-hand text-xl"><span className="font-score text-base">{investmentsIn}/{investorsNeeded}</span> voted</div>

      {isOwner && (
        <RoughButton onClick={() => act({ type: "REVEAL_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          Reveal →
        </RoughButton>
      )}
    </div>
  );
}

export function TankRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const reveal = session!.payload.tankReveal;
  const pitcherRef = useRef<HTMLDivElement>(null);
  const sharksRef = useRef<HTMLDivElement>(null);
  const beatKey = `${session!.questionIndex}:${reveal?.pitcherId}`;
  // each shark's decision stamps in one by one with a coin sparkle (invest) or a
  // puff (pass); a full house rains confetti on the pitcher
  useEffect(() => {
    if (!reveal) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const els = Array.from(sharksRef.current?.querySelectorAll<HTMLElement>("[data-pid]") ?? []);
    els.forEach((el, i) => {
      timers.push(setTimeout(() => {
        if (el.dataset.in) fx.at(aboveHead(el), "sparkle", { color: "mustard", count: 10 });
        else fx.at(atFeet(el), "dust");
      }, 300 + i * 220));
    });
    timers.push(setTimeout(() => {
      if (reveal.investorCount > 0) {
        hitStop(80);
        shake(1);
        fx.at(aboveHead(pitcherRef.current), "burst", { color: "mustard" });
        if (reveal.investorCount === reveal.investments.length) {
          flash();
          fx.at(aboveHead(pitcherRef.current), "confetti");
        }
      } else {
        fx.at(atFeet(pitcherRef.current), "smoke");
      }
    }, 300 + els.length * 220 + 120));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per pitch
  }, [beatKey]);
  if (!reveal) return null;

  const pitcher = players.find((p) => p.id === reveal.pitcherId);
  const isLast = session!.questionIndex + 1 >= session!.questionCount;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <div className="px-pop flex flex-col items-center gap-2">
        <div ref={pitcherRef}>
          {pitcher && <Mascot avatarId={pitcher.avatarId} size={96} expression={reveal.investorCount > 0 ? "correct" : "incorrect"} className="px-tv4" />}
        </div>
        <p className="nameplate font-display px-3 text-2xl" style={{ color: "var(--cream)" }}>{pitcher?.username}&apos;s pitch</p>
        <TapedLabel color="var(--cream)">
          <p className="font-hand text-xl">{reveal.productName}</p>
        </TapedLabel>
        {reveal.investorCount > 0 && (
          <span className="px-frame font-score mt-1 px-3 py-2 text-2xl" style={{ background: "var(--mustard)", color: "var(--ink)" }}>
            +<RollIn value={reveal.pitcherPoints} delay={300 + reveal.investments.length * 220} />
          </span>
        )}
      </div>

      {reveal.investorCount > 0 ? (
        <StampPop color="green">
          {reveal.investorCount} investor{reveal.investorCount !== 1 ? "s" : ""}! +{reveal.pitcherPoints} pts
        </StampPop>
      ) : (
        <StampPop color="red">No investors this round!</StampPop>
      )}

      <div ref={sharksRef} className="flex flex-wrap justify-center gap-5">
        {reveal.investments.map((inv, i) => {
          const p = players.find((pl) => pl.id === inv.investorId);
          return (
            <div
              key={inv.investorId}
              data-pid={inv.investorId}
              data-in={inv.invested ? "" : undefined}
              className="px-pop flex flex-col items-center gap-1"
              style={{ "--i": 5 + i * 4 } as React.CSSProperties}
            >
              <Mascot avatarId={p?.avatarId ?? "robot"} size={64} expression={inv.invested ? "correct" : "incorrect"} className="px-tv3" />
              <span className="chip inline-flex items-center gap-1" style={inv.invested ? { background: "var(--p-leaf-4)" } : { color: "var(--p-cream-4)" }}>
                {inv.invested ? <IconCheck size={16} /> : <IconX size={16} />}
                {p?.username}
              </span>
            </div>
          );
        })}
      </div>

      {isOwner && (
        <RoughButton onClick={() => act({ type: "NEXT_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          {isLast ? "Final scores →" : "Next pitcher →"}
        </RoughButton>
      )}
    </div>
  );
}

// ── Player phone ──────────────────────────────────────────────────────────────

export function TankPitchPhone({
  state,
}: {
  state: RoomStateResponse;
}) {
  const { session, me, players } = state;
  const tankRound = session!.payload.tankRound;
  if (!tankRound) return null;

  const amPitcher = me?.playerId === tankRound.pitcherId;
  const pitcher = players.find((p) => p.id === tankRound.pitcherId);

  if (amPitcher) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <Stamp color="green" size="lg">You&apos;re pitching!</Stamp>
        <TapedLabel color="var(--mustard)" className="px-pop text-center">
          <p className="font-display text-2xl">{tankRound.productName}</p>
          <p className="font-hand mt-1 text-lg" style={{ color: "var(--ink-body)" }}>{tankRound.tagline}</p>
        </TapedLabel>
        <p className="font-hand text-xl opacity-80">
          Sell it! You have {tankRound.pitchSeconds} seconds on the clock!
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {pitcher && <Mascot avatarId={pitcher.avatarId} size={64} expression="buzzed" />}
      <p className="font-display text-2xl">{pitcher?.username} is pitching…</p>
      <Panel className="px-pop px-6 py-4">
        <p className="font-hand text-xl">{tankRound.tagline}</p>
      </Panel>
      <p className="font-hand text-base opacity-70">Get ready to invest or pass!</p>
    </div>
  );
}

export function TankInvestPhone({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const { session, me } = state;
  const tankRound = session!.payload.tankRound;
  const amPitcher = me?.playerId === tankRound?.pitcherId;
  const myVote = me?.myTankInvestment;

  const [voteError, setVoteError] = useState("");
  async function invest(val: boolean, el: HTMLElement) {
    if (myVote !== null) return;
    fx.at(el, val ? "sparkle" : "dust", { color: "mustard", count: 8 });
    setVoteError("");
    try {
      await sendAction(code, { type: "SUBMIT_TANK_INVESTMENT", invest: val }, token, state.session?.phaseId);
    } catch (err) {
      setVoteError((err as Error).message);
    }
  }

  if (amPitcher) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <Mascot avatarId={me ? "party" : "robot"} size={64} expression="buzzed" />
        <p className="font-display text-3xl uppercase">Waiting for the verdict…</p>
        <p className="font-hand text-xl opacity-70">Will the sharks invest?</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5">
      {voteError && <p role="alert" className="font-hand text-center">{voteError}</p>}
      <TapedLabel color="var(--cream)" className="px-pop text-center">
        <p className="font-display text-2xl">{tankRound?.productName}</p>
        <p className="font-hand mt-1 text-lg" style={{ color: "var(--ink-body)" }}>{tankRound?.tagline}</p>
      </TapedLabel>

      <p className="font-display text-3xl uppercase" style={{ color: "var(--mustard)" }}>Do you invest?</p>

      <div className="flex w-full gap-4">
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={(e) => void invest(true, e.currentTarget)}
          disabled={myVote !== null}
          className="btn-rough flex-1 py-5 text-2xl"
          style={{
            background: myVote === true ? "var(--teal)" : "var(--cream)",
            color: "var(--ink)",
            opacity: myVote !== null && myVote !== true ? 0.4 : 1,
          }}
        >
          Invest
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.92 }}
          onClick={(e) => void invest(false, e.currentTarget)}
          disabled={myVote !== null}
          className="btn-rough flex-1 py-5 text-2xl"
          style={{
            background: myVote === false ? "var(--coral)" : "var(--cream)",
            color: "var(--ink)",
            opacity: myVote !== null && myVote !== false ? 0.4 : 1,
          }}
        >
          Pass
        </motion.button>
      </div>

      {myVote !== null && (
        <p className="px-pop font-hand text-center text-base" style={{ color: "var(--cream-muted)" }}>Vote locked in! Waiting for others…</p>
      )}
    </div>
  );
}

export function TankRevealPhone({ state }: { state: RoomStateResponse }) {
  const { session, me } = state;
  const reveal = session!.payload.tankReveal;
  if (!reveal) return <p className="font-hand text-center text-xl opacity-70">Revealing…</p>;

  const amPitcher = me?.playerId === reveal.pitcherId;
  const myInv = reveal.investments.find((i) => i.investorId === me?.playerId);

  if (amPitcher) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        {reveal.investorCount > 0 ? (
          <>
            <LockedStamp>Deal! +{reveal.pitcherPoints} pts</LockedStamp>
            <p className="font-hand text-xl opacity-80">{reveal.investorCount} shark{reveal.investorCount !== 1 ? "s" : ""} invested!</p>
          </>
        ) : (
          <Stamp color="red" size="lg">No deal this round!</Stamp>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      {reveal.investorCount > 0 ? (
        <p className="font-hand text-xl">{reveal.investorCount} shark{reveal.investorCount !== 1 ? "s" : ""} invested!</p>
      ) : (
        <p className="font-hand text-xl opacity-70">Nobody invested.</p>
      )}
      {myInv?.invested && <LockedStamp>You invested!</LockedStamp>}
      {myInv && !myInv.invested && <Stamp color="ink" size="md">You passed</Stamp>}
    </div>
  );
}
