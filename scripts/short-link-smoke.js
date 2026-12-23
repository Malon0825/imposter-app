// The QR's short link: a fresh phone browser opens it, joins, and survives a
// reload; an old or damaged link explains itself instead of a blank page.
async function shortLinkSmoke(page) {
  const base = new URL(page.url()).origin;
  const assert = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const call = async (method, data = {}) => {
    const r = await page.request.post(`${base}/api/${method}`, { headers: { "X-Imposter-Dev": "1" }, data });
    const value = await r.json();
    if (!r.ok()) throw Error(value.error);
    return value;
  };
  const host = await call("create", { name: "Short link", player: "Alex", wifi: "Shared Wi-Fi" });
  const state = () => call("state", { session_id: host.session_id });
  const contexts = [];
  const phone = async () => {
    const context = await page.context().browser().newContext({ viewport: { width: 375, height: 667 } });
    contexts.push(context);
    return context.newPage();
  };
  try {
    const link = (await state()).host_qr;
    assert(link && link.length <= 84, `The QR link is ${link?.length} characters`);
    const guest = await phone();
    const errors = [];
    guest.on("pageerror", (e) => errors.push(e.message));
    await guest.goto(link);
    await guest.getByRole("button", { name: "Continue in browser", exact: true }).click();
    assert(new URL(guest.url()).hash.startsWith("#invite="), "The short link did not become the full invitation");
    await guest.getByRole("textbox", { name: "Your name", exact: true }).fill("Mia");
    await guest.getByRole("button", { name: "Join party", exact: true }).click();
    await guest.locator("main.screen-lobby").waitFor();
    await guest.reload();
    await guest.locator("main.screen-lobby").waitFor();
    // The same phone scanning again returns to its own seat.
    await guest.goto("about:blank");
    await guest.goto(link);
    await guest.locator("main.screen-lobby").waitFor();
    assert((await state()).players.length === 2, "Scanning again made a second player");
    for (const bad of [link.replace(/#.{6}/, "#AAAAAA"), `${link.split("#")[0]}#nonsense`]) {
      const stranger = await phone();
      await stranger.goto(bad);
      await stranger.waitForFunction(() => document.querySelector("main")?.innerText.trim().length > 20);
      assert(!(await stranger.getByRole("button", { name: "Continue in browser", exact: true }).count()), "A bad link offered to join");
      await stranger.screenshot({ path: "output/playwright/short-link-bad.png" });
    }
    assert(!errors.length, errors.join("; "));
    return { passed: true, link_length: link.length };
  } finally {
    for (const context of contexts) await context.close();
    await call("close", { session_id: host.session_id }).catch(() => {});
  }
}
