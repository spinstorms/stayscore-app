"""StayOdds App Store / Play screenshots v2: one big headline, the app screen large and bleeding off the edge.

Run: python3 promo-artwork/make_store_shots.py  ->  promo-artwork/final-v2/<set>/<n>.png
Sources are the real app screenshots in promo-artwork/final/<set>/.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "final"
OUT = ROOT / "final-v2"
FONT_DIR = Path("/usr/share/fonts/truetype/google-fonts")
BOLD = str(FONT_DIR / "Poppins-Bold.ttf")
REG = str(FONT_DIR / "Poppins-Regular.ttf")

COPY = {
    "score": ("Know the odds", "before you book.", "Real guests, top critics and our own stays in one honest score."),
    "home": ("3,985 luxury hotels,", "scored honestly.", "Search by place, month or budget, with filmed reviews."),
    "trip": ("Plan the whole trip", "on a 3D globe.", "Hotels, flights and transfers, stop by stop."),
    "tripsheet": ("Live prices for", "every night, every stop.", "Your trip score and total in 9 currencies."),
    "compare": ("Which hotel wins?", "Go head-to-head.", "Compare two or three hotels side by side."),
    "map": ("Every great hotel", "on one map.", "Spot the highest-scoring stays wherever you go."),
    "insights": ("See which brands", "give the most.", "Price vs quality, from thousands of guest reviews."),
    "episodes": ("Watch our", "filmed stays.", "Full YouTube reviews of hotels we've stayed in."),
}

LIGHT = dict(bg=(245, 237, 226), glow=(255, 214, 188), ink=(20, 18, 16), accent=(232, 80, 26), sub=(94, 85, 75))
DARK = dict(bg=(18, 20, 23), glow=(120, 46, 20), ink=(255, 255, 255), accent=(255, 139, 94), sub=(185, 175, 164))

# set name: (canvas size, [(source index, copy key)], crop of the source (l, t, r, b) as fractions, layout)
SETS = {
    "iphone-6.9": ((1320, 2868), [(5, "score"), (3, "home"), (1, "trip"), (2, "tripsheet"), (6, "compare"), (4, "map"), (7, "insights"), (8, "episodes")], (0, 0.045, 0, 0), "portrait"),
    "ipad-13": ((2064, 2752), [(3, "score"), (1, "trip"), (4, "compare"), (2, "map"), (5, "insights"), (6, "episodes")], (0, 0.018, 0, 0), "portrait"),
    "duo-folded-1398x2034": ((1398, 2034), [(4, "home"), (1, "trip"), (5, "compare"), (2, "map"), (3, "score")], (0, 0, 0, 0), "portrait"),
    "duo-unfolded-1902x1338": ((1902, 1338), [(4, "score"), (2, "trip"), (5, "compare"), (3, "map"), (1, "home")], (0, 0, 0, 0), "landscape"),
}


def font(path, size):
    return ImageFont.truetype(path, size)


def fit(draw, text, path, size, max_w):
    while size > 20:
        f = font(path, size)
        if draw.textlength(text, font=f) <= max_w:
            return f
        size -= 2
    return font(path, size)


def background(size, pal):
    w, h = size
    bg = Image.new("RGB", size, pal["bg"])
    glow = Image.new("L", size, 0)
    gd = ImageDraw.Draw(glow)
    r = int(max(w, h) * 0.55)
    gd.ellipse([w - r * 0.9, h * 0.38 - r * 0.5, w + r * 1.1, h * 0.38 + r * 1.5], fill=150)
    glow = glow.filter(ImageFilter.GaussianBlur(int(max(w, h) * 0.12)))
    bg.paste(Image.new("RGB", size, pal["glow"]), (0, 0), glow)
    return bg


def framed(shot, width, radius):
    scale = width / shot.width
    s = shot.resize((width, int(shot.height * scale)), Image.LANCZOS)
    mask = Image.new("L", s.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s.width - 1, s.height - 1], radius=radius, fill=255)
    return s, mask


def paste_with_shadow(canvas, s, mask, x, y, blur):
    sh = Image.new("L", canvas.size, 0)
    sh.paste(mask, (x, y + blur // 2))
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    canvas.paste(Image.new("RGB", canvas.size, (0, 0, 0)), (0, 0), sh.point(lambda v: int(v * 0.45)))
    border = Image.new("L", s.size, 0)
    ImageDraw.Draw(border).rounded_rectangle([0, 0, s.width - 1, s.height - 1], radius=int(mask.width * 0.05), outline=255, width=max(2, s.width // 400))
    canvas.paste(s, (x, y), mask)


def render(set_name, size, items, crop, layout):
    w, h = size
    out_dir = OUT / set_name
    out_dir.mkdir(parents=True, exist_ok=True)
    for n, (idx, key) in enumerate(items, start=1):
        pal = LIGHT if n % 2 == 1 else DARK
        img = background(size, pal)
        d = ImageDraw.Draw(img)
        cands = sorted((SRC / set_name).glob(f"{idx}.png")) or sorted((SRC / set_name).glob(f"{idx}-*.png"))
        src = Image.open(cands[0]).convert("RGB")
        l, t, r, b = crop
        src = src.crop((int(src.width * l), int(src.height * t), int(src.width * (1 - r)), int(src.height * (1 - b))))
        line1, line2, sub = COPY[key]
        if layout == "portrait":
            margin = int(w * 0.075)
            max_w = w - 2 * margin
            hs = int(w * 0.088)
            f1 = fit(d, line1, BOLD, hs, max_w)
            f2 = fit(d, line2, BOLD, f1.size, max_w)
            fs = fit(d, sub, REG, int(w * 0.034), max_w)
            y = int(h * 0.055)
            for txt, f, col in ((line1, f1, pal["ink"]), (line2, f2, pal["accent"])):
                d.text(((w - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill=col)
                y += int(f.size * 1.18)
            y += int(fs.size * 0.35)
            d.text(((w - d.textlength(sub, font=fs)) / 2, y), sub, font=fs, fill=pal["sub"])
            y += int(fs.size * 2.0)
            sw = int(w * (0.86 if w / h < 0.6 else 0.82))
            s, mask = framed(src, sw, int(sw * 0.055))
            paste_with_shadow(img, s, mask, (w - sw) // 2, y, int(w * 0.03))
        else:
            margin = int(w * 0.05)
            hs = int(h * 0.085)
            full = f"{line1} "
            f1 = font(BOLD, hs)
            fs = font(REG, int(h * 0.036))
            y = int(h * 0.05)
            tw = d.textlength(full, font=f1) + d.textlength(line2, font=f1)
            while tw > w - 2 * margin and f1.size > 30:
                f1 = font(BOLD, f1.size - 2)
                tw = d.textlength(full, font=f1) + d.textlength(line2, font=f1)
            x = (w - tw) / 2
            d.text((x, y), full, font=f1, fill=pal["ink"])
            d.text((x + d.textlength(full, font=f1), y), line2, font=f1, fill=pal["accent"])
            y += int(f1.size * 1.3)
            d.text(((w - d.textlength(sub, font=fs)) / 2, y), sub, font=fs, fill=pal["sub"])
            y += int(fs.size * 1.9)
            sw = int(w * 0.9)
            s, mask = framed(src, sw, int(sw * 0.03))
            paste_with_shadow(img, s, mask, (w - sw) // 2, y, int(w * 0.02))
        img.save(out_dir / f"{n}.png", optimize=True)
        print(out_dir / f"{n}.png")


if __name__ == "__main__":
    for name, (size, items, crop, layout) in SETS.items():
        render(name, size, items, crop, layout)
