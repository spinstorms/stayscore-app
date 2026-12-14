"""Store art: set the clocks in the source screenshots to a morning time (9:41) instead of late night."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

UP = Path("/mnt/user-data/uploads")
OUT = Path(__file__).resolve().parent / "screens-9am"
OUT.mkdir(exist_ok=True)
FD = "/usr/share/fonts/truetype/google-fonts/"


def bbox(im, region, bg, thr=60):
    x0, y0, x1, y1 = region
    px = im.load()
    xs, ys = [], []
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = px[x, y][:3]
            if sum(abs(p[i] - bg[i]) for i in range(3)) > thr:
                xs.append(x); ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def replace(im, region, text, font_file, colour, pad=6, align="center"):
    bg = im.getpixel((region[0] + 1, region[1] + 1))[:3]
    bx = bbox(im, region, bg)
    d = ImageDraw.Draw(im)
    d.rectangle([bx[0] - pad, bx[1] - pad, bx[2] + pad, bx[3] + pad], fill=bg)
    h = bx[3] - bx[1] + 1
    size = h
    f = ImageFont.truetype(font_file, size)
    # fit digit height (cap height) to the old one
    for _ in range(30):
        tb = d.textbbox((0, 0), text, font=f)
        if tb[3] - tb[1] < h:
            size += 1
        elif tb[3] - tb[1] > h:
            size -= 1
        else:
            break
        f = ImageFont.truetype(font_file, size)
    tb = d.textbbox((0, 0), text, font=f)
    tw = tb[2] - tb[0]
    if align == "left":
        x = bx[0] - tb[0]
    else:
        x = (bx[0] + bx[2]) / 2 - tw / 2 - tb[0]
    d.text((x, bx[1] - tb[1]), text, font=f, fill=colour)


iph = Image.open(UP / "8408a3de-image.png").convert("RGB")
replace(iph, (150, 60, 400, 135), "9:41", FD + "Poppins-SemiBold.ttf" if Path(FD + "Poppins-SemiBold.ttf").exists() else FD + "Poppins-Bold.ttf", (0, 0, 0))
iph.save(OUT / "iphone.png")

ipad = Image.open(UP / "ede4cb92-image.png").convert("RGB")
replace(ipad, (40, 12, 140, 52), "9:41", FD + "Poppins-Medium.ttf", (255, 255, 255), align="left")
ipad.save(OUT / "ipad.png")

duo = Image.open(UP / "4e4ac18e-image.png").convert("RGB")
replace(duo, (2630, 130, 2790, 185), "9:41", FD + "Poppins-SemiBold.ttf" if Path(FD + "Poppins-SemiBold.ttf").exists() else FD + "Poppins-Bold.ttf", (255, 255, 255))
duo.save(OUT / "duo.png")

w = Image.open(UP / "17c50d85-image.png").convert("RGB")
replace(w, (40, 135, 385, 240), "09:41", FD + "Poppins-Light.ttf", (205, 205, 205), pad=4)
# hide the sleep-mode bed icon above the date
ImageDraw.Draw(w).rectangle([186, 2, 236, 30], fill=(0, 0, 0))
w.save(OUT / "watch.png")
print("ok")
