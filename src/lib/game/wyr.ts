// Majority Would You Rather engine (PRD §29): each round everyone privately
// picks their own answer AND predicts what the majority picked. Correct
// majority predictions score; ties score nothing. Choices and predictions
// live in wyr_answers (service-role only) until the engine reveals them.

import { timerMsLeft } from "./phaseTimer";
import { WYR_POINTS } from "@/lib/constants";
import { trackUsage } from "@/lib/ai/usage";
import {
  activePlayers,
  assertState,
  assertTeamsReady,
  endGame,
  GameError,
  isHostActor,
  updateSession,
  type Ctx,
  shuffle,
} from "./engine";
import type { GameAction, PublicPayload } from "./types";

const MIN_PLAYERS = 3; // a "majority" needs at least three opinions

export async function applyWyrAction(ctx: Ctx, action: GameAction): Promise<void> {
  switch (action.type) {
    case "START_GAME":
      return handleStart(ctx);
    case "SUBMIT_WYR":
      if (ctx.actor.kind !== "player") throw new GameError(403, "Only players can answer");
      if (!["a", "b"].includes(action.choice) || !["a", "b"].includes(action.prediction))
        throw new GameError(400, "Pick an option and a prediction");
      return roundAction(ctx, { voter: ctx.actor.playerId, pick: action.choice, guess: action.prediction });
    case "REVEAL_ROUND":
      assertHost(ctx);
      return roundAction(ctx, { close_now: true });
    case "SHOW_SCOREBOARD":
      return handleShowScoreboard(ctx);
    case "NEXT_ROUND":
      return handleNextRound(ctx);
    default:
      throw new GameError(400, `${action.type} isn't part of this game`);
  }
}

function assertHost(ctx: Ctx) {
  if (!isHostActor(ctx.actor)) throw new GameError(403, "Only the host can do that");
}

// ---------------------------------------------------------------------------

async function handleStart(ctx: Ctx) {
  if (ctx.actor.kind !== "account_host") throw new GameError(403, "Only the room owner can do that");
  assertState(ctx.session, ["LOBBY"]);
  const players = await activePlayers(ctx);
  if (players.length < MIN_PLAYERS)
    throw new GameError(400, `Need at least ${MIN_PLAYERS} players for this game`);
  assertTeamsReady(players, ctx.session.settings.teamsEnabled);

  const { settings } = ctx.session;
  let pool = settings.aiPool;
  if (!settings.storePackId && !settings.aiTopic) {
    const { data, error } = await ctx.admin.from("wyr_questions").select("option_a, option_b");
    if (error) throw new GameError(500, "Could not load dilemmas");
    pool = data ?? [];
  }
  const questions = shuffle(pool ?? [])
    .slice(0, settings.questionCount)
    .map((q) => ({
      a: String(q.option_a ?? "").trim(),
      b: String(q.option_b ?? "").trim(),
    }));
  if (questions.length !== settings.questionCount || questions.some((q) => !q.a || !q.b || q.a === q.b))
    throw new GameError(409, "This pack needs more playable dilemmas. Choose a shorter game.");

  const { error: sErr } = await ctx.admin
    .from("scores")
    .insert(players.map((p) => ({ session_id: ctx.session.id, player_id: p.id, score: 0 })));
  if (sErr) throw new GameError(500, sErr.message);

  await updateSession(ctx, {
    current_state: "WYR_CHOOSING",
    current_question_index: 0,
    question_count: questions.length,
    settings: { ...ctx.session.settings, wyrQuestions: questions },
    started_at: new Date().toISOString(),
    public_payload: roundPayload(questions, 0),
  });
  await ctx.admin.from("rooms").update({ status: "in_game" }).eq("id", ctx.room.id);
  if (ctx.session.host_mode === "virtual") {
    await trackUsage(ctx.admin, ctx.room.host_user_id, "ai_host_games", 1);
  }
}

function roundPayload(questions: { a: string; b: string }[], index: number): PublicPayload {
  const q = questions[index];
  return {
    wyrRound: {
      optionA: q.a,
      optionB: q.b,
      points: WYR_POINTS.correctPrediction,
      openedAt: new Date().toISOString(),
    },
  };
}

// The database checks the phase under lock and commits the last ballot,
// scores and public reveal together, even if the host closes voting at once.
async function roundAction(
  ctx: Ctx,
  args: { voter: string; pick: string; guess: string } | { close_now: true },
) {
  assertState(ctx.session, ["WYR_CHOOSING"]);
  const openedAt = ctx.session.public_payload.wyrRound?.openedAt;
  if (
    "voter" in args &&
    ctx.session.host_mode === "virtual" &&
    openedAt &&
    !timerMsLeft({ openedAt, seconds: ctx.session.settings.autoSkipSeconds }, Date.now())
  )
    throw new GameError(409, "Voting has closed");
  const { data, error } = await ctx.admin.rpc("wyr_round_action", {
    sid: ctx.session.id,
    expected_phase: ctx.session.phase_id,
    ...args,
  });
  if (error) throw new GameError(500, "Could not save this round. Try again.");
  if (data === "inactive") throw new GameError(403, "You have left this room");
  if (data === "duplicate") throw new GameError(409, "You already answered this round");
  if (data === "stale") throw new GameError(409, "Voting has closed");
}

async function handleShowScoreboard(ctx: Ctx) {
  assertHost(ctx);
  assertState(ctx.session, ["REVEAL"]);
  const isLast = ctx.session.current_question_index + 1 >= ctx.session.question_count;
  if (isLast) {
    await endGame(ctx);
    return;
  }
  await updateSession(ctx, { current_state: "SCOREBOARD", public_payload: {} });
}

async function handleNextRound(ctx: Ctx) {
  assertHost(ctx);
  assertState(ctx.session, ["SCOREBOARD"]);
  const questions = ctx.session.settings.wyrQuestions ?? [];
  const nextIndex = ctx.session.current_question_index + 1;
  if (nextIndex >= questions.length) {
    await endGame(ctx);
    return;
  }
  await updateSession(ctx, {
    current_state: "WYR_CHOOSING",
    current_question_index: nextIndex,
    public_payload: roundPayload(questions, nextIndex),
  });
}
