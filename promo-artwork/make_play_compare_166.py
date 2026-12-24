"""The two Compare pictures for Google Play (24 Dec 2026), in the make_play_shots.py look and Google's official frame.
  .venv-art/bin/python promo-artwork/make_play_compare_166.py -> promo-artwork/final-compare-166/play-0N-*.png (1440 x 2560)"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_play_shots as mps  # noqa: E402


def clean_status(img):
    """blend across the emulator's shield icon beside the clock"""
    px = img.load()
    x0, x1 = 142, 204
    for y in range(36, 116):
        a, b = px[x0, y], px[x1, y]
        for x in range(x0 + 1, x1):
            t = (x - x0) / (x1 - x0)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img


mps.clean_status = clean_status
OUT = ROOT / "final-compare-166"
for name, a, b in (("play-01-compare", "Two hotels?", "See which wins."), ("play-02-compare-map", "See how far", "each one is.")):
    mps.make(OUT / "captures" / f"{name}.png", a, b, 1440, 2560, False).convert("RGB").save(OUT / f"{name}.png", optimize=True)
