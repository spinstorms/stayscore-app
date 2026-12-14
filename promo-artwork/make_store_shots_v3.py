"""StayOdds store screenshots v3: real app screens inside drawn device frames (iPhone and the foldable Duo),
one big headline, and floating feature badges that sell the score.

Run: python3 promo-artwork/make_store_shots_v3.py  ->  promo-artwork/final-v3/<set>/<n>.png
Sources are the real app screenshots in promo-artwork/final/<set>/.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "final"
OUT = ROOT / "final-v3"
FD = Path("/usr/share/fonts/truetype/google-fonts")
BOLD = str(FD / "Poppins-Bold.ttf")
XB = str(FD / "Poppins-ExtraBold.ttf") if (FD / "Poppins-ExtraBold.ttf").exists() else BOLD
SEMI = str(FD / "Poppins-SemiBold.ttf") if (FD / "Poppins-SemiBold.ttf").exists() else BOLD
REG = str(FD / "Poppins-Regular.ttf")

ORANGE = (232, 80, 26)
PEACH = (255, 139, 94)

# headline line 1, line 2 (accent), badges: (big, small, colour, position) position = (side, y fraction of device)
COPY = {
    "score": ("Know the odds", "before you book.", [("96%", "StayOdds score", ORANGE, ("r", 0.30)), ("3", "sources agree", (30, 30, 30), ("l", 0.52))]),
    "trip": ("Plan the whole trip", "on a 3D globe.", [("93%", "trip score", ORANGE, ("r", 0.58)), ("6", "flights + transfers", (30, 30, 30), ("l", 0.36))]),
    "tripsheet": ("Live prices,", "every stop.", [("£9,510", "whole trip", (30, 30, 30), ("l", 0.30)), ("9", "currencies", ORANGE, ("r", 0.55))]),
    "compare": ("Which hotel wins?", "Go head-to-head.", [("VS", "side by side", ORANGE, ("r", 0.32))]),
    "map": ("Every great hotel", "on one map.", [("3,985", "luxury hotels", ORANGE, ("l", 0.40))]),
    "insights": ("See which brands", "give the most.", [("£ vs %", "price vs quality", ORANGE, ("r", 0.45))]),
    "episodes": ("Watch our", "filmed stays.", [("Filmed", "full YouTube reviews", ORANGE, ("l", 0.50))]),
    "home": ("Luxury hotels,", "scored honestly.", [("97%", "best near you", ORANGE, ("r", 0.30))]),
}

LIGHT = dict(bg=(246, 238, 228), glow=(255, 206, 176), ink=(20, 18, 16), accent=ORANGE, sub=(94, 85, 75))
DARK = dict(bg=(16, 17, 20), glow=(122, 44, 18), ink=(255, 255, 255), accent=PEACH, sub=(185, 175, 164))

# set: (canvas, [(source index, copy key)], top crop fraction, device kind)
SETS = {
    "iphone-6.9": ((1320, 2868), [(5, "score"), (1, "trip"), (2, "tripsheet"), (6, "compare"), (4, "map"), (7, "insights"), (8, "episodes")], 0.0, "iphone"),
    "duo-folded-1398x2034": ((1398, 2034), [(4, "score"), (1, "trip"), (5, "compare"), (2, "map")], 0.0, "fold-closed"),
    "duo-unfolded-1902x1338": ((1902, 1338), [(4, "score"), (2, "trip"), (5, "compare"), (3, "map")], 0.0, "fold-open"),
}


def F(path, size):
    return ImageFont.truetype(path, int(size))


def fit(d, text, path, size, max_w):
    while size > 20 and d.textlength(text, font=F(path, size)) > max_w:
        size -= 2
    return F(path, size)


def background(size, pal):
    w, h = size
    bg = Image.new("RGB", size, pal["bg"])
    glow = Image.new("L", size, 0)
    gd = ImageDraw.Draw(glow)
    r = int(max(w, h) * 0.5)
    gd.ellipse([w * 0.5 - r, h * 0.62 - r * 0.8, w * 0.5 + r, h * 0.62 + r * 0.8], fill=170)
    glow = glow.filter(ImageFilter.GaussianBlur(int(max(w, h) * 0.11)))
    bg.paste(Image.new("RGB", size, pal["glow"]), (0, 0), glow)
    return bg


def shadow(canvas, box, radius, blur, alpha=0.5):
    m = Image.new("L", canvas.size, 0)
    x0, y0, x1, y1 = box
    ImageDraw.Draw(m).rounded_rectangle([x0, y0 + blur * 0.6, x1, y1 + blur * 0.6], radius=radius, fill=int(255 * alpha))
    m = m.filter(ImageFilter.GaussianBlur(blur))
    canvas.paste(Image.new("RGB", canvas.size, (0, 0, 0)), (0, 0), m)


def rounded(img, radius):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
    return m


def body(canvas, box, radius, rim):
    """Titanium body: dark edge, lighter polished rim, black bezel."""
    x0, y0, x1, y1 = box
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle(box, radius=radius, fill=(58, 58, 62))
    d.rounded_rectangle([x0 + rim * 0.25, y0 + rim * 0.25, x1 - rim * 0.25, y1 - rim * 0.25], radius=radius - rim * 0.25, fill=(150, 148, 144))
    d.rounded_rectangle([x0 + rim * 0.45, y0 + rim * 0.45, x1 - rim * 0.45, y1 - rim * 0.45], radius=radius - rim * 0.45, fill=(36, 36, 38))
    d.rounded_rectangle([x0 + rim * 0.6, y0 + rim * 0.6, x1 - rim * 0.6, y1 - rim * 0.6], radius=radius - rim * 0.6, fill=(4, 4, 5))


def side_buttons(canvas, box, rim, left=True, right=True):
    x0, y0, x1, y1 = box
    h = y1 - y0
    d = ImageDraw.Draw(canvas)
    bw = max(4, int(rim * 0.35))
    if left:
        for a, b in ((0.16, 0.2), (0.25, 0.32), (0.34, 0.41)):
            d.rounded_rectangle([x0 - bw, y0 + h * a, x0 + 2, y0 + h * b], radius=bw, fill=(110, 108, 104))
    if right:
        d.rounded_rectangle([x1 - 2, y0 + h * 0.26, x1 + bw, y0 + h * 0.38], radius=bw, fill=(110, 108, 104))


def device(canvas, shot, kind, x, y, w):
    """Draw the device with the screenshot inside. Returns the device box."""
    if kind == "fold-open":
        rim = int(w * 0.018)
        sw = w - 2 * rim
        sh = int(shot.height * sw / shot.width)
        h = sh + 2 * rim
        box = (x, y, x + w, y + h)
        shadow(canvas, box, int(w * 0.04), int(w * 0.03))
        body(canvas, box, int(w * 0.04), rim)
        s = shot.resize((sw, sh), Image.LANCZOS)
        canvas.paste(s, (x + rim, y + rim), rounded(s, int(w * 0.028)))
        # fold crease down the middle
        crease = Image.new("L", canvas.size, 0)
        cx = x + w // 2
        ImageDraw.Draw(crease).rectangle([cx - int(w * 0.006), y + rim, cx + int(w * 0.006), y + h - rim], fill=60)
        crease = crease.filter(ImageFilter.GaussianBlur(int(w * 0.006)))
        canvas.paste(Image.new("RGB", canvas.size, (0, 0, 0)), (0, 0), crease)
        hl = Image.new("L", canvas.size, 0)
        ImageDraw.Draw(hl).rectangle([cx + int(w * 0.004), y + rim, cx + int(w * 0.006), y + h - rim], fill=18)
        canvas.paste(Image.new("RGB", canvas.size, (255, 255, 255)), (0, 0), hl.filter(ImageFilter.GaussianBlur(2)))
        # punch-hole camera on the right panel
        d = ImageDraw.Draw(canvas)
        cr = int(w * 0.0075)
        d.ellipse([x + w * 0.75 - cr, y + rim + cr * 2, x + w * 0.75 + cr, y + rim + cr * 4], fill=(6, 6, 8))
        return box
    rim = int(w * (0.04 if kind == "iphone" else 0.045))
    radius = int(w * (0.17 if kind == "iphone" else 0.13))
    sw = w - 2 * rim
    sh = int(shot.height * sw / shot.width)
    h = sh + 2 * rim
    box = (x, y, x + w, y + h)
    shadow(canvas, box, radius, int(w * 0.05))
    side_buttons(canvas, box, rim)
    body(canvas, box, radius, rim)
    s = shot.resize((sw, sh), Image.LANCZOS)
    canvas.paste(s, (x + rim, y + rim), rounded(s, radius - rim))
    d = ImageDraw.Draw(canvas)
    if kind == "iphone":
        iw, ih = int(w * 0.29), int(w * 0.085)
        d.rounded_rectangle([x + (w - iw) / 2, y + rim + w * 0.03, x + (w + iw) / 2, y + rim + w * 0.03 + ih], radius=ih // 2, fill=(0, 0, 0))
        d.ellipse([x + (w + iw) / 2 - ih * 0.85, y + rim + w * 0.03 + ih * 0.25, x + (w + iw) / 2 - ih * 0.35, y + rim + w * 0.03 + ih * 0.75], fill=(18, 22, 34))
    else:
        cr = int(w * 0.022)
        d.ellipse([x + w / 2 - cr, y + rim + cr, x + w / 2 + cr, y + rim + cr * 3], fill=(4, 4, 6))
    return box


def badge(canvas, big, small, colour, anchor_x, anchor_y, side, scale):
    """White floating card: big figure + small label, with a soft shadow."""
    d = ImageDraw.Draw(canvas)
    fb = F(XB, 76 * scale)
    fs = F(SEMI, 30 * scale)
    pad = 30 * scale
    bw = max(d.textlength(big, font=fb), d.textlength(small, font=fs)) + pad * 2
    bh = fb.size * 1.12 + fs.size * 1.35 + pad * 1.3
    x0 = anchor_x - bw if side == "l" else anchor_x
    x0 = max(14 * scale, min(canvas.width - bw - 14 * scale, x0))
    box = (int(x0), int(anchor_y), int(x0 + bw), int(anchor_y + bh))
    shadow(canvas, box, int(36 * scale), int(26 * scale), 0.35)
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle(box, radius=int(36 * scale), fill=(255, 255, 255))
    d.rounded_rectangle([box[0], box[1], box[0] + int(10 * scale), box[3]], radius=int(5 * scale), fill=colour)
    d.text((box[0] + pad, box[1] + pad * 0.45), big, font=fb, fill=colour)
    d.text((box[0] + pad, box[1] + pad * 0.45 + fb.size * 1.12), small, font=fs, fill=(70, 64, 58))


def render(name, size, items, crop_top, kind):
    w, h = size
    out = OUT / name
    out.mkdir(parents=True, exist_ok=True)
    for n, (idx, key) in enumerate(items, start=1):
        pal = LIGHT if n % 2 == 1 else DARK
        img = background(size, pal)
        d = ImageDraw.Draw(img)
        cands = sorted((SRC / name).glob(f"{idx}.png")) or sorted((SRC / name).glob(f"{idx}-*.png"))
        src = Image.open(cands[0]).convert("RGB")
        if crop_top:
            src = src.crop((0, int(src.height * crop_top), src.width, src.height))
        l1, l2, badges = COPY[key]
        if kind == "fold-open":
            scale = h / 1338 * 1.25
            margin = int(w * 0.05)
            f1 = F(BOLD, h * 0.075)
            full = l1 + " "
            while d.textlength(full + l2, font=f1) > w - 2 * margin:
                f1 = F(BOLD, f1.size - 2)
            tw = d.textlength(full + l2, font=f1)
            ty = int(h * 0.055)
            d.text(((w - tw) / 2, ty), full, font=f1, fill=pal["ink"])
            d.text(((w - tw) / 2 + d.textlength(full, font=f1), ty), l2, font=f1, fill=pal["accent"])
            dw = int(w * 0.80)
            dx = (w - dw) // 2
            dy = ty + int(f1.size * 1.6)
        else:
            scale = w / 1320 * 1.55
            margin = int(w * 0.07)
            hs = w * 0.098
            f1 = fit(d, l1, BOLD, hs, w - 2 * margin)
            f2 = fit(d, l2, BOLD, f1.size, w - 2 * margin)
            f1 = f2 = F(BOLD, min(f1.size, f2.size))
            ty = int(h * 0.05)
            d.text(((w - d.textlength(l1, font=f1)) / 2, ty), l1, font=f1, fill=pal["ink"])
            d.text(((w - d.textlength(l2, font=f2)) / 2, ty + f1.size * 1.15), l2, font=f2, fill=pal["accent"])
            dw = int(w * (0.86 if kind == "iphone" else 0.80))
            dx = (w - dw) // 2
            dy = int(ty + f1.size * 2.55)
        box = device(img, src, kind, dx, dy, dw)
        dev_h = box[3] - box[1]
        for big, small, colour, (side, fy) in badges:
            ax = box[0] + dw * 0.10 if side == "l" else box[2] - dw * 0.10
            ay = box[1] + min(dev_h, h - box[1]) * fy
            badge(img, big, small, colour, ax, ay, side, scale)
        img.save(out / f"{n}.png", optimize=True)
        print(out / f"{n}.png")


if __name__ == "__main__":
    import sys
    only = sys.argv[1:] or list(SETS)
    for name in only:
        render(name, *SETS[name])


def hero(name="iphone-6.9", size=(1320, 2868)):
    """Slide 0: the foldable Duo open with the trip globe, the iPhone in front with the hotel score."""
    w, h = size
    pal = DARK
    img = background(size, pal)
    d = ImageDraw.Draw(img)
    f = F(BOLD, w * 0.098)
    ty = int(h * 0.05)
    for i, (txt, col) in enumerate((("Every hotel,", pal["ink"]), ("one honest score.", pal["accent"]))):
        ff = fit(d, txt, BOLD, f.size, w * 0.88)
        d.text(((w - d.textlength(txt, font=ff)) / 2, ty + i * f.size * 1.15), txt, font=ff, fill=col)
    sub = F(REG, w * 0.036)
    st = "Guests, critics and our own stays in one %."
    d.text(((w - d.textlength(st, font=sub)) / 2, ty + f.size * 2.45), st, font=sub, fill=pal["sub"])
    duo = Image.open(sorted((SRC / "duo-unfolded-1902x1338").glob("2-*.png"))[0]).convert("RGB")
    box = device(img, duo, "fold-open", int(w * 0.04), int(h * 0.25), int(w * 0.92))
    ph = Image.open(SRC / "iphone-6.9" / "5.png").convert("RGB")
    device(img, ph, "iphone", int(w * 0.30), box[1] + int((box[3] - box[1]) * 0.62), int(w * 0.62))
    sc = w / 1320 * 1.55
    badge(img, "96%", "StayOdds score", ORANGE, w * 0.27, h * 0.755, "l", sc)
    badge(img, "93%", "trip score", (30, 30, 30), w * 0.27, h * 0.865, "l", sc)
    lab = F(SEMI, w * 0.03)
    d = ImageDraw.Draw(img)
    for txt, x in (("iPhone", w * 0.61), ("Foldable", w * 0.5)):
        pass
    out = OUT / name
    img.save(out / "0.png", optimize=True)
    print(out / "0.png")


if __name__ == "__main__":
    hero()
