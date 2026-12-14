"""14 Dec 2026 (email banner, 1.4.3 captures): every clock to 09:00 with fix_status_time.fix, on the Mac with Apple's own
SF fonts (fix_status_time defaults to Inter on Linux). The iOS 27.2 simulator refuses `simctl status_bar --time`.
  python3 promo-artwork/fix_clocks_143.py -> real-dec14-143/*-0900.png"""
import sys
from pathlib import Path
from PIL import Image, ImageFont
ROOT = Path(__file__).resolve().parent; sys.path.insert(0, str(ROOT))
import fix_status_time as fst
SRC = ROOT / "real-dec14-143"
_tt = ImageFont.truetype


def sf(path, weight):
    def make(font, size, *a, **k):
        f = _tt(path, size)
        f.set_variation_by_name(weight)
        return f
    return make


JOBS = [  # file, clock box in pixels, font, weight
    ("home-flight-delayed.png", (120, 55, 320, 140), "/System/Library/Fonts/SFNS.ttf", "Semibold"),
    ("hotel-amangiri-score.png", (120, 55, 320, 140), "/System/Library/Fonts/SFNS.ttf", "Semibold"),
    ("watch-travel-tg917.png", (290, 35, 400, 80), "/System/Library/Fonts/SFCompact.ttf", "Semibold"),
]
for name, box, path, w in JOBS:
    fst.ImageFont.truetype = sf(path, w)
    im, info = fst.fix(Image.open(SRC / name), box)
    out = SRC / name.replace(".png", "-0900.png"); im.save(out); print(out.name, info)
