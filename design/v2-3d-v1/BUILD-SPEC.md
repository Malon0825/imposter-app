# 2.0 build spec

**Status:** the rules for building the 2.0 screens (milestones M1–M8 in [DEV-PLAN.md](DEV-PLAN.md)). The look comes from the mockups in `outputs/screen-mockups/` and [SCREEN-PROMPTS.md](SCREEN-PROMPTS.md). The art files come from [ASSET-PROMPTS.md](ASSET-PROMPTS.md). Game rules come from [MECHANICS.md](../../MECHANICS.md).

The mockups show the look. Where a mockup and this spec disagree on layout, sizes or behaviour, this spec wins. Mockups drift from screen to screen; the app may not.

---

## 1. The frame

- **Reference size:** 390 × 844 pt. Must work from **360 × 640** to 430 × 932 with no horizontal scroll.
- **Wider screens** (tablet, desktop browser): the game column stays at most 480 pt wide and centred. The room background extends to the edges, blurred and darker.
- **Safe areas:** use `env(safe-area-inset-*)`. Nothing you can tap goes under the notch or the home bar.
- **Portrait only** on phones.

## 2. Layers (back to front)

The Table is built from layers, not one picture. Characters sit **between** the wall and the table, so the table hides their bodies the way it does in the mockups.

| z | Layer | What | Art |
|---|---|---|---|
| 0 | Room | Wall, shelves, lamp, sconce, bust | `room-back` |
| 1 | Seats | Seated characters, one image per seat | `<id>-<pose>` |
| 2 | Table | The near half of the green-felt table, brass rim | `room-table` |
| 3 | Stage | What the phase puts on the felt: topic cards, clue slips, bet chips, results card, word cards | kit, props, topic, rule art |
| 4 | Hands | Your hands on the table edge | `hands-first-person` |
| 5 | Light | Vignette and lamp glow (CSS gradients), film grain (a static inline SVG noise tile) | code |
| 6 | HUD | Top bar, headline, name tags, buttons | code + kit |
| 7 | Tray | Your cards | `kit-tray` + card art |
| 8 | Drawer / sheet | Standings, Players, Settings, Help, Reports | `room-back-blur` behind, kit |
| 9 | Takeover | Rule reveal, role reveal, verdict, session complete | its own art |
| 10 | Toasts | Card announcements, connection notices | kit |

## 3. HUD

### Top bar (one layout everywhere)
- Height 56 pt, below the safe-area top.
- **Left:** the place label, 15 pt semibold cream: the party name in the lobby, "Round 3 · Discussion" in a round. One line, cut short with "…".
- **Right**, in this order, each a 40 pt brass ring with a 44 pt tap area:
  1. **Standings** (trophy). Shown once the session has started.
  2. **Help** (?). Always.
  3. **Gear** (host only). Session settings in the lobby, round settings during a round.
- **Role seal:** a 48 pt brass seal with an eye, at the right end of the top bar from roles to results. Hold it to peek at your role; let go to hide it. A slight shake on first show teaches the gesture.
- **Pause** is in the host's Settings drawer, not the top bar: four buttons and the seal leave the place label too little room on a 360 pt phone.
- Nothing else goes in the top bar. Progress (votes in, players ready) goes on the stage.

### Headline
- One per screen, centred under the top bar, 2–4 words.
- 34 pt (32 pt under 375 pt wide), cream, with a soft dark shadow so it reads over the room.
- An optional second line of 15 pt under it.

### Buttons
- **Primary:** lime `--lime`, dark ink text, 56 pt tall, radius 18 pt, a 4 pt darker "lip" at the bottom and a soft drop shadow.
- **Secondary:** dark glass (`--glass`) with a 1.5 pt cream outline, 48 pt tall.
- Full width minus 24 pt per side, with at most 2 stacked. They sit above the tray, in the thumb zone.
- Press: scales to 97.5% on the existing press spring, and the lip compresses. Disabled is 45% opacity with no lip.

### Name tags
- A cream pill with a dark border: name in 14 pt bold, an optional second line in 12 pt (Ready, Not ready, a clue, Reconnecting…).
- A short pointer line runs to the character's head.
- State rings: lime for ready / speaking / you picked, stamp red for your suspect, grey for disconnected.
- A speaking-order token (a brass circle with a number) sits on the tag's left.

### Text sizes (minimums)
| Use | Minimum |
|---|---|
| Body, buttons | 15 pt |
| Tags, labels, card ability text in the open tray | 13 pt |
| Anything at all | 12 pt |

**No text in art.** Every word is live text, so it stays sharp, translates to Filipino and passes the card-fit check. Art carries only pictures.

### Fonts
| Use | Font | Status |
|---|---|---|
| Headlines, buttons | **Fredoka** (600/700, latin subset) | new, about 40 KB |
| Body, tags | DM Sans | existing |
| Clippings, stamps ("Ana caught", "GUILTY") | Anton | existing |
| Kraft slips, clue slips | Special Elite | existing |

### Your cards tray
- Only when power cards are on **and** at least 6 players are at the table.
- **Closed:** 64 pt high at the bottom edge, showing the tops of up to 3 cards and the "Your cards" leather tab. With no cards it shows only the tab.
- **Open:** slides up to 60% of the screen height. Cards are fanned and readable, with a **Play** button under a card that can be played now. A card that can't be played now gets a reason tag ("Play at the vote", "Can't play as Judge").
- Opened by a tap on the tab, a swipe up, or opening itself in the draw window.

### Drawers and sheets
- **Drawers** (Standings and Settings from the right, Players from the left) are 86% wide.
- **Sheets** (Help, Reports, Invite) come up from the bottom.
- Behind either: `room-back-blur` plus a 55% dark scrim. **Never a live blur.**
- They close with a ×, by dragging the handle, by tapping outside, or with the back button. They reuse the existing sheet spring.

## 4. Seats (3–12 players)

**You are never seated.** You are the hands at the near edge. The others (2–11) sit around the table, starting with the player after you in join order and going clockwise, so a real table looks the same from every phone. A player keeps their seat all session.

**How many sit where**, where N is the number of other players. Up to 5 sit in one row across the table. From 6, a **far row** sits raised behind the near row, in its gaps, like people across a crowded table. (Side seats were tried in the kit preview: at 8–12 players they piled up at the screen edges.)

| N | Near row | Far row |
|---|---|---|
| 2–5 | N | 0 |
| 6 | 4 | 2 |
| 7 | 4 | 3 |
| 8 | 5 | 3 |
| 9 | 5 | 4 |
| 10 | 5 | 5 |
| 11 | 6 | 5 |

**Positions** (x as % of the stage width; the same list serves both rows):
| Count | x positions |
|---|---|
| 1 | 50 |
| 2 | 33, 67 |
| 3 | 25, 50, 75 |
| 4 | 20, 40, 60, 80 |
| 5 | 14, 32, 50, 68, 86 |
| 6 | 10, 26, 42, 58, 74, 90 |

**Scale and paint order:**

| Row | Scale | Drawn |
|---|---|---|
| Near, 1–3 seats | 1.15 | |
| Near, 4–5 seats | 1.0 | |
| Near, 6 seats | 0.86 | |
| Near, with a far row | × 0.9 more | in front of the far row |
| Far | 0.64, raised 11% of the scene height | |

- A seat is 37% of the stage wide at scale 1, so neighbours overlap as in the mockups.
- In each row, the middle seats are drawn in front of the outer ones.
- **Seat order (clockwise from your left):** the near row's left half, the far row left to right, then the near row's right half.

**Anchors:** every character image is anchored at its bottom edge, the table cut. A near-row bottom edge sits on the table line (the top of `room-table`), so all cut-outs line up.

**Name tags** live in their own layer above the table, so no neighbour or table edge covers a name. The tap targets for voting live there too.
- **One row:** above the head. Neighbours alternate high and low.
- **Two rows (crowded):** far-row tags above the head, near-row tags on the chest, one line each (the ring colour still shows ready / speaking / suspect).

**Poses:**

| Pose | When |
|---|---|
| `seat` | listening (default) |
| `talk` | it's their clue turn, or they're the dare giver |
| `caught` | caught verdict, Last Word |
| `cheer` | escaped verdict, a session win |

- Pose swaps crossfade over 180 ms.
- **Breathing:** a 4 s loop scaling 1.0 → 1.012 from the bottom, staggered per seat, paused when the page is hidden.

## 5. Stage map

What each phase shows. **Takeovers** play over the Table, then hand back to it.

| Phase | Stage (middle of the felt) | Headline | Buttons: player / host | Takeover | Tray | Preload during this phase |
|---|---|---|---|---|---|---|
| `lobby` | Brass plaque "First to 20 points"; ready rings; empty chair with "+" | Waiting for everyone | I'm ready / Start the session (+ "2 not ready") | — | tab only | table kit, seated looks, topic art for picked topics |
| `rule_reveal` | — | — | — | **Rule card** shuffle 1.25 s, read 3 s | hidden | the round's rule art |
| `topic_voting` | Topic cards fanned; tap to tick; vote counters | Pick your topics | Lock my votes | — | closed | — |
| `topic_results` / `topic_chosen` | The winning card rises with dust, the others slide away | the topic's name | — | — | closed | role frames, your role art, card back |
| `draw` | — | Draw a card | Draw · 3 points (or Draw · Free) / Skip; after drawing: **Continue**. Host: "4 of 6 ready · Deal now" pill | — | **open** | card art for possible draws (lazy: on reveal) |
| `roles` | Table dimmed | — | Got it | **Role card** + word slip, then the seal takes over | closed | talk poses |
| `discussion` | Clue slips by players who spoke; speaker ring with timer arc; your clue slip | Who sounds suspicious? | — / Open vote, Add a clue turn | — | closed | bet chips, stamp |
| `voting` | Tap a face; bet chips 0–3 in front of you; ballot pips | Who's the Imposter? (by role: check the ballot copy) | Lock my vote | — | closed | caught and cheer poses for everyone, result art |
| `last_word` | Spotlight on the caught player; 3 word cards; countdown ring | Last Word | (tap a word, caught player only) | — | hidden | — |
| `result_reveal` | — | — | — | **Verdict**: 1 s beat, then your own result for 2 s | hidden | — |
| `results` | Case-file card: each player, role ribbon, points chips | Round 3 results | Report a player / Continue | — | closed | Drink and Dare art |
| `punishment` | Drink and Dare cards in front of the chooser; queue of portraits | Drink or Dare | Drink, Dare (chooser) · Done · host: Swap giver, Skip | — | closed | podium |
| `rankings` | — | — | Next round (host, in the drawer) | Standings drawer opens by itself | closed | next round's table kit |
| `session_complete` | — | … TAKES THE NIGHT | Story of the night / New session (host), Leave | **Winner** on the podium | hidden | story art |
| `ended` | Same as session complete, without confetti | | Leave | | hidden | |

**Drawers allowed** in every phase: Standings, Help, Players (host), Settings (host). Reports is only allowed on Results.

## 6. Motion tokens

Add these to `MOTION` in `src/motion.ts`, next to the existing values:

| Token | Value | Use |
|---|---|---|
| `takeoverIn` | 0.42 s, ease out; scale 0.96 → 1, fade in | every takeover (matches the existing 420 ms reveal) |
| `takeoverOut` | 0.24 s, ease in; fade out | |
| `drawer` | the existing `sheet` spring | drawers, sheets, the tray |
| `poseSwap` | 0.18 s crossfade | character poses |
| `chipDrop` | spring, stiffness 500, damping 22 | bet chips, score chips, stamps landing |
| `stampSlam` | 0.28 s; scale 1.35 → 1 with a small overshoot, one 2° wobble | GUILTY / ESCAPED |
| `breathe` | 4 s loop | seats |
| `dust` | 10–14 s drift | sprites around the lamp |

**Reduced motion:**
- No breathing, dust, slam or overshoot.
- Takeovers and drawers appear in place.
- Pose swaps are instant.

## 7. Performance rules

- **Animate only `transform` and `opacity`.** No `filter`, `backdrop-filter` or animated `box-shadow` on anything larger than 64 pt.
- **One `<img>` per seat, plus one more during a pose crossfade.** Use `decoding="async"` and fixed sizes, so the layout never jumps.
- **Pause loops when hidden:** at most 12 breathing seats plus 8 dust sprites at once, all stopped while the page is hidden (`usePageVisible`).
- **`will-change` only while animating**, then remove it.
- **Art loading:** load from `public/art/v2/manifest.json`, by group. The loader fetches the next phase's group during the current phase (the stage map's last column) and never blocks a phase change on an image. A missing image shows a silhouette.
- **Targets:**
  - 60 fps idle on the Table and during discussion, 6 seated.
  - At most 2 dropped frames per takeover.
  - Measured on the Android emulator (API 36, as in `scripts/motion-android.js`) and in Chrome with 4× CPU throttling.
  - A physical phone at the M3 gate.

### Download budgets

| Budget | Limit | Checked by |
|---|---|---|
| A browser guest, up to the join screen (code, fonts, art) | ≤ 1.5 MB | `scripts/web-guest-smoke.js` |
| A browser guest, from joining to the lobby on screen (table kit, seated looks) | ≤ 1.5 MB new | `scripts/web-guest-smoke.js` |
| A browser guest, one whole round after the lobby | ≤ 1 MB new | `scripts/web-guest-smoke.js` |

Look sizes behind these numbers:
- Seat, side and talk poses ship at 720 px tall (about 60 KB each).
- Caught and cheer ship at 1080 px (they fill a takeover).
- Talk poses load one speaker ahead, not all at once.
| All shipped art | ≤ 25 MB | `python scripts/prepare-art.py --check` |

## 8. Colour tokens

Define these on `:root` for 2.0 screens:

| Token | Value | Use |
|---|---|---|
| `--wall` | `#16231c` | page background behind the room |
| `--felt` | `#2f5a3a` | |
| `--wood` | `#5a2f1c` | |
| `--brass` | `#c99a4a` | |
| `--brass-hi` | `#f2cf86` | |
| `--cream` | `#f6ecd6` | |
| `--kraft` | `#e3cfa4` | |
| `--ink` | `#1d1712` | |
| `--lime` | `#d4f25a` | primary button only |
| `--lime-lip` | `#9fb93a` | |
| `--glass` | `rgba(20, 26, 22, 0.72)` | |
| `--stamp` | `#c0392b` | |
| `--common` | `#e8e0c8` on `#2f5a3a` | |
| `--rare` | `#7a1f2b` with brass | |
| `--golden` | `#e8b84a` with glow | |

The 2.0 look is dark by design and doesn't follow the system light/dark setting.

## 9. Accessibility

- Tap targets are at least 44 pt.
- Every image of a person has `alt` with the player's name, never the look's id.
- Secret content follows the existing concealment rules (hidden on page hide, hold to peek).
- Text contrast is at least 4.5:1 on its surface. Cream on the dimmed room passes; cream on brass doesn't, so brass plaques use ink text.
