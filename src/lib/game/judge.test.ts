import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeAnswer } from "./judge";

function grade(correctAnswer: string, submitted: string, acceptedAnswers: string[] = []) {
  return judgeAnswer({ question: "Test", correctAnswer, submitted, acceptedAnswers, allowLlm: false });
}

test("a sign, a decimal, or a single changed digit matters", async () => {
  for (const [correct, submitted] of [
    ["-42", "42"],
    ["3.14", "314"],
    ["12345678", "12345679"],
    ["-12.5°C", "12.5°C"],
    ["Apollo 11", "Apollo 12"],
  ]) {
    assert.equal((await grade(correct, submitted)).correct, false);
  }
  for (const [correct, submitted] of [
    [".25", "0.250"],
    ["42", "+42.00"],
    ["-0.0", "0"],
  ]) {
    assert.equal((await grade(correct, submitted)).correct, true);
  }
  assert.equal((await grade("−1,200", "-1200")).correct, true);
});
test("aliases, accents and adjacent typing errors count", async () => {
  assert.equal((await grade("Brazil", "Brasil", ["Brasil"])).judgedBy, "local_accepted_answer");
  assert.equal((await grade("São Paulo", "sao paulo")).correct, true);
  assert.equal((await grade("Jupiter", "Juipter")).correct, true);
  assert.equal((await grade("Paris", "Pairs")).correct, true);
  assert.equal((await grade("Saturn", "Saturm")).correct, true);
  assert.equal((await grade("One million", "1000001", ["1000000"])).correct, false);
  assert.equal((await grade("Mars", "")).correct, false);
});
