#!/usr/bin/env python3
"""Logos drawn partly see-through come out dim grey where widgets and watches paint them white (found 28 Dec 2026: Conrad, The
Peninsula, JW Marriott, Montage...). This makes the darkest strokes fully solid and lightens their colour by the same amount, so
on a white plate nothing changes, and painted white they are really white. Same size, same files. Run after adding logos:
  .venv-art/bin/python scripts/solid-logos.py [--dry]"""
import glob, sys
import numpy as np
from PIL import Image

dry = '--dry' in sys.argv
n = 0
for f in sorted(sum((glob.glob(p) for p in ('assets/brand-logos/*.png', 'assets/hotel-logos/*.png', 'assets/hotel-logos-hd/*.png', 'targets/wear/src/main/res/drawable-nodpi/logo_*.*')), [])):
    im = Image.open(f)
    a = np.array(im.convert('RGBA')).astype(float)
    al = a[:, :, 3]
    if al[0, 0] > 200 or not (al > 12).any():
        continue
    top = float(np.percentile(al[al > 12], 97))
    # (almost nothing but haze: making that solid would draw a box)
    if top >= 235 or top < 80:
        continue
    k = top / 255
    out = a.copy()
    out[:, :, :3] = a[:, :, :3] * k + 255 * (1 - k)
    out[:, :, 3] = np.minimum(255, al / k)
    # the few strokes that were more solid than the rest keep the colour they had on white
    white = a[:, :, :3] * (al[:, :, None] / 255) + 255 * (1 - al[:, :, None] / 255)
    over = al > top
    out[over, :3] = white[over]
    b = out[:, :, :3] * (out[:, :, 3:] / 255) + 255 * (1 - out[:, :, 3:] / 255)
    n += 1
    print(f'{f}: {int(top)} -> 255, biggest change on white {np.abs(b - white).max():.0f} of 255')
    if not dry:
        img = Image.fromarray(out.round().astype('uint8'), 'RGBA')
        img.save(f, lossless=True) if f.endswith('.webp') else img.save(f, optimize=True)
print(n, 'logos')
