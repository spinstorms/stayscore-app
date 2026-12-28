#!/usr/bin/env python3
"""Measure every gallery photo and list the small ones, so the app never stretches them (assets/data/soft-photos.json).

Reads only the first bytes of each photo: about 7 minutes for 32,000.
Usage: python3 scripts/soft-photos.py <website repo folder> [sizes.json]   (needs Pillow; sizes.json: reuse a finished run)
"""
import concurrent.futures as cf, json, re, subprocess, sys, urllib.request

web = sys.argv[1]
if len(sys.argv) > 2:
    rows = [(u, s) for _, _, u, s in json.load(open(sys.argv[2]))]
else:
    from PIL import ImageFile

    def size(u):
        for _ in range(2):
            try:
                r = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=8)
                p, n = ImageFile.Parser(), 0
                while not p.image and n < 400_000:
                    b = r.read(8192)
                    if not b:
                        break
                    n += len(b)
                    p.feed(b)
                return u, p.image.size
            except Exception:
                pass
        return u, None

    urls = [x['u'] for v in json.load(open(f'{web}/data/hotel-gallery.json'))['hotels'].values() for x in (v.get('photos') or [])[:9]]
    with cf.ThreadPoolExecutor(48) as ex:
        rows = list(ex.map(size, urls))
small = {u: s[0] // 100 for u, s in rows if s and s[0] < 1000 and not re.search(r'_[RW]_\d{3,4}_\d{3,4}', u)}
# the same key as the app: lib/heroPhotos.ts photoKey
js = "const ts=require('typescript'),fs=require('fs');const s=fs.readFileSync('lib/heroPhotos.ts','utf8').replace(/^import.*$/m,'const cardPhotoSources={};');const m={exports:{}};new Function('exports','module',ts.transpile(s,{module:'commonjs'}))(m.exports,m);console.log(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(m.exports.photoKey)))"
keys = json.loads(subprocess.run(['node', '-e', js], input=json.dumps(list(small)), capture_output=True, text=True, check=True).stdout)
by = {}
for k, w in zip(keys, small.values()):
    if k:
        by.setdefault(str(max(1, w)), set()).add(k)
json.dump({'note': 'gallery photos under 1,000 px wide, by width in hundreds: scripts/soft-photos.py', 'widths': {w: '|'.join(sorted(k)) for w, k in sorted(by.items())}}, open('assets/data/soft-photos.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'measured,', sum(len(k) for k in by.values()), 'small')
