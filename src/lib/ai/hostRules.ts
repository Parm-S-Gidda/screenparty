// Which host moments may be requested in which game and phase. The server
// checks every host-line request against this map (plus the current phase id)
// so a stale tab, a forged request or a client bug can't make the host speak
// about a phase that isn't on screen. Keep it in step with the cues in
// src/hooks/useVirtualHostDriver.ts (hostRules.test.ts checks every cue).

import type { HostMoment } from "./hostLines";

export type GameKind = "trivia" | "ttal" | "wyr" | "mlt" | "hol" | "gtp" | "tank" | "charades" | "num";

export const GAME_KIND: Record<string, GameKind> = {
  buzz_trivia: "trivia", ttal: "ttal", wyr: "wyr", mlt: "mlt", hol: "hol",
  gtp: "gtp", tank: "tank", charades: "charades", num: "num",
};

const ALL: GameKind[] = ["trivia", "ttal", "wyr", "mlt", "hol", "gtp", "tank", "charades", "num"];
const each = (states: string[]) => Object.fromEntries(ALL.map((g) => [g, states])) as Record<GameKind, string[]>;

type Rule = {
  /** game -> phases (current_state) where the moment may be spoken */
  where: Partial<Record<GameKind, string[]>>;
  /** optional banter: silent when commentary is off or nothing notable happened */
  optional?: boolean;
};

// how many waiting-room lines the host says before going quiet
export const LOBBY_BEATS = 6;

export const MOMENT_RULES: Record<HostMoment, Rule> = {
  lobby_waiting: { where: each(["LOBBY"]) },
  game_intro: {
    where: {
      trivia: ["QUESTION_PREVIEW"], ttal: ["COLLECTING"], wyr: ["WYR_CHOOSING"], mlt: ["MLT_VOTING"],
      hol: ["HOL_VOTING"], gtp: ["GTP_ANSWERING"], tank: ["TANK_PITCHING"], charades: ["CHARADES_ACTING"],
      num: ["NUM_SUBMITTING"],
    },
  },
  question_intro: { where: { trivia: ["QUESTION_PREVIEW"] } },
  final_question: { where: { trivia: ["QUESTION_PREVIEW"] } },
  read_question: { where: { trivia: ["BUZZ_OPEN"] } },
  buzz_received: { where: { trivia: ["PLAYER_BUZZED"] } },
  buzz_interrupted: { where: { trivia: ["PLAYER_BUZZED"] } },
  retry_next_player: { where: { trivia: ["PLAYER_BUZZED"] } },
  answer_correct: { where: { trivia: ["SHOW_ANSWER"] } },
  answer_wrong: { where: { trivia: ["BUZZ_OPEN", "PLAYER_BUZZED", "SHOW_ANSWER"] } },
  no_buzz_timeout: { where: { trivia: ["SHOW_ANSWER"] } },
  show_answer: { where: { trivia: ["SHOW_ANSWER"] } },
  answer_lore: { where: { trivia: ["SHOW_ANSWER"] }, optional: true },
  scoreboard_reveal: { where: each(["SCOREBOARD"]), optional: true },
  rank_rose: { where: { trivia: ["SCOREBOARD"] }, optional: true },
  rank_fell: { where: { trivia: ["SCOREBOARD"] }, optional: true },
  runaway_lead: { where: { trivia: ["SCOREBOARD"] }, optional: true },
  game_over_winner: { where: each(["GAME_OVER"]) },
  game_over_tie: { where: each(["GAME_OVER"]) },
  ttal_collect_intro: { where: { ttal: ["COLLECTING"] } },
  ttal_subject_intro: { where: { ttal: ["VOTING"] } },
  ttal_statement_read: { where: { ttal: ["VOTING"] } },
  ttal_reveal_intro: { where: { ttal: ["REVEAL"] } },
  ttal_reveal: { where: { ttal: ["REVEAL"] } },
  wyr_question_intro: { where: { wyr: ["WYR_CHOOSING"] } },
  wyr_reveal: { where: { wyr: ["REVEAL"] } },
  mlt_round_intro: { where: { mlt: ["MLT_VOTING"] } },
  mlt_reveal: { where: { mlt: ["REVEAL"] } },
  hol_round_intro: { where: { hol: ["HOL_VOTING"] } },
  hol_reveal: { where: { hol: ["HOL_REVEAL"] } },
  gtp_answering_intro: { where: { gtp: ["GTP_ANSWERING"] } },
  gtp_guessing: { where: { gtp: ["GTP_GUESSING"] } },
  gtp_answer_reveal: { where: { gtp: ["REVEAL"] } },
  tank_pitch_intro: { where: { tank: ["TANK_PITCHING"] } },
  tank_invest: { where: { tank: ["TANK_INVESTING"] } },
  tank_reveal: { where: { tank: ["REVEAL"] } },
  charades_round_intro: { where: { charades: ["CHARADES_ACTING"] } },
  charades_reveal: { where: { charades: ["REVEAL"] } },
  num_round_intro: { where: { num: ["NUM_SUBMITTING"] } },
  num_guessing: { where: { num: ["NUM_GUESSING"] } },
  num_reveal: { where: { num: ["REVEAL"] } },
};

export function momentAllowed(moment: HostMoment, gameType: string, state: string): boolean {
  const kind = GAME_KIND[gameType];
  return Boolean(kind && MOMENT_RULES[moment]?.where[kind]?.includes(state));
}

export function isOptionalMoment(moment: HostMoment): boolean {
  return Boolean(MOMENT_RULES[moment].optional);
}

/** One identity per phase + moment + substep: the dedupe key for paid work. */
export function hostRequestKey(phaseId: string, moment: HostMoment, substep?: string): string {
  return `${phaseId}:${moment}:${substep ?? ""}`;
}

export type HostStyle = "friendly" | "teasing" | "off";
export const HOST_STYLES: { value: HostStyle; label: string; desc: string }[] = [
  { value: "friendly", label: "Friendly", desc: "Warm jokes when something fun happens." },
  { value: "teasing", label: "Playful teasing", desc: "Roasts the plays, never the people." },
  { value: "off", label: "Commentary off", desc: "Just the instructions and results." },
];
export function hostStyleFrom(value: unknown): HostStyle {
  return value === "teasing" || value === "off" ? value : "friendly";
}
