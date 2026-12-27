"""App Store pictures for 1.7.9 (27 Dec 2026): calm pages mixed with prices, weather and flights (Oliver: "I don't want to
make it look like it's a simple app"). Captures: iPhone 17 Pro simulator, 1.7.9 design, 9:41, the app's own example trip.
02, 09 and 10 are the 1.7.1 pictures of screens that have not changed.
  .venv-art/bin/python promo-artwork/make_store_shots_179.py -> app-store-screenshots/1.7.9/iphone-6.9 and iphone-6.1"""
import shutil
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_store_shots_v10 as v10  # noqa: E402

v10.BEZEL = ROOT / "apple-bezels" / "iphone-17-pro-max-cosmic-orange.png"
OUT, OLD = ROOT.parent / "app-store-screenshots" / "1.7.9", ROOT.parent / "app-store-screenshots" / "1.7.1"
NEW = [
    ("01-home", "home", "Luxury hotels,", "scored honestly."),
    ("03-prices", "prices", "A year of prices,", "week by week."),
    ("04-weather", "weather", "Weather and price,", "month by month."),
    ("05-hotel-score", "score", "One honest score", "for every hotel."),
    ("06-compare", "compare3", "Two or three hotels?", "See which wins."),
    ("07-where-next", "trips", "Not sure where?", "Start with the month."),
    ("08-flights", "flights", "All your flights,", "on one globe."),
]
KEEP = [("02-flight-board", "02-flight-board"), ("09-hotel-passport", "07-hotel-passport"), ("10-ask", "08-ask")]
for size, W, H in (("iphone-6.9", 1320, 2868), ("iphone-6.1", 1206, 2622)):
    (OUT / size).mkdir(parents=True, exist_ok=True)
    for name, cap, a, b in NEW:
        v10.make(ROOT / "captures-179" / f"iphone-{cap}.png", a, b, None, W, H, name.startswith("01")).convert("RGB").save(OUT / size / f"{name}.png", optimize=True)
    for name, old in KEEP:
        shutil.copy(OLD / size / f"{old}.png", OUT / size / f"{name}.png")
