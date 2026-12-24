"""StayOdds website Android screenshots (18 Dec 2026): real captures from StayOdds 1.4.9 (with the latest over-the-air
update) in Google's own device frames from Android Studio (device-art-resources: pixel_10, pixel_10_pro_fold default
and closed). Screen size and offset come from each frame's `layout` file; back.webp goes under the capture and
mask.webp over it (corners and the camera hole). Captures that run under the status bar on a light map get the dark
demo-mode status icons from a plain screen of the same device, so the bar reads as it does on light screens.
  .venv-art/bin/python promo-artwork/make_site_android_149.py -> promo-artwork/site-android-149/*.png"""
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
ART = Path("/Applications/Android Studio.app/Contents/plugins/android/resources/device-art-resources")
CAP = ROOT / "site-android-149" / "captures"
OLD = ROOT / "real-dec17-android"
OUT = ROOT / "site-android-149"


def layout(folder):
    t = (folder / "layout").read_text()
    disp = re.search(r"display\s*\{(.*?)\}", t, re.S).group(1)
    w = int(re.search(r"width (\d+)", disp).group(1))
    h = int(re.search(r"height (\d+)", disp).group(1))
    r = re.search(r"corner_radius (\d+)", disp)
    dev = re.search(r"name device\s*x (\d+)\s*y (\d+)", t)
    return w, h, int(r.group(1)) if r else 0, int(dev.group(1)), int(dev.group(2))


def clean_shield(img, x0, x1, y0, y1):
    """the Fold emulator shows a shield icon after the clock: blend across it only"""
    px = img.load()
    for y in range(y0, y1):
        a, b = px[x0, y], px[x1, y]
        for x in range(x0 + 1, x1):
            t = (x - x0) / (x1 - x0)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img


def dark_status(img, plain, h):
    """copy the dark status icons (clock, signal, battery) from a plain light screen of the same device"""
    src = plain.crop((0, 0, img.width, h)).convert("L")
    m = src.point(lambda v: 255 if v < 110 else 0)
    img.paste(plain.crop((0, 0, img.width, h)), (0, 0), m)
    return img


def framed(shot, folder):
    w, h, r, ox, oy = layout(folder)
    shot = shot.convert("RGB")
    assert shot.size == (w, h), f"capture {shot.size} does not fit the {folder.name} screen {(w, h)}"
    back = Image.open(folder / "back.webp").convert("RGBA")
    mask = Image.open(folder / "mask.webp").convert("RGBA")
    canvas = back.copy()
    clip = Image.new("L", (w, h), 0)
    ImageDraw.Draw(clip).rounded_rectangle((0, 0, w - 1, h - 1), radius=r, fill=255) if r else clip.paste(255, (0, 0, w, h))
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    layer.paste(shot, (ox, oy), clip)
    canvas = Image.alpha_composite(canvas, layer)
    ml = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ml.paste(mask, (ox, oy))
    return Image.alpha_composite(canvas, ml)


def frame(shot, folder, out):
    canvas = framed(shot, folder)
    canvas.save(out)
    print(out.name, canvas.size)


P10 = ART / "pixel_10"
OPEN = ART / "pixel_10_pro_fold" / "default"
SHUT = ART / "pixel_10_pro_fold" / "closed"

if __name__ == "__main__":
    def L(p):
        return Image.open(p).convert("RGB")

    p10_plain = L(CAP / "p10-home.png")
    # Pixel 10 (1080 x 2424), fresh captures 18 Dec
    frame(L(CAP / "p10-home.png"), P10, OUT / "pixel10-home.png")
    frame(L(CAP / "p10-hotel.png"), P10, OUT / "pixel10-hotel.png")
    frame(dark_status(L(CAP / "p10-trip.png"), p10_plain, 110), P10, OUT / "pixel10-trip.png")
    frame(dark_status(L(CAP / "p10-flights.png"), p10_plain, 110), P10, OUT / "pixel10-flights.png")
    frame(L(CAP / "p10-compare.png"), P10, OUT / "pixel10-compare.png")
    # Pixel 10 Pro Fold open (2076 x 2152): fresh hotel spread and flight board (half open), 17 Dec home/trip/map
    inner = lambda im: clean_shield(im, 240, 296, 44, 94)  # noqa: E731
    frame(inner(L(CAP / "fold-hotel.png")), OPEN, OUT / "fold-open-hotel.png")
    frame(inner(L(CAP / "fold-board.png")), OPEN, OUT / "fold-half-open-flight-board.png")
    frame(inner(L(OLD / "ihome.png")), OPEN, OUT / "fold-open-home.png")
    frame(inner(L(OLD / "itrips.png")), OPEN, OUT / "fold-open-trip.png")
    frame(inner(L(OLD / "icompare.png")), OPEN, OUT / "fold-open-compare.png")
    frame(inner(L(OLD / "imap.png")), OPEN, OUT / "fold-open-map.png")
    # folded: the outer screen (1080 x 2364), 17 Dec captures
    outer = lambda im: clean_shield(im, 164, 220, 40, 112)  # noqa: E731
    frame(outer(L(OLD / "home.png")), SHUT, OUT / "fold-folded-home.png")
    frame(outer(L(OLD / "hotel.png")), SHUT, OUT / "fold-folded-hotel.png")


def web(name, out_dir, wide=False):
    """the website look of framed-146: the device on flat peach (251, 237, 228) with a soft shadow, webp for the page
    (600 wide for phones, 1200 for the open Fold) and a bigger JPG in full/ for the press kit"""
    from PIL import ImageFilter
    dev = Image.open(OUT / f"{name}.png").convert("RGBA")
    res = {}
    for kind, cw in (("web", 1200 if wide else 600), ("full", 2400 if wide else 1200)):
        mx = round(cw * (0.09 if wide else 0.073))
        dw = cw - 2 * mx
        d = dev.resize((dw, round(dev.height * dw / dev.width)), Image.LANCZOS)
        ch = d.height + 2 * mx
        c = Image.new("RGBA", (cw, ch), (251, 237, 228, 255))
        sh = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        a = d.split()[3].point(lambda v: round(v * 0.22))
        blk = Image.new("RGBA", d.size, (60, 30, 10, 255))
        blk.putalpha(a)
        sh.paste(blk, (mx, mx + round(cw * 0.012)), blk)
        sh = sh.filter(ImageFilter.GaussianBlur(cw * 0.018))
        c = Image.alpha_composite(c, sh)
        c.alpha_composite(d, (mx, mx))
        c = c.convert("RGB")
        if kind == "web":
            c.save(out_dir / f"{name}.webp", quality=82, method=6)
        else:
            (out_dir / "full").mkdir(parents=True, exist_ok=True)
            c.save(out_dir / "full" / f"{name}.jpg", quality=86, optimize=True, progressive=True)
        res[kind] = c.size
    print(name, res)


def tile(name, out_dir, tname):
    """a 1600 x 1147 tile for the guide's What's new row, like framed-146/guide-*.webp"""
    from PIL import ImageFilter
    dev = Image.open(OUT / f"{name}.png").convert("RGBA")
    dh = 1000
    d = dev.resize((round(dev.width * dh / dev.height), dh), Image.LANCZOS)
    c = Image.new("RGBA", (1600, 1147), (251, 237, 228, 255))
    x, y = (1600 - d.width) // 2, (1147 - dh) // 2
    blk = Image.new("RGBA", d.size, (60, 30, 10, 255))
    blk.putalpha(d.split()[3].point(lambda v: round(v * 0.22)))
    sh = Image.new("RGBA", c.size, (0, 0, 0, 0))
    sh.paste(blk, (x, y + 18), blk)
    c = Image.alpha_composite(c, sh.filter(ImageFilter.GaussianBlur(28)))
    c.alpha_composite(d, (x, y))
    c.convert("RGB").save(out_dir / f"{tname}.webp", quality=82, method=6)
    print(tname)


if __name__ == "__main__" and len(sys.argv) > 1:
    site = Path(sys.argv[1])
    site.mkdir(parents=True, exist_ok=True)
    for n in ("pixel10-home", "pixel10-hotel", "pixel10-trip", "pixel10-flights", "pixel10-compare", "fold-folded-home", "fold-folded-hotel"):
        web(n, site)
    for n in ("fold-open-hotel", "fold-half-open-flight-board", "fold-open-home", "fold-open-trip", "fold-open-compare", "fold-open-map"):
        web(n, site, wide=True)
    tile("fold-half-open-flight-board", site, "guide-fold-flight-board")
    tile("pixel10-flights", site, "guide-pixel10-flights")
    tile("fold-open-hotel", site, "guide-fold-hotel")
