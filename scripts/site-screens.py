"""Turn the capture scripts' PNGs into the website's screens (docs/screens/*.webp).

Run after the three captures (see docs/README.md, "Screenshots"):
    scripts/site-capture.js   -> output/playwright/site/<site name>.png
    scripts/visual-capture.js -> output/playwright/visual-site/<nn>-<screen>.png
                                 (open it at /?capture=site&width=390&height=844&screens=01,02,03,05,06,07,22)
    scripts/power-cards-smoke.js at 390x844 -> output/playwright/cards-390/<nn>-<screen>.png
                                 (its viewport and output folder changed to 390x844 / cards-390)

    python -I scripts/site-screens.py
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs/screens"
PW = ROOT / "output/playwright"
SIZE = (390, 844)

# docs/screens name -> captured PNG
SOURCES = {
    **{name: PW / "site" / f"{name}.png" for name in [
        "cast-lobby", "08-guest-lobby", "rule-revealed", "round-paused", "round-topic-vote", "round-concealed",
        "cast-imposter", "cast-accomplice", "cast-decoy", "cast-detective", "cast-judge", "cast-gambler",
        "round-imposter-card", "round-detective-card", "round-clue-board", "round-settings", "round-ballot",
        "round-your-result", "round-the-room", "17-choose", "turn-loser", "turn-dare-giver", "turn-standings",
    ]},
    **{name: PW / "visual-site" / f"{name}.png" for name in [
        "01-welcome", "02-create", "03-host-setup", "05-scan", "06-wifi", "07-identity", "22-reconnecting",
    ]},
    "cards-draw": PW / "cards-390/01-draw-window.png",
    "cards-drawn": PW / "cards-390/03-revealed.png",
    "cards-hand": PW / "cards-390/07-hand-sheet.png",
    "cards-detail": PW / "cards-390/04-card-detail.png",
    "cards-last-word": PW / "cards-390/09-last-word.png",
    "cards-story": PW / "cards-390/15-story.png",
}


def main() -> int:
    missing = [str(p.relative_to(ROOT)) for p in SOURCES.values() if not p.exists()]
    if missing:
        print("Missing captures:\n  " + "\n  ".join(missing))
        return 1
    for name, src in SOURCES.items():
        with Image.open(src) as im:
            im = im.convert("RGB")
            im = im.resize(SIZE, Image.LANCZOS) if im.size != SIZE and im.width > SIZE[0] else im.crop((0, 0, *SIZE))
            im.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)
    total = sum((OUT / f"{n}.webp").stat().st_size for n in SOURCES)
    print(f"wrote {len(SOURCES)} screens, {total / 1e6:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
