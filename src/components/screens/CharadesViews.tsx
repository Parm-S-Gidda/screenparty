"use client";

import { useEffect, useRef, useState } from "react";
import { afterimage, fx, hitStop, shake, aboveHead, atFeet } from "@/components/pixel/fx";
import { LockedStamp, RollIn } from "@/components/screens/NumViews";
import { Panel, TapedLabel } from "@/components/cartoon/Panel";
import { Stamp, StampPop } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Mascot } from "@/components/cartoon/Mascot";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { sendAction } from "@/lib/gameClient";
import type { RoomStateResponse, GameAction } from "@/lib/game/types";

// ── Main screen ───────────────────────────────────────────────────────────────

export function CharadesActingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const round = session!.payload.charadesRound;
  if (!round) return null;
  const actor = players.find((p) => p.id === round.actorId);

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="px-pop flex flex-col items-center gap-2">
        {actor && <div className="px-float"><Mascot avatarId={actor.avatarId} size={96} expression="buzzed" className="px-tv4" /></div>}
        <p className="px-plate font-score text-base uppercase tracking-[0.2em]">Acting out</p>
        <p className="nameplate font-display px-4 text-3xl" style={{ color: "var(--mustard)" }}>{actor?.username}</p>
      </div>

      <Panel tape className="px-pop px-10 py-5 text-center">
        <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--ink-label)" }}>Category</p>
        <p className="font-display text-4xl">{round.category}</p>
        <p className="font-hand mt-1 text-lg" style={{ color: "var(--ink-body)" }}>No speaking allowed!</p>
      </Panel>

      <PhaseTimerBar state={state} />

      <p className="px-plate font-hand text-xl">Guesses coming in on phones…</p>

      {isOwner && (
        <RoughButton onClick={() => act({ type: "REVEAL_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          Time&apos;s up →
        </RoughButton>
      )}
    </div>
  );
}

export function CharadesRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const reveal = session!.payload.charadesReveal;
  const actorRef = useRef<HTMLDivElement>(null);
  const winnerRef = useRef<HTMLDivElement>(null);
  const beatKey = `${session!.questionIndex}:${reveal?.winnerId ?? "none"}`;
  // got it: burst on the guesser, the actor teleports out of character with a
  // ghost trail; nobody: the actor deflates in a puff
  useEffect(() => {
    const t = setTimeout(() => {
      if (winnerRef.current) {
        hitStop(80);
        shake(1);
        fx.at(aboveHead(winnerRef.current), "burst", { color: "teal" });
        fx.at(winnerRef.current, "shockwave", { color: "teal" });
        fx.at(actorRef.current, "teleport");
        if (actorRef.current) afterimage(actorRef.current, 250);
      } else {
        fx.at(atFeet(actorRef.current), "smoke");
      }
    }, 300);
    return () => clearTimeout(t);
  }, [beatKey]);
  if (!reveal) return null;

  const actor = players.find((p) => p.id === reveal.actorId);
  const winner = reveal.winnerId ? players.find((p) => p.id === reveal.winnerId) : null;
  const isLast = session!.questionIndex + 1 >= session!.questionCount;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <TapedLabel color="var(--mustard)" className="px-pop text-center">
        <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--ink)" }}>The word was…</p>
        <p className="font-display text-5xl">{reveal.word}</p>
      </TapedLabel>

      <div className="flex flex-wrap items-end justify-center gap-6 sm:gap-10">
        <div className="px-pop flex flex-col items-center gap-2" style={{ "--i": 2 } as React.CSSProperties}>
          <div ref={actorRef}>{actor && <Mascot avatarId={actor.avatarId} size={96} expression={winner ? "correct" : "incorrect"} className="px-tv4" />}</div>
          <span className="chip">{actor?.username} · actor</span>
          {winner && <Stamp color="green" size="md">+<RollIn value={reveal.actorPoints} delay={400} /></Stamp>}
        </div>
        {winner && (
          <div className="px-pop flex flex-col items-center gap-2" style={{ "--i": 3 } as React.CSSProperties}>
            <div ref={winnerRef}><Mascot avatarId={winner.avatarId} size={96} expression="winner" className="px-tv4" /></div>
            <span className="chip" style={{ background: "var(--p-leaf-4)" }}>{winner.username}</span>
            <Stamp color="green" size="md">+<RollIn value={reveal.guesserPoints} delay={400} /></Stamp>
          </div>
        )}
      </div>

      {winner ? (
        <StampPop color="green">{winner.username} guessed it!</StampPop>
      ) : (
        <StampPop color="red">Nobody guessed in time!</StampPop>
      )}

      {isOwner && (
        <RoughButton onClick={() => act({ type: "NEXT_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          {isLast ? "Final scores →" : "Next round →"}
        </RoughButton>
      )}
    </div>
  );
}

// ── Player phone ──────────────────────────────────────────────────────────────

export function CharadesActPhone({ state }: { state: RoomStateResponse }) {
  const { session, me } = state;
  const round = session!.payload.charadesRound;
  const charadesWord = me?.charadesWord;

  return (
    <div className="flex flex-col items-center gap-5 text-center">
      <Stamp color="green" size="lg">You&apos;re acting!</Stamp>

      {charadesWord ? (
        <TapedLabel color="var(--mustard)" className="px-pop text-center">
          <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--p-mustard-5)" }}>Your word</p>
          <p className="font-display text-5xl leading-tight">{charadesWord}</p>
          <p className="font-hand text-base" style={{ color: "var(--ink-body)" }}>{round?.category}</p>
        </TapedLabel>
      ) : (
        <p className="font-hand text-xl opacity-70">Loading your word…</p>
      )}

      <p className="font-hand text-xl opacity-80">Act it out, no talking!</p>
    </div>
  );
}

export function CharadesGuessPhone({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const round = state.session!.payload.charadesRound;
  const { players, me } = state;
  const actor = players.find((p) => p.id === round?.actorId);
  const amActor = me?.playerId === round?.actorId;
  const [guess, setGuess] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<string | null>(null);

  if (amActor) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        {actor && <Mascot avatarId={actor.avatarId} size={64} expression="buzzed" />}
        <p className="font-display text-3xl uppercase">Act it out!</p>
        <p className="font-hand text-xl opacity-70">No speaking, let them guess!</p>
      </div>
    );
  }

  async function submitGuess() {
    if (busy || !guess.trim()) return;
    setBusy(true);
    const g = guess.trim();
    setGuess("");
    setLast(g);
    try {
      await sendAction(code, { type: "SUBMIT_CHARADES_GUESS", text: g }, token, state.session?.phaseId);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1">
        {actor && <Mascot avatarId={actor.avatarId} size={64} expression="buzzed" />}
        <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--cream-muted)" }}>Category: {round?.category}</p>
      </div>

      {last && (
        <p key={last} className="px-pop font-hand text-center text-base" style={{ color: "var(--cream-muted)" }}>Last guess: &ldquo;{last}&rdquo;</p>
      )}

      <input
        className="px-input w-full p-3 font-hand text-2xl"
        style={{ background: "var(--card-white)", color: "var(--ink)" }}
        placeholder="Type your guess…"
        value={guess}
        maxLength={60}
        autoCapitalize="off"
        autoComplete="off"
        onChange={(e) => setGuess(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void submitGuess(); } }}
      />
      <RoughButton onClick={(e) => { fx.at(e.currentTarget, "dust"); void submitGuess(); }} disabled={busy || !guess.trim()} className="w-full py-3 text-xl">
        Guess!
      </RoughButton>
    </div>
  );
}

export function CharadesRevealPhone({ state }: { state: RoomStateResponse }) {
  const { session, players, me } = state;
  const reveal = session!.payload.charadesReveal;
  if (!reveal) return <p className="font-hand text-center text-xl opacity-70">Revealing…</p>;

  const iWinner = me?.playerId === reveal.winnerId;
  const iActor = me?.playerId === reveal.actorId;

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--cream-muted)" }}>The word was…</p>
      <Stamp color={reveal.winnerId ? "green" : "ink"} size="lg">{reveal.word}</Stamp>
      {iWinner && <LockedStamp>You got it! +{reveal.guesserPoints}</LockedStamp>}
      {iActor && reveal.winnerId && (
        <p className="font-display text-3xl" style={{ color: "var(--mustard)" }}>
          They guessed it! +{reveal.actorPoints} pts!
        </p>
      )}
      {iActor && !reveal.winnerId && (
        <p className="font-hand text-xl opacity-70">Nobody guessed in time</p>
      )}
      {!iWinner && !iActor && (
        <p className="font-hand text-xl opacity-70">
          {reveal.winnerId
            ? `${players.find((p) => p.id === reveal.winnerId)?.username} got it first!`
            : "Nobody got it this round!"}
        </p>
      )}
    </div>
  );
}
