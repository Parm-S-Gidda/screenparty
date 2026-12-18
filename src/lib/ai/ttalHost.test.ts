import { test } from "node:test";
import assert from "node:assert/strict";
import { generateHostLine } from "./hostLines";

test("reverse variation never asks for three truths or tells voters to find a fake", async (t) => {
  const ctx = { gameKind: "ttal", variationWord: "truth" } as const;
  for (const value of [0, 0.34, 0.55, 0.99]) {
    const rng = t.mock.method(Math, "random", () => value);
    for (const moment of ["game_intro", "ttal_collect_intro", "ttal_reveal_intro"] as const) {
      const { text } = await generateHostLine(moment, ctx);
      assert.doesNotMatch(text, /two truths|the fake/i);
    }
    rng.mock.restore();
  }
});

test("the host does not credit absent voters", async () => {
  const line = await generateHostLine("ttal_reveal", { gameKind: "ttal", caughtCount: 0, fooledCount: 0 });
  assert.match(line.text, /no votes/i);
});
