// Which host lines play in each phase of each game, and what the Virtual Host
// does next. Pure: the driver (src/hooks/useVirtualHostDriver.ts) runs these
// cues; the server re-checks every moment against hostRules.ts.
//
// Adding a game's commentary in a Phase 2 pass: add its moments here, allow
// them in hostRules.ts MOMENT_RULES, build their facts in hostLineService.ts
// buildContext, and (optionally) a reveal Highlight in hostMemory.ts.

import { TTAL_REVEAL_MS } from "../game/ttalProgress";
import type { RoomStateResponse, GameAction } from "../game/types";
import type { HostMoment } from "./hostLines";

// Stable per phase, so a reload or a second tab makes the same choice.
export function phaseRoll(phaseId: string | undefined): number {
  let h = 0;
  for (const c of phaseId ?? "") h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h % 100) / 100;
}

type CueMoment =
  | HostMoment
  | {
      moment: HostMoment;
      statementId?: string;
      // silence (caption cleared) before this line, e.g. letting the reveal
      // animation finish before the host reacts to the outcome
      preDelayMs?: number;
    };

export type Cue = {
  key: string;
  moments: CueMoment[];
  action?: GameAction;
  pauseMs?: number; // extra beat before the follow-up action (e.g. scoreboard)
};

export function deriveCue(state: RoomStateResponse, wasInterrupted = false): Cue | null {
  const session = state.session;
  if (!session) return null;
  const payload = session.payload;
  const q = session.questionIndex;
  if (session.payload.endedByHost) return null; // no winner to announce

  if (session.gameType === "ttal") return deriveTtalCue(state);
  if (session.gameType === "wyr") return deriveWyrCue(state);
  if (session.gameType === "mlt") return deriveMltCue(state);
  if (session.gameType === "hol") return deriveHolCue(state);
  if (session.gameType === "gtp") return deriveGtpCue(state);
  if (session.gameType === "tank") return deriveTankCue(state);
  if (session.gameType === "charades") return deriveCharadesCue(state);
  if (session.gameType === "num") return deriveNumCue(state);

  switch (session.state) {
    case "QUESTION_PREVIEW": {
      const moments: HostMoment[] = [];
      if (q === 0) moments.push("game_intro");
      moments.push(q + 1 === session.questionCount ? "final_question" : "question_intro");
      return { key: `preview:${q}`, moments, action: { type: "DISPLAY_QUESTION" } };
    }
    case "BUZZ_OPEN": {
      // reopened after a wrong answer with nobody left in the buzz queue
      if (payload.lastResult && !payload.lastResult.correct) {
        return { key: `wrong-reopen:${q}:${payload.lastResult.at}`, moments: ["answer_wrong"] };
      }
      // fresh question on screen: read it out loud (players can buzz mid-read)
      return { key: `read:${q}`, moments: ["read_question"] };
    }
    case "PLAYER_BUZZED": {
      const buzz = payload.buzz;
      if (!buzz || buzz.answerOpen) return null;
      // If the host was mid-sentence, acknowledge the interruption
      if (wasInterrupted) {
        return {
          key: `buzz:${q}:${buzz.playerId}:${buzz.attempt}`,
          moments: ["buzz_interrupted"],
          action: { type: "OPEN_ANSWER" },
        };
      }
      // direct steal: call out the miss before handing the floor over (a fresh
      // buzz after a reopened window already had its answer_wrong moment)
      const directSteal =
        buzz.attempt > 1 &&
        payload.lastResult &&
        !payload.lastResult.correct &&
        (!payload.buzzOpenedAt || payload.buzzOpenedAt < payload.lastResult.at);
      const moments: HostMoment[] = directSteal
        ? ["answer_wrong", "retry_next_player"]
        : [buzz.attempt > 1 ? "retry_next_player" : "buzz_received"];
      return {
        key: `buzz:${q}:${buzz.playerId}:${buzz.attempt}`,
        moments,
        action: { type: "OPEN_ANSWER" },
      };
    }
    case "SHOW_ANSWER": {
      const moments: HostMoment[] = [];
      if (payload.lastResult) {
        moments.push(payload.lastResult.correct ? "answer_correct" : "answer_wrong");
      } else if (payload.skipped) {
        moments.push("no_buzz_timeout");
      }
      if (!payload.lastResult?.correct) moments.push("show_answer");
      // about a third of answers get a lore riff (optional, the server can still pass)
      if (phaseRoll(session.phaseId) < 0.33) moments.push("answer_lore");
      return {
        key: `answer:${q}`,
        moments,
        action: { type: "SHOW_SCOREBOARD" },
        // Even without audio, leave time to read the answer after the stamp.
        pauseMs: 5000,
      };
    }
    case "SCOREBOARD":
      // the server picks at most one notable change (a comeback, new leader,
      // locked lead, rank climb) or stays quiet
      return {
        key: `scoreboard:${q}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_QUESTION" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return {
        key: "gameover",
        moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"],
      };
    }
    default:
      return null;
  }
}

// Majority Would You Rather cues: intro each dilemma, narrate the reveal.
export function deriveWyrCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;

  switch (session.state) {
    case "WYR_CHOOSING": {
      const moments: Cue["moments"] =
        session.questionIndex === 0 ? ["game_intro", "wyr_question_intro"] : ["wyr_question_intro"];
      return { key: `wyr-q:${session.questionIndex}`, moments };
    }
    case "REVEAL":
      return {
        key: `wyr-reveal:${session.questionIndex}`,
        moments: ["wyr_reveal"],
        action: { type: "SHOW_SCOREBOARD" },
        pauseMs: 5000,
      };
    case "SCOREBOARD":
      return {
        key: `wyr-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return {
        key: "gameover",
        moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"],
      };
    }
    default:
      return null;
  }
}

// Two Truths and a Lie cues: the AI paces collection, rounds, and reveals.
// Votes auto-close server-side when everyone has voted; the driver only
// advances after reveals and scoreboards (and force-reveals on timeout below).
function deriveTtalCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;

  switch (session.state) {
    case "COLLECTING":
      // fires once per round: every cycle starts with a fresh COLLECTING phase
      return {
        key: `ttal-collect:${session.questionIndex}`,
        moments:
          session.questionIndex === 0
            ? ["game_intro", "ttal_collect_intro"]
            : ["ttal_collect_intro"],
      };
    case "VOTING": {
      const round = payload.ttalRound;
      if (!round) return null;
      // Read all three unless the voting deadline or the host closes the turn.
      return {
        key: `ttal-subject:${session.questionIndex}:${round.subjectId}`,
        moments: [
          "ttal_subject_intro",
          ...round.statements.map((s) => ({
            moment: "ttal_statement_read" as const,
            statementId: s.id,
          })),
        ],
      };
    }
    case "REVEAL":
      return {
        key: `ttal-reveal:${session.questionIndex}`,
        moments: payload.skipped ? [] : [
          "ttal_reveal_intro",
          { moment: "ttal_reveal", preDelayMs: TTAL_REVEAL_MS },
        ],
        action: { type: "SHOW_SCOREBOARD" },
        pauseMs: 3500,
      };
    case "SCOREBOARD":
      return {
        key: `ttal-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return {
        key: "gameover",
        moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"],
      };
    }
    default:
      return null;
  }
}

function deriveMltCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;
  switch (session.state) {
    case "MLT_VOTING": {
      const moments: Cue["moments"] =
        session.questionIndex === 0 ? ["game_intro", "mlt_round_intro"] : ["mlt_round_intro"];
      return { key: `mlt-voting:${session.questionIndex}`, moments };
    }
    case "REVEAL":
      return {
        key: `mlt-reveal:${session.questionIndex}`,
        moments: ["mlt_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 2000,
      };
    case "SCOREBOARD":
      return {
        key: `mlt-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return { key: "gameover", moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"] };
    }
    default: return null;
  }
}

function deriveHolCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;
  switch (session.state) {
    case "HOL_VOTING": {
      const moments: Cue["moments"] =
        session.questionIndex === 0 ? ["game_intro", "hol_round_intro"] : ["hol_round_intro"];
      return { key: `hol-voting:${session.questionIndex}`, moments };
    }
    case "HOL_REVEAL":
      return {
        key: `hol-reveal:${session.questionIndex}`,
        moments: ["hol_reveal"],
        action: { type: "SHOW_SCOREBOARD" },
        pauseMs: 1800,
      };
    case "SCOREBOARD":
      return {
        key: `hol-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return { key: "gameover", moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"] };
    }
    default: return null;
  }
}

function deriveGtpCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;
  const q = session.questionIndex;
  const answerIdx = payload.gtpRound?.answerIndex ?? 0;
  switch (session.state) {
    case "GTP_ANSWERING": {
      const moments: Cue["moments"] =
        q === 0 ? ["game_intro", "gtp_answering_intro"] : ["gtp_answering_intro"];
      return { key: `gtp-answering:${q}`, moments };
    }
    case "GTP_GUESSING":
      return {
        key: `gtp-guessing:${q}:${answerIdx}`,
        moments: ["gtp_guessing"],
      };
    case "REVEAL":
      return {
        key: `gtp-reveal:${q}:${answerIdx}`,
        moments: ["gtp_answer_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 3500,
      };
    case "SCOREBOARD":
      return {
        key: `gtp-scoreboard:${q}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return { key: "gameover", moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"] };
    }
    default: return null;
  }
}

function deriveTankCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;
  switch (session.state) {
    case "TANK_PITCHING": {
      const moments: Cue["moments"] =
        session.questionIndex === 0 ? ["game_intro", "tank_pitch_intro"] : ["tank_pitch_intro"];
      return { key: `tank-pitching:${session.questionIndex}`, moments };
    }
    case "TANK_INVESTING":
      return {
        key: `tank-investing:${session.questionIndex}`,
        moments: ["tank_invest"],
      };
    case "REVEAL":
      return {
        key: `tank-reveal:${session.questionIndex}`,
        moments: ["tank_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 1800,
      };
    case "SCOREBOARD":
      return {
        key: `tank-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return { key: "gameover", moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"] };
    }
    default: return null;
  }
}

function deriveCharadesCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;
  switch (session.state) {
    case "CHARADES_ACTING": {
      const moments: Cue["moments"] =
        session.questionIndex === 0 ? ["game_intro", "charades_round_intro"] : ["charades_round_intro"];
      return { key: `charades-acting:${session.questionIndex}`, moments };
    }
    case "REVEAL":
      return {
        key: `charades-reveal:${session.questionIndex}`,
        moments: ["charades_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 1800,
      };
    case "SCOREBOARD":
      return {
        key: `charades-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return { key: "gameover", moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"] };
    }
    default: return null;
  }
}

function deriveNumCue(state: RoomStateResponse): Cue | null {
  const session = state.session!;
  const payload = session.payload;
  switch (session.state) {
    case "NUM_SUBMITTING": {
      const moments: Cue["moments"] =
        session.questionIndex === 0 ? ["game_intro", "num_round_intro"] : ["num_round_intro"];
      return { key: `num-submitting:${session.questionIndex}`, moments };
    }
    case "NUM_GUESSING": {
      const g = payload.numGuessing;
      // after each flip, a beat to take it in, then the next example
      if (g?.shown)
        return { key: `num-shown:${session.questionIndex}:${g.index ?? 0}`, moments: [], action: { type: "NEXT_NUM_EXAMPLE", index: g.index ?? 0 }, pauseMs: 3000 };
      if ((g?.index ?? 0) > 0) return null;
      return {
        key: `num-guessing:${session.questionIndex}`,
        moments: ["num_guessing"],
      };
    }
    case "REVEAL":
      return {
        key: `num-reveal:${session.questionIndex}`,
        moments: ["num_reveal"],
        // num's REVEAL -> SCOREBOARD step is NEXT_ROUND (it has no SHOW_SCOREBOARD)
        action: { type: "NEXT_ROUND" },
        pauseMs: 2000,
      };
    case "SCOREBOARD":
      return {
        key: `num-scoreboard:${session.questionIndex}`,
        moments: ["scoreboard_reveal"],
        action: { type: "NEXT_ROUND" },
        pauseMs: 4000,
      };
    case "GAME_OVER": {
      const winners = payload.podium?.find((e) => e.place === 1);
      return { key: "gameover", moments: [(winners?.playerIds.length ?? 1) > 1 ? "game_over_tie" : "game_over_winner"] };
    }
    default: return null;
  }
}
