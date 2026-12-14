"""Product page header v2 (3840x1646) and search results asset (3840x2560): big headline, two large app screens."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
ROOT = Path(__file__).resolve().parent
F = "/usr/share/fonts/truetype/google-fonts/Poppins-"
def screen(path, h, crop_top=0.045):
    im = Image.open(path).convert("RGB")
    im = im.crop((0, int(im.height * crop_top), im.width, im.height))
    w = int(im.width * h / im.height)
    im = im.resize((w, h), Image.LANCZOS)
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], radius=int(w * 0.07), fill=255)
    return im, m
def make(size, out, head_scale):
    W, H = size
    bg = Image.new("RGB", size, (18, 20, 23))
    glow = Image.new("L", size, 0)
    ImageDraw.Draw(glow).ellipse([W * 0.45, -H * 0.3, W * 1.25, H * 1.2], fill=170)
    glow = glow.filter(ImageFilter.GaussianBlur(int(W * 0.08)))
    bg.paste(Image.new("RGB", size, (150, 55, 22)), (0, 0), glow)
    d = ImageDraw.Draw(bg)
    hs = int(H * head_scale)
    fb = ImageFont.truetype(F + "Bold.ttf", hs)
    fr = ImageFont.truetype(F + "Regular.ttf", int(hs * 0.36))
    x0 = int(W * 0.06)
    y = int(H * 0.5 - hs * 1.55)
    d.text((x0, y), "Know the odds", font=fb, fill=(255, 255, 255)); y += int(hs * 1.12)
    d.text((x0, y), "before you book.", font=fb, fill=(255, 139, 94)); y += int(hs * 1.35)
    d.text((x0, y), "Real guests, top critics and our own stays.", font=fr, fill=(214, 205, 194)); y += int(fr.size * 1.4)
    d.text((x0, y), "One honest score for 3,985 luxury hotels.", font=fr, fill=(214, 205, 194))
    src = ROOT / "final" / "iphone-6.9"
    sh_h = int(H * (1.02 if W / H > 2 else 0.86))
    a, am = screen(src / "1.png", sh_h)          # trip globe
    b, bm = screen(src / "5.png", sh_h)          # scorecard
    xa = int(W * 0.56); ya = int(H * 0.16)
    xb = xa + int(a.width * 0.78); yb = int(H * 0.06)
    for im, m, x, yy in ((a, am, xa, ya), (b, bm, xb, yb)):
        shadow = Image.new("L", size, 0); shadow.paste(m, (x, yy + 30))
        shadow = shadow.filter(ImageFilter.GaussianBlur(60)).point(lambda v: int(v * 0.55))
        bg.paste(Image.new("RGB", size, (0, 0, 0)), (0, 0), shadow)
        bg.paste(im, (x, yy), m)
    bg.save(out, optimize=True); print(out)
make((3840, 1646), ROOT / "final-v2" / "app-store-header-3840x1646.png", 0.115)
make((3840, 2560), ROOT / "final-v2" / "app-store-search-3840x2560.png", 0.085)
