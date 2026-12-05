"""Shared StayOdds store-art branding: the app's name line ("StayOdds: Your Travel Sidekick", as on the App Store)
and the feature pills Oliver listed, so every image carries the same brand."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
ROOT = Path(__file__).resolve().parent
FD = Path("/usr/share/fonts/truetype/google-fonts"); BOLD = str(FD / "Poppins-Bold.ttf"); MED = str(FD / "Poppins-Medium.ttf"); SEMI = str(FD / "Poppins-Medium.ttf")
ORANGE = (232, 80, 26); INK = (22, 19, 17); SUB = (96, 86, 76)
ICON = ROOT.parent / "assets" / "images" / "icon.png"
PILLS = ["iPhone", "iPhone Duo & foldables", "iPad", "Mac", "Apple Watch app", "CarPlay", "StandBy",
         "Home Screen widgets", "Live Activities", "Pin any hotel to your Home Screen"]

def icon(size):
    ic = Image.open(ICON).convert("RGBA").resize((size, size), Image.LANCZOS)
    m = Image.new("L", ic.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * .225), fill=255)
    ic.putalpha(m); return ic

def brand_line(img, y, h, x=None, center=True):
    """Icon + "StayOdds: Your Travel Sidekick". Returns the bottom y."""
    d = ImageDraw.Draw(img); fb = ImageFont.truetype(BOLD, int(h * .62)); fm = ImageFont.truetype(MED, int(h * .62))
    a, b = "StayOdds", ": Your Travel Sidekick"
    w = h + int(h * .3) + d.textlength(a, font=fb) + d.textlength(b, font=fm)
    x0 = int((img.width - w) / 2) if center else x
    ic = icon(h); img.paste(ic, (x0, y), ic)
    tx = x0 + h + int(h * .3); ty = y + int(h * .12)
    d.text((tx, ty), a, font=fb, fill=INK); d.text((tx + d.textlength(a, font=fb), ty), b, font=fm, fill=ORANGE)
    return y + h

def pills(img, y, size, max_w, items=PILLS, x=None, center=True, gap=None):
    """Wrapped rows of rounded pills. Returns the bottom y."""
    d = ImageDraw.Draw(img); f = ImageFont.truetype(MED, size); gap = gap or int(size * .45)
    padx, pady = int(size * .75), int(size * .38); ph = size + 2 * pady
    rows, cur, cw = [], [], 0
    for t in items:
        w = d.textlength(t, font=f) + 2 * padx
        if cur and cw + gap + w > max_w: rows.append((cur, cw)); cur, cw = [], 0
        cw = cw + (gap if cur else 0) + w; cur.append((t, w))
    if cur: rows.append((cur, cw))
    for r, (row, rw) in enumerate(rows):
        xx = (img.width - rw) / 2 if center else x
        yy = y + r * (ph + gap)
        for t, w in row:
            d.rounded_rectangle((xx, yy, xx + w, yy + ph), radius=ph / 2, fill=(255, 255, 255), outline=(240, 214, 196), width=max(2, size // 14))
            d.text((xx + padx, yy + pady - size * .12), t, font=f, fill=INK)
            xx += w + gap
    return int(y + len(rows) * (ph + gap) - gap)
