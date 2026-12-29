#!/usr/bin/env python3
"""
Large one-colour logos for the Google Wallet status cards (Oliver, 29 Dec 2026: "it doesn't look anything like the actual
card"). Google draws its cards bigger than Apple's, so these are bigger than the ones in lib/programmeLogos.ts. The pass
maker (supabase/functions/wallet-pass) reads them from this public repo, colours them and hands them to Google.
Run: .venv-art/bin/python scripts/google-card-art.py <programme logos folder> <alliance logos folder>
Writes store/wallet-art/<air|hotel>-<id>.png and mark-<name>.png: white on see-through (oneworld keeps its colours).
"""
import sys
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
out = ROOT / 'store/wallet-art'; out.mkdir(parents=True, exist_ok=True)
def white(im, w, h):
    a = im.convert('RGBA').getchannel('A')
    a = a.crop(a.point(lambda v: 255 if v > 20 else 0).getbbox())
    k = min(1, w / a.width, h / a.height)
    a = a.resize((max(1, round(a.width * k)), max(1, round(a.height * k))), Image.LANCZOS)
    r = Image.new('RGBA', a.size, (255, 255, 255, 0)); r.putalpha(a); return r
for kind in ('hotel', 'air'):
    for f in sorted((Path(sys.argv[1]) / kind).glob('*.png')):
        white(Image.open(f), 900, 320).save(out / f'{kind}-{f.stem}.png', optimize=True)
al = Path(sys.argv[2])
for k in ('ba-crest', 'ba-words'): white(Image.open(al / f'{k}.png'), 900, 400).save(out / f'mark-{k}.png', optimize=True)
star = Image.open(al / 'star.png').convert('L'); star = star.crop((round(star.width * .79), 0, star.width, star.height))
star = star.crop(star.point(lambda v: 255 if v > 60 else 0).getbbox()).point(lambda v: min(255, round(v * 1.25)))
im = Image.new('RGBA', star.size, (255, 255, 255, 0)); im.putalpha(star); im.save(out / 'mark-star.png', optimize=True)
print(len(list(out.glob('*.png'))), 'pictures', sum(f.stat().st_size for f in out.glob('*.png')) // 1000, 'KB')
