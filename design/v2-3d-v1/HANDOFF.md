# Illustrated table review · 14 December 2026

Branch `v2` only. Mark owns device acceptance and release. The released Android version and the package version stay at 1.3.4. No release, tag, PR, APK or merge into main. The last change removes the comparison UI in isolation. Revert just that commit if a reviewer wants `?ui=v1` and `?ui=v2` back.

## What changed

| Step | Commit | Implementation and evidence |
| --- | --- | --- |
| Backup | `92c0f9f` | Preserved A3–A7 in `design/v2-3d-v1/art/` and `public/art/v2/`, including the generated manifest. 283 changed files. Mockup sources and local captures stay out of Git. |
| Merge | `d86bc91` | Merged main at `8af56ad` into v2. Retained released scoring, Ready to vote, outage recovery, privacy and log export. Replayed the original interface before changing it. |
| A2 | `a984490` | Generated and framed 18 transparent 1024 × 1536 sources for beret, brooch, moustache, glasses, cravat and monocle. Each has talk, caught and cheer. Ran `python scripts/prepare-art.py`, checked the bottom edge and decoded all 18 WebPs. No missing-pose stand-ins. |
| Words | `a6c4afe` | Changed only the English copy in E20 (Private Eye) and E39 (Spotlight) of `design/power-cards-v1/power-card-review-v11.xlsx`. Filipino already said “mga sibilyan”. No translation or status change needed. Compared workbook values and regenerated with `python -I scripts/cards-from-sheet.py`. |
| M3 | `24eb781` | `src/v2/Game.tsx`, `Table.tsx`, `Opening.tsx`, `src/App.tsx`, topic thumbnails, table and mixed-guest tests. Talk cue follows the first player without a logged turn or readiness, with the next look preloaded. The host’s timed reveals drive the ring. No new speech clock. |
| M4 | `e07b047` | Illustrated rule, private role and draw takeovers in `Opening.tsx`, tier frames and small card art in `src/cards/Card.tsx` and `src/theme.tsx`. Paid draws and the seal use the existing actions. |
| M5 | `564b683` | `RoundEnd.tsx`, `TimerRing.tsx`, report sheet, personal and room score receipts, Last Word, Drink or Dare, standings. Added small illustrations to `scripts/prepare-art.py` to stay under budget. |
| M6 | `ec27dd7` | `Game.tsx`, `hud.tsx`, `v2.css` and App. Host roster, target and settings controls, QR, pause, help, focus return, Escape and Android back. Existing recovery handles disconnections. Browser guests never receive host settings. |
| M7 | `b0d6569` | `Bookends.tsx`, App and welcome smoke. Home, two-step create, network checks, scan/paste, look selection and results. Join first, then request a free look using the admitted session. A competing claim leaves the seat intact. Choose again at My look. |
| M8 | `b15a103` | Role-specific copy, clue history, vote access, standings, sound, reduced motion, focus, responsive layout, docs, field guide and smoke updates. Added an authenticated browser test for the host-only start action. |
| M8 follow-up | This handoff commit | Story photos, card history and optional system share of the public recap text. Added separate guest captures to `scripts/table-smoke.js`. The next and final commit removes the old routes and flag. |

### Merge audit

Before discarding the duplicate work, compared the changes in `crates/party-core/src/{network.rs,network/web.rs,bin/party-dev.rs}`, `src/{App.tsx,api.ts,main.tsx,types.ts}`, `src-tauri/src/lib.rs`, Android `PartyPlugin.kt` and README to main. Compared the untracked `src/diagnostics.ts` with the main blob. **No uncommitted 2.0-only lines were retained from that copy.** The earlier v2 commits already contained the UI wiring, peek protection, player look, guest look action and budget docs. Restored only those duplicate paths after the art backup.

Two conflicts required manual edits.

- `MECHANICS.md` kept the released recovery and voting rules alongside the look description. The last-checked line records 13 December, version 1.3.4 plus looks on v2.
- `crates/party-core/src/network/web.rs` uses the union of the released guest actions and the existing look action. The list has 19 entries including `vote_ready` and `look`. No host actions were added.

Other paths merged automatically. No new game rule or server change was required after the merge.

## Verification ledger

The required gate was run on the merged baseline and for A2, words and each UI milestone. The first backup is the intentionally separate art snapshot before the merge. Run these from the root on Windows.

```powershell
python -I scripts/cards-from-sheet.py --check
node scripts/rust.mjs test -p party-core --lib
npx tsc --noEmit -p .
npm test
```

Each completed gate had current generated cards, 158 Rust library tests passed, 0 failed and 1 ignored. TypeScript passed. npm repeated the Rust library suite, passed the empty binary and doc targets, ran 9 passing content tests, validated 23 topics with 581 word/hint pairs, checked art and built the production frontend. Vite warns about a JS chunk above 500 kB before gzip. The asset check reports 364 files, 16.87 MB of 25 MB, including 245 illustrated assets at 10.94 MB. There are 37 power cards plus the back. See local logs under `output/` for `npm-merge`, `a2`, `side`, `m3`, `m4`, `m5b`, `m6b`, `m7b`, `m8` and `book2`.

### Browser and bridge

Built the debug bridge with `node scripts/rust.mjs build -p party-core --bin party-dev`. Ran Vite on port 1428, the loopback bridge on 3142 and the embedded guest server from fresh production builds. The Windows runner uses Playwright Chromium with separate contexts. It reads each script as the function used by Playwright CLI. Example replay commands follow.

```powershell
npm run build
node scripts/word-deck-smoke.mjs
npx --package @playwright/cli playwright-cli -s=imposter open http://127.0.0.1:1428
npx --package @playwright/cli playwright-cli -s=imposter run-code --filename=scripts/ui-smoke.js
```

Replace the last filename with each entry below. For the comparison revision, the local runner set `imposter.ui=v2` for each origin, including the browser guest. It kept invitation hashes intact. After cutover no storage setup is needed. The original UI passed all 13 scenarios in the first six rows after the merge (`output/old0.log` through `old4.log`). The illustrated UI passed the following checks.

| Scripts in `scripts/` | Result |
| --- | --- |
| `ui-smoke.js`, `full-cast-smoke.js` | Four players, two rounds, reports, delayed penalty, tied escape, scores and ending. Full Cast at 3, 4 and 5 including role-specific goals and both extra picks. |
| `power-cards-smoke.js`, `cards-capture.js` | Six-player play through Last Word, receipts, Wanted, replay and Story. Seven-player captures at 360 and 390 px, 22 screens per width, zero reported layout problems. |
| `round-flow-v2-smoke.js`, `session-scoring-smoke.js` | All six reveals and compatible topic pools, skip confirmation and tie. Scores, affordability, private stakes, lost action response, reload and new session. Browser winner reached 13 in the recorded run. |
| `web-guest-smoke.js`, `shared-link-smoke.js`, `reconnect-smoke.js` | Four-player mixed game with a real native protocol peer, iPhone and Android user agents, no external requests. Host-only start rejected with 403 and `host_only`. Shared link joined four players. Recovery, matching code, tab takeover, concealed role, locked and selected votes, log download and archived logs passed. |
| `card-recheck-smoke.js`, `clue-board-smoke.js` | Swipe, keyboard, manual pause, hidden tab, no private storage and consistent definitions. Three optional clue turns, edits and removal, retry, rescan, on-screen keyboard simulation, freeze on voting and reset. |
| `presence-blip-smoke.js`, `party-load-smoke.js` | Short blip and sustained outage recovered. Eight players, 45 seconds, 518 polls, no failures or offline players. p50/p95/p99/max 20/74/163/182 ms on this run, compared with 19/34/43/63 on the baseline. Other Chromium runs were active. |
| `welcome-smoke.js`, `table-smoke.js` | Chosen look and one occupied look verified, host and guest entry, 3/4/6/12 lobbies, drawers, seal, tray, both verdicts, reports and dare. |
| `topic-voting-smoke.js`, `round-rules-smoke.js`, `reconnect-rescan-smoke.js` | Two rounds, reload and draft, 50/50 and unique winners, 360/390/430 widths. Four mixed clients, Classic, Act It and Sound Only, 320 px reduced motion and paused settings. Separate-storage rescan restored the original player. |

`node scripts/word-deck-smoke.mjs` passed recreation, abrupt restart, duplicate-deal and renewal checks. Gallery at `card-gallery.html?lang=en&w=210` and `lang=fil&w=210` returned `window.overflowing = []` for both after font load. The installed-host `native-web-smoke.js` has updated controls but requires an emulator and its separate port 39145 harness. It was not executed. No real phone, physical camera, Safari, native sharing, Android background service or physical router was tested here.

### Downloads and animation

Measured KB from the guest smoke. Each column is incremental. Values vary with looks, role, result and cache. Limits are unchanged. These are samples, not a guarantee for every card or lineup.

| Build | Join ≤ 1536 | Lobby ≤ 1536 | Round ≤ 1024 | Browser evidence |
| --- | ---: | ---: | ---: | --- |
| Merge, previous UI | 840 | 52 | 585 | old1 |
| M3 | 844 | 435 | 713 | m3web4, 60 fps lobby and discussion |
| M4 | 841 | 456 | 752 | m4-web, 60 / 60 fps |
| M5 | 849 | 423 | 586 | m5b-web, 60 / 60 fps |
| M6 | 854 | 463 | 661 | m6b-web, 60 / 60 fps |
| M7 | 926 | 708 | 657 | m7bweb, 60 / 60 fps |
| M8 | 930 | 696 | 662 | w0, 59.6 / 60 fps in last0 |

`requestAnimationFrame` samples span 2.5 seconds, six seats, Chromium on Windows. An extra 320 × 640 run of the table scenario measured 59.2 fps in 12-player discussion. For each size from 3 through 12, each selectable ballot button had a ≥44 px box and its center hit its own button or descendant. See `output/range.log`. The far row originally lost taps to the near row. Its controls now occupy a separate band. This test does not measure sustained GPU or thermal performance on Android.

### Corrections during verification

- The checkout initially lacked local TypeScript. The first npx result said “This is not the tsc command you are looking for”. Installed the lockfile dependencies with `npm ci --no-audit --no-fund` and reran successfully. A story share check later reported TS2339 on Element.innerText. Typed the HTML element and reran the gate.
- Early browser runs exposed a stale bridge bundle, a connection refused during restart, selectors for the retired controls, and ambiguous dialogs. Rebuilt before restarting, waited for the listener, scoped to the visible controls and replayed. The first guest-denial probe ran before the guest's state poll. The revised check uses the admitted player's ready request headers and verifies both the response status and code.
- M5 initially reported **1095 KB > 1024 KB**. Smaller result, portrait and role assets fixed it. No threshold was raised. During M8, the tests caught an occluded chip, the missing Wanted poster, and the far-seat overlap. These were fixed and replayed. A bridge restart interrupted two development runs with HTTP 500. Both were repeated on the listening server.

## Visual review

Left column names are under `outputs/screen-mockups/`. Right column names are under `output/playwright/v2/`. Both use the **.png** extension. All images remain local. `output/refs.png` and `output/verified.png` are overview sheets. Prefer the individual PNGs for text and tap targets. Screens use live test parties with randomized roles, names, rules, points and looks.

| Mockup stem | Capture stem | Review notes |
| --- | --- | --- |
| 01-home | 01-home | Lamp, cast, deck and large actions. Uses the actual seat cutouts instead of a group painting. |
| 02-create | 02-create | First step, host and paper intake form. Keeps the editable Wi-Fi label. |
| 03-create-connect | 03-create-connect | Second step shows the battery and background controls. The invitation exists only once hosting starts. |
| 04-join-scan | 04-join-scan | Scan target with paste entry. Captured idle without a physical camera. |
| 05-join-wifi | 05-join-wifi | Real router label, reachability check and seal. No simulated confirmation. |
| 06-join-you | 06-join-you | Portrait picker and seat preview. Two rows instead of tiny full-body figures. A temporary connection notice may be visible. |
| 07-web-join | 07-web-join | Browser entry first shows host identity, network notice and recovery. The look picker follows Continue. |
| 08-lobby-host / 08-lobby | 08-lobby-host-3, -4, -6, -12 / 08-lobby | Room, name tags, readiness and invite. Two rows when crowded. My look is available until play starts. |
| 09-host-settings | 09-settings | Target chips, switches and links to expanded controls. Tall drawers scroll. |
| 10-topic-vote / 11-topic-chosen | 10-topic-vote / 11-topic-chosen | Scrollable topic cards and winner. Totals wait for the final ballot. |
| 12-rule-reveal | 12-rule-reveal | Timed paper takeover. The assigned rule varies. |
| 13-draw-host / 13-draw | 13-draw-host / 13-draw | Sealed draw, optional skip, host Deal now. One decision at a time. |
| 14-role-reveal / 14-role-reveal-imposter | 14-role-reveal-6, -4 / 14-role-reveal-imposter | Framed role then word or hint on a second tap. Keeps the established privacy sequence. |
| 15-discussion-host / 15-discussion | 15-discussion-host-4, -6 / 15-discussion | Speaker, clues and card access. Ready gate stays in place. Earlier turns live in Clue board. |
| 16-role-peek / 17-cards-tray | 16-role-peek / 17-cards-tray | Hold and release the seal. A dim layer replaces live blur. The tray opens the complete hand with language and play controls. |
| 18-voting / 18-voting-detective | 18-voting-4, -6 through -12 / 18-voting-detective | Select faces and chips. Tabs indicate which extra pick is active. |
| 19-last-word | 19-last-word | Only the eligible phone sees answer choices. The server supplies the deadline. |
| 20-verdict-caught / 21-verdict-escaped | 20-verdict-caught / 21-verdict-escaped | Illustrated reaction, stamp and personal change. Full details follow in Results. |
| 22-results-host / 22-results | 22-results-host-4, -6 / 22-results | Paper score list with expandable receipts and word definition. Host alone advances. |
| 23-reports | 23-reports | Scrollable named checkboxes with portraits for multiple selections. |
| 24-drink-or-dare / -host / -dare | 24-drink-or-dare / -host / -dare | Goblet and match for the player, host skip and swap, named dare giver. Only current turn and total are exposed by the engine. |
| 25-standings-host / 25-standings | 25-standings-host / 25-standings | Portrait podium and full ranking. Host keeps the next-round controls. |
| 26-players / 27-help | 26-players / 27-help | Status, removal and invite. The quick guide includes this party's cast and links to full rules. |
| 28-session-complete-host / 28-session-complete | 28-session-complete-host / 28-session-complete | Winning looks, target and restart or leave. All tied winners are included. Logs remain accessible. |
| 29-story | 29-story | Clipped player portraits above real card events and replay links. Scrolls to preserve the entire history. Share is offered only when the platform exposes it. |

## Mark’s device pass

1. On the intended Android host and the slowest supported phone, test cold start, 3/6/12 players, long names, 320/360/390 CSS px, cutouts, keyboard, system back and rotation. Tap every far and near face. Check the selected label after switching between suspect, accomplice and decoy.
2. Record a 60-second frame trace during idle discussion, voting, draw and reaction changes, then repeat after 20 minutes. Aim for 60 fps on a 60 Hz phone. Watch dropped frames, heat, battery, memory and image decode pauses. Test reduced motion, muted audio, first-tap unlock, large text, TalkBack and VoiceOver.
3. With internet disabled, use the host QR on physical Android and iPhone browsers plus a native guest. Confirm cold join, lobby and a full six-plus-player cards round against 1536/1536/1024 KB. Repeat with 12 players, first draw, Filipino card text and a newly seated look.
4. Check reveal, long press, finger slide, app switch, lock, screenshots, recent-app previews, restoration and manual pause. No secret should survive concealment. Test occupied looks, leave and removal, missing storage, QR rescan, duplicate tabs, matching codes, approval and old credential rejection.
5. Enable background hosting, turn off the screen, interrupt the router and change the host address. Confirm reconnection, retained scores and votes, and local log export before and after closing. Check system sharing on the story using test names. Run the installed-host harness on 39145 separately. Do not release until reviewed.

## Branch record

All milestone commits below were pushed to `origin/v2`. A committed snapshot cannot contain its own hash or the hash of the following cutover. Run `git log --oneline main..v2` and `git rev-parse HEAD origin/v2` for the complete review tip. The final chat report includes those last commits.

```text
b15a103 2.0 M8: polish touch targets, sound, accessibility and review checks
b0d6569 2.0 M7: welcome players, choose looks and celebrate session winners
ec27dd7 2.0 M6: add host settings, player management, pause and help drawers
564b683 2.0 M5: illustrate verdicts, scores, dares and standings within guest budget
e07b047 2.0 M4: reveal rules, drawn cards and private roles with illustrated frames
24eb781 2.0 M3: cue speaking looks, gate votes and meter Table guest downloads
a6c4afe 2.0 copy: name the Civilian side on Private Eye and Spotlight
a984490 2.0 A2: complete talk, caught and cheer poses for the original six looks
d86bc91 2.0 Step 0: merge main recovery, scoring and vote readiness with looks
92c0f9f 2.0 A3-A7: preserve source illustrations, WebPs and manifest
697518d 2.0 M4: topic vote, round rule, card draw and role reveal on the Table
90e5547 2.0 M3: lobby, discussion, voting and verdict on the Table (?ui=v2)
4e20fb8 2.0 M0-M2: art pipeline and budgets, player looks, HUD kit and Table
dd890e3 2.0 design: screen prompts, build spec, art brief, first character art
```
