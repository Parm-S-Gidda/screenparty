import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveCue } from "./hostCues";
import { hostRequestKey, momentAllowed, MOMENT_RULES } from "./hostRules";
import { HOST_MOMENTS } from "./hostLines";
import type { RoomStateResponse } from "../game/types";

const statements = [{ id: "s1", text: "A" }, { id: "s2", text: "B" }, { id: "s3", text: "C" }];
const payloads: Record<string, Record<string, unknown>> = {
  PLAYER_BUZZED: { buzz: { playerId: "p1", attempt: 1, answerOpen: false } },
  SHOW_ANSWER: { lastResult: { playerId: "p1", correct: false, points: 100, at: "2026-01-01" } },
  GAME_OVER: { podium: [{ place: 1, playerIds: ["p1"] }] },
  VOTING: { ttalRound: { subjectId: "p1", statements } },
  REVEAL: { ttalReveal: {}, wyrReveal: {}, mltReveal: {}, gtpReveal: {}, tankReveal: {}, charadesReveal: {}, numReveal: {} },
};
const STATES: Record<string, string[]> = {
  buzz_trivia: ["QUESTION_PREVIEW", "BUZZ_OPEN", "PLAYER_BUZZED", "SHOW_ANSWER", "SCOREBOARD", "GAME_OVER"],
  ttal: ["COLLECTING", "VOTING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
  wyr: ["WYR_CHOOSING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
  mlt: ["MLT_VOTING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
  hol: ["HOL_VOTING", "HOL_REVEAL", "SCOREBOARD", "GAME_OVER"],
  gtp: ["GTP_ANSWERING", "GTP_GUESSING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
  tank: ["TANK_PITCHING", "TANK_INVESTING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
  charades: ["CHARADES_ACTING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
  num: ["NUM_SUBMITTING", "NUM_GUESSING", "REVEAL", "SCOREBOARD", "GAME_OVER"],
};

function room(gameType: string, stage: string, questionIndex: number): RoomStateResponse {
  return {
    session: {
      gameType, state: stage, questionIndex, questionCount: 5, phaseId: "phase-1", hostMode: "virtual",
      payload: payloads[stage] ?? {}, settings: { retriesEnabled: true },
    },
    scores: [{ playerId: "p1", score: 100 }, { playerId: "p2", score: 0 }],
  } as unknown as RoomStateResponse;
}

test("every cue the driver can produce, in all nine games, is allowed by the server", () => {
  let checked = 0;
  for (const [gameType, stages] of Object.entries(STATES)) {
    for (const stage of stages) {
      for (const q of [0, 2, 4]) {
        for (const interrupted of [false, true]) {
          const cue = deriveCue(room(gameType, stage, q), interrupted);
          for (const item of cue?.moments ?? []) {
            const moment = typeof item === "string" ? item : item.moment;
            assert.ok(momentAllowed(moment, gameType, stage), `${gameType} ${stage} ${moment}`);
            checked++;
          }
        }
      }
    }
  }
  assert.ok(checked > 60, `checked ${checked}`);
});

test("wrong-phase and other-game moments are rejected", () => {
  assert.equal(momentAllowed("ttal_reveal", "ttal", "VOTING"), false);
  assert.equal(momentAllowed("read_question", "buzz_trivia", "SHOW_ANSWER"), false);
  assert.equal(momentAllowed("wyr_reveal", "ttal", "REVEAL"), false);
  assert.equal(momentAllowed("charades_reveal", "charades", "CHARADES_ACTING"), false);
  assert.equal(momentAllowed("game_intro", "unknown_game", "LOBBY"), false);
  assert.equal(momentAllowed("scoreboard_reveal", "num", "SCOREBOARD"), true);
});

test("every moment has a rule and request keys separate statements", () => {
  for (const m of HOST_MOMENTS) assert.ok(MOMENT_RULES[m], m);
  assert.notEqual(hostRequestKey("ph", "ttal_statement_read", "s1"), hostRequestKey("ph", "ttal_statement_read", "s2"));
  assert.equal(hostRequestKey("ph", "read_question"), hostRequestKey("ph", "read_question"));
});

test("the trivia lore riff is stable per phase, so two tabs agree", () => {
  const a = deriveCue(room("buzz_trivia", "SHOW_ANSWER", 1))!.moments;
  const b = deriveCue(room("buzz_trivia", "SHOW_ANSWER", 1))!.moments;
  assert.deepEqual(a, b);
});
