import { test } from "node:test";
import assert from "node:assert/strict";
import { hostMood, MOMENT_MOOD, textVisemes } from "./hostSprite";
import { HOST_MOMENTS } from "../ai/hostLines";
import { TUTORIALS } from "../tutorials";

test("every mapped mood key is a real host moment or tutorial step", () => {
  const stepIds = new Set(Object.values(TUTORIALS).flatMap((m) => Object.values(m).flat()).map((s) => s.id));
  for (const key of Object.keys(MOMENT_MOOD))
    assert.ok((HOST_MOMENTS as readonly string[]).includes(key) || stepIds.has(key), key);
});

test("host mood: by moment, else by punctuation", () => {
  assert.equal(hostMood("answer_wrong", "Oof."), "sad");
  assert.equal(hostMood("welcome", "Hi."), "happy");
  assert.equal(hostMood("read_question", "What is it?"), "neutral");
  assert.equal(hostMood(null, "Let's go!"), "happy");
});

test("text visemes: one per letter, audio tags dropped", () => {
  assert.deepEqual(textVisemes("[laughs] Ma, so!"), ["rest", "rest", "wide", "rest", "rest", "small", "o", "rest"]);
});
