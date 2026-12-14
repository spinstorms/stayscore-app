#!/usr/bin/env python3
"""
Generate StayOdds v1.0.1 App Store & Google Play brand artwork.
Outputs zero-alpha RGB PNGs at exact store specifications into:
  - app-store-submission/artwork/
  - store/graphics/
  - play-store-submission/graphics/
"""
from __future__ import annotations

import pathlib
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "app-store-submission" / "artwork"
STORE_GFX = ROOT / "store" / "graphics"
PLAY_GFX = ROOT / "play-store-submission" / "graphics"

FONT_SERIF_BLK = ROOT / "node_modules/@expo-google-fonts/fraunces/900Black/Fraunces_900Black.ttf"
FONT_SERIF_BOLD = ROOT / "node_modules/@expo-google-fonts/fraunces/800ExtraBold/Fraunces_800ExtraBold.ttf"
FONT_SANS_EXTRABOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf"
FONT_SANS_BOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf"
FONT_SANS_SEMI = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"

HERO_MALDIVES = ROOT / "assets/images/hero/maldives.jpg"
ICON_SRC = ROOT / "assets/images/icon.png"
LOGO_SRC = ROOT / "assets/images/stayodds-logo.png"


def load_font(path: pathlib.Path, size: int) -> ImageFont.FreeTypeFont:
    if path.exists():
        return ImageFont.truetype(str(path), size)
    return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", size)


def cover_crop(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    src_w, src_h = img.size
    scale = max(target_w / src_w, target_h / src_h)
    nw, nh = int(round(src_w * scale)), int(round(src_h * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - target_w) // 2
    top = (nh - target_h) // 2
    return resized.crop((left, top, left + target_w, top + target_h))


def draw_pill(
    canvas: Image.Image,
    x: int,
    y: int,
    text: str,
    font: ImageFont.FreeTypeFont,
    bg: tuple[int, int, int, int],
    fg: tuple[int, int, int],
    border: tuple[int, int, int, int] | None = None,
    pad_x: int = 20,
    pad_y: int = 10,
) -> tuple[Image.Image, int]:
    tmp = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2 + 2
    d.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=bg, outline=border, width=2 if border else 0)
    d.text((x + pad_x - bbox[0], y + pad_y - bbox[1]), text, font=font, fill=fg + (255,))
    return Image.alpha_composite(canvas, tmp), w


def build_feature_banner(
    w: int,
    h: int,
    out_paths: list[pathlib.Path],
    compact: bool = False,
    device_pill: str = "iPhone Duo & iPad",
) -> None:
    bg = cover_crop(Image.open(HERO_MALDIVES).convert("RGB"), w, h)
    bg = ImageEnhance.Color(bg).enhance(1.08)
    bg = ImageEnhance.Brightness(bg).enhance(0.82)

    canvas = bg.convert("RGBA")
    # Rich editorial left-to-right twilight scrim so typography pops effortlessly
    scrim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    for x in range(w):
        t = x / max(1, w - 1)
        alpha = int(225 * max(0.28, 1.0 - t * 0.78))
        sd.line([(x, 0), (x, h)], fill=(11, 23, 32, alpha))
    # Subtle warm coral radial glow in bottom-left
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-int(w * 0.15), int(h * 0.35), int(w * 0.55), int(h * 1.25)], fill=(232, 80, 26, 52))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=int(h * 0.18)))
    canvas = Image.alpha_composite(canvas, scrim)
    canvas = Image.alpha_composite(canvas, glow)

    draw = ImageDraw.Draw(canvas)
    pad_x = int(w * 0.06)
    top_y = int(h * (0.11 if compact else 0.12))

    # Top brand lockup (Cream-box orange-key icon + StayOdds.)
    ico_size = int(h * (0.135 if compact else 0.115))
    icon = Image.open(LOGO_SRC).convert("RGBA").resize((ico_size, ico_size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (ico_size, ico_size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, ico_size, ico_size], radius=int(ico_size * 0.24), fill=255)
    canvas.paste(icon, (pad_x, top_y), mask)

    brand_font = load_font(FONT_SANS_EXTRABOLD, int(h * (0.095 if compact else 0.078)))
    bx = pad_x + ico_size + int(w * 0.016)
    by = top_y + int(ico_size * 0.08)
    draw.text((bx, by), "StayOdds", font=brand_font, fill=(255, 255, 255))
    sw = draw.textbbox((bx, by), "StayOdds", font=brand_font)[2]
    draw.text((sw, by), ".", font=brand_font, fill=(232, 80, 26))

    # Right-side v1.0.1 ShareCard preview badge
    card_w = int(w * (0.31 if compact else 0.30))
    card_h = int(h * (0.76 if compact else 0.72))
    card_x = w - pad_x - card_w
    card_y = (h - card_h) // 2

    # Soft shadow under card
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([card_x + 6, card_y + 14, card_x + card_w + 6, card_y + card_h + 14], radius=int(h * 0.055), fill=(0, 0, 0, 125))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=int(h * 0.03)))
    canvas = Image.alpha_composite(canvas, sh)
    draw = ImageDraw.Draw(canvas)

    # Pure-white crisp ShareCard V2 floating card
    r = int(h * 0.05)
    draw.rounded_rectangle([card_x, card_y, card_x + card_w, card_y + card_h], radius=r, fill=(255, 255, 255, 252), outline=(223, 207, 192, 255), width=2)
    cp = int(card_w * 0.075)
    cx = card_x + cp
    cy = card_y + cp

    kicker_f = load_font(FONT_SANS_EXTRABOLD, max(12, int(card_w * 0.038)))
    pct_f = load_font(FONT_SANS_EXTRABOLD, max(38, int(card_w * 0.23)))
    hname_f = load_font(FONT_SANS_EXTRABOLD, max(15, int(card_w * 0.062)))
    hsub_f = load_font(FONT_SANS_SEMI, max(12, int(card_w * 0.043)))
    chip_f = load_font(FONT_SANS_BOLD, max(11, int(card_w * 0.040)))

    draw.text((cx, cy), "UNCHARTED VERIFIED", font=kicker_f, fill=(194, 65, 12))
    draw.text((cx, cy + int(card_h * 0.06)), "96%", font=pct_f, fill=(232, 80, 26))
    draw.text((cx, cy + int(card_h * 0.30)), "The Sira, Lombok", font=hname_f, fill=(20, 18, 16))
    draw.text((cx, cy + int(card_h * 0.38)), "Indonesia · 546 guests", font=hsub_f, fill=(87, 78, 69))

    # Mini photo inside card
    ph_y = cy + int(card_h * 0.46)
    ph_w = card_w - cp * 2
    ph_h = int(card_h * 0.25)
    mini = cover_crop(Image.open(HERO_MALDIVES).convert("RGB"), ph_w, ph_h)
    pmask = Image.new("L", (ph_w, ph_h), 0)
    ImageDraw.Draw(pmask).rounded_rectangle([0, 0, ph_w, ph_h], radius=int(r * 0.55), fill=255)
    canvas.paste(mini, (cx, ph_y), pmask)

    # Bottom live-price & guest pills inside card
    pill_y = ph_y + ph_h + int(card_h * 0.045)
    canvas, pw1 = draw_pill(
        canvas, cx, pill_y, "9.7/10 Guests", chip_f,
        bg=(250, 245, 238, 255), fg=(20, 18, 16), border=(223, 207, 192, 255),
        pad_x=int(card_w * 0.032), pad_y=int(card_h * 0.015),
    )
    canvas, _ = draw_pill(
        canvas, cx + pw1 + 8, pill_y, "Live · £307/nt", chip_f,
        bg=(220, 252, 231, 255), fg=(22, 101, 52), border=(134, 239, 172, 255),
        pad_x=int(card_w * 0.032), pad_y=int(card_h * 0.015),
    )

    # Left hero editorial copy
    draw = ImageDraw.Draw(canvas)
    title_f = load_font(FONT_SERIF_BLK, int(h * (0.125 if compact else 0.11)))
    sub_f = load_font(FONT_SANS_SEMI, int(h * (0.048 if compact else 0.042)))
    pill_f = load_font(FONT_SANS_BOLD, int(h * (0.035 if compact else 0.031)))

    ty = top_y + ico_size + int(h * (0.055 if compact else 0.065))
    draw.text((pad_x, ty), "Real guests vs", font=title_f, fill=(255, 255, 255))
    draw.text((pad_x, ty + int(h * (0.135 if compact else 0.12))), "the critics.", font=title_f, fill=(255, 195, 160))

    sy = ty + int(h * (0.31 if compact else 0.285))
    draw.text((pad_x, sy), "3,900+ luxury hotels · Live trip pricing · 3D Globe", font=sub_f, fill=(242, 232, 222))

    # Crisp alpha-composited feature pills row
    py = sy + int(h * (0.105 if compact else 0.095))
    px = pad_x
    pills = [
        ("Trip Builder + Live Rates", (232, 80, 26, 255), (255, 255, 255), None),
        (device_pill, (20, 36, 48, 215), (255, 255, 255), (255, 255, 255, 110)),
        ("Zero Ads", (20, 36, 48, 215), (255, 255, 255), (255, 255, 255, 110)),
    ]
    for label, pbg, pfg, pbd in pills:
        canvas, pw = draw_pill(canvas, px, py, label, pill_f, bg=pbg, fg=pfg, border=pbd, pad_x=int(w * 0.015), pad_y=int(h * 0.018))
        px += pw + int(w * 0.01)

    # Footer credit line
    draw = ImageDraw.Draw(canvas)
    foot_f = load_font(FONT_SANS_SEMI, max(12, int(h * 0.028)))
    draw.text((pad_x, h - int(h * 0.085)), "stayodds.com  ·  by The Uncharted Itinerary", font=foot_f, fill=(214, 202, 190))

    rgb = canvas.convert("RGB")
    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        rgb.save(p, "PNG", optimize=True)
        print(f"wrote {p.relative_to(ROOT)} ({rgb.size[0]}x{rgb.size[1]} RGB)")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Exact 1024x1024 zero-alpha RGB App Store Icon (Apple rejects transparent icons)
    icon_rgba = Image.open(ICON_SRC).convert("RGBA")
    bg_1024 = Image.new("RGB", (1024, 1024), (250, 246, 240))
    icon_1024 = icon_rgba.resize((1024, 1024), Image.Resampling.LANCZOS)
    bg_1024.paste(icon_1024, (0, 0), icon_1024)
    p_1024 = OUT_DIR / "app-store-icon-1024x1024.png"
    bg_1024.save(p_1024, "PNG", optimize=True)
    print(f"wrote {p_1024.relative_to(ROOT)} (1024x1024 RGB)")

    # 2. Exact 512x512 Google Play icon
    ico_512 = bg_1024.resize((512, 512), Image.Resampling.LANCZOS)
    for dest in (OUT_DIR / "icon-512x512.png", STORE_GFX / "icon-512.png", PLAY_GFX / "icon-512.png"):
        dest.parent.mkdir(parents=True, exist_ok=True)
        ico_512.save(dest, "PNG", optimize=True)
        print(f"wrote {dest.relative_to(ROOT)} (512x512 RGB)")

    # 3. 1600x900 App Store / Press / TestFlight Promo Banner
    build_feature_banner(1600, 900, [OUT_DIR / "app-store-feature-1600x900.png"], compact=False, device_pill="iPhone Duo & iPad")

    # 4. 1200x630 Social / Launch OpenGraph Card
    build_feature_banner(1200, 630, [OUT_DIR / "social-og-1200x630.png"], compact=False, device_pill="iPhone Duo & iPad")

    # 5. 1024x500 Google Play Feature Graphic (no Apple device names per Play policy)
    build_feature_banner(
        1024,
        500,
        [
            OUT_DIR / "google-play-feature-1024x500.png",
            STORE_GFX / "feature-graphic-1024x500.png",
            PLAY_GFX / "feature-graphic-1024x500.png",
        ],
        compact=True,
        device_pill="Foldables & Tablets",
    )


if __name__ == "__main__":
    main()
