"""14 Dec 2026: the newest screens (real-dec14-143, captured from the 1.4.3 code, clocks 09:00) as
  1. App Store art source in the v9 formula (headline + one iPhone in Apple's frame): final-v143/iphone-6.9 and iphone-6.1
  2. website images for the press kit, /app/ and the guide: <site>/assets/app-page/framed-143/*.webp
  python3 promo-artwork/make_shots_143.py [site repo]"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "apple-bezels"))
import make_store_shots_v9 as v9
from bezel import compose

SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/Users/oliver/tmp/uncharted-itinerary-live")
SRC = ROOT / "real-dec14-143"
PHONE = ROOT / "apple-bezels" / "iphone-17-pro-cosmic-orange.png"
WATCH = ROOT / "apple-bezels" / "watch-ultra-4-natural-orange.png"
STORE = [  # file, line 1 in ink, line 2 in orange
    ("home-flight-delayed-0900.png", "Flight day,", "sorted."),
    ("hotel-amangiri-score-0900.png", "One honest score", "for every hotel."),
]
WEB = SITE / "assets" / "app-page" / "framed-143"


def store():
    for folder, (W, H) in (("iphone-6.9", (1320, 2868)), ("iphone-6.1", (1206, 2622))):
        out = ROOT / "final-v143" / folder; out.mkdir(parents=True, exist_ok=True)
        for i, (f, l1, l2) in enumerate(STORE, 1):
            p = out / f"{i:02d}-{f.split('-0900')[0]}.jpg"
            v9.make(SRC / f, l1, l2, W, H, False).save(p, quality=92); print(p)
            if folder == "iphone-6.1":
                v9.make(SRC / f, l1, l2, W, H, False).resize((600, 1304), Image.LANCZOS).save(WEB / f"store-{f.split('-0900')[0]}.webp", quality=86)


def framed(bezel, shot, width):
    d = compose(str(bezel), Image.open(shot)); return d.resize((width, int(d.height * width / d.width)), Image.LANCZOS)


def web():
    WEB.mkdir(parents=True, exist_ok=True); (WEB / "full").mkdir(exist_ok=True)
    for f in ("home-flight-delayed", "hotel-amangiri-score"):
        framed(PHONE, SRC / f"{f}-0900.png", 600).save(WEB / f"{f}.webp", quality=88)
        framed(PHONE, SRC / f"{f}-0900.png", 1300).save(WEB / "full" / f"{f}.webp", quality=90)
    framed(WATCH, SRC / "watch-travel-tg917-0900.png", 420).save(WEB / "watch-travel-tg917.webp", quality=90)
    la = Image.open(SRC / "la-crop-raw.png").convert("RGB"); la = la.crop((6, 6, la.width - 6, la.height - 6))
    m = Image.new("L", la.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, la.width - 1, la.height - 1), radius=70, fill=255)
    out = Image.new("RGBA", la.size, (0, 0, 0, 0)); out.paste(la, (0, 0), m)
    out.resize((900, int(la.height * 900 / la.width)), Image.LANCZOS).save(WEB / "live-activity-tg917.webp", quality=90)
    for p in sorted(WEB.rglob("*.webp")): print(p, Image.open(p).size)


if __name__ == "__main__":
    web(); store()
