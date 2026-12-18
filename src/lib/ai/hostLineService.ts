// Server core of the Virtual Host (POST /api/rooms/[code]/host-line). The
// route only authenticates; everything else is here so it can be tested with
// providers mocked at the provider boundary (hostLineService.itest.ts).
//
// One request = one (phase, moment, substep). It is validated against the
// live phase and the allowed-moment map, claimed in ai_events before any paid
// work (a reload or second tab gets the same line, never a second charge),
// planned against the room's short memory, generated, voiced, and logged with
// redacted metrics.

import type { SupabaseClient } from "@supabase/supabase-js";
import { triviaLeadLocked, rankChange } from "@/lib/game/triviaScoring";
import { GameError } from "@/lib/game/engine";
import { getRoomByCode, getSessionForRoom } from "@/lib/game/roomService";
import { LIMITS, tierFromString } from "@/lib/constants";
import { rateLimit } from "@/lib/rateLimit";
import { generateHostLine, HOST_MOMENTS, USER_TEXT_FIELDS, type HostLineContext, type HostMoment } from "./hostLines";
import { GAME_KIND, hostRequestKey, hostStyleFrom, isOptionalMoment, LOBBY_BEATS, momentAllowed } from "./hostRules";
import {
  buildMemory, deriveHighlight, describeHighlight, planBeat, scoreboardNotable, standingsHighlight,
  type Highlight, type MemoryRow,
} from "./hostMemory";
import { clipUrl, getVoiceClip, voiceDisabled } from "./voice";
import { openAiConfigured } from "./openai";
import { releaseUsage, reserveUsage, trackUsage } from "./usage";

export type HostLineBody = { moment?: string; phaseId?: string; statementId?: string; beat?: number; voice?: boolean; delivered?: string };
export type HostLineReply = { text: string | null; audioUrl: string | null; key: string; skipped?: boolean };

const JOKE_BUDGET_MS = Number(process.env.HOST_JOKE_BUDGET_MS ?? 2500);
const PENDING_TAKEOVER_MS = 20_000;

export function liveLinesDisabled(): boolean {
  return process.env.HOST_LLM_DISABLED === "true" || !openAiConfigured();
}

type Admin = SupabaseClient;
type Player = { id: string; username: string; tease_opt_out: boolean };

export async function serveHostLine(admin: Admin, userId: string, code: string, body: HostLineBody): Promise<HostLineReply | { ok: true }> {
  const room = await getRoomByCode(admin, code);
  if (room.host_user_id !== userId) throw new GameError(403, "Owner only");
  const session = await getSessionForRoom(admin, room.id);
  if (session.host_mode !== "virtual") throw new GameError(409, "This room is not AI-hosted");

  // delivery receipt: the caption was shown (memory counts delivered lines)
  if (typeof body.delivered === "string") {
    await admin
      .from("ai_events")
      .update({ delivered_at: new Date().toISOString() })
      .eq("session_id", session.id)
      .eq("request_key", body.delivered)
      .is("delivered_at", null);
    return { ok: true };
  }

  if (!(await rateLimit(`host-line:${session.id}`, 30, 10_000))) throw new GameError(429, "Slow down");
  const moment = body.moment as HostMoment;
  if (!HOST_MOMENTS.includes(moment)) throw new GameError(400, "Unknown moment");
  if (!body.phaseId || body.phaseId !== session.phase_id) throw new GameError(409, "That moment has passed");
  if (!momentAllowed(moment, session.game_type, session.current_state))
    throw new GameError(409, "That line doesn't fit this phase");
  const statements: { id: string; text: string }[] = session.public_payload?.ttalRound?.statements ?? [];
  if (moment === "ttal_statement_read" ? !statements.some((s) => s.id === body.statementId) : body.statementId)
    throw new GameError(400, "Unknown statement");
  // the lobby stays one phase, so each waiting-room line is its own beat
  const lobbyBeat = moment === "lobby_waiting";
  if (lobbyBeat ? !(Number.isInteger(body.beat) && body.beat! >= 1 && body.beat! <= LOBBY_BEATS) : body.beat !== undefined)
    throw new GameError(400, "Unknown beat");

  const key = hostRequestKey(session.phase_id, moment, lobbyBeat ? `beat${body.beat}` : body.statementId);
  const claimed = await claim(admin, session.id, session.phase_id, moment, key);
  if (claimed !== true) return claimed;

  const started = Date.now();
  try {
    return await produce(admin, room, session, moment, key, body, started);
  } catch (err) {
    await admin.from("ai_events").update({ status: "failed", latency_ms: Date.now() - started })
      .eq("session_id", session.id).eq("request_key", key);
    throw err;
  }
}

// Claim the request identity, or wait for whoever already holds it.
async function claim(admin: Admin, sessionId: string, phaseId: string, moment: string, key: string): Promise<true | HostLineReply> {
  const { error } = await admin
    .from("ai_events")
    .insert({ session_id: sessionId, request_key: key, phase_id: phaseId, moment, status: "pending" });
  if (!error) return true;
  if (error.code !== "23505") throw new GameError(500, error.message);
  for (let i = 0; i < 40; i++) {
    const { data: row } = await admin
      .from("ai_events")
      .select("id, status, output_text, audio_bucket, audio_path, created_at")
      .eq("session_id", sessionId)
      .eq("request_key", key)
      .single();
    if (row && row.status !== "pending") {
      const audioUrl = row.audio_path ? await clipUrl(admin, row.audio_bucket, row.audio_path) : null;
      return row.status === "done" && row.output_text
        ? { text: row.output_text, audioUrl, key }
        : { text: null, audioUrl: null, key, skipped: true };
    }
    // the first request died mid-flight (closed tab, crash): take it over
    if (row && Date.now() - Date.parse(row.created_at) > PENDING_TAKEOVER_MS) {
      const { data: took } = await admin
        .from("ai_events")
        .update({ created_at: new Date().toISOString() })
        .eq("id", row.id)
        .eq("status", "pending")
        .lt("created_at", new Date(Date.now() - PENDING_TAKEOVER_MS).toISOString())
        .select("id");
      if (took?.length) return true;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return { text: null, audioUrl: null, key, skipped: true };
}

type Room = { id: string; plan_tier: string; host_user_id: string };
type Session = {
  id: string; phase_id: string; game_type: string; current_state: string; current_question_index: number;
  question_count: number; host_style: string; settings: SessionSettings; public_payload: SessionPayload;
};

async function produce(admin: Admin, room: Room, session: Session, moment: HostMoment, key: string, body: HostLineBody, started: number): Promise<HostLineReply> {
  const [{ data: players }, { data: memoryRows }, { data: scoreRows }] = await Promise.all([
    admin.from("room_players").select("id, username, tease_opt_out").eq("room_id", room.id),
    admin
      .from("ai_events")
      .select("moment, status, source, highlight, topic, target_ids, output_text, delivered_at")
      .eq("session_id", session.id)
      .neq("request_key", key)
      .is("redacted_at", null)
      .order("created_at", { ascending: false })
      .limit(40),
    admin.from("scores").select("player_id, score").eq("session_id", session.id).order("score", { ascending: false }),
  ]);
  const roster = (players ?? []) as Player[];
  const nameOf = (id?: string | null) => roster.find((p) => p.id === id)?.username;
  const optOutIds = new Set(roster.filter((p) => p.tease_opt_out).map((p) => p.id));
  const memory = buildMemory((memoryRows ?? []) as MemoryRow[]);
  const scores = (scoreRows ?? []).map((s) => ({ playerId: s.player_id as string, score: s.score as number }));
  const round = session.current_question_index + 1;

  const { context, targetIds } = buildContext(session, moment, body.statementId, nameOf, scores);
  if (moment === "lobby_waiting") Object.assign(context, { playerCount: roster.length, lobbyBeat: body.beat });

  // this beat's fact: a reveal highlight, or one notable scoreboard change
  let highlight: Highlight | null = deriveHighlight(moment, round, session.public_payload ?? {});
  let kind: string | null = highlight?.kind ?? null;
  let notable: string | undefined = highlight ? notableSentence(highlight, nameOf) : undefined;
  let effective: HostMoment = moment;
  let beatTargets = highlight?.playerIds.length ? highlight.playerIds : targetIds;
  if (moment === "scoreboard_reveal") {
    highlight = standingsHighlight(round, scores);
    const rankRoseId = context.rankChange === "rose" ? targetIds[0] : undefined;
    const change = scoreboardNotable(highlight, memory, { lockedLead: context.isUnstoppableLead, rankRoseId });
    kind = change?.kind ?? null;
    beatTargets = change?.playerIds ?? [];
    if (change) {
      const names = change.playerIds.map(nameOf).filter(Boolean).join(" and ");
      const prev = memory.standings[0]?.playerIds.map(nameOf).filter(Boolean).join(" and ");
      notable = {
        comeback: `${names} just took the lead${prev ? ` from ${prev}` : ""}, after being behind earlier.`,
        lead_change: `${names} just took the lead${prev ? ` from ${prev}` : ""}.`,
        locked_lead: `${names} can no longer be caught.`,
        tie: `${names} are now tied for first.`,
        first_leader: `${names} leads after the first scores.`,
        rank_rose: `${names} just climbed the board.`,
      }[change.kind];
      if (change.kind === "locked_lead") effective = "runaway_lead";
      if (change.kind === "comeback" || change.kind === "lead_change") {
        effective = "rank_rose";
        Object.assign(context, { playerName: names, newRank: 1, rankChange: "rose", isTie: false });
      }
      if (change.kind === "rank_rose") effective = "rank_rose";
      if (change.kind === "locked_lead") highlight = { kind: "locked_lead", round, playerIds: change.playerIds };
    }
  }

  const style = hostStyleFrom(session.host_style);
  const optional = isOptionalMoment(moment);
  const modelAvailable = !liveLinesDisabled();
  const plan = planBeat({ moment, optional, style, modelAvailable, kind, targetIds: beatTargets, optOutIds, memory, round });
  const record = (patch: Record<string, unknown>) =>
    admin.from("ai_events").update({
      highlight, // captured once at reveal, even when the line is skipped
      latency_ms: Date.now() - started,
      input_payload: { facts: Object.keys(context).filter((k) => context[k as keyof HostLineContext] !== undefined) },
      ...patch,
    }).eq("session_id", session.id).eq("request_key", key);

  if (!plan.speak) {
    await record({ status: "skipped", fallback_reason: optional ? "quiet" : "off" });
    return { text: null, audioUrl: null, key, skipped: true };
  }

  const allNames = roster.map((p) => p.username);
  const line = await generateHostLine(effective, context, {
    style,
    useModel: plan.useModel,
    optional,
    modelTimeoutMs: optional ? JOKE_BUDGET_MS : 4000,
    notable: plan.joke ? notable : undefined,
    callback: plan.callback ? describeHighlight(plan.callback, nameOf) ?? undefined : undefined,
    recentLines: memory.recent.map((r) => r.text),
    allNames,
  });
  if (line.llmMs !== undefined) await trackUsage(admin, room.host_user_id, "llm_host_lines", 1);
  if (!line.text) {
    await record({ status: "skipped", source: line.source, llm_ms: line.llmMs, fallback_reason: line.fallbackReason ?? "late" });
    return { text: null, audioUrl: null, key, skipped: true };
  }

  // Lines naming a player or quoting player/pack text are personal: private
  // storage, short-lived URLs, deleted after the retention window.
  const lower = line.text.toLowerCase();
  const personal =
    line.source === "llm" ||
    allNames.some((n) => lower.includes(n.toLowerCase())) ||
    USER_TEXT_FIELDS.some((f) => {
      const v = context[f];
      return typeof v === "string" && v.length > 0 && lower.includes(v.toLowerCase());
    });

  const ttsStarted = Date.now();
  const tier = tierFromString(room.plan_tier);
  const voice = body.voice === false || voiceDisabled()
    ? null
    : await getVoiceClip(admin, line.text, {
        scope: personal ? "personal" : "generic",
        sessionId: session.id,
        timeoutMs: optional ? 4000 : 6000,
        reserve: (n) => reserveUsage(admin, room.host_user_id, "elevenlabs_chars", n, LIMITS[tier].elevenLabsCharsPerMonth),
        release: (n) => releaseUsage(admin, room.host_user_id, "elevenlabs_chars", n),
      });

  await record({
    status: "done",
    output_text: line.text,
    source: line.source,
    moderation_status: line.moderation,
    fallback_reason: line.fallbackReason ?? null,
    topic: plan.topic,
    target_ids: beatTargets,
    audio_bucket: voice?.bucket ?? null,
    audio_path: voice?.path ?? null,
    voice_clip_id: voice?.clipId ?? null,
    characters: voice?.characters ?? 0,
    cache_hit: voice ? voice.cached : null,
    llm_ms: line.llmMs ?? null,
    tts_ms: voice ? Date.now() - ttsStarted : null,
  });
  // the game is over: forget the night, keeping only the closing line
  if (moment.startsWith("game_over")) await admin.rpc("redact_host_memory", { sid: session.id, keep_key: key });

  return { text: line.text, audioUrl: voice?.url ?? null, key };
}

function notableSentence(h: Highlight, nameOf: (id: string) => string | undefined): string {
  const names = h.playerIds.map(nameOf).filter(Boolean).join(" and ") || "Someone";
  const said = h.detail ? ` with "${h.detail.replace(/"/g, "").slice(0, 80)}"` : "";
  switch (h.kind) {
    case "miss": return `${names} answered${said} and got it wrong.`;
    case "correct": return `${names} got it right${said}.`;
    case "steal": return `${names} stole it on a later attempt${said}.`;
    case "bluff": return `${names} fooled ${h.count} of the voters${said}.`;
    case "caught": return `All ${h.count} voters caught ${names}.`;
    case "minority_read": return `${names} chose the other side but still predicted the majority.`;
    case "unanimous": return `Everyone picked the same side.`;
    case "split": return `The room split exactly in half.`;
    case "nobody": return `Nobody voted.`;
    default: return "";
  }
}

type SessionSettings = { variation?: string; retriesEnabled: boolean };
type SessionPayload = {
  question?: { text: string };
  buzz?: { playerId: string };
  lastResult?: { playerId: string; correct: boolean; points: number; answerText?: string; at?: string };
  answer?: { text: string };
  podium?: { place: number; playerIds: string[] }[];
  ttalRound?: { subjectId: string; statements: { id: string; text: string }[] };
  ttalReveal?: { oddStatementId: string; correctVoterIds: string[]; fooledVoterIds: string[] };
  wyrRound?: { optionA: string; optionB: string };
  wyrReveal?: { majority: "a" | "b" | "tie"; countA: number; countB: number; correctPredictorIds: string[]; choices?: { playerId: string; choice: "a" | "b" }[]; timedOut?: boolean };
  mltRound?: { promptText: string };
  mltReveal?: { topPlayerIds: string[]; votes: { voterId: string; targetId: string }[] };
  holRound?: { leftLabel: string; leftUnit: string; leftCategory: string; leftValue: number | null; rightLabel: string; rightUnit: string; rightCategory: string };
  holReveal?: { leftValue: number; rightValue: number; correctAnswer: "higher" | "lower"; correctVoterIds: string[] };
  gtpRound?: { promptText: string };
  gtpGuessing?: { answerText: string };
  gtpReveal?: { answerPlayerId: string; answerText: string; correctGuesserIds: string[] };
  tankRound?: { pitcherId: string; productName: string; tagline: string };
  tankReveal?: { pitcherId: string; productName: string; investorCount: number; pitcherPoints: number };
  charadesRound?: { actorId: string; category: string };
  charadesReveal?: { actorId: string; word: string; winnerId: string | null };
  numRound?: { guesserPlayerId: string; theme: string; scaleLow: string; scaleHigh: string };
  numReveal?: { guesserPlayerId: string; theme: string; scaleLow: string; scaleHigh: string; guesserPoints: number };
};

// Allowlisted facts only, built from official public state. Secrets (answer
// keys before SHOW_ANSWER, unrevealed odd statements, private ballots, future
// pack rows, tokens, raw settings) never enter the context.
export function buildContext(
  session: Pick<Session, "game_type" | "current_state" | "current_question_index" | "question_count" | "settings" | "public_payload">,
  moment: HostMoment,
  statementId: string | undefined,
  nameOf: (id?: string | null) => string | undefined,
  scores: { playerId: string; score: number }[]
): { context: HostLineContext; targetIds: string[] } {
  const payload = session.public_payload ?? {};
  const targetIds: string[] = [];
  const named = (id?: string | null) => {
    const name = nameOf(id);
    if (name && id) targetIds.push(id);
    return name;
  };
  const context: HostLineContext = {
    gameKind: GAME_KIND[session.game_type] ?? "trivia",
    questionNumber: session.current_question_index + 1,
    questionCount: session.question_count,
  };
  // set for every TTAL moment (shared ones like game_intro need it too)
  if (session.game_type === "ttal") {
    context.variationWord = session.settings?.variation === "two_lies" ? "truth" : "lie";
  }
  const revealed = session.current_state === "SHOW_ANSWER" || session.current_state === "GAME_OVER";

  switch (moment) {
    case "read_question":
      // the engine only puts the question in the public payload once it is
      // displayed, so this can never leak an upcoming question
      context.questionText = payload.question?.text;
      break;
    case "buzz_received":
    case "retry_next_player":
    case "buzz_interrupted":
      context.playerName = named(payload.buzz?.playerId);
      break;
    case "answer_correct":
    case "answer_wrong":
      context.playerName = named(payload.lastResult?.playerId);
      context.points = payload.lastResult?.points;
      // the typed answer is public once judged; the correct answer stays out
      // of context until SHOW_ANSWER so the host can't spoil retries
      context.submittedAnswer = payload.lastResult?.answerText;
      if (moment === "answer_wrong") {
        if (session.current_state === "BUZZ_OPEN") {
          context.situationHint =
            "The SAME question is still on screen and buzzing just reopened, anyone else can buzz in and steal it. Invite the others to buzz. Do not say we're moving on or mention a next question.";
        } else if (session.current_state === "PLAYER_BUZZED") {
          context.situationHint =
            "Another player already buzzed and gets to steal this same question next. Do not mention a next question.";
        } else {
          context.situationHint = "Nobody else gets a try; the correct answer is revealed next.";
        }
      }
      break;
    case "show_answer":
      if (revealed) context.revealedAnswer = payload.answer?.text;
      break;
    case "answer_lore":
      if (revealed) {
        context.revealedAnswer = payload.answer?.text;
        context.questionText = payload.question?.text;
      }
      break;
    case "scoreboard_reveal":
    case "rank_rose":
    case "rank_fell":
    case "runaway_lead":
    case "final_question": {
      if (scores.length > 0) {
        if (scores.length > 1 && scores[1].score === scores[0].score) context.isTie = true;
        else if (scores[0].score > 0) context.leaderName = nameOf(scores[0].playerId);
        if (scores.length >= 2) {
          if (moment !== "final_question") context.secondPlaceName = nameOf(scores[1].playerId);
          const gap = scores[0].score - scores[1].score;
          context.leaderGap = gap;
          // final_question fires at QUESTION_PREVIEW for the last question;
          // a leader could still miss and give up a steal.
          const remaining = moment === "final_question" ? 1 : session.question_count - session.current_question_index - 1;
          context.isUnstoppableLead = remaining > 0 && (session.game_type === "buzz_trivia"
            ? triviaLeadLocked(gap, remaining, session.settings.retriesEnabled)
            : gap > remaining * 100);
        }
        // trivia rank change: rebuild pre-answer standings from lastResult
        const lr = payload.lastResult;
        if (moment !== "final_question" && session.game_type === "buzz_trivia" && lr && scores.length >= 2) {
          const score = scores.find((s) => s.playerId === lr.playerId)?.score ?? 0;
          const others = scores.filter((s) => s.playerId !== lr.playerId);
          const { curRank, prevRank } = rankChange(score, lr.points, others);
          context.playerName = named(lr.playerId);
          context.previousRank = prevRank;
          context.newRank = curRank;
          context.rankChange = curRank < prevRank ? "rose" : curRank > prevRank ? "fell" : "same";
        }
      }
      break;
    }
    case "game_over_winner":
    case "game_over_tie": {
      const winners = payload.podium?.find((e) => e.place === 1)?.playerIds ?? [];
      context.winnerNames = winners.map((id) => named(id)).filter((n): n is string => Boolean(n));
      break;
    }
    case "wyr_question_intro":
    case "wyr_reveal": {
      context.optionA = payload.wyrRound?.optionA;
      context.optionB = payload.wyrRound?.optionB;
      if (moment === "wyr_reveal" && session.current_state === "REVEAL" && payload.wyrReveal) {
        const { majority, countA, countB, correctPredictorIds, timedOut } = payload.wyrReveal;
        context.isTie = !timedOut && majority === "tie";
        context.majorityOption =
          majority === "a" ? payload.wyrRound?.optionA : majority === "b" ? payload.wyrRound?.optionB : undefined;
        context.wyrMajorityVotes = majority === "a" ? countA : majority === "b" ? countB : 0;
        context.caughtCount = correctPredictorIds.length;
        context.wyrTimedOut = timedOut ?? false;
      }
      break;
    }
    case "ttal_statement_read": {
      // statements are public once the round is on screen; the letter matches
      // the display order. No verdict here, voting is still open.
      const statements = payload.ttalRound?.statements ?? [];
      const index = statements.findIndex((s) => s.id === statementId);
      if (index >= 0) {
        context.statementText = statements[index].text;
        context.statementLabel = ["A", "B", "C"][index];
      }
      break;
    }
    case "ttal_collect_intro":
    case "ttal_subject_intro":
    case "ttal_reveal": {
      context.playerName = moment === "ttal_collect_intro" ? undefined : named(payload.ttalRound?.subjectId);
      if (moment === "ttal_reveal" && session.current_state === "REVEAL" && payload.ttalReveal) {
        context.caughtCount = payload.ttalReveal.correctVoterIds.length;
        context.fooledCount = payload.ttalReveal.fooledVoterIds.length;
        context.revealedStatement = payload.ttalRound?.statements.find(
          (s) => s.id === payload.ttalReveal!.oddStatementId
        )?.text;
      }
      break;
    }
    case "mlt_round_intro":
      context.mltPrompt = payload.mltRound?.promptText;
      break;
    case "mlt_reveal":
      if (payload.mltReveal) {
        const { topPlayerIds, votes } = payload.mltReveal;
        context.mltPrompt = payload.mltRound?.promptText;
        if (topPlayerIds.length === 1) {
          context.mltTopPlayerName = named(topPlayerIds[0]);
          context.mltVoteCount = votes.filter((v) => v.targetId === topPlayerIds[0]).length;
        }
      }
      break;
    case "hol_round_intro":
      if (payload.holRound) {
        const r = payload.holRound;
        Object.assign(context, {
          holLeftLabel: r.leftLabel, holLeftUnit: r.leftUnit, holLeftCategory: r.leftCategory, holLeftValue: r.leftValue,
          holRightLabel: r.rightLabel, holRightUnit: r.rightUnit, holRightCategory: r.rightCategory,
        });
      }
      break;
    case "hol_reveal":
      if (payload.holReveal) {
        const r = payload.holReveal;
        Object.assign(context, {
          holLeftLabel: payload.holRound?.leftLabel, holLeftUnit: payload.holRound?.leftUnit, holLeftCategory: payload.holRound?.leftCategory,
          holRightLabel: payload.holRound?.rightLabel, holRightUnit: payload.holRound?.rightUnit, holRightCategory: payload.holRound?.rightCategory,
          holRightValue: r.rightValue, holCorrectAnswer: r.correctAnswer, holCorrectVoterCount: r.correctVoterIds.length,
        });
      }
      break;
    case "gtp_answering_intro":
      context.gtpPromptText = payload.gtpRound?.promptText;
      break;
    case "gtp_guessing":
      // the author stays anonymous until the reveal
      context.gtpAnswerText = payload.gtpGuessing?.answerText;
      context.gtpPromptText = payload.gtpRound?.promptText;
      break;
    case "gtp_answer_reveal":
      if (payload.gtpReveal) {
        context.gtpAnswerText = payload.gtpReveal.answerText;
        context.gtpAuthorName = named(payload.gtpReveal.answerPlayerId);
        context.gtpCorrectGuesserCount = payload.gtpReveal.correctGuesserIds.length;
      }
      break;
    case "tank_pitch_intro":
    case "tank_invest":
      if (payload.tankRound) {
        context.tankPitcherName = named(payload.tankRound.pitcherId);
        context.tankProductName = payload.tankRound.productName;
        context.tankTagline = payload.tankRound.tagline;
      }
      break;
    case "tank_reveal":
      if (payload.tankReveal) {
        context.tankPitcherName = named(payload.tankReveal.pitcherId);
        context.tankProductName = payload.tankReveal.productName;
        context.tankInvestorCount = payload.tankReveal.investorCount;
        context.tankPitcherPoints = payload.tankReveal.pitcherPoints;
      }
      break;
    case "charades_round_intro":
      // the secret word is never in context before the reveal
      if (payload.charadesRound) {
        context.charadesActorName = named(payload.charadesRound.actorId);
        context.charadesCategory = payload.charadesRound.category;
      }
      break;
    case "charades_reveal":
      if (payload.charadesReveal) {
        context.charadesActorName = named(payload.charadesReveal.actorId);
        context.charadesWord = payload.charadesReveal.word;
        context.charadesWinnerName = named(payload.charadesReveal.winnerId);
      }
      break;
    case "num_round_intro":
    case "num_guessing":
      if (payload.numRound) {
        context.numGuesserName = named(payload.numRound.guesserPlayerId);
        context.numTheme = payload.numRound.theme;
        context.numScaleLow = payload.numRound.scaleLow;
        context.numScaleHigh = payload.numRound.scaleHigh;
      }
      break;
    case "num_reveal":
      if (payload.numReveal) {
        context.numGuesserName = named(payload.numReveal.guesserPlayerId);
        context.numTheme = payload.numReveal.theme;
        context.numScaleLow = payload.numReveal.scaleLow;
        context.numScaleHigh = payload.numReveal.scaleHigh;
        context.numGuesserPoints = payload.numReveal.guesserPoints;
      }
      break;
  }
  return { context, targetIds: [...new Set(targetIds)] };
}
