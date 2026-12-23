async function checkPrivateCardRecall(page) {
  // Full Cast shows the role on its own screen before the card, once per round per tab.
  const passRoleStage = async (p) => {
    const see = p.getByRole("button", { name: /^See my/ });
    await see.or(p.locator(".v2-word, .role-heading.revealed")).first().waitFor();
    if (await see.count()) await see.click();
  };
  const base = new URL(page.url()).origin;
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  const call = async (method, body = {}) => {
    const response = await page.request.post(`${base}/api/${method}`, {
      headers: { "X-Imposter-Dev": "1" },
      data: body,
    });
    const data = await response.json();
    if (!response.ok()) throw Error(data.error);
    return data;
  };
  const host = await call("create", {
    name: "Card check",
    player: "Alex",
    wifi: "Shared Wi-Fi",
  });
  const contexts = [],
    players = [],
    failures = [];
  const watch = (p) => p.on("pageerror", (e) => failures.push(e.message));
  let round = 0;
  const act = async (kind, value = null) => {
    const view = await call("action", {
      session_id: host.session_id,
      action: { id: crypto.randomUUID(), round_id: round, kind, value },
    });
    round = view.round_id;
    return view;
  };
  const reveal = async (p) => {
    await p
      .getByRole("button", { name: "Reveal my role", exact: true })
      .click();
    await passRoleStage(p);
    await p.locator(".secret-word").waitFor();
  };
  const open = async (p) => {
    await p.getByRole("button",{name:"How to play"}).click();
    await p.getByRole("button", { name: "Check my card", exact: true }).click();
    await p
      .getByRole("heading", { name: "For your eyes only", exact: true })
      .waitFor();
    assert(
      (await p.locator(".secret-word").count()) === 0,
      "Opening the card revealed the clue without a tap",
    );
  };
  const close = async (p) => {
    await p.getByRole("button", { name: "Hide & return", exact: true }).click();
  };
  const swipe = async (p, left) => {
    const bounds = await p.locator(".role-meaning-panel").boundingBox();
    const start = bounds.x + bounds.width * (left ? 0.8 : 0.2);
    const end = bounds.x + bounds.width * (left ? 0.2 : 0.8);
    const y = bounds.y + bounds.height * 0.5;
    if (p.context().browser().browserType().name() === "chromium") {
      const cdp = await p.context().newCDPSession(p);
      try {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: start, y }] });
        for (let step = 1; step <= 5; step++) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: start + (end - start) * step / 5, y }],
          });
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } finally {
        await cdp.detach();
      }
    } else {
      await p.mouse.move(start, y);
      await p.mouse.down();
      await p.mouse.move(end, y, { steps: 5 });
      await p.mouse.up();
    }
  };
  try {
    watch(page);
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(base);
    await page
      .getByRole("button", { name: "Host party", exact: true })
      .waitFor();
    await page.evaluate(
      (s) =>
        sessionStorage.setItem(
          "imposter.session.v1",
          JSON.stringify({
            session_id: s.session_id,
            credentials: s.credentials,
          }),
        ),
      host,
    );
    await page.reload();
    await page
      .getByRole("heading", { name: "Card check", exact: true })
      .waitFor();
    players.push({ page, name: "Alex", id: host.credentials.player_id });
    for (const name of ["Mia", "Ben"]) {
      const context = await page
        .context()
        .browser()
        .newContext({
          viewport: {
            width: name === "Mia" ? 360 : 393,
            height: name === "Mia" ? 740 : 852,
          },
          hasTouch: true,
          reducedMotion: name === "Mia" ? "reduce" : "no-preference",
        });
      contexts.push(context);
      const p = await context.newPage();
      watch(p);
      await p.goto(host.credentials.invitation);
      await p
        .getByRole("button", { name: "Continue in browser", exact: true })
        .click();
      await p
        .getByRole("textbox", { name: "Your name", exact: true })
        .fill(name);
      await p.getByRole("button", { name: "Join party", exact: true }).click();
      await p.getByRole("button", { name: "I'm ready", exact: true }).click();
      const saved = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("imposter.web.session.v1")),
      );
      players.push({ page: p, name, id: saved.credentials.player_id });
    }
    await act("start");
    await act("topic_vote", ["food"]);
    for (const g of players.slice(1)) {
      await g.page.getByRole("button", { name: "Food", exact: true }).click();
      await g.page.getByRole("button", { name: "Lock my votes", exact: true }).click();
    }
    // The host deals as soon as the last topic ballot locks.
    await page.locator(".screen-roles").waitFor();
    for (const player of players) {
      const p = player.page;
      await reveal(p);
      player.clue = await p.locator(".secret-word").innerText();
      player.imposter =
        (await p
          .getByRole("heading", { name: "Imposter", exact: true })
          .count()) === 1;
      player.judge =
        (await p
          .getByRole("heading", { name: "Judge", exact: true })
          .count()) === 1;
      await p
        .getByRole("button", { name: "Hide & ready", exact: true })
        .click();
      if (player === players[0]) {
        await p
          .getByRole("heading", { name: "Your secret is safe.", exact: true })
          .waitFor();
        await open(p);
        await reveal(p);
        assert(
          (await p.locator(".secret-word").innerText()) === player.clue,
          "Ready player could not recheck the same clue",
        );
        await close(p);
        await p
          .getByRole("heading", { name: "Your secret is safe.", exact: true })
          .waitFor();
        assert(
          (await call("state", { session_id: host.session_id })).ready_count ===
            1,
          "Rechecking changed role readiness",
        );
      }
    }
    assert(
      players.filter((p) => p.imposter).length === 1,
      "Expected one imposter",
    );
    for (const player of players) {
      const p = player.page;
      await p
        .getByRole("heading", { name: "Who sounds suspicious?", exact: true })
        .waitFor();
      assert(
        (await p.locator(".secret-word").count()) === 0,
        "Public discussion rendered a clue",
      );
      await open(p);
      await reveal(p);
      assert(
        (await p.locator(".secret-word").innerText()) === player.clue,
        "Discussion recall changed the private clue",
      );
      await p.waitForTimeout(500);
      await p.screenshot({
        path: `output/playwright/card-recheck-${player.imposter ? "imposter" : "civilian"}-mobile.png`,
      });
      if (player.imposter) {
        assert(await p.locator(".role-meaning-toggle").count() === 0, "Imposter has a meaning control");
      } else {
        const toggle = p.getByRole("button", { name: "Swipe for meaning", exact: true });
        await toggle.focus();
        await toggle.press("Enter");
        const definition = p.locator(".role-definition");
        await definition.waitFor();
        player.definition = await definition.innerText();
        await p.getByRole("button", { name: "Back to word", exact: true }).click();
        await swipe(p, true);
        await definition.waitFor();
        await swipe(p, false);
        await p.locator(".secret-word").waitFor();
        await toggle.click();
        await definition.waitFor();
        await p.screenshot({ path: "output/playwright/card-word-meaning-mobile.png" });
      }
      await p.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      assert(
        await p.evaluate(() =>
          [...document.querySelectorAll(".v2-word, .v2-role-card, .v2-intel")].every((el) => getComputedStyle(el).visibility === "hidden"),
        ),
        "Backgrounding left the clue visible",
      );
      await reveal(p);
      assert(await p.locator(".role-definition").count() === 0, "Reopening the private card did not reset it to the word");
      await close(p);
      await p
        .getByRole("heading", { name: "Who sounds suspicious?", exact: true })
        .waitFor();
    }
    await players[1].page.screenshot({
      path: "output/playwright/card-recheck-discussion-mobile.png",
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({
      path: "output/playwright/card-recheck-discussion-desktop.png",
    });
    await page.setViewportSize({ width: 393, height: 852 });
    await players[1].page.reload();
    await players[1].page
      .getByRole("heading", { name: "Who sounds suspicious?", exact: true })
      .waitFor();
    await open(players[1].page);
    await reveal(players[1].page);
    assert(
      (await players[1].page.locator(".secret-word").innerText()) ===
        players[1].clue,
      "Reload lost access to the private card",
    );
    await close(players[1].page);
    await act("pause");
    await page
      .getByRole("heading", { name: "A little pause.", exact: true })
      .waitFor();
    await open(page);
    await reveal(page);
    await close(page);
    await page
      .getByRole("button", { name: "Resume round", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Who sounds suspicious?", exact: true })
      .waitFor();
    for (const pl of players.slice(1)) await pl.page.getByRole("button", { name: "Ready to vote", exact: true }).click();
    await act("open_vote");
    // Everyone votes a neighbour, a three-way tie among the counted ballots.
    // The Judge would break it toward the imposter, so run the ring the other
    // way when the Judge sits just before the imposter.
    const n = players.length;
    const at = (i) => players[((i % n) + n) % n];
    const step = players.some((pl, i) => pl.judge && at(i + 1).imposter) ? -1 : 1;
    for (const [i, player] of players.entries()) {
      const p = player.page,
        target = at(i + step);
      await p.locator("button.v2-tag-button").filter({ hasText: target.name }).click();
      await open(p);
      await reveal(p);
      assert(
        (await p.locator(".secret-word").innerText()) === player.clue,
        "Voting recall changed the clue",
      );
      await close(p);
      assert(
        (await p
          .locator("button.v2-tag-button")
          .filter({ hasText: target.name })
          .getAttribute("aria-pressed")) === "true",
        "Card recall cleared the selected vote",
      );
      await p
        .getByRole("button", { name: "Lock my vote", exact: true })
        .click();
      if (i === 0) {
        await p
          .getByRole("heading", { name: "Your vote is locked", exact: true })
          .waitFor();
        await open(p);
        await reveal(p);
        await close(p);
        await p
          .getByRole("heading", { name: "Your vote is locked", exact: true })
          .waitFor();
        // Leave this card open while the other ballots resolve the round. A
        // three-way tie now ends it in an escape instead of a second ballot.
        await open(p);
        await reveal(p);
      }
    }
    await page.locator(".screen-results").waitFor({ timeout: 15000 });
    assert(
      (await call("state", { session_id: host.session_id })).result.escaped,
      "A three-way tie did not give the imposter an escape",
    );
    assert(
      (await page.locator(".secret-word").count()) === 0,
      "Ended round kept the private card open",
    );
    assert(
      (await page
        .getByRole("button", { name: "Check my card", exact: true })
        .count()) === 0,
      "Card recall remained available after results",
    );
    const expectedDefinition = players.find((p) => !p.imposter).definition;
    for (const player of players) {
      // Each phone shows its own result before the room's results.
      await player.page.bringToFront();
      const room = player.page.getByRole("button", { name: "See the room", exact: true });
      await room.or(player.page.getByText("Word meaning", { exact: true })).first().waitFor();
      if (await room.count()) await room.click();
      await player.page.getByText("Word meaning", { exact: true }).click();
      assert(
        (await player.page.locator(".rr details[open]").filter({hasText:"Word meaning"}).evaluate(node=>node.lastChild.textContent.trim())) === expectedDefinition,
        "Results did not show the same definition to every player",
      );
    }
    for (const player of players.slice(1)) {
      const saved = await player.page.evaluate(() =>
        JSON.parse(localStorage.getItem("imposter.web.session.v1")),
      );
      assert(
        !saved.view && !saved.private_role,
        "Private card was persisted in browser storage",
      );
    }
    assert(failures.length === 0, failures.join("; "));
    return {
      passed: true,
      checks: [
        "same reveal screen reused",
        "ready-player recall",
        "civilian word and imposter hint",
        "discussion/voting recall",
        "tie escape ends the round",
        "manual-pause recall",
        "background concealment",
        "reload recovery",
        "selected and locked votes preserved",
        "automatic exit at results",
        "no stored private cards",
        "swipe both directions and keyboard access",
        "private definition resets on concealment",
        "word meaning revealed to everyone in results",
      ],
    };
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await call("close", { session_id: host.session_id }).catch(() => {});
    await page
      .evaluate(() => sessionStorage.removeItem("imposter.session.v1"))
      .catch(() => {});
  }
}
