// Local integration run. Only creates and deletes its own temporary account.
import assert from "node:assert/strict";
import Stripe from "stripe";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { mkdtemp } from "node:fs/promises";
import { join } from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.match(url, /^http:\/\/(localhost|127\.0\.0\.1):54321\/?$/);
const base = "http://127.0.0.1:3000";
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const cookies = new Map();
const host = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  cookies: {
    getAll: () => [...cookies.values()],
    setAll: (items) => items.forEach(({ name, value }) => cookies.set(name, { name, value, url: base })),
  },
});
const output = await mkdtemp(join(tmpdir(), "screenparty-"));
console.log("Browser captures", output);
const credentials = { email: `party-${randomUUID()}@example.test`, password: randomUUID() };
const {
  data: { user },
  error,
} = await admin.auth.admin.createUser({ ...credentials, email_confirm: true });
assert.ifError(error);
let browser;
let sequence = 0;
let code;
const headers = (token) =>
  token
    ? { "x-player-token": token }
    : { cookie: [...cookies.values()].map((c) => c.name + "=" + c.value).join("; ") };
async function api(path, body, token, expected = 200) {
  const res = await fetch(base + "/api/rooms" + path, {
    method: body ? "POST" : "GET",
    headers: { ...headers(token), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (expected === null) return { status: res.status, data };
  assert.equal(res.status, expected, `${path} ${body?.action?.type ?? ""} ${data.error ?? ""}`);
  return data;
}
const state = (token) => api("/" + code + "/state", undefined, token);
const action = (type, params = {}, token, phaseId, expected) =>
  api("/" + code + "/action", { action: { type, ...params }, phaseId }, token, expected);
async function make(gameType, options = {}) {
  const room = await api("", {
    gameType,
    hostMode: "virtual",
    tutorial: false,
    questionCount: 5,
    rounds: 1,
    maxPlayers: 3,
    ...options,
  });
  code = room.code;
  return room;
}
async function add(username, expected) {
  return api("/join", { code, username, avatarId: "alien" }, undefined, expected);
}
async function players() {
  // Exercise admission without exhausting the public join quota on a shared IP.
  const { session } = await state();
  return Promise.all(
    ["Ace", "Bee", "Cee"].map(async (nickname) => {
      const { data, error } = await admin.rpc("join_lobby", { sid: session.id, nickname, avatar: "alien" });
      assert.ifError(error);
      assert.ok(data.token);
      return data;
    }),
  );
}
async function waitState(stage, q = 0) {
  for (let i = 0; i < 80; i++) {
    const s = await state();
    if (s.session.state === stage && s.session.questionIndex === q) return s;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw Error("Expected " + stage + " got " + (await state()).session.state);
}
try {
  assert.ifError((await host.auth.signInWithPassword(credentials)).error);
  for (const client of [anon, host]) {
    for (const table of [
      "rooms",
      "room_players",
      "game_sessions",
      "scores",
      "answers",
      "buzzes",
      "player_secrets",
    ]) {
      const { error } = await client.from(table).select("*").limit(1);
      assert.equal(error?.code, "42501", table);
    }
    assert.ok(
      (await client.rpc("join_lobby", { sid: randomUUID(), nickname: "Test", avatar: "alien" })).error,
    );
  }
  for (const patch of [{ plan_tier: "pro_host" }, { day_pass_expires_at: new Date().toISOString() }]) {
    assert.equal((await host.from("profiles").update(patch).eq("id", user.id)).error?.code, "42501");
  }
  assert.ifError((await host.from("profiles").update({ display_name: "Test host" }).eq("id", user.id)).error);
  // A local signed event must still be able to grant access after revocation.
  if (process.env.STRIPE_WEBHOOK_SECRET) {
    const payload = JSON.stringify({
      id: randomUUID(),
      type: "checkout.session.completed",
      object: "event",
      data: {
        object: {
          id: randomUUID(),
          mode: "payment",
          payment_status: "paid",
          metadata: { user_id: user.id, plan: "party_pass" },
        },
      },
    });
    const signature = new Stripe("sk_test_placeholder").webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    const webhook = (header) =>
      fetch(base + "/api/billing/webhook", {
        method: "POST",
        body: payload,
        headers: { "stripe-signature": header },
      });
    assert.equal((await webhook("invalid")).status, 400);
    assert.equal((await webhook(signature)).status, 200);
    const { data } = await host.from("profiles").select("day_pass_expires_at").single();
    assert.ok(Date.parse(data.day_pass_expires_at) > Date.now());
    console.log("PASS signed local webhook and invalid signature");
  }
  assert.ifError((await admin.from("profiles").update({ plan_tier: "pro_host" }).eq("id", user.id)).error);
  console.log("PASS database privileges");
  if (process.argv.includes("--ttal")) {
    const { playTtal, ttalEdges, ttalLarge } = await import("./ttal-test.mjs");
    const mode = process.argv.at(-1);
    if (mode === "edges") {
      await ttalEdges({ make, players, state, action, admin, leave: token => api("/" + code + "/leave", {}, token) });
    } else {
      browser = await chromium.launch();
      if (mode === "large") {
        const room = await make("ttal", { maxPlayers: 50, hostMode: "self" });
        await ttalLarge({ browser, cookies, base, output, admin, state, action, room });
      } else await playTtal({ browser, cookies, base, output, mode });
    }
  } else if (process.argv.includes("--wyr-large")) {
    await make("wyr", { maxPlayers: 50, hostMode: "self" });
    const {session} = await state();
    const roster = await Promise.all(Array.from({length:50}, async (_,i) => {
      const {data,error} = await admin.rpc("join_lobby", {sid:session.id,nickname:"Guest"+(i+1),avatar:"alien"});
      assert.ifError(error);
      return data;
    }));
    browser=await chromium.launch();
    const ctx=await browser.newContext({viewport:{width:1366,height:768}});
    await ctx.addCookies([...cookies.values()]);
    const tv=await ctx.newPage();
    await tv.goto(base+"/screen/"+code);
    async function visible(name,label) {
      const control=tv.getByRole("button",{name});
      await control.waitFor();
      await tv.waitForTimeout(1300);
      await tv.screenshot({path:join(output,label+".png")});
      const box=await control.boundingBox();
      console.log(label,box.y+box.height);
      assert.ok(box.y+box.height<=768,label+" control below fold");
      await control.click();
    }
    await visible(/start the show/i,"large-lobby");
    const open=await waitState("WYR_CHOOSING");
    await Promise.all(roster.map(async p=>{
      const {error}=await admin.rpc("wyr_round_action", {sid:session.id,expected_phase:open.session.phaseId,voter:p.playerId,pick:"a",guess:"a"});
      assert.ifError(error);
    }));
    const result=await waitState("REVEAL");
    assert.equal(result.session.payload.wyrReveal.countA,50);
    assert.ok(result.scores.length===50 && result.scores.every(s=>s.score===100));
    await visible(/show scoreboard/i,"large-reveal");
    await visible(/next round/i,"large-scores");
    for(let q=1;q<5;q++){
      await waitState("WYR_CHOOSING",q);
      await action("REVEAL_ROUND");
      await action("SHOW_SCOREBOARD");
      if(q<4)await action("NEXT_ROUND");
    }
    const final=await waitState("GAME_OVER",4);
    assert.equal(final.session.payload.podium[0].playerIds.length,50);
    await tv.getByText(/tie for the win/i).waitFor();
    await tv.waitForTimeout(1700);
    await tv.screenshot({path:join(output,"large-podium.png")});
    console.log("PASS 50 simultaneous ballots, controls and podium");
  } else if (process.argv.includes("--wyr-edges")) {
    await make("wyr", { hostMode: "self" });
    const {session: target}=await state();
    for(const client of [host,anon]){
      const {error}=await client.rpc("wyr_round_action",{sid:target.id,expected_phase:target.phaseId,close_now:true});
      assert.ok(["42501","PGRST202"].includes(error?.code));
    }
    const [a, b, c] = await players();
    await action("START_GAME");
    const phase = (await state()).session.phaseId;
    const vote = (token, choice, prediction, expected) =>
      action("SUBMIT_WYR", { choice, prediction }, token, phase, expected);
    await vote(a.token, "a", "b");
    await vote(a.token, "b", "a", 409);
    await action("REVEAL_ROUND", {}, b.token, phase, 403);
    await api("/" + code + "/leave", {}, a.token);
    await vote(b.token, "b", "a");
    const waiting = await state(c.token);
    assert.equal(waiting.session.state, "WYR_CHOOSING", "A departed ballot must not close the round");
    assert.deepEqual(waiting.wyr.submittedPlayerIds, [b.playerId]);
    assert.equal(waiting.me.wyrBallot, undefined);
    assert.deepEqual((await state(b.token)).me.wyrBallot, { choice: "b", prediction: "a" });
    assert.ok(!JSON.stringify(waiting).includes("prediction"));
    await vote(c.token, "b", "b");
    const result = await state();
    assert.equal(result.session.payload.wyrReveal.countB, 2);
    assert.equal(result.session.payload.wyrReveal.countA, 0);
    assert.equal(result.scores.find(s => s.playerId === c.playerId).score, 100);
    await action("SHOW_SCOREBOARD");
    await action("NEXT_ROUND");
    await vote(b.token, "a", "a", 409);
    await action("SUBMIT_WYR", {choice:"b", prediction:"b"}, b.token);
    await api("/" + code + "/leave", {}, c.token);
    assert.equal((await state()).session.state,"REVEAL");
    console.log("PASS duplicate and stale votes, privacy, departures and last outstanding voter leaving");

    await make("wyr");
    const voters = await players();
    await action("START_GAME");
    const current = (await state()).session.phaseId;
    const race = await Promise.all([
      ...voters.map(p => action("SUBMIT_WYR", {choice:"a", prediction:"a"}, p.token, current, null)),
      action("REVEAL_ROUND", {}, undefined, current, null),
    ]);
    assert.ok(race.every(r=>[200,409].includes(r.status)));
    const after = await state();
    const accepted = race.slice(0,3).filter(r=>r.status===200).length;
    assert.equal(after.session.payload.wyrReveal.countA, accepted);
    assert.equal(after.scores.reduce((sum,s)=>sum+s.score,0),accepted*100);
    console.log("PASS simultaneous reveal and votes");
    await action("SHOW_SCOREBOARD");
    await action("NEXT_ROUND");
    const expired = (await state()).session;
    expired.payload.wyrRound.openedAt = new Date(Date.now()-60000).toISOString();
    assert.ifError((await admin.from("game_sessions").update({public_payload:expired.payload}).eq("id",expired.id)).error);
    await action("SUBMIT_WYR",{choice:"a",prediction:"b"},voters[0].token,expired.phaseId,409);
    await action("REVEAL_ROUND");
    assert.equal((await state()).session.payload.wyrReveal.timedOut,true);
    console.log("PASS expired clock rejects late ballots");

    // The WYR engine still supports the team tutorial variant, though the
    // standard setup only offers individual play.
    await make("wyr", {hostMode:"self"});
    const team = await players();
    const lobby = await state();
    const { data: cfg } = await admin.from("game_sessions").select("settings").eq("id", lobby.session.id).single();
    assert.ifError((await admin.from("game_sessions").update({settings:{...cfg.settings,teamsEnabled:true}}).eq("id",lobby.session.id)).error);
    for(const [index, player] of team.entries()) {
      assert.ifError((await admin.from("room_players").update({team:index===0?"blue":"red"}).eq("id",player.playerId)).error);
    }
    await action("START_GAME");
    await Promise.all(team.map((p,i)=>action("SUBMIT_WYR",{choice:i===2?"b":"a",prediction:"a"},p.token)));
    const teamResult=(await state()).session.payload.wyrReveal;
    assert.deepEqual(teamResult.teamMajorities,{red:"tie",blue:"a"});
    assert.deepEqual(teamResult.correctPredictorIds.sort(), team.slice(1).map(p=>p.playerId).sort());
    console.log("PASS opposite-team predictions and split team");

    const {data:pack}=await admin.from("store_packs").select("id").eq("slug","halloween-howl").single();
    const {data:items}=await admin.from("store_pack_items").select("data").eq("pack_id",pack.id).eq("game_type","wyr");
    const config={gameType:"wyr",storePackId:pack.id, questionCount:5,hostMode:"self"};
    await api("", config, undefined,403);
    assert.ifError((await admin.from("pack_purchases").insert({user_id:user.id,pack_id:pack.id,price_cents:0})).error);
    await api("", {...config,questionCount:25}, undefined,400);
    await api("", {...config,aiTopic:"Space"}, undefined,400);
    await make("wyr",{...config,questionCount:items.length});
    await players();
    await action("START_GAME");
    const {data:session}=await admin.from("game_sessions").select("settings").eq("id",(await state()).session.id).single();
    assert.deepEqual(session.settings.wyrQuestions.map(q=>q.a).sort(),items.map(i=>i.data.option_a).sort());
    console.log("PASS owned pack inventory, access and no unrelated questions");
  } else if (process.argv.includes("--wyr")) {
    const { playWyr } = await import("./wyr-test.mjs");
    browser = await chromium.launch();
    await playWyr({ browser, cookies, base, output, mode: process.argv.at(-1) });
  } else if (process.argv.includes("--frenzy")) {
    const { frenzy } = await import("./frenzy-test.mjs");
    if (process.argv.at(-1) === "edges") {
      const { data: pack } = await admin.from("question_packs").select("id").eq("is_premium", false).limit(1).single();
      await make("buzz_trivia", { packId: pack.id, questionCount: 1 });
      const contestants = await players();
      await action("START_GAME");
      await action("DISPLAY_QUESTION");
      await Promise.all(contestants.map(p => action("BUZZ_IN", { questionIndex: 0 }, p.token)));
      const buzz = await waitState("PLAYER_BUZZED");
      assert.equal(buzz.buzzes.length, 3);
      assert.equal(buzz.session.currentPlayerId, buzz.buzzes[0].playerId);
      assert.deepEqual(buzz.buzzes.map(b => b.buzzOrder), [1, 2, 3]);
      console.log("PASS simultaneous buzzes");
      for (const retriesEnabled of [false, true]) {
        await make("buzz_trivia", { hostMode: "self", packId: pack.id, retriesEnabled, questionCount: 1 });
        const [a, b, judge] = await players();
        await action("SELECT_HOST", { playerId: judge.playerId });
        await action("START_GAME");
        await api("/" + code + "/state?review=1", undefined, undefined, 403);
        await api("/" + code + "/preview", undefined, a.token, 403);
        await action("DISPLAY_QUESTION", {}, judge.token);
        await action("BUZZ_IN", {}, judge.token, undefined, 403);
        await action("BUZZ_IN", { questionIndex: 1 }, a.token, undefined, 409);
        await action("BUZZ_IN", { questionIndex: 0 }, a.token);
        if (!retriesEnabled) await action("BUZZ_IN", {}, b.token, undefined, 409);
        await action("MARK_INCORRECT", {}, judge.token);
        if (retriesEnabled) {
          const reopened = await waitState("BUZZ_OPEN");
          assert.ok(reopened.session.payload.buzzElapsedMs >= 0);
          await action("BUZZ_IN", {}, a.token, undefined, 409);
          await action("BUZZ_IN", {}, b.token);
          assert.equal((await state()).session.payload.buzz.attempt, 2);
          await action("MARK_INCORRECT", {}, judge.token);
        }
        await waitState("SHOW_ANSWER");
        await action("SHOW_SCOREBOARD");
        const final = await waitState("GAME_OVER");
        assert.equal(final.session.payload.podium[0].playerIds.length, 2);
        await api("/" + code + "/state?review=1", undefined, b.token, 403);
        const review = await api("/" + code + "/state?review=1");
        assert.equal(review[0].answers.length, retriesEnabled ? 2 : 1);
        console.log("PASS manual judge, stale buzz, tied podium, private review, retries", retriesEnabled);
      }
    } else {
      browser = await chromium.launch();
      await frenzy({ browser, admin, user, cookies, base, output, mode: process.argv.at(-1) });
    }
  } else if (process.argv.includes("--departures")) {
    // Each game loses the active player or a voter. Exercise the same
    // transition the timer or an owner can fire while players are absent.
    for (const game of ["ttal", "wyr", "hol", "mlt", "tank", "charades", "num", "gtp", "buzz_trivia"]) {
      const { data: pack } = await admin
        .from("question_packs")
        .select("id")
        .eq("is_premium", false)
        .limit(1)
        .single();
      await make(game, { packId: pack.id });
      const [a, b, c] = await players();
      await action("START_GAME");
      if (game === "ttal") {
        await action("SUBMIT_STATEMENTS", { statements: ["I sing", "I dance", "I run"] }, a.token);
        await action("FORCE_COLLECT_DONE");
        const round = (await state()).session.payload.ttalRound;
        await action("CAST_VOTE", { statementId: round.statements[0].id }, b.token);
      }
      if (game === "buzz_trivia") {
        await action("DISPLAY_QUESTION");
        await action("BUZZ_IN", {}, c.token);
      }
      if (game === "wyr") await action("SUBMIT_WYR", { choice: "a", prediction: "a" }, a.token);
      if (game === "hol") await action("VOTE_HOL", { vote: "higher" }, a.token);
      if (game === "mlt") await action("VOTE_MLT", { targetPlayerId: b.playerId }, a.token);
      if (game === "gtp") {
        await action("SUBMIT_GTP_ANSWER", { text: "Beach" }, a.token);
        await action("REVEAL_ROUND");
        await action("GUESS_GTP_PLAYER", { playerId: a.playerId }, b.token);
      }
      const current = (await state()).session.currentPlayerId;
      const leaving = ["tank", "charades", "num"].includes(game)
        ? [a, b, c].find((x) => x.playerId === current)
        : c;
      await api("/" + code + "/leave", {}, leaving.token);
      await action(game === "buzz_trivia" ? "SKIP_QUESTION" : "REVEAL_ROUND");
      if (game === "tank") await action("REVEAL_ROUND");
      const after = (await state()).session;
      assert.ok(["REVEAL", "SHOW_ANSWER", "HOL_REVEAL", "SCOREBOARD"].includes(after.state), game);
      if (after.state !== "SCOREBOARD") {
        await action(["mlt", "gtp", "charades", "tank"].includes(game) ? "NEXT_ROUND" : "SHOW_SCOREBOARD");
      }
      assert.ok(["SCOREBOARD", "GAME_OVER"].includes((await state()).session.state), game);
      console.log("PASS departure", game);
    }
  } else if (process.argv.includes("--recovery")) {
    const { data: pack } = await admin
      .from("question_packs")
      .select("id")
      .eq("is_premium", false)
      .limit(1)
      .single();
    await make("buzz_trivia", { packId: pack.id, autoSkipSeconds: 15 });
    const [player] = await players();
    browser = await chromium.launch();
    const context = await browser.newContext();
    await context.addCookies([...cookies.values()]);
    const tv = await context.newPage();
    let attempts = 0,
      lines = 0;
    await tv.route("**/host-line", (route) => {
      lines++;
      return route.fulfill({ json: { text: "Test line", audioUrl: base + "/blocked.mp3" } });
    });
    await tv.route("**/blocked.mp3", (route) => route.abort());
    await tv.route("**/action", (route) => {
      if (route.request().postDataJSON().action.type === "DISPLAY_QUESTION" && ++attempts <= 3)
        return route.abort();
      return route.continue();
    });
    await tv.goto(base + "/screen/" + code);
    await tv.getByRole("button", { name: /start the show/i }).click();
    await tv.getByRole("button", { name: /retry advance/i }).click();
    await waitState("BUZZ_OPEN");
    assert.equal(attempts, 4);
    assert.ok(lines <= 3);
    await action("BUZZ_IN", {}, player.token);
    await waitState("PLAYER_BUZZED");
    await tv.waitForTimeout(4000);
    assert.ok((await state()).session.payload.buzz.answerOpen);
    await api("/" + code + "/leave", {}, player.token);
    await tv.reload();
    // Real time: the 30 second clock must survive five-second polls and a reload.
    for (let i = 0; i < 45 && (await state()).session.state === "PLAYER_BUZZED"; i++)
      await tv.waitForTimeout(1000);
    assert.ok(
      ["SHOW_ANSWER", "SCOREBOARD", "QUESTION_PREVIEW", "BUZZ_OPEN"].includes((await state()).session.state),
    );
    await tv.close();
    await make("gtp", { hostMode: "self" });
    const [a, b, c] = await players();
    await action("START_GAME");
    await action("SUBMIT_GTP_ANSWER", { text: "Waffles" }, a.token);
    await action("REVEAL_ROUND");
    assert.equal((await state(a.token)).me.isGtpAuthor, true);
    assert.equal((await state(b.token)).me.isGtpAuthor, false);
    assert.ok(!JSON.stringify((await state()).session.payload).includes(a.playerId));
    await action("GUESS_GTP_PLAYER", { playerId: a.playerId }, b.token);
    await api("/" + code + "/leave", {}, c.token);
    await action("REVEAL_ROUND");
    assert.equal((await state()).session.payload.gtpReveal.answerPlayerId, a.playerId);
    console.log(
      "PASS manual retry, audio failure, refresh, disconnected buzzer, missing voter, author privacy",
    );
  } else if (process.argv.includes("--capacity")) {
    const { data: pack } = await admin.from("store_packs").select("id").eq("slug", "halloween-howl").single();
    assert.ifError(
      (await admin.from("pack_purchases").insert({ user_id: user.id, pack_id: pack.id, price_cents: 0 }))
        .error,
    );
    for (const [game, cap] of [
      ["num", 20],
      ["tank", 39],
      ["wyr", 50],
    ]) {
      for (const size of [3, cap]) {
        for (const themed of size === 3 ? [true] : [true, false]) {
          await make(game, { maxPlayers: 100, storePackId: themed ? pack.id : undefined, hostMode: "self" });
          const { session } = await state();
          const joins = await Promise.all(
            Array.from({ length: size }, (_, i) =>
              admin.rpc("join_lobby", {
                sid: session.id,
                nickname: "Tester" + i,
                avatar: "alien",
              }),
            ),
          );
          assert.equal(joins.filter((x) => x.data?.token).length, size);
          if (size === cap) await add("TooMany", 403);
          await action("START_GAME");
          const active = await state();
          assert.equal(active.scores.length, size);
          const {
            data: { settings },
          } = await admin.from("game_sessions").select("settings").eq("id", session.id).single();
          if (game === "num") assert.equal(settings.numThemes.filter((t) => t.theme).length, size);
          if (game === "tank") assert.equal(settings.tankProducts.filter((t) => t.productName).length, size);
          if (game === "wyr") await action("REVEAL_ROUND");
          console.log("PASS", game, size, themed ? "pack" : "base");
        }
      }
    }
  } else {
    await make("wyr");
    const first = await add("Ana");
    await add("ana", 409);
    await add("Ben");
    const race = await Promise.all([add("Cal", null), add("Dan", null)]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 403]);
    await api("/" + code + "/kick", { playerId: first.playerId });
    await api("/" + code + "/state", undefined, first.token, 403);
    await action("START_GAME", {}, first.token, undefined, 403);
    const guest = await add("Erin");
    await api("/" + code + "/leave", {}, guest.token);
    assert.equal((await state()).players.length, 2);
    const oldCode = code;
    await admin.from("rooms").update({ expires_at: "2020-01-01" }).eq("host_user_id", user.id);
    await api("/" + oldCode + "/state", undefined, undefined, 410);
    console.log("PASS duplicate name, last seat race, kick, leave and expiry");
    const { data: pack } = await admin
      .from("question_packs")
      .select("id")
      .eq("is_premium", false)
      .limit(1)
      .single();
    for (const game of ["charades", "num", "tank", "ttal", "gtp", "hol", "mlt", "buzz_trivia"]) {
      await make(game, { packId: pack.id, maxPlayers: 50 });
      const p = await players();
      assert.equal((await fetch(base + "/api/rooms/" + code + "/state")).status, 403);
      const before = await state();
      const { data: config } = await admin
        .from("game_sessions")
        .select("settings")
        .eq("id", before.session.id)
        .single();
      assert.equal(config.settings.maxPlayers, { num: 20, tank: 39 }[game] ?? 50);
      await api("/" + code + "/state", undefined, guest.token, 401);
      await action("START_GAME", {}, p[0].token, undefined, 403);
      await action("START_GAME");
      const s = await state();
      assert.ok(!("aiPool" in s.session.settings));
      if (game === "charades") {
        const views = await Promise.all(p.map((x) => state(x.token)));
        const actor = views.findIndex((v) => v.me.charadesWord);
        assert.equal(views.filter((v) => v.me.charadesWord).length, 1);
        const word = views[actor].me.charadesWord;
        assert.ok(!JSON.stringify(s.session).includes(JSON.stringify(word)));
        const guesses = p.filter((_, i) => i !== actor);
        await Promise.all(
          guesses.map((x) => action("SUBMIT_CHARADES_GUESS", { text: word }, x.token, undefined, null)),
        );
        const after = await waitState("REVEAL");
        assert.equal(
          after.scores.reduce((n, x) => n + x.score, 0),
          250,
        );
        await action("NEXT_ROUND");
      } else if (game === "buzz_trivia") {
        await action("DISPLAY_QUESTION");
        await Promise.all(p.map((x) => action("BUZZ_IN", {}, x.token)));
        const buzz = await waitState("PLAYER_BUZZED");
        assert.equal(buzz.session.currentPlayerId, buzz.buzzes[0].playerId);
        await action("OPEN_ANSWER");
        const phase = (await state()).session.phaseId;
        const { data: q } = await admin
          .from("game_questions")
          .select("correct_answer")
          .eq("session_id", s.session.id)
          .eq("question_index", 0)
          .single();
        const token = p.find((x) => x.playerId === buzz.session.currentPlayerId).token;
        const results = await Promise.all(
          [1, 2].map(() => action("SUBMIT_ANSWER", { text: q.correct_answer }, token, phase, null)),
        );
        assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
        assert.equal((await state()).session.state, "SHOW_ANSWER");
        assert.equal(
          (await admin.from("answers").select("id").eq("session_id", s.session.id)).data.length,
          1,
        );
        await action("SHOW_SCOREBOARD");
      } else if (game === "ttal") {
        await action("FORCE_COLLECT_DONE");
        assert.equal((await state()).session.state, "GAME_OVER");
        console.log("PASS", game);
        continue;
      } else {
        if (game === "num") {
          const views = await Promise.all(p.map((x) => state(x.token)));
          assert.equal(views.filter((v) => v.me.myNumAssignment != null).length, 2);
          assert.ok(!("numNumberAssignments" in s.session.settings));
        }
        await action("REVEAL_ROUND");
        if (game === "tank") await action("REVEAL_ROUND");
        if (["tank", "mlt"].includes(game)) await action("NEXT_ROUND");
        if (game === "hol") await action("SHOW_SCOREBOARD");
      }
      assert.equal((await state()).session.state, "SCOREBOARD", game);
      if (game === "num") {
        await action("NEXT_ROUND");
        const guesser = (await state()).session.currentPlayerId;
        const writer = p.find((x) => x.playerId !== guesser);
        await action("SUBMIT_NUM_EXAMPLE", { text: "Popcorn" }, writer.token);
        await action("REVEAL_ROUND");
        const secret = (await state()).session.payload.numGuessing;
        assert.equal(secret.examples[0].playerId, "example-0");
        await action(
          "DRAFT_NUM_GUESS",
          { playerId: "example-0", number: 4 },
          p.find((x) => x.playerId === guesser).token,
        );
        assert.equal((await state()).session.payload.numGuessing.live.activeId, "example-0");
        await action("REVEAL_ROUND");
        await action("NEXT_NUM_EXAMPLE", { index: 0 });
        assert.equal((await state()).session.payload.numReveal.examples[0].playerId, writer.playerId);
      }
      console.log("PASS", game);
    }
    await make("wyr");
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addCookies([...cookies.values()]);
    const tv = await context.newPage();
    const errors = [];
    tv.on("pageerror", (e) => errors.push(e.message));
    // Simulate unavailable speech and both kinds of transport failure.
    await tv.route("**/host-line", (route) => route.abort());
    await tv.route("**/action", async (route) => {
      const type = route.request().postDataJSON().action.type;
      if (type === "SHOW_SCOREBOARD" && sequence++ === 0) return route.abort();
      if (type === "NEXT_ROUND" && sequence++ === 2) {
        await route.fetch();
        return route.abort();
      }
      await route.continue();
    });
    let signals = 0;
    tv.on("websocket", (socket) =>
      socket.on("framereceived", ({ payload }) => {
        if (String(payload).includes("room_signals") && String(payload).includes("revision")) signals++;
      }),
    );
    await tv.goto(base + "/screen/" + code);
    const phones = await Promise.all(
      ["Ari", "Bo", "Cam"].map(async (name) => {
        const phone = await browser.newPage({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          hasTouch: true,
        });
        phone.on("pageerror", (e) => errors.push(e.message));
        await phone.goto(base + "/join?code=" + code);
        await phone.locator("#player-name").fill(name);
        await phone.getByRole("button", { name: "Alien", exact: true }).click();
        await phone.getByRole("button", { name: /let.s go/i }).click();
        await phone.waitForURL("**/play/" + code);
        return phone;
      }),
    );
    await tv.getByRole("button", { name: /start the show/i }).click();
    const round = await waitState("WYR_CHOOSING");
    const option = round.session.payload.wyrRound.optionA;
    await phones[0].reload();
    await phones[0].getByText(option, { exact: true }).first().waitFor();
    await tv.getByText(option, { exact: true }).first().waitFor();
    await tv.waitForTimeout(650);
    await tv.screenshot({ path: join(output, "host.png") });
    await phones[0].screenshot({ path: join(output, "phone.png") });
    await Promise.all(
      phones.map(async (phone) => {
        const picks = phone.getByText(option, { exact: true });
        await picks.nth(0).click();
        await picks.nth(1).click();
        await phone.getByRole("button", { name: /lock it in/i }).click();
      }),
    );
    const reveal = await waitState("REVEAL");
    assert.deepEqual(
      reveal.scores.map((x) => x.score),
      [100, 100, 100],
    );
    await waitState("WYR_CHOOSING", 1);
    assert.equal(sequence, 3);
    await action("REVEAL_ROUND", {}, undefined, round.session.phaseId, 409);
    assert.equal((await state()).session.questionIndex, 1);
    assert.ok(signals > 0, "No realtime notifications observed");
    const second = await context.newPage();
    await second.route("**/host-line", (route) => route.abort());
    await second.goto(base + "/screen/" + code);
    await second.getByText(/pick your side/i).waitFor();
    await action("REVEAL_ROUND");
    await waitState("WYR_CHOOSING", 2);
    await second.close();
    await tv.reload();
    for (const q of [2, 3, 4]) {
      await waitState("WYR_CHOOSING", q);
      await action("REVEAL_ROUND");
    }
    const final = await waitState("GAME_OVER", 4);
    assert.equal(final.session.payload.finalStandings.length, 3);
    assert.deepEqual(errors, []);
    console.log(
      "PASS TV + three phones, refresh, simultaneous votes, unavailable voice, lost request/response and stale action",
    );
  }
} finally {
  await browser?.close();
  assert.ifError((await admin.auth.admin.deleteUser(user.id)).error);
}
