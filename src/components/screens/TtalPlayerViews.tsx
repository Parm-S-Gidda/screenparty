"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { sendAction } from "@/lib/gameClient";
import { PhaseTimerBar } from "@/components/cartoon/TimerBar";
import { TTAL_REVEAL_MS } from "@/lib/game/ttalProgress";
import { LIMITS } from "@/lib/constants";
import type { RoomStateResponse } from "@/lib/game/types";
import { cn } from "@/lib/utils";
import { LetterChip, oddLabel } from "./TtalMainViews";
import { fx } from "@/components/pixel/fx";

const LETTERS = ["A", "B", "C"];

// Phone: write your two truths and a lie (or two lies and a truth). The slots
// are fixed, the form tells you which ones are truths and which is the lie -
// and the server shuffles them before anyone else sees them.
export function TtalStatementForm({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const session = state.session!;
  const rounds = session.settings.rounds ?? 1;
  const number = Math.floor(session.questionIndex / (session.questionCount / rounds)) + 1;
  const twoLies = session.settings.variation === "two_lies";
  const [statements, setStatements] = useState(["", "", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slots = twoLies
    ? [
        { label: "The truth", hint: "something true about you…", odd: true },
        { label: "Lie #1", hint: "make it believable…", odd: false },
        { label: "Lie #2", hint: "another convincing lie…", odd: false },
      ]
    : [
        { label: "Truth #1", hint: "something true about you…", odd: false },
        { label: "Truth #2", hint: "another true one…", odd: false },
        { label: "The lie", hint: "make it believable…", odd: true },
      ];

  if (state.me?.hasSubmitted) {
    const submitted = new Set(state.ttal?.submittedPlayerIds ?? []);
    return (
      <div className="px-pop flex flex-col items-center gap-3 text-center">
        <PhaseTimerBar state={state} />
        <p className="font-display text-3xl uppercase">You&apos;re in!</p>
        <p className="font-hand animate-pulse text-xl text-muted-foreground">
          Waiting for the others… {submitted.size} of {state.players.length} ready
        </p>
      </div>
    );
  }

  const normalized = statements.map((s) => s.trim().replace(/\s+/g, " ").toLowerCase());
  const complete = normalized.every((s) => s.length >= 3);
  const ready = complete && new Set(normalized).size === 3;

  async function submit() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction(
        code,
        { type: "SUBMIT_STATEMENTS", statements: statements.map((s) => s.trim()) },
        token,
        state.session?.phaseId,
      );
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <PhaseTimerBar state={state} />
      <div>
        <p className="font-display text-xl">
          Round {number} of {rounds} · {twoLies ? "Hide the truth" : "Hide the lie"}
        </p>
        <p className="font-hand text-base text-muted-foreground">
          Write about yourself. We’ll shuffle all three.
        </p>
      </div>

      {slots.map((slot, i) => (
        <div key={i} className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`story-${i}`}
              className="font-score self-start px-2 py-0.5 text-xs uppercase tracking-[0.2em]"
              style={
                slot.odd
                  ? { background: "var(--mustard)", color: "var(--ink)" }
                  : { background: "var(--teal)", color: "var(--ink)" }
              }
            >
              {slot.label}
            </label>
            <span className="font-score text-xs tabular-nums text-muted-foreground">
              {statements[i].length}/{LIMITS.statementMaxLength}
            </span>
          </div>
          <textarea
            id={`story-${i}`}
            disabled={busy}
            aria-describedby="statement-help"
            value={statements[i]}
            onChange={(e) => {
              const next = [...statements];
              next[i] = e.target.value;
              setError(null);
              setStatements(next);
            }}
            maxLength={LIMITS.statementMaxLength}
            rows={2}
            placeholder={slot.hint}
            className="panel-paper font-hand w-full resize-none bg-card p-2 text-lg leading-snug text-[var(--ink)] placeholder:text-[var(--ink-body)] focus-visible:outline-4 focus-visible:outline-[var(--mustard)]"
          />
        </div>
      ))}
      <p id="statement-help" role="status" className="font-hand text-center text-base">
        {error ??
          (complete && !ready
            ? "Make each statement different."
            : "3–140 characters each · +50 per player fooled")}
      </p>
      <Button size="lg" className="h-14 text-lg font-bold" disabled={!ready || busy} onClick={submit}>
        {busy ? "Sending…" : "Lock them in"}
      </Button>
    </div>
  );
}

// Phone: vote for the odd statement (or wait if you're the subject).
export function TtalVotePanel({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const session = state.session!;
  const round = session.payload.ttalRound;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const myVote = state.me?.myVoteStatementId ?? null;
  // vote locked: a dust puff + sparkle on the picked card (phones never shake)
  const listRef = useRef<HTMLDivElement>(null);
  const hadVote = useRef(Boolean(myVote));
  useEffect(() => {
    if (!myVote || hadVote.current) return;
    hadVote.current = true;
    const el = listRef.current?.querySelector(`[data-stmt="${myVote}"]`);
    fx.at(el, "dust");
    fx.at(el, "sparkle", { count: 3, color: "mustard" });
  }, [myVote]);
  if (!round) return null;

  const isSubject = state.me?.playerId === round.subjectId;

  const subject = state.players.find((p) => p.id === round.subjectId);
  const count = `${state.ttal?.votesIn ?? 0} of ${state.ttal?.votersNeeded ?? 0} votes in`;

  async function vote(statementId: string) {
    if (busy || myVote) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, { type: "CAST_VOTE", statementId }, token, state.session?.phaseId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={listRef} className="flex w-full min-w-0 flex-col gap-3">
      <PhaseTimerBar state={state} />
      <div className="text-center">
        <p className="font-display text-2xl [overflow-wrap:anywhere]">
          {isSubject ? "All eyes on you" : `${subject?.username} · Find the ${oddLabel(state)}`}
        </p>
        <p className="font-hand text-base">
          {isSubject
            ? session.hostMode === "self"
              ? "Read all three aloud. Keep a straight face!"
              : "Keep a straight face!"
            : "Tap once to vote · 100 points if correct"}
        </p>
      </div>
      {round.statements.map((s, i) => (
        <button
          key={s.id}
          data-stmt={s.id}
          disabled={isSubject || busy || Boolean(myVote)}
          onClick={() => vote(s.id)}
          className={cn(
            "panel-paper flex min-h-14 min-w-0 items-center gap-3 p-3 text-left enabled:active:translate-y-1",
            myVote === s.id && "px-pop",
          )}
          // opaque palette dim for the statements you didn't pick
          style={{
            background: myVote === s.id ? "var(--mustard)" : myVote ? "var(--p-cream-3)" : "var(--cream)",
          }}
        >
          <LetterChip
            letter={LETTERS[i]}
            className="h-9 w-9 text-lg"
            style={{ background: "var(--teal)", color: "var(--ink)" }}
          />
          <span
            className="font-hand min-w-0 text-lg leading-snug [overflow-wrap:anywhere]"
            style={{ color: "var(--ink)" }}
          >
            {s.text}
          </span>
        </button>
      ))}
      <p role="status" className="font-hand text-center text-lg">
        {myVote && `Vote locked · ${LETTERS[round.statements.findIndex((s) => s.id === myVote)]} ✓ · `}
        {count}
      </p>
      {error && (
        <p role="alert" className="font-hand text-center text-lg text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// Phone: pacing controls for a selected player-host (self mode). They play
// like everyone else, these buttons render below their normal game view and
// replace the main screen's Reveal/Scoreboard/Next round buttons.
export function TtalHostControls({
  code,
  token,
  state,
}: {
  code: string;
  token: string;
  state: RoomStateResponse;
}) {
  const session = state.session!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(action: {
    type: "FORCE_COLLECT_DONE" | "REVEAL_ROUND" | "SHOW_SCOREBOARD" | "NEXT_ROUND";
  }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await sendAction(code, action, token, state.session?.phaseId);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  let button: React.ReactNode = null;
  if (session.state === "COLLECTING" && state.me?.hasSubmitted) {
    button = (
      <Button
        variant="outline"
        className="min-h-11"
        disabled={busy}
        onClick={() => act({ type: "FORCE_COLLECT_DONE" })}
      >
        Finish writing · Skip late writers
      </Button>
    );
  } else if (session.state === "VOTING") {
    button = (
      <Button
        variant="outline"
        className="min-h-11 text-base"
        disabled={busy}
        onClick={() => act({ type: "REVEAL_ROUND" })}
      >
        Reveal now
      </Button>
    );
  } else if (session.state === "REVEAL") {
    const isLast = state.ttal?.next === "final";
    button = (
      <Button
        size="lg"
        className="min-h-11 font-bold"
        disabled={busy}
        onClick={() => act({ type: "SHOW_SCOREBOARD" })}
      >
        {isLast ? "Final results" : "Show scoreboard"}
      </Button>
    );
  } else if (session.state === "SCOREBOARD") {
    button = (
      <Button
        size="lg"
        className="min-h-11 font-bold"
        disabled={busy}
        onClick={() => act({ type: "NEXT_ROUND" })}
      >
        {state.ttal?.next === "player"
          ? "Next player"
          : state.ttal?.next === "final"
            ? "Final results"
            : "Next round!"}
      </Button>
    );
  }
  const unveiled = useUnveilDone(state);
  if (!button || (session.state === "REVEAL" && !unveiled)) return null;

  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <p className="font-score text-xs uppercase tracking-[0.3em] text-[var(--cream-muted)]">host controls</p>
      {button}
      {error && <p className="font-hand text-center text-lg text-destructive">{error}</p>}
    </div>
  );
}

// Use the server reveal time so a refresh never restarts the suspense.
function useUnveilDone(state: RoomStateResponse) {
  const reveal = state.session?.payload.ttalReveal;
  const opened = reveal?.openedAt;
  const [finished, setFinished] = useState<string>();
  useEffect(() => {
    if (!opened) return;
    const timer = setTimeout(() => setFinished(opened), Date.parse(opened) + TTAL_REVEAL_MS - Date.now());
    return () => clearTimeout(timer);
  }, [opened]);
  return !opened || finished === opened || state.session?.payload.skipped;
}

// Phone: your round result, held back until the main screen's staged unveil
// has finished, so nobody's phone spoils the reveal.
export function TtalRevealPanel({ state }: { state: RoomStateResponse }) {
  const unveiled = useUnveilDone(state);
  const session = state.session!;
  const round = session.payload.ttalRound;
  const reveal = session.payload.ttalReveal;
  if (!round || !reveal) return null;

  if (session.payload.skipped)
    return <p className="font-display text-center text-2xl">Player left · No points</p>;
  if (!unveiled) {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <motion.p
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          className="font-display text-3xl uppercase"
        >
          The truth comes out…
        </motion.p>
        <p className="font-hand animate-pulse text-xl text-muted-foreground">Eyes on the big screen!</p>
      </div>
    );
  }

  const me = state.me?.playerId;
  const isSubject = me === round.subjectId;
  const picked = reveal.votes.find((v) => v.voterId === me);
  const oddText = round.statements.find((s) => s.id === reveal.oddStatementId)?.text;

  return (
    <div className="px-pop flex flex-col items-center gap-4 text-center">
      {!reveal.votes.length ? (
        <p className="font-display text-2xl">No votes · No points</p>
      ) : isSubject ? (
        reveal.subjectPoints > 0 ? (
          <p className="font-display text-3xl uppercase" style={{ color: "var(--mustard)" }}>
            You fooled {reveal.fooledVoterIds.length}! +{reveal.subjectPoints}
          </p>
        ) : (
          <p className="font-display text-2xl uppercase text-muted-foreground">
            They all saw right through you…
          </p>
        )
      ) : reveal.correctVoterIds.includes(me ?? "") ? (
        <p className="font-display text-3xl uppercase" style={{ color: "var(--p-leaf-2)" }}>
          You caught the {oddLabel(state)}! +{reveal.guesserPoints}
        </p>
      ) : reveal.fooledVoterIds.includes(me ?? "") ? (
        <p className="font-display text-2xl" style={{ color: "var(--p-tomato-2)" }}>
          Fooled! You picked {LETTERS[round.statements.findIndex((s) => s.id === picked?.statementId)]}
        </p>
      ) : (
        <p className="font-hand text-xl text-muted-foreground">No vote this round</p>
      )}
      <div
        className="panel-paper max-w-full px-5 py-3 [overflow-wrap:anywhere]"
        style={{ background: "var(--mustard)" }}
      >
        <p className="font-score text-xs uppercase tracking-[0.25em]" style={{ color: "var(--p-tomato-5)" }}>
          {LETTERS[round.statements.findIndex((s) => s.id === reveal.oddStatementId)]} · the {oddLabel(state)}
        </p>
        <p className="font-hand text-2xl leading-snug" style={{ color: "var(--ink)" }}>
          {oddText}
        </p>
      </div>
    </div>
  );
}
