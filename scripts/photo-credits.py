#!/usr/bin/env python3
"""Everyone whose photo the app shows, for stayodds.com/credits (Oliver, 28 Dec 2026: names there, not on the pictures).
Run after adding a photo: python3 scripts/photo-credits.py, then commit data/app-photo-credits.json in the website repo."""
import json, os, re, sys
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/tmp/uncharted-itinerary-live')
load = lambda p: json.load(open(p, encoding='utf-8'))
out = {'planes': [], 'countries': [], 'roads': [], 'places': [], 'hotels': []}
for k, v in sorted(load(f'{A}/lib/plane-photos.json').items()):
    out['planes'].append([k.replace('white-', '').replace('-', ' '), v['by'], v['lic'], v['url']])
for k, v in sorted(load(f'{A}/lib/countryPhotoCredits.json').items()):
    out['countries'].append([k, v.get('author') or '', v.get('licence') or '', v.get('page') or ''])
for road, by, lic, page in re.findall(r"\n## ([^,\n]+).*?- Author: (.*?)\n- Licence: (.*?)(?: \(http.*?)?\n- Source: (\S+)", open(f'{A}/assets/images/roads/CREDITS.md', encoding='utf-8').read(), re.S):
    out['roads'].append([road, by, lic, page])
out['planes'].append(['Above the clouds (Apple Watch)', 'Thomas Roessler', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:4150033108_Jpg_(165456849).jpeg'])
src = load(f'{W}/assets/places/SOURCES.json')
for k, v in sorted(src.items()):
    out['places'].append([v.get('place') or k.split('.')[0].title(), v.get('author') or v.get('by') or '', v.get('licence') or v.get('lic') or '', v.get('page') or v.get('url') or v.get('source') or ''])
def walk(o):
    if isinstance(o, dict):
        s = o.get('image_license_source')
        if isinstance(s, str) and s.startswith('wikimedia|'):
            p = (s.split('|') + ['', '', ''])[:4]
            out['hotels'].append([o.get('name') or o.get('property_name') or o.get('id') or '', p[2].strip(), p[1].strip(), p[3].strip()])
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
walk(load(f'{W}/data/app-tables.json'))
out['hotels'].sort()
json.dump(out, open(f'{W}/data/app-photo-credits.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print({k: (len(v), 'no name', sum(not r[1] for r in v), 'no link', sum(not r[3] for r in v)) for k, v in out.items()})
