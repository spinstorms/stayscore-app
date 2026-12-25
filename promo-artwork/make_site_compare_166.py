"""Compare pictures for the website guide (25 Dec 2026): real captures of the latest Compare and its map, in Apple's
official iPhone 17 Pro Max frame and Google's Pixel 10 Pro Fold frame, on the site's flat peach.
  .venv-art/bin/python promo-artwork/make_site_compare_166.py <site>/assets/app-page/compare-166"""
import sys
from pathlib import Path
from PIL import Image, ImageFilter
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_site_android_149 as site  # noqa: E402
from make_store_shots_v9 import compose  # noqa: E402

OUT = ROOT / "site-compare-166"
CAP = OUT / "captures"
site.OUT = OUT
BEZEL = ROOT / "apple-bezels" / "iphone-17-pro-max-cosmic-orange.png"


def pair(names, height, gap, out):
    """two devices side by side on the 1600 x 1147 tile"""
    d = [Image.open(OUT / f"{n}.png").convert("RGBA") for n in names]
    d = [i.resize((round(i.width * height / i.height), height), Image.LANCZOS) for i in d]
    c = Image.new("RGBA", (1600, 1147), (251, 237, 228, 255))
    x = (1600 - sum(i.width for i in d) - gap) // 2
    y = (1147 - height) // 2
    sh = Image.new("RGBA", c.size, (0, 0, 0, 0))
    xs = [x, x + d[0].width + gap]
    for i, px in zip(d, xs):
        blk = Image.new("RGBA", i.size, (60, 30, 10, 255))
        blk.putalpha(i.split()[3].point(lambda v: round(v * 0.22)))
        sh.paste(blk, (px, y + 18), blk)
    c = Image.alpha_composite(c, sh.filter(ImageFilter.GaussianBlur(28)))
    for i, px in zip(d, xs):
        c.alpha_composite(i, (px, y))
    c.convert("RGB").save(out, quality=82, method=6)


if __name__ == "__main__":
    dest = Path(sys.argv[1])
    dest.mkdir(parents=True, exist_ok=True)
    for n in ("iphone-compare", "iphone-compare-map"):
        compose(str(BEZEL), Image.open(CAP / f"{n}.png")).save(OUT / f"{n}.png")
        site.web(n, dest)
    for n in ("fold-compare", "fold-compare-map"):
        im = site.clean_shield(Image.open(CAP / f"{n}.png").convert("RGB"), 222, 270, 44, 94)
        site.frame(im, site.OPEN, OUT / f"{n}.png")
        site.web(n, dest, wide=True)
    pair(("iphone-compare", "iphone-compare-map"), 1000, 70, dest / "guide-iphone-compare.webp")
    pair(("fold-compare", "fold-compare-map"), 700, 40, dest / "guide-android-compare.webp")
