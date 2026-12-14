async function smokeBrowserGuests(page) {
  const modern = new URL(page.url()).searchParams.get("ui") === "v2";
  // Full Cast shows the role on its own screen before the card, once per round per tab.
  const passRoleStage = async (p) => {
    const see = p.getByRole("button", { name: /^See my/ });
    await see.or(p.locator(modern ? ".v2-word" : ".role-heading.revealed")).first().waitFor();
    if (await see.count()) await see.click();
  };
  const lobby = (p) => modern
    ? p.locator(".v2-topbar-label").filter({ hasText: /^Offline friends · / })
    : p.getByRole("heading", { name: "Offline friends", exact: true });
  const base = new URL(page.url()).origin;
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  const bridge = async (method, body = {}) => {
    const response = await page.request.post(`${base}/api/${method}`, {
      headers: { "X-Imposter-Dev": "1" },
      data: body,
    });
    const data = await response.json();
    if (!response.ok()) throw Error(data.error);
    return data;
  };
  const host = await bridge("create", {
    name: "Offline friends",
    player: "Alex",
    wifi: "Home Wi-Fi",
  });
  const invitation = host.credentials.invitation;
  assert(
    invitation.startsWith("http://") && invitation.includes("#invite="),
    "Host did not generate a shared QR URL",
  );
  const native = await bridge("join", { invitation, player: "Sam" }); // Real Rust pinned-TLS guest.
  // Download budgets for browser guests (design/v2-3d-v1/BUILD-SPEC.md §7):
  // what the host's phone has to serve each guest over Wi-Fi.
  const MB = 1024 * 1024;
  const BUDGET = { join: 1.5 * MB, lobby: 1.5 * MB, round: 1 * MB };
  const STATIC = new Set(["document", "script", "stylesheet", "image", "font", "media"]);
  const meterDownloads = (context, origin) => {
    const meter = { bytes: 0, pending: new Set() };
    context.on("requestfinished", (request) => {
      const url = new URL(request.url());
      if (url.origin !== origin) return;
      const art = /^\/(art|assets)\//.test(url.pathname);
      if (!STATIC.has(request.resourceType()) && !art) return;
      const sized = request
        .sizes()
        .then((s) => {
          meter.bytes += s.responseBodySize + s.responseHeadersSize;
        })
        .catch(() => {})
        .finally(() => meter.pending.delete(sized));
      meter.pending.add(sized);
    });
    meter.read = async (p) => {
      await p.waitForTimeout(300);
      await Promise.all([...meter.pending]);
      return meter.bytes;
    };
    return meter;
  };
  const downloads = {};
  const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
  let round = 0;
  const act = async (session, kind, value = null) => {
    const v = await bridge("action", {
      session_id: session.session_id,
      action: { id: crypto.randomUUID(), round_id: round, kind, value },
    });
    round = v.round_id;
    return v;
  };
  const waitPhase = async (phase) => {
    for (let tick = 0; tick < 150; tick++) {
      const view = await bridge("state", { session_id: host.session_id });
      if (view.phase === phase) return view;
      await page.waitForTimeout(100);
    }
    throw Error(`The party never reached ${phase}`);
  };
  await act(native, "ready", true);
  const ownedContexts = [];
  let keepNativeAlive = true;
  const nativeHeartbeat = (async () => {
    while (keepNativeAlive) {
      await page.waitForTimeout(1000);
      if (keepNativeAlive)
        await bridge("state", { session_id: native.session_id }).catch(
          () => {},
        );
    }
  })();
  try {
    const browser = page.context().browser();
    const guests = [];
    const failures = [];
    for (const [i, name] of ["Mia", "Ben"].entries()) {
      const context = await browser.newContext({
        viewport: { width: i ? 360 : 393, height: i ? 740 : 852 },
        userAgent: i
          ? "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36"
          : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/18.6 Mobile/15E148 Safari/604.1",
      });
      ownedContexts.push(context);
      const meter = meterDownloads(context, new URL(invitation).origin);
      const sizes = (downloads[name] = {});
      await context.addInitScript(() => {
        Object.defineProperty(crypto, "randomUUID", {
          value: undefined,
          configurable: true,
        });
      });
      let p = await context.newPage();
      p.on("pageerror", (e) => failures.push(e.message));
      const origin = new URL(invitation).origin;
      p.on("request", (r) => {
        if (!r.url().startsWith(origin))
          failures.push(`External dependency: ${r.url().split("#")[0]}`);
      });
      // Leave the signed invitation URL intact.
      if (modern) await context.addInitScript(() => {
        if (location.protocol === "http:") localStorage.setItem("imposter.ui", "v2");
      });
      await p.goto(invitation);
      await p
        .getByRole("button", { name: "Continue in browser", exact: true })
        .waitFor();
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(400);
      sizes.join = await meter.read(p);
      const layout = await p.evaluate(() => {
        const controls = [...document.querySelectorAll(".actions .button")];
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          bottom: Math.max(
            ...controls.map((b) => b.getBoundingClientRect().bottom),
          ),
          height: innerHeight,
        };
      });
      assert(
        !layout.overflow && layout.bottom <= layout.height + 1,
        "Browser join choices do not fit the phone screen",
      );
      await p.screenshot({
        path: `output/playwright/web-guest-${name.toLowerCase()}-join.png`,
      });
      assert(
        (await p
          .getByRole("button", { name: "Host party", exact: true })
          .count()) === 0,
        "Browser exposed host setup",
      );
      if (i)
        assert(
          (await p
            .getByRole("link", { name: "Open in Imposter", exact: true })
            .count()) === 1,
          "Android app handoff missing",
        );
      else
        assert(
          (await p
            .getByRole("link", { name: "Open in Imposter", exact: true })
            .count()) === 0,
          "iPhone showed Android app handoff",
        );
      await p
        .getByRole("button", { name: "Continue in browser", exact: true })
        .click();
      await p
        .getByRole("textbox", { name: "Your name", exact: true })
        .fill(name);
      if (i === 0) {
        let interrupted = false;
        await p.route("**/guest/join", async (route) => {
          if (interrupted) return route.continue();
          interrupted = true;
          await route.fetch();
          await route.abort();
        });
        await p
          .getByRole("button", { name: "Join party", exact: true })
          .click();
        await p.getByRole("alert").waitFor();
        await p.reload();
        await p
          .getByRole("button", { name: "Continue in browser", exact: true })
          .click();
        await p
          .getByRole("textbox", { name: "Your name", exact: true })
          .fill(name);
      }
      await p.getByRole("button", { name: "Join party", exact: true }).click();
      await lobby(p).waitFor();
      // The first guest retried a lost join and reloaded on the way in, so
      // only the second one's lobby download is a clean measure.
      if (i) {
        await p.evaluate(() =>
          Promise.all([...document.images].map((img) => img.decode().catch(() => {}))),
        );
        sizes.lobby = (await meter.read(p)) - sizes.join;
      }
      const stored = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("imposter.web.session.v1")),
      );
      assert(
        stored && stored.credentials.is_host === false,
        "Browser identity is invalid",
      );
      // The address keeps the invitation, so a reload or a browser that lost
      // its saved player can still reach the party.
      assert(
        new URL(p.url()).hash.startsWith("#invite="),
        "The invitation left the address bar after admission",
      );
      await p.reload();
      await lobby(p).waitFor();
      const restored = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("imposter.web.session.v1")),
      );
      assert(
        restored.credentials.player_id === stored.credentials.player_id,
        "Refresh duplicated the player",
      );
      if (i === 0) {
        const replacement = await context.newPage();
        await replacement.goto(`${origin}/play`);
        await lobby(replacement).waitFor();
        await p
          .getByText("Your player is open in another tab.", { exact: false })
          .waitFor();
        await p.close();
        p = replacement;
      }
      const readyRequest=p.waitForRequest(req=>req.url().endsWith("/guest/action"));
      await p.getByRole("button", { name: modern ? "I'm ready" : "I’m ready", exact: true }).click();
      const guestHeaders=await (await readyRequest).allHeaders();
      delete guestHeaders["content-length"];
      if(i===1) {
        assert(!(await p.getByRole("button",{name:/^(Settings|Players|Start the session)$/}).count()),"Guest saw host tools");
        const response=await context.request.post(origin+"/guest/action",{
          headers:{...guestHeaders,Origin:origin},
          data:{kind:"start",round_id:0,id:crypto.randomUUID(),value:null},
        });
        const denial=await response.json();
        assert(response.status()===403 && denial.code==="host_only","Host-only refusal expected, received "+response.status()+" "+denial.code);
      }
      const roundStart = await meter.read(p);
      guests.push({ page: p, context, session: restored, name, meter, roundStart });
    }
    assert(
      (await bridge("state", { session_id: host.session_id })).players
        .length === 4,
      "Join retry or reload created an extra player",
    );
    await act(host, "start");
    await act(host, "topic_vote", ["food"]);
    await act(native, "topic_vote", ["food"]);
    for (const g of guests) {
      await g.page.getByRole("button", { name: "Food", exact: true }).click();
      await g.page
        .getByRole("button", { name: modern ? "Lock my votes" : "Lock my vote", exact: true })
        .click();
    }
    const dealt = await waitPhase("roles");
    round = dealt.round_id;
    const views = [
      await bridge("state", { session_id: host.session_id }),
      await bridge("state", { session_id: native.session_id }),
    ];
    for (const guest of guests) {
      const p = guest.page;
      await p
        .getByRole("button", { name: "Reveal my role", exact: true })
        .waitFor();
      await p
        .getByRole("button", { name: "Reveal my role", exact: true })
        .click();
      await passRoleStage(p);
      await p.waitForTimeout(550);
      await p.screenshot({
        path: `output/playwright/web-guest-${guest.name.toLowerCase()}-role.png`,
      });
      const imposter = modern ? await p.locator(".v2-role .v2-stamp").count() : await p
        .getByRole("heading", { name: "You are the imposter", exact: true })
        .count();
      views.push({
        my_id: guest.session.credentials.player_id,
        private_role: { imposter: !!imposter },
      });
      await p.evaluate(() => window.dispatchEvent(new Event("pagehide")));
      assert(
        modern
          ? await p.locator(".v2-word, .v2-role-card, .v2-intel").count() === 0
          : (await p.locator(".role-back").evaluate((el) => getComputedStyle(el).visibility)) === "hidden",
        "Page exit left the private face visible",
      );
      await p
        .getByRole("button", { name: "Reveal my role", exact: true })
        .click();
      await passRoleStage(p);
      await p
        .getByRole("button", { name: "Hide & ready", exact: true })
        .click();
    }
    await act(host, "role_ready");
    await act(native, "role_ready");
    // Every player taps Ready to vote before the host can open the ballot.
    await act(native, "vote_ready", true);
    for (const g of guests) await g.page.getByRole("button", { name: "Ready to vote", exact: true }).click();
    await act(host, "open_vote");
    const imposters = views.filter((v) => v.private_role?.imposter);
    assert(imposters.length === 1, "Mixed clients disagree about the imposter");
    const imposter = imposters[0].my_id;
    const publicView = await bridge("state", { session_id: host.session_id });
    for (const session of [host, native])
      await act(
        session,
        "vote",
        session.credentials.player_id === imposter
          ? guests[0].session.credentials.player_id
          : imposter,
      );
    for (const guest of guests) {
      const target =
        guest.session.credentials.player_id === imposter
          ? host.credentials.player_id
          : imposter;
      const targetName = publicView.players.find((p) => p.id === target).name;
      await guest.page
        .locator(modern ? "button.v2-seat-box" : ".ballot-row")
        .filter({ hasText: targetName })
        .click();
      await guest.page
        .getByRole("button", { name: modern ? "Lock my vote" : "Confirm vote", exact: true })
        .click();
      if (guest === guests[0]) {
        await guest.page
          .getByRole("heading", { name: "Your vote is locked", exact: true })
          .waitFor();
        await guest.page.reload();
        await guest.page
          .getByRole("heading", { name: "Your vote is locked", exact: true })
          .waitFor();
        await guest.page.screenshot({
          path: "output/playwright/web-guest-locked-vote.png",
        });
      }
    }
    const result = await waitPhase("results");
    assert(
      !result.result.escaped,
      "Mixed voting did not catch the imposter",
    );
    // Everyone named the imposter: a correct read pays +1, the Judge's +2.
    const castRoles = result.result.cast.roles;
    for (const p of result.players)
      assert(
        p.points === (p.id === imposter ? 0 : castRoles[p.id] === "judge" ? 2 : 1),
        `Incorrect score for the ${castRoles[p.id]}: ${p.points}`,
      );
    await act(host, "report", []);
    await act(native, "report", []);
    // Guests leave the report sheet unopened, which counts as no report.
    for (const g of guests) {
      // Each phone shows its own result before the room's, where reports live.
      await g.page.bringToFront();
      await g.page.getByRole("button", { name: "See the room", exact: true }).click();
      await g.page
        .getByRole("button", { name: "Report a rule violation", exact: true })
        .waitFor();
    }
    await act(host, "punish");
    let state = await bridge("state", { session_id: host.session_id });
    const loser = state.punishment.player_id;
    const actor = [host, native].find((s) => s.credentials.player_id === loser);
    if (actor) {
      await act(actor, "choice", "dare");
      await act(actor, "done");
    } else {
      const g = guests.find((g) => g.session.credentials.player_id === loser);
      await g.page.getByRole("button", { name: "Dare", exact: true }).click();
      await g.page.getByRole("button", { name: "Done", exact: true }).click();
    }
    for (const g of guests) {
      await g.page
        .getByRole("heading", { name: modern ? "Standings" : "The standings", exact: true })
        .first().waitFor();
      // The first guest reloads mid-round to test a locked vote, which
      // fetches the app again; only the second guest's round is clean.
      if (g !== guests[0])
        downloads[g.name].round = (await g.meter.read(g.page)) - g.roundStart;
    }
    const overBudget = Object.entries(downloads).flatMap(([name, sizes]) =>
      Object.entries(sizes)
        .filter(([stage, bytes]) => bytes > BUDGET[stage])
        .map(
          ([stage, bytes]) =>
            `${name} downloaded ${kb(bytes)} for the ${stage}, over the ${kb(BUDGET[stage])} budget`,
        ),
    );
    if (overBudget.length)
      failures.push(
        `${overBudget.join("; ")} (all: ${JSON.stringify(downloads, (k, v) => (typeof v === "number" ? kb(v) : v))})`,
      );
    await act(host, "end");
    for (const g of guests) {
      await g.page
        .getByRole("heading", { name: "That’s a wrap.", exact: true })
        .waitFor();
      await g.page.waitForTimeout(1600);
      await g.page.screenshot({
        path: `output/playwright/web-guest-${g.name.toLowerCase()}-final.png`,
      });
      const storage = await g.page.evaluate(() =>
        JSON.parse(localStorage.getItem("imposter.web.session.v1")),
      );
      assert(
        !storage.view && !storage.private_role,
        "Secret view persisted in browser storage",
      );
    }
    assert(failures.length === 0, failures.join("; "));
    return {
      passed: true,
      players: 4,
      downloads: Object.fromEntries(
        Object.entries(downloads).map(([name, sizes]) => [
          name,
          Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, kb(v)])),
        ]),
      ),
      checks: [
        "production offline assets",
        "shared invitation",
        "native pinned-TLS guest",
        "iPhone and Android browser paths",
        "HTTP-compatible request IDs",
        "lost join response retry",
        "refresh identity",
        "duplicate-tab takeover",
        "private card concealment",
        "locked-vote reload",
        "mixed voting and scoring",
        "human dare turn",
        "final rankings",
        "no external requests",
        "host controls refused",
        "guest download budgets",
      ],
    };
  } finally {
    keepNativeAlive = false;
    await nativeHeartbeat;
    for (const context of ownedContexts) await context.close().catch(() => {});
    await bridge("close", { session_id: native.session_id }).catch(() => {});
    await bridge("close", { session_id: host.session_id }).catch(() => {});
  }
}
