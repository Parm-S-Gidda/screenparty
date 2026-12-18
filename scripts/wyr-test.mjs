import assert from "node:assert/strict";
import { join } from "node:path";

export async function playWyr({ browser, cookies, base, output, mode }) {
  const manual = mode === "self";
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addCookies([...cookies.values()]);
  const tv = await context.newPage();
  const names = ["Ari", "Bea", "Cam"];
  const phones = await Promise.all(
    names.map(() =>
      browser.newPage({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true }),
    ),
  );
  const [ari, bea, cam] = phones;
  const errors = [];
  for (const page of [tv, ...phones]) {
    page.setDefaultTimeout(30000);
    page.on("pageerror", (err) => errors.push(err.message));
  }
  const shot = async (page, label, delay = 600) => {
    await page.waitForTimeout(delay);
    await page.screenshot({ path: join(output, mode + "-" + label + ".png") });
  };
  const button = (page, name) => page.getByRole("button", { name });
  const click = (page, name) => button(page, name).click();
  // No provider calls. Check the caption path as well as missing speech.
  await tv.route("**/host-line", (r) =>
    r.request().postDataJSON().moment === "wyr_question_intro"
      ? r.fulfill({ json: { text: "Two picks. One prediction.", audioUrl: null } })
      : r.abort(),
  );
  try {
    await tv.goto(base + "/host/new?game=wyr");
    if (!manual) await tv.getByRole("radio", { name: /Virtual Host/ }).click();
    await tv
      .getByRole("radiogroup", { name: "Rounds", exact: true })
      .getByRole("radio", { name: "5", exact: true })
      .click();
    await shot(tv, "setup");
    await click(tv, /^Start game$/i);
    await tv.waitForURL("**/screen/*");
    const code = tv.url().split("/").pop();
    const state = async () => (await context.request.get(base + "/api/rooms/" + code + "/state")).json();
    async function wait(stage, q) {
      let s;
      for (let i = 0; i < 100; i++) {
        s = await state();
        if (
          s.session?.state === stage &&
          s.session.questionIndex === q &&
          (stage !== "REVEAL" || s.session.payload.wyrReveal)
        )
          return s;
        await tv.waitForTimeout(400);
      }
      throw Error("Expected " + stage + " got " + s.session?.state + " in round " + s.session?.questionIndex);
    }
    await Promise.all(
      phones.map(async (page, i) => {
        await page.goto(base + "/join?code=" + code);
        await page.locator("#player-name").fill(names[i]);
        await click(page, ["Alien", "Knight", "Wizard"][i]);
        await click(page, /let.s go/i);
        await page.waitForURL("**/play/" + code);
      }),
    );
    await button(tv, /start the show/i).click({ trial: true });
    await shot(tv, "lobby");
    await click(tv, /start the show/i);
    await click(tv, /skip tutorial/i);
    const votes = [[], ["aa", "bb"], [], ["ba", "ba", "ba"], ["bb", "ba", "bb"]];
    const totals = [
      [0, 100, 100],
      [0, 100, 100],
      [0, 100, 100],
      [0, 100, 100],
      [100, 100, 200],
    ];
    for (let i = 0; i < 5; i++) {
      const s = await wait("WYR_CHOOSING", i);
      console.log(mode, "round", i + 1);
      const round = s.session.payload.wyrRound;
      const pick = (phone, side, index) =>
        phone
          .getByText(side === "a" ? round.optionA : round.optionB, { exact: true })
          .nth(index)
          .click();
      async function vote(page, pair, show) {
        await pick(page, pair[0], 0);
        if (show) assert.ok(await button(page, /lock it in/i).isDisabled());
        await pick(page, pair[1], 1);
        if (show) await shot(page, "picks");
        await click(page, /lock it in/i);
      }
      if (i === 0) {
        await tv.getByText(round.optionA, { exact: true }).first().waitFor();
        await shot(tv, "dilemma");
        if (!manual) await ari.getByRole("timer").waitFor();
        await vote(ari, "ab", true);
        await ari.getByText("Locked in!", { exact: true }).waitFor();
        await ari.reload();
        await ari.getByText("Locked in!", { exact: true }).waitFor();
        await ari.getByText("Your prediction", { exact: true }).waitFor();
        await ari.getByText(round.optionA, { exact: true }).waitFor();
        await ari.getByText(round.optionB, { exact: true }).waitFor();
        await shot(ari, "locked");
        await tv.getByText(/Waiting for/).waitFor();
        await shot(tv, "waiting");
        assert.equal((await state()).session.payload.wyrReveal, undefined);
        await Promise.all([vote(bea, "aa"), vote(cam, "ba")]);
      } else {
        await Promise.all(votes[i].map((pair, n) => vote(phones[n], pair)));
      }
      if (i === 1 || i === 2) {
        if (i === 1) await bea.getByText("Locked in!", { exact: true }).waitFor();
        if (manual) await click(tv, /reveal now/i);
      }
      const reveal = await wait("REVEAL", i);
      const result = reveal.session.payload.wyrReveal;
      assert.deepEqual(
        [result.countA, result.countB],
        [
          [2, 1],
          [1, 1],
          [0, 0],
          [0, 3],
          [0, 3],
        ][i],
      );
      assert.deepEqual(
        names.map(
          (name) =>
            reveal.scores.find((p) => p.playerId === reveal.players.find((x) => x.username === name).id)
              .score,
        ),
        totals[i],
      );
      if (i <= 2) {
        const label = ["reveal", "tie", "empty"][i];
        await cam.getByText(["You called it!", "You sat out", "No votes"][i], { exact: true }).waitFor();
        if (i === 1) await ari.getByText("It’s a tie!", { exact: true }).waitFor();
        await Promise.all([shot(tv, label, 1900), shot(cam, label + "-phone", 1150)]);
      }
      if (i === 3) await ari.getByText("Missed the call", { exact: true }).waitFor();
      if (manual) await click(tv, i === 4 ? /final results/i : /show scoreboard/i);
      if (i !== 4) {
        await wait("SCOREBOARD", i);
        if (i === 0) await shot(tv, "scores", 950);
        if (manual) await click(tv, /next round/i);
      }
    }
    const final = await wait("GAME_OVER", 4);
    assert.equal(final.session.payload.finalStandings.find((p) => p.username === "Cam").score, 200);
    await tv.getByText("Cam", { exact: true }).first().waitFor();
    await shot(tv, "podium", 2000);
    await shot(cam, "final");
    assert.deepEqual(errors, []);
    console.log("PASS", mode, "setup to podium");
  } catch (e) {
    await shot(tv, "failure");
    await shot(cam, "failure-phone");
    console.log((await tv.locator("body").innerText()).slice(-350));
    throw e;
  }
}
