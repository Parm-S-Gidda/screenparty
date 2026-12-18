// Virtual Host service against the local database, providers mocked at the
// provider boundary (AI_PROVIDER_MOCK). No paid call can happen: the real
// keys are removed from this process before anything is imported.
// Run: npm run test:host   (local Supabase must be running)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createJiti } from "jiti";
import { createClient } from "@supabase/supabase-js";

delete process.env.OPENAI_API_KEY;
delete process.env.ELEVENLABS_API_KEY;
delete process.env.UPSTASH_REDIS_REST_URL;
process.env.AI_PROVIDER_MOCK = "1";
const REVISION = `itest-${randomUUID()}`;
process.env.ELEVENLABS_VOICE_REVISION = REVISION; // isolates this run's clips for cleanup
const STORED_REVISION = `mock:${REVISION}`; // the mock prefixes its own revision

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.match(url, /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/, "local Supabase only");
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);
const jiti = createJiti(import.meta.url, { alias: { "@/": new URL("../src/", import.meta.url).pathname } });
const { serveHostLine } = await jiti.import("../src/lib/ai/hostLineService.ts");
const { cleanupHostData, PRIVATE_BUCKET } = await jiti.import("../src/lib/ai/voice.ts");
const { generateRoomCode } = await jiti.import("../src/lib/game/roomService.ts");

const users = [];
async function makeUser() {
  const { data, error } = await admin.auth.admin.createUser({ email: `host-${randomUUID()}@example.test`, password: randomUUID(), email_confirm: true });
  assert.ifError(error);
  users.push(data.user.id);
  return data.user.id;
}
const owner = await makeUser();

async function makeRoom(gameType, stage, payload = {}, extra = {}) {
  const { data: room, error } = await admin
    .from("rooms")
    .insert({ host_user_id: owner, room_code: generateRoomCode(), status: "in_game", plan_tier: "free" })
    .select("*")
    .single();
  assert.ifError(error);
  const names = ["Ari", "Bea", "Cam"];
  const { data: players } = await admin
    .from("room_players")
    .insert(names.map((username) => ({ room_id: room.id, username, avatar_id: "alien" })))
    .select("id, username");
  const id = Object.fromEntries(players.map((p) => [p.username.toLowerCase(), p.id]));
  const { data: session, error: e2 } = await admin
    .from("game_sessions")
    .insert({
      room_id: room.id, game_type: gameType, host_mode: "virtual", current_state: stage, question_count: 5,
      settings: { retriesEnabled: true, ...extra.settings }, public_payload: typeof payload === "function" ? payload(id) : payload,
      host_style: extra.style ?? "friendly",
    })
    .select("*")
    .single();
  assert.ifError(e2);
  return { room, session, id, code: room.room_code };
}
// move the session to a new phase (the rotate_phase trigger issues a new id)
async function goto(ctx, patch) {
  const { data, error } = await admin.from("game_sessions").update(patch).eq("id", ctx.session.id).select("*").single();
  assert.ifError(error);
  ctx.session = data;
  return data.phase_id;
}
const ask = (ctx, moment, extra = {}) => serveHostLine(admin, owner, ctx.code, { moment, phaseId: ctx.session.phase_id, ...extra });
const status = async (fn) => {
  try {
    await fn();
    return 200;
  } catch (e) {
    return e.status;
  }
};
const events = async (ctx) =>
  (await admin.from("ai_events").select("*").eq("session_id", ctx.session.id).order("created_at")).data;
async function usage(metric) {
  const { data } = await admin.from("usage_limits").select("used").eq("user_id", owner).eq("metric", metric).maybeSingle();
  return data?.used ?? 0;
}

after(async () => {
  const { data: clips } = await admin.from("voice_clips").select("id, bucket, storage_path").eq("voice_revision", STORED_REVISION);
  for (const bucket of ["voice", PRIVATE_BUCKET]) {
    const paths = (clips ?? []).filter((c) => c.bucket === bucket).map((c) => c.storage_path);
    if (paths.length) await admin.storage.from(bucket).remove(paths);
  }
  if (clips?.length) await admin.from("voice_clips").delete().in("id", clips.map((c) => c.id));
  for (const id of users) await admin.auth.admin.deleteUser(id); // rooms, sessions, events cascade
});

const statements = (id) => ({
  ttalRound: { subjectId: id.bea, statements: [{ id: "s1", text: "I once met a goat" }, { id: "s2", text: "I can juggle" }, { id: "s3", text: "I hate cheese" }] },
});

test("rejects other owners, stale phases, wrong moments and forged statements", async () => {
  const ctx = await makeRoom("ttal", "VOTING", statements);
  const stranger = await makeUser();
  assert.equal(await status(() => serveHostLine(admin, stranger, ctx.code, { moment: "ttal_subject_intro", phaseId: ctx.session.phase_id })), 403);
  assert.equal(await status(() => serveHostLine(admin, owner, ctx.code, { moment: "ttal_subject_intro", phaseId: randomUUID() })), 409);
  assert.equal(await status(() => serveHostLine(admin, owner, ctx.code, { moment: "ttal_subject_intro" })), 409);
  assert.equal(await status(() => ask(ctx, "ttal_reveal")), 409); // the reveal isn't public yet
  assert.equal(await status(() => ask(ctx, "wyr_reveal")), 409); // another game's moment
  assert.equal(await status(() => ask(ctx, "ttal_statement_read", { statementId: "not-here" })), 400);
  assert.equal(await status(() => ask(ctx, "ttal_subject_intro", { statementId: "s1" })), 400);
  assert.equal(await status(() => ask(ctx, "made_up_moment")), 400);
  const other = await makeRoom("ttal", "VOTING", () => ({ ttalRound: { subjectId: "x", statements: [{ id: "elsewhere", text: "x" }] } }));
  assert.equal(await status(() => ask(ctx, "ttal_statement_read", { statementId: "elsewhere" })), 400);
  assert.ok(other);
});

test("concurrent identical requests share one generation, one charge, private audio", async () => {
  const ctx = await makeRoom("ttal", "VOTING", statements);
  const before = await usage("elevenlabs_chars");
  const replies = await Promise.all([1, 2, 3].map(() => ask(ctx, "ttal_statement_read", { statementId: "s1" })));
  assert.equal(new Set(replies.map((r) => r.text)).size, 1);
  assert.equal(replies[0].text, "A. I once met a goat");
  const rows = (await events(ctx)).filter((e) => e.moment === "ttal_statement_read");
  assert.equal(rows.length, 1);
  assert.equal(await usage("elevenlabs_chars"), before + rows[0].characters);
  // player text is personal: private bucket, signed URL, not publicly readable
  assert.equal(rows[0].audio_bucket, PRIVATE_BUCKET);
  assert.match(replies[0].audioUrl, /token=/);
  assert.equal((await fetch(replies[0].audioUrl)).status, 200);
  const publicUrl = admin.storage.from(PRIVATE_BUCKET).getPublicUrl(rows[0].audio_path).data.publicUrl;
  assert.notEqual((await fetch(publicUrl)).status, 200);
  // a different statement is a different identity
  const b = await ask(ctx, "ttal_statement_read", { statementId: "s2" });
  assert.equal(b.text, "B. I can juggle");
  // the raw context is not logged
  assert.ok(rows[0].input_payload.facts.includes("statementText"));
  assert.ok(!JSON.stringify(rows[0].input_payload).includes("goat"));
});

test("generic lines warm the shared cache; same-voice settings changes miss it", async (t) => {
  t.mock.method(Math, "random", () => 0);
  const ctx = await makeRoom("buzz_trivia", "QUESTION_PREVIEW", {}, {});
  await goto(ctx, { current_question_index: 1 });
  const cold = await ask(ctx, "question_intro");
  assert.match(cold.text, /question 2/i);
  const chars = await usage("elevenlabs_chars");
  await goto(ctx, { current_question_index: 2, current_state: "QUESTION_PREVIEW" });
  await goto(ctx, { current_question_index: 1 }); // new phase, same line
  const warm = await ask(ctx, "question_intro");
  assert.equal(warm.text, cold.text);
  assert.equal(await usage("elevenlabs_chars"), chars); // cache hit costs nothing
  const rows = (await events(ctx)).filter((e) => e.moment === "question_intro");
  assert.deepEqual(rows.map((r) => [r.cache_hit, r.audio_bucket]), [[false, "voice"], [true, "voice"]]);
  process.env.ELEVENLABS_STABILITY = "0.5";
  try {
    await goto(ctx, { current_question_index: 3 });
    await goto(ctx, { current_question_index: 1 });
    await ask(ctx, "question_intro");
    assert.equal((await events(ctx)).at(-1).cache_hit, false);
    assert.ok(await usage("elevenlabs_chars") > chars);
  } finally {
    delete process.env.ELEVENLABS_STABILITY;
  }
});

test("memory: a comeback calls back to the earlier miss; opt-out and game end are honoured", async () => {
  const ctx = await makeRoom("buzz_trivia", "SCOREBOARD", {});
  const { id } = ctx;
  const setScores = async (s) => {
    await admin.from("scores").delete().eq("session_id", ctx.session.id);
    await admin.from("scores").insert(Object.entries(s).map(([k, score]) => ({ session_id: ctx.session.id, player_id: id[k], score })));
  };
  await setScores({ bea: 100, cam: 50, ari: 0 });
  const first = await ask(ctx, "scoreboard_reveal");
  assert.match(first.text, /Bea/); // first leader, said once
  await serveHostLine(admin, owner, ctx.code, { delivered: first.key });

  await goto(ctx, { current_state: "SHOW_ANSWER", current_question_index: 1, public_payload: { lastResult: { playerId: id.ari, correct: false, points: 100, answerText: "Pluto" } } });
  const miss = await ask(ctx, "answer_wrong");
  assert.match(miss.text, /Ari/);
  await serveHostLine(admin, owner, ctx.code, { delivered: miss.key });

  // same leader again: nothing worth saying
  await goto(ctx, { current_state: "SCOREBOARD", public_payload: {} });
  assert.equal((await ask(ctx, "scoreboard_reveal")).skipped, true);

  await setScores({ ari: 300, bea: 250, cam: 50 });
  await goto(ctx, { current_state: "SCOREBOARD", current_question_index: 2 });
  const comeback = await ask(ctx, "scoreboard_reveal");
  assert.match(comeback.text, /^Mock host: In round 2, Ari answered Pluto and got it wrong/);
  const row = (await events(ctx)).at(-1);
  assert.equal(row.source, "llm");
  assert.equal(row.highlight.kind, "standings");
  assert.ok(row.topic.startsWith("comeback:") && row.topic.endsWith("+cb"));
  assert.equal(row.audio_bucket, PRIVATE_BUCKET); // model lines are personal

  // Ari opts out: a later redemption gets a plain template, no joke or callback
  await admin.from("room_players").update({ tease_opt_out: true }).eq("id", id.ari);
  await goto(ctx, { current_state: "SHOW_ANSWER", current_question_index: 3, public_payload: { lastResult: { playerId: id.ari, correct: true, points: 100, answerText: "Mars" } } });
  const plain = await ask(ctx, "answer_correct");
  assert.doesNotMatch(plain.text, /Mock host/);
  assert.equal((await events(ctx)).at(-1).source, "template");

  await goto(ctx, { current_state: "GAME_OVER", public_payload: { podium: [{ place: 1, playerIds: [id.ari] }] } });
  await ask(ctx, "game_over_winner");
  const rows = await events(ctx);
  assert.deepEqual(rows.filter((r) => r.output_text).map((r) => r.moment), ["game_over_winner"]);
  assert.ok(rows.filter((r) => r.moment !== "game_over_winner").every((r) => r.redacted_at && !r.highlight));
});

test("commentary off, quotas, kill switches and malformed model output fall back safely", async () => {
  const ctx = await makeRoom("wyr", "SCOREBOARD", {}, { style: "off" });
  assert.equal((await ask(ctx, "scoreboard_reveal")).skipped, true);
  await goto(ctx, { current_state: "GAME_OVER", public_payload: { podium: [{ place: 1, playerIds: [ctx.id.cam] }] } });
  const closing = await ask(ctx, "game_over_winner");
  assert.match(closing.text, /Cam/);
  assert.equal((await events(ctx)).at(-1).source, "template");

  // a three-way split reveal in friendly mode would use the model...
  const wyr = await makeRoom("wyr", "REVEAL", (id) => ({
    wyrRound: { optionA: "a jet", optionB: "an island" },
    wyrReveal: { majority: "b", countA: 1, countB: 2, correctPredictorIds: [id.cam], choices: [{ playerId: id.cam, choice: "a" }, { playerId: id.bea, choice: "b" }, { playerId: id.ari, choice: "b" }] },
  }));
  process.env.AI_PROVIDER_MOCK_LINE = "Cam now has 900 points, Bea!";
  try {
    const invented = await ask(wyr, "wyr_reveal");
    assert.doesNotMatch(invented.text, /900/);
    assert.equal((await events(wyr)).at(-1).fallback_reason, "model_unverified");
    await goto(wyr, { current_question_index: 1 });
    process.env.AI_PROVIDER_MOCK_LINE = "Cam, you idiot.";
    const rude = await ask(wyr, "wyr_reveal");
    assert.doesNotMatch(rude.text, /idiot/);
    assert.equal((await events(wyr)).at(-1).fallback_reason, "model_unsafe");
  } finally {
    delete process.env.AI_PROVIDER_MOCK_LINE;
  }
  process.env.HOST_LLM_DISABLED = "true";
  process.env.HOST_VOICE_DISABLED = "true";
  try {
    await goto(wyr, { current_question_index: 2 });
    const plain = await ask(wyr, "wyr_reveal");
    assert.ok(plain.text);
    assert.equal(plain.audioUrl, null);
    assert.equal((await events(wyr)).at(-1).source, "template");
  } finally {
    delete process.env.HOST_LLM_DISABLED;
    delete process.env.HOST_VOICE_DISABLED;
  }

  // exhausted voice quota: captions keep going, no audio, no extra charge
  const period = new Date().toISOString().slice(0, 7) + "-01";
  await admin.from("usage_limits").upsert({ user_id: owner, metric: "elevenlabs_chars", period_start: period, used: 10_000 }, { onConflict: "user_id,metric,period_start" });
  await goto(wyr, { current_question_index: 3 });
  const capped = await ask(wyr, "wyr_reveal");
  assert.ok(capped.text);
  assert.equal(capped.audioUrl, null);
  assert.equal(await usage("elevenlabs_chars"), 10_000);
  await admin.from("usage_limits").update({ used: 0 }).eq("user_id", owner).eq("metric", "elevenlabs_chars");
});

test("hidden data stays out: the charades word before the reveal", async () => {
  const ctx = await makeRoom(
    "charades",
    "CHARADES_ACTING",
    (id) => ({ charadesRound: { actorId: id.bea, category: "Animals", actStart: new Date().toISOString(), actSeconds: 60 } }),
    { settings: { charadesWords: [{ actorId: "x", word: "giraffe", category: "Animals" }] } }
  );
  const line = await ask(ctx, "charades_round_intro");
  assert.doesNotMatch(line.text, /giraffe/i);
  assert.ok(!JSON.stringify(await events(ctx)).includes("giraffe"));
});

test("retention deletes expired personal clips", async () => {
  const ctx = await makeRoom("ttal", "VOTING", statements);
  await ask(ctx, "ttal_statement_read", { statementId: "s3" });
  const { data: clip } = await admin.from("voice_clips").select("id, storage_path").eq("voice_revision", STORED_REVISION).eq("scope", "personal").eq("session_id", ctx.session.id).single();
  await admin.from("voice_clips").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", clip.id);
  await cleanupHostData(admin);
  assert.equal((await admin.from("voice_clips").select("id").eq("id", clip.id)).data.length, 0);
  const { data: objects } = await admin.storage.from(PRIVATE_BUCKET).list(`sessions/${ctx.session.id}`);
  assert.ok(!objects.some((o) => clip.storage_path.endsWith(o.name)));
});
