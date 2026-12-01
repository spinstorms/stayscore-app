#!/usr/bin/env python3
"""
Generate official Apple App Store Connect Creative Assets (iOS 27 / Oct 2026 spec) for StayOdds v1.0.1.

Every asset complies strictly with Apple's Creative Assets Specifications & Asset Best Practices:
  - Pixel-exact dimensions (no rounding error)
  - 8-bit/channel RGB PNG with ZERO alpha channel / transparency
  - Embedded official sRGB ICC color profile + 72 DPI metadata
  - Optimized lossless PNG well under 10 MB
  - 100% of focal artwork & text inside Apple's exact official Art Safe Areas:
      1. app-store-universal-5244x2950.png  (5244 x 2950, 16:9 PNG — safe area 1402 x 962 @ x=1921, y=660)
      2. app-store-header-3840x1646.png     (3840 x 1646, 21:9 PNG — safe area 1646 x 661 @ x=1097, y=493)
      3. app-store-search-3840x2560.png     (3840 x 2560, 3:2 PNG  — safe area 2168 x 1030 @ x=836, y=765)
  - Zero specific pricing, URLs, copyright symbols, Apple awards, or non-Apple platform references.
"""
from __future__ import annotations

import pathlib
from PIL import Image, ImageCms, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "app-store-submission" / "creative-assets"

FONT_SERIF_BLK = ROOT / "node_modules/@expo-google-fonts/fraunces/900Black/Fraunces_900Black.ttf"
FONT_SANS_EXTRABOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf"
FONT_SANS_BOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf"
FONT_SANS_SEMI = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"

HERO_MALDIVES = ROOT / "assets/images/hero/maldives.jpg"
HERO_BORA = ROOT / "assets/images/hero/bora-bora.jpg"
LOGO_SRC = ROOT / "assets/images/stayodds-logo.png"

SRGB_PROFILE_BYTES = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()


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


def save_apple_png(img: Image.Image, out_path: pathlib.Path) -> None:
    rgb = img.convert("RGB")
    rgb.save(
        out_path,
        format="PNG",
        optimize=True,
        compress_level=9,
        dpi=(72, 72),
        icc_profile=SRGB_PROFILE_BYTES,
    )
    mb = out_path.stat().st_size / (1024 * 1024)
    print(f"wrote {out_path.relative_to(ROOT)} ({rgb.width}x{rgb.height} RGB sRGB 72dpi, {mb:.2f} MB)")


def draw_pill(
    canvas: Image.Image,
    x: int,
    y: int,
    text: str,
    font: ImageFont.FreeTypeFont,
    bg: tuple[int, int, int, int],
    fg: tuple[int, int, int],
    border: tuple[int, int, int, int] | None = None,
    pad_x: int = 28,
    pad_y: int = 14,
) -> tuple[Image.Image, int, int]:
    tmp = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2 + 4
    d.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=bg, outline=border, width=3 if border else 0)
    d.text((x + pad_x - bbox[0], y + pad_y - bbox[1]), text, font=font, fill=fg + (255,))
    return Image.alpha_composite(canvas, tmp), w, h


def make_backdrop(photo_path: pathlib.Path, w: int, h: int) -> Image.Image:
    # Subtle depth-of-field softness makes typography pop cleanly & keeps lossless 5K PNG compact (<8 MB)
    bg = cover_crop(Image.open(photo_path).convert("RGB"), w // 2, h // 2)
    bg = bg.filter(ImageFilter.GaussianBlur(radius=1.4))
    bg = ImageEnhance.Color(bg).enhance(1.12)
    bg = ImageEnhance.Brightness(bg).enhance(0.76)
    canvas = bg.resize((w, h), Image.Resampling.BICUBIC).convert("RGBA")

    # Deep twilight editorial scrim + centered legibility pool
    scrim = Image.new("RGBA", (w, h), (11, 23, 32, 122))
    canvas = Image.alpha_composite(canvas, scrim)

    rad = Image.new("RGBA", (w // 4, h // 4), (0, 0, 0, 0))
    ImageDraw.Draw(rad).ellipse(
        [int(rad.width * 0.20), int(rad.height * 0.14), int(rad.width * 0.80), int(rad.height * 0.82)],
        fill=(11, 23, 32, 138),
    )
    rad = rad.filter(ImageFilter.GaussianBlur(radius=max(1, int(rad.height * 0.13)))).resize((w, h), Image.Resampling.BICUBIC)
    canvas = Image.alpha_composite(canvas, rad)

    # Warm StayOdds burnt-orange horizon glow
    glow = Image.new("RGBA", (w // 4, h // 4), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(
        [int(glow.width * 0.26), int(glow.height * 0.44), int(glow.width * 0.74), int(glow.height * 1.15)],
        fill=(232, 80, 26, 48),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(1, int(glow.height * 0.16)))).resize((w, h), Image.Resampling.BICUBIC)
    return Image.alpha_composite(canvas, glow)


def draw_share_card(
    canvas: Image.Image,
    card_x: int,
    card_y: int,
    card_w: int,
    card_h: int,
    scale: float,
) -> Image.Image:
    W, H = canvas.size
    rad_out = int(round(64 * scale))
    sh = Image.new("RGBA", (W // 4, H // 4), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        [int((card_x + 10 * scale) // 4), int((card_y + 20 * scale) // 4),
         int((card_x + card_w + 10 * scale) // 4), int((card_y + card_h + 20 * scale) // 4)],
        radius=max(4, rad_out // 4),
        fill=(0, 0, 0, 130),
    )
    sh = sh.filter(ImageFilter.GaussianBlur(radius=max(2, int(10 * scale)))).resize((W, H), Image.Resampling.BICUBIC)
    canvas = Image.alpha_composite(canvas, sh)
    draw = ImageDraw.Draw(canvas)

    draw.rounded_rectangle(
        [card_x, card_y, card_x + card_w, card_y + card_h],
        radius=rad_out,
        fill=(255, 255, 255, 252),
        outline=(223, 207, 192, 255),
        width=max(2, int(round(4 * scale))),
    )
    cp = int(round(56 * scale))
    cx, cy = card_x + cp, card_y + cp

    kf = load_font(FONT_SANS_EXTRABOLD, max(16, int(round(30 * scale))))
    pct_f = load_font(FONT_SANS_EXTRABOLD, max(48, int(round(174 * scale))))
    hnf = load_font(FONT_SANS_EXTRABOLD, max(22, int(round(50 * scale))))
    hsf = load_font(FONT_SANS_SEMI, max(18, int(round(34 * scale))))
    cf = load_font(FONT_SANS_BOLD, max(16, int(round(30 * scale))))

    draw.text((cx, cy), "UNCHARTED VERIFIED", font=kf, fill=(194, 65, 12))
    draw.text((cx, cy + int(round(46 * scale))), "96%", font=pct_f, fill=(232, 80, 26))
    draw.text((cx, cy + int(round(256 * scale))), "The Sira, Lombok", font=hnf, fill=(20, 18, 16))
    draw.text((cx, cy + int(round(326 * scale))), "Indonesia · Verified guests", font=hsf, fill=(87, 78, 69))

    ph_y = cy + int(round(396 * scale))
    ph_w = card_w - cp * 2
    ph_h = max(80, card_h - (ph_y - card_y) - int(round(140 * scale)))
    mini = cover_crop(Image.open(HERO_MALDIVES).convert("RGB"), ph_w, ph_h)
    pmask = Image.new("L", (ph_w, ph_h), 0)
    ImageDraw.Draw(pmask).rounded_rectangle([0, 0, ph_w, ph_h], radius=int(round(30 * scale)), fill=255)
    canvas.paste(mini, (cx, ph_y), pmask)

    pill_y = ph_y + ph_h + int(round(30 * scale))
    # Policy-safe pills (zero specific prices, URLs, or copyright symbols per Apple Asset Best Practices)
    canvas, w_a, _ = draw_pill(
        canvas, cx, pill_y, "9.7/10 Guests", cf,
        bg=(250, 245, 238, 255), fg=(20, 18, 16), border=(223, 207, 192, 255),
        pad_x=int(round(24 * scale)), pad_y=int(round(12 * scale)),
    )
    canvas, _, _ = draw_pill(
        canvas, cx + w_a + int(round(14 * scale)), pill_y, "MICHELIN Key", cf,
        bg=(254, 242, 234, 255), fg=(194, 65, 12), border=(246, 197, 168, 255),
        pad_x=int(round(24 * scale)), pad_y=int(round(12 * scale)),
    )
    return canvas


def build_universal_5244x2950() -> pathlib.Path:
    """
    Apple Universal Creative Asset: 5244 x 2950 px (16:9 PNG, zero alpha).
    Official Apple Art Safe Area: 1402 x 962 px at (x: 1921, y: 660).
    """
    W, H = 5244, 2950
    canvas = make_backdrop(HERO_MALDIVES, W, H)
    draw = ImageDraw.Draw(canvas)

    safe_w, safe_h = 1402, 962
    sx, sy = 1921, 660

    # 1. Centered brand lockup
    ico_sz = 128
    icon = Image.open(LOGO_SRC).convert("RGBA").resize((ico_sz, ico_sz), Image.Resampling.LANCZOS)
    imask = Image.new("L", (ico_sz, ico_sz), 0)
    ImageDraw.Draw(imask).rounded_rectangle([0, 0, ico_sz, ico_sz], radius=30, fill=255)

    bf = load_font(FONT_SANS_EXTRABOLD, 102)
    b1 = draw.textbbox((0, 0), "StayOdds", font=bf)
    b2 = draw.textbbox((0, 0), ".", font=bf)
    brand_w = ico_sz + 26 + (b1[2] - b1[0]) + (b2[2] - b2[0])
    bx0 = sx + (safe_w - brand_w) // 2
    by0 = sy + 28
    canvas.paste(icon, (bx0, by0), imask)
    draw = ImageDraw.Draw(canvas)
    tx = bx0 + ico_sz + 26
    ty = by0 + 10
    draw.text((tx, ty), "StayOdds", font=bf, fill=(255, 255, 255))
    draw.text((tx + (b1[2] - b1[0]) + 2, ty), ".", font=bf, fill=(232, 80, 26))

    # 2. Bold Fraunces headline strictly inside 1402px width
    hf = load_font(FONT_SERIF_BLK, 146)
    l1, l2 = "Real guests vs", "the critics."
    b_l1 = draw.textbbox((0, 0), l1, font=hf)
    b_l2 = draw.textbbox((0, 0), l2, font=hf)
    y_l1 = by0 + ico_sz + 58
    draw.text((sx + (safe_w - (b_l1[2] - b_l1[0])) // 2, y_l1), l1, font=hf, fill=(255, 255, 255))
    y_l2 = y_l1 + 158
    draw.text((sx + (safe_w - (b_l2[2] - b_l2[0])) // 2, y_l2), l2, font=hf, fill=(255, 195, 160))

    # 3. Clean subtitle
    sf = load_font(FONT_SANS_SEMI, 54)
    sub = "3,900+ luxury hotels · Trip Builder"
    bs = draw.textbbox((0, 0), sub, font=sf)
    y_sub = y_l2 + 190
    draw.text((sx + (safe_w - (bs[2] - bs[0])) // 2, y_sub), sub, font=sf, fill=(244, 236, 228))

    # 4. Crisp centered pill pair inside bottom of safe area
    pf = load_font(FONT_SANS_BOLD, 42)
    p1_txt = "96% StayOdds Verified"
    p2_txt = "3D Globe · Live Rates"
    d_m = ImageDraw.Draw(canvas)
    w1 = (d_m.textbbox((0, 0), p1_txt, font=pf)[2] - d_m.textbbox((0, 0), p1_txt, font=pf)[0]) + 64
    w2 = (d_m.textbbox((0, 0), p2_txt, font=pf)[2] - d_m.textbbox((0, 0), p2_txt, font=pf)[0]) + 64
    gap = 26
    px0 = sx + (safe_w - (w1 + gap + w2)) // 2
    py0 = y_sub + 100
    canvas, rw1, _ = draw_pill(canvas, px0, py0, p1_txt, pf, bg=(232, 80, 26, 255), fg=(255, 255, 255), pad_x=32, pad_y=18)
    canvas, _, _ = draw_pill(canvas, px0 + rw1 + gap, py0, p2_txt, pf, bg=(18, 34, 46, 225), fg=(255, 255, 255), border=(255, 255, 255, 115), pad_x=32, pad_y=18)

    out = OUT_DIR / "app-store-universal-5244x2950.png"
    save_apple_png(canvas, out)
    return out


def build_header_3840x1646() -> pathlib.Path:
    """
    Apple Product Page Header: 3840 x 1646 px (21:9 PNG, zero alpha).
    Official Apple Art Safe Area: 1646 x 661 px at (x: 1097, y: 493).
    All focal text, branding & ShareCard sit strictly inside (1097, 493) -> (2743, 1154)!
    """
    W, H = 3840, 1646
    canvas = make_backdrop(HERO_MALDIVES, W, H)
    draw = ImageDraw.Draw(canvas)

    safe_w, safe_h = 1646, 661
    sx, sy = 1097, 493

    # Left half of safe area (x: 1115..2090)
    lx = sx + 18
    ly = sy + 20

    ico_sz = 88
    icon = Image.open(LOGO_SRC).convert("RGBA").resize((ico_sz, ico_sz), Image.Resampling.LANCZOS)
    imask = Image.new("L", (ico_sz, ico_sz), 0)
    ImageDraw.Draw(imask).rounded_rectangle([0, 0, ico_sz, ico_sz], radius=22, fill=255)
    canvas.paste(icon, (lx, ly), imask)
    draw = ImageDraw.Draw(canvas)

    bf = load_font(FONT_SANS_EXTRABOLD, 72)
    bx = lx + ico_sz + 22
    by = ly + 6
    draw.text((bx, by), "StayOdds", font=bf, fill=(255, 255, 255))
    sw = draw.textbbox((bx, by), "StayOdds", font=bf)[2]
    draw.text((sw + 2, by), ".", font=bf, fill=(232, 80, 26))

    hf = load_font(FONT_SERIF_BLK, 108)
    ty = ly + ico_sz + 38
    draw.text((lx, ty), "Real guests vs", font=hf, fill=(255, 255, 255))
    draw.text((lx, ty + 118), "the critics.", font=hf, fill=(255, 195, 160))

    sf = load_font(FONT_SANS_SEMI, 40)
    sub_y = ty + 266
    draw.text((lx, sub_y), "3,900+ luxury hotels · 3D Globe", font=sf, fill=(244, 236, 228))

    pf = load_font(FONT_SANS_BOLD, 32)
    pill_y = sub_y + 74
    canvas, w1, _ = draw_pill(canvas, lx, pill_y, "Trip Builder + Live Rates", pf, bg=(232, 80, 26, 255), fg=(255, 255, 255), pad_x=28, pad_y=14)
    canvas, _, _ = draw_pill(canvas, lx + w1 + 16, pill_y, "Zero Ads", pf, bg=(18, 34, 46, 225), fg=(255, 255, 255), border=(255, 255, 255, 115), pad_x=28, pad_y=14)

    # Right half of safe area: Compact floating ShareCard V2 strictly inside sx + safe_w - 18
    card_w, card_h = 560, 626
    card_x = sx + safe_w - 18 - card_w
    card_y = sy + (safe_h - card_h) // 2
    canvas = draw_share_card(canvas, card_x, card_y, card_w, card_h, scale=0.66)

    out = OUT_DIR / "app-store-header-3840x1646.png"
    save_apple_png(canvas, out)
    return out


def build_search_3840x2560() -> pathlib.Path:
    """
    Apple Search Results Creative Asset: 3840 x 2560 px (3:2 PNG, zero alpha).
    Official Apple Art Safe Area: 2168 x 1030 px at (x: 836, y: 765).
    """
    W, H = 3840, 2560
    canvas = make_backdrop(HERO_BORA if HERO_BORA.exists() else HERO_MALDIVES, W, H)
    draw = ImageDraw.Draw(canvas)

    safe_w, safe_h = 2168, 1030
    sx, sy = 836, 765

    # Left half of safe area
    ico_sz = 128
    icon = Image.open(LOGO_SRC).convert("RGBA").resize((ico_sz, ico_sz), Image.Resampling.LANCZOS)
    imask = Image.new("L", (ico_sz, ico_sz), 0)
    ImageDraw.Draw(imask).rounded_rectangle([0, 0, ico_sz, ico_sz], radius=30, fill=255)
    canvas.paste(icon, (sx + 20, sy + 40), imask)
    draw = ImageDraw.Draw(canvas)

    bf = load_font(FONT_SANS_EXTRABOLD, 102)
    draw.text((sx + 20 + ico_sz + 28, sy + 52), "StayOdds", font=bf, fill=(255, 255, 255))
    sw = draw.textbbox((sx + 20 + ico_sz + 28, sy + 52), "StayOdds", font=bf)[2]
    draw.text((sw + 2, sy + 52), ".", font=bf, fill=(232, 80, 26))

    hf = load_font(FONT_SERIF_BLK, 142)
    draw.text((sx + 20, sy + 230), "Real guests vs", font=hf, fill=(255, 255, 255))
    draw.text((sx + 20, sy + 392), "the critics.", font=hf, fill=(255, 195, 160))

    sf = load_font(FONT_SANS_SEMI, 54)
    draw.text((sx + 20, sy + 602), "3,900+ luxury hotels", font=sf, fill=(244, 236, 228))
    draw.text((sx + 20, sy + 678), "Trip Builder · 3D Globe", font=sf, fill=(244, 236, 228))

    pf = load_font(FONT_SANS_BOLD, 42)
    canvas, _, _ = draw_pill(canvas, sx + 20, sy + 796, "Trip Builder + Live Rates", pf, bg=(232, 80, 26, 255), fg=(255, 255, 255), pad_x=36, pad_y=20)

    # Right half of safe area: ShareCard V2 strictly inside safe bounds
    card_w, card_h = 840, 950
    card_x = sx + safe_w - 20 - card_w
    card_y = sy + (safe_h - card_h) // 2
    canvas = draw_share_card(canvas, card_x, card_y, card_w, card_h, scale=1.0)

    out = OUT_DIR / "app-store-search-3840x2560.png"
    save_apple_png(canvas, out)
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    build_universal_5244x2950()
    build_header_3840x1646()
    build_search_3840x2560()


if __name__ == "__main__":
    main()
