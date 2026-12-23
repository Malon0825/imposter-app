import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@fontsource/anton/400.css";
import "@fontsource/special-elite/400.css";
import App from "./App";
import { MotionConfig } from "motion/react";
import "./style.css";
import "./motion.css";
import { setSound } from "./sound";
import { native, openShortLink, webGuest } from "./api";
import { startDiagnostics } from "./diagnostics";

startDiagnostics(native ? "installed" : webGuest ? "browser" : "preview");
// Dev only (playtest.html): the table turns sound on for the phone you play
// as and off for the rest, so shared sounds never play seven times.
if (import.meta.env.DEV)
  window.addEventListener("message", (e) => {
    if (typeof e.data?.playtestSound === "boolean") setSound(e.data.playtestSound);
  });
const render = () => ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </React.StrictMode>,
);
// If the short link fails, the join screen explains what to do next.
const waiting = setTimeout(() => {
  document.getElementById("root")!.innerHTML =
    '<p style="margin:40vh 24px 0;text-align:center;color:#f4f1e8;font:600 18px sans-serif">Finding your party…</p>';
}, 700);
void openShortLink().catch(() => {}).then(() => {
  clearTimeout(waiting);
  render();
});
