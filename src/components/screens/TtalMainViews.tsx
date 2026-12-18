"use client";

import { DoneCheck } from "@/components/cartoon/DoneCheck";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TTAL_BEAT_MS } from "@/lib/game/ttalProgress";
import { AvatarBadge } from "@/components/game/AvatarBadge";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { playSfx, preloadSfx } from "@/lib/sfx";
import { PixelCounter, fx, hitStop, flash } from "@/components/pixel/fx";
import type { RoomStateResponse } from "@/lib/game/types";
import { cn } from "@/lib/utils";

// Two Truths and a Lie, main screen views.

const LETTERS = ["A", "B", "C"];

// statement letter chip (A/B/C)
export function LetterChip({
  letter,
  className,
  style,
}: {
  letter: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      className={cn("px-badge font-display flex shrink-0 items-center justify-center", className)}
      style={{ background: "var(--mustard)", color: "var(--ink)", ...style }}
    >
      {letter}
    </span>
  );
}

export function oddLabel(state: RoomStateResponse, capital = false): string {
  const twoLies = state.session?.settings.variation === "two_lies";
  const word = twoLies ? "truth" : "lie";
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

function WaitingFor({ state }: { state: RoomStateResponse }) {
  const ids = state.ttal?.waitingIds;
  if (!ids?.length || ids.length > 3) return null;
  return (
    <p className="px-plate font-hand text-center text-lg">
      Waiting for{" "}
      {state.players
        .filter((p) => ids.includes(p.id))
        .map((p) => p.username)
        .join(", ")}
    </p>
  );
}

export function TtalCollectingView({ state }: { state: RoomStateResponse }) {
  const submitted = new Set(state.ttal?.submittedPlayerIds ?? []);
  const twoLies = state.session?.settings.variation === "two_lies";

  // statements locked in: sparkle on each newly-ready player (ids, so polls never refire)
  const rootRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const submittedKey = [...submitted].sort().join(",");
  useEffect(() => {
    const ids = submittedKey ? submittedKey.split(",") : [];
    const prev = seen.current;
    seen.current = new Set(ids);
    if (!prev) return;
    for (const id of ids) {
      if (!prev.has(id))
        fx.at(rootRef.current?.querySelector(`[data-chip="${id}"]`), "sparkle", { count: 3 });
    }
  }, [submittedKey]);
  const rounds = state.session?.settings.rounds ?? 1;
  const turnsPerRound = rounds > 0 ? (state.session?.questionCount ?? 0) / rounds : 0;
  const roundNumber =
    turnsPerRound > 0 ? Math.floor((state.session?.questionIndex ?? 0) / turnsPerRound) + 1 : 1;

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center gap-4">
      <div className="text-center">
        {rounds > 1 && (
          <p className="font-score text-base uppercase tracking-[0.3em] text-muted-foreground">
            Round {roundNumber} of {rounds}
          </p>
        )}
        <h2 className="font-display text-4xl uppercase tracking-wide md:text-5xl">
          Write {twoLies ? "two lies and a truth" : "two truths and a lie"}!
        </h2>
        <p className="font-hand mt-2 text-2xl text-muted-foreground">
          Write on your phone. Earn 50 points per player you fool.
        </p>
      </div>
      <PhaseTimerBar state={state} />
      <div className="flex max-h-[32vh] flex-wrap justify-center gap-4 overflow-y-auto p-3">
        {state.players.map((p) => (
          <div key={p.id} className="flex w-24 flex-col items-center gap-2">
            <div data-chip={p.id} className={cn("relative", submitted.has(p.id) && "px-bounce")}>
              <AvatarBadge
                avatarId={p.avatarId}
                size="lg"
                className={cn(!submitted.has(p.id) && "opacity-50")}
              />
              {submitted.has(p.id) && <DoneCheck />}
            </div>
            <span className="nameplate max-w-24 truncate px-2 py-0.5 text-sm font-semibold">
              {p.username}
            </span>
          </div>
        ))}
      </div>
      <p className="px-plate font-hand text-2xl">
        {submitted.size} of {state.players.length} ready…
      </p>
      <WaitingFor state={state} />
    </div>
  );
}

export function TtalVotingView({ state }: { state: RoomStateResponse }) {
  const session = state.session!;
  const round = session.payload.ttalRound;
  // decode the reveal sounds before the unveil needs them
  useEffect(() => {
    for (const name of ["hover", "correct", "error", "coin", "collect"] as const) preloadSfx(name);
  }, []);
  if (!round) return null;
  const subject = state.players.find((p) => p.id === round.subjectId);
  const ttal = state.ttal;
  const long = round.statements.some((s) => s.text.length > 65);

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex items-center gap-6">
        <AvatarBadge avatarId={subject?.avatarId ?? ""} size="lg" expression="buzzed" />
        <div>
          <h2 className="font-display text-4xl uppercase tracking-wide md:text-5xl">{subject?.username}</h2>
          <p className="font-hand text-2xl text-muted-foreground">Find the {oddLabel(state)} · 100 points</p>
        </div>
      </div>

      <div className="flex w-full max-w-5xl flex-col gap-3">
        {round.statements.map((s, i) => (
          <motion.div
            key={s.id}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.25 }}
            className="panel-paper panel-grain flex items-center gap-4 bg-card px-5 py-3"
          >
            <LetterChip letter={LETTERS[i]} className="h-11 w-11 text-2xl" />
            <p
              className={cn(
                "font-hand min-w-0 leading-snug [overflow-wrap:anywhere]",
                long ? "text-xl" : "text-3xl",
              )}
            >
              {s.text}
            </p>
          </motion.div>
        ))}
      </div>

      <PhaseTimerBar state={state} />

      <div className="flex flex-wrap items-center justify-center gap-4">
        <p className="px-plate font-score text-base uppercase tracking-wider tabular-nums sm:text-xl">
          <PixelCounter value={ttal?.votesIn ?? 0} /> of {ttal?.votersNeeded ?? 0} votes in
        </p>
        <WaitingFor state={state} />
      </div>
    </div>
  );
}

// Staged unveil: statement by statement, first the voters' avatars pop onto a
// statement, then its border lights up and a TRUE/FALSE badge pops onto the top
// edge. The non-odd statements go first, the odd one (the lie, or the truth in
// two-lies) is saved for last.
export function TtalRevealView({ state }: { state: RoomStateResponse }) {
  const session = state.session!;
  const round = session.payload.ttalRound;
  const reveal = session.payload.ttalReveal;
  const twoLies = session.settings.variation === "two_lies";

  // each statement gets two beats: voters, then the stamp
  const sequence = useMemo(() => {
    if (!round || !reveal?.oddStatementId) return [];
    const others = round.statements.map((s) => s.id).filter((id) => id !== reveal.oddStatementId);
    return [...others, reveal.oddStatementId];
  }, [round, reveal]);
  // one extra beat at the end so the last badge lands before the points show
  const totalPhases = sequence.length * 2 + 1;
  const [phase, setPhase] = useState(0);
  const openedAt = reveal?.openedAt;
  useEffect(() => {
    if (phase >= totalPhases) return;
    const delay = openedAt ? Date.parse(openedAt) + TTAL_BEAT_MS * (phase + 1) - Date.now() : TTAL_BEAT_MS;
    const timer = setTimeout(() => setPhase((p) => p + 1), delay);
    return () => clearTimeout(timer);
  }, [phase, totalPhases, openedAt]);

  // sound for each beat: avatar pops, true/false unveils, then the payouts.
  // playedPhase guards against refires when a state poll swaps object
  // identities; timers only clear on unmount so staggered pops aren't cut off.
  const playedPhase = useRef(0);
  const soundTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const card = (id: string) => rootRef.current?.querySelector(`[data-stmt="${id}"]`);
  useEffect(() => {
    const timers = soundTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    if (!reveal?.oddStatementId || phase === 0 || playedPhase.current >= phase) return;
    // host-driven mode can jump two beats at once (verdict lands as the next
    // statement starts), so catch up on every beat we haven't played yet
    const from = playedPhase.current + 1;
    playedPhase.current = phase;
    for (let beat = from; beat <= phase; beat++) {
      if (beat <= sequence.length * 2) {
        const id = sequence[Math.floor((beat - 1) / 2)];
        if (beat % 2 === 1) {
          // voters land on this statement, one pop per avatar
          const voterCount = reveal.votes.filter((v) => v.statementId === id).length;
          for (let i = 0; i < Math.min(voterCount, 4); i++) {
            soundTimers.current.push(setTimeout(() => playSfx("hover"), i * 120));
          }
        } else {
          // the odd statement is the winning pick (the lie in two-truths, the
          // truth in two-lies), it gets the "correct" chime, the decoys buzz,
          // regardless of which badge label they carry
          playSfx(id === reveal.oddStatementId ? "correct" : "error");
          // the odd one out lands hard; decoys just puff
          if (id === reveal.oddStatementId) {
            hitStop(75);
            flash();
            fx.at(card(id), "impactFlash", { color: "mustard" });
            fx.at(card(id), "burst", { color: twoLies ? "leaf" : "tomato" });
          } else {
            fx.at(card(id), "dust");
          }
        }
      } else {
        // final beat: guessers cash in, then the subject's coins rain down
        if (reveal.correctVoterIds.length > 0) {
          soundTimers.current.push(setTimeout(() => playSfx("coin"), 300));
        }
        reveal.fooledVoterIds.slice(0, 4).forEach((_, i) => {
          soundTimers.current.push(setTimeout(() => playSfx("collect"), 1000 + i * 350));
        });
        if (reveal.subjectPoints > 0) {
          const n = Math.min(4, reveal.fooledVoterIds.length);
          soundTimers.current.push(
            setTimeout(
              () => fx.at(rootRef.current?.querySelector("[data-subject]"), "sparkle", { color: "mustard" }),
              1000 + n * 350,
            ),
          );
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- card/twoLies are stable per round
  }, [phase, sequence, reveal]);

  if (!round || !reveal) return null;
  const subject = state.players.find((p) => p.id === round.subjectId);
  if (session.payload.skipped)
    return <h2 className="font-display text-3xl">Player left · Turn skipped · No points</h2>;
  const long = round.statements.some((s) => s.text.length > 65);
  const done = phase >= totalPhases;

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center gap-5">
      <h2 className="font-display text-3xl uppercase tracking-wide md:text-4xl">
        {subject?.username ?? "Player"} ·{" "}
        {done
          ? `${LETTERS[round.statements.findIndex((s) => s.id === reveal.oddStatementId)]} was the ${oddLabel(state)}`
          : `Find the ${oddLabel(state)}`}
      </h2>

      <div className="flex w-full max-w-5xl flex-col gap-7">
        {round.statements.map((s, i) => {
          const isOdd = s.id === reveal.oddStatementId;
          const isTrue = isOdd ? twoLies : !twoLies;
          const step = sequence.indexOf(s.id);
          const votersShown = phase > step * 2;
          const stamped = phase > step * 2 + 1;
          const voters = reveal.votes.filter((v) => v.statementId === s.id);
          const verdictColor = isTrue ? "var(--p-leaf-4)" : "var(--p-tomato-4)";
          return (
            <div
              key={s.id}
              data-stmt={s.id}
              className="panel-paper relative flex items-center gap-3 px-3 pb-2 pt-4 sm:gap-4 sm:px-5"
              style={
                {
                  background: "var(--cream)",
                  // the frame itself turns the verdict colour, 1 art px wider
                  ...(stamped ? { "--frame": verdictColor, outline: `var(--px) solid ${verdictColor}` } : {}),
                } as React.CSSProperties
              }
            >
              <LetterChip letter={LETTERS[i]} className="h-11 w-11 text-2xl" />
              <p
                className={cn(
                  "font-hand min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]",
                  long ? "text-xl" : "text-2xl",
                )}
                style={{ color: "var(--ink)" }}
              >
                {s.text}
              </p>
              <div className="flex min-h-9 max-w-[40%] flex-wrap justify-end gap-1">
                <AnimatePresence>
                  {votersShown &&
                    voters.slice(0, 3).map((v, vi) => {
                      const voter = state.players.find((p) => p.id === v.voterId);
                      return voter ? (
                        <motion.div
                          key={v.voterId}
                          initial={{ scale: 0, y: -12 }}
                          animate={{ scale: 1, y: 0 }}
                          transition={{ delay: vi * 0.12, type: "spring", stiffness: 400, damping: 18 }}
                        >
                          <AvatarBadge avatarId={voter.avatarId} size="sm" className="px-s2" />
                        </motion.div>
                      ) : null;
                    })}
                </AnimatePresence>
                {votersShown && voters.length > 3 && (
                  <span className="font-score text-lg text-[var(--ink)]">+{voters.length - 3}</span>
                )}
              </div>
              {stamped && (
                // hangs on the top border beside the letter tile, never over the text
                <div
                  className="px-badge px-pop font-display pointer-events-none absolute -top-5 left-3 px-3 py-0.5 text-base uppercase tracking-wider sm:left-6 sm:text-lg"
                  style={{ background: verdictColor, color: "var(--cream)" }}
                >
                  {isTrue ? "True" : "False"}
                </div>
              )}
              {done && isOdd && reveal.correctVoterIds.length > 0 && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.3 }}
                  className="px-badge font-score pointer-events-none absolute -right-4 -top-5 px-3 py-0.5 text-2xl tabular-nums"
                  style={{ background: "var(--p-leaf-4)", color: "var(--cream)" }}
                >
                  +{reveal.guesserPoints}
                  {reveal.correctVoterIds.length > 1 && ` ×${reveal.correctVoterIds.length}`}
                </motion.div>
              )}
            </div>
          );
        })}
      </div>

      {done && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center gap-1"
        >
          <div data-subject className="relative">
            <AvatarBadge
              avatarId={subject?.avatarId ?? ""}
              size="md"
              expression={reveal.subjectPoints > 0 ? "correct" : "idle"}
            />
            {/* fooling points drop out of the statements into the subject */}
            {reveal.fooledVoterIds.slice(0, 4).map((id, i) => (
              <span key={id} className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2">
                <motion.span
                  initial={{ opacity: 0, y: -110, scale: 1 }}
                  animate={{ opacity: [0, 1, 1, 0], y: 0, scale: [1, 1, 1, 0.4] }}
                  transition={{ duration: 0.9, delay: 0.4 + i * 0.35, ease: "easeIn" }}
                  className="font-score block text-3xl tabular-nums"
                  style={{ color: "var(--mustard)" }}
                >
                  +
                  {reveal.fooledVoterIds.length > 0 ? reveal.subjectPoints / reveal.fooledVoterIds.length : 0}
                </motion.span>
              </span>
            ))}
            {reveal.subjectPoints > 0 && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{
                  type: "spring",
                  stiffness: 380,
                  damping: 14,
                  delay: 0.4 + Math.min(4, reveal.fooledVoterIds.length) * 0.35 + 0.6,
                }}
                className="px-badge font-score absolute -right-10 -top-2 px-2 py-0.5 text-xl tabular-nums"
                style={{ background: "var(--mustard)", color: "var(--ink)" }}
              >
                +{reveal.subjectPoints}
              </motion.span>
            )}
          </div>
          <p className="px-plate font-hand text-xl">
            {!reveal.votes.length
              ? "No votes · No points"
              : reveal.subjectPoints > 0
                ? `${subject?.username ?? "Player"} fooled ${reveal.fooledVoterIds.length} · +${reveal.subjectPoints}`
                : "Every voter got it right!"}
          </p>
        </motion.div>
      )}
    </div>
  );
}
