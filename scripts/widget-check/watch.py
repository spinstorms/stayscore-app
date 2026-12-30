#!/usr/bin/env python3
"""
StayOdds watch check (Wear OS): every page (top and scrolled), every inner page and every tile of the real watch app on an emulator,
on the small and the large screen, with normal and with the largest text, and with ordinary, longest and no data.

  python3 scripts/widget-check/watch.py --out DIR                        everything, small screen, largest text
  python3 scripts/widget-check/watch.py --screens small,small-normal,large --cases usual,long,none
  python3 scripts/widget-check/watch.py --only tiles
  python3 scripts/widget-check/watch.py --cases far,boat                 six months away; a boat in the place of a flight
  python3 scripts/widget-check/watch.py --langs de,fr,es,it,pt-BR,in,ja,ko,zh-CN,ar,fa      each language StayOdds speaks

Needs the debug watch app on an emulator (--port, default 5584). Its data is replaced by the made-up trip below and put back after.
One sheet a case and screen, round as the watch shows it, so a letter cut by the edge is seen.
"""
import argparse, io, json, os, re, subprocess, sys, time, html, datetime as D
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageChops, ImageDraw, ImageStat
ap = argparse.ArgumentParser(); ap.add_argument('--port', default='5584'); ap.add_argument('--out', default='/tmp/watch-check'); ap.add_argument('--screens', default='small'); ap.add_argument('--cases', default='usual,long'); ap.add_argument('--langs', default='', help='de,fr,ar...: StayOdds in each of these languages'); ap.add_argument('--only', default='pages,inner,tiles')
ap.add_argument('--file', default='', help='for --cases file: the data the phone app really sent, as saved JSON'); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True); P = 'com.stayodds.app'
ADB = os.path.expanduser('~/Library/Android/sdk/platform-tools/adb')
def adb(*a): return subprocess.run([ADB, '-s', 'emulator-' + A.port, *a], capture_output=True).stdout
def sh(c): return adb('shell', c).decode(errors='replace').strip()
SCREENS = {'small': (384, 1.24), 'small-normal': (384, 1.0), 'large': (454, 1.0), 'large-big': (454, 1.24)}
TILES = ['Trip', 'Stay', 'Flight', 'NearYou', 'Weather', 'Taxi', 'Compare']

def data(kind):
    now = int(time.time() * 1000); H = 3600000; day = lambda n: (D.date.today() + D.timedelta(n)); iso = lambda n: day(n).isoformat(); lab = lambda n: f'{day(n).day} {day(n):%b}'
    if kind == 'file': return json.load(open(A.file))
    if kind == 'none': return {'updatedAt': now, 'shortlist': [], 'legs': [], 'nearby': []}
    L = kind == 'long'
    a = dict(id='capella-bangkok', name='Landmar Costa Los Gigantes Family Resort' if L else 'Capella Bangkok', location='Santiago del Teide, Tenerife' if L else 'Bangkok', country='United Arab Emirates' if L else 'Thailand', stayOdds=97, guestScore=98, criticScore=95, gapLabel='Guests +3', awardLabel='3 MICHELIN Keys', deepLink='stayodds://hotel/capella-bangkok', regionKey='thailand', logoKey='logo_conrad' if L else 'logo_capella', lat=13.71, lng=100.51)
    b = dict(id='four-seasons-koh-samui', name='The Oberoi Vindhyavilas Wildlife Resort' if L else 'Four Seasons Resort Koh Samui', location='Koh Samui', country='Thailand', stayOdds=94, guestScore=95, criticScore=93, deepLink='stayodds://hotel/x', regionKey='thailand', logoKey='logo_the_peninsula' if L else 'logo_four_seasons', lat=9.58, lng=99.99)
    if kind == 'real':  # true scores and the hotels' own photos: the only set for store and press pictures (28 Dec 2026)
        pic = lambda i: dict(id=i, imageKey='h_' + i.replace('-', '_'), photoUrl=f'https://stayodds.com/assets/thumbs/{i}.webp', deepLink='stayodds://hotel/' + i)
        a = dict(a, **pic('vana-belle-a-luxury-collection-resort'), name='Vana Belle', location='Koh Samui', stayOdds=97, guestScore=97, criticScore=None, gapLabel=None, awardLabel=None, logoKey='logo_the_luxury_collection', lat=9.507379, lng=100.055669)
        b = dict(b, **pic('kimpton-kitalay-samui'), name='Kimpton Kitalay Samui', stayOdds=89, guestScore=94, criticScore=None, awardLabel='1 MICHELIN Key', logoKey='logo_kimpton', lat=9.573684, lng=100.079412)
    # the Thai address on the taxi card is Capella Bangkok's own, so the pictures show Capella with it, at its true score
    c = dict(a, **pic('capella-bangkok'), name='Capella Bangkok', location='Bangkok', stayOdds=92, logoKey='logo_capella', awardLabel='3 MICHELIN Keys') if kind == 'real' else a
    leg = dict(id='l1', flightCode='TG 917', route='LHR → BKK', duration='11h 25m', departureEpochMs=now + 3 * H, arrivalEpochMs=now + 14 * H, mode='flight', departTime='21:35', dateLabel='Today', seat='2A', terminal='2', arriveLocal='15:00 +1d', arrivePlace='Bangkok', fromCode='LHR', toCode='BKK', airlineLogoKey='airline_tg')
    fb = dict(id='x', flightCode='TG 917', airlineLogoKey='airline_tg', fromCode='LHR', toCode='BKK', fromCity='Rio de Janeiro' if L else 'London', toCity='Ho Chi Minh City' if L else 'Bangkok', departTime='21:35', arriveTime='15:00', departEpochMs=now - 4 * H, arriveEpochMs=now + 7 * H, terminal='2', gate='C24', seat='11A', liveKnown=True, delayMinutes=50 if L else 0, homeTz='Europe/London', homeName='UK', hotelName=a['name'], hotelLogoKey=a['logoKey'], stayOdds=a['stayOdds'], regionKey='thailand', plane=dict(over='the United Arab Emirates' if L else 'India', altM=11900, kmh=905, left=2900, at=now - 120000))
    if kind == 'boat': fb.update(mode='boat', flightCode='Boat', airlineLogoKey=None, fromCode='KOH SAMUI', toCode='KOH PHANGAN', fromCity='Koh Samui', toCity='Koh Phangan', gate=None, seat=None, terminal=None, liveKnown=None, plane=None); fb = {k: v for k, v in fb.items() if v is not None}
    stops = [dict(a, nights=3, checkInLabel=lab(1), checkInISO=iso(1)), dict(b, nights=4, checkInLabel=lab(4), checkInISO=iso(4))]
    trip = dict(id='sample', name='Honeymoon in the Maldives, Sri Lanka and the United Arab Emirates' if L else 'Thailand', daysUntil=194 if kind == 'far' else 1, isUrgent=kind != 'far', stopCount=2, deepLink='stayodds://trips', tripScore=93 if kind == 'real' else 95, regionKey='thailand', stops=stops)
    if kind == 'far':  # six months away: months, never 194 days
        for i, x in enumerate(stops): x.update(checkInLabel=lab(194 + 3 * i), checkInISO=iso(194 + 3 * i))
        for x in (leg, fb):
            for k in list(x):
                if k.endswith('EpochMs') and isinstance(x[k], int): x[k] += 194 * 24 * H
    return {'updatedAt': now, 'upcomingTrip': trip, 'trips': [trip], 'shortlist': [a, b] + ([c] if kind == 'real' else []), 'nearby': [a, b], 'legs': [leg], 'flights': [leg], 'flightBoard': fb,
            'compare': {'a': a, 'b': b, 'closest': dict(id=b['id'], label='Closest to the airport', detail='2.1 mi') if kind == 'real' else dict(id=a['id'], label='Closest to the airport', detail='6.9 mi')},
            'tripWeather': dict(tripName=trip['name'], stops=[dict(id=a['id'], place=a['location'], hotel=a['name'], regionKey='thailand', dates=f'{day(0):%a} {day(0).day} to {day(3):%a} {lab(3)}', checkIn=iso(0), checkOut=iso(3), days=[dict(date=iso(0), hi=33, lo=26, code=1, rain=10), dict(date=iso(1), hi=34, lo=27, code=95, rain=90), dict(date=iso(2), hi=32, lo=26, code=61, rain=70)])]),
            'windowSeat': dict(flight='JL 114', title='Auf der rechten Seite sitzen' if L else 'Sit on the left', short='Rechts' if L else 'Left', see=[dict(kind='sight', name='Mount Fuji', time='15:52 HND')], arrMs=now + 72 * H),
            'passport': dict(year=day(0).year, flights=14, flown=11, miles=41260, hours=92, airports=9, laps=1.7, route=['LHR', 'BKK', 'DPS', 'SIN', 'MLE', 'LHR']),
            'priceWatch': dict(hotelId=b['id'], hotelName=b['name'], checkIn=iso(20), checkOut=iso(24), symbol='£', total=7349, startTotal=7713, dropFrom=7713, booked=False),
            'packing': dict(tripId='sample', tripName=trip['name'], done=9, total=16, inDays=1, start=iso(1)),
            'watchExtras': dict(currentId=c['id'], stays=[dict(hotelId=c['id'], lang='th', localName='คาเพลลา กรุงเทพฯ', localAddress='300/2 ถนนเจริญกรุง แขวงยานนาวา เขตสาทร กรุงเทพฯ', head='กรุณาไปส่งที่', translated=False, timeZone='Asia/Bangkok')])}
PREF = f'shared_prefs/stayodds_wear.xml'
was = adb('shell', f'run-as {P} cat {PREF}')
def write(raw):
    f = f'{A.out}/prefs.xml'; open(f, 'wb').write(raw); sh('am force-stop ' + P); adb('push', f, '/data/local/tmp/ww.xml'); sh(f'run-as {P} cp /data/local/tmp/ww.xml {PREF}; rm /data/local/tmp/ww.xml')
def put(kind):
    x = html.escape(json.dumps(data(kind), ensure_ascii=False), quote=True); t = was.decode(); new = f'<string name="snapshot_v1">{x}</string>'
    write((re.sub(r'<string name="snapshot_v1">.*?</string>', lambda m: new, t, flags=re.S) if 'snapshot_v1' in t else f"<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>{new}</map>").encode())
def shot(n):
    im = Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p'))).convert('RGB')
    if n: os.makedirs(A.out + '/raw', exist_ok=True); im.save(f"{A.out}/raw/{re.sub(r'[^A-Za-z0-9]+', '-', n)}-{im.size[0]}.png")  # untouched, square: the ones for Google Play, which refuses masked pictures
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).ellipse((0, 0, *im.size), fill=255); o = Image.new('RGB', im.size, (120, 120, 120)); o.paste(im, (0, 0), m); return n, o
def swipe(px): sh(f'input swipe {px // 2} {int(px * .72)} {px // 2} {int(px * .3)} 500')
def sheet(name, shots):
    if not shots: return
    w = max(i.width for _, i in shots); c = 6; o = Image.new('RGB', (c * (w + 8), -(-len(shots) // c) * (w + 26)), (120, 120, 120)); d = ImageDraw.Draw(o)
    for k, (n, i) in enumerate(shots): x, y = k % c * (w + 8), k // c * (w + 26); d.text((x + 6, y + 4), n, fill='white', font_size=16); o.paste(i, (x, y + 24))
    o.save(f'{A.out}/{name}.png'); print(f'{A.out}/{name}.png', len(shots))
size, font = sh('wm size').split()[-1], sh('settings get system font_scale')
try:
    sh('dumpsys battery unplug; svc power stayon true; settings put system screen_off_timeout 1800000; input keyevent WAKEUP'); sh(f'pm grant {P} android.permission.POST_NOTIFICATIONS')
    for sc in A.screens.split(','):
        px, fs = SCREENS[sc]; sh(f'wm size {px}x{px}; settings put system font_scale {fs}'); time.sleep(2)
        for lang, kind in [(l, k) for l in A.langs.split(',') for k in A.cases.split(',')]:
            if A.langs: sh(f'cmd locale set-app-locales {P} --user 0 --locales {lang}')
            put(kind); out = []; tag = (lang + '-' if lang else '') + kind
            go = lambda page: sh(f'am start -n {P}/.wear.MainActivity --es page "{page}"')
            if 'pages' in A.only:
                for p in ['flights', 'trips', 'taxi', 'bedside', 'nearby', 'shortlist', 'compare']: go(p); time.sleep(2.2 if out else 4); out.append(shot(p))
            if 'inner' in A.only and kind != 'none':
                for p in ['go:trip/sample', 'go:stop/sample/0', 'hotel:capella-bangkok', 'weather', 'go:compareboth', 'go:taxipick']:
                    go(p); time.sleep(2.6); out.append(shot(p))
                    for i in range(2): swipe(px); time.sleep(1.4); out.append(shot(f'{p} +{i + 1}'))
            sheet(f'{tag}-{sc}-pages', out); out = []
            if 'tiles' in A.only:
                sh('input keyevent HOME'); time.sleep(2); face = shot('')[1]
                for t in TILES:
                    r = sh(f'am broadcast -a com.google.android.wearable.app.DEBUG_SURFACE --es operation add-tile --ecn component {P}/.wear.{t}TileService'); m = re.search(r'Index=\[?(\d+)', r)
                    sh(f'am broadcast -a com.google.android.wearable.app.DEBUG_SYSUI --es operation show-tile --ei index {m[1] if m else 0}'); time.sleep(3)
                    for _ in range(4):  # still the watch face: ask for the tile again
                        if ImageStat.Stat(ImageChops.difference(shot(t)[1], face)).rms[0] > 12: break
                        sh(f'am broadcast -a com.google.android.wearable.app.DEBUG_SYSUI --es operation show-tile --ei index {m[1] if m else 0}'); time.sleep(3)
                    out.append(shot('tile ' + t))
                sheet(f'{tag}-{sc}-tiles', out)
finally:
    sh('dumpsys battery reset')
    if A.langs: sh(f'cmd locale set-app-locales {P} --user 0 --locales ""')
    sh(f'wm size {size}; settings put system font_scale {font}'); write(was) if was else None
