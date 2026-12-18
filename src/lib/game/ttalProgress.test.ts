import { test } from "node:test";
import assert from "node:assert/strict";
import { nextTtalStep } from "./ttalProgress";

test("Two Truths skips absent writers without skipping the next round", () => {
  const order = ["a", "b", "c"];
  const writers = new Set(["a", "c"]);
  assert.equal(nextTtalStep(order, 0, 2, writers), "player");
  assert.equal(nextTtalStep(order, 2, 2, writers), "round");
  assert.equal(nextTtalStep(order, 3, 2, writers), "player");
  assert.equal(nextTtalStep(order, 3, 2, new Set(["a"])), "final");
});
