#!/usr/bin/env python3
"""Find a photo sharp enough for an iPad Pro for hotels whose own cover is small (assets/data/wide-photos.json).

Reads only the first bytes of each gallery photo to learn its size: about 2 minutes for 1,500 hotels.
Usage: python3 scripts/measure-gallery-photos.py <website repo folder>   (needs Pillow)
"""
import concurrent.futures as cf, json, re, sys, urllib.request
from PIL import ImageFile

web = sys.argv[1]
gallery = json.load(open(f'{web}/data/hotel-gallery.json'))['hotels']
known = set()
for f in ('hero-photos', 'gallery-sharp', 'collection-photos'):
    known |= set(json.load(open(f'assets/data/{f}.json')).get('photos') or {})

# a party, a parade or an offer banner is never the hotel's face (Oliver, 28 Dec 2026: Cocana showed New Year fireworks)
OCCASION = re.compile(r'festive|countdown|xmas|christmas|new-?years?-|halloween|parade|[-_]offers?[-_.]|voucher|gift-?card|brochure', re.I)

# people posing, logos and bank cards, checked by eye (scripts/people-photos.py)
sys.path.insert(0, f'{web}/scripts')
from sharp_photos import photo_key
skip = json.load(open('assets/data/people-photos.json'))
SKIP = set((skip['people'] + '|' + skip['other']).split('|'))

def size(url):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=7)
        p, n = ImageFile.Parser(), 0
        while not p.image and n < 400_000:
            b = r.read(8192)
            if not b:
                break
            n += len(b)
            p.feed(b)
        return p.image.size
    except Exception:
        return None

def best(hid):
    found = [(x['u'], size(x['u'])) for x in gallery[hid]['photos'][:8] if not OCCASION.search(x['u'].rsplit('/', 1)[-1]) and photo_key(x['u']) not in SKIP]
    wide = [(u, s) for u, s in found if s and s[0] >= 1600 and 1.2 <= s[0] / s[1] <= 2.4]
    if not wide:
        return hid, None
    u = next((u for u, s in wide if s[0] >= 2400), max(wide, key=lambda x: x[1][0])[0])
    m = re.fullmatch(r'https://static\.cupid\.travel/hotels/(\d+)\.jpg', u)
    return hid, m[1] if m else u

old = json.load(open('assets/data/wide-photos.json'))  # `bright` is picked by eye: always kept
ids = [i for i in gallery if i not in known and gallery[i].get('photos')]
with cf.ThreadPoolExecutor(24) as ex:
    out = {i: u for i, u in ex.map(best, ids) if u}
json.dump({**old, 'photos': out}, open('assets/data/wide-photos.json', 'w'), separators=(',', ':'))
print(f'{len(ids)} measured, {len(out)} have a sharp photo')
