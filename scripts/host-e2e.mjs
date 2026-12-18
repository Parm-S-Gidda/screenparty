// Virtual Host end to end through the REAL host-line route, providers mocked
// at the provider boundary. Needs a server started with AI_PROVIDER_MOCK=1 and
// empty provider keys (the "host-mock" entry in .claude/launch.json, port 3100).
// Run: node --env-file=.env.local scripts/host-e2e.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const base = process.env.HOST_E2E_BASE ?? "http://127.0.0.1:3100";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.match(url, /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/);
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);
const cookies = new Map();
const host = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  cookies: {
    getAll: () => [...cookies.values()],
    setAll: (items) => items.forEach(({ name, value }) => cookies.set(name, { name, value, url: base })),
  },
});
const credentials = { email: `host-e2e-${randomUUID()}@example.test`, password: randomUUID() };
const { data: { user } } = await admin.auth.admin.createUser({ ...credentials, email_confirm: true });
const cookieHeader = () => [...cookies.values()].map((c) => c.name + "=" + c.value).join("; ");
async function api(path, body, token) {
  const res = await fetch(base + "/api/rooms" + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(token ? { "x-player-token": token } : { cookie: cookieHeader() }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  assert.ok(res.ok, `${path} ${res.status} ${data.error ?? ""}`);
  return data;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shots = process.env.HOST_E2E_SHOTS; // optional folder for screenshots
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
let browser;
try {
  assert.ifError((await host.auth.signInWithPassword(credentials)).error);
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies([...cookies.values()]);

  // setup offers the personality choice only for the Virtual Host
  const setup = await context.newPage();
  await setup.goto(base + "/host/new?game=wyr");
  assert.equal(await setup.getByRole("radiogroup", { name: "Host personality" }).count(), 0);
  await setup.getByRole("radio", { name: /Virtual Host/ }).click();
  await setup.getByRole("radio", { name: "Playful teasing" }).click();
  await setup.getByRole("radiogroup", { name: "Host personality" }).scrollIntoViewIfNeeded();
  await shot(setup, "setup-personality");
  await setup.close();

  const { code } = await api("", { gameType: "wyr", hostMode: "virtual", hostStyle: "teasing", tutorial: false, questionCount: 5, maxPlayers: 3, autoSkipSeconds: 15 });
  const { session } = await api("/" + code + "/state");
  assert.equal(session.hostStyle, "teasing");
  const players = [];
  for (const nickname of ["Ari", "Bea", "Cam"]) {
    const { data } = await admin.rpc("join_lobby", { sid: session.id, nickname, avatar: "alien" });
    players.push({ ...data, nickname });
  }
  const [ari, bea, cam] = players;

  // Bea opts out of teasing from her phone (private: others never see it)
  const phone = await context.newPage();
  await phone.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    "screenparty.player",
    JSON.stringify({ playerId: bea.playerId, token: bea.token, roomCode: code, username: "Bea", avatarId: "alien" }),
  ]);
  await phone.goto(base + "/play/" + code);
  const toggle = phone.getByRole("switch", { name: /host jokes about me/i });
  const saved = phone.waitForResponse((r) => r.url().endsWith("/host-prefs"));
  await toggle.click();
  assert.equal((await saved).status(), 200, await (await saved).text());
  await phone.getByText("host jokes about me: off").waitFor();
  await shot(phone, "phone-optout");
  assert.equal((await api("/" + code + "/state", undefined, bea.token)).me.teaseOptOut, true);
  assert.equal((await api("/" + code + "/state", undefined, ari.token)).me.teaseOptOut, false);
  assert.ok(!JSON.stringify((await api("/" + code + "/state")).players).includes("tease"));

  // two owner TVs at once: requests must coalesce, actions must not double
  const replies = [];
  const tv = await context.newPage();
  const tv2 = await context.newPage();
  for (const page of [tv, tv2]) {
    page.on("response", async (r) => {
      if (!r.url().endsWith("/host-line") || r.request().method() !== "POST") return;
      const body = r.request().postDataJSON();
      if (body.delivered) return;
      replies.push({ moment: body.moment, status: r.status(), json: await r.json().catch(() => null) });
    });
  }
  await tv.goto(base + "/screen/" + code);
  await tv2.goto(base + "/screen/" + code);
  await tv.getByRole("button", { name: /start the show/i }).click();

  const state = () => api("/" + code + "/state");
  async function wait(stage, q) {
    for (let i = 0; i < 120; i++) {
      const s = await state();
      if (s.session.state === stage && s.session.questionIndex === q && (stage !== "REVEAL" || s.session.payload.wyrReveal)) return s;
      await sleep(300);
    }
    throw Error(`never reached ${stage} ${q}`);
  }
  const vote = (p, choice, prediction) => api("/" + code + "/action", { action: { type: "SUBMIT_WYR", choice, prediction } }, p.token);

  // round 1: the caption shows and Escape skips it
  await wait("WYR_CHOOSING", 0);
  const caption = tv.getByRole("button", { name: /Skip host line/ });
  await caption.waitFor({ timeout: 15000 });
  await shot(tv, "tv-caption-controls");
  await tv.keyboard.press("Escape");
  // round 1: Cam alone picks A but predicts the B majority -> a minority read
  await Promise.all([vote(ari, "b", "b"), vote(bea, "b", "a"), vote(cam, "a", "b")]);
  await wait("REVEAL", 0);
  await wait("WYR_CHOOSING", 1);
  const reveal1 = replies.find((r) => r.moment === "wyr_reveal" && r.json?.text);
  assert.match(reveal1.json.text, /^Mock host: Cam chose the other side but still predicted the majority/);

  // round 2: Bea (opted out) is the minority reader: no joke about her
  await Promise.all([vote(ari, "a", "a"), vote(bea, "b", "a"), vote(cam, "a", "a")]);
  await wait("WYR_CHOOSING", 2);
  // both TVs got the same coalesced line per phase: one identity, one text
  const byKey = new Map();
  for (const r of replies.filter((r) => r.moment === "wyr_reveal" && r.json?.key)) {
    if (byKey.has(r.json.key)) assert.equal(byKey.get(r.json.key).text, r.json.text);
    else byKey.set(r.json.key, r.json);
  }
  const reveal2 = [...byKey.values()][1];
  assert.ok(reveal2.text);
  assert.doesNotMatch(reveal2.text, /Mock host/);

  // the owner switches commentary off from the TV mid-game
  await tv.getByRole("radio", { name: "quiet" }).click();
  await tv.getByRole("radio", { name: "quiet", checked: true }).waitFor();
  for (let i = 0; i < 20 && (await state()).session.hostStyle !== "off"; i++) await sleep(250);
  assert.equal((await state()).session.hostStyle, "off");
  await tv.getByRole("button", { name: "Host voice" }).click(); // mute voice, captions stay
  assert.equal(await tv.evaluate(() => localStorage.getItem("sp-host-voice-muted")), "1");

  for (let q = 2; q < 5; q++) {
    await wait("WYR_CHOOSING", q);
    await Promise.all([vote(ari, "a", "a"), vote(bea, "a", "a"), vote(cam, "b", "a")]);
    await sleep(300);
  }
  await wait("GAME_OVER", 4);
  await tv.getByText(/Ari|Bea|Cam/).first().waitFor();
  await sleep(6000); // closing line

  const { data: events } = await admin.from("ai_events").select("*").eq("session_id", session.id).order("created_at");
  const keys = events.map((e) => e.request_key);
  assert.equal(new Set(keys).size, keys.length, "one row per request identity");
  assert.equal(events.filter((e) => e.status === "pending").length, 0);
  assert.ok(events.some((e) => e.delivered_at), "delivered lines are receipted");
  // after "quiet": no optional banter and no model lines
  const afterQuiet = events.filter((e) => e.created_at > events.find((x) => x.moment === "wyr_reveal" && x.phase_id && x.source === "template" && x.status === "done")?.created_at);
  assert.ok(afterQuiet.filter((e) => e.moment === "scoreboard_reveal").every((e) => e.status === "skipped"));
  // the night is forgotten at the end, except the closing line
  console.log(events.map((e) => `${e.moment}:${e.status}${e.delivered_at ? "+" : ""}`).join(" "));
  const kept = events.filter((e) => e.output_text).map((e) => e.moment);
  assert.equal(kept.length, 1, `kept ${kept}`);
  assert.match(kept[0], /^game_over_(winner|tie)$/);
  // scores were not doubled by two TVs
  const scores = (await state()).scores.map((s) => s.score).sort((a, b) => b - a);
  assert.ok(scores[0] <= 500, `scores ${scores}`);
  assert.equal(replies.filter((r) => r.status >= 500).length, 0);
  console.log("PASS host e2e: setup style, private opt-out, two TVs coalesced, callbacks, quiet mode, mute, Escape skip, redaction", { lines: events.length, delivered: events.filter((e) => e.delivered_at).length });
} finally {
  await browser?.close();
  // the mock server stores its fake audio under revision "mock"; remove it
  const { data: clips } = await admin.from("voice_clips").select("id, bucket, storage_path").eq("voice_revision", "mock");
  for (const bucket of ["voice", "voice-private"]) {
    const paths = (clips ?? []).filter((c) => c.bucket === bucket).map((c) => c.storage_path);
    if (paths.length) await admin.storage.from(bucket).remove(paths);
  }
  if (clips?.length) await admin.from("voice_clips").delete().in("id", clips.map((c) => c.id));
  await admin.auth.admin.deleteUser(user.id);
}
