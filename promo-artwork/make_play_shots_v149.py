"""StayOdds Google Play phone screenshots for 1.4.9 (17 Dec 2026): the make_play_shots.py look (two-line headline, one
Android phone in Google's official frame) with the new design. Captures: promo-artwork/real-dec17-android (Pixel 10 Pro Fold
emulator, outer screen 1080 x 2364, StayOdds with the latest over-the-air update, demo-mode status bar 09:00).
  python3 promo-artwork/make_play_shots_v149.py -> promo-artwork/final-play-149/phone/NN-name.png (1440 x 2560)"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_play_shots as mps  # noqa: E402
from make_play_shots import make  # noqa: E402


def clean_status(img):
    """This emulator's clock ends at x 152 and its shield icon sits at x 172 to 212: blend across the icon only."""
    px = img.load()
    x0, x1 = 164, 220
    for y in range(40, 112):
        a, b = px[x0, y], px[x1, y]
        for x in range(x0 + 1, x1):
            t = (x - x0) / (x1 - x0)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img


mps.clean_status = clean_status

SRC = ROOT / "real-dec17-android"
OUT = ROOT / "final-play-149" / "phone"
SHOTS = [  # (name, file, line 1 in ink, line 2 in orange)
    ("home", SRC / "home.png", "Luxury hotels,", "scored honestly."),
    ("tonights-score", SRC / "splash2.png", "A top-scoring hotel", "every time you open."),
    ("hotel-score", SRC / "hotel.png", "One honest score", "for every hotel."),
    ("trip", SRC / "trips.png", "Plan the whole trip,", "flights included."),
    ("flight", SRC / "flight3.png", "Your flight, live", "on the map."),
    ("explore", SRC / "explore.png", "4,000+ luxury hotels", "to explore."),
    ("map", SRC / "map.png", "Every hotel", "on a 3D globe."),
    ("compare", SRC / "compare.png", "Two hotels?", "See which wins."),
    ("widgets", ROOT / "real-dec9-android" / "widgets.png", "Your trip and hotels", "on your home screen."),
]

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob("*.png"): f.unlink()
    for n, (name, src, l1, l2) in enumerate(SHOTS, 1):
        p = OUT / f"{n:02d}-{name}.png"
        make(src, l1, l2, 1440, 2560, n == 1).convert("RGB").save(p, optimize=True); print(p)
