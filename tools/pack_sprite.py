"""Pack the transparent cutouts into one horizontal WebP sprite strip.

Reads work/selection.json and work/cutout/s00.png ... and writes
  public/hero/headturn.webp   the strip (frames left to right, in strip order)
  public/hero/headturn.json   frame size and which frame is which, for the page
  public/hero/headturn-still.webp/.json   centre + two blink frames only, for
                                          phones and reduce motion

All frames are cropped to the same box (the union of every frame's visible
pixels) so they stay aligned, then scaled so the strip is under MAX_WIDTH px.
WebP quality is lowered step by step until the file is under MAX_BYTES.
"""

import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CUTOUT = ROOT / "work" / "cutout"
OUT_DIR = ROOT / "public" / "hero"
SELECTION = json.loads((ROOT / "work" / "selection.json").read_text())

MAX_WIDTH = 15_900        # hard limit 16,000 px (WebP itself stops at 16,383)
MAX_HEIGHT = 480
MAX_BYTES = 800_000
PAD = 4


def main():
    frames = SELECTION["frames"]
    cutouts = [Image.open(CUTOUT / f"s{pos:02d}.png").convert("RGBA") for pos in range(len(frames))]

    # One crop box for every frame: the union of all visible (alpha > 8) pixels.
    alpha = np.stack([np.asarray(im.getchannel("A")) for im in cutouts]).max(axis=0)
    ys, xs = np.nonzero(alpha > 8)
    w0, h0 = cutouts[0].size
    box = (max(xs.min() - PAD, 0), max(ys.min() - PAD, 0),
           min(xs.max() + 1 + PAD, w0), min(ys.max() + 1 + PAD, h0))
    crop_w, crop_h = box[2] - box[0], box[3] - box[1]

    scale = min(MAX_HEIGHT / crop_h, MAX_WIDTH / (crop_w * len(frames)), 1.0)
    fw, fh = int(crop_w * scale) // 2 * 2, int(crop_h * scale) // 2 * 2

    strip = Image.new("RGBA", (fw * len(frames), fh), (0, 0, 0, 0))
    for pos, im in enumerate(cutouts):
        strip.paste(im.crop(box).resize((fw, fh), Image.LANCZOS), (pos * fw, 0))

    for quality in range(90, 39, -5):
        buf = io.BytesIO()
        strip.save(buf, "WEBP", quality=quality, alpha_quality=min(quality + 10, 100), method=6)
        if buf.tell() <= MAX_BYTES:
            break
    else:
        raise SystemExit(f"could not get under {MAX_BYTES} bytes (last try {buf.tell()} at quality {quality})")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "headturn.webp").write_bytes(buf.getvalue())

    idle = SELECTION["idleIndex"]
    turn = SELECTION["turnCount"]
    meta = {
        "frameWidth": fw,
        "frameHeight": fh,
        "frameCount": len(frames),
        "turnCount": turn,             # frames 0 .. turnCount-1: far-left look -> far-right look
        "idleIndex": idle,             # the centred frame inside that range
        "blinkIndices": SELECTION["blinkIndices"],   # [half closed, closed]
        "sourceFrames": frames,        # frame numbers in the original clip (24 fps)
        "leftSourceFrames": frames[:idle],
        "rightSourceFrames": frames[idle + 1:turn],
    }
    (OUT_DIR / "headturn.json").write_text(json.dumps(meta, indent=2))

    print(f"crop box {box} -> frames {fw}x{fh}")
    print(f"strip {strip.width}x{strip.height}px, {buf.tell():,} bytes at WebP quality {quality}")
    print(f"wrote {OUT_DIR / 'headturn.webp'} and headturn.json")

    # Still mode (phones, reduce motion) only needs the centre frame and the two
    # blink frames, so it gets its own tiny strip: idle, half closed, closed.
    still_frames = [idle, *SELECTION["blinkIndices"]]
    still = Image.new("RGBA", (fw * len(still_frames), fh), (0, 0, 0, 0))
    for pos, i in enumerate(still_frames):
        still.paste(strip.crop((i * fw, 0, (i + 1) * fw, fh)), (pos * fw, 0))
    buf = io.BytesIO()
    still.save(buf, "WEBP", quality=quality, alpha_quality=min(quality + 10, 100), method=6)
    (OUT_DIR / "headturn-still.webp").write_bytes(buf.getvalue())
    still_meta = {
        "frameWidth": fw,
        "frameHeight": fh,
        "frameCount": len(still_frames),
        "turnCount": 1,
        "idleIndex": 0,
        "blinkIndices": [1, 2],
        "sourceFrames": [frames[i] for i in still_frames],
    }
    (OUT_DIR / "headturn-still.json").write_text(json.dumps(still_meta, indent=2))
    print(f"still strip {still.width}x{still.height}px, {buf.tell():,} bytes -> headturn-still.webp")


if __name__ == "__main__":
    main()
