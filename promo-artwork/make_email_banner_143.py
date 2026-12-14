"""StayOdds email banner (14 Dec 2026), for Oliver's emails to journalists and bloggers: one picture with the newest
screens, in the style of make_header_v15.py (blurred hotel photo, shaded left, white + peach headline, real devices in
Apple's official frames from apple-bezels/, soft brown shadows).

Screens, all captured tonight from the current code (stayscore-app 1dec86f, version 1.4.3, on the 1.4.2 native build) on the
iPhone 17 Pro and Apple Watch Ultra 4 simulators, light mode, every clock 09:00 (fix_clocks_143.py):
  real-dec14-143/home-flight-delayed-0900.png   Home: demo flight TG917 delayed (22:20, 21:35 crossed out), Score of the Day
  real-dec14-143/la-crop-raw.png                the Lock Screen Live Activity (THAI logo, Bangkok weather, home time)
  real-dec14-143/hotel-amangiri-score-0900.png  a hotel score: Amangiri 89%, Guests +4 vs critics, the Aman logo
  real-dec14-143/watch-travel-tg917-0900.png    Apple Watch, the new Travel page (TG917, THAI logo)

  python3 promo-artwork/make_email_banner_143.py [site repo] -> final-email/stayodds-email-banner.jpg (1200 wide, < 250 KB)
                                                             + stayodds-email-banner@2x.png"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / "apple-bezels"))
from make_store_shots_v9 import font, INK, ORANGE
from bezel import compose

SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/Users/oliver/tmp/uncharted-itinerary-live")
SRC = ROOT / "real-dec14-143"
OUT = ROOT / "final-email"; OUT.mkdir(exist_ok=True)
PHONE = ROOT / "apple-bezels" / "iphone-17-pro-cosmic-orange.png"
WATCH = ROOT / "apple-bezels" / "watch-ultra-4-natural-orange.png"
BG = SITE / "assets" / "card-photos" / "amanpuri-phuket.webp"
PEACH = (255, 196, 160)
W, H = 2400, 1500   # drawn at 2x, saved at 1200 x 750


def backdrop():
    bg = Image.open(BG).convert("RGB"); s = max(W / bg.width, H / bg.height) * 1.06
    bg = bg.resize((int(bg.width * s), int(bg.height * s)), Image.LANCZOS)
    x = (bg.width - W) // 2; y = (bg.height - H) // 2
    bg = bg.crop((x, y, x + W, y + H)).filter(ImageFilter.GaussianBlur(14))
    bg = ImageEnhance.Color(ImageEnhance.Brightness(bg).enhance(.88)).enhance(1.1)
    m = Image.new("L", (W, H)); d = ImageDraw.Draw(m)
    for xx in range(W):
        t = 1 - min(1, max(0, (xx - 500) / 1100)); d.line([(xx, 0), (xx, H)], fill=int(200 * t))
    bg.paste(Image.new("RGB", (W, H), (18, 14, 12)), (0, 0), m)
    return bg


def shadow(img, obj, x, y, blur, alpha=150, dy=.45):
    a = obj.split()[3].point(lambda v: min(v, alpha)); s = Image.new("L", img.size, 0)
    s.paste(a, (x, y + int(blur * dy))); img.paste(Image.new("RGB", img.size, (50, 14, 0)), (0, 0), s.filter(ImageFilter.GaussianBlur(blur)))


def put(img, obj, x, y, blur=40, alpha=150):
    shadow(img, obj, x, y, blur, alpha); img.paste(obj, (x, y), obj)


def device(bezel, shot, height, angle=0):
    d = compose(bezel, Image.open(shot)); s = height / d.height
    d = d.resize((int(d.width * s), height), Image.LANCZOS)
    return d.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else d


def live_activity(width, angle=0):
    """the Lock Screen Live Activity, cut from the Notification Centre capture, on its own rounded glass"""
    la = Image.open(SRC / "la-crop-raw.png").convert("RGB")
    inset = 6; la = la.crop((inset, inset, la.width - inset, la.height - inset))
    s = width / la.width; la = la.resize((width, int(la.height * s)), Image.LANCZOS)
    m = Image.new("L", la.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, la.width - 1, la.height - 1), radius=int(48 * s * 1.6), fill=255)
    out = Image.new("RGBA", la.size, (0, 0, 0, 0)); out.paste(la, (0, 0), m)
    return out.rotate(angle, resample=Image.BICUBIC, expand=True) if angle else out


def tag(img, x, y, size, text):
    d = ImageDraw.Draw(img); f = font(size, "demi"); pad = int(size * .55)
    w = d.textlength(text, font=f) + 2 * pad; h = int(size * 1.75)
    d.rounded_rectangle((x, y, x + w, y + h), radius=h / 2, fill=(255, 255, 255))
    d.ellipse((x + pad * .55, y + h / 2 - size * .22, x + pad * .55 + size * .44, y + h / 2 + size * .22), fill=ORANGE)
    d.text((x + pad + size * .1, y + h / 2), text, font=f, fill=INK, anchor="lm")
    return h


def banner():
    img = backdrop(); d = ImageDraw.Draw(img)
    # headline, left
    x0, y0, size = 100, 110, 124
    icon = Image.open(ROOT.parent / "assets" / "images" / "icon.png").convert("RGBA").resize((110, 110), Image.LANCZOS)
    m = Image.new("L", icon.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 109, 109), radius=25, fill=255)
    img.paste(icon, (x0, y0), m)
    d.text((x0 + 140, y0 + 55), "StayOdds", font=font(78, "bold"), fill="white", anchor="lm")
    y = y0 + 185
    for t, c in (("Honest hotel", "white"), ("scores.", "white"), ("Flight day,", PEACH), ("sorted.", PEACH)):
        d.text((x0, y), t, font=font(size, "bold"), fill=c); y += int(size * 1.04)
    d.text((x0 + 4, y + 40), "Free on iPhone and Apple Watch", font=font(46, "demi"), fill=(240, 230, 220))
    # devices, right
    ph = 1360
    a = device(PHONE, SRC / "home-flight-delayed-0900.png", ph, 4)
    b = device(PHONE, SRC / "hotel-amangiri-score-0900.png", ph, -4)
    ax, ay = 905, 95; bx, by = 1560, 70
    put(img, b, bx, by, 50); put(img, a, ax, ay, 50)
    la = live_activity(800, 0); put(img, la, x0 - 10, H - la.height - 95, 36, 170)
    w = device(WATCH, SRC / "watch-travel-tg917-0900.png", 600, -6); put(img, w, W - w.width - 20, H - w.height - 10, 40, 170)
    return img


def devices():
    """the same screens with no words, for the stayodds.com/app/ hero (1200 x 1042), beside the page's own title"""
    global W, H
    W, H = 2400, 2084
    img = backdrop(); W, H = 2400, 1500
    shade = Image.new("RGB", (2400, 2084), (18, 14, 12)); img = Image.blend(img, shade, .25)
    ph = 1780
    a = device(PHONE, SRC / "home-flight-delayed-0900.png", ph, 4)
    b = device(PHONE, SRC / "hotel-amangiri-score-0900.png", ph, -4)
    put(img, b, 1170, 70, 60); put(img, a, 140, 110, 60)
    la = live_activity(1050, 0); put(img, la, 120, 2084 - la.height - 70, 40, 170)
    w = device(WATCH, SRC / "watch-travel-tg917-0900.png", 720, -6); put(img, w, 2400 - w.width - 30, 2084 - w.height - 20, 45, 170)
    return img


if __name__ == "__main__":
    dv = devices(); dv.save(OUT / "stayodds-devices-143@2x.png", optimize=True)
    dv.resize((1200, 1042), Image.LANCZOS).save(OUT / "stayodds-devices-143.webp", quality=86)
    img = banner()
    img.save(OUT / "stayodds-email-banner@2x.png", optimize=True)
    small = img.resize((W // 2, H // 2), Image.LANCZOS)
    for q in (88, 85, 82, 78, 74, 70):
        p = OUT / "stayodds-email-banner.jpg"; small.save(p, quality=q, optimize=True, progressive=True, subsampling=0 if q >= 82 else 2)
        if p.stat().st_size < 245_000: break
    print(p, p.stat().st_size, "bytes, quality", q)
