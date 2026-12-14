"""App Store header + search results art v11 (10 Dec 2026). Oliver on v10: say 4,000+ (the app lists 4,119 hotels), give
things room, and stop using the Maldives photo as the only background. So:
- background = a tilted wall of real StayOdds hotel photos (site repo assets/thumbs, 800x450) under a strong StayOdds
  orange wash: shows the 4,000+ hotels and uses a bold brand colour, like Expedia's yellow or Booking's blue in search.
- the real Ask StayOdds capture in Apple's official frame, with three of its real results (photo, name, StayOdds % as
  on the screen) floating out of it, the way Expedia / Hotels.com pop cards out of their phones.
- search results art 3840x2560 (it replaces the screenshots in search); header 3840x1646 with the phrase, phone and one
  card inside Apple's centre art safe area (1646x661 at x1097 y493).
  python3 promo-artwork/make_header_v11.py [path to uncharted-itinerary-live]  -> final-v11/*.png"""
import random, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from make_store_shots_v9 import font, compose, BEZEL, INK, ORANGE
from make_store_shots_v10 import sparkle, AI_CHIPS

SITE = Path(sys.argv[1] if len(sys.argv) > 1 else Path.home() / "tmp" / "uncharted-itinerary-live")
THUMBS = SITE / "assets" / "thumbs"
ASK = ROOT / "real-dec9-sim" / "iphone-ask.png"
OUT = ROOT / "final-v11"; OUT.mkdir(exist_ok=True)
# three results exactly as the capture shows them
CARDS = [("zannier-le-chalet", "Zannier Le Chalet", "Megève, France", "97%"),
         ("kempinski-palace-engelberg", "Kempinski Palace Engelberg", "Engelberg, Switzerland", "94%"),
         ("gstaad-palace", "Gstaad Palace", "Gstaad, Switzerland", "93%")]
DEEP = (176, 52, 14)

def wall(W, H, seed, tile=560, gap=26, angle=-12):
    files = sorted(THUMBS.glob("*.webp")); random.Random(seed).shuffle(files)
    big = int(max(W, H) * 1.6); th = int(tile * 9 / 16)
    canvas = Image.new("RGB", (big, big), DEEP); k = 0
    for row, y in enumerate(range(0, big, th + gap)):
        off = (row % 2) * (tile // 2)
        for x in range(-off, big, tile + gap):
            im = Image.open(files[k % len(files)]).convert("RGB").resize((tile, th), Image.LANCZOS); k += 1
            m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, tile - 1, th - 1), radius=28, fill=255)
            canvas.paste(im, (x, y), m)
    canvas = canvas.rotate(angle, resample=Image.BICUBIC)
    c = (big - W) // 2, (big - H) // 2
    return canvas.crop((c[0], c[1], c[0] + W, c[1] + H))

def wash(img, left_a, right_a, split=.5):
    W, H = img.size; m = Image.new("L", (W, H)); d = ImageDraw.Draw(m)
    for x in range(W):
        t = min(1, max(0, (x - W * split * .6) / (W * split)))
        d.line([(x, 0), (x, H)], fill=int(left_a + (right_a - left_a) * t))
    grad = Image.new("RGB", (W, H)); gd = ImageDraw.Draw(grad)
    for y in range(H):  # orange at the top, deeper towards the bottom
        t = y / H; gd.line([(0, y), (W, y)], fill=tuple(int(ORANGE[i] * (1 - t) + DEEP[i] * t) for i in range(3)))
    img.paste(grad, (0, 0), m)
    return img

def shadow(img, obj, x, y, blur, alpha=140, dy=.5):
    a = obj.split()[3].point(lambda v: min(v, alpha)); s = Image.new("L", img.size, 0)
    s.paste(a, (x, y + int(blur * dy))); img.paste(Image.new("RGB", img.size, (60, 15, 0)), (0, 0), s.filter(ImageFilter.GaussianBlur(blur)))

def phone(height, angle):
    dv = compose(str(BEZEL), Image.open(ASK))
    dv = dv.resize((int(dv.width * height / dv.height), height), Image.LANCZOS)
    return dv.rotate(angle, resample=Image.BICUBIC, expand=True)

def card(slug, name, place, score, w, angle):
    h = int(w * .34); r = int(h * .16); ph = h - 2 * int(h * .1); pw = int(ph * 1.25); pad = int(h * .1)
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=r, fill=(255, 255, 255, 255))
    p = Image.open(THUMBS / f"{slug}.webp").convert("RGB"); s = max(pw / p.width, ph / p.height)
    p = p.resize((int(p.width * s) + 1, int(p.height * s) + 1), Image.LANCZOS)
    p = p.crop(((p.width - pw) // 2, (p.height - ph) // 2, (p.width - pw) // 2 + pw, (p.height - ph) // 2 + ph))
    m = Image.new("L", (pw, ph), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, pw - 1, ph - 1), radius=int(r * .8), fill=255)
    c.paste(p, (pad, pad), m)
    tx = pad * 2 + pw; f1 = font(int(h * .2), "bold")
    while d.textlength(name, font=f1) > w - tx - pad: f1 = font(f1.size - 2)
    d.text((tx, pad + h * .06), name, font=f1, fill=INK)
    d.text((tx, pad + h * .06 + f1.size * 1.25), place, font=font(int(h * .13), "medium"), fill=(110, 104, 98))
    d.text((tx, h - pad), score, font=font(int(h * .3), "heavy"), fill=ORANGE, anchor="ls")
    d.text((tx + d.textlength(score, font=font(int(h * .3), "heavy")) + h * .05, h - pad - h * .03), "StayOdds", font=font(int(h * .11), "demi"), fill=(150, 140, 130), anchor="ls")
    return c.rotate(angle, resample=Image.BICUBIC, expand=True)

def chips(img, x, y, h, labels, gap, vertical=False):
    d = ImageDraw.Draw(img); f = font(int(h * .46), "demi"); pad = int(h * .42); ic = int(h * .5)
    for t in labels:
        w = pad + ic + int(h * .2) + d.textlength(t, font=f) + pad
        d.rounded_rectangle((x, y, x + w, y + h), radius=h / 2, fill=(255, 255, 255))
        sparkle(d, x + pad + ic / 2, y + h / 2, ic / 2, ORANGE)
        d.text((x + pad + ic + int(h * .2), y + h / 2), t, font=f, fill=INK, anchor="lm")
        if vertical: y += h + gap
        else: x += w + gap
    return y

def search():
    W, H = 3840, 2560
    img = wash(wall(W, H, 7), 238, 150, .55)
    d = ImageDraw.Draw(img)
    x0, y0, size = 260, 330, 280
    for i, t in enumerate(("Just ask for", "the stay", "you want.")):
        d.text((x0, y0 + i * size * 1.08), t, font=font(size, "bold"), fill="white")
    y = chips(img, x0, int(y0 + 3 * size * 1.08 + 110), 140, AI_CHIPS, 34, vertical=True)
    fs = font(210, "heavy"); sy0 = H - 250
    d.text((x0, sy0), "4,000+", font=fs, fill="white", anchor="ls")
    d.text((x0 + d.textlength("4,000+", font=fs) + 36, sy0 - 8), "luxury hotels", font=font(92, "demi"), fill=(255, 226, 205), anchor="ls")
    dv = phone(2600, -6); px, py = 2380, 300
    shadow(img, dv, px, py, 80)
    img.paste(dv, (px, py), dv)
    for (slug, n, pl, sc), (cx, cy, ang) in zip(CARDS, ((1880, 860, 4), (1990, 1360, -3), (1900, 1860, 3))):
        c = card(slug, n, pl, sc, 920, ang); shadow(img, c, cx, cy, 45, 120); img.paste(c, (cx, cy), c)
    img.convert("RGB").save(OUT / "stayodds-search-3840x2560.png"); print(OUT / "stayodds-search-3840x2560.png")

def header():
    W, H = 3840, 1646
    img = wash(wall(W, H, 11, tile=480), 215, 175, .5)
    d = ImageDraw.Draw(img)
    sx, sy, sw, sh = 1097, 493, 1646, 661
    size = 118; tx, ty = sx, sy + 10
    for i, t in enumerate(("Just ask for", "the stay", "you want.")):
        d.text((tx, ty + i * size * 1.08), t, font=font(size, "bold"), fill="white")
    chips(img, tx, int(ty + 3 * size * 1.08 + 44), 78, AI_CHIPS[:1], 16)
    dv = phone(1480, -6); px, py = sx + sw - dv.width + 40, sy - 200
    shadow(img, dv, px, py, 50); img.paste(dv, (px, py), dv)
    c = card(*CARDS[0], 640, 4); cx, cy = px - 330, sy + sh - c.height - 10
    shadow(img, c, cx, cy, 30, 120); img.paste(c, (cx, cy), c)
    img.convert("RGB").save(OUT / "stayodds-header-3840x1646.png"); print(OUT / "stayodds-header-3840x1646.png")

if __name__ == "__main__":
    search(); header()
