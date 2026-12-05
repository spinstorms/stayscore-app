"""App Store product page header (21:9, 3840x1646) and search results artwork (3:2, 3840x2560), iOS 27 creative assets.
Light mode, Oliver's simulator captures in Apple's official frames. No alpha channel (Apple rejects transparency).
Run: python3 promo-artwork/make_store_header_v1.py -> final-v8/header-3840x1646.png, final-v8/search-3840x2560.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "apple-bezels"))
from bezel import compose
from store_brand import brand_line, pills, icon
SRC = ROOT / "real-dec5-sim"; BZ = ROOT / "apple-bezels"; OUT = ROOT / "final-v8"
FD = Path("/usr/share/fonts/truetype/google-fonts"); BOLD = str(FD / "Poppins-Bold.ttf"); MED = str(FD / "Poppins-Medium.ttf")
ORANGE = (232, 80, 26); INK = (22, 19, 17); SUB = (96, 86, 76); BG = (247, 239, 229); GLOW = (255, 204, 172)
ICON = ROOT.parent / "assets" / "images" / "icon.png"
WATCH = Path("/home/claude/work/watchframe/ultra-pair-official.png")

def canvas(W, H, cx=.7, cy=.6):
    bg = Image.new("RGB", (W, H), BG); g = Image.new("L", (W, H), 0)
    ImageDraw.Draw(g).ellipse((W * cx - W * .55, H * cy - H * .9, W * cx + W * .55, H * cy + H * .9), fill=255)
    bg.paste(Image.new("RGB", (W, H), GLOW), (0, 0), g.filter(ImageFilter.GaussianBlur(W * .12)).point(lambda v: int(v * .6)))
    return bg

def dev(shot, bezel, h):
    d = compose(str(BZ / bezel), Image.open(SRC / shot)); s = h / d.height
    return d.resize((int(d.width * s), int(d.height * s)), Image.LANCZOS)

def drop(img, p, x, y, blur=50, a=110):
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((x + p.width * .06, y + p.height * .05, x + p.width * .94, y + p.height * .99), radius=int(p.width * .12), fill=a)
    img.paste(Image.new("RGB", img.size, (120, 70, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(blur)))
    img.paste(p, (int(x), int(y)), p)

def brand(img, x, y, size):
    ic = Image.open(ICON).convert("RGBA").resize((size, size), Image.LANCZOS)
    m = Image.new("L", ic.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * .225), fill=255)
    img.paste(ic, (x, y), m)
    d = ImageDraw.Draw(img); f = ImageFont.truetype(BOLD, int(size * .62))
    d.text((x + size + int(size * .3), y + int(size * .12)), "StayOdds", font=f, fill=INK)
    d.text((x + size + int(size * .3) + d.textlength("StayOdds", font=f), y + int(size * .12)), ".", font=f, fill=ORANGE)

def header():
    """Product page header (the wide banner at the top of the App Store page)."""
    W, H = 3840, 1646; img = canvas(W, H)
    x0 = 220; d = ImageDraw.Draw(img)
    ic = icon(190); img.paste(ic, (x0, 190), ic)
    fb = ImageFont.truetype(BOLD, 120); fm = ImageFont.truetype(MED, 76)
    d.text((x0 + 230, 175), "StayOdds", font=fb, fill=INK); d.text((x0 + 230 + d.textlength("StayOdds", font=fb), 175), ".", font=fb, fill=ORANGE)
    d.text((x0 + 232, 315), "Your Travel Sidekick", font=fm, fill=ORANGE)
    f = ImageFont.truetype(BOLD, 132)
    d.text((x0, 520), "Luxury hotels,", font=f, fill=INK); d.text((x0, 680), "scored honestly.", font=f, fill=ORANGE)
    # what's in it, as pills under the headline
    pills_left(img, x0, 900, 50, 1830)
    ipad = dev("ipad-home.png", "ipad-pro-m5-portrait.png", 1460)
    phone = dev("iphone-explore.png", "iphone-17-pro-max-cosmic-orange.png", 1330)
    watch = Image.open(WATCH).convert("RGBA"); watch = watch.crop((0, 0, watch.width // 2 - 10, watch.height)); watch = watch.crop(watch.getbbox())
    s_ = 700 / watch.height; watch = watch.resize((int(watch.width * s_), 700), Image.LANCZOS)
    ix = W - 200 - ipad.width - 280; drop(img, ipad, ix, (H - ipad.height) // 2)
    drop(img, phone, ix + ipad.width - 360, H - phone.height - 60)
    img.paste(watch, (ix - int(watch.width * .45), H - watch.height - 30), watch)
    img.save(OUT / "header-3840x1646.png")

def pills_left(img, x, y, size, max_w):
    from store_brand import PILLS, MED as M
    d = ImageDraw.Draw(img); f = ImageFont.truetype(M, size); gap = int(size * .45); padx, pady = int(size * .7), int(size * .36); ph = size + 2 * pady
    xx, yy = x, y
    for t in PILLS:
        w = d.textlength(t, font=f) + 2 * padx
        if xx + w > x + max_w: xx = x; yy += ph + gap
        d.rounded_rectangle((xx, yy, xx + w, yy + ph), radius=ph / 2, fill=(255, 255, 255), outline=(240, 214, 196), width=3)
        d.text((xx + padx, yy + pady - size * .12), t, font=f, fill=INK); xx += w + gap

def search():
    """Search results artwork (what people see on the App Store search page)."""
    W, H = 3840, 2560; img = canvas(W, H, .5, .75)
    y = brand_line(img, 90, 150) + 60
    d = ImageDraw.Draw(img); f = ImageFont.truetype(BOLD, 170)
    for i, (t, c) in enumerate((("Luxury hotels,", INK), ("scored honestly.", ORANGE))):
        d.text(((W - d.textlength(t, font=f)) / 2, y + i * 195), t, font=f, fill=c)
    y = pills(img, y + 2 * 195 + 40, 52, W * .86) + 70
    shots = ["iphone-trip-globe.png", "iphone-home.png", "iphone-explore.png"]
    h = H - y + 60; ph = [dev(s, "iphone-17-pro-max-cosmic-orange.png", h) for s in shots]
    gap = 110; total = sum(p.width for p in ph) + 2 * gap; x = (W - total) // 2
    for i, p in enumerate(ph):
        drop(img, p, x, y + (0 if i == 1 else 80)); x += p.width + gap
    img.save(OUT / "search-3840x2560.png")

if __name__ == "__main__":
    header(); search(); print("ok")
