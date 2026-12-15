#!/usr/bin/env python3
"""Make small WebP copies of blog and landmark cover photos for the home page.

The originals in public/images/blog and public/images/landmarks are 160-770 KB
JPEGs. Phones on slow connections only need a 480 px or 960 px wide copy.
Writes public/images/covers/<name>-480.webp and -960.webp.

Run after adding or replacing a cover photo:
    python3 scripts/build-cover-thumbs.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / "public" / "images"
OUT = ROOT / "covers"
WIDTHS = (480, 960)

OUT.mkdir(exist_ok=True)
for folder in ("blog", "landmarks"):
    for src in sorted((ROOT / folder).glob("*.jpg")):
        with Image.open(src) as im:
            im = im.convert("RGB")
            for width in WIDTHS:
                w = min(width, im.width)
                h = round(im.height * w / im.width)
                dest = OUT / f"{src.stem}-{width}.webp"
                im.resize((w, h), Image.LANCZOS).save(dest, "WEBP", quality=68, method=6)
                print(f"{dest.relative_to(ROOT.parent.parent)}  {dest.stat().st_size // 1024} KB")
