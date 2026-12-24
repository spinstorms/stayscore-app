"""The two Compare pictures for the App Store (24 Dec 2026): the v10 look, one iPhone in Apple's official frame
(apple-bezels/iphone-17-pro-max-cosmic-orange.png). Captures: iPhone 17 Pro Max simulator, the 1.6.6 design, 9:41.
  .venv-art/bin/python promo-artwork/make_store_compare_166.py -> final-compare-166/iphone-6.9/ (1320 x 2868), iphone-6.1/"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_store_shots_v10 as v10  # noqa: E402

v10.BEZEL = ROOT / "apple-bezels" / "iphone-17-pro-max-cosmic-orange.png"
OUT = ROOT / "final-compare-166"
for name, a, b in (("01-compare", "Two hotels?", "See which wins."), ("02-compare-map", "See how far", "each one is.")):
    for size, W, H in (("iphone-6.9", 1320, 2868), ("iphone-6.1", 1206, 2622)):
        (OUT / size).mkdir(parents=True, exist_ok=True)
        v10.make(OUT / "captures" / f"iphone-{name}.png", a, b, None, W, H, False).convert("RGB").save(OUT / size / f"{name}.png", optimize=True)
