"use client";

import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { DoneCheck } from "@/components/cartoon/DoneCheck";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Panel } from "@/components/cartoon/Panel";
import { Stamp } from "@/components/cartoon/Stamp";
import { RoughButton } from "@/components/cartoon/RoughButton";
import { Mascot } from "@/components/cartoon/Mascot";
import { sendAction } from "@/lib/gameClient";
import { cn } from "@/lib/utils";
import { fx, hitStop, useCountUp, aboveHead } from "@/components/pixel/fx";
import { IconArrowDown } from "@/components/pixel/icons";
import type { RoomStateResponse, GameAction } from "@/lib/game/types";

const pop = { type: "spring", stiffness: 420, damping: 26 } as const;

/** Reveal number: mounts at 0 and rolls up to `value` in stepped counts (PixelCounter's roll). */
export function RollIn({ value, delay = 200, className, style }: { value: number; delay?: number; className?: string; style?: React.CSSProperties }) {
  const [target, setTarget] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setTarget(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  const shown = useCountUp(target);
  return (
    <span className={className} style={style}>
      <span aria-hidden>{shown.toLocaleString()}</span>
      <span className="sr-only">{value.toLocaleString()}</span>
    </span>
  );
}

/** Sparkle on players the moment they lock in (ids present on mount don't fire). */
export function useLockInSparkle(root: React.RefObject<HTMLElement | null>, ids: string[]) {
  const seen = useRef<Set<string> | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    const prev = seen.current;
    seen.current = new Set(ids);
    if (!prev) return;
    for (const id of ids) {
      if (prev.has(id)) continue;
      const el = root.current?.querySelector(`[data-pid="${CSS.escape(id)}"]`);
      fx.at(aboveHead(el), "sparkle", { count: 6, color: "teal" });
      // data-bounce (games.css) is not React-owned, so a re-render can't drop it mid-bounce
      el?.removeAttribute("data-bounce");
      void (el as HTMLElement | undefined)?.offsetWidth;
      el?.setAttribute("data-bounce", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the id list
  }, [key]);
}

// ── Shared prop: the theme card with its 1–10 ruler ──────────────────────────
// The lead of every Number Crunch screen, also drawn by the tutorial demo.

export type ScaleMarker = { n: number; label: string; tone?: "ink" | "mustard" | "teal" | "tomato" };

export function NumScale({
  theme,
  low,
  high,
  size = "lg",
  markers = [],
  pointer,
  flip,
  className,
}: {
  theme: string;
  low: string;
  high: string;
  size?: "lg" | "md";
  markers?: ScaleMarker[];
  /** live slider: the guesser's mascot riding a triangle above the ruler */
  pointer?: { n: number; avatarId: string };
  /** a flipped example: the guessed cell goes ink, the real one teal */
  flip?: { guess: number | null; actual: number };
  className?: string;
}) {
  const lg = size === "lg";
  return (
    <Panel tape className={cn("w-full px-6 pb-6 pt-7 text-center md:px-10", lg ? "max-w-4xl" : "max-w-3xl", className)}>
      <p className={cn("font-display uppercase leading-[0.95]", lg ? "text-5xl md:text-6xl" : "text-3xl md:text-4xl")} style={{ color: "var(--ink)" }}>
        {theme}
      </p>
      <div className={cn("relative", pointer || flip ? "mt-28" : markers.length ? "mt-16" : "mt-5")}>
        {pointer && (
          <motion.div
            aria-hidden
            initial={false}
            animate={{ left: `${(pointer.n - 0.5) * 10}%` }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="absolute bottom-full mb-1 flex -translate-x-1/2 flex-col items-center"
          >
            {/* fixed 64 px: the big-screen sprite bump would push it into the title */}
            <Mascot avatarId={pointer.avatarId} size={64} animate={false} className="px-fixed-size" />
            <IconArrowDown size={32} style={{ color: "var(--ink)" }} />
          </motion.div>
        )}
        {markers.map((m, i) => (
          <motion.span
            key={`${m.label}-${i}`}
            initial={{ y: -24, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1, left: `${(m.n - 0.5) * 10}%` }}
            transition={{ ...pop, delay: i * 0.06 }}
            className="px-frame font-hand absolute -top-14 -translate-x-1/2 whitespace-nowrap px-3 py-1 text-lg leading-tight"
            style={{
              background: m.tone === "tomato" ? "var(--tomato)" : m.tone === "teal" ? "var(--teal)" : m.tone === "ink" ? "var(--ink)" : "var(--mustard)",
              color: m.tone === "ink" ? "var(--cream)" : "var(--ink)",
            }}
          >
            {m.label}
          </motion.span>
        ))}
        <div className="px-frame grid grid-cols-10" style={{ "--dd": "0px" } as React.CSSProperties}>
          {Array.from({ length: 10 }, (_, i) => {
            const n = i + 1;
            const real = flip?.actual === n;
            const guessed = flip?.guess === n && !real;
            return (
              <span
                key={i}
                className={cn("font-score tabular-nums [&:not(:first-child)]:border-l-[length:var(--px)]", lg ? "py-3 text-2xl" : "py-2 text-base", real && "px-pop")}
                style={{
                  borderColor: "var(--ink)",
                  background: real ? "var(--teal)" : guessed ? "var(--ink)" : i % 2 ? "var(--paper)" : "var(--card-white)",
                  color: guessed ? "var(--cream)" : "var(--ink)",
                }}
              >
                {n}
              </span>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-between gap-6">
        <span className="font-hand text-left text-lg leading-tight md:text-xl" style={{ color: "var(--ink-body)" }}>
          {low}
        </span>
        <span className="font-hand text-right text-lg leading-tight md:text-xl" style={{ color: "var(--ink-body)" }}>
          {high}
        </span>
      </div>
    </Panel>
  );
}

/** Who's guessing: mascot on a nameplate, sits above the lead. */
function GuesserTag({ avatarId, name, line }: { avatarId?: string; name?: string; line: string }) {
  return (
    <div className="flex items-center gap-3">
      {avatarId && <Mascot avatarId={avatarId} size={64} animate={false} className="px-tv3" />}
      <div className="nameplate px-4 py-1.5">
        <span className="font-score block text-xs uppercase tracking-[0.2em]" style={{ color: "var(--cream-muted)" }}>
          {line}
        </span>
        <span className="font-display text-2xl" style={{ color: "var(--mustard)" }}>
          {name ?? "Someone"}
        </span>
      </div>
    </div>
  );
}

/** Quiet owner control for a stalled round: never competes with the lead. */
function QuietButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-frame px-dark font-score min-h-11 px-4 text-xs uppercase tracking-[0.2em] hover:bg-[var(--ink-soft)]"
      style={{ "--frame": "var(--p-cream-4)", "--hi": "var(--p-ink-1)", "--lo": "var(--p-ink-4)", background: "var(--p-ink-3)", color: "var(--cream)" } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export function NumSubmittingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players, num } = state;
  const round = session!.payload.numRound;
  const rowRef = useRef<HTMLDivElement>(null);
  useLockInSparkle(rowRef, num?.submittedExampleIds ?? []);
  if (!round) return null;

  const submittedIds = new Set(num?.submittedExampleIds ?? []);
  const guesser = players.find((p) => p.id === round.guesserPlayerId);
  const writers = players.filter((p) => p.id !== round.guesserPlayerId);

  return (
    <div className="flex w-full flex-col items-center gap-8">
      <div className="px-pop"><GuesserTag avatarId={guesser?.avatarId} name={guesser?.username} line="the guesser" /></div>
      <NumScale theme={round.theme} low={round.scaleLow} high={round.scaleHigh} className="px-pop" />
      <PhaseTimerBar state={state} />

      <div className="flex flex-col items-center gap-4">
        <p className="px-plate font-hand text-center text-2xl">
          Everyone else: check your secret number and write something that fits it.
        </p>
        <div ref={rowRef} className="flex flex-wrap justify-center gap-5">
          {writers.map((p, i) => {
            const done = submittedIds.has(p.id);
            return (
              <div key={p.id} data-pid={p.id} className="px-pop relative flex flex-col items-center gap-1" style={{ "--i": i } as React.CSSProperties}>
                <Mascot avatarId={p.avatarId} size={64} animate={false} className={cn("px-tv3", !done && "saturate-50")} />
                <span className="nameplate font-display max-w-28 truncate px-2 py-0.5 text-sm uppercase" style={{ color: done ? "var(--cream)" : "var(--cream-muted)" }}>
                  {p.username}
                </span>
                {done && <DoneCheck />}
              </div>
            );
          })}
        </div>
      </div>

      {isOwner && session!.hostMode === "self" && (
        <QuietButton onClick={() => act({ type: "REVEAL_ROUND" })}>Stop waiting, start guessing</QuietButton>
      )}
    </div>
  );
}

export function NumGuessingView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const round = session!.payload.numRound;
  const guessing = session!.payload.numGuessing;
  if (!round || !guessing) return null;

  const guesser = players.find((p) => p.id === round.guesserPlayerId);
  const idx = guessing.index ?? 0;
  const placed = guessing.placed ?? [];
  const ex = guessing.examples[idx];
  const shown = guessing.shown;
  const total = guessing.examples.length;
  const live = guessing.live;
  const pick = !shown && ex && live?.activeId === ex.playerId ? live.guesses[ex.playerId] : undefined;
  const isLast = idx + 1 >= total;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <GuesserTag avatarId={guesser?.avatarId} name={guesser?.username} line="is placing" />
      <NumScale
        theme={round.theme}
        low={round.scaleLow}
        high={round.scaleHigh}
        size="md"
        pointer={pick !== undefined && guesser ? { n: pick, avatarId: guesser.avatarId } : undefined}
        flip={shown ? { guess: shown.guessedNumber, actual: shown.actualNumber } : undefined}
      />
      {!shown && <PhaseTimerBar state={state} />}

      {/* authors stay hidden until the round summary: the guesser can see this screen */}
      {ex && (
        <div className="flex w-full max-w-2xl flex-col items-center gap-3">
          <p className="px-plate font-score text-xs uppercase tracking-[0.2em]">
            Answer {idx + 1} of {total}
          </p>
          <motion.div
            key={ex.playerId}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={pop}
            className="panel-paper flex w-full flex-col items-center gap-4 px-6 py-5 text-center"
          >
            <p className="font-hand text-3xl leading-tight" style={{ color: "var(--ink)" }}>
              &ldquo;{ex.exampleText}&rdquo;
            </p>
            {shown && <FlipResult shown={shown} />}
          </motion.div>
        </div>
      )}

      {placed.length > 0 && (
        <ul className="flex max-w-4xl flex-wrap justify-center gap-3" aria-label="Placed so far">
          {placed.map((p) => (
            <li key={p.playerId} className="px-plate font-hand flex items-center gap-2 text-lg">
              <span className="max-w-48 truncate">&ldquo;{p.exampleText}&rdquo;</span>
              <span className="font-score text-xs tabular-nums" style={{ color: "var(--mustard)" }}>
                {p.guessedNumber ?? "–"} → {p.actualNumber}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isOwner && session!.hostMode === "self" &&
        (shown ? (
          <RoughButton onClick={() => act({ type: "NEXT_NUM_EXAMPLE", index: idx })} className="px-10 py-3 text-2xl">
            {isLast ? "See the results" : "Next answer"}
          </RoughButton>
        ) : (
          <QuietButton onClick={() => act({ type: "REVEAL_ROUND" })}>Flip it now</QuietButton>
        ))}
    </div>
  );
}

/** The flip: guessed vs real for the example just placed, with its payout. */
function FlipResult({ shown }: { shown: { guessedNumber: number | null; actualNumber: number; points: number } }) {
  const numRef = useRef<HTMLSpanElement>(null);
  const diff = shown.guessedNumber !== null ? Math.abs(shown.actualNumber - shown.guessedNumber) : null;
  useEffect(() => {
    const t = setTimeout(() => {
      if (diff === 0) {
        hitStop(75);
        fx.at(numRef.current, "shockwave", { color: "teal" });
        fx.at(numRef.current, "burst", { color: "teal" });
      } else if (shown.points > 0) fx.at(numRef.current, "sparkle", { color: "mustard" });
      else fx.at(numRef.current, "smoke");
    }, 500);
    return () => clearTimeout(t);
  }, [diff, shown.points]);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 tabular-nums">
      <span className="flex items-baseline gap-2">
        <span className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>guess</span>
        <span className="font-score text-2xl" style={{ color: "var(--ink-body)" }}>{shown.guessedNumber ?? "–"}</span>
      </span>
      <span className="flex items-baseline gap-2">
        <span className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>really</span>
        <span ref={numRef} className="font-score text-[32px]" style={{ color: "var(--ink)" }}>
          <RollIn value={shown.actualNumber} delay={100} />
        </span>
      </span>
      <span className="chip" style={shown.points > 0 ? { background: diff === 0 ? "var(--teal)" : "var(--mustard)", color: "var(--ink)" } : undefined}>
        {diff === 0 ? `Exact! +${shown.points}` : shown.points > 0 ? `+${shown.points}` : diff === null ? "No guess" : `Off by ${diff}`}
      </span>
    </div>
  );
}

export function NumRevealView({
  state,
  isOwner,
  act,
}: {
  state: RoomStateResponse;
  isOwner: boolean;
  act: (a: GameAction) => Promise<void>;
}) {
  const { session, players } = state;
  const reveal = session!.payload.numReveal;
  if (!reveal) return null;

  const guesser = players.find((p) => p.id === reveal.guesserPlayerId);
  const isLast = session!.questionIndex + 1 >= session!.questionCount;

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <div className="flex items-center gap-4">
        <GuesserTag avatarId={guesser?.avatarId} name={guesser?.username} line={`${reveal.theme} · guesses`} />
        <Stamp color="green" size="md">
          +{reveal.guesserPoints} accuracy
        </Stamp>
      </div>

      <div className="flex w-full max-w-4xl flex-col gap-3">
        {reveal.examples.map((ex, i) => (
          <RevealRow key={ex.playerId} index={i} ex={ex} author={players.find((p) => p.id === ex.playerId)} />
        ))}
      </div>

      {isOwner && session!.hostMode === "self" && (
        <RoughButton onClick={() => act({ type: "NEXT_ROUND" })} className="mt-2 px-10 py-3 text-2xl">
          {isLast ? "Final scores" : "Next round"}
        </RoughButton>
      )}
    </div>
  );
}

/** One revealed example: what they wrote, guessed vs actual, and the payout. */
export function RevealRow({
  index,
  ex,
  author,
}: {
  index: number;
  ex: { exampleText: string; actualNumber: number; guessedNumber: number | null; points: number };
  author?: { avatarId: string; username: string };
}) {
  const diff = ex.guessedNumber !== null ? Math.abs(ex.actualNumber - ex.guessedNumber) : null;
  const verdict = diff === 0 ? "Exact!" : ex.points > 0 ? `Off by ${diff}` : diff === null ? "No guess" : "Yikes";
  const numRef = useRef<HTMLSpanElement>(null);
  const [missed, setMissed] = useState(false);
  // each row lands one after another: bullseye = impact + shockwave, a payout
  // sparkles, a miss puffs smoke and shakes
  const beat = 650 + index * 450;
  useEffect(() => {
    const t = setTimeout(() => {
      if (diff === 0) {
        hitStop(75);
        fx.at(numRef.current, "impactFlash");
        fx.at(numRef.current, "shockwave", { color: "teal" });
        fx.at(numRef.current, "burst", { color: "teal" });
      } else if (ex.points > 0) {
        fx.at(numRef.current, "sparkle", { color: "mustard" });
      } else {
        fx.at(numRef.current, "smoke");
        setMissed(true);
      }
    }, beat);
    return () => clearTimeout(t);
  }, [diff, ex.points, beat]);
  const face = diff === 0 ? "correct" : ex.points > 0 ? "idle" : "incorrect";
  return (
    <motion.div initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...pop, delay: Math.min(index, 5) * 0.06 }}>
      <div className={cn("panel-paper flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:flex-nowrap sm:px-5", missed && "px-shake")}>
        {author && <Mascot avatarId={author.avatarId} size={64} expression={face} className="px-tv3" />}
        <div className="min-w-0 flex-1 basis-32">
          <p className="font-hand truncate text-2xl leading-tight" style={{ color: "var(--ink)" }}>
            &ldquo;{ex.exampleText}&rdquo;
          </p>
          {author && (
            <p className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>
              {author.username}
            </p>
          )}
        </div>
        <div className="ml-auto flex items-baseline gap-2 tabular-nums">
          <span className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>guess</span>
          <span className="font-score text-2xl" style={{ color: "var(--ink-body)" }}>{ex.guessedNumber ?? "–"}</span>
          <span className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>was</span>
          <span ref={numRef} className="font-score inline-block w-[2ch] text-right text-[32px]" style={{ color: "var(--ink)" }}>
            <RollIn value={ex.actualNumber} delay={beat - 500} />
          </span>
        </div>
        <span
          className="chip justify-center sm:w-28"
          style={ex.points > 0 ? { background: diff === 0 ? "var(--teal)" : "var(--mustard)", color: "var(--ink)" } : undefined}
        >
          {ex.points > 0 ? `+${ex.points}` : verdict}
        </span>
      </div>
    </motion.div>
  );
}

// ── Player phone ──────────────────────────────────────────────────────────────

function PhoneTheme({ theme, low, high }: { theme?: string; low?: string; high?: string }) {
  return (
    <div className="panel-paper px-4 py-3 text-center">
      <p className="font-display text-2xl uppercase leading-tight" style={{ color: "var(--ink)" }}>{theme}</p>
      <p className="font-hand text-base leading-snug" style={{ color: "var(--ink-body)" }}>
        1 = {low} · 10 = {high}
      </p>
    </div>
  );
}

/** Phone "locked" stamp: stepped pop + a little leaf sparkle when it lands. */
export function LockedStamp({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => fx.at(ref.current, "sparkle", { color: "leaf", count: 8 }), 120);
    return () => clearTimeout(t);
  }, []);
  return (
    <div ref={ref} className="px-pop">
      <Stamp color="green" size="lg">{children}</Stamp>
    </div>
  );
}

function PhoneError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="font-hand text-center text-lg" style={{ color: "var(--coral)" }}>
      {error}
    </p>
  );
}

export function NumSubmitPhone({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const { session, me } = state;
  const round = session!.payload.numRound;
  const isGuesser = me?.playerId === round?.guesserPlayerId;
  const myNumber = me?.myNumAssignment;
  const hasSubmitted = me?.hasSubmitted;
  const [example, setExample] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isGuesser) {
    const avatarId = state.players.find((p) => p.id === me?.playerId)?.avatarId ?? "";
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <Mascot avatarId={avatarId} expression="buzzed" size={110} />
        <p className="font-display text-4xl uppercase leading-tight" style={{ color: "var(--mustard)" }}>
          You&apos;re the guesser
        </p>
        <PhoneTheme theme={round?.theme} low={round?.scaleLow} high={round?.scaleHigh} />
        <p className="font-hand text-xl" style={{ color: "var(--cream-muted)" }}>
          Everyone&apos;s writing hints for you. Look innocent.
        </p>
      </div>
    );
  }

  if (hasSubmitted) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <LockedStamp>Locked in</LockedStamp>
        <p className="font-hand text-xl" style={{ color: "var(--cream-muted)" }}>Poker face. Waiting on the others…</p>
      </div>
    );
  }

  async function submit() {
    if (busy || !example.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, { type: "SUBMIT_NUM_EXAMPLE", text: example.trim() }, token, state.session?.phaseId);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PhoneTheme theme={round?.theme} low={round?.scaleLow} high={round?.scaleHigh} />

      <Panel className="mx-auto flex w-40 flex-col items-center gap-1 px-4 pb-3 pt-3">
        <p className="font-score text-xs uppercase tracking-[0.2em]" style={{ color: "var(--ink-label)" }}>
          Your secret number
        </p>
        {/* Luckiest Guy's caps overflow a tight line box, so give it room */}
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 18 }} className="font-score pt-2 text-[64px] leading-[1.1] tabular-nums" style={{ color: "var(--ink)" }}>
          {myNumber ?? "?"}
        </motion.span>
      </Panel>

      <label className="flex flex-col gap-2">
        <span className="font-hand text-lg" style={{ color: "var(--cream)" }}>
          What&apos;s a {myNumber ?? "?"} for &ldquo;{round?.theme}&rdquo;?
        </span>
        <textarea
          className="px-input font-hand w-full resize-none p-3 text-xl"
          style={{ background: "var(--card-white)", color: "var(--ink)", minHeight: 88 }}
          placeholder="Be clever, not obvious"
          value={example}
          maxLength={80}
          aria-invalid={Boolean(error)}
          onChange={(e) => setExample(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }}
        />
      </label>
      <PhoneError error={error} />
      <RoughButton onClick={(e) => { fx.at(e.currentTarget, "dust"); void submit(); }} disabled={busy || !example.trim()} className="w-full py-3.5 text-2xl">
        {busy ? "Sending…" : "Send it"}
      </RoughButton>
    </div>
  );
}

export function NumGuessPhone({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const { session, me, players } = state;
  const round = session!.payload.numRound;
  const guessing = session!.payload.numGuessing;
  const isGuesser = me?.playerId === round?.guesserPlayerId;
  const [pick, setPick] = useState<{ index: number; n: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Live mirror for the big screen: one request in flight, newest pick wins,
  // at most one every 500ms (the action route allows 30 per 10s per player).
  const draft = useRef<{ next: { playerId: string; number: number } | null; busy: Promise<void> | null }>({ next: null, busy: null });

  function sendDraft(playerId: string, number: number) {
    draft.current.next = { playerId, number };
    if (draft.current.busy) return;
    draft.current.busy = (async () => {
      while (draft.current.next) {
        const d = draft.current.next;
        draft.current.next = null;
        await Promise.all([
          sendAction(code, { type: "DRAFT_NUM_GUESS", ...d }, token, state.session?.phaseId).catch(() => {}),
          new Promise((r) => setTimeout(r, 500)),
        ]);
      }
      draft.current.busy = null;
    })();
  }

  const shown = guessing?.shown;
  const idx = guessing?.index ?? 0;
  const ex = guessing?.examples[idx];

  if (!isGuesser) {
    const name = players.find((p) => p.id === round?.guesserPlayerId)?.username ?? "The guesser";
    const mine = shown && shown.playerId === me?.playerId;
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="font-display text-3xl uppercase" style={{ color: "var(--cream)" }}>{mine ? "That was yours" : "Hands off"}</p>
        <p className="font-hand text-xl" style={{ color: "var(--cream-muted)" }}>
          {mine
            ? `They said ${shown.guessedNumber ?? "nothing"}, you were a ${shown.actualNumber}.`
            : `${name} is placing everyone's examples, one at a time. No hints. No eyebrows.`}
        </p>
      </div>
    );
  }

  if (!guessing || !ex) {
    return <p className="font-hand text-center text-xl" style={{ color: "var(--cream-muted)" }}>Loading examples…</p>;
  }

  const total = guessing.examples.length;
  const isLast = idx + 1 >= total;
  const chosen = pick?.index === idx ? pick.n : null;

  async function send(action: GameAction) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await draft.current.busy; // land the last draft first so it can't overwrite the flip
      await sendAction(code, action, token, state.session?.phaseId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PhoneTheme theme={round?.theme} low={round?.scaleLow} high={round?.scaleHigh} />
      <p className="font-score text-center text-xs uppercase tracking-[0.2em]" style={{ color: "var(--cream-muted)" }}>
        Answer {idx + 1} of {total}
      </p>
      <div className="panel-paper px-4 py-4 text-center">
        <p className="font-hand text-2xl leading-snug" style={{ color: "var(--ink)" }}>&ldquo;{ex.exampleText}&rdquo;</p>
      </div>

      {shown ? (
        <>
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="font-hand text-2xl" style={{ color: "var(--cream)" }}>
              You said {shown.guessedNumber ?? "nothing"}. It was a {shown.actualNumber}.
            </p>
            {shown.points > 0 ? (
              <LockedStamp>{shown.guessedNumber === shown.actualNumber ? "Exact!" : "Close!"}</LockedStamp>
            ) : (
              <div className="px-shake"><Stamp color="red" size="md">Missed</Stamp></div>
            )}
          </div>
          <PhoneError error={error} />
          <RoughButton onClick={() => void send({ type: "NEXT_NUM_EXAMPLE", index: idx })} disabled={busy} className="w-full py-3.5 text-2xl">
            {isLast ? "See the results" : "Next answer"}
          </RoughButton>
        </>
      ) : (
        <>
          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Pick a number from 1 to 10">
            {Array.from({ length: 10 }, (_, i) => {
              const n = i + 1;
              const on = chosen === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setPick({ index: idx, n });
                    sendDraft(ex.playerId, n);
                  }}
                  className="px-frame font-score flex h-12 items-center justify-center text-lg tabular-nums"
                  style={{ background: on ? "var(--mustard)" : "var(--card-white)", color: "var(--ink)" }}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <PhoneError error={error} />
          <RoughButton
            onClick={(e) => { fx.at(e.currentTarget, "dust"); if (chosen !== null) void send({ type: "LOCK_NUM_GUESS", number: chosen }); }}
            disabled={busy || chosen === null}
            className="w-full py-3.5 text-2xl"
          >
            {busy ? "Locking in…" : chosen === null ? "Pick a number" : `Lock in ${chosen}`}
          </RoughButton>
        </>
      )}
    </div>
  );
}

export function NumRevealPhone({ state }: { state: RoomStateResponse }) {
  const { session, me } = state;
  const reveal = session!.payload.numReveal;
  if (!reveal) return <p className="font-hand text-center text-xl" style={{ color: "var(--cream-muted)" }}>Revealing…</p>;

  const isGuesser = me?.playerId === reveal.guesserPlayerId;
  const myExample = reveal.examples.find((e) => e.playerId === me?.playerId);

  if (isGuesser) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <LockedStamp>+{reveal.guesserPoints} pts</LockedStamp>
        <p className="font-hand text-xl" style={{ color: "var(--cream-muted)" }}>Your accuracy bonus. Full damage report on the big screen.</p>
      </div>
    );
  }

  if (myExample) {
    const diff = myExample.guessedNumber !== null ? Math.abs(myExample.actualNumber - myExample.guessedNumber) : null;
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="font-hand text-2xl" style={{ color: "var(--cream)" }}>
          You were a {myExample.actualNumber}. They said {myExample.guessedNumber ?? "nothing"}.
        </p>
        {myExample.points > 0 ? (
          <LockedStamp>+{myExample.points} pts</LockedStamp>
        ) : (
          <div className="px-shake"><Stamp color="red" size="md">{diff === null ? "No guess" : `Off by ${diff}`}</Stamp></div>
        )}
      </div>
    );
  }

  return null;
}
