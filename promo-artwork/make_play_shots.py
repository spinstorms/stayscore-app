"""StayOdds Google Play phone screenshots (9 Dec 2026). Same look as the App Store set (make_store_shots_v9.py): one big
two-line headline, one phone, nothing else on top. The screens are real captures from the Android app on the Pixel
Fold emulator's outer screen (1080 x 2364, demo-mode status bar at 9:00) in promo-artwork/real-dec9-android/.
The phone is Google's official Pixel 10 Pro Fold frame from Android Studio, folded. Never a drawn or generic one.
Run on the Mac with Pillow:
  python3 promo-artwork/make_play_shots.py -> final-play/phone/NN.png (1440 x 2560, 9:16, what Play asks for)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from make_store_shots_v9 import canvas, brand, font, INK, ORANGE  # noqa: E402

SRC = ROOT / "real-dec9-android"
OUT = ROOT / "final-play" / "phone"
SHOTS = [  # (file, line 1 in ink, line 2 in orange)
    ("home.png", "Luxury hotels,", "scored honestly."),
    ("hotel.png", "One honest score", "for every hotel."),
    ("rate-scout.png", "Find the cheapest", "nights to go."),
    ("trip.png", "Plan the whole trip,", "flights included."),
    ("widgets.png", "Your trip and hotels", "on your home screen."),
    ("compare.png", "Two hotels?", "See which wins."),
]


def clean_status(img):
    """Cover the emulator's shield notification icon next to the clock by blending the status bar across it,
    so it follows flat app backgrounds and wallpaper gradients alike (row by row, left edge to right edge)."""
    px = img.load()
    x0, x1 = 146, 204
    for y in range(42, 110):
        a, b = px[x0, y], px[x1, y]
        for x in range(x0 + 1, x1):
            t = (x - x0) / (x1 - x0)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    return img


def android_phone(screen):
    """The capture in Google's official Pixel 10 Pro Fold frame, folded (Android Studio's device-art-resources). Oliver:
    never a drawn or generic frame. The frame's screen is exactly the emulator's 1080 x 2364 outer screen."""
    from make_site_android_149 import SHUT, framed
    return framed(screen, SHUT)


def make(src, l1, l2, W, H, first):
    img = canvas(W, H)
    d = ImageDraw.Draw(img)
    y = int(H * .045)
    if first:
        y = brand(img, y, int(W * .062)) + int(H * .016)
    else:
        y += int(H * .012)
    size = int(W * .098)
    while max(d.textlength(l1, font=font(size)), d.textlength(l2, font=font(size))) > W * .9:
        size -= 2
    f = font(size)
    for i, (t, c) in enumerate(((l1, INK), (l2, ORANGE))):
        d.text((W / 2, y + i * size * 1.12), t, font=f, fill=c, anchor="mt")
    top = int(y + 2 * size * 1.12 + H * .03)
    dv = android_phone(clean_status(Image.open(src).convert("RGB")))
    sc = W * .84 / dv.width
    dv = dv.resize((int(dv.width * sc), int(dv.height * sc)), Image.LANCZOS)
    x = (W - dv.width) // 2
    sh = Image.new("L", img.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((x + dv.width * .05, top + dv.height * .02, x + dv.width * .95, top + dv.height),
                                         radius=int(dv.width * .12), fill=110)
    img.paste(Image.new("RGB", img.size, (130, 72, 40)), (0, 0), sh.filter(ImageFilter.GaussianBlur(W * .03)))
    img.paste(dv, (x, top), dv)  # runs off the bottom edge, like the App Store set
    return img


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    pick = set(sys.argv[1:])
    for n, (f, l1, l2) in enumerate(SHOTS, 1):
        if pick and f"{n:02d}" not in pick:
            continue
        make(SRC / f, l1, l2, 1440, 2560, n == 1).save(OUT / f"{n:02d}.png", optimize=True)
        print(OUT / f"{n:02d}.png")
