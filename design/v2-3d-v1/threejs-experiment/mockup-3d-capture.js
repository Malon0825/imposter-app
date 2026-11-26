// Screenshots every screen of the 2.0 3D mockup (mockup-3d.html) at phone size.
// Start the "mockup-3d" preview (port 1430), then:
//   npx --package @playwright/cli playwright-cli -s=mock3d open http://127.0.0.1:1430/mockup-3d.html
//   npx --package @playwright/cli playwright-cli -s=mock3d run-code --filename=scripts/mockup-3d-capture.js
// Screenshots: outputs/mockup-3d/<nn>-<screen>.png (390x844).
async function mockupCapture(page) {
  const origin = new URL(page.url()).origin;
  await page.setViewportSize({ width: 390, height: 844 });
  const shots = [
    ["lobby", ""],
    ["role", ""],
    ["role", "&open"],
    ["talk", ""],
    ["vote", ""],
    ["verdict", ""],
    ["cards", ""],
  ];
  const done = [];
  for (const [i, [s, extra]] of shots.entries()) {
    await page.goto(`${origin}/mockup-3d.html?s=${s}${extra}`);
    await page.waitForSelector("canvas");
    await page.waitForTimeout(6000); // camera and cards settle
    const name = `${String(i + 1).padStart(2, "0")}-${s}${extra ? "-open" : ""}`;
    await page.screenshot({ path: `outputs/mockup-3d/${name}.png` });
    done.push(name);
  }
  return done.join(", ");
}
