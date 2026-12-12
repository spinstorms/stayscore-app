"""StayOdds App Store screenshots v9 (9 Dec 2026), the Hotels.com / Expedia / Booking formula Oliver asked for:
one big two-line headline, one iPhone in Apple's official frame (promo-artwork/apple-bezels), nothing else on top.
The phone runs off the bottom edge so the screen fills the image. Brand line on the first image only.
Fonts: Avenir Next (ships with macOS). Run on the Mac with Pillow + numpy:
  python3 promo-artwork/make_store_shots_v9.py -> final-v9/iphone-6.9/NN.jpg (1320x2868) and iphone-6.1 (1206x2622)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "apple-bezels"))
from bezel import compose
AV = "/System/Library/Fonts/Avenir Next.ttc"
def font(size, face="bold"): return ImageFont.truetype(AV, size, index={"bold": 0, "demi": 2, "heavy": 8, "medium": 5}[face])
ORANGE = (232, 80, 26); INK = (22, 19, 17); BG = (247, 239, 229); GLOW = (255, 204, 172)
BEZEL = ROOT / "apple-bezels" / "iphone-17-pro-max-cosmic-orange.png"
ICON = ROOT.parent / "assets" / "images" / "icon.png"
D5, D9 = ROOT / "real-dec5-sim", ROOT / "real-dec9-sim"
SHOTS = [  # (file, line 1 in ink, line 2 in orange)
    (D9 / "iphone-home.png", "Luxury hotels,", "scored honestly."),
    (D9 / "iphone-hotel-eiger.png", "One honest score", "for every hotel."),
    (D9 / "iphone-ask.png", "Just ask for", "the stay you want."),
    (D9 / "iphone-rate-scout.png", "Find the cheapest", "nights to go."),
    (D5 / "iphone-trip-globe.png", "Plan the whole trip,", "flights included."),
    (D5 / "iphone-lock-screen-live-activity.png", "Your flight, live", "in the Dynamic Island."),
    (D5 / "iphone-head-to-head.png", "Two hotels?", "See which wins."),
]

def canvas(W, H):
    bg = Image.new("RGB", (W, H), BG); g = Image.new("L", (W, H), 0)
    ImageDraw.Draw(g).ellipse((-W * .4, H * .35, W * 1.4, H * 1.5), fill=255)
    bg.paste(Image.new("RGB", (W, H), GLOW), (0, 0), g.filter(ImageFilter.GaussianBlur(W * .25)).point(lambda v: int(v * .6)))
    return bg

def brand(img, y, h):
    d = ImageDraw.Draw(img); f = font(int(h * .66), "demi"); t = "StayOdds"
    ic = Image.open(ICON).convert("RGBA").resize((h, h), Image.LANCZOS)
    m = Image.new("L", ic.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, h - 1, h - 1), radius=int(h * .225), fill=255); ic.putalpha(m)
    w = h + int(h * .28) + d.textlength(t, font=f) + d.textlength(".", font=f); x = int((img.width - w) / 2)
    img.paste(ic, (x, y), ic); tx = x + h + int(h * .28)
    d.text((tx, y + h / 2), t, font=f, fill=INK, anchor="lm"); d.text((tx + d.textlength(t, font=f), y + h / 2), ".", font=f, fill=ORANGE, anchor="lm")
    return y + h

def make(src, l1, l2, W, H, first):
    img = canvas(W, H); d = ImageDraw.Draw(img)
    y = int(H * .045)
    if first: y = brand(img, y, int(W * .062)) + int(H * .016)
    else: y += int(H * .012)
    size = int(W * .098)
    while max(d.textlength(l1, font=font(size)), d.textlength(l2, font=font(size))) > W * .9: size -= 2
    f = font(size)
    for i, (t, c) in enumerate(((l1, INK), (l2, ORANGE))):
        d.text((W / 2, y + i * size * 1.12), t, font=f, fill=c, anchor="mt")
    top = int(y + 2 * size * 1.12 + H * .028)
    dv = compose(str(BEZEL), Image.open(src))
    sc = W * .86 / dv.width; dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    x = (W - dv.width) // 2
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((x + dv.width * .05, top + dv.height * .02, x + dv.width * .95, top + dv.height), radius=int(dv.width * .12), fill=110)
    img.paste(Image.new("RGB", img.size, (130, 72, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(W * .03)))
    img.paste(dv, (x, top), dv)
    return img

if __name__ == "__main__":
    only = sys.argv[1:]
    for folder, (W, H) in (("iphone-6.9", (1320, 2868)), ("iphone-6.1", (1206, 2622))):
        out = ROOT / "final-v9" / folder; out.mkdir(parents=True, exist_ok=True)
        for i, (src, l1, l2) in enumerate(SHOTS, 1):
            if not src.exists(): print("waiting for", src.name); continue
            if only and f"{i:02d}" not in only: continue
            make(src, l1, l2, W, H, i == 1).save(out / f"{i:02d}.jpg", quality=92)
            print(out / f"{i:02d}.jpg")
