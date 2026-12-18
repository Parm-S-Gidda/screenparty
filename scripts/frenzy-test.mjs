import assert from "node:assert/strict";
import { join } from "node:path";

// Use the real setup, TV, controller and phones. Only speech is stubbed to
// avoid provider charges and make timing independent of the connection.
export async function frenzy({ browser, admin, user, cookies, base, output, mode }) {
  const manual = mode === "self";
  const { data: pack, error } = await admin
    .from("custom_packs")
    .insert({ host_user_id: user.id, title: "Quiz night" })
    .select("id")
    .single();
  assert.ifError(error);
  const questions = [
    ["How many sides does a pentagon have?", "5"],
    ["What is two thirds of 150?", "100"],
    ["What's the freezing point of water in Fahrenheit?", "32"],
    ["What is the square root of 144?", "12"],
    ["How many planets are in our solar system?", "8"],
  ];
  assert.ifError(
    (
      await admin
        .from("custom_pack_questions")
        .insert(
          questions.map(([question_text, correct_answer]) => ({
            pack_id: pack.id,
            question_text,
            correct_answer,
          })),
        )
    ).error,
  );
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addCookies([...cookies.values()]);
  const tv = await context.newPage();
  const errors = [];
  const phones = await Promise.all(
    ["Ari", "Bea", "Lin"].map(() =>
      browser.newPage({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true }),
    ),
  );
  for (const page of [tv, ...phones]) {
    page.setDefaultTimeout(35000);
    page.on("pageerror", (err) => errors.push(err.message));
  }
  const [a, b, controller] = phones;
  const shot = async (page, label) => {
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(output, mode + "-" + label + ".png") });
  };
  const button = (page, name) => page.getByRole("button", { name });
  const click = (page, name) => button(page, name).click();
  await tv.route("**/host-line", (r) => r.abort());
  try {
    await tv.goto(base + "/host/new?game=buzz_trivia");
    await tv.getByText("15 questions available").first().waitFor();
    await tv.getByRole("radio", { name: /Quiz night/ }).click();
    await tv.getByText("5 questions available").waitFor();
    assert.ok(
      await tv
        .getByRole("radiogroup", { name: "Questions", exact: true })
        .getByRole("radio", { name: "10", exact: true })
        .isDisabled(),
    );
    await tv
      .getByRole("radiogroup", { name: "Questions", exact: true })
      .getByRole("radio", { name: "5", exact: true })
      .click();
    if (!manual) await tv.getByRole("radio", { name: /Virtual Host/ }).click();
    await shot(tv, "setup");
    await click(tv, /^Start game$/i);
    await tv.waitForURL("**/screen/*", { timeout: 25000 });
    const code = tv.url().split("/").pop();
    const state = async () => (await context.request.get(base + "/api/rooms/" + code + "/state")).json();
    async function wait(stage, q) {
      let s;
      for (let i = 0; i < 85; i++) {
        s = await state();
        if (s.session?.state === stage && s.session.questionIndex === q) return s;
        await tv.waitForTimeout(500);
      }
      throw Error(`Expected ${stage} q${q}, got ${s.session?.state} q${s.session?.questionIndex}`);
    }
    await Promise.all(
      phones.map(async (page, i) => {
        await page.goto(base + "/join?code=" + code);
        await page.locator("#player-name").fill(["Ari", "Bea", "Lin"][i]);
        await click(page, ["Alien", "Knight", "Wizard"][i]);
        await click(page, /let.s go/i);
        await page.waitForURL("**/play/" + code);
      }),
    );
    if (manual) await click(tv, /Make Lin the host/i);
    if (manual) await button(tv, /start the show/i).click({ trial: true });
    await shot(tv, "lobby");
    await click(tv, /start the show/i);
    await click(tv, /skip tutorial/i);
    for (let i = 0; i < 5; i++) {
      if (manual) {
        await wait("QUESTION_PREVIEW", i);
        await click(controller, /display question/i);
      }
      const s = await wait("BUZZ_OPEN", i);
      const answer = questions.find(([text]) => text === s.session.payload.question.text)[1];
      console.log(mode, "question", i + 1);
      if (i === 0) {
        await tv.getByText("Buzz in now!").waitFor();
        await shot(tv, "open");
        await shot(a, "buzz");
      }
      assert.equal(s.players.length, manual ? 2 : 3);
      assert.equal(s.session.payload.answer, undefined);
      // the TV has no Skip button: the host's phone reveals, the virtual clock runs out
      if (i === 3) {
        if (manual) await click(controller, /nobody knows/i);
      } else {
        await click(a, /^Buzz$/i);
        await wait("PLAYER_BUZZED", i);
        if (i === 1 || i === 2) await click(b, /^Buzz$/i);
        if (i === 2 && !manual) {
          await b.getByText("You buzzed", { exact: true }).waitFor();
          await click(controller, /^Buzz$/i);
          await controller.getByText("You buzzed", { exact: true }).waitFor();
        }
        async function respond(page, name, right) {
          if (manual) {
            await controller.getByText(name + " is answering", { exact: true }).waitFor();
            if (i === 1) await shot(controller, "judge");
            await click(controller, right ? /^Correct$/i : /^Wrong$/i);
          } else {
            await page.locator('input[placeholder="your answer…"]').fill(right ? answer : "-100000");
            if (i === 1) {
              await page.getByRole("timer").waitFor();
              await page
                .getByText(page === a ? /100 pts/ : /75 pts/)
                .first()
                .waitFor();
              await shot(page, page === a ? "answer" : "steal");
            }
            await click(page, /send it/i);
          }
        }
        if (i === 1) {
          await b.getByText("You buzzed", { exact: true }).waitFor();
          await shot(b, "queue");
          await tv.getByText(/Ari buzzed in/i).waitFor();
          await tv.waitForTimeout(1700);
          await shot(tv, "turn");
        }
        await respond(a, "Ari", i === 0 || i === 4);
        if (i === 1 || i === 2) await respond(b, "Bea", i === 1);
      }

      if (i === 2 && !manual) {
        await controller.locator("input").fill("-100000");
        await click(controller, /send it/i);
      }
      const reveal = await wait("SHOW_ANSWER", i);
      const deltas = [[100], [-100, 75], manual ? [0, -75] : [0, -75, 0], [], [100]];
      assert.deepEqual(
        (reveal.session.payload.results ?? []).map((x) => x.points),
        deltas[i],
      );
      if (i === 1) {
        await tv.getByText("the answer", { exact: true }).waitFor();
        await tv.waitForTimeout(1600);
        await Promise.all([shot(tv, "reveal"), shot(a, "miss")]);
      }
      assert.equal(reveal.session.payload.answer.text, answer);
      if (i < 4) {
        await wait("SCOREBOARD", i);
        if (i === 1) {
          await tv.waitForTimeout(900);
          await shot(tv, "scores");
        }
      }
    }
    const final = await wait("GAME_OVER", 4);
    await tv.waitForTimeout(2000);
    await shot(tv, "podium");
    await shot(a, "final");
    console.log(
      mode,
      final.session.payload.finalStandings.map((x) => [x.username, x.score]),
    );
    assert.deepEqual(
      final.session.payload.finalStandings.map((x) => [x.username, x.score]).sort(),
      manual
        ? [
            ["Ari", 100],
            ["Bea", 0],
          ]
        : [
            ["Ari", 100],
            ["Bea", 0],
            ["Lin", 0],
          ],
    );
    await click(tv, /review answers/i);
    const review = tv.getByRole("dialog");
    await review.getByText("No answer judged").waitFor();
    assert.equal(await review.locator("section").count(), 5);
    if (!manual)
      await review
        .getByText(/-100000/)
        .first()
        .waitFor();
    await shot(tv, "review");
    await click(tv, /^Close$/);
    assert.deepEqual(errors, []);
    console.log("PASS", mode, "setup to podium");
  } catch (e) {
    await shot(tv, "failure");
    console.log((await tv.locator("body").innerText()).slice(-350));
    throw e;
  }
}
