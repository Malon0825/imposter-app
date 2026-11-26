# 2.0 screens: mockup prompts for Codex

**Status:** brief for the 2.0 screen mockups (branch `v2`). These are **pictures of screens**, used to judge the look and layout before building. They are not game art to ship. Game rules come from [MECHANICS.md](../../MECHANICS.md). The character cast and art style come from [ASSET-PROMPTS.md](ASSET-PROMPTS.md).

**Style references (the bar):** `outputs/imposter-3d-mockups/01-title-screen.png`, `02-private-role.png`, `03-table-discussion.png`, `04-secret-ballot.png`, `05-round-verdict.png`.
**Character references:** `design/v2-3d-v1/art/lineup-1.png` and the `*-seat.png` / `*-portrait.png` files next to it.

---

## The 3D direction

The app is 2D, dressed in **3D-rendered illustration**. There is no real-time 3D scene. Every frame should look like a still from a stylised 3D animated feature, with a game HUD on top.

**The world.** A 1930s–40s private detectives' club after dark: bottle-green panelled walls, mahogany shelves of leather books, a brass pendant lamp over a round green-felt card table, art-deco wall sconces, a marble bust, a brass armillary sphere and trailing ivy. Brass chips, a brass ashtray and dark cards with a gold eye on the back sit on the felt.

**Render style.**
- Stylised 3D, animated-feature look: soft rounded forms, expressive eyes and brows, slightly exaggerated proportions, believable fabric, hair and wood textures.
- Not photoreal, not flat 2D, not anime.

**Camera.**
- Eye level, seated at the table, close.
- Characters fill the frame and overlap each other.
- The room behind falls out of focus.
- The table edge runs across the lower part of the frame, with the viewer's own hands resting on it when it fits.

**Light.**
- One warm pendant lamp above the table is the key light.
- Warm fill, a faint cool-green rim light from behind the characters.
- Soft bloom on brass and the lamp, light film grain, a gentle vignette.
- Brass and gold always catch a highlight.

**Palette.** Deep bottle green, mahogany, burgundy, plum, olive, rust, cream, brass gold. Accents:
- **Lime** (`#D4F25A`-ish) for the primary button only.
- **Stamp red** for verdict stamps.
- **Tier colours** for power cards: Common is cream and green, Rare is burgundy and brass, Golden is gold with a glow.

**Materials for UI pieces.** UI surfaces are objects from the room, not flat web panels:
- kraft-paper clippings and case-file cards with torn or deckled edges
- brass rings, brass chips, rubber stamps
- leather tabs
- felt for the table

**HUD rules (game UI, not a web app).**
- **Big headline**, centred near the top. Heavy rounded sans (like Astra's frames), cream on dark, 2–4 words.
- **Chunky buttons:**
  - Full-width, rounded, with a 3D "lip" (a darker bottom edge) and a soft shadow.
  - Primary is lime with dark text.
  - Secondary is a dark glass button with a cream outline.
  - At most 2 buttons, stacked at the bottom in the thumb zone.
- **Floating name tags** point at characters: player name in bold, a small second line under it.
- **Top bar:**
  - Left: round label, small and cream, e.g. "Round 5 · Discussion".
  - Right: icon buttons. A score badge (opens Standings), a "?" (Help), and a gear (host only).
- **Hand tray** (Your cards): a strip at the bottom edge showing the tops of up to 3 face-down power cards, with a small "Your cards" leather tab. It slides up to open.
- **Role chip:** a small round brass seal in a top corner with an eye on it. Pressing and holding it peeks at your role.
- **No form panels, no web-style cards with thin borders, no navigation bars, no dense lists.**

**Frame.**
- Portrait, edge to edge, no device frame.
- Use the tallest portrait size the image tool offers (1024x1792 if available, otherwise 1024x1536) and the **same size for every screen**.
- Keep text and buttons out of the top 4% and bottom 3% (phone notch and home bar).

---

## Rules for every screen

1. **Words.** Use only the words in MECHANICS.md "Words players see":
   - **Session**, not game or match.
   - **Standings**, not leaderboard or rankings.
   - **Your cards**, not hand or deck.
   - **Draw**, **Bet**, **Drink or Dare**, **Imposter side / Civilian side**, **Underdog**, **Leader**, **Bounty**.
2. **Characters have no names.** Each character shows the **player's** name. Use these sample players and keep the pairing in every screen:

   | Player | Character | Notes |
   |---|---|---|
   | Ana | `beret` | |
   | Jo | `brooch` | |
   | Rico | `moustache` | the host |
   | Lin | `glasses` | **you**, the phone owner |
   | Mae | `cravat` | |
   | Theo | `monocle` | |

   Never write a character's id (Beret, Monocle) on screen. Never use Cleo, Maya, Ben, Kai, Eve or Otto.
3. **Nobody looks guilty** except where the screen is about guilt (the verdict, the last word).
4. **Copy is short.** Use the exact lines given. Where a line says "check the code", read that file and use what the app says today.
5. **Host and player share every game screen.** The host sees extra controls: Open vote, Continue, Next round, Deal now, the gear. Where a screen has a host variant, make both images.
6. **The layers** (they decide how full each screen is):
   - **Table:** the one base game screen. The room, the table and the players around it. The **middle of the table** changes with the phase.
   - **Takeover:** full screen for 2–4 s, then back to the Table. These are cinematic moments with one big subject.
   - **Drawer / sheet / tray:** slides over the Table from an edge. The Table stays visible behind it, dimmed and blurred, so the player never loses their place.

---

## Codex task prompt

Give Codex one batch per task (batches are listed at the end).

```
Generate screen mockups for Imposter 2.0.

Read design/v2-3d-v1/SCREEN-PROMPTS.md first. It is the brief: 3D direction,
HUD rules, words, sample players, and one prompt per screen. Follow it exactly.

References to use for every image:
- outputs/imposter-3d-mockups/*.png set the style, light, room and HUD.
- design/v2-3d-v1/art/lineup-1.png and the *-seat.png / *-portrait.png files
  set each character's face, hair, skin tone and outfit. Match them exactly.

For the screens in this batch: [LIST OF SCREEN IDS]
- Build each image from the "Shared art prompt" plus that screen's prompt.
- Make the host variant too where the screen lists one.
- Save to outputs/screen-mockups/<id>.png (host variant: <id>-host.png).
- All images the same portrait size.

Check every image and regenerate it (up to 3 tries) if:
- any word on screen differs from the screen's copy, or is misspelt;
- a word from the "Never" column of MECHANICS.md "Words players see" appears;
- a character's id or an old placeholder name (Cleo, Maya, Ben, Kai, Eve, Otto)
  appears;
- a character doesn't match its reference;
- it looks like a web page (flat panels, thin-border cards, form fields in a
  list) instead of a game frame.

Then build outputs/screen-mockups/contact-sheet.png: every image in the batch
in screen order, labelled with its id under each tile.

Don't change any other file. Don't commit. Finish with a table: id, file,
tries, and anything you could not get right.
```

### Shared art prompt

Codex puts this in front of every screen prompt:

```
Mobile game screen mockup, portrait, edge to edge, no device frame. Stylised 3D
animated-feature render, like the reference frames: a 1930s detectives' club
after dark, bottle-green panelled walls, mahogany bookshelves, a brass pendant
lamp over a round green-felt card table with brass chips and dark gold-eye
cards. Eye-level camera, close, characters fill the frame, room softly out of
focus. One warm pendant key light, warm fill, faint cool-green rim light, soft
bloom on brass, light film grain, gentle vignette. Game HUD on top: big rounded
heavy sans headline in cream, chunky rounded buttons with a 3D lip (primary
lime with dark text, secondary dark glass with cream outline), floating name
tags, UI made of kraft paper, brass and leather. Crisp, legible, correctly
spelled text. No web-style panels, no navigation bar, no watermark.
```

---

## Screen prompts

Screens are in the order a player meets them. **Layer** says which of the three layers the screen belongs to.

### Before the session

#### `01-home`: Home (full screen)
```
Title screen. The room at night, the pendant lamp glowing. Three characters
(beret, brooch, monocle) lean in around the table edge, looking at the viewer
with knowing smiles; beret leans forward so her shoulder breaks over the
title. Title "IMPOSTER" in big cream letters with a brass inline, small line
under it: "Find the one who doesn't know the word." Two buttons at the bottom:
primary "Host a party", secondary "Join a party". Small "?" icon top right.
```

#### `02-create`: Create a party, host (full screen, 2 steps on one screen)
```
The host's setup, styled as a case-file card on the felt, lit by the lamp.
Moustache (Rico) sits behind it, pen in hand. A brass step marker at the top:
"1 Party · 2 Connect", step 1 lit. On the card: a "Case intake · Host" stamp,
two hand-lettered fields on ruled lines: "Your name" filled with "Rico", "Party
name" filled with "Friday at Rico's". Headline above: "Make it your party".
Primary button "Next". Back arrow top left.
```

#### `03-create-connect`: Create a party, step 2 (same screen, step 2 lit)
```
Same framing as 02-create with step 2 lit. The card now shows a brass-framed
QR code printed on a kraft card, and under it "Friday at Rico's" and a line
"Guests on your Wi-Fi scan this. Others can open the link in a browser." A
small leather tab "Copy invitation". Headline: "Keep the party connected".
Primary "Open the table", secondary "Back".
```

#### `04-join-scan`: Join, scan (full screen, step 1 of 3)
```
A player joining. A camera viewfinder fills the middle, framed by brass corner
brackets, with a blurred QR code being scanned and a thin lime scan line. The
room is visible, dimmed, around the viewfinder. Step marker "1 Scan · 2 Wi-Fi ·
3 You". Headline: "Scan the host's code". Secondary button "Paste an
invitation instead". Back arrow top left.
```

#### `05-join-wifi`: Join, Wi-Fi (full screen, step 2 of 3)
```
A kraft note card pinned to the green wall by a brass pin, reading: "Join
the host's Wi-Fi" then the network name "Rico-Home" in bold. A small brass
Wi-Fi seal. Step marker with step 2 lit. Primary "I'm on it", secondary "Back".
```

#### `06-join-you`: Join, pick your look (full screen, step 3 of 3)
```
Character pick. A spotlit brass pedestal in the centre with glasses (Lin)
standing on it, three-quarter view, a soft pool of light. Above: headline
"Pick your look". Below the pedestal, a carousel row of the 12 character
portraits in round brass frames; three are greyed with a small "Taken" ribbon
(beret, brooch, moustache), glasses has a lime ring. A green "Host reachable"
check badge at the top. A single field styled as a brass nameplate on the
pedestal: "Lin". Primary "Take a seat".
```

#### `07-web-join`: Join in a browser (full screen)
```
Same as 06-join-you, but for a browser guest. A slim kraft banner at the top:
"Lost your seat? Get it back" with a small arrow. Headline "Join Friday at
Rico's". Pedestal with newsboy, nameplate "Sam". Primary "Take a seat".
No step marker.
```

### The Table

The Table is one screen. The middle of the table changes with the phase. Keep these the same in every Table image:
- the room
- the players seated around the far side of the table, at the same positions
- your hands at the near edge
- the top bar, the role chip (once roles are dealt) and the Your cards tray

#### `08-lobby`: Table, lobby (player; host variant)
```
The Table before the session. Five characters seated around the far side of
the table (Ana/beret, Jo/brooch, Rico/moustache, Mae/cravat, Theo/monocle),
each with a floating name tag; Ana, Jo and Rico have a lime "Ready" ring
around their tag, Mae and Theo show "Not ready". An empty chair with a small
brass "+" plaque. Top bar: "Friday at Rico's · 6 of 12". In the middle of the
felt: a brass plaque "First to 20 points". Headline: "Waiting for everyone".
Player: primary "I'm ready".
```
Host variant `08-lobby-host`: primary "Start the session" (dimmed with the line "2 not ready"), a gear in the top bar, and a small leather tab "Invite" on the empty chair.

#### `09-host-settings`: Host settings drawer (drawer over the lobby)
```
The lobby Table, dimmed and blurred, with a drawer sliding in from the right
to 85% width: a dark leather panel with brass edges. Title "Session settings".
Rows as chunky controls, not form fields:
- "Points to win": brass chips 10 15 20 25 30, 20 picked.
- "Power cards": a big brass toggle, on.
- "Random rules": toggle, off.
- "Clue board": toggle, on.
- "Topics": a kraft card "6 topics picked" with an arrow.
Footer note: "Locks when the first round starts." Close "×" top left of the
drawer.
```

#### `10-topic-vote`: Table, topic voting
```
The Table. In the middle of the felt, four topic cards fanned out like a hand
of playing cards, each a cream card with a small 3D-rendered object and a name:
"Animals" (an owl), "Food" (a pie), "Movies" (a film reel), "Places" (a globe).
Lin has tapped two: they lift and glow lime with a check stamp. Small brass
vote counters on each card. Headline: "Pick your topics". Line under: "Pick
as many as you like." Primary "Lock my votes".
```

#### `11-topic-chosen`: Table, topic chosen
```
The Table. One topic card, "Animals" with the owl, rises from the middle of
the felt, enlarged, with a light burst and drifting dust. The other cards slide
away. Everyone at the table looks at it. Headline: "Animals". Line: "3 of 6
votes". No buttons.
```

#### `12-rule-reveal`: Round rule (takeover)
```
Full-screen takeover. A single large round rule card, flipped face up, floating
in front of the darkened room with a brass rim and a soft glow; motion blur of
other cards shuffling behind it. On the card: a small illustrated mask and the
rule name "Act It" in big letters, and one line under it (check
src/round-rules.tsx for its line). Label at the top: "Round 3 · Round rule".
No buttons.
```

#### `13-draw`: Table, card draw (tray open)
A drawn card always goes to Your cards; there is no keep or discard choice. A draw costs 3 points (Underdogs draw free), with 4 paid draws per session.
```
The Table, dimmed. Your cards tray slid up to half height: a leather tray. In
it, a face-down deck and one card just drawn, flipped and lifted: a Rare card
(burgundy and brass frame) with a small 3D illustration and its name
"Private Eye" and one short line of ability text. A tag under the deck:
"2 paid draws left". Headline above the tray: "Draw a card". One button:
primary "Continue".
```
Before-drawing variant `13-draw-before`: the deck alone, no card drawn yet. Buttons: primary "Draw · 3 points", secondary "Skip".
Host variant `13-draw-host`: a small top-bar pill "4 of 6 ready · Deal now".

#### `14-role-reveal`: Your role (takeover, private)
```
Full-screen takeover, private. The room blurred to darkness, the lamp
directly above. A large role card rises toward the viewer, slightly tilted,
with a light sheen across it: the engraved frame, a 3D-rendered illustration
of the role, the role name "Gambler" and "Civilian side" on a small ribbon. Under
it a kraft word slip: "Your word" and "Owl" in big letters. One line of what the
role does (check src/full-cast.tsx). Label at the top "Round 3 · Your role".
Primary "Got it". Small line under: "Hold the seal to see it again."
```
Imposter variant `14-role-reveal-imposter`: role "Imposter", ribbon "Imposter side", burgundy glow. The slip reads "You don't know the word" and "Hint: Night".

#### `15-discussion`: Table, discussion (player; host variant)
```
The Table, close to the reference 03-table-discussion. Jo (brooch) is
speaking: a soft spotlight from the lamp, a lime ring around her name tag
with a timer arc, hands in an explaining gesture; the others listen and react
(Theo squints, Mae raises an eyebrow). Kraft clue slips lie on the felt by
the players who already spoke: "Ana: Nocturnal", "Rico: Wise". The speaking order
as small numbered brass tokens on each tag. Top bar: "Round 3 · Animals ·
Turn 1", the role chip top right. Headline: "Who sounds suspicious?". Your
cards tray at the bottom edge with 2 card tops peeking. Lin's own clue field as
a kraft slip by your hands: "Your clue…".
```
Host variant `15-discussion-host`: primary "Open vote" and secondary "Add a clue turn" above the tray, plus a small pause icon in the top bar.

#### `16-role-peek`: Role chip held (overlay on the Table)
```
The discussion Table, blurred. Lin's thumb holds the brass seal in the top
corner; a small role card fans out from it: "Gambler", "Civilian side", "Owl".
Just the card and a soft shadow; everything else dimmed. A small line: "Let go
to hide".
```

#### `17-cards-tray`: Your cards, open during discussion (tray)
```
The discussion Table, dimmed. The Your cards tray slid up to 60%: three
power cards fanned and face up, slightly tilted with sheen, one of each tier:
Common (cream and green), Rare (burgundy and brass), Golden (gold, glowing).
Each card has a 3D-rendered illustration, a name and short ability text (use
real cards from MECHANICS.md section 8: "Safety Net", "Private Eye",
"Golden Ballot"; ability text from crates/party-core/content/cards.json). The Rare card is lifted with a lime outline and a "Play" button
under it; the Golden card is greyed with a small "Play at the vote" tag.
Leather tab "Your cards" at the top of the tray.
```

#### `18-voting`: Table, voting (tap a face)
```
The Table, the felt in sharper focus. Every seated character (not Lin) is
tappable: Theo (monocle) is picked, his tag is ringed in stamp red with a
crosshair, the others have a soft hover ring. In front of you on the felt: a
row of four brass bet chips "0" "1" "2" "3", with "2" lifted and glowing.
A small line under the chips: "Bet up to 3". Ballot progress top right: "4 of
6 voted" as six brass pips. Headline: "Who's the Imposter?". Primary "Lock my
vote".
```
For other roles, the ballot line changes. Check the ballot screen in `src/App.tsx`. For example, the Detective also picks an accomplice. Variant `18-voting-detective` adds a second, smaller row of faces labelled "Your accomplice pick".

#### `19-last-word`: Table, last word (spotlight)
```
The Table, all lights down except a hard spotlight on Ana (beret) in her
"caught" pose, cheeky and nervous. Everyone else in silhouette, watching. In
front of her on the felt, three word cards face up: "Owl", "Bat", "Moth". A big
brass countdown ring around her tag: "14". Headline: "Last Word". Line: "Ana
can still win it by naming the word." On Ana's own phone the cards are
tappable; on everyone else's they are not.
```

#### `20-verdict-caught`: Result reveal, caught (takeover)
```
Full-screen takeover, close to the reference 05-round-verdict. Ana (beret) in
the caught pose, shrugging with palms up and a guilty grin, others smirking at
the sides. A kraft newspaper clipping slams onto the felt: "Ana caught" in
heavy type, "Imposter" under it, a red "GUILTY" stamp. Under the clipping:
"Word: Owl" and "Hint: Night". Your own result as a lime badge: "You read it
right · +3". Label at the top: "Round 3 · Verdict". No buttons.
```

#### `21-verdict-escaped`: Result reveal, escaped (takeover)
```
Same framing. Ana (beret) in the cheer pose, fist up, leaning back with a grin;
the others throw up their hands. The clipping reads "Ana got away" with an
"ESCAPED" stamp in brass. Lin's badge in stamp red: "Wrong read · −2". No
buttons.
```

#### `22-results`: Table, results (player; host variant)
```
The Table, warm light back up. In the middle of the felt, a case-file card
lists this round: each player's portrait, role revealed on a small ribbon, and
their points for the round as brass chips sliding in ("+3", "+1", "0", "−2").
A small "Underdog" leather tag on one player. Headline: "Round 3 results".
Secondary button "Report a player". Below it the line "Waiting for the host".
```
Host variant `22-results-host`: primary "Continue" in place of the waiting line.

#### `23-reports`: Reports (sheet over results)
```
The results Table, dimmed. A bottom sheet styled as a kraft form with a torn
top edge: title "Report a player", line "More than half the table reports
them? −1 next round." A row of player portraits as round tappable chips,
Theo's ticked with a red check. Primary "Lock my reports", secondary "Cancel".
```

#### `24-drink-or-dare`: Table, Drink or Dare
```
The Table. Rico (moustache) is in the spotlight, it's his turn. On the felt in
front of him, two big tilted cards: "Drink" (a 3D-rendered brass goblet) and
"Dare" (a lit match), Rico hovering over "Dare". A queue of portraits at the
top: Rico, then Ana, then Lin, with the current one ringed. Headline: "Drink
or Dare". On Rico's phone: two big buttons "Drink" and "Dare". On other
phones: "Rico is choosing".
```
Variant `24-drink-or-dare-dare`: Rico chose Dare. A kraft slip reads "Theo gives the dare". The host sees small "Swap giver" and "Skip" tabs, and Rico sees "Done".

#### `25-standings`: Standings (drawer, also shown for a moment between rounds)
```
The Table, dimmed. A tall drawer from the right, dark leather with brass edge:
title "Standings", "First to 20". A podium at the top with the three leaders
as seated cut-outs on brass steps (Jo first with a small crown of light), then
a ranked list of the rest with portraits and big point numbers, Lin's row
highlighted in lime. A "Leader" tag on Jo, an "Underdog" tag on Mae with a
small "Bounty" chip. Host only: primary "Next round" at the bottom of the
drawer.
```

#### `26-players`: Players drawer (host)
```
The Table, dimmed. A drawer from the left: "Players · 6 of 12". Each player as
a row with portrait, name, a small green or grey connection dot; Theo's dot is
grey with "Reconnecting…". Each row has a small "Remove" leather tab (shown
greyed with "Only before roles"). At the bottom: a kraft card with a brass
QR and "Invite someone".
```

#### `27-help`: Help (sheet)
```
The Table, dimmed. A bottom sheet at 90% height styled as an old rulebook page,
deckled cream paper, a brass ribbon bookmark. Title "How to play". Five short
numbered steps with small illustrated icons in the margin (use the in-app
rules in src/App.tsx). A leather tab row at the top: "The game", "Roles",
"Power cards".
```

### End of the session

#### `28-session-complete`: Takes the night (takeover)
```
Full-screen takeover, celebratory. Jo (brooch) on a brass podium in the
cheer pose, confetti and drifting gold dust under the lamp, the others
applauding from the steps either side. Huge headline: "JO TAKES THE NIGHT".
A brass score plaque: "21 points". Buttons: primary "Story of the night",
secondary "New session" (host only; players see "Leave").
```

#### `29-story`: Story of the night (full screen)
```
A scrapbook spread on the felt under the lamp: kraft clippings and photo-booth
style polaroids of the characters, each with a short headline about a moment
of the session ("Round 2: Theo got away with it", "Round 4: Mae's perfect
bluff", "Most played card: Private Eye"). Title "Story of the night". Brass
paper clips, a red string linking two photos. Primary "Share", secondary "Done".
```

---

## Batches

| Batch | Screens | Why this order |
|---|---|---|
| 1 | `08-lobby`, `15-discussion`, `18-voting`, `20-verdict-caught` | Locks the Table look and the takeover look. Review before going on. |
| 2 | `10`, `11`, `12`, `13`, `14` (+ variants) | The round opening |
| 3 | `16`, `17`, `19`, `21`, `22`, `23`, `24` (+ variants) | The rest of the round |
| 4 | `09`, `25`, `26`, `27` | Drawers and sheets |
| 5 | `01`–`07`, `28`, `29` | Before and after the session |

After each batch, compare the contact sheet with Astra's frames:
- same room
- same light
- characters as large and as lively
- UI that looks like objects in the room, not panels
