"""The two Passport pictures for the App Store (25 Dec 2026), same look as make_store_compare_166.py. Captures: iPhone 17
simulator, the 1.7.1 design, 9:41, made-up trips.
  .venv-art/bin/python promo-artwork/make_store_passport_171.py -> final-passport-171/iphone-6.9/ (1320 x 2868), iphone-6.1/"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_store_shots_v10 as v10  # noqa: E402

v10.BEZEL = ROOT / "apple-bezels" / "iphone-17-pro-max-cosmic-orange.png"
OUT = ROOT / "final-passport-171"
for name, a, b in (("01-passport", "Every flight,", "on one globe."), ("02-hotel-passport", "Every stay,", "in one passport.")):
    for size, W, H in (("iphone-6.9", 1320, 2868), ("iphone-6.1", 1206, 2622)):
        (OUT / size).mkdir(parents=True, exist_ok=True)
        v10.make(OUT / "captures" / f"iphone-{name}.png", a, b, None, W, H, False).convert("RGB").save(OUT / size / f"{name}.png", optimize=True)
