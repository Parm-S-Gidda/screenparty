import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildMemory, deriveHighlight, describeHighlight, findCallback, planBeat, scoreboardNotable, standingsHighlight,
  type Highlight, type MemoryRow, type RoomMemory,
} from "./hostMemory";

const names: Record<string, string> = { ari: "Ari", bea: "Bea", cam: "Cam" };
const nameOf = (id: string) => names[id];
const empty: RoomMemory = { highlights: [], standings: [], recent: [], lockedLeadSaid: false };
const row = (p: Partial<MemoryRow>): MemoryRow => ({
  moment: "x", status: "done", source: "template", highlight: null, topic: null, target_ids: [], output_text: null, delivered_at: null, ...p,
});

test("memory keeps five highlights and three delivered lines, newest first", () => {
  const rows: MemoryRow[] = [];
  for (let i = 9; i >= 1; i--) {
    rows.push(row({ highlight: { kind: "miss", round: i, playerIds: ["ari"] }, output_text: `line ${i}`, topic: "miss:ari", delivered_at: i % 2 ? "t" : null }));
  }
  const m = buildMemory(rows);
  assert.equal(m.highlights.length, 5);
  assert.equal(m.highlights[0].round, 9);
  assert.deepEqual(m.recent.map((r) => r.text), ["line 9", "line 7", "line 5"]); // undelivered lines are not memory
});

test("highlights come from revealed facts only", () => {
  assert.equal(deriveHighlight("answer_wrong", 2, { lastResult: { playerId: "ari", correct: false, points: 100, answerText: "Pluto" } })?.kind, "miss");
  assert.equal(deriveHighlight("answer_correct", 3, { lastResult: { playerId: "bea", correct: true, points: 75 } })?.kind, "steal");
  assert.equal(deriveHighlight("answer_correct", 3, { lastResult: { playerId: "bea", correct: false, points: 0 } }), null);
  const minority = deriveHighlight("wyr_reveal", 1, {
    wyrRound: { optionA: "a jet", optionB: "an island" },
    wyrReveal: { majority: "b", countA: 1, countB: 2, correctPredictorIds: ["cam", "bea"], choices: [{ playerId: "cam", choice: "a" }, { playerId: "bea", choice: "b" }, { playerId: "ari", choice: "b" }] },
  });
  assert.deepEqual(minority, { kind: "minority_read", round: 1, playerIds: ["cam"], detail: "an island", count: 1 });
  assert.equal(deriveHighlight("wyr_reveal", 1, { wyrReveal: { majority: "tie", countA: 0, countB: 0, correctPredictorIds: [], timedOut: true } })?.kind, "nobody");
  assert.equal(deriveHighlight("wyr_reveal", 1, { wyrReveal: { majority: "tie", countA: 1, countB: 1, correctPredictorIds: [] } })?.kind, "split");
  const bluff = deriveHighlight("ttal_reveal", 2, {
    ttalRound: { subjectId: "bea", statements: [{ id: "s", text: "I met a goat" }] },
    ttalReveal: { oddStatementId: "s", correctVoterIds: [], fooledVoterIds: ["ari", "cam"] },
  });
  assert.deepEqual(bluff, { kind: "bluff", round: 2, playerIds: ["bea"], count: 2, detail: "I met a goat" });
  assert.equal(deriveHighlight("ttal_reveal", 2, { ttalRound: { subjectId: "bea", statements: [] }, ttalReveal: { oddStatementId: "s", correctVoterIds: [], fooledVoterIds: [] } })?.kind, "nobody");
});

test("a comeback is a new leader who was last or missed earlier", () => {
  const before = standingsHighlight(1, [{ playerId: "bea", score: 200 }, { playerId: "cam", score: 100 }, { playerId: "ari", score: 0 }]);
  const memory = { ...empty, standings: [before!] };
  const now = standingsHighlight(3, [{ playerId: "ari", score: 300 }, { playerId: "bea", score: 250 }, { playerId: "cam", score: 100 }]);
  assert.deepEqual(scoreboardNotable(now, memory), { kind: "comeback", playerIds: ["ari"] });
  const cam = standingsHighlight(3, [{ playerId: "cam", score: 300 }, { playerId: "bea", score: 250 }, { playerId: "ari", score: 0 }]);
  assert.equal(scoreboardNotable(cam, memory)?.kind, "lead_change");
  // same leader, nothing new: the host stays quiet
  const same = standingsHighlight(2, [{ playerId: "bea", score: 300 }, { playerId: "cam", score: 100 }, { playerId: "ari", score: 0 }]);
  assert.equal(scoreboardNotable(same, memory), null);
  assert.equal(scoreboardNotable(same, memory, { lockedLead: true })?.kind, "locked_lead");
  assert.equal(scoreboardNotable(same, { ...memory, lockedLeadSaid: true }, { lockedLead: true }), null);
  assert.equal(scoreboardNotable(before, empty)?.kind, "first_leader");
});

test("callbacks only use an earlier contrasting fact about the same player", () => {
  const miss: Highlight = { kind: "miss", round: 2, playerIds: ["ari"], detail: "Pluto" };
  const memory = { ...empty, highlights: [miss] };
  assert.equal(findCallback("correct", ["ari"], 5, memory), miss);
  assert.equal(findCallback("correct", ["bea"], 5, memory), null);
  assert.equal(findCallback("correct", ["ari"], 2, memory), null); // same round is not a callback
  assert.equal(findCallback("miss", ["ari"], 5, memory), null); // never pile on
  assert.equal(describeHighlight(miss, nameOf), 'In round 2, Ari answered "Pluto" and got it wrong.');
});

test("beats: quiet scoreboards, no jokes about opted-out players, no back-to-back digs", () => {
  const base = { optional: false, style: "friendly" as const, modelAvailable: true, optOutIds: new Set<string>(), memory: empty, round: 3 };
  assert.equal(planBeat({ ...base, moment: "scoreboard_reveal", optional: true, kind: null, targetIds: [] }).speak, false);
  assert.equal(planBeat({ ...base, moment: "scoreboard_reveal", optional: true, kind: "comeback", targetIds: ["ari"] }).joke, true);
  const optedOut = planBeat({ ...base, moment: "ttal_reveal", kind: "bluff", targetIds: ["bea"], optOutIds: new Set(["bea"]) });
  assert.equal(optedOut.speak, true);
  assert.equal(optedOut.useModel, false);
  assert.equal(optedOut.joke, false);
  // a miss is only joke material when the room chose teasing, and never twice in a row
  assert.equal(planBeat({ ...base, moment: "answer_wrong", kind: "miss", targetIds: ["ari"] }).joke, false);
  assert.equal(planBeat({ ...base, style: "teasing", moment: "answer_wrong", kind: "miss", targetIds: ["ari"] }).joke, true);
  const afterDig = { ...empty, recent: [{ moment: "answer_wrong", topic: "miss:bea", targetIds: ["bea"], text: "x", joke: true }] };
  assert.equal(planBeat({ ...base, style: "teasing", memory: afterDig, moment: "answer_wrong", kind: "miss", targetIds: ["ari"] }).joke, false);
  // two jokes in a row earn a quiet turn
  const twoJokes = { ...empty, recent: [{ moment: "a", topic: "split:", targetIds: [], text: "x", joke: true }, { moment: "b", topic: "nobody:", targetIds: [], text: "y", joke: true }] };
  assert.equal(planBeat({ ...base, memory: twoJokes, moment: "wyr_reveal", kind: "unanimous", targetIds: [] }).joke, false);
  // commentary off: essentials only, from templates
  assert.deepEqual(
    [planBeat({ ...base, style: "off", moment: "wyr_reveal", kind: "split", targetIds: [] }), planBeat({ ...base, style: "off", moment: "answer_lore", optional: true, kind: null, targetIds: [] })].map((p) => [p.speak, p.useModel]),
    [[true, false], [false, false]]
  );
});
