#!/usr/bin/env python3
"""Which hotels' gallery photo is the very same picture as their 800 px card photo, at full size?

Writes assets/data/gallery-sharp.json (id -> full-size URL). The app uses it on big screens only (iPad, open
foldables) so card photos stay sharp there (Oliver 17 Dec 2026: "on the iPad Pro 13 the image might look really
blurry"). A photo counts as the same when the two, shrunk to 32x18 grey, differ by under 18 on average; the original
must be at least 1200 px wide. Hotels already in hero-photos.json or collection-photos.json are skipped.

Usage: python3 scripts/match-gallery-photos.py <hotels.json>   (a list of hotels with id, thumbnail, gallery)
       python3 scripts/match-gallery-photos.py <hotels.json> --more
--more (24 Dec 2026) keeps what is already matched and looks through the REST of the gallery for the hotels still
missing: the first run only tried each hotel's first photo, so Kimpton Kitalay Samui (its second) stayed blurry. It
compares small copies from the photo hosts and reads only the start of the original for its width, so it is light.
Needs curl and ffmpeg. Free (hotels' own photo hosts), about 10 minutes for 3,700 hotels.
"""
from __future__ import annotations
import json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'data' / 'gallery-sharp.json'


def grey(path: Path, crop: bool) -> bytes | None:
    vf = 'scale=32:18:force_original_aspect_ratio=increase,crop=32:18,format=gray' if crop else 'scale=32:18,format=gray'
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(path), '-vf', vf, '-f', 'rawvideo', '-'], capture_output=True)
    return r.stdout if len(r.stdout) == 576 else None


def width(path: Path) -> int:
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width', '-of', 'csv=p=0', str(path)], capture_output=True, text=True)
    try:
        return int(r.stdout.strip())
    except ValueError:
        return 0


def check(h: dict, tmp: Path) -> tuple[str, str] | None:
    t, g = tmp / f"{h['id']}.t", tmp / f"{h['id']}.g"
    try:
        subprocess.run(['curl', '-s', '-m', '20', '-o', str(t), h['thumbnail']], check=False)
        subprocess.run(['curl', '-s', '-m', '25', '-o', str(g), h['gallery'][0]], check=False)
        a, b = grey(t, False), grey(g, True)
        if not a or not b or width(g) < 1200:
            return None
        diff = sum(abs(x - y) for x, y in zip(a, b)) / 576
        return (h['id'], h['gallery'][0]) if diff < 18 else None
    finally:
        t.unlink(missing_ok=True)
        g.unlink(missing_ok=True)


def small(u: str) -> str:
    if 'static.cupid.travel/hotels/' in u:
        return u.replace('/hotels/', '/hotels/thumbnail/')
    return re.sub(r'/max\d+(x\d+)?/', '/max300/', u) if 'bstatic.com' in u else u


def check_more(h: dict, tmp: Path) -> tuple[str, str] | None:
    """The closest gallery photo of any position, when it is the same picture and at least 1200 px wide."""
    t, g = tmp / f"{h['id']}.t", tmp / f"{h['id']}.g"
    try:
        subprocess.run(['curl', '-s', '-m', '20', '-o', str(t), h['thumbnail']], check=False)
        a = grey(t, False)
        if not a:
            return None
        scored = []
        for u in h['gallery'][:12]:
            g.unlink(missing_ok=True)
            subprocess.run(['curl', '-s', '-m', '15', '-o', str(g), small(u)], check=False)
            b = grey(g, True) if g.exists() else None
            if b:
                scored.append((sum(abs(x - y) for x, y in zip(a, b)) / 576, u))
        for diff, u in sorted(scored):
            if diff >= 18:
                break
            g.unlink(missing_ok=True)
            subprocess.run(['curl', '-s', '-m', '25', '-r', '0-262143', '-o', str(g), u], check=False)
            if g.exists() and width(g) >= 1200:
                return (h['id'], u)
        return None
    finally:
        t.unlink(missing_ok=True)
        g.unlink(missing_ok=True)


def main() -> int:
    more = '--more' in sys.argv
    old = json.loads(OUT.read_text())['photos'] if more else {}
    hotels = json.loads(Path(sys.argv[1]).read_text())
    known = set(json.loads((ROOT / 'assets/data/hero-photos.json').read_text())['photos']) | set(
        json.loads((ROOT / 'assets/data/collection-photos.json').read_text())['photos'])
    todo = [h for h in hotels if h.get('id') not in known and h.get('id') not in old and h.get('gallery') and str(h.get('thumbnail', '')).startswith('http')]
    with tempfile.TemporaryDirectory() as d, ThreadPoolExecutor(16) as ex:
        found = [x for x in ex.map(lambda h: (check_more if more else check)(h, Path(d)), todo) if x]
    OUT.write_text(json.dumps({'note': 'Full-size originals of card photos, checked to be the same picture (scripts/match-gallery-photos.py). Big photos only.', 'photos': dict(sorted({**old, **dict(found)}.items()))}, indent=0) + '\n')
    print(f'{len(found)} of {len(todo)} hotels have a full-size copy of their card photo')
    return 0


if __name__ == '__main__':
    sys.exit(main())
