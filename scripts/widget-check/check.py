#!/usr/bin/env python3
"""
StayOdds widget check (Android): the real Home Screen widgets, drawn by the real app on an emulator at every size, with
a list of every text that is cut, shortened, squeezed small or off the edge, and a picture of each sheet.

  python3 scripts/widget-check/check.py build                       put the test page into the debug app and install it
  python3 scripts/widget-check/check.py                             the Next flight widget, every kind of journey
  python3 scripts/widget-check/check.py --widgets all               every widget, with the data already on the phone
  python3 scripts/widget-check/check.py --widgets FlightBoard --cases boat,car --font 1.3
  python3 scripts/widget-check/check.py --widgets WindowSeat --cases sight,sunset,night
  python3 scripts/widget-check/check.py --widgets My --cases blocks,cards,list,light,colour,map
  python3 scripts/widget-check/check.py --widgets NearMe --cases long      the longest hotel names: does each logo still show?
  python3 scripts/widget-check/check.py --widgets all --cases newcomer     every widget for somebody with no trip yet
  python3 scripts/widget-check/check.py --push                      a position update by push, app closed, then the picture

The test page (WidgetSheet.kt) goes into android/app/src/debug, which git ignores and prebuild wipes, so it can never be in
a store build. Only an emulator is ever used (--port, default 5580): its widget data is replaced by the test journeys.
Pictures: --out (default /tmp/widget-check).
"""
import argparse, html, json, os, re, shutil, subprocess, sys, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); HERE = os.path.dirname(os.path.abspath(__file__))
ADB = os.path.expanduser('~/Library/Android/sdk/platform-tools/adb'); P = 'com.stayodds.app'; PREF = 'stayodds_widget_prefs'; KEY = 'stayodds_widget_snapshot_v1'
SIZES = '110x90,110x110,163x168,210x200,250x120,290x140,340x168,380x200,340x300'
ap = argparse.ArgumentParser(); ap.add_argument('do', nargs='?', default='run', choices=['run', 'build', 'data']); ap.add_argument('--widgets', default='NextLeg'); ap.add_argument('--cases', default='all')
ap.add_argument('--sizes', default=SIZES); ap.add_argument('--font', type=float, default=1.0); ap.add_argument('--port', default='5580'); ap.add_argument('--out', default='/tmp/widget-check'); ap.add_argument('--push', action='store_true'); ap.add_argument('--ref', help='build: draw the widgets as they were in this commit (for before and after pictures)')
A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
def adb(*a, **k): return subprocess.run([ADB, '-s', 'emulator-' + A.port, *a], capture_output=True, **k)
def sh(c): return adb('shell', c).stdout.decode(errors='replace').strip()

def build():
    # the widgets as they are now, not as they were at the last prebuild
    if A.ref:
        old = f'{A.out}/ref'; shutil.rmtree(old, ignore_errors=True); os.makedirs(old)
        subprocess.run(f'git -C "{ROOT}" archive {A.ref} targets/android-widgets | tar -x -C "{old}"', shell=True, check=True)
    src = f'{old if A.ref else ROOT}/targets/android-widgets'; main = f'{ROOT}/android/app/src/main'
    for f in os.listdir(src):
        if f.endswith('.kt'): shutil.copy(f'{src}/{f}', f'{main}/java/com/stayodds/app/widgets/')
    shutil.copytree(f'{src}/res', f'{main}/res', dirs_exist_ok=True)
    d = f'{ROOT}/android/app/src/debug'; os.makedirs(f'{d}/java/com/stayodds/app', exist_ok=True); shutil.copy(f'{HERE}/WidgetSheet.kt', f'{d}/java/com/stayodds/app/')
    m = f'{d}/AndroidManifest.xml'; s = open(m).read()
    if 'WidgetSheet' not in s:
        s = s.replace('    <application', '    <uses-permission android:name="android.permission.BIND_APPWIDGET" tools:ignore="ProtectedPermissions"/>\n    <application', 1)
        s = s.replace(' />\n</manifest>', '><activity android:name="com.stayodds.app.WidgetSheet" android:exported="true" android:theme="@android:style/Theme.Material.NoActionBar"/></application>\n</manifest>', 1)
        assert 'WidgetSheet' in s, 'debug manifest has changed shape'; open(m, 'w').write(s)
    env = dict(os.environ, JAVA_HOME='/Applications/Android Studio.app/Contents/jbr/Contents/Home', ANDROID_HOME=os.path.expanduser('~/Library/Android/sdk'))
    r = subprocess.run(['./gradlew', ':app:assembleDebug', '-PreactNativeArchitectures=arm64-v8a', '--console=plain', '-q'], cwd=f'{ROOT}/android', env=env, capture_output=True, text=True)
    if r.returncode: sys.exit('\n'.join(l for l in (r.stdout + r.stderr).split('\n') if l.startswith('e:') or 'error:' in l)[:3000] or r.stderr[-2000:])
    print(adb('install', '-r', '-d', f'{ROOT}/android/app/build/outputs/apk/debug/app-debug.apk').stdout.decode().strip().split('\n')[-1])

def cases(n):
    M = 60000; H = 60 * M; clock = lambda t: time.strftime('%H:%M', time.gmtime(t / 1000))
    def j(**k):
        x = dict(id='x', flightCode='QF 1', airlineLogoKey='airline_qf', fromCode='SYD', toCode='SIN', fromCity='Sydney', toCity='Singapore', departEpochMs=n - 3 * H, arriveEpochMs=n + 5 * H, terminal='1', gate='24', seat='14A', delayMinutes=0,
                 liveKnown=True, hotelName='Raffles Singapore', hotelLogoKey='logo_raffles', stayOdds=92, imageKey='h_raffles-singapore', regionKey='singapore', homeTz='Europe/London', homeName='UK', deepLink='stayodds://my-trips'); x.update(k)
        x.setdefault('departTime', clock(x['departEpochMs'])); x.setdefault('arriveTime', clock(x['arriveEpochMs'])); return {a: v for a, v in x.items() if v is not None}
    land = dict(airlineLogoKey=None, gate=None, terminal=None, seat=None, homeTz=None, homeName=None, liveKnown=None, imageKey=None)
    return {
        'air': j(arriveTerminal='T1'),
        'plane': j(plane=dict(over='Indonesia', altM=11900, kmh=905, left=2900, at=n - 2 * M)),
        'landed': j(departEpochMs=n - 8 * H, arriveEpochMs=n - 40 * M, baggage='7', arriveTerminal='T1'),
        'days': j(flightCode='BR 68', airlineLogoKey='airline_br', fromCode='LHR', toCode='BKK', toCity='Bangkok', departEpochMs=n + 18 * 24 * H, arriveEpochMs=n + 18 * 24 * H + 12 * H, liveKnown=None, gate=None, regionKey='thailand', imageKey=None, hotelName='Moxy Bangkok Ratchaprasong', hotelLogoKey='logo_moxy', stayOdds=96),
        'late': j(departEpochMs=n + 2 * H, arriveEpochMs=n + 10 * H, delayMinutes=50, departWas='10:10', arriveWas='18:10', terminal='4 North'),
        'nohotel': j(flightCode='QF 2', fromCode='LHR', toCode='SIN', fromCity='London', departEpochMs=n + 2 * H, arriveEpochMs=n + 16 * H, terminal='3', gate='B42', seat='24A', hotelName=None, hotelLogoKey=None, stayOdds=None),
        'boat': j(mode='boat', flightCode='Boat', fromCode='KOH SAMUI', toCode='KOH PHANGAN', toCity='Koh Phangan', departEpochMs=n - 20 * M, arriveEpochMs=n + 40 * M, arriveUnknown=True, arriveTime=None, hotelName='Anantara Rasananda', hotelLogoKey='logo_anantara', stayOdds=93, regionKey='thailand', **land),
        'car': j(mode='transfer', flightCode='Private Car', fromCode='UBUD', toCode='NUSA DUA', toCity='Nusa Dua', departEpochMs=n + 90 * M, arriveEpochMs=n + 170 * M, hotelName='The St. Regis Bali Resort', hotelLogoKey='logo_st_regis', stayOdds=91, regionKey='bali', **land),
        'train': j(mode='train', flightCode='Eurostar 9014', fromCode='LONDON', toCode='PARIS', toCity='Paris', departEpochMs=n - 40 * M, arriveEpochMs=n + 100 * M, hotelName='Le Bristol Paris', hotelLogoKey=None, stayOdds=94, regionKey='france', **dict(land, seat='11 / 42')),
        'seaplane': j(mode='seaplane', flightCode='Seaplane', fromCode='MLE', toCode='NORTH ARI ATOLL', toCity='North Ari Atoll', departEpochMs=n + 3 * 24 * H, arriveEpochMs=n + 3 * 24 * H + H, arriveUnknown=True, arriveTime=None, hotelName='W Maldives', hotelLogoKey='logo_w', stayOdds=94, regionKey='maldives', **land),
    }

def extras(n, was):
    """the widgets whose data a fresh phone does not have: a window seat with a flight, and every look of "Make your own" """
    seat = lambda kind, title, see, **k: dict(windowSeat=dict(dict(flight='JL 114', carrier='JL114', date='2030-01-01', airlineLogoKey='airline_jl', side='left', title=title, short='Left', arrow='arrow.left', regionKey='japan', seat='Window seats are A.', arrMs=n + 9e7, see=see, **{'from': 'ITM', 'to': 'HND'}), **k))
    sight = lambda kind, name, t: dict(kind=kind, name=name, time=t)
    hot = [h for h in was.get('shortlist', [])][:5] or [dict(name='Raffles Singapore', stayOdds=92, location='Singapore', imageKey='h_raffles-singapore', regionKey='singapore')]
    row = [dict(title=h['name'], detail=h.get('location'), value=f"{h['stayOdds']}%", imageKey=h.get('imageKey'), regionKey=h.get('regionKey'), logoKey=h.get('logoKey')) for h in hot]
    tiles = [dict(label='Weather', value='31° / 24°', symbol='sun.max.fill'), dict(label='Packing', value='3 of 24', symbol='suitcase.fill'), dict(label='Flight', value='BR 68 · 21:20', symbol='airplane')]
    mine = lambda name, **k: dict(customWidgets=[dict(dict(id='t', name=name, title=name, accent='coral', look='photo', tiles=[], deepLink='stayodds://', imageKey=hot[0].get('imageKey'), regionKey=hot[0].get('regionKey'), logoKey=hot[0].get('logoKey')), **k)])
    hero = dict(label='Trip starts', value='in 18 days', detail='London to Bangkok', countdownMs=n + 18 * 864e5)
    pin = [dict(name=h['name'], lat=9.55 + i * .03, lng=100.02 + i * .03, score=h['stayOdds'], logoKey=h.get('logoKey')) for i, h in enumerate(hot[:3])]
    return {
        'sight': seat('sight', 'Sit on the left', [sight('sight', 'Mount Fuji', '15:52 HND'), sight('sunset', 'Sunset', '16:48 HND')]),
        'sunset': seat('sunset', 'Auf der rechten Seite sitzen', [sight('sunset', 'Sonnenuntergang', '18:20 über Turkmenistan')], flight='LH 1914', airlineLogoKey='airline_lh', regionKey='germany', seat='Fensterplätze sind A und K.'),
        'night': seat('night', 'Dark all the way', [sight('night', 'Either side is fine', '')], airlineLogoKey='airline_ey', flight='EY 12', regionKey='united-arab-emirates', seat=None),
        'blocks': mine('Grand Asia and Maldives', subtitle='5 hotels · 16 nights', hero=hero, tiles=tiles),
        'cards': mine('My favourite hotels', hero=hero, tiles=tiles[:1], rows=row, rowStyle='cards'),
        'list': mine('My favourite hotels', hero=hero, tiles=tiles, rows=row, rowStyle='list'),
        'light': mine('Weather in Koh Samui', look='light', hero=dict(label='Weather', value='31°', detail='Dry, 26° at night'), tiles=tiles[1:]),
        'colour': mine('Price of Capella Bangkok', look='colour', accent='sea', hero=dict(label='Price', value='£3,321', detail='10 to 13 Jul'), tiles=tiles[:2]),
        'map': mine('Hotels in Koh Samui', look='map', hero=None, tiles=[], pins=pin),
        # somebody new, with no trip or flight yet: no widget may invent one ("5 stops planned", found on the finished 1.8.1)
        'newcomer': dict({k: None for k in ('upcomingTrip', 'flightBoard', 'tripWeather', 'passport', 'windowSeat', 'priceWatch', 'packing')}, trips=[], legs=[], flights=[], customWidgets=[]),
    }

LONG = [('The Sira, a Luxury Collection Resort & Spa, Lombok', 'logo_the_luxury_collection'), ('InterContinental Phu Quoc Long Beach Resort', 'logo_intercontinental'), ('Four Seasons Resort Maldives at Landaa Giraavaru', 'logo_four_seasons'),
        ('Mandarin Oriental Hyde Park, London', 'logo_mandarin_oriental'), ('Rissai Valley, a Ritz-Carlton Reserve', 'logo_ritz_carlton_reserve'), ('JW Marriott Khao Lak Resort Suites', 'logo_jw_marriott')]
def longer(was):
    """every hotel on the widgets given one of the longest names we have, with its brand's logo: does the logo still show?"""
    seen = {}
    def walk(x):
        if isinstance(x, list): return [walk(v) for v in x]
        if not isinstance(x, dict): return x
        x = {k: walk(v) for k, v in x.items()}
        for name, logo in (('name', 'logoKey'), ('hotelName', 'hotelLogoKey'), ('hotelName', 'logoKey'), ('hotel', 'logoKey'), ('title', 'logoKey')):
            if isinstance(x.get(name), str) and logo in x: x[name], x[logo] = LONG[seen.setdefault(x[name], len(seen)) % len(LONG)]
        return x
    return walk(was)

def same(was, b):
    """the same journey in the older list of flights too, so an old version and a new one are compared on one flight"""
    out = dict(was, flightBoard=b)
    for k in ('flights', 'legs'):
        if out.get(k) and b.get('mode') is None and b['fromCode'] == 'SYD':
            out[k] = [dict(out[k][0], departureEpochMs=b['departEpochMs'], arrivalEpochMs=b['arriveEpochMs'], departTime=b['departTime'], arriveLocal=b['arriveTime'])] + out[k][1:]
    return out
def read():
    m = re.search(rf'name="{KEY}">(.*?)</string>', adb('shell', f'run-as {P} cat shared_prefs/{PREF}.xml').stdout.decode(), re.S)
    return json.loads(html.unescape(m[1])) if m else {}
def write(snap):
    x = json.dumps(snap).replace('&', '&amp;').replace('<', '&lt;').replace('"', '&quot;'); f = f'{A.out}/prefs.xml'
    open(f, 'w').write(f'<?xml version="1.0" encoding="utf-8" standalone="yes" ?>\n<map><string name="{KEY}">{x}</string></map>'); sh('am force-stop ' + P)
    adb('push', f, '/data/local/tmp/wp.xml'); sh(f'run-as {P} cp /data/local/tmp/wp.xml shared_prefs/{PREF}.xml; rm /data/local/tmp/wp.xml')
def sheet(classes, out):
    sh('am force-stop ' + P); sh(f'run-as {P} rm -f cache/sheet.png cache/sheet.txt; appwidget grantbind --package {P} --user 0')
    sh(f'am start -n {P}/com.stayodds.app.WidgetSheet --es cls "{classes}" --es sizes "{A.sizes}" --ei w 820')
    for _ in range(90):
        time.sleep(0.25); t = sh(f'run-as {P} cat cache/sheet.txt')
        if 'done' in t: break
    open(out, 'wb').write(adb('exec-out', 'run-as', P, 'cat', 'cache/sheet.png').stdout)
    bad = [l for l in t.split('\n') if ' | ' in l]; print(('✗ ' if bad else '✓ ') + os.path.basename(out)); [print('   ' + l.replace('WidgetProvider', '')) for l in bad]; return len(bad)

if A.do == 'build': build(); sys.exit()
was = read(); bad = 0
if A.do == 'data':   # the data and hotel photos on the emulator, for iphone.py
    n = int(sh('date +%s')) * 1000
    for k, v in cases(n).items(): json.dump(same(was, v), open(f'{A.out}/{k}.json', 'w'))
    for k, v in extras(n, was).items(): json.dump(dict(was, **v), open(f'{A.out}/{k}.json', 'w'))
    json.dump(longer(was), open(f'{A.out}/long.json', 'w'))
    os.makedirs(f'{A.out}/photos', exist_ok=True)
    for f in sh(f'run-as {P} ls files/widget-images').split(): open(f'{A.out}/photos/{f}', 'wb').write(adb('exec-out', 'run-as', P, 'cat', f'files/widget-images/{f}').stdout)
    sys.exit()
font = sh('settings get system font_scale')
kt = open(f'{ROOT}/targets/android-widgets/StayOddsAndroidWidgets.kt').read(); every = re.findall(r'^class (\w+)WidgetProvider', kt, re.M)
try:
    if A.font != 1: sh(f'settings put system font_scale {A.font}')
    n = int(sh('date +%s')) * 1000; C = cases(n); X = extras(n, was); X['asis'] = {}   # --cases asis: what the app itself saved
    if A.push:
        write(dict(was, flightBoard=C['air'])); b = C['air']
        d = dict(flightNumber='QF1', fromCode='SYD', toCode='SIN', departAtMs=b['departEpochMs'], arriveAtMs=b['arriveEpochMs'] + 25 * 60000, arriveTime='21:59', delayMinutes=25, liveKnown=1, phase='air', arriveNew='21:59',
                 plane=json.dumps(dict(over='the Philippines', altM=11900, kmh=905, left=2900, at=n)))
# the flight's card first (only a flight being followed gets pushes), then a real push to the app while it is closed, as it
        # comes through a plane's messaging Wi-Fi; then the picture
        import shlex
        cast = lambda c: sh(f'run-as {P} am broadcast --user 0 -f 32 {c}')
        kept = {f: adb('shell', f'run-as {P} cat shared_prefs/{f}.xml').stdout for f in ('stayodds_live_schedule', 'stayodds_live_flight')}
        def pref(name, raw): open(f'{A.out}/p.xml', 'wb').write(raw); adb('push', f'{A.out}/p.xml', '/data/local/tmp/p.xml'); sh(f'run-as {P} cp /data/local/tmp/p.xml shared_prefs/{name}.xml; rm /data/local/tmp/p.xml')
        ride = dict(flightCode='QF 1', flightNumber='QF1', flightDate=time.strftime('%Y-%m-%d', time.gmtime(b['departEpochMs'] / 1000)), fromCode='SYD', toCode='SIN', departTime=b['departTime'], arriveTime=b['arriveTime'], departAtMs=b['departEpochMs'], arriveAtMs=b['arriveEpochMs'], schedDepartAtMs=b['departEpochMs'], schedArriveAtMs=b['arriveEpochMs'], tripName='Singapore')
        plan = dict(flights=[dict(id='check', startAtMs=n - 12 * 3600000, departAtMs=b['departEpochMs'], done=False, payload=ride, register=dict(url='http://127.0.0.1:8799/x', key='k', body='{}'))], stays=[])
        sh(f'run-as {P} rm -f shared_prefs/stayodds_live_flight.xml'); pref('stayodds_live_schedule', f'<?xml version="1.0" encoding="utf-8" standalone="yes" ?>\n<map><string name="list">{html.escape(json.dumps(plan))}</string></map>'.encode())
        cast(f'-n {P}/com.stayodds.widgetbridge.StayOddsLiveFlightReceiver'); time.sleep(3)
        cast(f'-a com.google.android.c2dm.intent.RECEIVE -n {P}/com.google.firebase.iid.FirebaseInstanceIdReceiver ' + ' '.join(f'--es {k} {shlex.quote(str(v))}' for k, v in d.items())); time.sleep(4)
        got = read().get('flightBoard', {}); print('the widgets now hold:', got.get('plane'), 'late', got.get('delayMinutes'))
        assert (got.get('plane') or {}).get('over') == 'the Philippines', 'the push did not reach the widgets'
        bad += sheet(','.join(w + 'WidgetProvider' for w in A.widgets.split(',')), f'{A.out}/after-push.png')
        sh('am force-stop ' + P); [pref(f, raw) if b'<map' in raw else sh(f'run-as {P} rm -f shared_prefs/{f}.xml') for f, raw in kept.items()]
    elif A.widgets == 'all':
        if A.cases in X: write(dict(was, **X[A.cases]))   # e.g. --widgets all --cases newcomer
        for w in every: bad += sheet(w + 'WidgetProvider', f'{A.out}/{w}.png')
    else:
        cl = ','.join(w + 'WidgetProvider' for w in A.widgets.split(','))
        for k in (C if A.cases == 'all' else A.cases.split(',')):
            write(longer(dict(was, **X.get(k[4:], {}))) if k.startswith('long') else same(was, C[k]) if k in C else dict(was, **X[k])); bad += sheet(cl, f'{A.out}/{A.widgets.replace(",", "-")}-{k}.png')
finally:
    if A.font != 1: sh(f'settings put system font_scale {font}')
    write(was)
print(f'{bad} to look at; pictures in {A.out}')
