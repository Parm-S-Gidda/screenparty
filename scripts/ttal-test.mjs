import assert from "node:assert/strict";
import { join } from "node:path";

export async function ttalEdges({ make, players, state, action, admin, leave }) {
  const statements = ["I am a pilot", "I play the flute", "I own a llama"];
  const write = (p, lines = statements, phase, status) =>
    action("SUBMIT_STATEMENTS", { statements: lines }, p.token, phase, status);
  const vote = (p, id, phase, status) => action("CAST_VOTE", { statementId: id }, p.token, phase, status);
  await make("ttal", { hostMode: "self", rounds: 2 });
  const [a, b, c] = await players();
  await action("START_GAME", {}, undefined, undefined, 400);
  await action("SELECT_HOST", { playerId: a.playerId });
  await action("START_GAME");
  const first = (await state()).session;
  await write(a, ["I sing", " i   SING ", "I ski"], first.phaseId, 400);
  await write(a, ["x".repeat(141), "I sing", "I ski"], first.phaseId, 400);
  await write(a);
  await write(a, statements, first.phaseId, 409);
  assert.ok(!JSON.stringify(await state(b.token)).includes("llama"));
  await action("FORCE_COLLECT_DONE", {}, b.token, first.phaseId, 403);
  await action("FORCE_COLLECT_DONE", {}, a.token, first.phaseId);
  await write(b, statements, first.phaseId, 409);
  const turn = (await state()).session;
  const odd = turn.payload.ttalRound.statements.find((s) => s.text === statements[2]).id;
  await vote(a, odd, turn.phaseId, 403);
  await vote(b, odd);
  await vote(b, odd, turn.phaseId, 409);
  assert.equal((await state(c.token)).me.myVoteStatementId, null);
  await leave(b.token);
  const waiting = await state();
  assert.equal(waiting.ttal.votesIn, 0);
  assert.equal(waiting.session.state, "VOTING");
  await vote(c, odd);
  const result = await state();
  assert.deepEqual(result.session.payload.ttalReveal.correctVoterIds, [c.playerId]);
  await action("SHOW_SCOREBOARD");
  await action("NEXT_ROUND");
  assert.equal((await state()).session.questionIndex, 3);
  await write(c);
  await leave(a.token);
  assert.equal((await state()).session.state, "VOTING");
  await action("REVEAL_ROUND");
  assert.equal((await state()).session.payload.ttalReveal.votes.length, 0);
  await action("SHOW_SCOREBOARD");
  assert.equal((await state()).session.state, "GAME_OVER");
  console.log(
    "PASS privacy, validation, host permissions, late writer, voter and host departures and skipped turns",
  );

  await make("ttal", { variation: "two_lies" });
  const group = await players();
  await action("START_GAME");
  const start = (await state()).session;
  const backdate = async (payload) => {
    const { error } = await admin
      .from("game_sessions")
      .update({ public_payload: payload })
      .eq("id", start.id);
    assert.ifError(error);
  };
  await backdate({ collectingOpenedAt: new Date(0).toISOString() });
  await write(group[0], statements, start.phaseId, 409);
  await backdate(start.payload);
  await Promise.all(group.map((p) => write(p)));
  const open = (await state()).session;
  const round = open.payload.ttalRound;
  const subject = group.find((p) => p.playerId === round.subjectId);
  const [x, y] = group.filter((p) => p !== subject);
  const right = round.statements.find((s) => s.text === statements[0]).id;
  await backdate({ ttalRound: { ...round, votingOpenedAt: new Date(0).toISOString() } });
  await vote(x, right, open.phaseId, 409);
  await backdate(open.payload);
  await vote(x, right);
  await leave(subject.token);
  const skipped = await state();
  assert.equal(skipped.session.payload.skipped, true);
  assert.ok(skipped.scores.every((s) => s.score === 0));
  await action("SHOW_SCOREBOARD");
  await action("NEXT_ROUND");
  const next = (await state()).session;
  const voter = next.currentPlayerId === x.playerId ? y : x;
  const wrong = next.payload.ttalRound.statements.find((s) => s.text === statements[1]).id;
  const [cast] = await Promise.all([
    vote(voter, wrong, next.phaseId, null),
    action("REVEAL_ROUND", {}, undefined, next.phaseId),
  ]);
  assert.ok([200, 409].includes(cast.status));
  const scored = await state();
  assert.equal(scored.session.payload.ttalReveal.subjectPoints, cast.status === 200 ? 50 : 0);
  assert.equal(
    scored.scores.reduce((n, s) => n + s.score, 0),
    cast.status === 200 ? 50 : 0,
  );
  console.log("PASS deadlines, concurrent writers, missing subject and last vote racing reveal");
}

export async function playTtal({ browser, cookies, base, output, mode }) {
  const manual = mode === "self";
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addCookies([...cookies.values()]);
  const tv = await ctx.newPage();
  const names = ["Ari", "Bea", "Cam"];
  const phones = await Promise.all(
    names.map(() =>
      browser.newPage({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true }),
    ),
  );
  const host = phones[0];
  const errors = [];
  for (const page of [tv, ...phones]) page.on("pageerror", (e) => errors.push(e.message));
  const button = (page, name) => page.getByRole("button", { name });
  const shot = async (page, scene) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(output, mode + "-" + scene + ".png") });
  };
  const lines = [];
  await tv.route("**/host-line", (route) => {
    const { moment } = route.request().postDataJSON();
    lines.push(moment);
    return moment === "ttal_subject_intro"
      ? route.fulfill({ json: { text: "Find the truth!", audioUrl: null } })
      : route.abort();
  });
  try {
    await tv.goto(base + "/host/new?game=ttal");
    if (!manual) {
      await tv.getByRole("radio", { name: /Virtual host/i }).click();
      await tv.getByRole("radio", { name: /2 lies, 1 truth/i }).click();
    }
    const option = (group, name) =>
      tv
        .getByRole("radiogroup", { name: group, exact: true })
        .getByRole("radio", { name, exact: true })
        .click();
    await option("Rounds", "2");
    await option("Writing time", "30s");
    if (!manual) await option("Voting time", "15s");
    await shot(tv, "setup");
    await button(tv, /^start game$/i).click();
    await tv.waitForURL("**/screen/*");
    const code = tv.url().split("/").pop();
    const state = async () => (await ctx.request.get(base + "/api/rooms/" + code + "/state")).json();
    async function wait(stage, index) {
      let s;
      for (let i = 0; i < 120; i++) {
        s = await state();
        if (s.session.state === stage && (index == null || s.session.questionIndex === index)) return s;
        await tv.waitForTimeout(350);
      }
      throw Error("Expected " + stage + " got " + s.session.state + " turn " + s.session.questionIndex);
    }
    await Promise.all(
      phones.map(async (page, i) => {
        await page.goto(base + "/join?code=" + code);
        await page.locator("#player-name").fill(names[i]);
        await button(page, ["Alien", "Knight", "Wizard"][i]).click();
        await button(page, /let.s go/i).click();
        await page.waitForURL("**/play/" + code);
      }),
    );
    if (manual) {
      assert.ok(await button(tv, /start the show/i).isDisabled());
      await button(tv, /make Ari the host/i).click();
    }
    await button(tv, /start the show/i).click({ trial: true });
    await shot(tv, "lobby");
    await button(tv, /start the show/i).click();
    await button(tv, /skip tutorial/i).click();
    const initial = await wait("COLLECTING", 0);
    const ids = names.map((n) => initial.players.find((p) => p.username === n).id);
    const totals = [0, 0, 0];
    for (let cycle = 0; cycle < 2; cycle++) {
      if (cycle) await wait("COLLECTING", 3);
      const stories = names.map(() =>
        cycle
          ? ["I once took the wrong flight", "I can surf backwards", "I kept a pet snake"]
          : ["I once won a pie contest", "I can juggle five oranges", "I slept through an earthquake"],
      );
      const writers = cycle ? [host] : phones;
      await Promise.all(
        writers.map(async (page, i) => {
          const fields = page.getByRole("textbox");
          assert.equal(await fields.first().inputValue(), "");
          for (let k = 0; k < 3; k++) await fields.nth(k).fill(stories[i][k]);
        }),
      );
      if (!cycle) {
        const fields = host.getByRole("textbox");
        await fields.nth(1).fill(stories[0][0]);
        assert.ok(await button(host, /lock them in/i).isDisabled());
        await fields.nth(1).fill(stories[0][1]);
        await shot(host, "writing");
        await shot(tv, "collecting");
        assert.equal(await host.getByRole("timer").count(), 1);
      }
      await button(host, /lock them in/i).click();
      await host.getByText(/you're in!/i).waitFor();
      if (!cycle) {
        await shot(host, "ready");
        await Promise.all(phones.slice(1).map((page) => button(page, /lock them in/i).click()));
      } else if (manual) await button(host, /finish writing/i).click();
      for (let turn = 0; turn < writers.length; turn++) {
        const s = await wait("VOTING", cycle ? undefined : turn);
        const round = s.session.payload.ttalRound;
        const index = ids.indexOf(round.subjectId);
        if (cycle) assert.equal(index, 0);
        const voters = [0, 1, 2].filter((i) => i !== index);
        const correct = stories[index][manual ? 2 : 0];
        const wrong = stories[index][1];
        const subject = phones[index];
        const first = phones[voters[0]],
          second = phones[voters[1]];
        const choose = (p, text) => p.getByRole("button").filter({ hasText: text }).click();
        await subject.getByText(/all eyes on you/i).waitFor();
        if (!turn && !cycle) {
          await tv.getByText(correct, { exact: true }).waitFor();
          await tv.waitForTimeout(650);
          await shot(tv, "voting");
          await shot(first, "vote");
          await shot(subject, "subject");
          assert.equal(await first.getByRole("timer").count(), manual ? 0 : 1);
          assert.equal(await tv.getByRole("timer").count(), manual ? 0 : 1);
        }
        if (!cycle) {
          await choose(first, turn === 1 ? wrong : correct);
          if (!turn) {
            await first.reload();
            await first.getByText(/vote locked/i).waitFor();
            await shot(first, "locked");
          }
          await choose(second, turn === 2 ? correct : wrong);
          if (turn !== 1) totals[voters[0]] += 100;
          if (turn === 2) totals[voters[1]] += 100;
          totals[index] += [50, 100, 0][turn];
        } else if (manual) await button(host, /reveal now/i).click();
        const revealed = await wait("REVEAL");
        const result = revealed.session.payload.ttalReveal;
        if (!turn && !cycle) await first.getByText(/you caught/i).waitFor();
        if (turn === 1) await first.getByText(/fooled! You picked/i).waitFor();
        assert.equal(result.subjectPoints, cycle ? 0 : [50, 100, 0][turn]);
        assert.equal(result.oddStatementId, round.statements.find((s) => s.text === correct).id);
        assert.deepEqual(
          ids.map((id) => revealed.scores.find((p) => p.playerId === id).score),
          totals,
        );
        await subject
          .getByText(cycle ? /no votes/i : turn === 2 ? /saw right through/i : /you fooled/i)
          .waitFor();
        if (!turn) {
          await tv.getByText(/was the (lie|truth)/i).waitFor();
          await Promise.all([
            shot(tv, cycle ? "empty" : "reveal"),
            shot(first, cycle ? "empty-phone" : "result"),
          ]);
        }
        if (turn === 1) await shot(first, "fooled");
        if (manual) await button(host, cycle ? /final results/i : /show scoreboard/i).click();
        if (!cycle) {
          await wait("SCOREBOARD", turn);
          if (!turn) await shot(host, "scores");
          if (manual) await button(host, turn === 2 ? /next round/i : /next player/i).click();
        }
        console.log("PASS", mode, cycle + 1, turn + 1, totals);
      }
    }
    const end = await wait("GAME_OVER");
    assert.deepEqual(
      ids.map((id) => end.session.payload.finalStandings.find((p) => p.playerId === id).score),
      totals,
    );
    await tv.waitForTimeout(1600);
    await shot(tv, "podium");
    await shot(host, "final");
    if (!manual) assert.equal(lines.filter((x) => x === "ttal_statement_read").length, 12);
    assert.deepEqual(errors, []);
  } catch (e) {
    for (const [i, p] of [tv, ...phones].entries()) {
      console.log(i, (await p.locator("body").innerText()).slice(-280));
      await shot(p, "failure" + i);
    }
    throw e;
  }
}

export async function ttalLarge({ browser, cookies, base, output, admin, state, action, room }) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addCookies([...cookies.values()]);
  const tv = await ctx.newPage();
  const sid = (await state()).session.id;
  const group = await Promise.all(
    Array.from({ length: 50 }, async (_, i) => {
      const { data, error } = await admin.rpc("join_lobby", { sid, nickname: "Guest" + i, avatar: "alien" });
      assert.ifError(error);
      return data.playerId;
    }),
  );
  await tv.goto(base + "/screen/" + room.code);
  const start = tv.getByRole("button", { name: /start the show/i });
  await tv.getByRole("button", { name: /make Guest0 the host/i }).click();
  await start.click({ trial: true });
  const shot = async (label) => {
    await tv.waitForTimeout(1300);
    await tv.screenshot({ path: join(output, "large-" + label + ".png") });
    const height = await tv.evaluate(() => document.documentElement.scrollHeight);
    console.log(label, height);
    assert.ok(height <= 768, "TV overflow at " + label);
  };
  await shot("lobby");
  await start.click();
  await tv.getByText(/0 of 50 ready/i).waitFor();
  await shot("writing");
  async function send(players, inputs) {
    const expected_phase = (await state()).session.phaseId;
    await Promise.all(
      players.map(async (participant, i) => {
        const { error } = await admin.rpc("ttal_turn", { sid, expected_phase, participant, ...inputs(i) });
        assert.ifError(error);
      }),
    );
  }
  const lines = [
    "W".repeat(140),
    "I skied across the ice and followed a polar bear ".repeat(3).slice(0, 140),
    "I was a world champion in competitive cheese rolling ".repeat(3).slice(0, 140),
  ];
  await send(group, () => ({ lines }));
  const round = (await state()).session.payload.ttalRound;
  await tv.getByText(lines[0], { exact: true }).waitFor();
  await shot("voting");
  const voters = group.filter((id) => id !== round.subjectId);
  await send(voters, (i) => ({ ballot: round.statements.find((s) => s.text === lines[i % 3]).id }));
  const result = await state();
  assert.equal(result.session.payload.ttalReveal.votes.length, 49);
  assert.equal(result.scores.filter((p) => p.score === 100).length, 16);
  assert.equal(result.scores.find((p) => p.playerId === round.subjectId).score, 1650);
  await tv.getByText(/was the lie/i).waitFor();
  await shot("reveal");
  await action("SHOW_SCOREBOARD");
  await tv.getByText("Scoreboard", { exact: true }).waitFor();
  await shot("scores");
  console.log("PASS 50 writers, 49 votes and max length statements");
}
