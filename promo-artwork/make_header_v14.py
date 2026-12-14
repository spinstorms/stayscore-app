"""App Store header + search results art v14 (10 Dec 2026). Oliver: the art "should also include Apple Watch and iPhone
Duo... show that there's more going on than just a normal app... add a few more features". v12/v13 chalet + headline,
now with three of Apple's own device frames (iPhone 17 Pro with Ask StayOdds, iPhone Duo open on the Kyoto brand-pin
map, Apple Watch Ultra with the check-in complication) and a column of feature chips. Real screenshots only.
  python3 promo-artwork/make_header_v14.py [uncharted-itinerary-live path] -> final-v14/*.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "apple-bezels"))
from make_store_shots_v9 import font
from make_header_v11 import phone, shadow
from make_header_v12 import backdrop, shade, chip
from make_header_v13 import watch, headline, NEAR, CHECKIN
from bezel import compose

OUT = ROOT / "final-v14"; OUT.mkdir(exist_ok=True)
DUO_BEZEL = ROOT / "apple-bezels" / "iphone-duo-open-landscape.png"
DUO_SHOT = Image.open(ROOT / "real-dec5-duo" / "map-kyoto-brand-pins.png")
FEATURES = ["Apple Intelligence", "Live hotel prices", "Live Activities", "Widgets & Watch"]

def duo(width, angle=0):
    d = compose(DUO_BEZEL, DUO_SHOT); s = width / d.width
    d = d.resize((width, int(d.height * s)), Image.LANCZOS)
    return d.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else d

def put(img, obj, x, y, blur, alpha=140):
    shadow(img, obj, x, y, blur, alpha); img.paste(obj, (x, y), obj)

def search():
    W, H = 3840, 2560
    img = backdrop(W, H, 16); shade(img, 900, 2100, 185)
    d = ImageDraw.Draw(img); x0, y0, size = 230, 230, 290
    headline(d, x0, y0, size)
    y = int(y0 + 3 * size * 1.06 + 90)
    for i, f in enumerate(FEATURES):
        chip(img, x0, y + i * 185, 150, f)
    fs = font(250, "heavy"); d.text((x0, H - 230), "4,000+", font=fs, fill="white", anchor="ls")
    d.text((x0 + d.textlength("4,000+", font=fs) + 40, H - 240), "luxury hotels", font=font(120, "demi"), fill="white", anchor="ls")
    put(img, phone(2500, -5), 2620, 140, 80)
    put(img, duo(1800, -3), 1980, 1180, 70)
    put(img, watch(CHECKIN, 840, 6), 1200, 1230, 60)
    img.save(OUT / "stayodds-search-3840x2560.png"); print(OUT / "stayodds-search-3840x2560.png")

def header():
    W, H = 3840, 1646
    img = backdrop(W, H, 12, .55); shade(img, 1500, 2300, 120)
    d = ImageDraw.Draw(img); sx, sy, sw, sh = 1097, 493, 1646, 661   # centre safe area
    size = 118; tx, ty = sx, sy - 20
    headline(d, tx, ty, size)
    cy = int(ty + 3 * size * 1.06 + 34)
    chip(img, tx, cy, 78, "Apple Intelligence"); chip(img, tx, cy + 96, 78, "Live prices · Watch · Widgets")
    dv = phone(1500, -5); px, py = sx + sw - dv.width + 40, sy - 210
    du = duo(1000, 4); put(img, du, 40, (H - du.height) // 2 + 40, 50)
    put(img, dv, px, py, 50)
    put(img, watch(NEAR, 640, 5), px + dv.width - 170, sy + sh - 520, 40, 100)
    img.save(OUT / "stayodds-header-3840x1646.png"); print(OUT / "stayodds-header-3840x1646.png")

if __name__ == "__main__":
    search(); header()
