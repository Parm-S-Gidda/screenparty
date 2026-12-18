import assert from "node:assert/strict";
import { test } from "node:test";
import { getTutorial } from "../tutorials";
import { rankChange, triviaLeadLocked } from "./triviaScoring";

test("virtual host accounts for both a miss and a steal before declaring a runaway", () => {
  assert.equal(triviaLeadLocked(175, 1, true), false);
  assert.equal(triviaLeadLocked(176, 1, true), true);
  assert.equal(triviaLeadLocked(350, 2, true), false);
  assert.equal(triviaLeadLocked(101, 1, false), true);
});

test("rank commentary respects ties and signed deductions", () => {
  const others = [{ score: 100 }, { score: 75 }];
  assert.deepEqual(rankChange(100, 100, others), { curRank: 1, prevRank: 3 });
  assert.deepEqual(rankChange(75, -25, others), { curRank: 2, prevRank: 1 });
});

test("the tutorial only promises a queue when players can steal", () => {
  for (const mode of ["self", "virtual"] as const) {
    for (const retriesEnabled of [false, true]) {
      const steps = getTutorial("buzz_trivia", mode, { retriesEnabled })!;
      for (const id of ["buzz", "retries"]) {
        assert.equal(steps.some(step => step.id === id), retriesEnabled);
      }
    }
  }
});
