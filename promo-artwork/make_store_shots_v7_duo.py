"""StayOdds Duo App Store screenshots v7 (5 Dec 2026): Oliver's light-mode captures from his iPhone Duo, in Apple's
official iPhone Duo frame (promo-artwork/apple-bezels), a two-line headline, and a zoomed callout of the key feature.
Run: python3 promo-artwork/make_store_shots_v7_duo.py -> promo-artwork/final-v7/duo/NN.jpg (1398x2034)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "apple-bezels"))
from bezel import compose
from store_brand import brand_line, pills
SRC = ROOT / "real-dec5-duo"; BZ = ROOT / "apple-bezels"; OUT = ROOT / "final-v7" / "duo"
FD = Path("/usr/share/fonts/truetype/google-fonts"); BOLD = str(FD / "Poppins-Bold.ttf"); MED = str(FD / "Poppins-Medium.ttf")
ORANGE = (232, 80, 26); INK = (22, 19, 17); BG = (247, 239, 229); GLOW = (255, 204, 172)
W, H = 1398, 2034

def canvas():
    bg = Image.new("RGB", (W, H), BG); g = Image.new("L", (W, H), 0)
    ImageDraw.Draw(g).ellipse((-W * .3, H * .3, W * 1.3, H * 1.3), fill=255)
    g = g.filter(ImageFilter.GaussianBlur(W * .25)); bg.paste(Image.new("RGB", (W, H), GLOW), (0, 0), g.point(lambda v: int(v * .55)))
    return bg

def font(path, size): return ImageFont.truetype(path, size)

def headline(img, l1, l2):
    d = ImageDraw.Draw(img); size = 92
    while max(d.textlength(l1, font=font(BOLD, size)), d.textlength(l2, font=font(BOLD, size))) > W * .88: size -= 2
    y = brand_line(img, 50, 70) + 30
    f = font(BOLD, size)
    for i, (t, c) in enumerate(((l1, INK), (l2, ORANGE))):
        d.text(((W - d.textlength(t, font=f)) / 2, y + i * size * 1.16), t, font=f, fill=c)
    y = int(y + 2 * size * 1.16 + 20)
    if getattr(img, "_pills", False): y = pills(img, y, 34, W * .9) + 30
    return y

def shadow_paste(img, p, x, y, r=0.06):
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((x + p.width * .05, y + p.height * .05, x + p.width * .95, y + p.height), radius=int(min(p.size) * r), fill=120)
    img.paste(Image.new("RGB", img.size, (120, 70, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(40)))
    img.paste(p, (int(x), int(y)), p)

def rounded(im, r):
    m = Image.new("L", im.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width - 1, im.height - 1), radius=r, fill=255)
    out = im.convert("RGBA"); out.putalpha(m); return out

def device(shot, landscape):
    s = Image.open(SRC / shot)
    s = s.resize((2853, 2007) if landscape else (2007, 2853), Image.LANCZOS)
    return compose(str(BZ / ("iphone-duo-open-landscape.png" if landscape else "iphone-duo-open-portrait.png")), s)

K = 2853 / 2296  # crop boxes below were measured on the 2296-px preview
def kb(b): return tuple(int(v * K) for v in b)

def callout(img, crop, label, y, maxw=0.84, maxh=560):
    c = crop; scale = min(W * maxw / c.width, maxh / c.height); c = c.resize((int(c.width * scale), int(c.height * scale)), Image.LANCZOS)
    card = Image.new("RGBA", (c.width + 36, c.height + 36 + 70), (255, 255, 255, 255))
    card.paste(rounded(c, 26), (18, 18), rounded(c, 26))
    d = ImageDraw.Draw(card); f = font(MED, 36)
    d.text(((card.width - d.textlength(label, font=f)) / 2, c.height + 36), label, font=f, fill=INK)
    card = rounded(card, 36)
    shadow_paste(img, card, (W - card.width) / 2, y, .1)
    return y + card.height

def landscape_slide(shot, l1, l2, crop_box, label):
    img = canvas(); top = headline(img, l1, l2)
    dv = device(shot, True); sc = W * .94 / dv.width; dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    shadow_paste(img, dv, (W - dv.width) / 2, top); y = top + dv.height + 40
    raw = Image.open(SRC / shot).convert("RGB")
    callout(img, raw.crop(kb(crop_box)), label, y, maxh=H - y - 70 - 106)
    return img

def closed_slide(shot, l1, l2):
    img = canvas(); img._pills = True; top = headline(img, l1, l2)
    s = Image.open(SRC / shot).resize((1398, 2034), Image.LANCZOS)
    dv = compose(str(BZ / "iphone-duo-closed-portrait.png"), s)
    sc = min((H - top - 40) / dv.height, W * .9 / dv.width); dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    shadow_paste(img, dv, (W - dv.width) / 2, top); return img

def portrait_slide(shot, l1, l2):
    img = canvas(); top = headline(img, l1, l2)
    dv = device(shot, False); sc = min((H - top - 40) / dv.height, W * .9 / dv.width); dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    shadow_paste(img, dv, (W - dv.width) / 2, top); return img

def widget_slide():
    img = canvas(); top = headline(img, "On your Home Screen", "and on your wrist.")
    raw = Image.open(SRC / "home-screen-pinned-widget.png").convert("RGB")
    wd = rounded(raw.crop(kb((1124, 182, 1942, 566))), 78); sc = W * .86 / wd.width; wd = wd.resize((int(wd.width * sc), int(wd.height * sc)), Image.LANCZOS)
    wd = rounded(wd.convert("RGB"), int(78 * sc))
    shadow_paste(img, wd, (W - wd.width) / 2, top + 10, .12)
    y = top + 10 + wd.height + 60
    watch = Image.open(ROOT.parent.parent / "work" / "watchframe" / "ultra-pair-official.png") if False else Image.open("/home/claude/work/watchframe/ultra-pair-official.png")
    sc = min((H - y - 60) / watch.height, W * .9 / watch.width); watch = watch.resize((int(watch.width * sc), int(watch.height * sc)), Image.LANCZOS)
    img.paste(watch, ((W - watch.width) // 2, y), watch)
    return img

SLIDES = [
    lambda: closed_slide("home-closed-portrait.png", "Luxury hotels,", "scored honestly."),
    lambda: landscape_slide("hotel-verdict-landscape.png", "Every score,", "explained.", (1030, 640, 2005, 1195), "One score from guests, critics and our own stays"),
    lambda: landscape_slide("map-kyoto-brand-pins.png", "Every great hotel,", "on one map.", (1200, 590, 1750, 870), "Nearly 4,000 stays, each with its score"),
    lambda: portrait_slide("guest-ratings-portrait.png", "Every review site,", "side by side."),
    lambda: landscape_slide("trip-map-japan-landscape.png", "Plan the whole trip,", "flights included.", (820, 570, 1950, 1000), "Every stop and flight on one map"),
    widget_slide,
    lambda: landscape_slide("head-to-head-landscape.png", "Two hotels?", "See which wins.", (80, 1130, 2010, 1470), "Head to head, with the gap in points"),
]
if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for i, f in enumerate(SLIDES, 1):
        f().convert("RGB").save(OUT / f"{i:02d}.jpg", quality=92); print(i)
