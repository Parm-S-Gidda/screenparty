// Run with: node --test src/lib/game/phaseTimer.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { phaseTimer } from "./phaseTimer.ts";

const at = "2026-01-01T00:00:00.000Z";
const session = (state: string, hostMode: "self" | "virtual", payload: object, settings: object = {}) =>
  ({ state, hostMode, payload, settings: { autoSkip: false, autoSkipSeconds: 30, ...settings } }) as never;

test("AI host times every waiting phase with the room's answer time", () => {
  assert.deepEqual(phaseTimer(session("WYR_CHOOSING", "virtual", { wyrRound: { openedAt: at } })), {
    openedAt: at, seconds: 30, onExpire: { type: "REVEAL_ROUND" },
  });
  assert.equal(phaseTimer(session("HOL_VOTING", "virtual", { holRound: { openedAt: at } }, { autoSkipSeconds: 45 }))?.seconds, 45);
  assert.equal(phaseTimer(session("TANK_INVESTING", "virtual", { tankRound: { investStart: at } }))?.seconds, 30);
});

test("writing phases get twice the answer time", () => {
  assert.equal(phaseTimer(session("GTP_ANSWERING", "virtual", { gtpRound: { openedAt: at } }))?.seconds, 60);
  assert.equal(phaseTimer(session("NUM_SUBMITTING", "virtual", { numRound: { openedAt: at } }))?.seconds, 60);
});

test("self-hosted games only show the timers they always had", () => {
  assert.equal(phaseTimer(session("WYR_CHOOSING", "self", { wyrRound: { openedAt: at } })), null);
  assert.equal(phaseTimer(session("MLT_VOTING", "self", { mltRound: { openedAt: at } }))?.seconds, 30);
  assert.equal(phaseTimer(session("BUZZ_OPEN", "self", { buzzOpenedAt: at })), null);
  assert.equal(phaseTimer(session("BUZZ_OPEN", "self", { buzzOpenedAt: at }, { autoSkip: true }))?.onExpire, null);
});

test("phase-specific clocks and actions", () => {
  assert.deepEqual(phaseTimer(session("COLLECTING", "virtual", { collectingOpenedAt: at }, { collectingSeconds: 90 })), {
    openedAt: at, seconds: 90, onExpire: { type: "FORCE_COLLECT_DONE" },
  });
  assert.equal(phaseTimer(session("CHARADES_ACTING", "virtual", { charadesRound: { actStart: at, actSeconds: 60 } }))?.seconds, 60);
  assert.equal(phaseTimer(session("REVEAL", "virtual", {})), null);
  assert.equal(phaseTimer(session("HOL_VOTING", "virtual", {})), null); // no openedAt yet
});

test("the trivia buzz clock carries used time over a miss and holds until it resumes", async () => {
  const { timerMsLeft } = await import("./phaseTimer.ts");
  const t0 = Date.parse(at);
  const reopened = phaseTimer(session("BUZZ_OPEN", "self", { buzzOpenedAt: new Date(t0 + 1600).toISOString(), buzzElapsedMs: 12_000 }, { autoSkip: true }))!;
  assert.equal(reopened.usedMs, 12_000);
  assert.equal(timerMsLeft(reopened, t0), 18_000); // held behind the pop-up
  assert.equal(timerMsLeft(reopened, t0 + 1600), 18_000); // resumes where it stopped
  assert.equal(timerMsLeft(reopened, t0 + 1600 + 5_000), 13_000);
  assert.equal(timerMsLeft(reopened, t0 + 60_000), 0);
});

test("trivia answer deadline survives polling and starts after speech", () => {
  assert.equal(phaseTimer(session("PLAYER_BUZZED", "virtual", { buzz: {} })), null);
  assert.deepEqual(phaseTimer(session("PLAYER_BUZZED", "virtual", { buzz: { openedAt: at } })), {
    openedAt: at, seconds: 45, onExpire: { type: "SKIP_QUESTION" },
  });
});

test("Two Truths times writing in both modes and only virtual voting", () => {
  for (const mode of ["self", "virtual"] as const) {
    assert.equal(phaseTimer(session("COLLECTING", mode, { collectingOpenedAt: at }, { collectingSeconds: 60 }))?.seconds, 60);
    const vote = phaseTimer(session("VOTING", mode, { ttalRound: { votingOpenedAt: at } }));
    assert.equal(vote?.seconds ?? null, mode === "virtual" ? 30 : null);
  }
});
