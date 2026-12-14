"""App Store header art v3 (3840x1646): Maldives photo, headline and feature chips on the left,
the open foldable Duo (trip globe) and an iPhone (hotel score) large on the right, with score badges."""
from PIL import Image, ImageDraw, ImageFilter
import make_store_shots_v3 as m

W, H = 3840, 1646
ROOT = m.ROOT
bg = Image.open(ROOT.parent / "assets/images/hero/maldives.jpg").convert("RGB")
s = max(W / bg.width, H / bg.height)
bg = bg.resize((int(bg.width * s), int(bg.height * s)), Image.LANCZOS)
bg = bg.crop(((bg.width - W) // 2, (bg.height - H) // 2, (bg.width - W) // 2 + W, (bg.height - H) // 2 + H))
bg = bg.filter(ImageFilter.GaussianBlur(3))
# dark wash, strongest on the left behind the text
shade = Image.new("L", (W, H))
sd = ImageDraw.Draw(shade)
for x in range(W):
    a = 200 if x < W * 0.28 else max(30, int(200 - (x - W * 0.28) / (W * 0.25) * 170))
    sd.line([(x, 0), (x, H)], fill=a)
img = bg.copy()
img.paste(Image.new("RGB", (W, H), (14, 12, 11)), (0, 0), shade)
d = ImageDraw.Draw(img)

x0 = 220
icon = ROOT.parent / "assets/images/icon.png"
y = 250
try:
    ic = Image.open(icon).convert("RGBA").resize((150, 150))
    mask = Image.new("L", ic.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, 149, 149], radius=34, fill=255)
    img.paste(ic, (x0, y), mask)
    d.text((x0 + 180, y + 30), "StayOdds", font=m.F(m.BOLD, 78), fill=(255, 255, 255))
except Exception:
    d.text((x0, y + 30), "StayOdds", font=m.F(m.BOLD, 78), fill=(255, 255, 255))
y += 230
f = m.F(m.BOLD, 150)
d.text((x0, y), "Know the odds", font=f, fill=(255, 255, 255))
d.text((x0, y + 170), "before you book.", font=f, fill=m.PEACH)
y += 400
sub = m.F(m.REG, 54)
d.text((x0, y), "One honest score for 3,985 luxury hotels,", font=sub, fill=(232, 224, 214))
d.text((x0, y + 72), "and a 3D trip planner with live flights.", font=sub, fill=(232, 224, 214))
y += 200
cx = x0
for i, chip in enumerate(["Trip score", "Live flight clock", "Lock Screen + Watch", "iPhone Duo"]):
    fc = m.F(m.SEMI, 44)
    tw = d.textlength(chip, font=fc)
    box = [cx, y, cx + tw + 80, y + 96]
    d.rounded_rectangle(box, radius=48, fill=m.ORANGE if i == 0 else None, outline=None if i == 0 else (255, 255, 255), width=4)
    d.text((cx + 40, y + 18), chip, font=fc, fill=(255, 255, 255))
    cx = box[2] + 24
    if i == 1:
        cx = x0
        y += 120

duo = Image.open(sorted((m.SRC / "duo-unfolded-1902x1338").glob("2-*.png"))[0]).convert("RGB")
dbox = m.device(img, duo, "fold-open", 1880, 250, 1760)
ph = Image.open(m.SRC / "iphone-6.9" / "5.png").convert("RGB")
pbox = m.device(img, ph, "iphone", 3020, 520, 640)
m.badge(img, "96%", "StayOdds score", m.ORANGE, 3000, 560, "l", 1.35)
m.badge(img, "93%", "trip score", (30, 30, 30), 1990, 1060, "l", 1.35)
out = ROOT / "final-v3" / "app-store-header-3840x1646.png"
img.save(out, optimize=True)
img.resize((1280, 549)).save("/home/claude/header_v3_preview.jpg", quality=85)
print(out)
