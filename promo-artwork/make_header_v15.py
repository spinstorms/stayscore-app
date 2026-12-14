"""App Store header + search results art v15 (11 Dec 2026). Oliver: the Duo art should show the folded features, "something
like after you've landed: going through the airport, or on the way to the hotel", not the flight board.
v14 (chalet, "Just ask for the stay you want.", iPhone with Ask StayOdds scores, Apple Watch) plus the iPhone Duo folded
shut (Apple's closed-portrait frame) showing the real taxi card: Capella Bangkok's address in Thai for the driver, with
its brand logo. Captured on the Duo simulator 11 Dec (real-dec11-duo/). The directions sheet and the landed board were
tried and left out: both had a visible bug on the folded screen (see the commit message).
  python3 promo-artwork/make_header_v15.py [uncharted-itinerary-live path] -> final-v15/*.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "apple-bezels"))
from make_store_shots_v9 import font, INK, ORANGE
from make_header_v11 import phone, shadow
from make_header_v12 import backdrop, shade, chip
from make_header_v13 import watch, headline, NEAR, CHECKIN
from bezel import compose

OUT = ROOT / "final-v15"; OUT.mkdir(exist_ok=True)
CLOSED = ROOT / "apple-bezels" / "iphone-duo-closed-portrait.png"
TAXI = Image.open(ROOT / "real-dec11-duo" / "duo-closed-taxi-card.png")
FEATURES = ["Apple Intelligence", "Live hotel prices", "Taxi card in the local language", "Folded or open on iPhone Duo"]
PEACH = (255, 196, 160)


def folded(height, angle=0):
    d = compose(CLOSED, TAXI); s = height / d.height
    d = d.resize((int(d.width * s), height), Image.LANCZOS)
    return d.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else d


def put(img, obj, x, y, blur, alpha=140):
    shadow(img, obj, x, y, blur, alpha); img.paste(obj, (x, y), obj)


def bubble(img, x, y, size, lines, tail="right"):
    """White speech tag, ink + orange text, tail pointing down-right at the folded Duo."""
    d = ImageDraw.Draw(img); f = font(size, "bold"); pad = int(size * .55); lh = int(size * 1.12)
    w = int(max(d.textlength(t, font=f) for t, _ in lines) + 2 * pad); h = lh * len(lines) + 2 * pad - int(size * .12)
    sh = Image.new("L", img.size, 0); ImageDraw.Draw(sh).rounded_rectangle((x, y + 18, x + w, y + h + 18), radius=size * .6, fill=110)
    img.paste(Image.new("RGB", img.size, (40, 12, 0)), (0, 0), sh.filter(ImageFilter.GaussianBlur(30)))
    d.rounded_rectangle((x, y, x + w, y + h), radius=size * .6, fill="white")
    t = int(size * .45); tx = x + w - pad * 2 if tail == "right" else x + pad * 2
    d.polygon([(tx - t, y + h - 1), (tx + t, y + h - 1), (tx + (t * .6 if tail == "right" else -t * .6), y + h + t * 1.3)], fill="white")
    for i, (txt, col) in enumerate(lines):
        d.text((x + pad, y + pad + i * lh), txt, font=f, fill=col)
    return w, h


CAPTION = [("Just landed?", INK), ("Show the driver.", ORANGE)]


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
    put(img, phone(2400, -5), 2720, 130, 80)
    du = folded(1400, -4); dx, dy = 2010, H - du.height + 90
    put(img, du, dx, dy, 80, 160)
    put(img, watch(CHECKIN, 700, 7), 3190, 1760, 60)
    bubble(img, dx - 40, dy - 300, 96, CAPTION, "left")
    img.save(OUT / "stayodds-search-3840x2560.png"); print(OUT / "stayodds-search-3840x2560.png")


def header():
    W, H = 3840, 1646
    img = backdrop(W, H, 12, .55); shade(img, 1500, 2300, 120)
    d = ImageDraw.Draw(img); sx, sy, sw, sh = 1097, 493, 1646, 661   # centre safe area
    size = 118; tx, ty = sx, sy - 20
    headline(d, tx, ty, size)
    cy = int(ty + 3 * size * 1.06 + 34)
    chip(img, tx, cy, 78, "Apple Intelligence"); chip(img, tx, cy + 96, 78, "Taxi card · iPhone Duo · Watch")
    dv = phone(1500, -5); px, py = sx + sw - dv.width + 40, sy - 210
    du = folded(1200, -4); ux, uy = 120, (H - du.height) // 2 + 90
    put(img, du, ux, uy, 50, 150)
    bubble(img, ux + du.width - 150, 120, 62, CAPTION, "left")
    put(img, dv, px, py, 50)
    put(img, watch(NEAR, 640, 5), px + dv.width - 170, sy + sh - 520, 40, 100)
    img.save(OUT / "stayodds-header-3840x1646.png"); print(OUT / "stayodds-header-3840x1646.png")


def contact():
    a = Image.open(OUT / "stayodds-search-3840x2560.png"); b = Image.open(OUT / "stayodds-header-3840x1646.png")
    W = 1800; pad = 60
    a = a.resize((W, int(a.height * W / a.width)), Image.LANCZOS); b = b.resize((W, int(b.height * W / b.width)), Image.LANCZOS)
    tile = Image.open(ROOT / "real-dec11-duo" / "duo-closed-taxi-card.png").convert("RGB")
    sheet = Image.new("RGB", (W + 2 * pad, pad * 5 + a.height + b.height + 140), (247, 239, 229)); d = ImageDraw.Draw(sheet)
    d.text((pad, pad), "StayOdds header art v15 · folded iPhone Duo with the taxi card", font=font(48, "bold"), fill=INK)
    y = pad + 100
    for im, label in ((a, "Search results art 3840 x 2560"), (b, "App Store / website / press header 3840 x 1646 (centre safe area 1646 x 661)")):
        sheet.paste(im, (pad, y)); d.text((pad, y + im.height + 10), label, font=font(30, "demi"), fill=(110, 104, 98)); y += im.height + pad + 20
    sheet.save(OUT / "contact-sheet-v15.png"); print(OUT / "contact-sheet-v15.png")


if __name__ == "__main__":
    search(); header(); contact()
