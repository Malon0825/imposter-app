// The website's app tour (docs/screens), 2.0 table look: drives one 6-player
// round with random rules through scripts/table-driver.js and screenshots each
// screen the site shows, under the site's own file names, at 390x844. Every
// seat is kept polling so nobody shows as disconnected. Power-card screens come
// from a 390x844 run of scripts/power-cards-smoke.js and the setup screens from
// scripts/visual-capture.js; scripts/site-screens.py turns all of them into
// docs/screens/*.webp. Run with the app preview and the bridge:
//   npx --package @playwright/cli playwright-cli -s=site open http://127.0.0.1:1428
//   npx --package @playwright/cli playwright-cli -s=site run-code --filename=scripts/site-capture.js
async function siteCapture(page) {
  const OUT = "output/playwright/site";
  const origin = new URL(page.url()).origin;
  const browser = page.context().browser();
  const shots = [];
  const errors = [];
  await page.goto(origin);
  await page.evaluate(async () => { window.D = await import("/scripts/table-driver.js"); });
  const D = (fn, ...args) => page.evaluate(([fn, args]) => window.D[fn](...args), [fn, args]);
  const wait = (ms) => page.waitForTimeout(ms);
  const phaseIs = async (want, tries = 60) => {
    for (let t = 0; t < tries; t++) {
      if ((await D("state", 0)).phase === want) return true;
      await wait(250);
    }
    return false;
  };

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const phone = await ctx.newPage();
  await phone.goto(origin);
  const show = async (i, settle = 1400) => {
    const { session_id, credentials } = await page.evaluate((i) => window.D.table[i], i);
    await phone.evaluate((s) => {
      localStorage.setItem("imposter.sound", "off");
      sessionStorage.setItem("imposter.session.v1", JSON.stringify(s));
    }, { session_id, credentials });
    await phone.reload();
    for (let t = 0; t < 40; t++) {
      const ready = await phone.evaluate(() => !!document.querySelector(".v2") && !/Finding your party/.test(document.body.innerText)).catch(() => false);
      if (ready) break;
      await phone.waitForTimeout(250);
    }
    await phone.waitForTimeout(settle);
  };
  const shoot = async (name, settle = 500) => {
    await phone.waitForTimeout(settle);
    await phone.evaluate(() => document.fonts.ready);
    const overflow = await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const disconnected = await phone.locator(".player-connection-notice").count();
    await phone.screenshot({ path: `${OUT}/${name}.png` });
    shots.push(name + (overflow ? " (OVERFLOW)" : "") + (disconnected ? " (DISCONNECTED)" : ""));
  };
  const click = async (name, timeout = 6000) => {
    const b = phone.getByRole("button", { name, exact: false }).first();
    await b.waitFor({ timeout });
    await b.click();
    await phone.waitForTimeout(1000);
  };
  const step = async (label, fn) => {
    try { await fn(); } catch (e) { errors.push(`${label}: ${e.message.split("\n")[0]}`); }
  };

  try {
    await D("create", 6, { cards: false, name: "Friday night" });
    await D("keepAlive", 800);
    await wait(1500);
    // The players list is in seat order, not table order: name each seat from its own view.
    const nameOf = async (i) => { const v = await D("state", i); return v.players.find((p) => p.id === v.my_id).name; };
    await D("act", 0, "random_rules", true);
    await step("lobby", async () => { await show(0); await shoot("cast-lobby"); });
    await step("guest lobby", async () => { await show(1); await shoot("08-guest-lobby"); });

    // Random rules: the rule card, shown before the topic vote.
    // The phone is already open, so the rule card is caught once it has turned.
    await step("rule", async () => {
      await show(1, 300);
      await D("act", 0, "start");
      await shoot("rule-revealed", 2200);
    });

    await step("topic vote", async () => {
      await phaseIs("topic_voting");
      const v = await D("state", 1);
      const catalog = await page.evaluate(() => fetch("/api/catalog", { method: "POST", headers: { "Content-Type": "application/json", "X-Imposter-Dev": "1" }, body: "{}" }).then((r) => r.json()));
      const topic = catalog.find((c) => c.id === v.topic_vote.available_topics[0]).name;
      await show(1);
      await phone.getByRole("button", { name: topic }).first().click();
      await shoot("round-topic-vote", 800);
    });

    await D("to", "roles");
    const cast = await D("roles");
    const roleOf = async (i) => {
      const v = await D("state", i);
      return v.private_role?.role ?? (v.private_role?.imposter ? "imposter" : "civilian");
    };
    const seats = [];
    for (let i = 0; i < 6; i++) seats.push({ i, role: await roleOf(i) });
    const seat = (role) => seats.find((s) => s.role === role)?.i ?? 0;
    for (const { i, role } of seats) {
      await step(`role ${role}`, async () => {
        await show(i);
        if (i === seat("judge")) await shoot("round-concealed");
        await click("Reveal my role");
        await shoot(`cast-${role}`, 900);
        if (role === "imposter" || role === "detective") {
          await phone.getByRole("button", { name: /^See my/ }).first().click();
          await shoot(`round-${role}-card`, 1100);
        }
      });
    }
    void cast;

    await D("to", "discussion");
    await step("clue board", async () => {
      await show(0);
      await click("Clue board");
      await shoot("round-clue-board", 700);
    });
    await step("settings", async () => {
      await show(0);
      await click("Settings");
      await shoot("round-settings", 700);
    });

    await step("paused", async () => {
      await D("act", 0, "pause");
      await show(1);
      await shoot("round-paused", 600);
      await D("act", 0, "resume");
    });

    // Round 1 has no points to bet; give the table a few so the ballot shows a bet.
    await D("dev", { scores: { 0: 4, 1: 3, 2: 5, 3: 2, 4: 3, 5: 1 } }).catch((e) => errors.push(`scores: ${e.message}`));
    await D("to", "voting");
    const imposter = seat("imposter");
    const judge = seat("judge");
    await step("ballot", async () => {
      await show(judge);
      await phone.locator("button.v2-tag-button").filter({ hasText: await nameOf(imposter) }).first().click();
      await phone.getByRole("radio", { name: "1", exact: true }).click({ timeout: 4000 }).catch(() => errors.push("ballot: no bet chip"));
      await shoot("round-ballot", 600);
    });

    await D("voteAll", "catch", 1);
    await D("to", "results");
    await step("results", async () => {
      await show(judge);
      await shoot("round-your-result", 600);
      await click("See the room");
      await shoot("round-the-room", 800);
    });

    // Drink or Dare: the loser chooses, the room watches, a friend sets the dare.
    await step("drink or dare", async () => {
      await D("to", "punishment");
      const v = await D("state", 0);
      const ids = await D("ids");
      const loser = ids.indexOf(v.punishment.player_id);
      const watcher = [0, 1, 2, 3, 4, 5].find((i) => i !== loser);
      await show(loser);
      await shoot("17-choose", 900);
      await show(watcher);
      await shoot("turn-loser", 700);
      await D("act", loser, "choice", "dare");
      const after = await D("state", 0);
      const giver = ids.indexOf(after.punishment.giver_id);
      await show(giver);
      await click("Need an idea?");
      await shoot("turn-dare-giver", 600);
      await show(0);
      await click("Standings");
      await shoot("turn-standings", 800);
    });
  } catch (e) {
    errors.push(`aborted: ${e.message.split("\n")[0]}`);
  } finally {
    await D("act", 0, "end").catch(() => {});
    await ctx.close();
  }
  return { shots, errors };
}
