"""Pick the frames for the head-turn sprite.

Reads the cropped frames in work/frames (f000.png ... f240.png, 24 fps) and
writes work/selection.json plus work/selected_sheet.png for review.

Strip order: far-left look -> ... -> centre (idle) -> ... -> far-right look,
followed by the blink frames. "Left" and "right" are the viewer's.

Frame ranges were read off full-speed contact sheets of the clip:
  - right turn, eyes open: 18-62   (0.75-2.58 s; blinks at 12-17 and 63-70)
  - left turn, eyes open:  139-181 (5.79-7.54 s; blinks at 130-138 and 182-190)
  - idle (centre):         228     (9.50 s)
  - blink frames:          219 (half closed), 222 (closed)  (9.13 / 9.25 s)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FRAMES = ROOT / "work" / "frames"
OUT_JSON = ROOT / "work" / "selection.json"
OUT_SHEET = ROOT / "work" / "selected_sheet.png"

RIGHT_RANGE = range(18, 63)
LEFT_RANGE = range(139, 182)
IDLE = 228
BLINKS = [219, 222]          # half closed, fully closed
PER_SIDE = 15                # target frames on each side of centre
PEAK_FRACTION = 0.97         # the turn "arrives" once it reaches 97% of its max
MIN_STEP = 0.6               # drop a pick closer than this to the previous one


def load_small(i):
    """Grey 128x128 float copy of frame i, used only for measuring change."""
    img = Image.open(FRAMES / f"f{i:03d}.png").convert("L").resize((128, 128), Image.BILINEAR)
    return np.asarray(img, dtype=np.float32)


def diff(a, b):
    return float(np.mean(np.abs(a - b)))


def pick_side(frame_range, idle_img):
    """Frames from centre to the furthest turn, evenly spaced by visual change."""
    frames = list(frame_range)
    imgs = {i: load_small(i) for i in frames}
    dist = {i: diff(imgs[i], idle_img) for i in frames}

    # Keep only the outward turn: stop once the head first gets close to its
    # furthest position, so the "holding" frames after it don't get mixed in.
    peak = max(dist.values())
    end = next(i for i in frames if dist[i] >= PEAK_FRACTION * peak)
    ramp = [i for i in frames if i <= end]

    # Spread the picks evenly along the path the image travels, not evenly in time.
    steps = [0.0] + [diff(imgs[a], imgs[b]) for a, b in zip(ramp, ramp[1:])]
    cum = np.cumsum(steps)
    targets = np.linspace(0, cum[-1], PER_SIDE)
    picks = []
    for t in targets:
        i = ramp[int(np.argmin(np.abs(cum - t)))]
        if i not in picks:
            picks.append(i)

    # Drop near-duplicates of the previous pick (always keep the furthest turn).
    kept = [picks[0]]
    for i in picks[1:]:
        if diff(imgs[i], imgs[kept[-1]]) >= MIN_STEP or i == picks[-1]:
            kept.append(i)
    return kept, {i: round(dist[i], 2) for i in ramp}, end


def main():
    idle_img = load_small(IDLE)
    right, right_dist, right_end = pick_side(RIGHT_RANGE, idle_img)
    left, left_dist, left_end = pick_side(LEFT_RANGE, idle_img)

    order = list(reversed(left)) + [IDLE] + right   # far-left -> centre -> far-right
    strip = order + BLINKS
    selection = {
        "fps": 24,
        "frames": strip,
        "turnCount": len(order),
        "idleIndex": len(left),                 # position of the idle frame in the strip
        "blinkIndices": [len(order), len(order) + 1],
        "left": list(reversed(left)),
        "right": right,
        "notes": {
            "rightRampEnds": right_end,
            "leftRampEnds": left_end,
        },
    }
    OUT_JSON.write_text(json.dumps(selection, indent=2))

    # Review sheet: every strip frame in order, labelled with its role.
    thumb = 180
    cols = 11
    rows = -(-len(strip) // cols)
    sheet = Image.new("RGB", (cols * thumb, rows * thumb), "black")
    font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 15)
    draw = ImageDraw.Draw(sheet)
    for pos, i in enumerate(strip):
        x, y = (pos % cols) * thumb, (pos // cols) * thumb
        sheet.paste(Image.open(FRAMES / f"f{i:03d}.png").resize((thumb, thumb), Image.LANCZOS), (x, y))
        role = "IDLE" if i == IDLE else "BLINK" if i in BLINKS else "L" if i in left else "R"
        label = f"{pos}: f{i} {role}"
        draw.rectangle([x, y, x + 9 * len(label), y + 19], fill=(0, 0, 0))
        draw.text((x + 3, y + 1), label, fill="white", font=font)
    sheet.save(OUT_SHEET)

    print(f"left  ({len(left)}): {list(reversed(left))}   ramp ends at f{left_end}")
    print(f"idle  : {IDLE}")
    print(f"right ({len(right)}): {right}   ramp ends at f{right_end}")
    print(f"blink : {BLINKS}")
    print(f"strip : {len(strip)} frames -> {OUT_JSON.relative_to(ROOT)}, {OUT_SHEET.relative_to(ROOT)}")
    print("distance from idle, right ramp:", right_dist)
    print("distance from idle, left ramp: ", left_dist)


if __name__ == "__main__":
    main()
