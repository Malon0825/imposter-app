async function smokeGame(page) {
  // Full Cast shows the role on its own screen before the card, once per round per tab.
  const passRoleStage = async (p) => {
    const see = p.getByRole("button", { name: /^See my/ });
    await see.or(p.locator(".v2-word, .role-heading.revealed")).first().waitFor();
    if (await see.count()) await see.click();
  };
  const base = new URL(page.url()).origin;
  const names = ["Alex", "Sam", "Mia", "Ben"];
  for (const old of page.context().pages())
    if (old !== page && old.url().startsWith(base)) await old.close();
  await page.goto(base);
  await page.evaluate(async () => {
    const saved = JSON.parse(
      sessionStorage.getItem("imposter.session.v1") || "null",
    );
    if (saved) {
      try {
        const post = async (m, b) => {
          const r = await fetch("/api/" + m, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Imposter-Dev": "1",
            },
            body: JSON.stringify(b),
          });
          return r.json();
        };
        const v = await post("state", { session_id: saved.session_id });
        await post("action", {
          session_id: saved.session_id,
          action: {
            id: crypto.randomUUID(),
            round_id: v.round_id,
            kind: "end",
            value: null,
          },
        });
        await post("close", { session_id: saved.session_id });
      } catch {}
      sessionStorage.removeItem("imposter.session.v1");
    }
  });
  await page.reload();
  await page.getByRole("button", { name: "Host party", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Your name", exact: true })
    .fill("Alex");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Create party", exact: true }).click();
  await page
    .getByRole("heading", { name: "Friday night", exact: true })
    .waitFor();
  const invitation = await page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("imposter.session.v1")).credentials
        .invitation,
  );
  const pages = [page];
  for (const name of names.slice(1)) {
    const p = await page.context().newPage();
    await p.setViewportSize({ width: 430, height: 880 });
    await p.goto(base);
    await p.getByRole("button", { name: "Join party", exact: true }).click();
    await p
      .getByRole("button", { name: "Enter invitation instead", exact: true })
      .click();
    await p
      .getByRole("textbox", { name: "Party invitation", exact: true })
      .fill(invitation);
    await p.getByRole("button", { name: "Continue", exact: true }).click();
    await p
      .getByRole("button", { name: "Check connection", exact: true })
      .click();
    await p.getByRole("button", { name: "Join party", exact: true }).click();
    await p.getByRole("textbox", { name: "Your name", exact: true }).fill(name);
    await p.getByRole("button", { name: "Join party", exact: true }).click();
    await p.getByRole("button", { name: "I'm ready", exact: true }).click();
    pages.push(p);
  }
  await page
    .getByRole("button", { name: "Start the session", exact: true })
    .waitFor({ state: "visible" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/lobby.png" });
  await page.getByRole("button",{name:"Settings"}).click();
  await page
    .getByRole("button", { name: "Topics", exact: true })
    .click();
  await page.getByRole("heading", { name: "Available topics" }).waitFor();
  if ((await page.locator(".topic-tile").count()) !== 23)
    throw Error("Missing topic packs");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/topics.png" });
  await page.getByRole("button", { name: "Go back", exact: true }).click();
  const readRoles = async (round) => {
    if (round === 1)
      await page.getByRole("button", { name: "Start the session", exact: true }).click();
    for (const p of pages) {
      await p
        .getByRole("heading", { name: "Pick your topics", exact: true })
        .waitFor();
      await p.getByRole("button", { name: "Food", exact: true }).click();
      await p
        .getByRole("button", { name: "Lock my votes", exact: true })
        .click();
    }
    let imp = -1;
    const civilian = [];
    roles = [];
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      await p
        .getByRole("button", { name: "Reveal my role", exact: true })
        .click();
      await passRoleStage(p);
      roles[i] = (await p.locator(".v2-role-name").textContent()).trim();
      if (
        await p
          .getByRole("heading", { name: "Imposter", exact: true })
          .count()
      )
        imp = i;
      else civilian.push(await p.locator(".secret-word").innerText());
      if (round === 1) {
        await p.waitForTimeout(1200);
        await p.screenshot({ path: `output/playwright/role-${i}.png` });
      }
    }
    if (imp < 0 || civilian.some((w) => w !== civilian[0]))
      throw Error("Incorrect role distribution");
    for (const p of pages)
      await p
        .getByRole("button", { name: "Hide & ready", exact: true })
        .click();
    await page
      .getByRole("heading", { name: "Who sounds suspicious?" })
      .waitFor();
    return imp;
  };
  const finishPunishment = async (capture) => {
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      await p
        .getByRole("button", { name: "Report a rule violation", exact: true })
        .waitFor();
      // Leaving the sheet unopened counts as no report.
      if (!capture || i === 0) continue;
      await p
        .getByRole("button", { name: "Report a rule violation", exact: true })
        .click();
      await p.getByRole("checkbox", { name: names[0] }).click();
      if (i === 1) {
        await p.getByRole("checkbox", { name: names[2] }).click();
        await p.screenshot({ path: "output/playwright/reports-selected.png" });
      }
      await p.getByRole("button", { name: "Submit report", exact: true }).click();
      if (i === 1) {
        await p.getByText("Report submitted.", { exact: true }).waitFor();
        await p.reload();
        await seeTheRoom(p);
        await p.getByText("Report submitted.", { exact: true }).waitFor();
        await p.screenshot({ path: "output/playwright/reports-submitted.png" });
      }
    }
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    for (let turn = 0; turn < 5; turn++) {
      await page.waitForTimeout(850);
      if (
        await page
          .getByRole("heading", { name: "Standings", exact: true })
          .count()
      )
        return;
      let actor;
      for (const p of pages)
        if (await p.getByRole("button", { name: "Drink", exact: true }).count())
          actor = p;
      for (let retry = 0; !actor && retry < 16; retry++) {
        await page.waitForTimeout(500);
        if (
          await page
            .getByRole("heading", { name: "Standings", exact: true })
            .count()
        )
          return;
        for (const p of pages)
          if (
            await p.getByRole("button", { name: "Drink", exact: true }).count()
          )
            actor = p;
      }
      if (!actor) throw Error("No active punishment recipient");
      await actor
        .getByRole("button", {
          name: turn === 0 ? "Dare" : "Drink",
          exact: true,
        })
        .click();
      await actor.getByRole("button", { name: "Done", exact: true }).waitFor();
      if (capture) {
        await actor.waitForTimeout(1200);
        await actor.screenshot({
          path: `output/playwright/punishment-${turn}.png`,
        });
      }
      if (turn === 0) {
        const text = (await actor.locator(".v2-turn").innerText()).replace(
          /\s+/g,
          " ",
        );
        if (!text.includes(" gives ") || !text.includes(" a dare."))
          throw Error("Missing dare giver");
        if (await actor.locator("textarea").count())
          throw Error("App should not collect dare content");
      }
      await actor.getByRole("button", { name: "Done", exact: true }).click();
    }
    throw Error("Punishment did not finish");
  };
  let roles = [];
  // The host's own view of the settled round: what every row should show.
  const hostState = () =>
    page.evaluate(async () => {
      const saved = JSON.parse(sessionStorage.getItem("imposter.session.v1"));
      const r = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Imposter-Dev": "1" },
        body: JSON.stringify({ session_id: saved.session_id }),
      });
      return r.json();
    });
  // Each phone shows its own result first; the room's list follows.
  const seeTheRoom = async (p) => {
    // A background tab polls slowly; bring it up so the reveal arrives in time.
    await p.bringToFront();
    const see = p.getByRole("button", { name: "See the room", exact: true });
    await see.or(p.locator(".everyone-results")).first().waitFor({ timeout: 15000 });
    if (await see.count()) await see.click();
    await p.locator(".everyone-results").waitFor({ timeout: 15000 });
  };
  const imp = await readRoles(1);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/discussion.png" });
  for (const p of pages.slice(1)) await p.getByRole("button", { name: "Ready to vote", exact: true }).click();
  await page.getByRole("button", { name: "Open the vote", exact: true }).click();
  const wrong = (imp + 1) % 4,
    correct = (imp + 2) % 4,
    other = (imp + 3) % 4;
  const votes = [];
  votes[imp] = wrong;
  votes[wrong] = other;
  votes[correct] = imp;
  votes[other] = wrong;
  for (let i = 0; i < 4; i++) {
    const p = pages[i];
    await p.locator("button.v2-seat-box").filter({ hasText: names[votes[i]] }).click();
    if (i === 0) {
      await p.waitForTimeout(1200);
      await p.screenshot({ path: "output/playwright/ballot.png" });
    }
    await p.getByRole("button", { name: "Lock my vote", exact: true }).click();
    if (i === 0) {
      await p.waitForTimeout(1200);
      await p.screenshot({ path: "output/playwright/vote-locked.png" });
    }
  }
  await seeTheRoom(page);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/results.png" });
  // Points per role are covered by the Rust tests; here every phone must show
  // exactly what the host settled.
  const settled = await hostState();
  for (let i = 0; i < 4; i++) {
    await seeTheRoom(pages[i]);
    const id = settled.players.find((pl) => pl.name === names[i]).id;
    const delta = settled.result.outcomes.find((o) => o.player_id === id).delta;
    const text = (await pages[i].locator(".round-score-person.is-me .round-score-delta > span:last-child").innerText()).trim();
    const expected = delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : "0";
    if (text !== expected)
      throw Error(`Wrong points for ${names[i]} (${roles[i]}): ${text}, host says ${delta}`);
  }
  await finishPunishment(true);
  await page
    .getByRole("heading", { name: "Standings", exact: true })
    .waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/rankings.png" });
  await page.getByRole("button", { name: "Next round", exact: true }).click();
  const imp2 = await readRoles(2);
  for (const p of pages.slice(1)) await p.getByRole("button", { name: "Ready to vote", exact: true }).click();
  await page.getByRole("button", { name: "Open the vote", exact: true }).click();
  // Three counted ballots on three different suspects is the 1-1-1 tie: the
  // imposter's ballot is discarded, nobody is accused, and the imposter escapes.
  // The Judge goes first so their ballot misses the imposter and cannot break it.
  const civilians = [0, 1, 2, 3]
    .filter((i) => i !== imp2)
    .sort((a, b) => (roles[b] === "JUDGE") - (roles[a] === "JUDGE"));
  const tie = [];
  tie[civilians[0]] = civilians[1];
  tie[civilians[1]] = civilians[2];
  tie[civilians[2]] = imp2;
  tie[imp2] = civilians[0];
  for (let i = 0; i < 4; i++) {
    const p = pages[i];
    await p.locator("button.v2-seat-box").filter({ hasText: names[tie[i]] }).click();
    await p.getByRole("button", { name: "Lock my vote", exact: true }).click();
  }
  // The deduction lands on the reported player's own result, before the room.
  const deduction = (p) => p.locator(".v2-personal").getByText(/^Report deduction/);
  await deduction(page).waitFor({ timeout: 15000 });
  const reportResult = await hostState();
  const reported = reportResult.result.outcomes.find((row) => row.player_id === reportResult.my_id).score_recap;
  const reportLine = reported.lines.find((line) => line.kind === "report");
  if (reportResult.result.report_round !== 1 || reportLine?.points !== -reportResult.result.report_penalty ||
      reported.before + reported.lines.reduce((total, line) => total + line.points, 0) !== reported.after)
    throw Error("The round-one report did not reconcile to the second round’s Standings total");
  await page.screenshot({ path: "output/playwright/report-deduction.png" });
  for (let i = 1; i < 4; i++) {
    await pages[i].bringToFront();
    await pages[i].locator(".v2-personal, .everyone-results").first().waitFor({ timeout: 15000 });
    if (await deduction(pages[i]).count())
      throw Error("A player below the report majority received a deduction");
  }
  for (const p of pages) await seeTheRoom(p);
  await page
    .getByText("No one was accused.", { exact: true })
    .first()
    .waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/tie-escape.png" });
  await finishPunishment(false);
  await page.getByRole("button", { name: "End party", exact: true }).click();
  await page
    .getByRole("dialog").filter({hasText:"End this party?"})
    .getByRole("button", { name: "End party", exact: true })
    .click();
  for (const p of pages)
    await p
      .getByRole("heading", { name: "That’s a wrap.", exact: true })
      .waitFor();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "output/playwright/final-rankings.png" });
  await page.getByRole("button", { name: "Back to home", exact: true }).click();
  await pages[1].waitForTimeout(1300);
  if (
    !(await pages[1]
      .getByRole("heading", { name: "That’s a wrap.", exact: true })
      .count())
  )
    throw Error("Final rankings disappeared after host left");
  return {
    passed: true,
    players: 4,
    rounds: 2,
    checks: [
      "host/join UI",
      "23 topic packs",
      "private roles/hints",
      "secret ballots",
      "individual scoring",
      "optional multi-player reports and skips",
      "report submission survives reload",
      "majority penalty after following round scoring",
      "named human dare giver",
      "Drink turn",
      "cumulative rankings",
      "tied vote escape",
      "replay",
      "host ending",
      "final score retention",
    ],
  };
}
