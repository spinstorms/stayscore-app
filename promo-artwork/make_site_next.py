"""stayodds.com/app and /guide pictures from the newest captures (28 Dec 2026), same looks and sizes as before:
the App Store set as webp, Android in Google's own frames on flat peach, a hero of two iPhones over a bright sea.
  .venv-art/bin/python promo-artwork/make_site_next.py <website repo>   -> assets/app-page/store-next/*.webp and full/*.jpg"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
R = Path(__file__).resolve().parent
sys.path.insert(0, str(R))
import make_site_android_149 as a
from make_store_shots_v9 import compose
OUT = Path(sys.argv[1]) / "assets/app-page/store-next"
OUT.mkdir(parents=True, exist_ok=True)
N = R.parent / "app-store-screenshots/next"
C = R / "captures-next"
BEZ = R / "apple-bezels/iphone-17-pro-max-cosmic-orange.png"
def shrink(src, dst, w):
    im = Image.open(src).convert("RGB"); im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(OUT / dst, quality=84, method=6)
for f in sorted((N / "iphone-6.9").glob("*.jpg")): shrink(f, f"{f.stem}.webp", 720)
for f in sorted((N / "iphone-duo-landscape").glob("*.jpg")): shrink(f, f"duo-{f.stem[3:]}.webp", 1100)
for f in sorted((N / "ipad-13").glob("*.jpg")): shrink(f, f"ipad-{f.stem[3:]}.webp", 900)
tmp = C / "framed"; tmp.mkdir(exist_ok=True); a.OUT = tmp
for k in ("home", "hotel", "trip", "live2", "cmp", "ex", "top", "cheap"):
    a.frame(a.clean_shield(Image.open(C / "android" / f"ph-{k}.png").convert("RGB"), 164, 220, 40, 112), a.SHUT, tmp / f"android-{k.rstrip('2')}.png"); a.web(f"android-{k.rstrip('2')}", OUT)
for k in ("home", "hotel", "trip", "live", "cmp", "ex", "top", "cheap"):
    a.frame(a.clean_shield(Image.open(C / "android" / f"fo-{k}.png").convert("RGB"), 240, 296, 44, 94), a.OPEN, tmp / f"fold-{k}.png"); a.web(f"fold-{k}", OUT, wide=True)
# iPhone screens alone for the guide, in the same look as the Android ones
for k, n in (("simple-home", "home"), ("full-w", "hotel"), ("full-live3", "live"), ("full-tr", "trip"), ("full-compare3", "compare"), ("full-pass", "passport"), ("full-ww", "weather"), ("full-ex", "explore"), ("full-top", "top")):
    compose(str(BEZ), Image.open(C / "iphone" / f"{k}.png")).save(tmp / f"iphone-{n}.png"); a.web(f"iphone-{n}", OUT)
def tile(names, out, bg=(251, 237, 228), photo=None, size=(1600, 1147), h=1000):
    c = Image.new("RGB", size, bg)
    if photo:
        p = Image.open(photo).convert("RGB"); s = max(size[0] / p.width, size[1] / p.height); p = p.resize((round(p.width * s), round(p.height * s)), Image.LANCZOS)
        x = (p.width - size[0]) // 2; y = (p.height - size[1]) // 2; c.paste(p.crop((x, y, x + size[0], y + size[1])).filter(ImageFilter.GaussianBlur(7)))
    ds = [Image.open(tmp / f"{n}.png").convert("RGBA") for n in names]; ds = [d.crop(d.getbbox()) for d in ds]; ds = [d.resize((round(d.width * h / d.height), h), Image.LANCZOS) for d in ds]
    gap = 70; x = (size[0] - sum(d.width for d in ds) - gap * (len(ds) - 1)) // 2
    for i, d in enumerate(ds):
        y = (size[1] - h) // 2 + (0 if len(ds) == 1 else (-26, 34)[i % 2])
        sh = Image.new("L", size, 0); sh.paste(d.split()[3].point(lambda v: round(v * .4)), (x, y + 22)); c.paste((70, 40, 20), (0, 0), sh.filter(ImageFilter.GaussianBlur(26))); c.paste(d, (x, y), d); x += d.width + gap
    c.save(OUT / out, quality=84, method=6)
tile(["iphone-live", "iphone-hotel"], "hero.webp", photo=R.parent / "assets/images/regions/maldives.webp", size=(1200, 1042), h=940)
for n in ("iphone-live", "iphone-hotel", "iphone-top", "iphone-compare"): tile([n], f"guide-{n}.webp")
for n in ("fold-live", "fold-hotel", "fold-cmp", "fold-top"): tile([n], f"guide-{n}.webp")


def banner(out, W, H, photo=None):
    """press page and email banner: name, promise and devices, drawn at the size it is saved in"""
    from make_store_shots_v9 import font, INK, ORANGE
    from PIL import ImageOps
    k = H / 823
    c = Image.new("RGB", (W, H), (251, 237, 228))
    if photo:
        c.paste(ImageOps.fit(Image.open(photo).convert("RGB"), (W, H), Image.LANCZOS, centering=(.5, .6)))
        veil = Image.linear_gradient("L").rotate(90).resize((W, H)).point(lambda v: round(max(0, 236 - v * 1.15)))
        c.paste((251, 240, 230), (0, 0), veil)
    d = ImageDraw.Draw(c); x = round(80 * k)
    lg = Image.open(R.parent / "assets/images/stayodds-logo.png").convert("RGBA").resize((round(110 * k),) * 2, Image.LANCZOS); c.paste(lg, (x, round(74 * k)), lg)
    f = font(round(66 * k)); d.text((x + 140 * k, 129 * k), "StayOdds", font=f, fill=INK, anchor="lm"); d.text((x + 140 * k + d.textlength("StayOdds", font=f), 129 * k), ".", font=f, fill=ORANGE, anchor="lm")
    f = font(round(104 * k)); d.text((x, 232 * k), "Hotel + ", font=f, fill=INK); d.text((x + d.textlength("Hotel + ", font=f), 232 * k), "Flight", font=f, fill=ORANGE); d.text((x, 350 * k), "Tracker.", font=f, fill=ORANGE)
    f = font(round(42 * k)); d.text((x, 502 * k), "Over 4,000 luxury hotels,", font=f, fill=INK); d.text((x, 556 * k), "scored honestly.", font=f, fill=INK)
    d.text((x, 640 * k), "Your flight, live on a map.", font=f, fill=INK)
    h = round(H * 1.0); X = [W - round(h * 1.0) - round(40 * k), W - round(h * .5) - round(20 * k)]
    for i, n in enumerate(("iphone-live", "iphone-hotel")):
        dv = Image.open(tmp / f"{n}.png").convert("RGBA"); dv = dv.crop(dv.getbbox()); dv = dv.resize((round(dv.width * h / dv.height), h), Image.LANCZOS); y = round((60, 120)[i] * k)
        s = Image.new("L", (W, H), 0); s.paste(dv.split()[3].point(lambda v: round(v * .4)), (X[i], y + round(18 * k))); c.paste((70, 40, 20), (0, 0), s.filter(ImageFilter.GaussianBlur(22 * k))); c.paste(dv, (X[i], y), dv)
    c.save(out, quality=88)
sea = R.parent / "assets/images/regions/maldives.webp"
P = Path(sys.argv[1]) / "assets/press"
banner(P / "stayodds-press-hero.webp", 1920, 823, sea)
banner(P / "stayodds-banner-2400.jpg", 2400, 1029, sea)
