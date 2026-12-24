"""Google Play feature graphic (1024 x 500) copied from the App Store header art v15 (24 Dec 2026, Oliver: "copy the
artwork that we use on the App Store ... change the phone to Android and the watch to Android").
Same chalet backdrop, headline and chips; devices are Google's own: Pixel 10 and the closed Pixel 10 Pro Fold from the
Android Studio device frames (site-android-149), and the Pixel Watch 5 product render (wear-pixelwatch) showing the
1.6.9 stay tile. Drawn at 4x and scaled down.
  .venv-art/bin/python promo-artwork/make_play_feature_169.py [uncharted-itinerary-live path] -> play-169/feature-1024x500.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "apple-bezels"))
from make_header_v11 import shadow
from make_header_v12 import backdrop, shade, chip
from make_header_v13 import headline

K = 4; W, H = 1024 * K, 500 * K
A = ROOT / "site-android-149"
PHONE = str(ROOT / "play-169" / "pixel10-hotel-169.png")   # 1.6.9 capture, 24 Dec
FOLD = sys.argv[3] if len(sys.argv) > 3 else str(A / "fold-folded-hotel.png")
OPEN = str(ROOT / "play-169" / "fold-open-compare-map-169.png")   # 1.6.9 Compare map with distances
TILE = ROOT / "play-169" / "wear" / "v169-wear-4-tile-stay.png"
BASE = ROOT / "wear-pixelwatch" / "_base_pixel_watch_5_curry.jpg"
CX, CY, R_GLASS, R_SCREEN, R_CASE = 360, 362, 249, 238, 266   # from wear-pixelwatch/make.py


def device(path, height, angle=0):
    d = Image.open(path).convert("RGBA"); s = height / d.height
    d = d.resize((int(d.width * s), height), Image.LANCZOS)
    return d.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else d


def pixel_watch(height, angle=0):
    """Google's Pixel Watch 5 render cut from its plain backdrop (case and strap), with the capture on the glass."""
    S = 3; b = Image.open(BASE).convert("RGB"); w, h = b.size

    def disc(r, soft=0):
        m = Image.new("L", (w * S, h * S), 0)
        ImageDraw.Draw(m).ellipse(((CX - r) * S, (CY - r) * S, (CX + r) * S, (CY + r) * S), fill=255)
        m = m.resize((w, h), Image.LANCZOS)
        return m.filter(ImageFilter.GaussianBlur(soft)) if soft else m
    key = b.copy(); MARK = (255, 0, 255)
    for seed in ((2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3), (2, h // 2), (w - 3, h // 2)):
        if key.getpixel(seed) != MARK:
            ImageDraw.floodfill(key, seed, MARK, thresh=26)
    alpha = Image.new("L", (w, h), 255); pa = alpha.load(); pk = key.load()
    for y in range(h):
        for x in range(w):
            if pk[x, y] == MARK:
                pa[x, y] = 0
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))
    b.paste(Image.new("RGB", (w, h), (0, 0, 0)), (0, 0), disc(R_GLASS - 3, 1.2))
    scr = Image.open(TILE).convert("RGB").resize((2 * R_SCREEN, 2 * R_SCREEN), Image.LANCZOS)
    lay = Image.new("RGB", (w, h)); lay.paste(scr, (CX - R_SCREEN, CY - R_SCREEN)); b.paste(lay, (0, 0), disc(R_SCREEN))
    out = b.convert("RGBA"); out.putalpha(alpha); out = out.crop(alpha.getbbox())
    s_ = height / out.height; out = out.resize((int(out.width * s_), height), Image.LANCZOS)
    return out.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else out


def put(img, obj, x, y, blur, alpha=140):
    shadow(img, obj, x, y, blur, alpha); img.paste(obj, (x, y), obj)


def main():
    img = backdrop(W, H, 12, .55); shade(img, 900, 2700, 165)
    d = ImageDraw.Draw(img)
    op = device(OPEN, 1540, -3); put(img, op, 70, (H - op.height) // 2 + 30, 50, 150)
    size = 160; tx, ty = 1740, 520
    headline(d, tx, ty, size)
    cy = int(ty + 3 * size * 1.06 + 56)
    chip(img, tx, cy, 108, "4,000+ luxury hotels"); chip(img, tx, cy + 138, 108, "Foldables · Tablets · Wear OS")
    ph = device(PHONE, 2000, -5); px = W - ph.width - 470; put(img, ph, px, 200, 50)
    wa = pixel_watch(1000, 6); put(img, wa, W - wa.width - 40, H - wa.height + 110, 40, 120)
    out = ROOT / "play-169" / "feature-1024x500.png"
    img.resize((1024, 500), Image.LANCZOS).convert("RGB").save(out); print(out)
    img.resize((2048, 1000), Image.LANCZOS).convert("RGB").save(ROOT / "play-169" / "feature-preview-2048.png")


if __name__ == "__main__":
    main()
