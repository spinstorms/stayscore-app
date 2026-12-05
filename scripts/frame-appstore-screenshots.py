#!/usr/bin/env python3
"""
StayOdds v1.0.1 Studio App Store Screenshot Framer
Wraps native iOS / iPad / iPhone Duo Simulator screenshots into exact, zero-alpha RGB
App Store Connect marketing slides with Fraunces + Plus Jakarta Sans typography.

Usage:
  1. Drop raw Simulator captures (from `scripts/capture-ios-screenshots.sh`) into:
       app-store-submission/raw/<slot>/01-home.png ... 07-watch.png
     Supported slots (Apple exact resolutions):
       - iphone-6.9            (1320 x 2868)  [Mandatory for iPhone]
       - iphone-6.3            (1206 x 2622)  [Optional 6.3"]
       - ipad-13               (2064 x 2752)  [Mandatory for iPad]
       - iphone-duo-landscape  (1902 x 1338)  [Native iPhone Duo Landscape]
       - iphone-duo-portrait   (1398 x 2034)  [Native iPhone Duo Portrait]
  2. Run:
       python3 scripts/frame-appstore-screenshots.py
  3. Upload the generated zero-alpha PNGs from:
       app-store-submission/final/<slot>/
"""
from __future__ import annotations

import pathlib
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / "app-store-submission" / "raw"
FINAL_ROOT = ROOT / "app-store-submission" / "final"

FONT_SERIF_BLK = ROOT / "node_modules/@expo-google-fonts/fraunces/900Black/Fraunces_900Black.ttf"
FONT_SANS_EXTRABOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf"
FONT_SANS_SEMI = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"

SLOTS: dict[str, tuple[int, int, str]] = {
    "iphone-6.9": (1320, 2868, "portrait"),
    "iphone-6.3": (1206, 2622, "portrait"),
    "ipad-13": (2064, 2752, "tablet"),
    "iphone-duo-landscape": (1902, 1338, "landscape"),
    "iphone-duo-portrait": (1398, 2034, "tablet"),
}

SLIDE_COPY: dict[str, dict[str, str]] = {
    "01-home": {
        "kicker": "STAYODDS · 3,900+ LUXURY HOTELS",
        "headline": "Find Your Next Great Stay",
        "sub": "Real guest scores, critics & our filmed stays — zero ads",
        "theme": "sand",
    },
    "02-trips": {
        "kicker": "NEW · INTERACTIVE TRIP BUILDER",
        "headline": "Plan Multi-Hotel Routes",
        "sub": "Live multi-night pricing, currencies, maps & Calendar (.ics)",
        "theme": "coral",
    },
    "03-map": {
        "kicker": "INTERACTIVE 3D APPLE MAPS GLOBE",
        "headline": "Explore Resorts in 3D",
        "sub": "Color-coded StayOdds score pins & synced swipeable cards",
        "theme": "twilight",
    },
    "04-hotel": {
        "kicker": "EVERY RATING IN ONE GLANCE",
        "headline": "Real Guests vs The Critics",
        "sub": "Verified reviews, MICHELIN Keys, best months & live rates",
        "theme": "sand",
    },
    "05-compare": {
        "kicker": "HEAD-TO-HEAD COMPARATOR",
        "headline": "Compare 2 or 3 Hotels",
        "sub": "Instant winner spotlight & branded ShareCard export",
        "theme": "sand",
    },
    "06-insights": {
        "kicker": "DATA-DRIVEN GUEST INSIGHTS",
        "headline": "Which Brands Beat Price?",
        "sub": "Side-by-side brand rankings & value insights across 3,200+ stays",
        "theme": "twilight",
    },
    "07-watch": {
        "kicker": "THE UNCHARTED ITINERARY",
        "headline": "Filmed On-Property Reviews",
        "sub": "Full luxury hotel video tours, shorts & exclusive deals",
        "theme": "coral",
    },
}

THEMES = {
    "sand": {
        "bg": (239, 230, 218),
        "kicker_bg": (255, 244, 236),
        "kicker_fg": (194, 65, 12),
        "kicker_bd": (242, 215, 195),
        "title": (20, 18, 16),
        "sub": (74, 68, 60),
        "bezel": (28, 25, 23),
        "glow": (232, 80, 26, 30),
    },
    "twilight": {
        "bg": (11, 23, 32),
        "kicker_bg": (26, 46, 61),
        "kicker_fg": (255, 163, 122),
        "kicker_bd": (47, 74, 94),
        "title": (255, 255, 255),
        "sub": (210, 219, 226),
        "bezel": (38, 48, 58),
        "glow": (232, 80, 26, 48),
    },
    "coral": {
        "bg": (232, 80, 26),
        "kicker_bg": (255, 255, 255),
        "kicker_fg": (194, 65, 12),
        "kicker_bd": (255, 239, 228),
        "title": (255, 255, 255),
        "sub": (255, 239, 228),
        "bezel": (24, 20, 18),
        "glow": (255, 200, 150, 44),
    },
}


def load_font(path: pathlib.Path, size: int) -> ImageFont.FreeTypeFont:
    if path.exists():
        return ImageFont.truetype(str(path), size)
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", size)


def trim_dark_bezel(img: Image.Image) -> Image.Image:
    """If a user dragged a macOS Simulator window screenshot with outer dark padding, trim uniform border safely."""
    rgba = img.convert("RGBA")
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    return rgba.convert("RGB")


def frame_slide(raw_path: pathlib.Path, slot: str, out_path: pathlib.Path) -> None:
    W, H, mode = SLOTS[slot]
    stem = raw_path.stem.lower()
    meta = SLIDE_COPY.get(
        stem,
        {
            "kicker": "STAYODDS · LUXURY HOTELS",
            "headline": stem.replace("-", " ").title(),
            "sub": "Verified guest scores, critics & live trip pricing",
            "theme": "sand",
        },
    )
    th = THEMES[meta["theme"]]

    canvas = Image.new("RGBA", (W, H), th["bg"] + (255,))
    # Subtle ambient editorial glow
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([-int(W * 0.2), int(H * 0.25), int(W * 1.2), int(H * 1.15)], fill=th["glow"])
    glow = glow.filter(ImageFilter.GaussianBlur(radius=int(min(W, H) * 0.14)))
    canvas = Image.alpha_composite(canvas, glow)
    draw = ImageDraw.Draw(canvas)

    shot = trim_dark_bezel(Image.open(raw_path))

    if mode == "landscape":
        # Duo Landscape (1902x1338): Compact top editorial header + wide unobstructed Duo screen below
        pad_x = int(W * 0.05)
        k_font = load_font(FONT_SANS_EXTRABOLD, 22)
        h_font = load_font(FONT_SERIF_BLK, 62)
        s_font = load_font(FONT_SANS_SEMI, 27)

        # Kicker pill centered
        kb = draw.textbbox((0, 0), meta["kicker"], font=k_font)
        kw, kh = kb[2] - kb[0] + 34, kb[3] - kb[1] + 16
        kx = (W - kw) // 2
        ky = 42
        draw.rounded_rectangle([kx, ky, kx + kw, ky + kh], radius=kh // 2, fill=th["kicker_bg"], outline=th["kicker_bd"], width=2)
        draw.text((kx + 17 - kb[0], ky + 8 - kb[1]), meta["kicker"], font=k_font, fill=th["kicker_fg"])

        # Headline & subtitle centered
        hb = draw.textbbox((0, 0), meta["headline"], font=h_font)
        draw.text(((W - (hb[2] - hb[0])) // 2, ky + kh + 18), meta["headline"], font=h_font, fill=th["title"])
        sb = draw.textbbox((0, 0), meta["sub"], font=s_font)
        draw.text(((W - (sb[2] - sb[0])) // 2, ky + kh + 94), meta["sub"], font=s_font, fill=th["sub"])

        # Framed Duo device card
        box_top = 248
        box_bot = H - 36
        avail_w = W - pad_x * 2
        avail_h = box_bot - box_top
        scale = min(avail_w / shot.width, avail_h / shot.height)
        dw, dh = int(round(shot.width * scale)), int(round(shot.height * scale))
        dx = (W - dw) // 2
        dy = box_top + (avail_h - dh) // 2
        radius = 44
        bezel = 12
    else:
        # Portrait iPhone (1320x2868 / 1206x2622) or iPad / Duo Portrait (2064x2752 / 1398x2034)
        is_tablet = mode == "tablet"
        k_size = int(W * (0.017 if is_tablet else 0.023))
        h_size = int(W * (0.049 if is_tablet else 0.068))
        s_size = int(W * (0.022 if is_tablet else 0.031))
        k_font = load_font(FONT_SANS_EXTRABOLD, k_size)
        h_font = load_font(FONT_SERIF_BLK, h_size)
        s_font = load_font(FONT_SANS_SEMI, s_size)

        kb = draw.textbbox((0, 0), meta["kicker"], font=k_font)
        kw, kh = kb[2] - kb[0] + int(W * 0.04), kb[3] - kb[1] + int(H * 0.012)
        kx = (W - kw) // 2
        ky = int(H * 0.042)
        draw.rounded_rectangle([kx, ky, kx + kw, ky + kh], radius=kh // 2, fill=th["kicker_bg"], outline=th["kicker_bd"], width=2)
        draw.text((kx + (kw - (kb[2] - kb[0])) // 2 - kb[0], ky + (kh - (kb[3] - kb[1])) // 2 - kb[1]), meta["kicker"], font=k_font, fill=th["kicker_fg"])

        hb = draw.textbbox((0, 0), meta["headline"], font=h_font)
        hy = ky + kh + int(H * 0.018)
        draw.text(((W - (hb[2] - hb[0])) // 2, hy), meta["headline"], font=h_font, fill=th["title"])

        sb = draw.textbbox((0, 0), meta["sub"], font=s_font)
        sy = hy + (hb[3] - hb[1]) + int(H * 0.016)
        draw.text(((W - (sb[2] - sb[0])) // 2, sy), meta["sub"], font=s_font, fill=th["sub"])

        box_top = sy + (sb[3] - sb[1]) + int(H * 0.032)
        box_bot = H - int(H * 0.026)
        avail_w = int(W * (0.86 if is_tablet else 0.84))
        avail_h = box_bot - box_top
        scale = min(avail_w / shot.width, avail_h / shot.height)
        dw, dh = int(round(shot.width * scale)), int(round(shot.height * scale))
        dx = (W - dw) // 2
        dy = box_top + (avail_h - dh) // 2
        radius = int(dw * (0.042 if is_tablet else 0.085))
        bezel = int(dw * 0.014)

    # Drop shadow
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        [dx - bezel, dy - bezel + 18, dx + dw + bezel, dy + dh + bezel + 18],
        radius=radius + bezel,
        fill=(0, 0, 0, 110),
    )
    sh = sh.filter(ImageFilter.GaussianBlur(radius=28))
    canvas = Image.alpha_composite(canvas, sh)

    # Crisp dark device bezel
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        [dx - bezel, dy - bezel, dx + dw + bezel, dy + dh + bezel],
        radius=radius + bezel,
        fill=th["bezel"] + (255,),
    )

    # Rounded screenshot insert
    resized = shot.resize((dw, dh), Image.Resampling.LANCZOS)
    mask = Image.new("L", (dw, dh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, dw, dh], radius=radius, fill=255)
    canvas.paste(resized, (dx, dy), mask)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out_path, "PNG", optimize=True)
    print(f"framed {slot}/{out_path.name} -> {W}x{H} RGB")


def main() -> int:
    total = 0
    for slot in SLOTS:
        raw_dir = RAW_ROOT / slot
        if not raw_dir.exists():
            continue
        for png in sorted(raw_dir.glob("*.png")):
            frame_slide(png, slot, FINAL_ROOT / slot / png.name)
            total += 1
    if total == 0:
        print(f"No raw PNGs found under {RAW_ROOT}. Run scripts/capture-ios-screenshots.sh on your Mac first.")
    else:
        print(f"Done! Framed {total} App Store screenshot(s) into {FINAL_ROOT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
