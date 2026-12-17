"""StayOdds 1.4.6 press banner (16 Dec 2026), in the style of promo-artwork/make_email_banner_143.py: blurred hotel photo,
shaded left, white and peach headline, real screens in Apple's official frames (promo-artwork/apple-bezels/).

Screens, all captured 16 Dec from the 1.4.6 Release simulator build, clocks at 09:41:
  real-dec16-146/press/duo-open-hotel.png     iPhone Duo open: Capella Bangkok as a two-page spread
  real-dec16-146/press/widget-maker.png       Make a widget: "countdown with the weather there"
  real-dec16-146/press/2-hotel-vote-card.png  the hotel vote in Messages
  real-dec16-146/press/hotel-page.png         Capella Bangkok, 92%

  python make_banner_146.py -> banner.jpg (1200 wide, < 250 KB), banner@2x.png, shots/*.jpg (framed, for the emails)"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
HERE = Path(__file__).resolve().parent
PROMO = HERE.parent / "promo-artwork"
sys.path.insert(0, str(PROMO)); sys.path.insert(0, str(PROMO / "apple-bezels"))
import make_email_banner_143 as old
from make_store_shots_v9 import font, INK, ORANGE
from bezel import compose

SRC = PROMO / "real-dec16-146" / "press"
PHONE = PROMO / "apple-bezels" / "iphone-17-pro-max-cosmic-orange.png"
PRO = PROMO / "apple-bezels" / "iphone-17-pro-cosmic-orange.png"
BASE17 = PROMO / "apple-bezels" / "iphone-17-sage.png"
P18 = PROMO / "apple-bezels" / "iphone-18-pro-burgundy.png"
P18MAX = PROMO / "apple-bezels" / "iphone-18-pro-max-glacier.png"
DUO = PROMO / "apple-bezels" / "iphone-duo-open-landscape.png"
DUO_CLOSED = PROMO / "apple-bezels" / "iphone-duo-closed-portrait.png"
PEACH = old.PEACH
W, H = old.W, old.H


def tag(img, x, y, size, text):
    d = ImageDraw.Draw(img); f = font(size, "demi"); pad = int(size * .6); dot = int(size * .42)
    w = pad + dot + int(size * .45) + d.textlength(text, font=f) + pad; h = int(size * 1.75)
    d.rounded_rectangle((x, y, x + w, y + h), radius=h / 2, fill=(255, 255, 255))
    d.ellipse((x + pad, y + (h - dot) / 2, x + pad + dot, y + (h + dot) / 2), fill=ORANGE)
    d.text((x + pad + dot + int(size * .45), y + h / 2), text, font=f, fill=INK, anchor="lm")
    return h


def sized(bezel, shot, height, angle=0):
    dv = compose(bezel, Image.open(SRC / shot)); s = height / dv.height
    dv = dv.resize((int(dv.width * s), height), Image.LANCZOS)
    return dv.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else dv


def banner():
    img = old.backdrop(); d = ImageDraw.Draw(img)
    # the iPhone Duo leads: open on the hotel map with prices for your dates (Capella 92% at £3,487 a night beside the
    # Marriott Surawongse 95% at £197), folded in front; two iPhones on the right. Oliver 17 Dec: hotels first, no flights
    duo = sized(DUO, "duo-open-map-prices.png", 860)
    old.put(img, duo, 820, 50, 50)
    # folded below it, bleeding off the bottom, so the stays list (Marriott 95%, £197) and the Capella price stay in view
    folded = sized(DUO_CLOSED, "duo-closed-lookaround.png", 900, 3)
    old.put(img, folded, 1010, 930, 45)
    # Apple Watch, bottom left: hotel check-in with its score (The Reykjavik EDITION, 89%, check-in in 6 days), from
    # real-dec5; Oliver 17 Dec: show it's on the Watch, with a hotel rather than a flight or the planner
    w = old.device(old.WATCH, PROMO / "real-dec5" / "watch-checkin.png", 620, -5)
    old.put(img, w, 660, H - w.height - 40, 40, 170)
    a = sized(PHONE, "2-hotel-vote-card.png", 1040, -4)
    old.put(img, a, 1810, 470, 45)
    b = sized(PHONE, "widget-maker.png", 960, 2)
    old.put(img, b, 1420, 560, 45)
    # headline, left
    x0, y0, size = 100, 100, 112
    icon = Image.open(HERE.parent / "assets" / "images" / "icon.png").convert("RGBA").resize((110, 110), Image.LANCZOS)
    m = Image.new("L", icon.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 109, 109), radius=25, fill=255)
    img.paste(icon, (x0, y0), m)
    d.text((x0 + 140, y0 + 55), "StayOdds 1.4.6", font=font(70, "bold"), fill="white", anchor="lm")
    y = y0 + 175
    for t, c_ in (("Honest hotel", "white"), ("scores, made", "white"), ("for iPhone.", PEACH)):
        d.text((x0, y), t, font=font(size, "bold"), fill=c_); y += int(size * 1.04)
    y += 50
    for t in ("Scores you can check", "Prices for your dates", "Trips planned in a sentence", "Made for iPhone Duo"):
        y += tag(img, x0, y, 40, t) + 22
    d.text((x0 + 4, H - 110), "Free on the App Store", font=font(44, "demi"), fill=(240, 230, 220))
    return img


def framed():
    """each screen in its frame on a soft peach card, for the body of the emails"""
    out = HERE / "shots"; out.mkdir(exist_ok=True)
    for f in out.glob("*.jpg"): f.unlink()
    jobs = [("duo-open-map-prices", DUO, 900), ("duo-open-hotel", DUO, 900), ("duo-why-score", DUO, 900),
            ("duo-closed-lookaround", DUO_CLOSED, 1300), ("widget-maker", PHONE, 1400), ("2-hotel-vote-card", PHONE, 1400),
            ("1-hotel-vote-pick", PHONE, 1400), ("hotel-page", PHONE, 1400), ("iphone17-home", BASE17, 1400),
            ("iphone18pro-lookaround", P18, 1400), ("iphone18promax-features", P18MAX, 1400),
            ("search-prices", PHONE, 1400)]
    for name, bz, h in jobs:
        dev = compose(bz, Image.open(SRC / f"{name}.png")); s = h / dev.height
        dev = dev.resize((int(dev.width * s), h), Image.LANCZOS)
        card = Image.new("RGB", (dev.width + 160, h + 160), (250, 236, 226))
        old.put(card, dev, 80, 60, 30, 110)
        # full size for the press page's "Full size" links
        big = HERE / "shots-full"; big.mkdir(exist_ok=True)
        card.save(big / f"{name}.jpg", quality=88, optimize=True, progressive=True)
        card.thumbnail((900, 900), Image.LANCZOS)
        card.save(out / f"{name}.jpg", quality=86, optimize=True, progressive=True)


if __name__ == "__main__":
    img = banner(); img.save(HERE / "banner@2x.png", optimize=True)
    small = img.resize((W // 2, H // 2), Image.LANCZOS)
    for q in (88, 85, 82, 78, 74, 70):
        p = HERE / "banner.jpg"; small.save(p, quality=q, optimize=True, progressive=True)
        if p.stat().st_size < 245_000: break
    print(p, p.stat().st_size, "bytes, quality", q)
    framed(); print("shots:", sorted(x.name for x in (HERE / "shots").iterdir()))
