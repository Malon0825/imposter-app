"""Turn the design PNGs into the WebP art the app ships.

Sources stay in design/*/art (full-size PNGs from the artist). The app gets
WebP at twice the size each piece is shown on a phone, so browser guests,
who load everything from the host over Wi-Fi, download a few MB, not ~90.

    python scripts/prepare-art.py           # write what's missing or stale
    python scripts/prepare-art.py --check   # fail if anything is missing, orphaned or over budget

2.0 art (design/v2-3d-v1/art, named as in its ASSET-PROMPTS.md) goes to
public/art/v2 with a manifest.json that lists every file's size and its
loading group, so the app can fetch one phase's art ahead of time.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
CARD_SRC = ROOT / "design/power-cards-v1/art"
APP_SRC = ROOT / "design/app-revamp-v1/art"
CARD_OUT = ROOT / "public/art/cards"
APP_OUT = ROOT / "public/art/app"
V2_SRC = ROOT / "design/v2-3d-v1/art"
V2_OUT = ROOT / "public/art/v2"
MANIFEST = V2_OUT / "manifest.json"
QUALITY = 82
# All shipped art together must stay under this. Browser guests only fetch
# what their screens show; web-guest-smoke.js checks what they download.
BUDGET = 25 * 1024 * 1024

# Cards: full size is shown about 300px wide, the hand size about 104px.
CARD_SIZES = {"": 600, "-sm": 208}
# App art: target width per brief slot (A1-A12), twice its on-screen width.
APP_WIDTH = {
    "a1": 800, "a2": 720, "a3": 720, "a4": 720, "a12": 720,
    "a5": 640, "a7": 560, "a11": 480, "a8": 400, "a9": 400, "a10": 400,
    "a6": 256,
}
# The app icon (A13) goes through Tauri's icon generator, not public/.
SKIP = {"a13-app-icon.png"}

# 2.0 art: the longer side in px, about twice its largest size on a phone.
LOOKS = ("beret", "brooch", "moustache", "glasses", "cravat", "monocle",
         "pearls", "bowtie", "newsboy", "leather", "fan", "carnation")
# Seats are small at the table; only the verdict poses fill a takeover.
POSES = {"seat": 720, "talk": 720, "caught": 1080, "cheer": 1080, "portrait": 320}
# First match wins, so exact names come before their prefix.
V2_SIZE = [
    ("room-back", 1536), ("room-table", 1024), ("hands-", 1024),
    ("fx-confetti", 512), ("fx-", 256), ("kit-", 768), ("prop-", 512),
    ("role-", 640), ("frame-", 900), ("topic-", 512), ("rule-", 640),
    ("card-frame-", 900), ("card-back", 900), ("card-", 600),
    ("result-", 512), ("end-", 1024), ("story-", 768),
]
# Sources that are references, not app art. The icon goes through Tauri.
V2_SKIP = ("lineup-", "app-icon")
# Made from another piece: drawers sit on a blurred room, never a live blur.
BLUR = {"room-back-blur.webp": ("room-back.png", 384)}
# Loading groups (BUILD-SPEC.md, stage map). First match wins.
V2_GROUPS = [
    ("prop-drink", "results"), ("prop-dare", "results"), ("result-", "results"),
    ("room-", "table"), ("hands-", "table"), ("prop-", "table"), ("kit-", "table"),
    ("fx-", "table"), ("role-", "roles"), ("frame-", "roles"), ("topic-", "topics"),
    ("rule-", "rules"), ("card-", "cards"), ("end-", "end"), ("story-", "end"),
]


def card_jobs() -> list[tuple[Path, Path, int]]:
    """Cards are named by id; a card that moved tiers keeps only its newest art."""
    rank = {"common": 0, "rare": 1, "golden": 2}
    best: dict[str, Path] = {}
    for src in sorted(CARD_SRC.glob("*.png")):
        if src.name == "card-back.png":
            card_id, tier = "card-back", "back"
        else:
            tier, _, card_id = src.stem.partition("-")
        if card_id in best:
            old_tier = best[card_id].stem.partition("-")[0]
            # Sealed Alibi and Pocket Veto moved from Common to Rare in v11.
            if rank.get(tier, -1) < rank.get(old_tier, -1):
                continue
        best[card_id] = src
    return [
        (src, CARD_OUT / f"{card_id}{suffix}.webp", width)
        for card_id, src in sorted(best.items())
        for suffix, width in CARD_SIZES.items()
    ]


def app_jobs() -> list[tuple[Path, Path, int]]:
    jobs = []
    for src in sorted(APP_SRC.glob("*.png")):
        if src.name in SKIP:
            continue
        slot = src.stem.split("-")[0]
        if slot not in APP_WIDTH:
            sys.exit(f"No target width for {src.name}: add its slot to APP_WIDTH.")
        jobs.append((src, APP_OUT / f"{src.stem}.webp", APP_WIDTH[slot]))
    return jobs


def v2_jobs() -> list[tuple[Path, Path, int]]:
    jobs = []
    for src in sorted(V2_SRC.glob("*.png")):
        name = src.stem
        # seat-side poses were dropped for the two-row Table (BUILD-SPEC §4).
        if name.startswith(V2_SKIP) or name.endswith("-seat-side"):
            continue
        look, _, pose = name.partition("-")
        if look in LOOKS:
            if pose not in POSES:
                sys.exit(f"Unknown pose in {src.name}: use one of {', '.join(POSES)}.")
            jobs.append((src, V2_OUT / f"{name}.webp", POSES[pose]))
            continue
        width = next((w for prefix, w in V2_SIZE if name.startswith(prefix)), None)
        if width is None:
            sys.exit(f"No target size for {src.name}: name it as in design/v2-3d-v1/ASSET-PROMPTS.md.")
        jobs.append((src, V2_OUT / f"{name}.webp", width))
        # HUD sizes are much smaller than the full-screen illustrations.
        if name.startswith(("role-", "result-", "prop-drink", "prop-dare")):
            jobs.append((src, V2_OUT / f"{name}-sm.webp", 320))
        # The ballot can show 23 topics. Send thumbnails, even on a cold cache.
        if name.startswith("topic-"):
            jobs.append((src, V2_OUT / f"{name}-sm.webp", 160))
        # Card pictures and the back also show small in Your cards.
        if name.startswith("card-") and not name.startswith("card-frame-"):
            jobs.append((src, V2_OUT / f"{name}-sm.webp", CARD_SIZES["-sm"]))
    for out_name, (src_name, width) in BLUR.items():
        if (V2_SRC / src_name).exists():
            jobs.append((V2_SRC / src_name, V2_OUT / out_name, width))
    return jobs


def v2_group(name: str) -> str:
    look = name.split("-")[0]
    if look in LOOKS:
        return f"look:{look}"
    return next(group for prefix, group in V2_GROUPS if name.startswith(prefix))


def manifest(jobs: list[tuple[Path, Path, int]]) -> str:
    """Every shipped 2.0 file with its size, and the files in each loading group."""
    files: dict[str, dict[str, int]] = {}
    groups: dict[str, list[str]] = {}
    for out in sorted({out for _, out, _ in jobs if out.parent == V2_OUT and out.exists()}):
        with Image.open(out) as im:
            files[out.name] = {"bytes": out.stat().st_size, "w": im.width, "h": im.height}
        groups.setdefault(v2_group(out.stem), []).append(out.name)
    return json.dumps({"version": 1, "files": files, "groups": groups}, indent=1) + "\n"


def broken(out: Path) -> bool:
    """An empty or unreadable WebP: an interrupted write leaves one behind."""
    try:
        with Image.open(out) as im:
            im.verify()
        return False
    except Exception:
        return True


def stale(src: Path, out: Path) -> bool:
    return not out.exists() or out.stat().st_mtime < src.stat().st_mtime or broken(out)


# Common and Rare art is a cut-out on a transparent square whose empty margin
# varies from piece to piece, so some drawings looked small in the same frame.
# Trim each to its drawing plus an even margin; the card then fits it whole.
# Golden art is a round medallion and the back fills its card: leave those.
TRIM_MARGIN = 0.03


def trims(src: Path) -> bool:
    return src.parent == CARD_SRC and src.stem.partition("-")[0] in ("common", "rare")


def convert(src: Path, out: Path, width: int) -> None:
    with Image.open(src) as im:
        im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
        if trims(src) and im.mode == "RGBA":
            # Ignore faint haze so a stray near-clear pixel can't widen the box.
            box = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
            if box:
                pad = round(max(box[2] - box[0], box[3] - box[1]) * TRIM_MARGIN)
                im = im.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(im.width, box[2] + pad), min(im.height, box[3] + pad)))
        # The longer side gets the target size, so a tall trimmed drawing
        # keeps as much detail as a wide one.
        if max(im.size) > width:
            scale = width / max(im.size)
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        if out.name in BLUR:
            im = im.filter(ImageFilter.GaussianBlur(6))
        out.parent.mkdir(parents=True, exist_ok=True)
        im.save(out, "WEBP", quality=QUALITY, method=6)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    jobs = card_jobs() + app_jobs() + v2_jobs()
    wanted = {out for _, out, _ in jobs}
    todo = [job for job in jobs if stale(job[0], job[1])]
    extra = [p for d in (CARD_OUT, APP_OUT, V2_OUT) if d.exists() for p in d.glob("*.webp") if p not in wanted]
    v2 = [out for _, out, _ in jobs if out.parent == V2_OUT]
    if args.check:
        # Only missing files count here: after a clone, file times say nothing
        # about which side is newer.
        problems = [f"missing: {out.relative_to(ROOT)}" for _, out, _ in jobs if not out.exists()]
        problems += [f"broken (empty or unreadable): {out.relative_to(ROOT)}" for _, out, _ in jobs if out.exists() and broken(out)]
        problems += [f"not from any source: {p.relative_to(ROOT)}" for p in extra]
        current = MANIFEST.read_text(encoding="utf-8") if MANIFEST.exists() else ""
        if v2 and current != manifest(jobs):
            problems.append(f"out of date: {MANIFEST.relative_to(ROOT)} (run without --check)")
    else:
        for src, out, width in todo:
            convert(src, out, width)
        for p in extra:
            p.unlink()
        if v2:
            MANIFEST.write_text(manifest(jobs), encoding="utf-8")
        problems = []
    total = sum(out.stat().st_size for out in wanted if out.exists())
    if total > BUDGET:
        problems.append(f"art is {total / 1e6:.1f} MB, over the {BUDGET / 1e6:.1f} MB budget")
    cards = sum(1 for _, out, _ in jobs if out.parent == CARD_OUT and not out.stem.endswith("-sm"))
    v2_total = sum(out.stat().st_size for out in v2 if out.exists())
    print(f"{len(jobs)} files ({cards} cards incl. the back, {len(jobs) - 2 * cards - len(v2)} app pieces, "
          f"{len(v2)} 2.0 pieces), {len(todo) if not args.check else 0} written, "
          f"{total / 1e6:.2f} MB total ({v2_total / 1e6:.2f} MB of it 2.0)")
    for problem in problems:
        print("  ", problem)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
