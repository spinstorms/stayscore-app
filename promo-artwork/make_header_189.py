"""App Store banners for 1.8.9, new watch app; first made for 1.8.3 (29 Dec 2026, Oliver: "show the foldable and the normal phone and the watch, but we need the new designs").
Header 3840 x 1646 (Apple keeps the middle 1646 x 661 in view on every device) and search results 3840 x 2560. PNG only, no transparency.
Bora Bora from the air: a plane window and a hotel lagoon in one picture. Apple's own frames, screens from 1.8.2 and 1.8.3.
  .venv-art/bin/python promo-artwork/make_header_183.py -> final-189/*.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
R = Path(__file__).resolve().parent; sys.path[:0] = [str(R), str(R / "apple-bezels")]
from bezel import compose
from make_play_shots import font
B, C, P = R / "apple-bezels", R / "captures-182", R / "captures-press"
OUT = R / "final-189"; OUT.mkdir(exist_ok=True)
SEA = (4, 40, 66)
BG = "promo-artwork/final-189/bg/palmyra-atoll.jpg"


def dev(frame, shot, h, angle=0):
    d = compose(B / frame, Image.open(shot)); d = d.crop(d.getbbox())
    d = d.resize((round(d.width * h / d.height), h), Image.LANCZOS)
    return d.rotate(angle, Image.BICUBIC, expand=True) if angle else d


def put(img, o, x, y, blur=60, a=120):
    x, y = int(x), int(y)
    m = Image.new("L", img.size, 0); m.paste(o.split()[3].point(lambda v: min(v, a)), (x, y + blur // 2))
    img.paste(Image.new("RGB", img.size, SEA), (0, 0), m.filter(ImageFilter.GaussianBlur(blur))); img.paste(o, (x, y), o)


def sky(W, H):
    name, at, left, zoom = (sys.argv[2].split("@") + [".5", ".5", "1"])[:4] if len(sys.argv) > 2 else (BG, ".4", ".5", "1")
    b = Image.open(R.parent / name).convert("RGB"); s = max(W / b.width, H / b.height) * float(zoom)
    b = b.resize((round(b.width * s), round(b.height * s)), Image.LANCZOS); x, y = int((b.width - W) * float(left)), int((b.height - H) * float(at))
    return ImageEnhance.Brightness(b.crop((x, y, x + W, y + H))).enhance(1.05)


def words(img, lines, x, y, size, anchor="lt", lead=1.12):
    sh = Image.new("L", img.size, 0); d = ImageDraw.Draw(sh)
    for i, t in enumerate(lines): d.text((x, y + i * size * lead + size * .03), t, font=font(size), fill=255, anchor=anchor)
    for r, k in ((size * .28, .75), (size * .07, .6)):
        img.paste(Image.new("RGB", img.size, SEA), (0, 0), sh.filter(ImageFilter.GaussianBlur(r)).point(lambda v, k=k: int(v * k)))
    d = ImageDraw.Draw(img)
    for i, t in enumerate(lines): d.text((x, y + i * size * lead), t, font=font(size), fill="white", anchor=anchor)


DUO = ("iphone-duo-open-landscape.png", C / "o-hotel.png")
PHONE = ("iphone-17-mist-blue.png", C / "live.png")
WATCH = ("watch-ultra-4-natural-orange.png", Path(sys.argv[1]) if len(sys.argv) > 1 else C / "watch-flight.png")


def search():
    W, H = 3840, 2560; img = sky(W, H)
    words(img, ("Hotels scored honestly.", "Flights live."), W // 2, 150, 262, "mt")
    duo = dev(*DUO, 1470); put(img, duo, 60, H - duo.height - 150)
    ph = dev(*PHONE, 1720); put(img, ph, 2115, H - ph.height - 70)
    w = dev(*WATCH, 1240); put(img, w, W - w.width - 70, H - w.height - 110)
    img.save(OUT / "stayodds-search-3840x2560.png")


def header():
    W, H = 3840, 1646; img = sky(W, H)
    # an iPhone shows only x 290 to 3550 of the header, with round buttons over the top corners (y under 400): all three
    # devices whole inside that, the words in Apple's always-visible middle (first upload cut the Duo and the watch)
    duo = dev(*DUO, 850); put(img, duo, 325, 480)
    ph = dev(*PHONE, 1390); put(img, ph, 2185, (H - ph.height) // 2 + 20)
    w = dev(*WATCH, 1030); put(img, w, 3515 - w.width, 460)
    words(img, ("Hotels", "scored", "honestly.", "Flights live."), 1550, 615, 104)
    print(duo.size, ph.size, w.size)
    img.save(OUT / "stayodds-header-3840x1646.png")
    g = img.copy(); ImageDraw.Draw(g).rectangle((1097, 493, 2743, 1154), outline="red", width=8); ImageDraw.Draw(g).rectangle((290, 0, 3550, H), outline="yellow", width=8); g.resize((1920, 823)).save(OUT / "_safe.jpg", quality=88)


search(); header()
