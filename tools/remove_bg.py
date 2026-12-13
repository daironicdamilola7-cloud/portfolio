"""Remove the background from the selected frames.

Reads work/selection.json and work/frames/, writes transparent PNGs to
work/cutout/ (named by strip position, s00.png ...), plus two review images:
  - work/cutout_sheet.png: every cutout on a dark backdrop, where leftover
    grey background shows up clearly
  - work/hair_check.png: the hair of three frames enlarged 2x on dark and
    on mid-green backdrops

Usage: python tools/remove_bg.py [model]   (default model: birefnet-portrait)
The model is downloaded on first use to %USERPROFILE%\\.u2net.
"""

import json
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parent.parent
FRAMES = ROOT / "work" / "frames"
CUTOUT = ROOT / "work" / "cutout"
SELECTION = json.loads((ROOT / "work" / "selection.json").read_text())

DARK = (24, 24, 28)
GREEN = (60, 140, 90)


def on_backdrop(rgba, colour):
    bg = Image.new("RGBA", rgba.size, colour + (255,))
    return Image.alpha_composite(bg, rgba).convert("RGB")


def main():
    model = sys.argv[1] if len(sys.argv) > 1 else "birefnet-portrait"
    CUTOUT.mkdir(parents=True, exist_ok=True)
    print(f"loading model {model} (downloads on first use)...", flush=True)
    session = new_session(model)

    frames = SELECTION["frames"]
    start = time.time()
    cutouts = []
    for pos, i in enumerate(frames):
        src = Image.open(FRAMES / f"f{i:03d}.png").convert("RGB")
        out = remove(src, session=session, post_process_mask=True)
        out.save(CUTOUT / f"s{pos:02d}.png")
        cutouts.append(out)
        print(f"  {pos + 1}/{len(frames)}  f{i}  {time.time() - start:.0f}s", flush=True)

    # Whole-strip review on a dark backdrop.
    thumb, cols = 180, 11
    rows = -(-len(cutouts) // cols)
    sheet = Image.new("RGB", (cols * thumb, rows * thumb), DARK)
    font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 15)
    draw = ImageDraw.Draw(sheet)
    for pos, img in enumerate(cutouts):
        x, y = (pos % cols) * thumb, (pos // cols) * thumb
        sheet.paste(on_backdrop(img, DARK).resize((thumb, thumb), Image.LANCZOS), (x, y))
        draw.text((x + 3, y + 1), f"{pos}: f{frames[pos]}", fill="white", font=font)
    sheet.save(ROOT / "work" / "cutout_sheet.png")

    # Hair close-ups: far-left, idle, far-right; top 360x300 of each, enlarged 2x.
    picks = [0, SELECTION["idleIndex"], SELECTION["turnCount"] - 1]
    box = (180, 0, 540, 300)
    w, h = (box[2] - box[0]) * 2, (box[3] - box[1]) * 2
    check = Image.new("RGB", (w * len(picks), h * 2))
    for col, pos in enumerate(picks):
        crop = cutouts[pos].crop(box).resize((w, h), Image.LANCZOS)
        check.paste(on_backdrop(crop, DARK), (col * w, 0))
        check.paste(on_backdrop(crop, GREEN), (col * w, h))
    check.save(ROOT / "work" / "hair_check.png")
    print(f"done in {time.time() - start:.0f}s -> work/cutout/, work/cutout_sheet.png, work/hair_check.png")


if __name__ == "__main__":
    main()
