#!/usr/bin/env python3
"""
The programmes' own logos on status cards, one colour on see-through (each source: docs/status-cards.json "logoSource").
Run: .venv-art/bin/python scripts/programme-logos.py <folder>   with <folder>/hotel/<id>.png and <folder>/air/<id>.png
Writes lib/programmeLogos.ts. Kept as text so they arrive with an over-the-air update.
"""
import base64, io, json, sys
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
out = {}
for kind in ('hotel', 'air'):
    for f in sorted((Path(sys.argv[1]) / kind).glob('*.png')):
        a = Image.open(f).convert('RGBA').getchannel('A')
        a = a.crop(a.point(lambda v: 255 if v > 20 else 0).getbbox())
        k = min(1, 380 / a.width, 120 / a.height)   # 40 points tall at most, sharp at 3x
        a = a.resize((max(1, round(a.width * k)), max(1, round(a.height * k))), Image.LANCZOS)
        im = Image.merge('LA', (Image.new('L', a.size, 255), a.point(lambda v: round(v / 17) * 17)))
        b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
        out[f'{kind}:{f.stem}'] = (base64.b64encode(b.getvalue()).decode(), round(a.width / a.height, 3))
(ROOT / 'lib/programmeLogos.ts').write_text(
    '// Made by scripts/programme-logos.py from the programmes\' own logos. Do not edit by hand.\n'
    'export const PROGRAMME_LOGOS: Record<string, { uri: string; ratio: number }> = {\n'
    + ''.join(f"  '{k}': {{ uri: 'data:image/png;base64,{v[0]}', ratio: {v[1]} }},\n" for k, v in out.items()) + '};\n')
print(len(out), 'logos', sum(len(v[0]) for v in out.values()) // 1000, 'KB')
