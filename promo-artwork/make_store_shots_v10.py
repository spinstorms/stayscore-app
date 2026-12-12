"""StayOdds App Store screenshots v10 (9 Dec 2026, for 1.3.1): v9's Hotels.com / Expedia / Booking style
(one big two-line headline, one iPhone in Apple's official frame running off the bottom), with the AI first:
image 1 = Ask StayOdds plus a row of three chips (Apple Intelligence / Free & private / Works with Siri),
the way Expedia and Booking.com lead with their AI trip planners. Reuses make_store_shots_v9 (frame, fonts, canvas).
  python3 promo-artwork/make_store_shots_v10.py -> final-v10/iphone-6.9/NN.jpg (1320x2868) and iphone-6.1 (1206x2622)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import make_store_shots_v9 as v9
from make_store_shots_v9 import font, canvas, brand, compose, BEZEL, INK, ORANGE

D5, D9 = ROOT / "real-dec5-sim", ROOT / "real-dec9-sim"
AI_CHIPS = ("Apple Intelligence", "Free & private", "Works with Siri")
SHOTS = [  # (file, line 1 in ink, line 2 in orange, chips)
    (D9 / "iphone-ask.png", "Just ask for", "the stay you want.", AI_CHIPS),
    (D9 / "iphone-home.png", "Luxury hotels,", "scored honestly.", None),
    (D9 / "iphone-hotel-eiger.png", "One honest score", "for every hotel.", None),
    (D9 / "iphone-rate-scout.png", "Find the cheapest", "nights to go.", None),
    (D5 / "iphone-trip-globe.png", "Plan the whole trip,", "flights included.", None),
    (D5 / "iphone-lock-screen-live-activity.png", "Your flight, live", "in the Dynamic Island.", None),
    (D5 / "iphone-head-to-head.png", "Two hotels?", "See which wins.", None),
]

def sparkle(d, cx, cy, r, fill):
    """Four-point sparkle (the AI mark the app uses on Home and in Ask StayOdds)."""
    k = r * .28
    d.polygon([(cx, cy - r), (cx + k, cy - k), (cx + r, cy), (cx + k, cy + k), (cx, cy + r), (cx - k, cy + k), (cx - r, cy), (cx - k, cy - k)], fill=fill)

def chips(img, y, labels):
    W = img.width; d = ImageDraw.Draw(img); f = font(int(W * .031), "demi")
    h = int(W * .066); pad = int(h * .42); ic = int(h * .5); gap = int(W * .018)
    widths = [pad + ic + int(h * .2) + d.textlength(t, font=f) + pad for t in labels]
    while sum(widths) + gap * (len(labels) - 1) > W * .94:  # shrink to fit the 6.1-inch width
        f = font(f.size - 2); widths = [pad + ic + int(h * .2) + d.textlength(t, font=f) + pad for t in labels]
    x = (W - sum(widths) - gap * (len(labels) - 1)) / 2
    for t, w in zip(labels, widths):
        d.rounded_rectangle((x, y, x + w, y + h), radius=h / 2, fill=(255, 255, 255), outline=(240, 200, 178), width=max(2, W // 400))
        sparkle(d, x + pad + ic / 2, y + h / 2, ic / 2, ORANGE)
        d.text((x + pad + ic + int(h * .2), y + h / 2), t, font=f, fill=INK, anchor="lm")
        x += w + gap
    return y + h

def make(src, l1, l2, labels, W, H, first):
    img = canvas(W, H); d = ImageDraw.Draw(img)
    y = int(H * .04)
    if first: y = brand(img, y, int(W * .058)) + int(H * .014)
    else: y += int(H * .012)
    size = int(W * .098)
    while max(d.textlength(l1, font=font(size)), d.textlength(l2, font=font(size))) > W * .9: size -= 2
    f = font(size)
    for i, (t, c) in enumerate(((l1, INK), (l2, ORANGE))):
        d.text((W / 2, y + i * size * 1.12), t, font=f, fill=c, anchor="mt")
    top = int(y + 2 * size * 1.12 + H * .024)
    if labels: top = chips(img, top, labels) + int(H * .022)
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
        out = ROOT / "final-v10" / folder; out.mkdir(parents=True, exist_ok=True)
        for i, (src, l1, l2, labels) in enumerate(SHOTS, 1):
            if only and f"{i:02d}" not in only: continue
            make(src, l1, l2, labels, W, H, i == 1).save(out / f"{i:02d}.jpg", quality=92)
            print(out / f"{i:02d}.jpg")
