"""Set the status-bar clock in a screenshot to 09:00 (Oliver: no random times). Finds the clock text inside a given box,
paints it out with the background (interpolated across each row, so gradients and wallpapers stay smooth), and draws
09:00 in Inter SemiBold at the same height, colour and centre."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
FONT = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"

def fix(im, box, text="09:00", font=FONT):
    im = im.convert("RGB"); a = np.asarray(im).astype(int); x0, y0, x1, y1 = box
    reg = a[y0:y1, x0:x1]
    border = np.concatenate([reg[0], reg[-1], reg[:, 0], reg[:, -1]])
    bg = np.median(border, axis=0)
    diff = np.abs(reg - bg).sum(axis=2) > 120
    ys, xs = np.where(diff)
    if not len(xs): return im, None
    bx0, by0, bx1, by1 = xs.min() + x0, ys.min() + y0, xs.max() + x0 + 1, ys.max() + y0 + 1
    # text colour: the pixel furthest from the background
    tc = tuple(int(v) for v in reg[ys, xs][np.argmax(np.abs(reg[ys, xs] - bg).sum(axis=1))])
    pad = 6; L, R, T, B = bx0 - pad, bx1 + pad, by0 - pad, by1 + pad
    out = a.copy()
    for y in range(T, B):
        cl, cr = a[y, L - 2], a[y, R + 2]
        for x in range(L, R):
            t = (x - L) / max(1, R - L); out[y, x] = cl * (1 - t) + cr * t
    img = Image.fromarray(out.astype("uint8")); d = ImageDraw.Draw(img)
    h = by1 - by0; size = int(h * 1.38)
    f = ImageFont.truetype(font, size)
    while True:
        bb = d.textbbox((0, 0), text, font=f)
        if bb[3] - bb[1] <= h: break
        size -= 1; f = ImageFont.truetype(font, size)
    while True:
        bb2 = d.textbbox((0, 0), text, font=ImageFont.truetype(font, size + 1))
        if bb2[3] - bb2[1] > h: break
        size += 1
    f = ImageFont.truetype(font, size); bb = d.textbbox((0, 0), text, font=f)
    cx = (bx0 + bx1) / 2; tw = bb[2] - bb[0]
    d.text((cx - tw / 2 - bb[0], by0 - bb[1]), text, font=f, fill=tc)
    return img, (bx0, by0, bx1, by1, tc)
