# 2.0 art brief for Codex

**Status:** the art list for 2.0, in batches A1–A7 (see [DEV-PLAN.md](DEV-PLAN.md)). The app is 2D with 3D-rendered illustration; there is no three.js. The layout these files go into is in [BUILD-SPEC.md](BUILD-SPEC.md).

**Style bar:**
- Astra's frames in `outputs/imposter-3d-mockups/`
- the screen mockups in `outputs/screen-mockups/`
- the approved characters in `art/lineup-1.png` and `art/*-seat.png`

Source PNGs go in `design/v2-3d-v1/art/` with the exact names below. `python scripts/prepare-art.py` turns them into the WebP files the app ships (`public/art/v2/`). Never resize, crop or compress the sources yourself.

---

## Rules for every image

1. **Style:** stylised 3D, animated-feature look. Soft rounded forms, expressive faces, slightly exaggerated proportions, believable fabric, wood, brass and paper. Not photoreal, not flat 2D, not anime.
2. **Light:**
   - A warm pendant lamp above and slightly in front of the subject.
   - Warm soft fill, a faint cool-green rim light from behind.
   - Brass and gold always catch a highlight.
3. **Palette:** bottle green, mahogany, burgundy, plum, olive, rust, cream, brass gold.
4. **No text.** No letters, numbers, names, logos, watermarks or frames in any image. The app writes every word in code.
5. **Transparent background** for everything except `room-back` and `app-icon`:
   - real alpha, all four corners alpha 0
   - no floor, no cast shadow, no vignette
6. **One subject per image, centred,** with an even empty margin of about 6% (except the seated characters, which have their own framing).
7. **The same subject in the same look across every image:** faces, outfits, objects.

## Characters have no names

- **Players pick a look.** Each look belongs to one player per party. Twelve looks cover the 12-player maximum.
- A look always shows **the player's own name**, never a name of its own.
- Each look has a short **id** for one visible feature (beret, monocle), used only in file names. Never write it in an image.
- **A look is never a role.** Roles are secret and dealt again every round. No role card, card picture or result picture may show a cast character.
- In the seat, side, talk and portrait poses nobody may look guiltier than anyone else.

| Id | Look |
|---|---|
| `beret` | Woman, auburn curls, terracotta beret, rust-red tailored jacket, cream pussy-bow blouse, small beauty mark, gold hoop earrings. Sly half-smile. |
| `brooch` | Woman, dark brown skin, big dark curls, plum suit jacket, gold flower brooch, gold earrings. Warm and lively. |
| `moustache` | Man, sandy wavy hair, curled moustache, cream shirt with rolled sleeves, olive knit vest, burgundy tie, leather wristwatch. Easy-going grin. |
| `glasses` | East Asian man, swept black hair, round wire glasses, charcoal pinstripe suit, burgundy tie, white pocket square. Thoughtful. |
| `cravat` | Woman, blonde tight curls, round glasses, olive-green jacket, cream silk cravat. Unimpressed, one eyebrow up. |
| `monocle` | Man, brown curly hair, brass monocle, grey herringbone tweed overcoat, burgundy tie. Squinting, suspicious. |
| `pearls` | Older woman, silver bob, pearl necklace, deep teal dress, short evening gloves. Knowing smile. |
| `bowtie` | South Asian man, neat short beard, mustard cardigan over a white shirt, burgundy bow tie. Calm. |
| `newsboy` | Young woman, short black bob with a fringe, newsboy cap, navy-and-cream striped top, braces. Mischievous. |
| `leather` | Big burly man, shaved head, thick dark beard, brown leather jacket, flat cap. Gentle giant. |
| `fan` | Woman, red hair in a low bun, freckles, emerald velvet dress, folded paper fan. Cool and composed. |
| `carnation` | Latino man, slicked-back black hair, thin moustache, white dinner jacket, red carnation. Charming. |

**Done already:** `lineup-1.png`, plus `-seat` and `-portrait` for the first six.

---

## Codex task prompt

Use one task per batch. Replace `[BATCH]`.

```
Generate art for Imposter 2.0, batch [BATCH].

Read design/v2-3d-v1/ASSET-PROMPTS.md first. Follow "Rules for every image"
and the batch's table exactly: file names, sizes, prompts and checks.

References for every image:
- outputs/imposter-3d-mockups/*.png and outputs/screen-mockups/*.png for
  style, light and the room.
- design/v2-3d-v1/art/lineup-1.png (and lineup-2.png once it exists) and each
  character's existing *-seat.png for faces, hair, skin and outfits.
- For re-renders (topics, rules, cards, results), the old picture named in
  the batch, for the subject only, never its ink style.

Save each image to design/v2-3d-v1/art/<file name>. Don't overwrite an
existing file unless the batch says so. Don't change any other file. Don't
commit.

Check every image with a short Python (PIL) script and regenerate it (up to
3 tries) if a check fails:
- exact size; RGBA with all four corners alpha 0 (except room-back and
  app-icon, which are RGB);
- the batch's own checks;
- no text, letters or numbers anywhere (look at it);
- the style matches the references (look at it).

Then run: python scripts/prepare-art.py
and make outputs/art-review/<batch>.png, a labelled contact sheet of the
batch's images on a dark green background.

Finish with a table: file, size, tries, checks passed, anything you could
not fix.
```

---

## A1 Table kit

The Table is built in layers (BUILD-SPEC §2). The wall and the table are **separate** images so characters can sit between them.

| File | Size | Prompt |
|---|---|---|
| `room-back.png` | 1024x1792, **RGB** | The back of a 1930s detectives' club library at night, seen from a seat at a card table, eye level. Dark bottle-green panelled walls, mahogany bookshelves of old leather books on the left, trailing ivy, a brass armillary sphere on a shelf, a tall arched wooden doorway in shadow at the centre, a lit art-deco brass wall sconce at right with a marble bust on a shelf below it. A brass dome pendant lamp hangs from a cord at the top centre, its bulb glowing warm, with a soft pool of light under it. The lamp's bottom sits at about 30% from the top. Below 58% from the top the image falls to near-black (the table covers it). No table, no people. |
| `room-table.png` | 1024x1024 | The near half of a round card table seen from a seat at it, eye level: green felt with a fine texture, a polished mahogany rim and a thin brass inlay along the edge closest to the viewer. The far edge of the felt is a gentle curve 14% from the top; above it is transparent. The felt is **empty**: no cards, no chips, no ashtray. The rim fills the bottom 16% of the image edge to edge. |
| `hands-first-person.png` | 1536x1024 | First-person view: two relaxed hands resting on a table edge, wrists entering from the bottom corners, dark pinstripe suit cuffs with a hint of white shirt cuff. Hands and cuffs only; no table. |
| `prop-ashtray.png` | 512x512 | A round brass ashtray, seen from slightly above. |
| `prop-chips.png` | 512x512 | A short stack of five brass poker chips with an engraved rim, seen from slightly above. |
| `kit-chip.png` | 512x512 | One brass chip seen straight on, flat face, engraved rim, an **empty** centre (the app writes the number). |
| `kit-ring.png` | 512x512 | A thin round brass ring frame, **transparent inside**, a small highlight at the top left. |
| `kit-seal.png` | 512x512 | A round brass seal stamped with an open eye in relief. |
| `kit-plaque.png` | 1024x256 | An empty horizontal brass plaque with rounded ends and two small screws, flat face. |
| `kit-kraft-slip.png` | 1024x256 | An empty strip of kraft paper with slightly torn short ends, lying flat. |
| `kit-kraft-card.png` | 1024x1024 | An empty square of thick cream card with deckled edges and faint wear, lying flat. |
| `kit-clipping.png` | 1024x640 | An empty, slightly crumpled newspaper clipping with torn edges, cream and aged, faint column lines but **no letters**. |
| `kit-stamp.png` | 768x320 | An empty rubber-stamp rectangle in red ink, rough grungy edge, slightly uneven pressure. |
| `kit-leather.png` | 512x512 | A seamless tileable texture of dark brown leather with fine grain (fills the image, no alpha needed but keep RGBA). |
| `kit-tray.png` | 1024x256 | The top edge of a dark leather card tray: stitched rim with brass corners, seen from above; the lower 60% is plain leather. |
| `kit-tab.png` | 512x160 | An empty small leather tab with stitching and two brass rivets. |
| `kit-pedestal.png` | 1024x512 | A round brass-trimmed wooden pedestal, seen from the front at eye level, empty top. |
| `fx-dust.png` | 128x128 | One soft, glowing warm dust mote, blurred, centred. |
| `fx-confetti.png` | 1024x1024 | A 4x4 grid of 16 separate small gold and cream paper confetti pieces, each centred in its cell, different shapes and tilts. |

**A1 checks:**
- `room-back`: the lamp is centred (within ±3% of the width), and the bottom 40% is darker on average than the top 50%.
- `room-table`: the top 12% is fully transparent and the bottom 16% is opaque across 95% of the width.
- `hands-first-person`: the bottom 2 rows are opaque at both sides, and the top half is mostly transparent.
- Every `kit-*`, `prop-*` and `fx-*`: no letters or numbers.

## A2 First six: the other poses

For `beret`, `brooch`, `moustache`, `glasses`, `cravat`, `monocle`: 18 images.

All seated poses share the existing `<id>-seat.png` framing, so they line up at the table:
- 1024x1536.
- The top of the head 5–12% from the top.
- The head about one fifth of the image height.
- The bottom of the image a **straight horizontal cut at the table edge**, with forearms and hands resting on that line and nothing below it.

| File | Prompt (replace [ID] with the look, e.g. "Beret") |
|---|---|
| `<id>-talk.png` | Same framing, scale and bottom cut as [ID]'s seated image. [ID] is talking: one or both hands lifted in an open, explaining gesture above the table line, mouth open mid-sentence, eyebrows raised. Neutral, not guilty. |
| `<id>-caught.png` | Same framing. [ID] has just been caught bluffing: a sheepish "who, me?" shrug, both palms up, guilty grin, eyes glancing aside. Funny, not sad. |
| `<id>-cheer.png` | Same framing. [ID] celebrating: one fist raised, big delighted grin, leaning back. |

**A2 checks:**
- The bottom 2 rows are opaque across at least 40% of the width.
- The head top is within 2% of the same character's `-seat.png`.
- Corners are transparent.
- The face matches `-seat.png`.

## A3 Second six

1. `lineup-2.png` (1536x1024): pearls, bowtie, newsboy, leather, fan, carnation standing side by side, left to right, full body, same scale and style as `lineup-1.png`. **Check it before going on.**
2. For each of the six, the same framing as A2:
   - `<id>-seat.png`: relaxed, listening, neutral.
   - `<id>-portrait.png` (1024x1024): head and shoulders, slight 3/4 turn, neutral pleasant expression, top of hair 7–14% from the top, shoulders reaching the bottom edge.
   - `<id>-talk.png`, `<id>-caught.png`, `<id>-cheer.png`, as in A2.
3. Also make `<id>-portrait.png` checks for the first six if any is missing.

**A3 checks:**
- Everything A2 checks.
- All twelve `-seat.png` have the bottom cut and head top at nearly the same height (within 2%).

## A4 Roles

Role pictures are **objects**, never people (a look is never a role). 1024x1024, transparent.

| File | Object |
|---|---|
| `role-imposter.png` | A black-and-gold masquerade mask with a single open eye engraved on the brow. |
| `role-accomplice.png` | Two crossed keys tied with a burgundy ribbon. |
| `role-detective.png` | A brass magnifying glass resting on a folded deerstalker cap. |
| `role-judge.png` | A dark wooden gavel on its round block, brass band. |
| `role-decoy.png` | A painted wooden decoy duck. |
| `role-gambler.png` | A pair of ivory dice mid-roll beside a short stack of brass chips. |

And two card frames, 1024x1536:
- `frame-civilian.png`: an ornate cream-and-brass engraved card frame.
- `frame-imposter.png`: the same frame in burgundy and gold.

Each frame has:
- a **transparent rectangular window** from 12% to 62% of the height, 10% in from the sides, for the role picture;
- an empty banner area below it (no text).

**A4 checks:** for frames, the window centre pixel and corners are transparent, and the frame border is opaque.

## A5 Topics and round rules

**Topics:** `topic-<id>.png`, 1024x1024, transparent. One 3D-rendered object or small scene per topic. The subject comes from the old picture `public/art/app/a6-topic-<id>.webp`; keep the subject and change the style.

Ids: animals, body-puberty, celebrations, consent, emotions, everyday-chaos, everyday, food, gaming, hobbies, jobs, movies, music, nature, places, psychology, relationships, sex-education, social-behavior, space-science, sports, technology, travel.

The sensitive topics (body-puberty, consent, relationships, sex-education) stay **tasteful and non-graphic**. Follow the old picture's restraint and [TOPICS.md](../../TOPICS.md).

**Round rules:** `rule-<id>.png`, 1024x1024, transparent. The subject comes from the old picture `public/art/app/a5-rule-<id>.webp`.

Ids: classic, act-it, sound-only, two-truths, if-it-could-talk, sell-it.

## A6 Power cards

- `card-<id>.png`, 1024x1024, transparent, one per card (37). The subject comes from the old picture `public/art/cards/<id>.webp`; keep the subject and change the style. **No people from the cast.** Silhouettes or hands are fine.
- `card-frame-common.png`, `card-frame-rare.png`, `card-frame-golden.png`, 1024x1536:
  - Common: cream and bottle green.
  - Rare: burgundy and brass.
  - Golden: gold with a soft glow.
  - Each has a transparent window from 10% to 58% of the height and an empty name/ability area below it (no text).
- `card-back.png`, 1024x1536: dark green card back with an ornate gold border and a large engraved open eye in the centre, like the mockups' table cards. **Opaque inside its rounded corners; transparent outside them.**

Card ids:
- **Common:** late-arrival, opening-act, put-on-the-spot, anonymous-tip, on-the-record, word-count, cover-story, second-opinion, reshuffle, cold-feet, bluff-card, safety-net, rain-check, clean-hands, cardboard-crown
- **Rare:** private-eye, borrowed-hint, heavy-vote, decoy-contract, double-or-nothing, last-word, jackpot, sealed-alibi, pocket-veto, lawyer-up, objection, wiretap
- **Golden:** master-key, x-ray, golden-ballot, crown-heist, midas-touch, golden-pardon, turncoat, spotlight, shadow, robin-hood

## A7 Results and the end of a session

| File | Size | Subject |
|---|---|---|
| `result-correct.png` | 1024x1024 | brass magnifying glass over a ticked case file (old: `a8-correct`) |
| `result-wrong.png` | 1024x1024 | old: `a8-wrong` |
| `result-caught.png` | 1024x1024 | brass handcuffs, open (old: `a8-caught`) |
| `result-escaped.png` | 1024x1024 | old: `a8-escaped` |
| `result-spotted.png` | 1024x1024 | old: `a8-spotted` |
| `prop-drink.png` | 1024x1024 | an ornate brass goblet with a little dark red drink |
| `prop-dare.png` | 1024x1024 | a lit wooden match with a bright flame |
| `end-podium.png` | 1536x1024 | an empty three-step podium, mahogany with brass edges, middle step highest, seen from the front at eye level |
| `end-trophy.png` | 1024x1024 | a brass two-handled trophy cup |
| `end-crown.png` | 1024x1024 | a small gold crown with soft glow |
| `story-book.png` | 1024x1536 | an open leather scrapbook seen from above, empty cream pages |
| `story-polaroid.png` | 768x896 | an empty instant-photo frame, slightly aged, **transparent photo window** |
| `story-clip.png` | 256x256 | a brass paper clip |
| `app-icon.png` | 1024x1024, **RGB** | an engraved brass seal with an open eye on a deep bottle-green background, centred, bold enough to read at 48 px |

---

## If a result is off

- **Not transparent:** "Same image, with a truly transparent background."
- **A face drifts:** attach the character's `-seat.png` and say "Same character as this, exactly."
- **The seated cut is off:** "Same image, cut straight across at the elbows, hands resting on that line."
- **Text appears:** "Same image, with no text, letters or numbers at all."
