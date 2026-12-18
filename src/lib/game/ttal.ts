// Two Truths and a Lie engine (PRD §29). Same server-authoritative pattern as
// trivia: this module is the only writer of game state, statements' odd flags
// and live votes stay server-side until the engine reveals them in
// public_payload. Supports the "Two Lies and a Truth" variation, the odd
// statement is the truth instead; mechanics are identical.
//
// The game runs `settings.rounds` full cycles (default 3): each cycle every
// player writes a fresh set of statements (COLLECTING), then everyone takes a
// turn as the subject. Statement slots are fixed, truths first, the lie last
// (or the truth first in the two-lies variation), so the odd index is derived
// server-side from the variation, and the statements are shuffled when shown.

import { nextTtalStep } from "./ttalProgress";
import { TTAL_POINTS, LIMITS } from "@/lib/constants";
import { trackUsage } from "@/lib/ai/usage";
import { containsBlockedWord } from "@/lib/moderation";
import {
  activePlayers,
  assertState,
  endGame,
  GameError,
  handleSelectHost,
  isHostActor,
  shuffle,
  updateSession,
  type Ctx,
} from "./engine";
import type { GameAction } from "./types";

const MIN_PLAYERS = 3; // a subject plus at least two voters

export async function applyTtalAction(ctx: Ctx, action: GameAction): Promise<void> {
  switch (action.type) {
    case "SELECT_HOST":
      // A player-host plays normally but paces the rounds
      // from their phone instead of the main screen
      if (ctx.actor.kind !== "account_host") throw new GameError(403, "Only the room owner can do that");
      return handleSelectHost(ctx, action.playerId);
    case "START_GAME":
      return handleStart(ctx);
    case "SUBMIT_STATEMENTS":
      return handleSubmitStatements(ctx, action.statements);
    case "CAST_VOTE":
      return handleCastVote(ctx, action.statementId);
    case "FORCE_COLLECT_DONE":
      assertHost(ctx);
      assertState(ctx.session, ["COLLECTING"]);
      return turn(ctx, { close_now: true });
    case "REVEAL_ROUND":
      assertHost(ctx);
      assertState(ctx.session, ["VOTING"]);
      return turn(ctx, { close_now: true });
    case "SHOW_SCOREBOARD":
      return handleShowScoreboard(ctx);
    case "NEXT_ROUND":
      assertHost(ctx);
      assertState(ctx.session, ["SCOREBOARD"]);
      return turn(ctx, { close_now: true });
    default:
      throw new GameError(400, `${action.type} isn't part of this game`);
  }
}

function assertHost(ctx: Ctx) {
  if (!isHostActor(ctx.actor)) throw new GameError(403, "Only the host can do that");
}

function assertPlayer(ctx: Ctx): string {
  if (ctx.actor.kind !== "player") throw new GameError(403, "Only players can do that");
  return ctx.actor.playerId;
}

async function handleStart(ctx: Ctx) {
  if (ctx.actor.kind !== "account_host") throw new GameError(403, "Only the room owner can do that");
  assertState(ctx.session, ["LOBBY"]);
  const players = await activePlayers(ctx);
  if (players.length < MIN_PLAYERS)
    throw new GameError(400, `Need at least ${MIN_PLAYERS} players for this game`);
  // self mode: a player-host paces the rounds from their phone (they still play)
  if (ctx.session.host_mode === "self" && !players.some((p) => p.is_host)) {
    throw new GameError(400, "Select a player to host first");
  }

  const subjectOrder = shuffle(players.map((p) => p.id));
  const rounds = Math.max(Number(ctx.session.settings.rounds) || 1, 1);

  const { error } = await ctx.admin
    .from("scores")
    .insert(players.map((p) => ({ session_id: ctx.session.id, player_id: p.id, score: 0 })));
  if (error) throw new GameError(500, error.message);

  await updateSession(ctx, {
    current_state: "COLLECTING",
    current_question_index: 0,
    question_count: subjectOrder.length * rounds,
    settings: { ...ctx.session.settings, subjectOrder, rounds, ttalPoints: TTAL_POINTS },
    started_at: new Date().toISOString(),
    public_payload: { collectingOpenedAt: new Date().toISOString() },
  });
  await ctx.admin.from("rooms").update({ status: "in_game" }).eq("id", ctx.room.id);
  if (ctx.session.host_mode === "virtual") {
    await trackUsage(ctx.admin, ctx.room.host_user_id, "ai_host_games", 1);
  }
}

async function handleSubmitStatements(ctx: Ctx, rawStatements: string[]) {
  const playerId = assertPlayer(ctx);
  assertState(ctx.session, ["COLLECTING"]);
  if (
    !Array.isArray(rawStatements) ||
    rawStatements.length !== 3 ||
    rawStatements.some((s) => typeof s !== "string")
  )
    throw new GameError(400, "Submit exactly three statements");
  const statements = rawStatements.map((s) => s.replace(/\s+/g, " ").trim());
  for (const s of statements) {
    if (s.length < 3 || s.length > LIMITS.statementMaxLength)
      throw new GameError(400, `Use 3 to ${LIMITS.statementMaxLength} characters per statement`);
    if (containsBlockedWord(s)) throw new GameError(400, "Keep your statements friendly");
  }
  const distinct = new Set(statements.map((s) => s.toLowerCase()));
  if (distinct.size !== 3) throw new GameError(400, "Your statements must all be different");

  return turn(ctx, { participant: playerId, lines: statements });
}

async function handleCastVote(ctx: Ctx, statementId: string) {
  const voterId = assertPlayer(ctx);
  assertState(ctx.session, ["VOTING"]);
  const round = ctx.session.public_payload.ttalRound;
  if (!round) throw new GameError(409, "Voting has ended");
  if (voterId === round.subjectId) throw new GameError(403, "You can't vote on your own statements");
  if (!round.statements.some((s) => s.id === statementId))
    throw new GameError(400, "That statement isn't part of this round");

  return turn(ctx, { participant: voterId, ballot: statementId });
}

async function turn(
  ctx: Ctx,
  input:
    { participant: string; lines: string[] } | { participant: string; ballot: string } | { close_now: true },
) {
  const { data, error } = await ctx.admin.rpc("ttal_turn", {
    sid: ctx.session.id,
    expected_phase: ctx.session.phase_id,
    ...input,
  });
  if (error) throw new GameError(500, "Could not save this turn. Try again.");
  if (data === "finished") return endGame(ctx);
  if (data === "inactive") throw new GameError(403, "You left this game");
  if (data === "invalid") throw new GameError(400, "Check your answers");
  if (data === "duplicate") throw new GameError(409, "Already locked in");
  if (data === "late" || data === "stale") throw new GameError(409, "Time’s up for this turn");
}

async function handleShowScoreboard(ctx: Ctx) {
  assertHost(ctx);
  assertState(ctx.session, ["REVEAL"]);
  const { settings, current_question_index: index } = ctx.session;
  const order = settings.subjectOrder ?? [];
  const { data, error } = await ctx.admin
    .from("ttal_statements")
    .select("player_id")
    .eq("session_id", ctx.session.id)
    .eq("round_number", Math.floor(index / order.length));
  if (error) throw new GameError(500, "Could not load the next turn");
  const active = new Set((await activePlayers(ctx)).map((p) => p.id));
  const writers = new Set<string>((data ?? []).map((s) => s.player_id).filter((id) => active.has(id)));
  if (nextTtalStep(order, index, settings.rounds ?? 1, writers) === "final") return endGame(ctx);
  await updateSession(ctx, { current_state: "SCOREBOARD", public_payload: {} });
}
