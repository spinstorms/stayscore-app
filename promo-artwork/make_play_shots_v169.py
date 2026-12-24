"""Google Play store pictures for 1.6.9 (24 Dec 2026). Every capture is from 1.6.9 (91) on the Pixel 10 Pro Fold emulator:
outer screen 1080 x 2364 for the phone set, inner screen open for the foldable set (portrait) and the tablet set (landscape).
Oliver's rule: always screenshot the latest version. The Explore list is left out of the foldable and tablet sets because
its narrow list column cuts hotel names with "…" on 1.6.9; the Compare map takes its place.
  .venv-art/bin/python promo-artwork/make_play_shots_v169.py -> promo-artwork/play-169/{phone,foldable,tablet}/"""
import sys
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_play_shots as mps  # noqa: E402
import make_play_shots_v149  # noqa: E402,F401  (sets the shield clean-up for the outer screen)
from make_site_android_149 import clean_shield  # noqa: E402

C = ROOT / "play-169" / "captures"
OUT = ROOT / "play-169"
PHONE = [("home", "Luxury hotels,", "scored honestly."), ("compare", "Two hotels?", "See which wins."),
         ("compare-map", "See how far", "each one is."), ("splash", "A top-scoring hotel", "every time you open."),
         ("hotel", "One honest score", "for every hotel."), ("trip", "Plan the whole trip,", "flights included."),
         ("flight", "Your flight, live", "on the map."), ("widgets", "Your trip and hotels", "on your home screen.")]
FOLD = [("fold/fo-home.png", "02-home-4x3", (0, 0, 2076, 1557), 1), ("fold/fo-comparemap.png", "01-compare-map-1x1", (0, 0, 2076, 2076), 1),
        ("phone/home.png", "03-folded-home-10x16", (0, 0, 1080, 1728), 2), ("fold/fo-trips.png", "04-trip-1x1", (0, 0, 2076, 2076), 1),
        ("fold/fo-map.png", "05-map-1x1", (0, 0, 2076, 2076), 1), ("fold/fo-compare.png", "06-compare-1x1", (0, 0, 2076, 2076), 1),
        ("phone/hotel.png", "07-folded-hotel-10x16", (0, 0, 1080, 1728), 2)]
TAB = [("Home", "01-home", 0), ("Trips", "02-trips", 0), ("Compare", "03-compare", 0), ("CompareMap", "04-compare-map", 110), ("Map", "05-map", 0)]


def shield(img, kind):
    if kind == 1:
        return clean_shield(img, 240, 296, 44, 94)
    if kind == 2:
        return clean_shield(img, 164, 220, 40, 112)
    return clean_shield(img, 300, 352, 44, 94)


if __name__ == "__main__":
    for d in ("phone", "foldable", "tablet"):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    for n, (name, a, b) in enumerate(PHONE, 1):
        src = C / "phone" / f"{name}.png"
        if src.exists():
            mps.make(src, a, b, 1440, 2560, n == 1).convert("RGB").save(OUT / "phone" / f"v169-phone-{n}-{name}.png", optimize=True)
    for src, name, box, kind in FOLD:
        shield(Image.open(C / src).convert("RGB"), kind).crop(box).save(OUT / "foldable" / f"v169-fold-{name}.jpg", quality=93)
    for src, name, top in TAB:
        im = Image.open(C / "tablet" / f"ta-{src}.png").convert("RGB")
        (im if top else shield(im, 3)).crop((0, top, 2152, top + 1210)).save(OUT / "tablet" / f"v169-tablet-{name}.png", optimize=True)
    print("done")
