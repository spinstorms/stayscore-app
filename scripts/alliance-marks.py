#!/usr/bin/env python3
"""
The alliance logos on status cards (Oliver, 29 Dec 2026: "the BA one has a One World logo... that's very important").
Cut from the alliances' own pictures, never drawn:
  oneworld      https://www.oneworld.com/assets/logo.webp, and the Emerald, Sapphire and Ruby ovals from oneworld Priority
                (https://www.oneworld.com/travel-benefits)
  Star Alliance https://www.staralliance.com star_logo_2025.png
  BA Club       https://ba.scene7.com/is/image/ba/british-airways-club-physical-blue-card-digital
  SkyTeam       https://www.skyteam.com skyteam-logo-transparant-390x100.png
Run: .venv-art/bin/python scripts/alliance-marks.py <folder with oneworld.webp priority.png star.png skyteam.png>
Writes supabase/functions/wallet-pass/alliance.js (Wallet) and lib/allianceMarks.ts (the card in the app).
oneworld keeps its own colours; Star Alliance and SkyTeam are one colour on see-through and take the card's writing colour.
"""
import base64, io, json, sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1])
open_ = lambda f: Image.open(src / f).convert('RGBA')
H = 132
def trim(im):
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox())
def tall(im, h):
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
marks = {}
ball = trim(open_('oneworld.webp'))
pr = open_('priority.png')
white = Image.new('RGBA', pr.size, 'white'); white.alpha_composite(pr); pr = white.convert('RGB')
# the three ovals stand at the far right of oneworld's own picture
right = pr.crop((int(pr.width * 0.5), 0, pr.width, pr.height))
soft = right.convert('HSV').getchannel('S').point(lambda s: min(255, round(s * 1.35)))
sat = soft.point(lambda s: 255 if s > 90 else 0)
rows = [sat.crop((0, y, sat.width, y + 1)).getbbox() is not None for y in range(sat.height)]
runs, start = [], None
for y, on in enumerate(rows + [False]):
    if on and start is None: start = y
    if not on and start is not None:
        if y - start > pr.height * 0.05: runs.append((start, y))
        start = None
assert len(runs) == 3, runs
for level, (a, b) in zip(('emerald', 'sapphire', 'ruby'), runs):
    box = sat.crop((0, a, sat.width, b)).getbbox()
    oval = right.crop((box[0], a, box[2], b)).convert('RGBA')
    solid = right.getpixel(((box[0] + box[2]) // 2, (a + b) // 2)); oval = Image.new('RGBA', oval.size, solid + (0,))
    oval.putalpha(soft.crop((box[0], a, box[2], b)))
    b2 = tall(ball, 103)
    o = oval.resize((62, round(62 * oval.height / oval.width)), Image.LANCZOS)
    im = Image.new('RGBA', (b2.width, H), (0, 0, 0, 0))
    im.paste(b2, (0, 0))
    # a thin white edge, as on the airlines' own cards, so the oval shows on a card of the same colour
    ew, eh = o.width + 6, o.height + 6
    edge = Image.new('L', (ew * 4, eh * 4), 0); ImageDraw.Draw(edge).ellipse((0, 0, ew * 4 - 1, eh * 4 - 1), fill=255)
    e = Image.new('RGBA', (ew, eh), (255, 255, 255, 0)); e.putalpha(edge.resize((ew, eh), Image.LANCZOS)); e.alpha_composite(o, (3, 3))
    im.alpha_composite(e, ((b2.width - ew) // 2, H - eh))
    marks['oneworld-' + level] = im
marks['oneworld'] = tall(ball, H)
star = open_('star.png').convert('L')
star = star.crop((round(star.width * 0.79), 0, star.width, star.height))
box = star.point(lambda v: 255 if v > 60 else 0).getbbox(); star = star.crop(box)
def ink(alpha):
    im = Image.new('RGBA', alpha.size, (255, 255, 255, 0)); im.putalpha(alpha); return im
marks['star'] = tall(ink(star.point(lambda v: min(255, round(v * 1.25)))), H)
sky = open_('skyteam.png'); a = sky.getchannel('A')
cols = [a.crop((x, 0, x + 1, a.height)).getbbox() is not None for x in range(a.width)]
first = cols.index(True); end = next(x for x in range(first, a.width) if not any(cols[x:x + 6]))
marks['skyteam'] = tall(trim(ink(a.crop((0, 0, end, a.height)))), H)
# The British Airways Club's crest and name, cut from BA's own card picture (ba-crest.png, ba-words.png)
for k in ('ba-crest', 'ba-words'): marks[k] = trim(open_(k + '.png'))
def b64(im):
    f = io.BytesIO(); im.save(f, 'PNG', optimize=True); return base64.b64encode(f.getvalue()).decode()
out = {k: (b64(v), round(v.width / v.height, 3)) for k, v in marks.items()}
(ROOT / 'supabase/functions/wallet-pass/alliance.js').write_text(
    '// Made by scripts/alliance-marks.py from the alliances\' own logos. Do not edit by hand.\nexport const ALLIANCE_MARKS = '
    + json.dumps({k: v[0] for k, v in out.items()}, indent=1) + ';\n')
(ROOT / 'lib/allianceMarks.ts').write_text(
    '// Made by scripts/alliance-marks.py from the alliances\' own logos. Do not edit by hand.\n'
    '/** `tint`: one colour on see-through, takes the card\'s writing colour. oneworld keeps its own. */\n'
    'export const ALLIANCE_MARKS: Record<string, { uri: string; ratio: number; tint?: boolean }> = {\n'
    + ''.join(f"  {json.dumps(k)}: {{ uri: 'data:image/png;base64,{v[0]}', ratio: {v[1]}{', tint: true' if not k.startswith('oneworld') else ''} }},\n" for k, v in out.items()) + '};\n')
sheet = Image.new('RGB', (1300, 300), (110, 80, 40)); x = 14
for k, v in marks.items(): sheet.paste(v, (x, 18), v); x += v.width + 24
sheet.save(src / 'marks.png'); print({k: (v.size, len(out[k][0])) for k, v in marks.items()})
