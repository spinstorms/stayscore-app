#!/usr/bin/env python3
"""
Generate official Apple App Store Connect Creative Assets (iOS 27 / Oct 2026 spec) for StayOdds v1.0.1.
All files are exported as pixel-exact, zero-alpha RGB PNGs with key artwork strictly inside Apple's safe areas:

  1. app-store-universal-5244x2950.png  (5244 x 2950, 16:9 PNG — fills BOTH Header & Search Results; safe area 1402 x 962)
  2. app-store-header-3840x1646.png     (3840 x 1646, 21:9 PNG — dedicated Product Page Header)
  3. app-store-search-3840x2560.png     (3840 x 2560, 3:2 PNG  — dedicated Search Results; safe area 2168 x 1030)
"""
from __future__ import annotations

import pathlib
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "app-store-submission" / "creative-assets"

FONT_SERIF_BLK = ROOT / "node_modules/@expo-google-fonts/fraunces/900Black/Fraunces_900Black.ttf"
FONT_SANS_EXTRABOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf"
FONT_SANS_BOLD = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf"
FONT_SANS_SEMI = ROOT / "node_modules/@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf"

HERO_MALDIVES = ROOT / "assets/images/hero/maldives.jpg"
HERO_BORA = ROOT / "assets/images/hero/bora-bora.jpg"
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


def fast_blur(img: Image.Image, radius: int, scale: int = 4) -> Image.Image:
    """Blur on a 1/scale buffer then bicubic-upscale: visually identical for ambient glows/shadows, 20x faster at 5K."""
    sw, sh = max(1, img.width // scale), max(1, img.height // scale)
    small = img.resize((sw, sh), Image.Resampling.BILINEAR)
    blurred = small.filter(ImageFilter.GaussianBlur(radius=max(1, radius // scale)))
    return blurred.resize(img.size, Image.Resampling.BICUBIC)


def make_backdrop(photo_path: pathlib.Path, w: int, h: int, center_focus: bool = False) -> Image.Image:
    bg = cover_crop(Image.open(photo_path).convert("RGB"), w, h)
    bg = ImageEnhance.Color(bg).enhance(1.10)
    bg = ImageEnhance.Brightness(bg).enhance(0.76)
    canvas = bg.convert("RGBA")

    # Vignette / editorial twilight gradient so typography stays effortlessly readable on every device
    scrim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    if center_focus:
        sd.rectangle([0, 0, w, h], fill=(11, 23, 32, 118))
        rad = Image.new("RGBA", (w // 4, h // 4), (0, 0, 0, 0))
        ImageDraw.Draw(rad).ellipse(
            [int(rad.width * 0.22), int(rad.height * 0.14), int(rad.width * 0.78), int(rad.height * 0.74)],
            fill=(11, 23, 32, 135),
        )
        rad = rad.filter(ImageFilter.GaussianBlur(radius=max(1, int(rad.height * 0.12)))).resize((w, h), Image.Resampling.BICUBIC)
        canvas = Image.alpha_composite(canvas, scrim)
        canvas = Image.alpha_composite(canvas, rad)
    else:
        grad = Image.new("RGBA", (256, 1), (0, 0, 0, 0))
        gd = ImageDraw.Draw(grad)
        for x in range(256):
            t = x / 255.0
            a = int(218 * max(0.32, 1.0 - t * 0.72))
            gd.point((x, 0), fill=(11, 23, 32, a))
        canvas = Image.alpha_composite(canvas, grad.resize((w, h), Image.Resampling.BILINEAR))

    # Subtle warm StayOdds burnt-orange horizon glow
    glow = Image.new("RGBA", (w // 4, h // 4), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse(
        [int(glow.width * 0.28), int(glow.height * 0.42), int(glow.width * 0.72), int(glow.height * 1.15)],
        fill=(232, 80, 26, 46),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(1, int(glow.height * 0.16)))).resize((w, h), Image.Resampling.BICUBIC)
    return Image.alpha_composite(canvas, glow)


def build_universal_5244x2950() -> pathlib.Path:
    """
    Apple Universal Creative Asset: 5244 x 2950 px (16:9 PNG, zero alpha).
    All key artwork sits strictly inside Apple's 1402 x 962 px safe area
    (centered horizontally, sitting slightly above vertical center: x=1921..3323, y=720..1682).
    """
    W, H = 5244, 2950
    canvas = make_backdrop(HERO_MALDIVES, W, H, center_focus=True)
    draw = ImageDraw.Draw(canvas)

    # Safe area bounds (1402 x 962 centered horizontally, above vertical middle)
    safe_w, safe_h = 1402, 962
    sx = (W - safe_w) // 2  # 1921
    sy = 720                # sits above middle so bottom app title overlay never overlaps

    # 1. Centered brand lockup (Cream-box orange-key icon + StayOdds.)
    ico_sz = 128
    icon = Image.open(LOGO_SRC).convert("RGBA").resize((ico_sz, ico_sz), Image.Resampling.LANCZOS)
    imask = Image.new("L", (ico_sz, ico_sz), 0)
    ImageDraw.Draw(imask).rounded_rectangle([0, 0, ico_sz, ico_sz], radius=30, fill=255)

    bf = load_font(FONT_SANS_EXTRABOLD, 102)
    b1 = draw.textbbox((0, 0), "StayOdds", font=bf)
    b2 = draw.textbbox((0, 0), ".", font=bf)
    brand_w = ico_sz + 26 + (b1[2] - b1[0]) + (b2[2] - b2[0])
    bx0 = sx + (safe_w - brand_w) // 2
    by0 = sy + 22
    canvas.paste(icon, (bx0, by0), imask)
    draw = ImageDraw.Draw(canvas)
    tx = bx0 + ico_sz + 26
    ty = by0 + 10
    draw.text((tx, ty), "StayOdds", font=bf, fill=(255, 255, 255))
    dot_x = tx + (b1[2] - b1[0]) + 2
    draw.text((dot_x, ty), ".", font=bf, fill=(232, 80, 26))

    # 2. Bold Fraunces headline (two tight lines centered strictly inside 1402px width)
    hf = load_font(FONT_SERIF_BLK, 146)
    l1, l2 = "Real guests vs", "the critics."
    b_l1 = draw.textbbox((0, 0), l1, font=hf)
    b_l2 = draw.textbbox((0, 0), l2, font=hf)
    y_l1 = by0 + ico_sz + 56
    draw.text((sx + (safe_w - (b_l1[2] - b_l1[0])) // 2, y_l1), l1, font=hf, fill=(255, 255, 255))
    y_l2 = y_l1 + 158
    draw.text((sx + (safe_w - (b_l2[2] - b_l2[0])) // 2, y_l2), l2, font=hf, fill=(255, 195, 160))

    # 3. Clean subtitle centered inside safe area
    sf = load_font(FONT_SANS_SEMI, 54)
    sub = "3,900+ luxury hotels · Live trip pricing"
    bs = draw.textbbox((0, 0), sub, font=sf)
    y_sub = y_l2 + 190
    draw.text((sx + (safe_w - (bs[2] - bs[0])) // 2, y_sub), sub, font=sf, fill=(244, 236, 228))

    # 4. Crisp centered pill pair inside bottom of safe area
    pf = load_font(FONT_SANS_BOLD, 42)
    p1_txt = "96% StayOdds Verified"
    p2_txt = "Trip Builder · 3D Globe"
    d_m = ImageDraw.Draw(canvas)
    w1 = (d_m.textbbox((0, 0), p1_txt, font=pf)[2] - d_m.textbbox((0, 0), p1_txt, font=pf)[0]) + 64
    w2 = (d_m.textbbox((0, 0), p2_txt, font=pf)[2] - d_m.textbbox((0, 0), p2_txt, font=pf)[0]) + 64
    gap = 26
    px0 = sx + (safe_w - (w1 + gap + w2)) // 2
    py0 = y_sub + 104
    canvas, rw1, _ = draw_pill(canvas, px0, py0, p1_txt, pf, bg=(232, 80, 26, 255), fg=(255, 255, 255), pad_x=32, pad_y=18)
    canvas, _, _ = draw_pill(canvas, px0 + rw1 + gap, py0, p2_txt, pf, bg=(18, 34, 46, 225), fg=(255, 255, 255), border=(255, 255, 255, 115), pad_x=32, pad_y=18)

    out = OUT_DIR / "app-store-universal-5244x2950.png"
    canvas.convert("RGB").save(out, "PNG", compress_level=6)
    print(f"wrote {out.relative_to(ROOT)} ({W}x{H} RGB)")
    return out


def build_header_3840x1646() -> pathlib.Path:
    """
    Apple Product Page Header: 3840 x 1646 px (21:9 PNG, zero alpha).
    Keeps all branding & ShareCard preview well inside central safe zone.
    """
    W, H = 3840, 1646
    canvas = make_backdrop(HERO_MALDIVES, W, H, center_focus=False)
    draw = ImageDraw.Draw(canvas)

    # Central horizontal safe margins so narrow iPhone portrait & wide iPad both frame beautifully
    left_x = 420
    top_y = 210

    # Brand lockup
    ico_sz = 152
    icon = Image.open(LOGO_SRC).convert("RGBA").resize((ico_sz, ico_sz), Image.Resampling.LANCZOS)
    imask = Image.new("L", (ico_sz, ico_sz), 0)
    ImageDraw.Draw(imask).rounded_rectangle([0, 0, ico_sz, ico_sz], radius=36, fill=255)
    canvas.paste(icon, (left_x, top_y), imask)

    bf = load_font(FONT_SANS_EXTRABOLD, 118)
    draw = ImageDraw.Draw(canvas)
    bx = left_x + ico_sz + 36
    by = top_y + 14
    draw.text((bx, by), "StayOdds", font=bf, fill=(255, 255, 255))
    sw = draw.textbbox((bx, by), "StayOdds", font=bf)[2]
    draw.text((sw + 2, by), ".", font=bf, fill=(232, 80, 26))

    # Editorial Headline
    hf = load_font(FONT_SERIF_BLK, 186)
    ty = top_y + ico_sz + 88
    draw.text((left_x, ty), "Real guests vs", font=hf, fill=(255, 255, 255))
    draw.text((left_x, ty + 206), "the critics.", font=hf, fill=(255, 195, 160))

    # Subtitle
    sf = load_font(FONT_SANS_SEMI, 68)
    sy = ty + 468
    draw.text((left_x, sy), "3,900+ luxury hotels · Live trip pricing · 3D Globe", font=sf, fill=(242, 232, 222))

    # Crisp pills
    pf = load_font(FONT_SANS_BOLD, 50)
    py = sy + 132
    px = left_x
    for label, bg, border in [
        ("Trip Builder + Live Rates", (232, 80, 26, 255), None),
        ("iPhone, Duo & iPad", (18, 34, 46, 220), (255, 255, 255, 115)),
        ("Zero Ads", (18, 34, 46, 220), (255, 255, 255, 115)),
    ]:
        canvas, pw, _ = draw_pill(canvas, px, py, label, pf, bg=bg, fg=(255, 255, 255), border=border, pad_x=42, pad_y=22)
        px += pw + 28

    # Right floating ShareCard V2
    card_w, card_h = 1040, 1220
    card_x = W - 420 - card_w
    card_y = (H - card_h) // 2

    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([card_x + 12, card_y + 26, card_x + card_w + 12, card_y + card_h + 26], radius=82, fill=(0, 0, 0, 130))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=46))
    canvas = Image.alpha_composite(canvas, sh)
    draw = ImageDraw.Draw(canvas)

    draw.rounded_rectangle([card_x, card_y, card_x + card_w, card_y + card_h], radius=76, fill=(255, 255, 255, 252), outline=(223, 207, 192, 255), width=4)
    cp = 78
    cx, cy = card_x + cp, card_y + cp
    kf = load_font(FONT_SANS_EXTRABOLD, 38)
    pct_f = load_font(FONT_SANS_EXTRABOLD, 230)
    hnf = load_font(FONT_SANS_EXTRABOLD, 64)
    hsf = load_font(FONT_SANS_SEMI, 44)
    cf = load_font(FONT_SANS_BOLD, 38)

    draw.text((cx, cy), "UNCHARTED VERIFIED", font=kf, fill=(194, 65, 12))
    draw.text((cx, cy + 68), "96%", font=pct_f, fill=(232, 80, 26))
    draw.text((cx, cy + 356), "The Sira, Lombok", font=hnf, fill=(20, 18, 16))
    draw.text((cx, cy + 448), "Indonesia · 546 verified guests", font=hsf, fill=(87, 78, 69))

    ph_y = cy + 540
    ph_w = card_w - cp * 2
    ph_h = 330
    mini = cover_crop(Image.open(HERO_MALDIVES).convert("RGB"), ph_w, ph_h)
    pmask = Image.new("L", (ph_w, ph_h), 0)
    ImageDraw.Draw(pmask).rounded_rectangle([0, 0, ph_w, ph_h], radius=40, fill=255)
    canvas.paste(mini, (cx, ph_y), pmask)

    pill_y = ph_y + ph_h + 52
    canvas, w_a, _ = draw_pill(canvas, cx, pill_y, "9.7/10 Guests", cf, bg=(250, 245, 238, 255), fg=(20, 18, 16), border=(223, 207, 192, 255), pad_x=34, pad_y=18)
    canvas, _, _ = draw_pill(canvas, cx + w_a + 22, pill_y, "Live · £307/nt", cf, bg=(220, 252, 231, 255), fg=(22, 101, 52), border=(134, 239, 172, 255), pad_x=34, pad_y=18)

    out = OUT_DIR / "app-store-header-3840x1646.png"
    canvas.convert("RGB").save(out, "PNG", compress_level=6)
    print(f"wrote {out.relative_to(ROOT)} ({W}x{H} RGB)")
    return out


def build_search_3840x2560() -> pathlib.Path:
    """
    Apple Search Results Creative Asset: 3840 x 2560 px (3:2 PNG, zero alpha).
    All key messaging sits strictly inside Apple's centered 2168 x 1030 px safe area
    (x = 836..3004, y = 765..1795).
    """
    W, H = 3840, 2560
    canvas = make_backdrop(HERO_BORA if HERO_BORA.exists() else HERO_MALDIVES, W, H, center_focus=True)
    draw = ImageDraw.Draw(canvas)

    safe_w, safe_h = 2168, 1030
    sx = (W - safe_w) // 2  # 836
    sy = (H - safe_h) // 2  # 765

    # Left half of safe area: StayOdds lockup + crisp headline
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
    draw.text((sx + 20, sy + 678), "Live trip pricing · 3D Globe", font=sf, fill=(244, 236, 228))

    pf = load_font(FONT_SANS_BOLD, 42)
    canvas, _, _ = draw_pill(canvas, sx + 20, sy + 796, "Trip Builder + Live Rates", pf, bg=(232, 80, 26, 255), fg=(255, 255, 255), pad_x=36, pad_y=20)

    # Right side of safe area: Compact white ShareCard V2 inside safe bounds (ends at sx + safe_w - 20)
    card_w, card_h = 840, 950
    card_x = sx + safe_w - 20 - card_w
    card_y = sy + (safe_h - card_h) // 2

    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([card_x + 10, card_y + 22, card_x + card_w + 10, card_y + card_h + 22], radius=68, fill=(0, 0, 0, 120))
    sh = sh.filter(ImageFilter.GaussianBlur(radius=38))
    canvas = Image.alpha_composite(canvas, sh)
    draw = ImageDraw.Draw(canvas)

    draw.rounded_rectangle([card_x, card_y, card_x + card_w, card_y + card_h], radius=64, fill=(255, 255, 255, 252), outline=(223, 207, 192, 255), width=4)
    cp = 64
    cx, cy = card_x + cp, card_y + cp
    kf = load_font(FONT_SANS_EXTRABOLD, 32)
    pct_f = load_font(FONT_SANS_EXTRABOLD, 190)
    hnf = load_font(FONT_SANS_EXTRABOLD, 52)
    hsf = load_font(FONT_SANS_SEMI, 36)
    cf = load_font(FONT_SANS_BOLD, 32)

    draw.text((cx, cy), "UNCHARTED VERIFIED", font=kf, fill=(194, 65, 12))
    draw.text((cx, cy + 54), "96%", font=pct_f, fill=(232, 80, 26))
    draw.text((cx, cy + 286), "The Sira, Lombok", font=hnf, fill=(20, 18, 16))
    draw.text((cx, cy + 362), "Indonesia · 546 guests", font=hsf, fill=(87, 78, 69))

    ph_y = cy + 436
    ph_w = card_w - cp * 2
    ph_h = 250
    mini = cover_crop(Image.open(HERO_MALDIVES).convert("RGB"), ph_w, ph_h)
    pmask = Image.new("L", (ph_w, ph_h), 0)
    ImageDraw.Draw(pmask).rounded_rectangle([0, 0, ph_w, ph_h], radius=34, fill=255)
    canvas.paste(mini, (cx, ph_y), pmask)

    pill_y = ph_y + ph_h + 40
    canvas, w_a, _ = draw_pill(canvas, cx, pill_y, "9.7/10 Guests", cf, bg=(250, 245, 238, 255), fg=(20, 18, 16), border=(223, 207, 192, 255), pad_x=26, pad_y=14)
    canvas, _, _ = draw_pill(canvas, cx + w_a + 16, pill_y, "Live · £307/nt", cf, bg=(220, 252, 231, 255), fg=(22, 101, 52), border=(134, 239, 172, 255), pad_x=26, pad_y=14)

    out = OUT_DIR / "app-store-search-3840x2560.png"
    canvas.convert("RGB").save(out, "PNG", optimize=True)
    print(f"wrote {out.relative_to(ROOT)} ({W}x{H} RGB)")
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    build_universal_5244x2950()
    build_header_3840x1646()
    build_search_3840x2560()


if __name__ == "__main__":
    main()
