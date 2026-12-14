"""App Store header v4 (3840x1646) + Google Play feature graphic (1024x500): the whole family of devices
(iPad, open iPhone Duo, iPhone, Apple Watch) with real current screens, headline and feature chips.
Variants: dark (espresso + Maldives glow) and light (cream)."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import make_store_shots_v3 as m

UP = Path("/mnt/user-data/uploads")
OUT = m.ROOT / "final-v4"
OUT.mkdir(exist_ok=True)
_C = m.ROOT / "screens-9am"  # same screens with the clocks set to 9:41 (set_clocks_9am.py)
SHOTS = {
    "ipad": _C / "ipad.png",      # iPad Home: satellite trip map + departures board
    "duo": _C / "duo.png",        # open Duo: hotel card on the map, Score of the Day, films
    "iphone": _C / "iphone.png",  # iPhone hotel scorecard
    "watch": _C / "watch.png",    # Watch face with the StayOdds complication
}


def tablet(canvas, shot, x, y, w, radius_f=0.045, rim_f=0.022):
    rim = int(w * rim_f)
    radius = int(w * radius_f)
    sw = w - 2 * rim
    sh = int(shot.height * sw / shot.width)
    h = sh + 2 * rim
    box = (x, y, x + w, y + h)
    m.shadow(canvas, box, radius, int(w * 0.04))
    m.body(canvas, box, radius, rim)
    s = shot.resize((sw, sh), Image.LANCZOS)
    canvas.paste(s, (x + rim, y + rim), m.rounded(s, radius - rim))
    return box


def watch(canvas, shot, x, y, w):
    rim = int(w * 0.09)
    sw = w - 2 * rim
    sh = int(shot.height * sw / shot.width)
    h = sh + 2 * rim
    box = (x, y, x + w, y + h)
    d = ImageDraw.Draw(canvas)
    # strap
    sx0, sx1 = x + w * 0.2, x + w * 0.8
    d.rounded_rectangle([sx0, y - h * 0.32, sx1, y + h * 1.32], radius=int(w * 0.18), fill=(48, 42, 38))
    m.shadow(canvas, box, int(w * 0.26), int(w * 0.06))
    m.body(canvas, box, int(w * 0.26), rim)
    s = shot.resize((sw, sh), Image.LANCZOS)
    canvas.paste(s, (x + rim, y + rim), m.rounded(s, int(w * 0.18)))
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle([x + w - 4, y + h * 0.22, x + w + int(w * 0.06), y + h * 0.40], radius=8, fill=(90, 84, 78))
    return box


def make(variant, W=3840, H=1646, text=True):
    s = W / 3840
    if variant == "dark":
        bg = Image.open(m.ROOT.parent / "assets/images/hero/maldives.jpg").convert("RGB")
        k = max(W / bg.width, H / bg.height)
        bg = bg.resize((int(bg.width * k), int(bg.height * k)), Image.LANCZOS)
        bg = bg.crop(((bg.width - W) // 2, (bg.height - H) // 2, (bg.width - W) // 2 + W, (bg.height - H) // 2 + H)).filter(ImageFilter.GaussianBlur(int(14 * s) or 1))
        shade = Image.new("L", (W, H))
        sd = ImageDraw.Draw(shade)
        for xx in range(W):
            a = 236 if xx < W * 0.30 else max(120, int(236 - (xx - W * 0.30) / (W * 0.4) * 116))
            sd.line([(xx, 0), (xx, H)], fill=a)
        img = bg.copy()
        img.paste(Image.new("RGB", (W, H), (18, 14, 12)), (0, 0), shade)
        ink, sub, accent = (255, 255, 255), (228, 220, 210), m.PEACH
    else:
        img = Image.new("RGB", (W, H), (246, 238, 228))
        glow = Image.new("L", (W, H), 0)
        ImageDraw.Draw(glow).ellipse([W * 0.42, -H * 0.4, W * 1.15, H * 1.25], fill=150)
        img.paste(Image.new("RGB", (W, H), (255, 214, 186)), (0, 0), glow.filter(ImageFilter.GaussianBlur(int(260 * s) or 1)))
        ink, sub, accent = (20, 18, 16), (94, 85, 75), m.ORANGE
    d = ImageDraw.Draw(img)

    if text:
        # one short phrase, centred (Apple: keep the focal point in the centre; text short)
        f = m.F(m.BOLD, 92 * s)
        parts = [("Every score. ", ink), ("Every trip. ", accent), ("Every screen.", ink)]
        tw = sum(d.textlength(t, font=f) for t, _ in parts)
        tx, ty = (W - tw) / 2, int(70 * s)
        for t, c in parts:
            d.text((tx, ty), t, font=f, fill=c)
            tx += d.textlength(t, font=f)
        top = int(230 * s)
    else:
        top = int(120 * s)
    # devices fanned around the centre: iPad back-left, open Duo back-right, iPhone front and centre, Watch beside it
    ipad = Image.open(SHOTS["ipad"]).convert("RGB")
    tablet(img, ipad, int(560 * s), top + int(60 * s), int(1500 * s))
    duo = Image.open(SHOTS["duo"]).convert("RGB")
    m.device(img, duo, "fold-open", int(1880 * s), top + int(170 * s), int(1440 * s))
    ph = Image.open(SHOTS["iphone"]).convert("RGB")
    m.device(img, ph, "iphone", int(1660 * s), top - int(40 * s), int(560 * s))
    wt = Image.open(SHOTS["watch"]).convert("RGB")
    watch(img, wt, int(2330 * s), top + int(1010 * s), int(280 * s))
    m.badge(img, "96%", "StayOdds score", m.ORANGE, int(1640 * s), top + int(640 * s), "l", 1.15 * s)
    m.badge(img, "93%", "trip score", (30, 30, 30), int(2260 * s), top + int(250 * s), "r", 1.15 * s)
    return img


if __name__ == "__main__":
    for v in ("dark", "light"):
        for t in (True, False):
            a = make(v, text=t)
            name = f"app-store-header-{v}{'' if t else '-notext'}-3840x1646.png"
            a.save(OUT / name, optimize=True)
            a.resize((1280, 549), Image.LANCZOS).save(f"/tmp/hdr4-{v}{'' if t else '-notext'}.png")
        full = make(v, 1166, 500)
        full = full.crop(((1166 - 1024) // 2, 0, (1166 - 1024) // 2 + 1024, 500))
        full.save(OUT / f"google-play-feature-{v}-1024x500.png", optimize=True)
    print("ok")
