"use client";

import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { DoneCheck } from "@/components/cartoon/DoneCheck";
import { useEffect, useRef, useState } from "react";
import { fx, hitStop, shake, aboveHead, atFeet } from "@/components/pixel/fx";
import { IconCheck, IconX } from "@/components/pixel/icons";
import { LockedStamp, useLockInSparkle } from "@/components/screens/NumViews";
import { motion, AnimatePresence } from "framer-motion";
import { Panel, TapedLabel } from "@/components/cartoon/Panel";
import { Stamp } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Mascot } from "@/components/cartoon/Mascot";
import { sendAction } from "@/lib/gameClient";
import type { RoomStateResponse, GameAction } from "@/lib/game/types";

// ── Main screen ───────────────────────────────────────────────────────────────

export function GtpAnsweringView({ state }: { state: RoomStateResponse }) {
  const { session, players, gtp } = state;
  const round = session!.payload.gtpRound;
  const submittedIds = new Set(gtp?.submittedPlayerIds ?? []);
  const rowRef = useRef<HTMLDivElement>(null);
  useLockInSparkle(rowRef, gtp?.submittedPlayerIds ?? []);

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <Panel tape className="px-pop w-full max-w-3xl px-10 py-6 text-center">
        {round?.mode === "fill_blank" ? (
          <>
            <p className="font-score mb-1 text-base uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>Fill in the blank</p>
            <p className="font-display text-3xl leading-snug">{round.promptText}</p>
          </>
        ) : (
          <>
            <p className="font-score mb-1 text-base uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>Answer the question</p>
            <p className="font-display text-3xl leading-snug">{round?.promptText}</p>
          </>
        )}
      </Panel>

      <PhaseTimerBar state={state} />

      <div className="px-plate font-hand text-xl">
        <span className="font-score text-base">{submittedIds.size}/{players.length}</span> answered
      </div>

      <div ref={rowRef} className="flex flex-wrap justify-center gap-4">
        {players.map((p, i) => (
          <div key={p.id} data-pid={p.id} className="px-pop relative flex flex-col items-center gap-1" style={{ "--i": i } as React.CSSProperties}>
            <Mascot avatarId={p.avatarId} size={64} animate={false} className="px-tv3" />
            <span className="nameplate font-display max-w-28 truncate px-2 py-0.5 text-sm uppercase">{p.username}</span>
            {submittedIds.has(p.id) && (
              <DoneCheck />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function GtpGuessingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players, gtp } = state;
  const round = session!.payload.gtpRound;
  const guessing = session!.payload.gtpGuessing;
  if (!guessing) return null;

  const guessesIn = gtp?.guessesIn ?? 0;
  const guessersNeeded = gtp?.guessersNeeded ?? 0;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <p className="px-plate font-score text-center text-base uppercase tracking-[0.2em]">
        Answer {(round?.answerIndex ?? 0) + 1} of {round?.totalAnswers}, who wrote this?
      </p>

      <Panel tape key={round?.answerIndex} className="px-pop w-full max-w-3xl px-10 py-8 text-center">
        {round?.mode === "fill_blank" && (
          <p className="font-hand mb-2 text-lg" style={{ color: "var(--ink-label)" }}>{round.promptText.replace("___", "___")}</p>
        )}
        <p className="font-display text-4xl leading-snug">
          &ldquo;{guessing.answerText}&rdquo;
        </p>
      </Panel>

      <PhaseTimerBar state={state} />

      <div className="px-plate font-hand text-xl"><span className="font-score text-base">{guessesIn}/{guessersNeeded}</span> guessed</div>

      <div className="flex flex-wrap justify-center gap-4">
        <AnimatePresence>
          {players.map((p, i) => (
            <motion.div key={p.id} className="px-pop flex flex-col items-center gap-1" style={{ "--i": i } as React.CSSProperties}>
              <Mascot avatarId={p.avatarId} size={64} animate={false} className="px-tv3" />
              <span className="nameplate font-display max-w-28 truncate px-2 py-0.5 text-sm uppercase">{p.username}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {isOwner && (
        <RoughButton onClick={() => act({ type: "REVEAL_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          Reveal →
        </RoughButton>
      )}
    </div>
  );
}

export function GtpRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const reveal = session!.payload.gtpReveal;
  const round = session!.payload.gtpRound;
  const authorRef = useRef<HTMLDivElement>(null);
  const guessersRef = useRef<HTMLDivElement>(null);
  const beatKey = `${session!.questionIndex}:${round?.answerIndex}`;
  // unmask: impact on the author, then each guesser cheers or puffs
  useEffect(() => {
    const t = setTimeout(() => {
      hitStop(80);
      shake(1);
      fx.at(aboveHead(authorRef.current), "impactFlash");
      fx.at(aboveHead(authorRef.current), "burst", { color: "mustard" });
      guessersRef.current?.querySelectorAll<HTMLElement>("[data-pid]").forEach((el) => {
        fx.at(el.dataset.right ? aboveHead(el) : atFeet(el), el.dataset.right ? "sparkle" : "smoke", el.dataset.right ? { color: "leaf", count: 8 } : {});
      });
    }, 300);
    return () => clearTimeout(t);
  }, [beatKey]);
  if (!reveal) return null;

  const author = players.find((p) => p.id === reveal.answerPlayerId);
  const isLastAnswer = round ? round.answerIndex + 1 >= round.totalAnswers : false;
  const isLastPrompt = session!.questionIndex + 1 >= session!.questionCount;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <TapedLabel color="var(--cream)" className="px-pop text-center max-w-2xl">
        <p className="font-display text-3xl">&ldquo;{reveal.answerText}&rdquo;</p>
      </TapedLabel>

      {author && (
        <div className="flex flex-col items-center gap-2">
          <p className="px-plate font-hand text-xl">Written by…</p>
          <div ref={authorRef}><Mascot avatarId={author.avatarId} size={96} expression="correct" className="px-tv4" /></div>
          <Stamp color="green" size="lg">{author.username}!</Stamp>
        </div>
      )}

      {reveal.guesses.length > 0 && (
        <div ref={guessersRef} className="flex flex-wrap justify-center gap-4">
          {reveal.guesses.map((g, i) => {
            const p = players.find((pl) => pl.id === g.guesserId);
            if (!p) return null;
            const ok = g.guessedId === reveal.answerPlayerId;
            return (
              <div key={g.guesserId} data-pid={g.guesserId} data-right={ok ? "" : undefined} className="px-pop flex flex-col items-center gap-1" style={{ "--i": i + 3 } as React.CSSProperties}>
                <Mascot avatarId={p.avatarId} size={64} expression={ok ? "correct" : "incorrect"} className="px-tv3" />
                <span className="chip inline-flex items-center gap-1" style={ok ? { background: "var(--p-leaf-4)" } : undefined}>
                  {ok ? <IconCheck size={16} /> : <IconX size={16} />}
                  {p.username}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {isOwner && (
        <RoughButton onClick={() => act({ type: "NEXT_ROUND" })} className="mt-2 px-8 py-3 text-xl">
          {isLastAnswer && isLastPrompt ? "Final scores →" : isLastAnswer ? "Scoreboard →" : "Next answer →"}
        </RoughButton>
      )}
    </div>
  );
}

// ── Player phone ──────────────────────────────────────────────────────────────

export function GtpAnswerForm({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const round = state.session!.payload.gtpRound;
  const hasSubmitted = state.me?.hasSubmitted;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, { type: "SUBMIT_GTP_ANSWER", text: text.trim() }, token, state.session?.phaseId);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (hasSubmitted) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <LockedStamp>Submitted!</LockedStamp>
        <p className="font-hand text-xl" style={{ color: "var(--cream-muted)" }}>Waiting for everyone else…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <TapedLabel color="var(--mustard)" className="px-pop text-center">
        {round?.mode === "fill_blank" ? (
          <p className="font-display text-lg">{round.promptText}</p>
        ) : (
          <>
            <p className="font-score text-xs uppercase tracking-widest" style={{ color: "var(--p-mustard-5)" }}>Your answer</p>
            <p className="font-display text-xl">{round?.promptText}</p>
          </>
        )}
      </TapedLabel>
      <textarea
        className="px-input w-full resize-none p-3 font-hand text-xl"
        style={{ background: "var(--card-white)", color: "var(--ink)", minHeight: 90 }}
        placeholder={round?.mode === "fill_blank" ? "…" : "Type your answer"}
        value={text}
        maxLength={120}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }}
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <RoughButton onClick={(e) => { fx.at(e.currentTarget, "dust"); void submit(); }} disabled={busy || !text.trim()} className="w-full py-3 text-xl">
        {busy ? "Submitting…" : "Submit"}
      </RoughButton>
    </div>
  );
}

export function GtpGuessPanel({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const { session, players, me } = state;
  const guessing = session!.payload.gtpGuessing;
  const round = session!.payload.gtpRound;
  const myId = me?.playerId;
  const myGuess = me?.myGtpGuess;

  const [voteError, setVoteError] = useState("");
  if (me?.isGtpAuthor) return <p className="font-display text-center text-2xl">Your answer! Keep a straight face.</p>;

  async function guess(targetId: string, el: HTMLElement) {
    if (myGuess) return;
    fx.at(el, "sparkle", { color: "mustard", count: 8 });
    setVoteError("");
    try {
      await sendAction(code, { type: "GUESS_GTP_PLAYER", playerId: targetId }, token, state.session?.phaseId);
    } catch (err) {
      setVoteError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {voteError && <p role="alert" className="font-hand text-center">{voteError}</p>}
      <p className="font-hand text-center text-lg opacity-80">
        Answer {(round?.answerIndex ?? 0) + 1} of {round?.totalAnswers}
      </p>
      <TapedLabel color="var(--cream)" className="px-pop text-center mb-2">
        <p className="font-display text-xl">
          &ldquo;{guessing?.answerText}&rdquo;
        </p>
      </TapedLabel>
      <p className="font-hand text-center text-base opacity-70">Who wrote this?</p>
      <div className="grid grid-cols-2 gap-3">
        {players
          .filter((p) => p.id !== myId)
          .map((p) => {
            const chosen = myGuess === p.id;
            return (
              <button
                key={p.id}
                onClick={(e) => void guess(p.id, e.currentTarget)}
                disabled={!!myGuess}
                className={`panel-paper relative flex flex-col items-center gap-1 p-3 active:translate-y-[var(--px)] ${chosen ? "px-pop" : ""}`}
                style={{
                  // opaque palette dim for the ones you didn't pick
                  background: chosen ? "var(--mustard)" : myGuess ? "var(--p-cream-3)" : "var(--cream)",
                }}
              >
                <Mascot avatarId={p.avatarId} size={64} animate={false} />
                <span className="font-hand min-w-0 max-w-full truncate text-sm">{p.username}</span>
                {chosen && <span className="px-badge absolute -right-2 -top-2 p-1" style={{ background: "var(--teal)", color: "var(--ink)" }}><IconCheck size={16} /></span>}
              </button>
            );
          })}
      </div>
      {myGuess && <p className="font-hand text-center text-base opacity-70">Waiting for reveal…</p>}
    </div>
  );
}

export function GtpRevealPanel({ state }: { state: RoomStateResponse }) {
  const { session, players, me } = state;
  const reveal = session!.payload.gtpReveal;
  if (!reveal) return <p className="font-hand text-center text-xl opacity-70">Revealing…</p>;

  const author = players.find((p) => p.id === reveal.answerPlayerId);
  const iCorrect = reveal.correctGuesserIds.includes(me?.playerId ?? "");
  const iAmAuthor = me?.playerId === reveal.answerPlayerId;
  const fooledCount = reveal.guesses.filter((g) => g.guessedId !== reveal.answerPlayerId).length;

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className="font-hand text-xl opacity-80">Written by…</p>
      {author && <Mascot avatarId={author.avatarId} size={64} expression="correct" />}
      <Stamp color="green" size="lg">{author?.username ?? "?"}</Stamp>
      {iAmAuthor ? (
        <p className="font-display text-3xl" style={{ color: "var(--mustard)" }}>
          {fooledCount > 0 ? `+${fooledCount * reveal.writerPoints} pts for fooling ${fooledCount}!` : "Nobody fooled"}
        </p>
      ) : iCorrect ? (
        <LockedStamp>+{reveal.guesserPoints} pts!</LockedStamp>
      ) : (
        <p className="font-hand text-lg opacity-70">Didn&apos;t get it this time!</p>
      )}
    </div>
  );
}
