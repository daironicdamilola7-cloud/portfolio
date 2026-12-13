"""Copy the portfolio's images and CV into public/, sized and compressed for the web.

Source: C:/Users/dairo/Documents/my-site/content (the originals stay untouched).
Output: public/img/*.webp, public/Damilola-Iromini-CV.pdf, and public/img/sizes.json
(the width and height of each image, used for the <img> width/height attributes).
"""

import json
import shutil
from pathlib import Path

from PIL import Image

SRC = Path("C:/Users/dairo/Documents/my-site/content")
ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "public" / "img"

# name: (source file, crop box or None, max width, WebP quality)
JOBS = {
    # The About photo: the subject sits in the right half, so crop a square from there.
    "about-photo": ("hero-window.jpg", (1120, 0, 2560, 1440), 960, 80),
    "tonephraser-home": ("tonephraser-1.png", None, 1400, 85),
    "tonephraser-tiers": ("tonephraser-2.png", None, 1400, 85),
    "tonephraser-rewrite": ("tonephraser-rewrite.png", None, 900, 85),
    "controlm-workflow": ("controlm-1.png", None, 1400, 85),
    # Cut the "Trusted by leading Nigerian schools" line off the bottom: it isn't a claim we can back up.
    "classfeeds-home": ("classfeeds-1.png", "bottom:48", 1400, 85),
    "autopulse-signin": ("autopulse-1.png", None, 1400, 85),
}


def main():
    IMG.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, (src, crop, max_w, quality) in JOBS.items():
        im = Image.open(SRC / src)
        im = im.convert("RGB")
        if isinstance(crop, tuple):
            im = im.crop(crop)
        elif isinstance(crop, str) and crop.startswith("bottom:"):
            im = im.crop((0, 0, im.width, im.height - int(crop.split(":")[1])))
        if im.width > max_w:
            im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
        out = IMG / f"{name}.webp"
        im.save(out, "WEBP", quality=quality, method=6)
        sizes[name] = {"width": im.width, "height": im.height, "bytes": out.stat().st_size}
        print(f"{name:22} {im.width}x{im.height}  {out.stat().st_size / 1024:.0f} KB")

    # The CV with the phone number hidden and the Comdata dates fixed (cv-1.pdf), not cv.pdf.
    shutil.copyfile(SRC / "cv-1.pdf", ROOT / "public" / "Damilola-Iromini-CV.pdf")
    print("cv-1.pdf -> public/Damilola-Iromini-CV.pdf")

    (IMG / "sizes.json").write_text(json.dumps(sizes, indent=2))


if __name__ == "__main__":
    main()
