"""StayOdds store screenshots v6: last night's real app captures (app-store-screenshots/iphone-6.9, 4 Dec)
inside an accurate iPhone 17 Pro Max frame (real proportions, Dynamic Island, real button layout,
Cosmic Orange aluminium band), one headline per shot. Portrait only, so App Store search shows three side by side.

Run: python3 promo-artwork/make_store_shots_v6.py -> promo-artwork/final-v6/<set>/NN.jpg
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "real-dec5"  # Claude Code simulator captures, iPhone 17 Pro, 4 Dec evening
OUT = ROOT / "final-v6"
FD = Path("/usr/share/fonts/truetype/google-fonts")
BOLD = str(FD / "Poppins-Bold.ttf")
MED = str(FD / "Poppins-Medium.ttf")

ORANGE = (232, 80, 26)
INK = (22, 19, 17)
SUB = (110, 98, 86)
BG = (247, 239, 229)
GLOW = (255, 204, 172)

SHOTS = [
    ("55-iphone17pro-home-trip-card-redesign.png", "Luxury hotels,", "scored honestly."),
    ("07-trip-planner-initial.png", "Plan the whole trip", "with live prices."),
    ("02-map-plates-lasvegas.png", "Every great hotel", "on one map."),
    ("11-island-compact-fixed-and-hotel-widget.png", "Your trip, live on", "your Home Screen."),
]

SETS = {"iphone-6.9": (1320, 2868), "iphone-6.1": (1206, 2622), "duo": (1398, 2034)}

# iPhone 17 Pro Max geometry in screen pixels (screen 1320 x 2868 @3x)
SCREEN_W, SCREEN_H = 1320, 2868
SCREEN_R = 186            # 62 pt display corner radius
BEZEL = 34                # black border around the display
BAND = 22                 # aluminium band
ISLAND = (375, 110, 33)   # 125 x 36.7 pt, 11 pt from the top


def lin(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def phone(shot: Image.Image, s: int = 2) -> Image.Image:
    """Return an RGBA iPhone with the screenshot inside, drawn at s-times size then reduced (smooth edges)."""
    bw = (SCREEN_W + 2 * (BEZEL + BAND)) * s
    bh = (SCREEN_H + 2 * (BEZEL + BAND)) * s
    pad = 14 * s  # room for the side buttons
    W, H = bw + 2 * pad, bh
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0 = pad, 0
    body_r = (SCREEN_R + BEZEL + BAND) * s

    # side buttons (behind the band): left = Action, volume up, volume down; right = side button, Camera Control
    btn_col_dark, btn_col = (150, 66, 28), (214, 112, 58)
    def button(side, f0, f1, depth=9):
        ya, yb = y0 + int(bh * f0), y0 + int(bh * f1)
        if side == "l":
            box = (x0 - depth * s, ya, x0 + 6 * s, yb)
        else:
            box = (x0 + bw - 6 * s, ya, x0 + bw + depth * s, yb)
        d.rounded_rectangle(box, radius=5 * s, fill=btn_col_dark)
        inner = (box[0] + 2 * s, box[1] + 3 * s, box[2] - 2 * s, box[3] - 3 * s)
        d.rounded_rectangle(inner, radius=4 * s, fill=btn_col)
    button("l", 0.175, 0.215)
    button("l", 0.255, 0.325)
    button("l", 0.350, 0.420)
    button("r", 0.265, 0.375)
    button("r", 0.585, 0.640, depth=5)

    # aluminium band: vertical gradient Cosmic Orange with light edges
    band = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
    grad = Image.new("RGB", (bw, bh))
    gd = ImageDraw.Draw(grad)
    top, mid, low = (236, 140, 84), (205, 96, 42), (178, 78, 32)
    for x in range(bw):
        t = x / (bw - 1)
        # brighter at both side edges (light catching the curved band), darker inside
        e = min(t, 1 - t) * 2
        col = lin(top, mid, min(1, e * 6)) if e < 0.17 else lin(mid, low, min(1, (e - 0.17) * 1.5))
        gd.line([(x, 0), (x, bh)], fill=col)
    mask = Image.new("L", (bw, bh), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, bw - 1, bh - 1), radius=body_r, fill=255)
    band.paste(grad, (0, 0), mask)
    bd = ImageDraw.Draw(band)
    # thin highlight on the outer edge and a dark line where the glass meets the band
    bd.rounded_rectangle((1 * s, 1 * s, bw - 1 - 1 * s, bh - 1 - 1 * s), radius=body_r - s, outline=(250, 186, 140), width=2 * s)
    g = BAND * s
    bd.rounded_rectangle((g - 2 * s, g - 2 * s, bw - g + 2 * s, bh - g + 2 * s), radius=body_r - g + 2 * s, fill=(40, 22, 14))
    # black glass + bezel
    bd.rounded_rectangle((g, g, bw - g, bh - g), radius=body_r - g, fill=(8, 8, 10))
    img.alpha_composite(band, (x0, y0))

    # display
    sx, sy = x0 + (BAND + BEZEL) * s, y0 + (BAND + BEZEL) * s
    scr = shot.convert("RGB").resize((SCREEN_W * s, SCREEN_H * s), Image.LANCZOS)
    smask = Image.new("L", scr.size, 0)
    ImageDraw.Draw(smask).rounded_rectangle((0, 0, scr.size[0] - 1, scr.size[1] - 1), radius=SCREEN_R * s, fill=255)
    img.paste(scr, (sx, sy), smask)

    # Dynamic Island
    iw, ih, it = (v * s for v in ISLAND)
    ix = sx + (SCREEN_W * s - iw) // 2
    d = ImageDraw.Draw(img)
    pass  # island is in the capture
    # camera lens hint on the right of the island
    cr = int(ih * 0.26)
    cx, cy = ix + iw - ih // 2, sy + it + ih // 2

    # faint glass reflection across the top-left of the display
    refl = Image.new("L", img.size, 0)
    rd = ImageDraw.Draw(refl)
    rd.polygon([(sx, sy), (sx + int(SCREEN_W * s * 0.55), sy), (sx, sy + int(SCREEN_H * s * 0.30))], fill=16)
    refl = refl.filter(ImageFilter.GaussianBlur(40 * s))
    white = Image.new("RGBA", img.size, (255, 255, 255, 0))
    white.putalpha(Image.composite(refl, Image.new("L", img.size, 0), smask_full(img.size, sx, sy, scr.size, SCREEN_R * s)))
    img.alpha_composite(white)
    return img.resize((W // s, H // s), Image.LANCZOS)


def smask_full(size, sx, sy, ssize, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle((sx, sy, sx + ssize[0] - 1, sy + ssize[1] - 1), radius=r, fill=255)
    return m


def fit(d, text, path, size, max_w):
    while size > 20 and d.textlength(text, font=ImageFont.truetype(path, size)) > max_w:
        size -= 2
    return ImageFont.truetype(path, size)


def canvas(size):
    w, h = size
    bg = Image.new("RGB", size, BG)
    glow = Image.new("L", size, 0)
    ImageDraw.Draw(glow).ellipse((-w * 0.3, h * 0.25, w * 1.3, h * 1.25), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(w * 0.25))
    bg.paste(Image.new("RGB", size, GLOW), (0, 0), glow.point(lambda v: int(v * 0.55)))
    return bg


def render(size, shot_name, l1, l2, phone_cache):
    w, h = size
    img = canvas(size)
    d = ImageDraw.Draw(img)
    margin = int(w * 0.07)
    f = fit(d, max(l1, l2, key=len), BOLD, int(w * 0.088), w - 2 * margin)
    lh = int(f.size * 1.18)
    ty = int(h * 0.045)
    for i, (t, col) in enumerate(((l1, INK), (l2, ORANGE))):
        tw = d.textlength(t, font=f)
        d.text(((w - tw) / 2, ty + i * lh), t, font=f, fill=col)
    text_bottom = ty + 2 * lh + int(h * 0.025)

    ph = phone_cache[shot_name]
    avail_h = h - text_bottom - int(h * 0.035)
    avail_w = int(w * 0.80)
    scale = min(avail_h / ph.size[1], avail_w / ph.size[0])
    p = ph.resize((int(ph.size[0] * scale), int(ph.size[1] * scale)), Image.LANCZOS)
    px, py = (w - p.size[0]) // 2, text_bottom
    # soft shadow
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((px + int(p.size[0] * 0.06), py + int(p.size[1] * 0.04), px + p.size[0] - int(p.size[0] * 0.06), py + p.size[1]), radius=int(p.size[0] * 0.15), fill=110)
    sh = sh.filter(ImageFilter.GaussianBlur(w * 0.035))
    img.paste(Image.new("RGB", img.size, (120, 70, 40)), (0, 0), sh)
    img.paste(p, (px, py), p)
    return img


def main():
    phones = {name: phone(Image.open(SRC / name)) for name, _, _ in SHOTS}
    for set_name, size in SETS.items():
        out = OUT / set_name
        out.mkdir(parents=True, exist_ok=True)
        for i, (name, l1, l2) in enumerate(SHOTS, 1):
            render(size, name, l1, l2, phones).save(out / f"{i:02d}.jpg", quality=92)
        print(set_name, len(SHOTS))


if __name__ == "__main__":
    main()
