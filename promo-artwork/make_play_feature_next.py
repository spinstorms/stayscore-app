"""Google Play banner (feature graphic, 1024 x 500), 28 Dec 2026: the new design, hotels and flights together over Trunk Bay (a photo of its own, not the iPhone header).
Devices are Google's own frames (captures-next/framed); the watch is Google's Pixel Watch 5 render. Drawn at 4x.
  .venv-art/bin/python promo-artwork/make_play_feature_next.py [fold.png] [phone.png] [watch tile.png]"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
ROOT = Path(__file__).resolve().parent; sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "apple-bezels"))
import make_play_feature_169 as old
from make_play_feature_169 import device, put, pixel_watch
from make_play_shots import font
K = 4; W, H = 1024 * K, 500 * K
F = ROOT / "captures-next" / "framed"
arg = lambda n, d: sys.argv[n] if len(sys.argv) > n else str(d)
BG, BG_AT = "promo-artwork/play-next/bg/trunk-bay-st-john.jpg", ".3"


def main():
    # the photo as it is, no glow or haze over it (Oliver, 28 Dec 2026); words are white with a soft shadow
    name, at = (sys.argv[4].split("@") + [".5"])[:2] if len(sys.argv) > 4 else (BG, BG_AT)
    bg = Image.open(ROOT.parent / name).convert("RGB")
    s = max(W / bg.width, H / bg.height); bg = bg.resize((int(bg.width * s) + 1, int(bg.height * s) + 1), Image.LANCZOS)
    x, y = (bg.width - W) // 2, int((bg.height - H) * float(at)); img = bg.crop((x, y, x + W, y + H))
    img = ImageEnhance.Brightness(img).enhance(1.06)
    op = device(arg(1, F / "fold-live.png"), 1500, -3); put(img, op, 40, (H - op.height) // 2 + 20, 50, 130)
    ph = device(arg(2, F / "android-hotel.png"), 1900, 5); put(img, ph, W - ph.width - 215, 170, 50, 130)
    old.TILE = Path(arg(3, old.TILE)); wa = pixel_watch(800, 6); put(img, wa, W - wa.width - 24, H - wa.height + 70, 40, 120)
    cx = 2140; size = 160; y0 = 620
    ic = Image.open(ROOT.parent / "assets/images/icon-main.png").convert("RGB").resize((230, 230), Image.LANCZOS)
    r = Image.new("L", (230, 230), 0); ImageDraw.Draw(r).rounded_rectangle((0, 0, 229, 229), radius=54, fill=255); img.paste(ic, (cx - 115, y0 - 90), r)
    words = (("Hotels scored", 0), ("honestly.", 1), ("Flights live.", 0))
    sh = Image.new("L", (W, H), 0); ds = ImageDraw.Draw(sh)
    for i, (t, _) in enumerate(words): ds.text((cx, y0 + 226 + i * size * 1.1), t, font=font(size), fill=255, anchor="mt")
    for r2, k in ((40, .8), (10, .7)): img.paste(Image.new("RGB", (W, H), (6, 26, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(r2)).point(lambda v, k=k: int(v * k)))
    d = ImageDraw.Draw(img)
    for i, (t, hot) in enumerate(words): d.text((cx, y0 + 220 + i * size * 1.1), t, font=font(size), fill="white", anchor="mt")
    if len(sys.argv) > 5: img.resize((1400, 684), Image.LANCZOS).save(sys.argv[5], quality=90); return
    out = ROOT / "play-next" / "feature-1024x500.png"
    img.resize((1024, 500), Image.LANCZOS).convert("RGB").save(out)
    img.resize((2048, 1000), Image.LANCZOS).convert("RGB").save(ROOT / "play-next" / "feature-preview-2048.jpg", quality=92)
    Image.open(ROOT.parent / "assets/images/icon-main.png").convert("RGB").resize((512, 512), Image.LANCZOS).save(ROOT / "play-next" / "icon-512.png")


if __name__ == "__main__":
    main()
