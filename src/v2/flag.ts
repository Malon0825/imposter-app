// The 2.0 screens are built next to the current ones until every phase is
// done (DEV-PLAN.md). Open the app with ?ui=v2 to turn them on for this
// browser (it is remembered), and ?ui=v1 to go back.
const KEY = "imposter.ui";

export function v2Enabled(): boolean {
  try {
    const ui = new URLSearchParams(window.location.search).get("ui");
    if (ui === "v2") localStorage.setItem(KEY, "v2");
    if (ui === "v1") localStorage.removeItem(KEY);
    return localStorage.getItem(KEY) === "v2";
  } catch {
    return false;
  }
}
