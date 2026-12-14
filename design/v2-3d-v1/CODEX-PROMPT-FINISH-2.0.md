# Codex prompt: finish Imposter 2.0 (branch `v2`)

Paste everything below the line into Codex, run from `D:\dev\imposter-app`.

---

You are finishing the Imposter 2.0 visual update on the `v2` branch of `D:\dev\imposter-app`. When you're done, Claude will review the code, so leave a clean trail: small commits, passing checks, and a hand-off report.

## Read first, in this order

1. `CLAUDE.md`. This repo has no AGENTS.md, so CLAUDE.md holds the project rules. Follow it as if it were AGENTS.md.
2. `MECHANICS.md`: the only source of truth for game rules. The Rust engine in `crates/party-core/` decides every rule.
3. `design/v2-3d-v1/DEV-PLAN.md`: the milestone plan. Work through it.
4. `design/v2-3d-v1/BUILD-SPEC.md`: HUD, seat layout, stage map, motion tokens and performance rules.
5. `design/v2-3d-v1/SCREEN-PROMPTS.md` and the target mockups in `outputs/screen-mockups/` (01-home … 24-drink-or-dare and beyond). Match these.
6. `design/v2-3d-v1/ASSET-PROMPTS.md`: art batches A1–A7, file names and sizes.
7. The existing 2.0 code: `src/v2/` (Game.tsx, Opening.tsx, Table.tsx, hud.tsx, art.ts, seats.ts, looks.ts, flag.ts, v2.css), behind `?ui=v2`.

## Where things stand

- Built and committed: M0, M1 (except updating `v2` from `main`), M2, M3 (not gated), M4 (with stand-in pictures).
- Not started: M5, M6, M7, M8.
- **Uncommitted on `v2` right now:**
  - About 123 new art sources in `design/v2-3d-v1/art/`, about 170 matching `.webp` files in `public/art/v2/`, and an updated `public/art/v2/manifest.json`. This is batches A3–A7: the second six characters in all poses, roles, topics, rules, 37 power cards with frames and back, results, end-of-session art and props. **Keep all of it.**
  - Changes to `crates/party-core/src/network.rs`, `crates/party-core/src/network/web.rs`, `crates/party-core/src/bin/party-dev.rs`, `src/App.tsx`, `src/api.ts`, `src/main.tsx`, `src/types.ts`, `src-tauri/src/lib.rs`, `src-tauri/gen/android/.../PartyPlugin.kt`, `README.md`, and the untracked `src/diagnostics.ts`. These are an early, uncommitted copy of the 1.3.4 "router outage recovery and log export" work. That work has since shipped on `main` (commits `be0ac60`, `eeea840`, `c8e4192` and others, merged in PR #11).
- `main` is 10 commits ahead of `v2` (releases 1.3.3 and 1.3.4: comeback balance, ready-to-vote, round score breakdown, outage recovery).
- Art still missing: the **talk, caught and cheer** poses for the first six characters (beret, brooch, moustache, glasses, cravat, monocle). Only `seat` and `portrait` exist for them. This is batch A2.
- The side fix in DEV-PLAN.md is still open: Private Eye and one other card say "the good side" in `cards.json`. The words rule allows only "Civilian side".

## Step 0: back up and bring `v2` up to date (do this first)

1. Commit the new art and manifest on `v2` as one commit. Don't commit `outputs/` (104 MB of mockups; read them in place) or `output/` (git-ignored).
2. Throw away the uncommitted outage copy: the network/api/App/lib.rs/PartyPlugin/README/types/main.tsx changes and `src/diagnostics.ts`. Before you do, diff each file against `main` and keep anything that is genuinely 2.0-only, not outage work. Name any such lines in your report.
3. Merge `main` into `v2`. Where they conflict, `main`'s game, network and recovery code wins. `v2`'s new UI in `src/v2/` and the `?ui=v2` wiring stays.
4. Run the full checks (below) and make sure the old UI still passes its smokes after the merge.
5. Push `v2` to `origin` (`git push -u origin v2`). Push again after each milestone.

## Then work through the plan

Work through the milestones in order. Commit at least once per milestone, with a message like `2.0 M5: …`.

- **A2 art:** make the missing first-six poses per ASSET-PROMPTS.md, matching the style and size of the existing poses, and run them through `scripts/prepare-art.py`. If you can't make art, use the nearest existing pose as a stand-in, wire it by name so the real file drops in later, and list it in the report.
- **Side fix:** change "good side" to "Civilian side" in `design/power-cards-v1/power-card-review-v11.xlsx` (English column E). If the Filipino needs the same change, edit column F and mark its status cell for Astra. Regenerate with `python -I scripts/cards-from-sheet.py`. Never hand-edit `cards.json`. Commit this on its own.
- **Finish M3:** talk poses on the table, the timer ring, and the gate work you can do: measure first-screen download and per-round guest download (`scripts/web-guest-smoke.js` budgets), and frame rate in the browser. Capture screenshots next to mockups `08`, `15`, `18`, `20`, `21`. You can't test on the real phone, so write down exactly what Mark should check there.
- **Finish M4:** swap the stand-ins for the A4–A6 art now on disk. Bring the draw and round-rule takeovers into the 2.0 style instead of the old components in 2.0 frames.
- **M5 Round end, M6 Drawers and host tools, M7 Before and after the session:** as written in DEV-PLAN.md, matching mockups 01–07, 09 and 19–24, plus the session-complete, Story of the night, settings, players and help screens.
- **M8 Polish:** sound on the new beats, reduced motion, Filipino text fit, accessibility (labels, focus, contrast), a performance pass, and updates to every smoke plus README "Play" and "Verification", the in-app rules and `docs/index.html`.
  - **Removing the old UI and the `?ui=v2` switch is the very last commit, on its own,** so it can be reverted if the review wants to compare.

## Rules

- **Don't change game rules.** 2.0 is a new look. The only engine change in the plan (Player.look) is already done. If something seems to need a rule change, stop that item and list it in the report.
  - If you still have to touch a mechanic, the same commit must update MECHANICS.md and its "Last checked" line, plus the files in CLAUDE.md's table, and add a Rust test.
- Follow BUILD-SPEC.md's performance rules: animate only transform and opacity, no live blur, keep images within budget, no real-time 3D, three.js included. The 3D look comes from pre-rendered illustrations.
- Card and role text players read must use only the words in MECHANICS.md "Words players see". Write it for a young reader.
- Browser guests must stay within the allowed actions (`GUEST_ACTIONS`), and host-only controls must be refused for guests.
- Screens must work at 320, 360 and 390 px wide with no sideways scrolling, and for 3–12 players.
- **Don't** merge into `main`, open a PR into `main`, tag, make a release or build or sign an APK. Mark releases only after the review.
- Don't delete or rewrite history docs. Fix their Status line if they mislead.

## Checks (all must pass before each milestone commit, and at the end)

```powershell
python -I scripts/cards-from-sheet.py --check
node scripts/rust.mjs test -p party-core --lib
npx tsc --noEmit -p .
npm test
```

Plus the browser smokes for the area you touched (README "Verification": `ui-smoke`, `full-cast-smoke`, `power-cards-smoke`, `round-flow-v2-smoke`, `web-guest-smoke`, `reconnect-smoke`, `cards-capture`, and the others listed there). Run them against `?ui=v2` once the new screens exist. Before the final commit, also run the card gallery fit check (`window.overflowing` must be `[]`, for `lang=en` and `lang=fil`).

If a check fails and you can't fix it, don't skip it or weaken it. Record it in the report with the output.

## When you're done: write `design/v2-3d-v1/HANDOFF.md` and commit it

For each milestone (Step 0, A2, side fix, M3–M8), cover:
- What was built, the main files, and the commit hashes.
- How each mockup compares: screenshot paths under `output/playwright/v2/` next to the mockup file names, plus anything that doesn't match and why.
- Every check command you ran and its result, with numbers: test counts, download sizes against budget, fps.
- Stand-ins, skipped items, known bugs, and anything you were unsure about.
- What Mark must check on the real phone.
- Any lines from the discarded outage copy that you kept (Step 0.2), and every conflict you resolved in the merge, with how.

End with the final `git log --oneline main..v2` and confirm that `v2` is pushed.
