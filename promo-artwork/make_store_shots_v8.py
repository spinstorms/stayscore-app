"""StayOdds App Store screenshots v8 (5 Dec 2026): Oliver's light-mode simulator captures (iPhone 17 Pro Max, iPad Pro 13")
in Apple's official frames (promo-artwork/apple-bezels), one two-line headline, and a zoomed feature callout overlapping the
device (the loveholidays / Secret Escapes style Oliver picked). Portrait only.
Run: python3 promo-artwork/make_store_shots_v8.py -> final-v8/{iphone-6.9,iphone-6.1,ipad-13}/NN.jpg"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "apple-bezels"))
from bezel import compose
from store_brand import brand_line, pills
SRC = ROOT / "real-dec5-sim"; BZ = ROOT / "apple-bezels"; OUT = ROOT / "final-v8"
FD = Path("/usr/share/fonts/truetype/google-fonts"); BOLD = str(FD / "Poppins-Bold.ttf"); MED = str(FD / "Poppins-Medium.ttf")
ORANGE = (232, 80, 26); INK = (22, 19, 17); BG = (247, 239, 229); GLOW = (255, 204, 172)
WATCH = Path("/home/claude/work/watchframe/ultra-pair-official.png")

def canvas(W, H):
    bg = Image.new("RGB", (W, H), BG); g = Image.new("L", (W, H), 0)
    ImageDraw.Draw(g).ellipse((-W * .3, H * .3, W * 1.3, H * 1.3), fill=255)
    bg.paste(Image.new("RGB", (W, H), GLOW), (0, 0), g.filter(ImageFilter.GaussianBlur(W * .25)).point(lambda v: int(v * .55)))
    return bg

def headline(img, l1, l2):
    W = img.width; d = ImageDraw.Draw(img); size = int(W * .085)
    while max(d.textlength(l1, font=ImageFont.truetype(BOLD, size)), d.textlength(l2, font=ImageFont.truetype(BOLD, size))) > W * .88: size -= 2
    y = brand_line(img, int(img.height * .03), int(W * .055)) + int(img.height * .018)
    f = ImageFont.truetype(BOLD, size)
    for i, (t, c) in enumerate(((l1, INK), (l2, ORANGE))):
        d.text(((W - d.textlength(t, font=f)) / 2, y + i * size * 1.16), t, font=f, fill=c)
    y = int(y + 2 * size * 1.16 + img.height * .012)
    if getattr(img, "_pills", False):
        y = pills(img, y, int(W * .034), W * .94) + int(img.height * .02)
    return y

def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=r, fill=255)
    o = im.convert("RGBA"); o.putalpha(m); return o

def shadow_paste(img, p, x, y, blur=40, alpha=120):
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((x + p.width * .04, y + p.height * .04, x + p.width * .96, y + p.height), radius=int(min(p.size) * .08), fill=alpha)
    img.paste(Image.new("RGB", img.size, (120, 70, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(blur)))
    img.paste(p, (int(x), int(y)), p)

def framed(shot, bezel):
    return compose(str(BZ / bezel), Image.open(SRC / shot))

def card_of(W, raw):
    cw = int(W * .90); c = raw.resize((cw, int(raw.height * cw / raw.width)), Image.LANCZOS)
    pad = int(W * .012); card = Image.new("RGB", (c.width + 2 * pad, c.height + 2 * pad), (255, 255, 255))
    card.paste(c, (pad, pad)); return rounded(card, int(W * .035))

def live_slide(size, bezel, l1, l2):
    """Live Activities: the Dynamic Island on the Home Screen, with the hotel check-in card (expanded) and the flight
    card (Lock Screen) popped out over the screen."""
    W, H = size; img = canvas(W, H); top = headline(img, l1, l2)
    shot = "iphone-home-dynamic-island-checkin.png"
    dv = framed(shot, bezel); sc = min(W * .80 / dv.width, (H - top) / dv.height)
    dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    shadow_paste(img, dv, (W - dv.width) / 2, top)
    def pill(raw):  # the Live Activity itself, cut to its own rounded shape (no white card around a black one)
        cw = int(W * .92); c = raw.resize((cw, int(raw.height * cw / raw.width)), Image.LANCZOS)
        return rounded(c, int(c.height * .26))
    a = pill(Image.open(SRC / "iphone-home-live-activity-expanded.png").convert("RGB").crop((44, 44, 1276, 412)))
    b = pill(Image.open(SRC / "iphone-lock-screen-live-activity.png").convert("RGB").crop((44, 64, 1276, 466)))
    ya = top + int(dv.height * .30); yb = ya + a.height + int(H * .025)
    shadow_paste(img, a, (W - a.width) / 2, ya, blur=int(W * .03), alpha=150)
    shadow_paste(img, b, (W - b.width) / 2, yb, blur=int(W * .03), alpha=150)
    d = ImageDraw.Draw(img); f = ImageFont.truetype(MED, int(W * .034))
    for txt, y in (("Check-in countdown, with the hotel's score", ya - int(W * .055)), ("Your flight, with landing time at home", yb + b.height + int(W * .012))):
        tw = d.textlength(txt, font=f); bx = (W - tw) / 2
        d.rounded_rectangle((bx - 24, y - 8, bx + tw + 24, y + f.size + 16), radius=30, fill=(255, 255, 255))
        d.text((bx, y), txt, font=f, fill=INK)
    return img

def slide(size, bezel, shot, l1, l2, crop=None, extra=None, dev_w=.80, with_pills=False):
    W, H = size; img = canvas(W, H); img._pills = with_pills; top = headline(img, l1, l2)
    dv = framed(shot, bezel); sc = min(W * dev_w / dv.width, (H - top) * 1.0 / dv.height)
    dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    shadow_paste(img, dv, (W - dv.width) / 2, top)
    if crop:
        raw = Image.open(SRC / shot).convert("RGB").crop(crop)
        cw = int(W * .90); c = raw.resize((cw, int(raw.height * cw / raw.width)), Image.LANCZOS)
        r = int(W * .035); card = Image.new("RGB", (c.width + 2 * int(W * .012), c.height + 2 * int(W * .012)), (255, 255, 255))
        card.paste(c, (int(W * .012), int(W * .012))); card = rounded(card, r)
        # centre the zoomed card over the same spot on the screen, so it reads as that part popping out (not a copy)
        bz = Image.open(BZ / bezel); hole_y = (bz.height - Image.open(SRC / shot).height) / 2
        cy = top + (hole_y + (crop[1] + crop[3]) / 2) * sc
        y = int(max(top, min(H - card.height - int(H * .03), cy - card.height / 2)))
        shadow_paste(img, card, (W - card.width) / 2, y, blur=int(W * .03), alpha=150)
    if extra:
        ex = Image.open(extra).convert("RGBA"); ew = int(W * .78); ex = ex.resize((ew, int(ex.height * ew / ex.width)), Image.LANCZOS)
        img.paste(ex, ((W - ex.width) // 2, H - ex.height - int(H * .025)), ex)
    return img

PHONE = "iphone-17-pro-max-cosmic-orange.png"; PAD = "ipad-pro-m5-portrait.png"
IPHONE = [
    ("iphone-home.png", "Luxury hotels,", "scored honestly.", (40, 1560, 1280, 2190), None),
    ("iphone-explore.png", "One honest score", "for every hotel.", (40, 980, 1290, 1425), None),
    ("iphone-trip-globe.png", "Plan the whole trip,", "flights included.", (20, 2185, 1300, 2560), None),
    ("LIVE", "From take-off", "to check-in, live.", None, None),
    ("iphone-home-screen-widgets.png", "On your Home Screen", "and on your wrist.", None, WATCH),
    ("iphone-map-africa.png", "Every great hotel,", "on one map.", (40, 560, 1280, 900), None),
    ("iphone-head-to-head.png", "Two hotels?", "See which wins.", (40, 1880, 1280, 2110), None),
]
IPAD = [
    ("ipad-home.png", "Luxury hotels,", "scored honestly."),
    ("ipad-explore-hotel.png", "Every score,", "explained."),
    ("ipad-trip-globe.png", "Plan the whole trip,", "flights included."),
    ("ipad-map.png", "Every great hotel,", "on one map."),
    ("ipad-compare.png", "Two hotels?", "See which wins."),
]
if __name__ == "__main__":
    for d in ("iphone-6.9", "iphone-6.1", "ipad-13"): (OUT / d).mkdir(parents=True, exist_ok=True)
    for i, (s, a, b, crop, extra) in enumerate(IPHONE, 1):
        im = live_slide((1320, 2868), PHONE, a, b).convert("RGB") if s == "LIVE" else slide((1320, 2868), PHONE, s, a, b, crop, extra, dev_w=.74 if extra else .80, with_pills=(i == 1)).convert("RGB")
        im.save(OUT / "iphone-6.9" / f"{i:02d}.jpg", quality=92)
        im.resize((1206, 2622), Image.LANCZOS).save(OUT / "iphone-6.1" / f"{i:02d}.jpg", quality=92)
    for i, (s, a, b) in enumerate(IPAD, 1):
        slide((2064, 2752), PAD, s, a, b, dev_w=.86, with_pills=(i == 1)).convert("RGB").save(OUT / "ipad-13" / f"{i:02d}.jpg", quality=92)
    print("done")
