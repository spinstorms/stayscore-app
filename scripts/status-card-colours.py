#!/usr/bin/env python3
"""
The colours of loyalty cards: turns the checked list (docs/status-cards.json: every tier with its colour, how it was
seen and where) into the small table the app and the Wallet cards use (assets/data/status-card-colours.json).
Run it after changing docs/status-cards.json:   python3 scripts/status-card-colours.py
A tier nobody could show us gets a plain card (stone for the first tier, charcoal above it), never an invented colour.
"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
src = json.loads((ROOT / 'docs/status-cards.json').read_text())
out = {}
def rgb(h): return [int(h[i:i + 2], 16) for i in (1, 3, 5)]
def light(h):
    c = [x / 255 for x in rgb(h)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def apart(a, b): return (max(light(a), light(b)) + 0.05) / (min(light(a), light(b)) + 0.05)
def readable(bg, ink):
    # a card that fades from dark to pale: the far end is brought in until the writing still reads on it
    if len(bg) < 2 or apart(bg[0], ink) < 3: return bg
    a, b = rgb(bg[0]), rgb(bg[1])
    for k in range(10, -1, -1):
        far = '#%02x%02x%02x' % tuple(round(x + (y - x) * k / 10) for x, y in zip(a, b))
        if apart(far, ink) >= 3: return [bg[0], far]
    return bg[:1]
for kind in ('hotel', 'air'):
    out[kind] = {}
    for p in src[kind]:
        tiers = {}
        for i, t in enumerate(p['tiers']):
            bg = t.get('bg') or (['#E9E4DA'] if i == 0 else ['#2F3136', '#4A4D54'])
            ink = (t.get('ink') if t.get('bg') else None) or ('#1C1C1C' if i == 0 and not t.get('bg') else '#FFFFFF')
            bg = readable(bg[:2], ink)
            tiers[t['name']] = {'bg': [c.lower() for c in bg[:2]], 'ink': ink.lower(), **({'label': t['label'].lower()} if t.get('bg') and t.get('label') else {}), **({'band': t['band'].lower()} if t.get('bg') and t.get('band') else {})}
        out[kind][p['id']] = tiers
(ROOT / 'assets/data/status-card-colours.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
print({k: (len(v), sum(map(len, v.values()))) for k, v in out.items()})
