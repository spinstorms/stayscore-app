"""App Store header + search results art v13 (10 Dec 2026). Oliver: "we have lots of really good screenshots on the
Apple Watch, which are missing from the art". v12 (chalet, "Just ask for the stay you want.") plus a real Apple Watch
Ultra screenshot in Apple's own Watch Ultra frame (promo-artwork/apple-bezels), beside the iPhone.
Same readability rule as v12: nothing that must be read under ~10 pt on a phone (~110 px at 3840 wide).
  python3 promo-artwork/make_header_v13.py [uncharted-itinerary-live path] -> final-v13/*.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "apple-bezels"))
from make_store_shots_v9 import font
from make_header_v11 import phone, card, shadow, CARDS
from make_header_v12 import backdrop, shade, chip
from bezel import compose

OUT = ROOT / "final-v13"; OUT.mkdir(exist_ok=True)
BEZEL = ROOT / "apple-bezels" / "watch-ultra-4-natural-orange.png"
NEAR = Image.open(ROOT / "real-dec5" / "watch-best-near-you.png")
CHECKIN = Image.open(ROOT / "real-dec5" / "watch-checkin.png")


def watch(shot, height, angle=0):
    w = compose(BEZEL, shot)
    s = height / w.height
    w = w.resize((int(w.width * s), height), Image.LANCZOS)
    return w.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else w


def headline(d, x0, y0, size):
    for i, (t, c) in enumerate((("Just ask for", "white"), ("the stay", (255, 196, 160)), ("you want.", (255, 196, 160)))):
        d.text((x0, y0 + i * size * 1.06), t, font=font(size, "bold"), fill=c)


def search():
    W, H = 3840, 2560
    img = backdrop(W, H, 16); shade(img, 900, 2300, 175)
    d = ImageDraw.Draw(img); x0, y0, size = 230, 260, 330
    headline(d, x0, y0, size)
    y = int(y0 + 3 * size * 1.06 + 90)
    nx = chip(img, x0, y, 165, "Apple Intelligence"); chip(img, x0, y + 200, 165, "Free & private")
    fs = font(250, "heavy"); d.text((x0, H - 230), "4,000+", font=fs, fill="white", anchor="ls")
    d.text((x0 + d.textlength("4,000+", font=fs) + 40, H - 240), "luxury hotels", font=font(120, "demi"), fill="white", anchor="ls")
    dv = phone(2700, -5); px, py = 2420, 240
    shadow(img, dv, px, py, 80); img.paste(dv, (px, py), dv)
    # one result card (the second one now sits under the Watch)
    slug, n, pl, sc = CARDS[0]
    c = card(slug, n, pl, sc, 1150, 4); shadow(img, c, 1880, 1020, 50, 130); img.paste(c, (1880, 1020), c)
    wt = watch(CHECKIN, 1050, 6); wx, wy = 2000, 1440
    shadow(img, wt, wx, wy, 60, 140); img.paste(wt, (wx, wy), wt)
    img.save(OUT / "stayodds-search-3840x2560.png"); print(OUT / "stayodds-search-3840x2560.png")


def header():
    W, H = 3840, 1646
    img = backdrop(W, H, 12, .55); shade(img, 1500, 2300, 140)
    d = ImageDraw.Draw(img); sx, sy, sw, sh = 1097, 493, 1646, 661
    size = 124; tx, ty = sx, sy + 10
    headline(d, tx, ty, size)
    chip(img, tx, int(ty + 3 * size * 1.06 + 40), 84, "Apple Intelligence")
    dv = phone(1500, -5); px, py = sx + sw - dv.width + 40, sy - 210
    wt = watch(NEAR, 640, 5); wx, wy = px + dv.width - 170, sy + sh - wt.height + 120
    shadow(img, dv, px, py, 50); img.paste(dv, (px, py), dv)
    shadow(img, wt, wx, wy, 40, 100); img.paste(wt, (wx, wy), wt)
    img.save(OUT / "stayodds-header-3840x1646.png"); print(OUT / "stayodds-header-3840x1646.png")


if __name__ == "__main__":
    search(); header()
