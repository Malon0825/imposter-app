# 2.0 development plan

**Status:** plan for building the 2.0 look (branch `v2`). Done: M0, M1, M2, M3 build (gate pending), M4 build with current art. The target is the Codex mockups in `outputs/screen-mockups/`, briefed in [SCREEN-PROMPTS.md](SCREEN-PROMPTS.md). Game rules are unchanged except the one new feature below, and they live in [MECHANICS.md](../../MECHANICS.md).

## Decisions

| Decision | Choice | Why |
|---|---|---|
| Tech | React + Tauri as today, 3D-rendered illustration, motion in CSS/Motion. No game engine, no WebGL. | Browser guests load the app from the host's phone over Wi-Fi. The game is mostly UI. PixiJS only if the Table can't hold 60 fps on the test phone. |
| Structure | One **Table** screen. Phases change the middle of the table. **Takeovers** for big moments. **Drawers / sheets / the tray** for everything else. | Plays like a game, fewer screen changes, and less art to load. |
| Art budget | Total shipped art ≤ **25 MB**. A browser guest downloads ≤ **1.5 MB** to the join screen, ≤ **1.5 MB** more to the lobby, and ≤ **1 MB** new per round. | The old 6 MB cap counted everything shipped. Guests only fetch what they see, so their downloads are what to measure. |
| Art loading | A manifest per phase. Each phase's art loads during the phase before it. Only the looks of characters seated at the table. | No takeover ever waits on an image. |
| Pick a look | New feature. Each player picks 1 of 12 looks, one player per look. Anyone who doesn't pick gets a free one. | The cast is the heart of the mockups. |
| Rollout | The 2.0 UI is built next to the current UI behind `?ui=v2` (and a dev setting in the app) until every screen is done, then replaces it. | The game stays shippable the whole time. |
| Test phone | The Android phone `scripts/motion-android.js` attaches to. Target: 60 fps on the Table, smooth takeovers. | One real device beats guesses. |

## Who makes what

- **Codex:** all art, in batches from the art brief (A1–A7 below).
- **Claude:** specs, code, tests, docs.

Art and code run side by side. Each code milestone needs only the art batch listed for it.

## Art batches (Codex)

| Batch | Contents | Needed by |
|---|---|---|
| **A1 Table kit** | Painted room + table plate (portrait, plus a pre-blurred copy for drawers), first-person hands, kraft paper and torn-edge strips, brass plaque / ring / step frames (9-slice), leather tray, rubber stamps (GUILTY, ESCAPED), bet chips 0–3, the role seal, dust and confetti sprites | M3 |
| **A2 First six, all poses** | talk, caught, cheer for beret, brooch, moustache, glasses, cravat, monocle | M3 |
| **A3 Second six** | lineup-2, then seat, portrait, talk, caught, cheer for pearls, bowtie, newsboy, leather, fan, carnation | M3 end (needed for 7+ players) |
| **A4 Roles** | 6 role cards in the 3D style. Objects or figures outside the cast, **never a cast character** | M4 |
| **A5 Topics and rules** | 23 topic objects, 6 round-rule cards | M4 |
| **A6 Power cards** | 37 card pictures, 3 tier frames, the card back | M4 |
| **A7 Results and ending** | Result icons (correct, wrong, caught, escaped, spotted), Drink goblet, Dare match, podium, trophy, crown, scrapbook pieces for Story of the night, app icon | M5–M7 |

## Code milestones (Claude)

Every milestone ends with tsc, Rust tests and the smokes for its area. Each gets a screenshot set compared side by side with its mockups.

### M0 Specs and briefs (no art needed)
- `BUILD-SPEC.md`:
  - **HUD:** a fixed top bar (round label left; Standings, Help and gear right), the role seal in the top-right corner, the Your cards tray, minimum text sizes.
  - **Seat layout for 3–12 players:** a near row and a raised far row, cut-out scale and overlap, where the name tags sit.
  - **Stage map:** for each phase, what's in the middle of the table, which takeover plays, and which drawers are allowed.
  - **Motion tokens:** durations and easings for takeovers, drawers, chip drops and pose swaps. Reduced motion.
  - **Performance rules:** transform and opacity only, no live blur, image sizes.
- Rewrite [ASSET-PROMPTS.md](ASSET-PROMPTS.md) for batches A1–A7: the painted plate replaces the three.js table, every file name and size, and checks Codex can run.
- Fix `13-draw` in SCREEN-PROMPTS.md: Draw / Skip before drawing, Continue after.
- `prepare-art.py`: a v2 art source folder, the new budgets, per-phase manifests.
- `web-guest-smoke.js`: measure first-screen and per-round guest downloads, and fail over budget.

### M1 Foundations
- Merge `claude/comeback-balance` into `main` if it's ready, then bring `v2` up to date with `main`.
- Split `src/App.tsx` (4,900 lines): game state and actions stay in one place; screens move to `src/v2/`.
- **The HUD kit:** TopBar, Headline, GameButton (lime / dark glass with lip), NameTag, RoleSeal, CardsTray, Drawer, Sheet, Takeover, Plaque, KraftSlip, Stamp, BetChips.
- **The art loader:** per-phase manifest and preloading of the next phase.
- `?ui=v2` switch.

### M2 Pick a look (engine change)
- `Player.look` in `party-core`: claim on join, change in the lobby, auto-assign if not picked, kept on reconnect, freed when a player leaves.
- Allowed for browser guests (add to `GUEST_ACTIONS`).
- MECHANICS.md §1 and its "Last checked" line, a Rust test, README "Play".

### M3 Table vertical slice (needs A1, A2)
**Built 2026-11-26** (`src/v2/Game.tsx`, behind `?ui=v2`). Not done yet: talk poses (A2 art), the timer ring, and the gate below.
- Lobby, discussion and voting on the Table, with seats laid out for 3–12 players, pose swaps (listening → talking), name tags and the timer ring. Voting by tapping faces on the table, with bet chips.
- The verdict takeover (caught / escaped).
- **Gate:**
  - measure on the test phone (fps, first-screen download)
  - compare with `08`, `15`, `18`, `20`, `21`
  - your review before going on

### M4 Round opening (needs A4, A5, A6)
**Built 2026-11-26** (`src/v2/Opening.tsx`) with the current topic, rule and role pictures as stand-ins; 2.0 art drops in by name (`topic-<id>`, `rule-<id>`, `role-<id>`, `card-back`). The draw and round-rule takeover still use the existing components inside 2.0 frames.
- Topic vote and topic chosen.
- Round rule takeover.
- Draw in the tray.
- Role reveal takeover, and peeking at your role with the seal.
- The Your cards tray during discussion and voting.

### M5 Round end (needs A7)
- Last Word spotlight.
- Results on the table, with the Reports sheet.
- Drink or Dare: queue, choice, dare giver, swap and skip.
- The Standings drawer, shown for a moment between rounds.

### M6 Drawers and host tools
- Session settings, Players (remove, reconnecting, invite), Help.
- Pause, reconnect and left-player states.
- Host-only controls.
- Browser-guest limits: host controls refused.

### M7 Before and after the session
- Home, Create (2 steps), Join (scan / invitation / Wi-Fi / pick a look), browser join, getting your seat back.
- Session complete ("… TAKES THE NIGHT").
- Story of the night.

### M8 Polish and ship
- Sound on the new beats.
- Reduced motion.
- Filipino text fit.
- Accessibility pass: labels, focus, contrast.
- A full performance pass on the test phone.
- Update every smoke, README "Play" and "Verification", the in-app rules, `docs/index.html`.
- Remove the old UI and `?ui=v2`.
- Release when you ask: branch → PR → merge → GitHub release.

## Side fix (its own small PR, now)

Private Eye's card text says "the good side". The words rule allows only "Civilian side". Fix it in the card sheet, regenerate `cards.json`, and run the card checks.
