#!/usr/bin/env python3
"""Our own airport maps, drawn from OpenStreetMap (Oliver, 31 Dec 2026: build it, "starting with Singapore").

Official maps may not be copied, so this asks the free public map service (Overpass) what it has for each airport, one airport at a
time with long pauses, and writes one small file per airport: buildings, gates, rooms and named places. Nothing is made up: what
the map does not have is left out, and an airport with too little is not written at all. The app must show
"© OpenStreetMap contributors" on the map.

  .venv-art/bin/python scripts/airport-maps/make.py                 every airport, asking again only for what is not saved
  .venv-art/bin/python scripts/airport-maps/make.py SIN LHR         just these
  ... --fresh                                                       ask the map service again
  ... --out <folder>                                                default ~/tmp/uncharted-itinerary-live/data/airport-maps

Read by lib/airportMaps.ts, which explains the short names in the file.
"""
import collections, json, math, os, re, sys, time, urllib.parse, urllib.request
from datetime import date
from pathlib import Path

HOME = Path.home()
KEEP = HOME / 'Library/Caches/stayodds-airport-maps'
OUT = HOME / 'tmp/uncharted-itinerary-live/data/airport-maps'
# middle of the airport and how far round it to look, in metres
AIRPORTS = dict(
    SIN=(1.3592, 103.9894, 2600), LHR=(51.4700, -.4543, 3000), LGW=(51.1575, -.1700, 2200), BKK=(13.6900, 100.7501, 3000),
    DXB=(25.2532, 55.3657, 3500), DPS=(-8.7482, 115.1670, 1800), HKG=(22.3130, 113.9250, 3500), CDG=(49.0070, 2.5600, 3500),
    AMS=(52.3090, 4.7640, 2200), JFK=(40.6440, -73.7822, 2200), DOH=(25.2609, 51.6138, 3000), HND=(35.5494, 139.7798, 3000),
    MLE=(4.1918, 73.5290, 1800), FRA=(50.0450, 8.5750, 3500), IST=(41.2620, 28.7420, 3500), SYD=(-33.9360, 151.1700, 2500),
    KEF=(63.9960, -22.6240, 2000),
)
# the airport's own map page. Left out where the airport asks for permission first (SIN, CDG) or has no real map page (HKG);
# Haneda asks for its front page
LINKS = dict(
    LHR='https://www.heathrow.com/at-the-airport/airport-maps', LGW='https://www.gatwickairport.com/passenger-guides/airport-maps.html',
    BKK='https://suvarnabhumi.airportthai.co.th/airport-map/', DXB='https://dubaiairports.ae/express-maps',
    AMS='https://www.schiphol.nl/en/airport-maps/', JFK='https://www.jfkairport.com/explore-jfk/airport-map',
    DOH='https://dohahamadairport.com/airport-guide/at-the-airport/maps', HND='https://tokyo-haneda.com/en/',
    MLE='https://velana.macl.aero/map', FRA='https://www.frankfurt-airport.com/en/at-the-airport/orientation/airport-map.html',
    IST='https://www.istairport.com/en/airport/maps/airport-map', SYD='https://www.sydneyairport.com.au/info-sheet/maps',
)
# closed to passengers, though the building is still on the map
CLOSED = {('LHR', 'Terminal 1'), ('JFK', 'Terminal 7'), ('FRA', 'Terminal 2')}
# not good enough to show: Male's shops and gates are still in the building that international flights left for the new Terminal 1 in
# 2025, which is an empty outline, and only 6 gates have a number (31 Dec 2026). Look again now and then
TOO_POOR = {'MLE'}
# Gates kept by hand, where the map service has no gate with a proper number (ref). One is left out by itself once the map has a numbered
# gate in the same spot, so asking again never loses or doubles them. (number on the sign, latitude, longitude)
# Bali, looked up 31 Dec 2026. Where: OpenStreetMap's own gate points, which carry the number as a name instead of a ref.
# Checked against, facts only: the airport's two departure plans shown at ontheworldmap.com/indonesia/city/denpasar/ (same order, same
# terminals), id.wikipedia.org and catperku.com (domestic: 1A 1B 1C 2 3 4 5 6), and the gates given to real flights at
# dailyindonesia.com/airports/bali-airport/departures/ (international: 1A 1B 2 to 8 9A 9B).
# International 1 and 9 are each one waiting room signed A and B today, so one sign for both: which door is which is not known.
# Left out: 6A 6B 6C (a floor below, somewhere by 6 and 7, exact place not known) and the map's "10" (on no plan and no flight).
BY_HAND = dict(DPS=[
    # Domestic Terminal, from the east end round to the west side
    ('1A', -8.74525, 115.16511), ('1B', -8.74534, 115.16445), ('1C', -8.74534, 115.16381), ('2', -8.74536, 115.16316),
    ('3', -8.74539, 115.16253), ('4', -8.74504, 115.16158), ('5', -8.74453, 115.16157), ('6', -8.74399, 115.16155),
    # International Terminal, from the west end to the east
    ('1A/1B', -8.74502, 115.16589), ('2', -8.74498, 115.16642), ('3', -8.74495, 115.16706), ('4', -8.74492, 115.16776),
    ('5', -8.74490, 115.16842), ('6', -8.74487, 115.16905), ('7', -8.74485, 115.16970), ('8', -8.74481, 115.17042),
    ('9A/9B', -8.74478, 115.17104),
])
# slips of the pen in the map's own names
SPELL = {'Terminl': 'Terminal', 'Termnial': 'Terminal', 'Prenium': 'Premium', 'Flugsteig': 'Pier'}
# the map's long names, as the signs and tickets say them
SAY = [(r'^(Changi Airport|Heathrow|T1(?= [MS]))\s+', ''), (r'^Suvarnabhumi Airport Main Passenger Terminal$', 'Main Terminal'), (r'^Midfield Satellite Concourse 1$', 'Satellite 1'),
       (r'^Jewel Changi.*', 'Jewel'), (r'^(Istanbul Airport Terminal Building|Keflav[ií]k.*)$', 'Terminal'), (r'^Main Terminal Building$', 'Main Terminal'),
       (r'^(Kingsford.*International.*|Terminal 1 - International)$', 'Terminal 1'), (r'^(Terminal \d) - .*', r'\1'), (r'^T3IB$', 'Terminal 3'), (r'^VIA Terminal 1$', 'Terminal 1'), (r'^Terminal 3 \((arrivals|departures)\)$', 'Terminal 3'), (r'^Terminal 2A \(Main\)$', 'Terminal 2A'), (r'^[^A-Za-z]*$', ''), (r'^([A-Z])-(p)ier$', r'Pier \1'), (r'^(Terminal \d) Pier (.*)$', r'\1, Pier \2')]
NOT_PAX = re.compile(r'cargo|freight|aviation|private|\bvip\b|royal|airwing|emiri|fbo|jet\b|jetex|crew|staff|firstclass terminal|business aviation|first class terminal|AIRail', re.I)
NOT_LOUNGE = re.compile(r'departure|arrival|waiting|transit|tram|smoking|gate lounge|boarding|baggage|check-?in|shisha|nail|beauty|cocktail|^gate|cafe|café|coffee', re.I)
FOOD = {'restaurant', 'cafe', 'fast_food', 'food_court', 'bar', 'pub', 'ice_cream'}
NOT_SHOP = {'vacant', 'no', 'car', 'car_repair', 'travel_agency', 'wholesale', 'trade', 'storage_rental', 'laundry', 'rental', 'office', 'car_rental'}
K = 111320


def ask(code, fresh):
    f = KEEP / f'{code}.json'
    if f.exists() and not fresh:
        return json.loads(f.read_text())['elements']
    la, lo, r = AIRPORTS[code]
    a = f'(around:{r},{la},{lo})'
    q = f'''[out:json][timeout:120];
(nwr{a}["aeroway"~"^(terminal|gate|apron)$"];
nwr{a}["indoor"~"^(room|area|corridor)$"];
nwr{a}["amenity"~"^(toilets|lounge|restaurant|cafe|fast_food|food_court|bar|pub|ice_cream)$"];
nwr{a}["shop"];nwr{a}["lounge"];
nwr{a}["railway"~"^(station|halt|subway_entrance|tram_stop)$"];
nwr{a}["public_transport"="station"];
nwr{a}[~"^(security|airport|barrier|government|checkpoint|aeroway|office)$"~"security|passport|immigration|customs|border_control|checkpoint|check_in|baggage",i];
wr{a}["building"]["name"];
wr{a}["building"~"terminal|airport|transportation|concourse"];
)->.x;
node{a}["aeroway"="gate"]->.g;
way(around.g:25)["building"]->.b;
(.x;.b;);
out geom qt;'''
    for go in range(6):
        try:
            req = urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'airport-map-maker/1.0'})
            d = json.loads(urllib.request.urlopen(req, timeout=180).read())
            if d.get('remark'):
                raise RuntimeError(d['remark'])
            KEEP.mkdir(parents=True, exist_ok=True)
            f.write_text(json.dumps(d))
            time.sleep(20)  # one airport at a time, never in a hurry
            return d['elements']
        except Exception as e:  # noqa: BLE001  busy: wait longer each time
            print(code, 'busy, waiting:', str(e)[:90], flush=True)
            time.sleep(45 + 30 * go)
    raise SystemExit(f'{code}: the map service did not answer')


# --- shapes, in metres, y down the page like a screen
def area(r):
    return abs(sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(len(r)))) / 2


def inside(p, r):
    hit = False
    for i in range(len(r)):
        (x1, y1), (x2, y2) = r[i - 1], r[i]
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def edge(p, r):
    """metres from a point to an outline, 0 inside it"""
    if inside(p, r):
        return 0
    best = 1e9
    for i in range(len(r)):
        (x1, y1), (x2, y2) = r[i - 1], r[i]
        dx, dy = x2 - x1, y2 - y1
        t = max(0, min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / (dx * dx + dy * dy or 1)))
        best = min(best, math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy))
    return best


def centre(r):
    """a point that is really inside the shape, near its middle"""
    a = cx = cy = 0
    for i in range(len(r)):
        (x1, y1), (x2, y2) = r[i - 1], r[i]
        f = x1 * y2 - x2 * y1
        a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f
    m = (cx / (3 * a), cy / (3 * a)) if abs(a) > 1 else (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
    if inside(m, r):
        return m
    xs = sorted({(r[i - 1][0] + (m[1] - r[i - 1][1]) * (r[i][0] - r[i - 1][0]) / (r[i][1] - r[i - 1][1])) for i in range(len(r)) if (r[i - 1][1] > m[1]) != (r[i][1] > m[1])})
    spans = [(xs[i + 1] - xs[i], (xs[i] + xs[i + 1]) / 2) for i in range(0, len(xs) - 1, 2)]
    return (max(spans)[1], m[1]) if spans else r[0]


def thin(r, tol):
    """fewer corners, never further than `tol` metres from the real line"""
    def go(a):
        if len(a) < 3:
            return a
        (x1, y1), (x2, y2) = a[0], a[-1]
        n = math.hypot(x2 - x1, y2 - y1)
        far, at = 0, 0
        for i in range(1, len(a) - 1):
            d = abs((x2 - x1) * (y1 - a[i][1]) - (x1 - a[i][0]) * (y2 - y1)) / n if n else math.hypot(a[i][0] - x1, a[i][1] - y1)
            if d > far:
                far, at = d, i
        return go(a[:at + 1])[:-1] + go(a[at:]) if far > tol else [a[0], a[-1]]
    h = len(r) // 2
    return go(r[:h + 1])[:-1] + go(r[h:] + r[:1])[:-1]


def flat(r):
    """first corner, then the step to each next one: short numbers"""
    q = []
    for x, y in r:
        p = (round(x), round(y))
        if not q or p != q[-1]:
            q.append(p)
    out = [*q[0]]
    for i in range(1, len(q)):
        out += [q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]]
    return out


def join(ways):
    """the pieces of a big outline put end to end"""
    ways = [w[:] for w in ways if len(w) > 1]
    done = []
    while ways:
        r = ways.pop()
        moved = True
        while r[0] != r[-1] and moved:
            moved = False
            for i, w in enumerate(ways):
                if w[0] == r[-1]: r += w[1:]
                elif w[-1] == r[-1]: r += w[::-1][1:]
                else: continue
                ways.pop(i); moved = True
                break
        if len(r) > 3 and r[0] == r[-1]:
            done.append(r[:-1])
    return done


def levels(t):
    """ "0;1", "-5--3", "1-3" -> a list; [] when the map does not say"""
    out = []
    for part in re.split(r'[;,]', t.get('level', '')):
        part = part.strip()
        m = re.fullmatch(r'(-?\d+)-(-?\d+)', part)
        if m and 0 < int(m[2]) - int(m[1]) < 9:
            out += range(int(m[1]), int(m[2]) + 1)
        elif re.fullmatch(r'-?\d+(\.\d+)?', part):
            out.append(math.floor(float(part)))
    return sorted(set(out))


def name_of(t):
    n = t.get('name') or ''
    latin = lambda s: bool(re.search(r'[A-Za-z]{2}', s or ''))
    if t.get('name:en'):
        n = t['name:en']
    elif not latin(n):
        n = next((t[k] for k in ('brand:en', 'brand', 'alt_name', 'name:ja_rm', 'name:ja-Latn', 'name:th-Latn') if latin(t.get(k))), n)
    elif re.search(r'[\u0590-\u06ff\u0e00-\u0eff\u3000-\u9fff\uac00-\ud7af]', n):  # two scripts in one name: the one most signs carry
        n = re.sub(r'\s+', ' ', re.sub(r'[\u0590-\u06ff\u0e00-\u0eff\u3000-\u9fff\uac00-\ud7af（）()]+', ' ', n)).strip(' -/·')
    for a, b in SPELL.items():
        n = n.replace(a, b)
    return re.sub(r'\s+', ' ', n).strip()[:44]


def title_of(t):
    n = name_of(t)
    for a, b in SAY:
        n = re.sub(a, b, n)
    return n


def kind_of(t, n):
    a, shop = t.get('amenity', ''), t.get('shop', '')
    if t.get('access') in ('private', 'no') or t.get('disused') == 'yes' or re.search(r'\b(closed|vacant)\b', n, re.I):
        return None
    if a == 'toilets':
        return 'w'
    sec = ' '.join(t.get(k, '') for k in ('barrier', 'security', 'airport', 'aeroway', 'amenity'))
    if re.search(r'border_control|passport|immigration', sec) or re.search(r'\b(passport control|immigration)$', n, re.I):
        return 'i'
    if re.search(r'security_control|airport_security|checkpoint|\bsecurity\b', sec) and not re.search('post', n, re.I) or re.fullmatch(r'security( (control|check|north|south|area))?', n, re.I):
        return 's'
    if t.get('railway') in ('station', 'halt', 'subway_entrance') or t.get('public_transport') == 'station':
        return 't'
    lounge = a == 'lounge' or t.get('lounge') or t.get('room') == 'lounge' or re.search(r'\blounges?\b|\bclub aspire\b|\bclubrooms\b|\bsky club\b|\bsalon air france\b', n, re.I)
    if lounge and n and not NOT_LOUNGE.search(n) and not shop and a in ('', 'lounge'):
        return 'l'
    if a in FOOD or shop in ('coffee',):
        return 'f'
    if shop and shop not in NOT_SHOP:
        return 'p'
    return None


def tab_of(n):
    """ "Heathrow Terminal 5B" -> "Terminal 5", "D-pier" -> "Pier D" """
    m = re.search(r'\b(?:Terminal|T)\s?(\d[A-G]?)(?![\w])', n)
    if m:
        return 'Terminal ' + (m[1] if CODE == 'CDG' else re.sub(r'[A-Z]', '', m[1]))
    m = re.search(r'\b(Concourse|Pier|Satellite)\s([A-Z0-9])\b', n) or re.search(r'\b([A-Z])-(pier)\b', n)
    if m:
        return f'Pier {m[1]}' if m[2] == 'pier' else f'{m[1]} {m[2]}'
    return n


def floors_of(els, used):
    """what the signs call each floor, when enough places on the map say so ("level 1 is Floor 2" in Singapore)"""
    votes, below = collections.Counter(), 0
    for e in els:
        t = e.get('tags', {})
        lv = levels(t)
        if len(lv) != 1:
            continue
        say = t.get('level:ref') or t.get('addr:floor') or (re.match(r'#?([B0]?\d)', t.get('addr:unit', '')) or [''])[0].lstrip('#')
        if lv[0] >= 0 and re.fullmatch(r'0?\d', say):
            votes[int(say) - lv[0]] += 1
        if lv[0] < 0 and say == f'B{-lv[0]}':
            below += 1
    if not votes:
        return None
    off, n = votes.most_common(1)[0]
    if n < 3 or n < .75 * sum(votes.values()):
        return None
    return {str(l): str(l + off) if l >= 0 else f'B{-l}' for l in used if l >= 0 or below >= 2}


def build(code, els):
    global CODE
    CODE = code
    la, lo, _ = AIRPORTS[code]
    c = math.cos(math.radians(la))
    xy = lambda p: ((p['lon'] - lo) * K * c, (la - p['lat']) * K)

    def rings(e):
        if e['type'] == 'way':
            g = e.get('geometry') or []
            return [[xy(p) for p in g[:-1]]] if len(g) > 3 and g[0] == g[-1] else []
        return join([[xy(p) for p in m['geometry'] if p] for m in e.get('members', []) if m.get('role') in ('outer', '') and m.get('geometry')])

    def holes(e):
        return join([[xy(p) for p in m['geometry'] if p] for m in e.get('members', []) if m.get('role') == 'inner' and m.get('geometry')]) if e['type'] == 'relation' else []

    def spot(e):
        if e['type'] == 'node':
            return xy(e)
        r = rings(e)
        if r:
            return centre(max(r, key=area))
        g = [xy(p) for p in e.get('geometry') or []]
        return g[len(g) // 2] if g else None

    # 1. the buildings: every passenger terminal
    halls, away = [], []
    for e in els:
        t = e.get('tags', {})
        if t.get('aeroway') != 'terminal' or e['type'] == 'node':
            continue
        n = title_of(t)
        r = [x for x in rings(e) if area(x) > 60]
        if not r:
            continue
        shut = tab_of(n) in {x for k, x in CLOSED if k == code}
        if t.get('building') == 'construction' or t.get('construction') or NOT_PAX.search(n) or shut:
            away += r
        else:
            halls.append(dict(n=n, r=r, h=[x for x in holes(e) if area(x) > 60]))
    near = lambda p, hs: min(((min(edge(p, r) for r in h['r']), i) for i, h in enumerate(hs)), default=(1e9, -1))
    # gates
    gates = {}
    for e in els:
        t = e.get('tags', {})
        ref = re.sub(r'\s', '', t.get('ref') or '')
        if t.get('aeroway') == 'gate' and re.fullmatch(r"[A-Z]{0,3}\d{1,3}[A-Za-z]{0,2}([/;,-][A-Z]?\d{0,3}[A-Za-z]?){0,3}", ref) and spot(e):
            p = spot(e)
            if any(edge(p, r) < 15 for r in away) and near(p, halls)[0] > 15:
                continue
            gates.setdefault(ref.replace(';', '/').replace(',', '/'), []).append((p, levels(t)))
    found = [p for v in gates.values() for p, _ in v]
    for ref, lat, lon in BY_HAND.get(code, []):
        p = xy(dict(lat=lat, lon=lon))
        if not any(math.dist(p, q) < 30 for q in found):
            gates.setdefault(ref, []).append((p, []))
    # a building with gates that nobody marked as a terminal, and a shopping hall joined to one (Jewel in Singapore)
    named = [(e, spot(e), kind_of(e.get('tags', {}), name_of(e.get('tags', {})))) for e in els]
    shops = [p for e, p, k in named if p and k in ('f', 'p', 'l') and name_of(e['tags'])]
    for e in els:
        t = e.get('tags', {})
        if not t.get('building') or t.get('aeroway') or t['building'] in ('construction', 'roof', 'hangar', 'residential', 'industrial', 'warehouse', 'apartments', 'hotel', 'parking', 'house', 'train_station'):
            continue
        r = [x for x in rings(e) if area(x) > 60]
        if not r or any(area(x) > 400000 for x in r) or NOT_PAX.search(name_of(t)) or re.search(r'hotel|car park|parking', name_of(t), re.I):
            continue
        big = max(r, key=area)
        mid = centre(big)
        d = near(mid, halls)
        if d[0] == 0:
            continue
        lone = [g for v in gates.values() for g, _ in v if edge(g, big) < 12 and near(g, halls)[0] > 12]
        touch = min((near(p, halls)[0] for p in big), default=1e9)
        if len(lone) >= 1 and (len(lone) >= 2 or touch < 40) or t.get('name') and touch < 60 and sum(inside(p, big) for p in shops) >= 8:
            halls.append(dict(n=title_of(t) if sum(inside(p, big) for p in shops) >= 8 or tab_of(name_of(t)) != name_of(t) else '', r=r, h=[]))
    # an empty shed nobody boards from or eats in is not worth drawing
    busy = lambda h: any(edge(g, r) < 15 for r in h['r'] for v in gates.values() for g, _ in v) or any(inside(p, r) for r in h['r'] for p in shops)
    touching = lambda h: any(near(p, [x for x in halls if x is not h and x['n']])[0] < 8 for r in h['r'] for p in r)
    halls = [h for h in halls if busy(h) or (h['n'] and re.search(r'terminal|pier|concourse|satellite', h['n'], re.I)) or touching(h)]
    titled = [h for h in halls if h['n']]

    def hall_of(p, far=140):
        inn = [h for h in titled if any(inside(p, r) for r in h['r'])]
        if inn:  # the smallest building that holds it
            return min(inn, key=lambda h: sum(map(area, h['r'])))['n']
        d, i = near(p, titled)
        return titled[i]['n'] if d < far else ''

    names, tabs = [], []
    def idx(n):
        if n not in names:
            names.append(n)
        return names.index(n)
    # 2. rooms and places, only inside those buildings
    rooms, places = [], []
    for e, p, k in named:
        t = e.get('tags', {})
        if not p or t.get('aeroway') in ('gate', 'terminal', 'apron') or t.get('building') and not t.get('indoor') and not k:
            continue
        d = near(p, halls)[0]
        n, lv = name_of(t), levels(t)
        if k == 't':
            if d < 150 and n and t.get('railway') != 'subway_entrance':
                n = re.sub(r'^(MRT|Gare|Station)\s', lambda m: m[0], n)
                if not any(q[0] == 't' and q[1] == n and math.dist(q[2], p) < 250 for q in places):
                    places.append(['t', n, p, lv])
            continue
        if d > 12:
            continue
        r = rings(e)
        if r and (t.get('indoor') in ('room', 'area') or k) and 6 < area(r[0]) < 30000:
            if k or (t.get('indoor') == 'room' and area(r[0]) > 25 and lv):
                rooms.append((k or '', r[0], lv))
        if k and (n or k in 'wis'):
            twin = next((q for q in places if q[0] == k and q[1].lower() == n.lower() and math.dist(q[2], p) < (12 if k == 'w' else 35) and (not q[3] or not lv or set(q[3]) & set(lv))), None)
            if twin:
                twin[3] = twin[3] or lv
            else:
                places.append([k, n, p, lv])
    # 3. the stands planes park on, only the ones beside a building
    aprons = []
    for e in els:
        if e.get('tags', {}).get('aeroway') == 'apron':
            for r in rings(e):
                if 300 < area(r) < 600000 and min(near(p, halls)[0] for p in r) < 60:
                    aprons.append(thin(r, 6))
    aprons = sorted(aprons, key=area, reverse=True)[:90]

    out_g = []
    for ref, at in gates.items():
        # the same number twice close together is one gate; far apart both stay
        kept = []
        for p, lv in at:
            if not any(math.dist(p, q) < 60 for q, _ in kept):
                kept.append((p, lv))
        for p, lv in kept:
            if near(p, halls)[0] < 90:
                out_g.append([ref, round(p[0]), round(p[1]), idx(hall_of(p)), lv])
    out_g.sort(key=lambda g: (re.sub(r'\d.*', '', g[0]), int((re.search(r'\d+', g[0]) or [0])[0]), g[0]))
    out_p = [[k, n, round(p[0]), round(p[1]), idx(hall_of(p)), lv] for k, n, p, lv in sorted(places, key=lambda q: (q[0], q[1]))]
    trim = lambda rows: [r[:-1] if not r[-1] else r for r in rows]
    # 4. tabs: the parts people know by name, where there is something to see
    count = collections.Counter(tab_of(names[r[3]]) for r in out_g) + collections.Counter(tab_of(names[r[4]]) for r in out_p)
    for h in titled:
        tb = tab_of(h['n'])
        # the satellites in Paris are part of Terminal 1, which has its own button
        if count[tb] >= 4 and tb not in tabs and not re.fullmatch(r'Satellite [A-Z]', tb):
            tabs.append(tb)
    tabs.sort(key=lambda s: (not s.startswith('Terminal'), s))
    used = sorted({l for _, _, _, lv in places for l in lv} | {l for g in out_g for l in g[4]})
    m = dict(v=1, code=code, made=date.today().isoformat(), at=[la, lo])
    fl = floors_of(els, used)
    if fl:
        m['floors'] = fl
    if code in LINKS:
        m['link'] = LINKS[code]
    m['names'] = names
    m['tabs'] = [[tb, [i for i, n in enumerate(names) if tab_of(n) == tb]] for tb in tabs]
    m['h'] = [[h['n'] and idx(h['n']) if h['n'] else -1, *[flat(thin(r, 1)) for r in h['r'] + h['h']]] for h in halls]
    m['a'] = [flat(r) for r in aprons]
    m['g'] = trim(out_g)
    m['p'] = trim(out_p)
    tol = .8
    m['r'] = trim([[k, flat(thin(r, tol)), lv] for k, r, lv in rooms])
    m['r'] = [r for r in m['r'] if len(r[1]) >= 6]
    return m


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else OUT
    args = [a for a in args if a in AIRPORTS]
    out.mkdir(parents=True, exist_ok=True)
    f = out / 'index.json'
    index = json.loads(f.read_text())['airports'] if f.exists() else {}
    for code in args or AIRPORTS:
        m = build(code, ask(code, '--fresh' in sys.argv))
        n = collections.Counter(p[0] for p in m['p'])
        have = dict(gates=len(m['g']), food=n['f'], shops=n['p'], lounges=n['l'], toilets=n['w'], checks=n['i'] + n['s'], trains=n['t'], rooms=len(m['r']))
        body = json.dumps(m, ensure_ascii=False, separators=(',', ':'))
        poor = code in TOO_POOR or have['gates'] < 8 and have['food'] + have['shops'] < 10
        print(code, f'{len(body.encode()) / 1000:.0f} kB', have, 'floors', m.get('floors'), 'tabs', [t for t, _ in m['tabs']], 'names', m['names'], 'LEFT OUT' if poor else '', flush=True)
        if poor:
            index.pop(code, None)
            (out / f'{code}.json').unlink(missing_ok=True)
            continue
        (out / f'{code}.json').write_text(body, encoding='utf-8')
        index[code] = have
    f.write_text(json.dumps(dict(v=1, source='© OpenStreetMap contributors', airports={k: index[k] for k in AIRPORTS if k in index}), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    main()
