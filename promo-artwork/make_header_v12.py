"""App Store header + search results art v12 (10 Dec 2026). Oliver on v11: the orange hides the places; use a softly
blurred real location instead, and make sure things are big enough on a phone. Measured on iPhone 17 Pro (402 pt):
search art shows ~362 pt wide, so 1 pt ~ 10.6 px of a 3840 px image. Rule here: nothing that must be read under ~10 pt
(~110 px); headline ~30 pt. So: fewer, bigger things. Headline, two chips, 4,000+, the phone and two big result cards.
Background: Le Chalet d'Adrien, Verbier (a real StayOdds hotel, site assets/card-photos), matching the ski chalet query.
  python3 promo-artwork/make_header_v12.py [uncharted-itinerary-live path] -> final-v12/*.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from make_store_shots_v9 import font, INK, ORANGE
from make_header_v11 import phone, card, shadow, CARDS, SITE
from make_store_shots_v10 import sparkle

BG = SITE / "assets" / "card-photos" / "le-chalet-dadrien.webp"
OUT = ROOT / "final-v12"; OUT.mkdir(exist_ok=True)

def backdrop(W, H, blur, shift_y=.5):
    bg = Image.open(BG).convert("RGB"); s = max(W / bg.width, H / bg.height) * 1.04
    bg = bg.resize((int(bg.width * s), int(bg.height * s)), Image.LANCZOS)
    x = (bg.width - W) // 2; y = int((bg.height - H) * shift_y)
    bg = bg.crop((x, y, x + W, y + H)).filter(ImageFilter.GaussianBlur(blur))
    return ImageEnhance.Color(ImageEnhance.Brightness(bg).enhance(.92)).enhance(1.1)

def shade(img, x_from, x_to, a):
    W, H = img.size; m = Image.new("L", (W, H)); d = ImageDraw.Draw(m)
    for x in range(W):
        t = 1 - min(1, max(0, (x - x_from) / (x_to - x_from))); d.line([(x, 0), (x, H)], fill=int(a * t))
    img.paste(Image.new("RGB", (W, H), (18, 14, 12)), (0, 0), m)

def chip(img, x, y, h, label):
    d = ImageDraw.Draw(img); f = font(int(h * .46), "demi"); pad = int(h * .42); ic = int(h * .5)
    w = pad + ic + int(h * .2) + d.textlength(label, font=f) + pad
    d.rounded_rectangle((x, y, x + w, y + h), radius=h / 2, fill=(255, 255, 255))
    sparkle(d, x + pad + ic / 2, y + h / 2, ic / 2, ORANGE)
    d.text((x + pad + ic + int(h * .2), y + h / 2), label, font=f, fill=INK, anchor="lm")
    return x + w

def search():
    W, H = 3840, 2560
    img = backdrop(W, H, 16); shade(img, 900, 2300, 175)
    d = ImageDraw.Draw(img); x0, y0, size = 230, 260, 330
    for i, (t, c) in enumerate((("Just ask for", "white"), ("the stay", (255, 196, 160)), ("you want.", (255, 196, 160)))):
        d.text((x0, y0 + i * size * 1.06), t, font=font(size, "bold"), fill=c)
    y = int(y0 + 3 * size * 1.06 + 90)
    chip(img, x0, y, 165, "Apple Intelligence"); chip(img, x0, y + 200, 165, "Free & private")
    fs = font(250, "heavy"); d.text((x0, H - 230), "4,000+", font=fs, fill="white", anchor="ls")
    d.text((x0 + d.textlength("4,000+", font=fs) + 40, H - 240), "luxury hotels", font=font(120, "demi"), fill="white", anchor="ls")
    dv = phone(2700, -5); px, py = 2420, 240
    shadow(img, dv, px, py, 80); img.paste(dv, (px, py), dv)
    for (slug, n, pl, sc), (cx, cy, ang) in zip(CARDS[:2], ((1880, 1020, 4), (1960, 1640, -3))):
        c = card(slug, n, pl, sc, 1150, ang); shadow(img, c, cx, cy, 50, 130); img.paste(c, (cx, cy), c)
    img.save(OUT / "stayodds-search-3840x2560.png"); print(OUT / "stayodds-search-3840x2560.png")

def header():
    W, H = 3840, 1646
    img = backdrop(W, H, 12, .55); shade(img, 1500, 2300, 140)
    d = ImageDraw.Draw(img); sx, sy, sw, sh = 1097, 493, 1646, 661
    size = 124; tx, ty = sx, sy + 10
    for i, (t, c) in enumerate((("Just ask for", "white"), ("the stay", (255, 196, 160)), ("you want.", (255, 196, 160)))):
        d.text((tx, ty + i * size * 1.06), t, font=font(size, "bold"), fill=c)
    chip(img, tx, int(ty + 3 * size * 1.06 + 40), 84, "Apple Intelligence")
    dv = phone(1500, -5); px, py = sx + sw - dv.width + 40, sy - 210
    shadow(img, dv, px, py, 50); img.paste(dv, (px, py), dv)
    img.save(OUT / "stayodds-header-3840x1646.png"); print(OUT / "stayodds-header-3840x1646.png")

if __name__ == "__main__":
    search(); header()
