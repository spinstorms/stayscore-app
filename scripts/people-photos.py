#!/usr/bin/env python3
"""Find covers and gallery photos where people are the subject (Oliver, 28 Dec 2026: "we need hotel pictures, not pictures of
people standing around, and that should be a rule"). Uses the Mac's own Vision framework (scripts/people-photos.swift): free,
offline, about 200 photos a second. It only points: look at the contact sheet yourself, because statues, paintings and a lady by a
far-off pool are flagged too, and it says nothing about logos or food. Run it after new photos arrive.

Usage: python3 scripts/people-photos.py <sheet.jpg> <folder or file>...       (needs Xcode's swiftc and Pillow)
  the app's covers:      assets/card-photos assets/hotel-photos-native
  the website's covers:  <website repo>/assets/card-photos <website repo>/assets/thumbs
The full-size covers (hero-photos, collection-photos, wide-photos.json) are other pictures now and then: download them to a
folder and scan that too. That is where W Koh Samui's two dancers were.
What to do with a real one: put a photo of the hotel in the website's data/card-photo-overrides.json and in the app's
assets/data/hero-photos.json, renew the app's small copy (same name and size), and add the people photo to
assets/data/people-photos.json so the tiles skip it (lib/photoSharp.ts).
"""
import json, pathlib, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageOps

here = pathlib.Path(__file__).resolve().parent
out, places = sys.argv[1], [pathlib.Path(p) for p in sys.argv[2:]]
files = [f.resolve() for p in places for f in (sorted(p.iterdir()) if p.is_dir() else [p]) if f.is_file() and f.suffix.lower() not in ('.json', '.txt') and not f.name.startswith('.')]
with tempfile.TemporaryDirectory() as d:
    tool = f'{d}/people-photos'
    subprocess.run(['swiftc', '-O', str(here / 'people-photos.swift'), '-o', tool], check=True)
    rows = [json.loads(line) for line in subprocess.run([tool], input='\n'.join(map(str, files)) + '\n', capture_output=True, text=True, check=True).stdout.splitlines()]

tallest = lambda boxes: max([b[0] for b in boxes] + [0])
flagged = []
for r in rows:
    if 'error' in r:
        print('could not read', r['f'])
        continue
    body, face, people = tallest(r['body']), tallest(r['face']), r['people']
    # a person a quarter of the picture high, a clear face, or Vision calls it a picture of people
    if body >= 0.25 or face >= 0.04 or people >= 0.5:
        flagged.append((max(body, face * 6, people * 0.6), r['f']))
flagged.sort(reverse=True)
W, H, C = 260, 146, 6
sheet = Image.new('RGB', (C * W, max(1, -(-len(flagged) // C)) * (H + 16)), 'white')
draw = ImageDraw.Draw(sheet)
for n, (_, f) in enumerate(flagged):
    x, y = n % C * W, n // C * (H + 16)
    sheet.paste(ImageOps.fit(Image.open(f).convert('RGB'), (W - 4, H)), (x, y + 14))
    draw.text((x + 2, y + 1), pathlib.Path(f).stem[:42], fill='black')
    print(f)
sheet.save(out, quality=85)
print(len(rows), 'scanned,', len(flagged), 'to look at:', out)
