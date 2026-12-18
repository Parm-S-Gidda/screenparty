// Number Crunch Game: each round one player is "the guesser", they see a
// theme but no number. Everyone else secretly gets a number 1–10 and submits
// an example that represents that position on the scale. Once all examples are
// in, the guesser places them one at a time (authors hidden): pick a number,
// lock it, the real number flips over, then the next example comes up. After
// the last one the round summary scores everything at once.

import { NUM_POINTS, LIMITS, numPoints } from "@/lib/constants";
import { containsBlockedWord } from "@/lib/moderation";
import { trackUsage } from "@/lib/ai/usage";
import {
  activePlayers,
  assertState,
  endGame,
  GameError,
  isHostActor,
  shuffle,
  updateSession,
  type Ctx,
  themedPool,
} from "./engine";
import type { GameAction, NumPlaced, PublicPayload } from "./types";

const MIN_PLAYERS = 3;

export async function applyNumAction(ctx: Ctx, action: GameAction): Promise<void> {
  switch (action.type) {
    case "START_GAME":
      return handleStart(ctx);
    case "SUBMIT_NUM_EXAMPLE":
      return handleSubmitExample(ctx, action.text);
    case "LOCK_NUM_GUESS":
      return handleLockGuess(ctx, action.number);
    case "NEXT_NUM_EXAMPLE":
      return handleNextExample(ctx, action.index);
    case "DRAFT_NUM_GUESS":
      return handleDraftGuess(ctx, action.playerId, action.number);
    case "REVEAL_ROUND":
      return handleForceReveal(ctx);
    case "NEXT_ROUND":
      return handleNextRound(ctx);
    default:
      throw new GameError(400, `${action.type} isn't part of this game`);
  }
}

function assertHost(ctx: Ctx) {
  if (!isHostActor(ctx.actor)) throw new GameError(403, "Only the host can do that");
}

function distributeNumbers(count: number): number[] {
  if (count === 0) return [];
  if (count === 1) return [5];
  const step = 9 / (count - 1);
  return Array.from({ length: count }, (_, i) => Math.round(1 + i * step));
}

async function handleStart(ctx: Ctx) {
  if (ctx.actor.kind !== "account_host")
    throw new GameError(403, "Only the room owner can do that");
  assertState(ctx.session, ["LOBBY"]);
  const players = await activePlayers(ctx);
  if (players.length < MIN_PLAYERS)
    throw new GameError(400, `Need at least ${MIN_PLAYERS} players for Number Crunch`);

  const { data: rows, error } = await ctx.admin
    .from("num_themes")
    .select("theme, scale_low, scale_high");
  if (error || !rows || rows.length === 0) throw new GameError(500, "No themes available");

  const count = players.length; // one round per player (each is guesser once)
  const themes = themedPool(ctx.session.settings.aiPool, rows).slice(0, count).map((r) => ({
    theme: r.theme,
    scaleLow: r.scale_low,
    scaleHigh: r.scale_high,
  }));

  if (themes.length < count) throw new GameError(409, "Not enough themes for this group");
  const guesserOrder = shuffle(players.map((p) => p.id));

  // Pre-assign numbers for each round
  const numNumberAssignments = guesserOrder.map((guesserId) => {
    const exampleGivers = players.filter((p) => p.id !== guesserId);
    const numbers = distributeNumbers(exampleGivers.length);
    return shuffle(exampleGivers).map((p, i) => ({ playerId: p.id, number: numbers[i] }));
  });

  await ctx.admin.from("scores").insert(
    players.map((p) => ({ session_id: ctx.session.id, player_id: p.id, score: 0 }))
  );

  const firstGuesser = guesserOrder[0];
  const payload: PublicPayload = {
    numRound: {
      guesserPlayerId: firstGuesser,
      theme: themes[0].theme,
      scaleLow: themes[0].scaleLow,
      scaleHigh: themes[0].scaleHigh,
      openedAt: new Date().toISOString(),
    },
  };
  await updateSession(ctx, {
    current_state: "NUM_SUBMITTING",
    current_question_index: 0,
    question_count: count,
    current_player_id: firstGuesser,
    settings: {
      ...ctx.session.settings,
      numThemes: themes,
      numGuesserOrder: guesserOrder,
      numNumberAssignments,
    },
    started_at: new Date().toISOString(),
    public_payload: payload,
  });
  await ctx.admin.from("rooms").update({ status: "in_game" }).eq("id", ctx.room.id);
  if (ctx.session.host_mode === "virtual") {
    await trackUsage(ctx.admin, ctx.room.host_user_id, "ai_host_games", 1);
  }
}

async function handleSubmitExample(ctx: Ctx, rawText: string) {
  if (ctx.actor.kind !== "player") throw new GameError(403, "Only players can submit examples");
  const playerId = ctx.actor.playerId;
  assertState(ctx.session, ["NUM_SUBMITTING"]);

  const guesserOrder = ctx.session.settings.numGuesserOrder ?? [];
  const guesserPlayerId = guesserOrder[ctx.session.current_question_index];
  if (playerId === guesserPlayerId)
    throw new GameError(403, "The guesser doesn't submit an example");

  const text = String(rawText ?? "").trim().slice(0, LIMITS.numExampleMaxLength);
  if (text.length < 1) throw new GameError(400, "Example can't be empty");
  if (containsBlockedWord(text)) throw new GameError(400, "Keep your example friendly");

  // Find this player's assigned number
  const assignments = ctx.session.settings.numNumberAssignments?.[ctx.session.current_question_index] ?? [];
  const myAssignment = assignments.find((a) => a.playerId === playerId);
  if (!myAssignment) throw new GameError(400, "You don't have a number assignment this round");

  const { error } = await ctx.admin.from("num_examples").insert({
    session_id: ctx.session.id,
    round_index: ctx.session.current_question_index,
    player_id: playerId,
    example_text: text,
    actual_number: myAssignment.number,
  });
  if (error) {
    if (error.code === "23505") throw new GameError(409, "You already submitted an example");
    throw new GameError(500, error.message);
  }

  const players = await activePlayers(ctx);
  const exampleGiversNeeded = players.filter((p) => p.id !== guesserPlayerId).length;
  const { count: submitted } = await ctx.admin
    .from("num_examples")
    .select("id", { count: "exact", head: true })
    .eq("session_id", ctx.session.id)
    .eq("round_index", ctx.session.current_question_index);

  if ((submitted ?? 0) >= exampleGiversNeeded) {
    await startGuessingPhase(ctx);
  } else {
    await updateSession(ctx, {});
  }
}

async function startGuessingPhase(ctx: Ctx) {
  const { data: examples, error } = await ctx.admin
    .from("num_examples")
    .select("player_id, example_text")
    .eq("session_id", ctx.session.id)
    .eq("round_index", ctx.session.current_question_index);

  if (error || !examples) throw new GameError(500, "Could not load examples");
  if (!examples.length) {
    if (ctx.session.current_question_index + 1 >= ctx.session.question_count) return endGame(ctx);
    return updateSession(ctx, { current_state: "SCOREBOARD", public_payload: {} });
  }
  const shuffledExamples = shuffle(examples).map((e) => ({
    playerId: e.player_id,
    exampleText: e.example_text,
  }));

  const round = ctx.session.public_payload.numRound;
  const payload: PublicPayload = {
    numRound: round,
    numGuessing: { examples: shuffledExamples, openedAt: new Date().toISOString(), index: 0, placed: [] },
  };
  await updateSession(ctx, { current_state: "NUM_GUESSING", public_payload: payload });
}

// The guesser locks a number for the current example; its real number flips.
async function handleLockGuess(ctx: Ctx, number: number) {
  if (ctx.actor.kind !== "player") throw new GameError(403, "Only players can guess");
  assertState(ctx.session, ["NUM_GUESSING"]);
  const guesserOrder = ctx.session.settings.numGuesserOrder ?? [];
  if (ctx.actor.playerId !== guesserOrder[ctx.session.current_question_index])
    throw new GameError(403, "Only the guesser places examples this round");
  if (!Number.isInteger(number) || number < 1 || number > 10)
    throw new GameError(400, "Numbers must be integers 1–10");
  await showCurrent(ctx, number);
}

async function showCurrent(ctx: Ctx, guessed: number | null) {
  const payload = ctx.session.public_payload;
  const guessing = payload.numGuessing;
  if (!guessing) throw new GameError(409, "Nothing to place");
  if (guessing.shown) throw new GameError(409, "That one's already placed");
  const ex = guessing.examples[guessing.index ?? 0];
  if (!ex) throw new GameError(409, "Nothing to place");
  const guesserId = (ctx.session.settings.numGuesserOrder ?? [])[ctx.session.current_question_index];

  if (guessed !== null) {
    const { error } = await ctx.admin.from("num_guesses").insert({
      session_id: ctx.session.id,
      round_index: ctx.session.current_question_index,
      guesser_id: guesserId,
      example_player_id: ex.playerId,
      guessed_number: guessed,
    });
    if (error) {
      if (error.code === "23505") throw new GameError(409, "That one's already placed");
      throw new GameError(500, error.message);
    }
  }

  const { data: row } = await ctx.admin
    .from("num_examples")
    .select("actual_number")
    .eq("session_id", ctx.session.id)
    .eq("round_index", ctx.session.current_question_index)
    .eq("player_id", ex.playerId)
    .maybeSingle();
  const actual = row?.actual_number ?? 0;
  const shown: NumPlaced = {
    playerId: ex.playerId,
    exampleText: ex.exampleText,
    guessedNumber: guessed,
    actualNumber: actual,
    points: numPoints(actual, guessed),
  };
  await updateSession(ctx, { public_payload: { ...payload, numGuessing: { ...guessing, shown, live: undefined } } });
}

// After a flip: the next example, or the round summary after the last one.
// Carries the index it means to leave, so a double tap (guesser + host, or the
// AI host's timer) is a no-op instead of skipping an example.
async function handleNextExample(ctx: Ctx, index: number) {
  const guesserOrder = ctx.session.settings.numGuesserOrder ?? [];
  const isGuesser = ctx.actor.kind === "player" && ctx.actor.playerId === guesserOrder[ctx.session.current_question_index];
  if (!isGuesser && !isHostActor(ctx.actor)) throw new GameError(403, "Only the guesser or host can move on");
  if (ctx.session.current_state !== "NUM_GUESSING") return;
  const payload = ctx.session.public_payload;
  const guessing = payload.numGuessing;
  if (!guessing?.shown || (guessing.index ?? 0) !== index) return;

  if (index + 1 >= guessing.examples.length) {
    await revealRound(ctx);
    return;
  }
  await updateSession(ctx, {
    public_payload: {
      ...payload,
      numGuessing: {
        ...guessing,
        index: index + 1,
        placed: [...(guessing.placed ?? []), guessing.shown],
        shown: undefined,
        live: undefined,
        openedAt: new Date().toISOString(),
      },
    },
  });
}

// Live slider position, so the big screen can follow the guesser's thumb.
// Not scored: SUBMIT_NUM_GUESSES is still the only thing that counts.
async function handleDraftGuess(ctx: Ctx, examplePlayerId: string, number: number) {
  if (ctx.actor.kind !== "player") throw new GameError(403, "Only players can guess");
  assertState(ctx.session, ["NUM_GUESSING"]);
  const guesserOrder = ctx.session.settings.numGuesserOrder ?? [];
  if (ctx.actor.playerId !== guesserOrder[ctx.session.current_question_index])
    throw new GameError(403, "Only the guesser places examples this round");
  if (!Number.isInteger(number) || number < 1 || number > 10)
    throw new GameError(400, "Numbers must be integers 1–10");

  const payload = ctx.session.public_payload;
  const guessing = payload.numGuessing;
  // only the example being placed, and only until it's locked
  if (!guessing || guessing.shown || examplePlayerId !== `example-${guessing.index ?? 0}`) return;
  const writerId = guessing.examples[guessing.index ?? 0]?.playerId;
  if (!writerId) return;

  await updateSession(ctx, {
    public_payload: {
      ...payload,
      numGuessing: {
        ...guessing,
        live: { activeId: writerId, guesses: { [writerId]: number } },
      },
    },
  });
}

async function handleForceReveal(ctx: Ctx) {
  assertHost(ctx);
  if (ctx.session.current_state === "NUM_SUBMITTING") {
    await startGuessingPhase(ctx);
    return;
  }
  assertState(ctx.session, ["NUM_GUESSING"]);
  // one example at a time: flip the current one (with whatever the guesser
  // had picked), or move past one that's already flipped
  const guessing = ctx.session.public_payload.numGuessing;
  if (!guessing) return revealRound(ctx);
  if (guessing.shown) return handleNextExample(ctx, guessing.index ?? 0);
  const current = guessing.examples[guessing.index ?? 0];
  const draft = current && guessing.live?.activeId === current.playerId ? guessing.live.guesses[current.playerId] : undefined;
  await showCurrent(ctx, draft ?? null);
}

async function revealRound(ctx: Ctx) {
  const { data: claimed, error: claimError } = await ctx.admin
    .from("game_sessions")
    .update({ current_state: "REVEAL", updated_at: new Date().toISOString() })
    .eq("id", ctx.session.id)
    .eq("phase_id", ctx.session.phase_id)
    .select("id");
  if (claimError) throw new GameError(500, claimError.message);
  if (!claimed || claimed.length === 0) return;

  const round = ctx.session.public_payload.numRound;
  const { data: examples } = await ctx.admin
    .from("num_examples")
    .select("player_id, example_text, actual_number")
    .eq("session_id", ctx.session.id)
    .eq("round_index", ctx.session.current_question_index);

  const guesserOrder = ctx.session.settings.numGuesserOrder ?? [];
  const guesserPlayerId = guesserOrder[ctx.session.current_question_index];

  const { data: guessRows } = await ctx.admin
    .from("num_guesses")
    .select("example_player_id, guessed_number")
    .eq("session_id", ctx.session.id)
    .eq("round_index", ctx.session.current_question_index)
    .eq("guesser_id", guesserPlayerId);

  const guessMap = new Map((guessRows ?? []).map((g) => [g.example_player_id, g.guessed_number]));

  const enriched = (examples ?? []).map((e) => {
    const guessedNumber = guessMap.get(e.player_id) ?? null;
    const points = numPoints(e.actual_number, guessedNumber);

    return {
      playerId: e.player_id,
      exampleText: e.example_text,
      actualNumber: e.actual_number,
      guessedNumber,
      points,
    };
  });

  for (const ex of enriched) {
    if (ex.points > 0) await addPoints(ctx, ex.playerId, ex.points);
  }

  // Guesser earns based on average accuracy
  const diffs = enriched.map((e) =>
    e.guessedNumber !== null ? Math.abs(e.actualNumber - e.guessedNumber) : 9
  );
  const avgDiff = diffs.length > 0 ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 9;
  const accuracy = Math.max(0, 1 - avgDiff / 9);
  const guesserPoints = Math.round(NUM_POINTS.guesserBase * accuracy);
  if (guesserPoints > 0) await addPoints(ctx, guesserPlayerId, guesserPoints);

  const payload: PublicPayload = {
    numReveal: {
      guesserPlayerId,
      theme: round?.theme ?? "",
      scaleLow: round?.scaleLow ?? "Worst",
      scaleHigh: round?.scaleHigh ?? "Best",
      examples: enriched,
      guesserPoints,
    },
  };
  await ctx.admin
    .from("game_sessions")
    .update({ public_payload: payload, updated_at: new Date().toISOString() })
    .eq("id", ctx.session.id);
}

async function handleNextRound(ctx: Ctx) {
  assertHost(ctx);
  const next = ctx.session.current_question_index + 1;

  if (ctx.session.current_state === "REVEAL") {
    if (next >= ctx.session.question_count) {
      await endGame(ctx);
      return;
    }
    await updateSession(ctx, { current_state: "SCOREBOARD", public_payload: {} });
    return;
  }

  assertState(ctx.session, ["SCOREBOARD"]);
  if (next >= ctx.session.question_count) {
    await endGame(ctx);
    return;
  }

  const guesserOrder = ctx.session.settings.numGuesserOrder ?? [];
  const themes = ctx.session.settings.numThemes ?? [];
  const nextGuesser = guesserOrder[next];
  const payload: PublicPayload = {
    numRound: {
      guesserPlayerId: nextGuesser,
      theme: themes[next]?.theme ?? "",
      scaleLow: themes[next]?.scaleLow ?? "Worst",
      scaleHigh: themes[next]?.scaleHigh ?? "Best",
      openedAt: new Date().toISOString(),
    },
  };
  await updateSession(ctx, {
    current_state: "NUM_SUBMITTING",
    current_question_index: next,
    current_player_id: nextGuesser,
    public_payload: payload,
  });
}

async function addPoints(ctx: Ctx, playerId: string, points: number) {
  const { data: row } = await ctx.admin
    .from("scores")
    .select("id, score")
    .eq("session_id", ctx.session.id)
    .eq("player_id", playerId)
    .maybeSingle();
  if (row) {
    await ctx.admin
      .from("scores")
      .update({ score: row.score + points, updated_at: new Date().toISOString() })
      .eq("id", row.id);
  }
}
