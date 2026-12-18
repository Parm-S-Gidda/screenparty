// The host's short, room-only memory (checklist item 10). Everything here is
// pure: the host-line service loads this session's ai_events rows, derives a
// highlight from facts the engine has ALREADY revealed, and plans one beat:
// speak or stay quiet, joke or not, which (true) callback it may use. Memory
// never leaves the game session and is redacted when the game ends.
//
// Adding a game (Phase 2 pass): return a Highlight from deriveHighlight for
// that game's reveal moment using only its public reveal payload. Shared
// scoreboard comebacks / lead changes already work for every game.

import type { HostStyle } from "./hostRules";

export type HighlightKind =
  | "miss" | "correct" | "steal"                       // trivia
  | "bluff" | "caught"                                 // two truths
  | "minority_read" | "unanimous" | "split"            // would you rather
  | "nobody"                                           // any vote with zero votes
  | "standings" | "locked_lead";                       // shared scoreboard

export type Highlight = {
  kind: HighlightKind;
  round: number; // 1-based question / round
  playerIds: string[];
  detail?: string; // revealed text only: the typed answer, the odd statement, the majority option
  count?: number;
  trailingIds?: string[]; // standings: last place
};

export type MemoryRow = {
  moment: string;
  status: string;
  source: string | null;
  highlight: Highlight | null;
  topic: string | null;
  target_ids: string[] | null;
  output_text: string | null;
  delivered_at: string | null;
};

export type Recent = { moment: string; topic: string; targetIds: string[]; text: string; joke: boolean };
export type RoomMemory = {
  highlights: Highlight[]; // newest first, never standings
  standings: Highlight[]; // newest first
  recent: Recent[]; // newest first, delivered lines only
  lockedLeadSaid: boolean;
};

export const MEMORY_LIMITS = { highlights: 5, recent: 3 } as const;

/** rows newest first, as loaded from ai_events */
export function buildMemory(rows: MemoryRow[]): RoomMemory {
  const highlights: Highlight[] = [];
  const standings: Highlight[] = [];
  const recent: Recent[] = [];
  let lockedLeadSaid = false;
  for (const row of rows) {
    const h = row.highlight;
    if (h?.kind === "standings") standings.push(h);
    else if (h?.kind === "locked_lead") lockedLeadSaid = true;
    else if (h && highlights.length < MEMORY_LIMITS.highlights) highlights.push(h);
    // delivered jokes, not attempted generations
    if (row.delivered_at && row.output_text && row.topic && recent.length < MEMORY_LIMITS.recent) {
      recent.push({
        moment: row.moment,
        topic: row.topic,
        targetIds: row.target_ids ?? [],
        text: row.output_text,
        joke: row.source === "llm",
      });
    }
  }
  return { highlights, standings, recent, lockedLeadSaid };
}

type PublicPayload = {
  lastResult?: { playerId: string; correct: boolean; points: number; answerText?: string };
  wyrRound?: { optionA: string; optionB: string };
  wyrReveal?: {
    majority: "a" | "b" | "tie"; countA: number; countB: number;
    choices?: { playerId: string; choice: "a" | "b" }[]; correctPredictorIds: string[]; timedOut?: boolean;
  };
  ttalRound?: { subjectId: string; statements: { id: string; text: string }[] };
  ttalReveal?: { oddStatementId: string; correctVoterIds: string[]; fooledVoterIds: string[] };
};

/** A highlight for this reveal, from revealed facts only. null = routine. */
export function deriveHighlight(moment: string, round: number, payload: PublicPayload): Highlight | null {
  switch (moment) {
    case "answer_correct":
    case "answer_wrong": {
      const lr = payload.lastResult;
      if (!lr || lr.correct !== (moment === "answer_correct")) return null;
      const kind = !lr.correct ? "miss" : lr.points < 100 ? "steal" : "correct";
      return { kind, round, playerIds: [lr.playerId], detail: lr.answerText };
    }
    case "wyr_reveal": {
      const r = payload.wyrReveal;
      if (!r) return null;
      if (r.timedOut || r.countA + r.countB === 0) return { kind: "nobody", round, playerIds: [] };
      if (r.majority === "tie") return { kind: "split", round, playerIds: [], count: r.countA };
      const option = r.majority === "a" ? payload.wyrRound?.optionA : payload.wyrRound?.optionB;
      if (r.countA === 0 || r.countB === 0) return { kind: "unanimous", round, playerIds: [], detail: option };
      const readers = (r.choices ?? [])
        .filter((c) => c.choice !== r.majority && r.correctPredictorIds.includes(c.playerId))
        .map((c) => c.playerId);
      return readers.length ? { kind: "minority_read", round, playerIds: readers, detail: option, count: readers.length } : null;
    }
    case "ttal_reveal": {
      const round_ = payload.ttalRound;
      const r = payload.ttalReveal;
      if (!round_ || !r) return null;
      const caught = r.correctVoterIds.length;
      const fooled = r.fooledVoterIds.length;
      if (!caught && !fooled) return { kind: "nobody", round, playerIds: [] };
      const detail = round_.statements.find((s) => s.id === r.oddStatementId)?.text;
      if (fooled > 0 && fooled >= caught) return { kind: "bluff", round, playerIds: [round_.subjectId], count: fooled, detail };
      if (!fooled) return { kind: "caught", round, playerIds: [round_.subjectId], count: caught };
      return null;
    }
  }
  return null;
}

export function standingsHighlight(round: number, scores: { playerId: string; score: number }[]): Highlight | null {
  if (scores.length < 2) return null;
  const top = Math.max(...scores.map((s) => s.score));
  const bottom = Math.min(...scores.map((s) => s.score));
  return {
    kind: "standings",
    round,
    playerIds: top > 0 ? scores.filter((s) => s.score === top).map((s) => s.playerId) : [],
    trailingIds: scores.length >= 3 && bottom < top ? scores.filter((s) => s.score === bottom).map((s) => s.playerId) : [],
  };
}

export type NotableKind = "comeback" | "lead_change" | "locked_lead" | "tie" | "first_leader" | "rank_rose";

/** At most one notable thing on a scoreboard, by priority; null = say nothing. */
export function scoreboardNotable(
  current: Highlight | null,
  memory: RoomMemory,
  opts: { lockedLead?: boolean; rankRoseId?: string } = {}
): { kind: NotableKind; playerIds: string[] } | null {
  const prev = memory.standings[0];
  const leader = current?.playerIds.length === 1 ? current.playerIds[0] : null;
  if (prev && leader && prev.playerIds[0] !== leader) {
    const wasDown =
      memory.standings.some((s) => s.trailingIds?.includes(leader)) ||
      memory.highlights.some((h) => h.kind === "miss" && h.playerIds.includes(leader));
    return { kind: wasDown ? "comeback" : "lead_change", playerIds: [leader] };
  }
  if (opts.lockedLead && leader && !memory.lockedLeadSaid) return { kind: "locked_lead", playerIds: [leader] };
  if (prev && current && current.playerIds.length > 1 && prev.playerIds.length <= 1)
    return { kind: "tie", playerIds: current.playerIds };
  if (!prev && leader) return { kind: "first_leader", playerIds: [leader] };
  if (opts.rankRoseId) return { kind: "rank_rose", playerIds: [opts.rankRoseId] };
  return null;
}

const REDEMPTION: Partial<Record<string, HighlightKind[]>> = {
  correct: ["miss"],
  steal: ["miss"],
  comeback: ["miss", "standings"],
  lead_change: ["miss"],
  bluff: ["bluff", "caught"],
  minority_read: ["minority_read"],
};

/** An earlier, contrasting highlight about the same player(s), or nothing. */
export function findCallback(currentKind: string, targetIds: string[], round: number, memory: RoomMemory): Highlight | null {
  const wanted = REDEMPTION[currentKind];
  if (!wanted || !targetIds.length) return null;
  const pool = [...memory.highlights, ...memory.standings.slice(1).filter((s) => s.trailingIds?.length)];
  return (
    pool.find(
      (h) =>
        h.round !== round &&
        wanted.includes(h.kind) &&
        (h.kind === "standings" ? h.trailingIds! : h.playerIds).some((id) => targetIds.includes(id))
    ) ?? null
  );
}

/** One true sentence about a remembered highlight, for the model prompt. */
export function describeHighlight(h: Highlight, nameOf: (id: string) => string | undefined): string | null {
  const names = h.playerIds.map(nameOf).filter(Boolean).join(" and ");
  const q = (s?: string) => (s ? ` "${s.replace(/["\n]/g, "").slice(0, 80)}"` : "");
  switch (h.kind) {
    case "miss": return names ? `In round ${h.round}, ${names} answered${q(h.detail)} and got it wrong.` : null;
    case "correct": return names ? `In round ${h.round}, ${names} got it right${h.detail ? ` with${q(h.detail)}` : ""}.` : null;
    case "steal": return names ? `In round ${h.round}, ${names} stole a question${h.detail ? ` with${q(h.detail)}` : ""}.` : null;
    case "bluff": return names ? `In round ${h.round}, ${names} fooled ${h.count} with${q(h.detail)}.` : null;
    case "caught": return names ? `In round ${h.round}, all ${h.count} voters saw through ${names}.` : null;
    case "minority_read": return names ? `In round ${h.round}, ${names} picked the minority side but still predicted the majority${q(h.detail)}.` : null;
    case "unanimous": return `In round ${h.round}, everyone agreed on${q(h.detail)}.`;
    case "split": return `In round ${h.round}, the room split exactly in half.`;
    case "nobody": return `In round ${h.round}, nobody voted at all.`;
    case "standings": {
      const last = (h.trailingIds ?? []).map(nameOf).filter(Boolean).join(" and ");
      return last ? `After round ${h.round}, ${last} was in last place.` : null;
    }
  }
  return null;
}

export type BeatPlan = {
  speak: boolean;
  useModel: boolean;
  joke: boolean;
  callback: Highlight | null;
  topic: string;
};

const JOKE_WORTHY = new Set(["steal", "bluff", "caught", "nobody", "split", "minority_read", "unanimous", "comeback", "lead_change", "locked_lead", "tie"]);
const DIGS = new Set(["miss", "caught"]);

/**
 * Decide one beat. Optional banter stays quiet unless something notable
 * happened; jokes rotate attention, never dig twice in a row, never target a
 * player who opted out, and leave quiet turns after two jokes in a row.
 */
export function planBeat(args: {
  moment: string;
  optional: boolean;
  style: HostStyle;
  modelAvailable: boolean;
  kind: string | null; // notable kind or highlight kind for this beat
  targetIds: string[];
  optOutIds: Set<string>;
  memory: RoomMemory;
  round: number;
}): BeatPlan {
  const { moment, optional, style, modelAvailable, kind, targetIds, optOutIds, memory, round } = args;
  const topic = `${kind ?? moment}:${targetIds.join(",")}`;
  if (style === "off") return { speak: !optional, useModel: false, joke: false, callback: null, topic };

  const [last, before] = memory.recent;
  const quietTurn = Boolean(last?.joke && before?.joke);
  const optedOut = targetIds.some((id) => optOutIds.has(id));
  const sameTarget = Boolean(last?.joke && last.targetIds.some((id) => targetIds.includes(id)));
  const lastWasDig = Boolean(last && DIGS.has(last.topic.split(":")[0]));
  const isDig = Boolean(kind && DIGS.has(kind));

  if (moment === "answer_lore") {
    const speak = modelAvailable && !quietTurn;
    return { speak, useModel: speak, joke: speak, callback: null, topic };
  }
  if (optional && !kind) return { speak: false, useModel: false, joke: false, callback: null, topic };

  const worthy = Boolean(kind && (JOKE_WORTHY.has(kind) || (isDig && style === "teasing")));
  const joke = modelAvailable && worthy && !optedOut && !sameTarget && !quietTurn && !(isDig && lastWasDig);
  const callback = !optedOut && kind ? findCallback(kind, targetIds, round, memory) : null;
  const lastHadCallback = Boolean(last?.topic.endsWith("+cb"));
  const useCallback = Boolean(callback && modelAvailable && !lastHadCallback && !optedOut);
  // a closing line that can recap the night is where the model earns its keep
  const recap = moment.startsWith("game_over") && memory.highlights.length > 0 && !optedOut;
  const useModel = modelAvailable && (joke || useCallback || recap);
  return {
    speak: true,
    useModel,
    joke: joke || useCallback,
    callback: useCallback ? callback : null,
    topic: useCallback ? `${topic}+cb` : topic,
  };
}
