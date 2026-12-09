"""App Store header + search results art v10 (10 Dec 2026, for 1.3.1, AI first), after studying trivago, Hotels.com,
Expedia, Agoda and the luxury apps in App Store search:
- search results art 3840x2560 (it REPLACES the screenshots in search): trivago's layout. Real hotel photo, cream wash on
  the left, three-line headline, AI chips, one big tilted iPhone (Apple's official frame) running off the bottom, one badge.
- product page header 3840x1646: the photo full width; a short phrase and the phone inside Apple's centre art safe area
  (1646x661 at x1097 y493), because iPhone crops the sides and puts the icon/name over the bottom.
Apple's rules: one clear idea, short phrase, no prices/discounts, no URLs, no awards, no other platforms' logos.
  python3 promo-artwork/make_header_v10.py -> final-v10/stayodds-search-3840x2560.png, stayodds-header-3840x1646.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from make_store_shots_v9 import font, compose, BEZEL, INK, ORANGE
from make_store_shots_v10 import sparkle, AI_CHIPS

PHOTO = ROOT.parent / "assets" / "images" / "hero" / "maldives.jpg"
ASK = ROOT / "real-dec9-sim" / "iphone-ask.png"
CREAM = (248, 241, 232)
OUT = ROOT / "final-v10"

def cover(W, H, shift=0.5):
    bg = Image.open(PHOTO).convert("RGB"); s = max(W / bg.width, H / bg.height)
    bg = bg.resize((int(bg.width * s) + 1, int(bg.height * s) + 1), Image.LANCZOS)
    x = int((bg.width - W) * shift); y = (bg.height - H) // 2
    return bg.crop((x, y, x + W, y + H))

def phone(height, angle):
    dv = compose(str(BEZEL), Image.open(ASK))
    dv = dv.resize((int(dv.width * height / dv.height), height), Image.LANCZOS)
    return dv.rotate(angle, resample=Image.BICUBIC, expand=True)

def drop_shadow(img, dv, x, y, blur, alpha=120):
    a = dv.split()[3].point(lambda v: min(v, alpha))
    sh = Image.new("L", img.size, 0); sh.paste(a, (x + int(blur * .3), y + int(blur * .5)))
    img.paste(Image.new("RGB", img.size, (20, 30, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(blur)))

def chip_row(img, x, y, h, labels, gap):
    d = ImageDraw.Draw(img); f = font(int(h * .47), "demi"); pad = int(h * .42); ic = int(h * .5)
    for t in labels:
        w = pad + ic + int(h * .2) + d.textlength(t, font=f) + pad
        d.rounded_rectangle((x, y, x + w, y + h), radius=h / 2, fill=(255, 255, 255), outline=(240, 200, 178), width=4)
        sparkle(d, x + pad + ic / 2, y + h / 2, ic / 2, ORANGE)
        d.text((x + pad + ic + int(h * .2), y + h / 2), t, font=f, fill=INK, anchor="lm")
        x += w + gap

def badge(img, cx, cy, r, lines):
    d = ImageDraw.Draw(img); import math
    pts = [(cx + (r if k % 2 == 0 else r * .9) * math.cos(math.pi * k / 16), cy + (r if k % 2 == 0 else r * .9) * math.sin(math.pi * k / 16)) for k in range(32)]
    d.polygon(pts, fill=ORANGE)
    big, small = font(int(r * .36), "heavy"), font(int(r * .2), "demi")
    d.text((cx, cy - r * .12), lines[0], font=big, fill="white", anchor="ms")
    d.text((cx, cy + r * .08), lines[1], font=small, fill="white", anchor="mt")
    d.text((cx, cy + r * .32), lines[2], font=small, fill="white", anchor="mt")

def search():
    W, H = 3840, 2560
    img = cover(W, H, .75)
    wash = Image.new("L", (W, H), 0); wd = ImageDraw.Draw(wash)
    for x in range(W):
        wd.line([(x, 0), (x, H)], fill=int(245 if x < W * .40 else max(0, 245 - (x - W * .40) / (W * .22) * 245)))
    img.paste(Image.new("RGB", (W, H), CREAM), (0, 0), wash)
    d = ImageDraw.Draw(img)
    x0, y0, size = 250, 300, 290
    for i, (t, c) in enumerate((("Just ask for", INK), ("the stay", ORANGE), ("you want.", ORANGE))):
        d.text((x0, y0 + i * size * 1.08), t, font=font(size, "bold"), fill=c)
    chip_row(img, x0, int(y0 + 3 * size * 1.08 + 90), 150, AI_CHIPS[:2], 36)
    chip_row(img, x0, int(y0 + 3 * size * 1.08 + 90 + 186), 150, AI_CHIPS[2:], 36)
    badge(img, 820, 1980, 330, ("3,900+", "luxury", "hotels"))
    dv = phone(2650, -7)
    px, py = 2120, 330
    drop_shadow(img, dv, px, py, 70)
    img.paste(dv, (px, py), dv)
    img.save(OUT / "stayodds-search-3840x2560.png"); print(OUT / "stayodds-search-3840x2560.png")

def header():
    W, H = 3840, 1646
    img = cover(W, H, .5)
    img = ImageEnhance.Brightness(img).enhance(.82)
    # soft dark glow behind the phrase so white text reads over sea and sky
    g = Image.new("L", (W, H), 0); ImageDraw.Draw(g).ellipse((900, 300, 2300, 1350), fill=150)
    img.paste(Image.new("RGB", (W, H), (10, 25, 35)), (0, 0), g.filter(ImageFilter.GaussianBlur(220)))
    d = ImageDraw.Draw(img)
    sx, sy, sw, sh = 1097, 493, 1646, 661           # Apple's art safe area
    size = 124; tx = sx + 10; ty = sy + 30
    for i, (t, c) in enumerate((("Just ask for", "white"), ("the stay", (255, 190, 150)), ("you want.", (255, 190, 150)))):
        d.text((tx, ty + i * size * 1.08), t, font=font(size, "bold"), fill=c)
    chip_row(img, tx, int(ty + 3 * size * 1.08 + 40), 80, AI_CHIPS[:1], 20)
    dv = phone(1500, -6)
    px = sx + sw - dv.width + 60; py = sy - 170
    drop_shadow(img, dv, px, py, 50)
    img.paste(dv, (px, py), dv)
    img.save(OUT / "stayodds-header-3840x1646.png"); print(OUT / "stayodds-header-3840x1646.png")

if __name__ == "__main__":
    search(); header()
