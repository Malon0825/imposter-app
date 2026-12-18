// Screenshots every screen of the 2.0 mockup (mockup-v2.html) at phone size.
// Start the "mockup" preview (port 1430), then:
//   npx --package @playwright/cli playwright-cli -s=mockv2 open http://127.0.0.1:1430/mockup-v2.html
//   npx --package @playwright/cli playwright-cli -s=mockv2 run-code --filename=scripts/mockup-v2-capture.js
// Screenshots: outputs/mockup-v2/<nn>-<screen>.png (390x844).
async function mockupV2Capture(page) {
  const origin = new URL(page.url()).origin;
  await page.setViewportSize({ width: 390, height: 844 });
  const screens = ["home", "pick", "lobby", "role", "talk", "vote", "verdict", "standings"];
  for (const [i, s] of screens.entries()) {
    await page.goto(`${origin}/mockup-v2.html?s=${s}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `outputs/mockup-v2/${String(i + 1).padStart(2, "0")}-${s}.png` });
  }
  // The role card, revealed.
  await page.goto(`${origin}/mockup-v2.html?s=role`);
  await page.waitForTimeout(800);
  await page.click(".m-rolecard");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "outputs/mockup-v2/04b-role-open.png" });
  return "ok";
}
