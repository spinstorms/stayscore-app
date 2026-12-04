"""Store artwork v5: Antigravity's "Your Travel Sidekick." copy on the left (serif headline, platform line, feature
chips) on a light cream background with a faded resort photo, plus the v4 device family on the right (iPad,
open iPhone Duo, iPhone, Apple Watch) with current real screens.
Outputs: App Store header 3840x1646, search 3840x2560, universal 5244x2950, Google Play 1024x500."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import make_store_shots_v3 as m
from make_header_v4 import SHOTS, tablet, watch

OUT = m.ROOT / "final-v5"
OUT.mkdir(exist_ok=True)
GEL = "/usr/share/fonts/truetype/google-fonts/ofl/gelasio/Gelasio[wght].ttf"
CREAM = (248, 242, 234)
INK = (24, 20, 17)


def serif(size):
    f = ImageFont.truetype(GEL, int(size))
    try:
        f.set_variation_by_name("Bold")
    except Exception:
        pass
    return f


def make(W, H, apple=True, safe=False):
    img = Image.new("RGB", (W, H), CREAM)
    # faded resort photo on the right, melting into cream on the left
    ph = Image.open(m.ROOT.parent / "assets/images/hero/maldives.jpg").convert("RGB")
    k = max(W * 0.75 / ph.width, H / ph.height)
    ph = ph.resize((int(ph.width * k), int(ph.height * k)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(max(1, int(W / 3840 * 10))))
    ph = ph.crop((ph.width - int(W * 0.75), (ph.height - H) // 2, ph.width, (ph.height - H) // 2 + H))
    mask = Image.new("L", ph.size)
    md = ImageDraw.Draw(mask)
    for x in range(ph.width):
        t = x / ph.width
        md.line([(x, 0), (x, ph.height)], fill=int(min(1, max(0, (t - 0.12) / 0.5)) * 150))
    img.paste(ph, (W - ph.width, 0), mask)
    d = ImageDraw.Draw(img)

    st = min(H / 1646, W / 3840)  # text scale
    tall = H / W > 0.5
    x0 = int(W * 0.052)
    block_h = 1240 * st
    y = int((H - block_h) / 2)
    if safe:
        # App Store header: iPhone crops about 9% off each side, iPad crops the top and bottom, so the words sit
        # in from the left and in the middle band (no logo row: the app icon and name sit right under the header)
        st *= 0.92
        x0 = int(W * 0.125)
        y = int(H * 0.25)
    try:
        ic = Image.open(m.ROOT.parent / "assets/images/icon.png").convert("RGBA").resize((int(150 * st), int(150 * st)))
        mk = Image.new("L", ic.size, 0)
        ImageDraw.Draw(mk).rounded_rectangle([0, 0, ic.width - 1, ic.height - 1], radius=int(34 * st), fill=255)
        if not safe:
            img.paste(ic, (x0, y), mk)
    except Exception:
        pass
    if not safe:
        d.text((x0 + int(180 * st), y + int(30 * st)), "StayOdds", font=m.F(m.SEMI, 80 * st), fill=INK)
        y += int(225 * st)
    plat = "IPHONE  ·  IPHONE DUO  ·  IPAD  ·  APPLE WATCH" if apple else "PHONE  ·  FOLDABLE  ·  TABLET  ·  WIDGETS"
    d.text((x0, y), plat, font=m.F(m.SEMI, 44 * st), fill=m.ORANGE)
    y += int(95 * st)
    hf = serif(176 * st)
    d.text((x0, y), "Your Travel", font=hf, fill=INK)
    d.text((x0, y + int(190 * st)), "Sidekick.", font=hf, fill=m.ORANGE)
    y += int(420 * st)
    sf = m.F(m.REG, 54 * st)
    d.text((x0, y), "One honest score for nearly 4,000 luxury hotels.", font=sf, fill=(70, 62, 55))
    d.text((x0, y + int(72 * st)), "3D trips, live flights, widgets, Siri & Watch." if apple else "3D trips, live flights, widgets & more.", font=sf, fill=(70, 62, 55))
    y += int(190 * st)
    chips = [["3,991 Luxury Hotels", "3D Trips & Flights"], ["Live Flight Clock", "Watch, Widgets & Siri" if apple else "Home-screen widgets"]]
    if safe:
        chips = [["3,991 Luxury Hotels", "Live Flight Clock"]]
    fc = m.F(m.SEMI, 46 * st)
    for r, row in enumerate(chips):
        cx = x0
        for i, chip in enumerate(row):
            tw = d.textlength(chip, font=fc)
            box = [cx, y, cx + tw + int(80 * st), y + int(98 * st)]
            if r == 0 and i == 0:
                d.rounded_rectangle(box, radius=int(49 * st), fill=m.ORANGE)
                col = (255, 255, 255)
            else:
                d.rounded_rectangle(box, radius=int(49 * st), fill=(255, 255, 255), outline=(226, 211, 195), width=max(2, int(3 * st)))
                col = INK
            d.text((cx + int(40 * st), y + int(20 * st)), chip, font=fc, fill=col)
            cx = box[2] + int(22 * st)
        y += int(122 * st)

    # devices on the right
    # devices as big as fits to the right of the text block (never over the words)
    text_right = x0 + int(1330 * st)
    sd = min(st * (1.12 if tall else 1.0), (W - text_right - int(40 * st)) / 2280)
    rx = W - int(3840 * st * 0.0)  # right edge reference
    if safe:
        sd = min(sd, (W * 0.885 - text_right - int(40 * st)) / 2280)
    right_edge = int(W * 0.885) if safe else W
    ox = max(text_right + int(20 * st), right_edge - int(2280 * sd))  # left edge of the device group
    oy = int((H - 1500 * sd) / 2)
    ipad = Image.open(SHOTS["ipad"]).convert("RGB")
    tablet(img, ipad, ox + int(160 * sd), oy + int(40 * sd), int(1380 * sd))
    duo = Image.open(SHOTS["duo"]).convert("RGB")
    m.device(img, duo, "fold-open", ox + int(20 * sd), oy + int(800 * sd), int(1060 * sd))
    phs = Image.open(SHOTS["iphone"]).convert("RGB")
    m.device(img, phs, "iphone", ox + int(1650 * sd), oy + int(150 * sd), int(560 * sd))
    wt = Image.open(SHOTS["watch"]).convert("RGB")
    watch(img, wt, ox + int(1260 * sd), oy + int(1080 * sd), int(290 * sd))
    m.badge(img, "96%", "StayOdds score", m.ORANGE, ox + int(1640 * sd), oy + int(640 * sd), "l", 1.1 * sd)
    return img


if __name__ == "__main__":
    hs = make(3840, 1646, safe=True)
    hs.save(OUT / "stayodds-apple-header-safe-3840x1646.png", optimize=True)
    hs.resize((1280, 549)).save("/tmp/v5-safe.png")
    for name, (w, h) in {"apple-header-3840x1646": (3840, 1646), "apple-search-3840x2560": (3840, 2560),
                         "apple-universal-5244x2950": (5244, 2950)}.items():
        im = make(w, h)
        im.save(OUT / f"stayodds-{name}.png", optimize=True)
        im.thumbnail((1280, 1280))
        im.save(f"/tmp/v5-{name}.png")
    gp = make(1024, 500, apple=False)
    gp.save(OUT / "stayodds-playstore-feature-1024x500.png", optimize=True)
    gp.save("/tmp/v5-play.png")
    print("ok")
