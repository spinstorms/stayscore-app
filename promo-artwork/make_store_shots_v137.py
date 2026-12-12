"""StayOdds App Store screenshots for 1.3.7 (11 Dec 2026): the v10 style (one two-line headline, one iPhone in Apple's
official frame running off the bottom), leading with the strongest screens and adding the 1.3.5 to 1.3.7 features.
Captures: app-store-screenshots/1.3.7/raw (iPhone 17 Pro Max simulator, build 1.3.6 + latest OTA, status bar 9:41) and
promo-artwork/real-dec9-sim (Home, Hotel Eiger, Ask StayOdds from 9 Dec).
  python3 promo-artwork/make_store_shots_v137.py -> app-store-screenshots/1.3.7/iphone-6.9/NN-name.png (1320x2868)
                                                    + app-store-screenshots/1.3.7/contact-sheet.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from make_store_shots_v10 import make, AI_CHIPS

RAW = ROOT.parent / "app-store-screenshots" / "1.3.7" / "raw"
D9 = ROOT / "real-dec9-sim"
OUT = ROOT.parent / "app-store-screenshots" / "1.3.7"
SHOTS = [  # (name, file, line 1 in ink, line 2 in orange, chips)
    ("home", D9 / "iphone-home.png", "Luxury hotels,", "scored honestly.", None),
    ("flight-board", RAW / "flight.png", "Your flight, live", "on the map.", None),
    ("hotel-score", D9 / "iphone-hotel-eiger.png", "One honest score", "for every hotel.", None),
    ("ask", D9 / "iphone-ask.png", "Just ask for", "the stay you want.", AI_CHIPS),
    ("landed", RAW / "landed.png", "Just landed?", "Your belt and your hotel.", None),
    ("taxi-card", RAW / "taxi.png", "Your hotel's address", "in the local language.", None),
    ("directions", RAW / "directions.png", "Directions without", "leaving the app.", None),
    ("wallet", RAW / "wallet.png", "Your stay,", "in Apple Wallet.", None),
    ("bedside-clock", RAW / "bedside.png", "A bedside clock", "with a wake-up alarm.", None),
    ("trip-recap", RAW / "recap.png", "Your trip, in one", "picture to share.", None),
]


def light_status_bar(src: Image.Image, donor: Path) -> Image.Image:
    """The trip recap sheet draws iOS's dark status bar text on black (an app bug, reported). Put the same 9:41 / signal /
    Wi-Fi glyphs back in white, taken from a capture of the same device with the same status bar override."""
    im = src.convert("RGB").copy()
    d = Image.open(donor).convert("L")
    px, dp = im.load(), d.load()
    for y in range(40, 150):
        for x in range(100, 1090):  # time, signal and Wi-Fi; the battery is already drawn in colour
            if dp[x, y] < 110:
                a = (110 - dp[x, y]) / 110
                r, g, b = px[x, y]
                px[x, y] = tuple(int(c + (255 - c) * min(1, a * 1.6)) for c in (r, g, b))
    return im


if __name__ == "__main__":
    W, H = 1320, 2868
    out = OUT / "iphone-6.9"; out.mkdir(parents=True, exist_ok=True)
    for f in out.glob("*.png"): f.unlink()
    imgs = []
    for i, (name, src, l1, l2, chips) in enumerate(SHOTS, 1):
        shot = Image.open(src)
        if name == "trip-recap":
            fixed = RAW / "recap-statusbar.png"
            light_status_bar(shot, RAW / "taxi.png").save(fixed)
            src = fixed
        img = make(src, l1, l2, chips, W, H, i == 1)
        p = out / f"{i:02d}-{name}.png"
        img.convert("RGB").save(p, optimize=True)
        imgs.append(img); print(p)
    # contact sheet: one row, 360 px wide each
    tw = 360; th = int(H * tw / W); gap = 16
    sheet = Image.new("RGB", (gap + len(imgs) * (tw + gap), th + 2 * gap), (255, 255, 255))
    for k, im in enumerate(imgs):
        sheet.paste(im.convert("RGB").resize((tw, th), Image.LANCZOS), (gap + k * (tw + gap), gap))
    sheet.save(OUT / "contact-sheet.png", optimize=True); print(OUT / "contact-sheet.png")
