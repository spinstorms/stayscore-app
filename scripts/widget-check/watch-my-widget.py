#!/usr/bin/env python3
"""
StayOdds widget check (Apple Watch, My Widget, N337): the real watch code drawn at the small, usual and largest slot, for every
kind of block and look, with ordinary and longest words. One sheet.

  python3 scripts/widget-check/watch-my-widget.py --out DIR --photos DIR      photos: <key>.jpg, as in the App Group

A small test program run by a booted watch simulator straight from the Mac: nothing is installed or changed on it. It cannot
show WidgetKit's own refusals or the clipping of a real face: check those on a watch.
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/watch-my-widget'); ap.add_argument('--photos', required=True); ap.add_argument('--device', default='0E7ACAC3-C2E8-4554-9839-15907E300F65'); A = ap.parse_args()
W = f'{A.out}/build'; shutil.rmtree(W, ignore_errors=True); os.makedirs(f'{W}/src'); APP = f'{W}/S.app'; os.makedirs(APP); os.makedirs(f'{A.out}/png', exist_ok=True)
now = int(time.time() * 1000); H = 3_600_000; D = 24 * H
def t(label, value, symbol, detail=None, ms=None, logo=None): return {k: v for k, v in dict(label=label, value=value, symbol=symbol, detail=detail, countdownMs=ms, airlineLogoKey=logo).items() if v is not None}
def w(i, hero=None, tiles=(), look='photo', title='Thailand', img='h_capella-bangkok', reg='thailand', rows=None, link='stayodds://trips'):
    return {k: v for k, v in dict(id=i, name=title, title=title, hero=hero, tiles=list(tiles), look=look, imageKey=img, regionKey=reg, rows=rows, deepLink=link).items() if v is not None}
fl = t('Next flight', 'TG917 · 21:25', 'airplane.departure', 'LHR → BKK', logo='airline_tg'); wx = t('Weather in Bangkok', '31° Sunny', 'sun.max.fill', 'Usual for the time of year')
pr = t('Best price', '£612', 'tag.fill', '£48 down'); sc = t('StayOdds', '92%', 'star.fill', 'Chance of a great stay'); pk = t('Packed', '12 of 20', 'bag.fill', '8 to go')
ck = lambda ms: t('Next check-in', 'Mon 18 Jan', 'key.fill', 'Capella Bangkok', ms); go = lambda ms, v: t('Leave for the airport', v, 'car.fill', 'LHR by 18:25 · 45 min drive', ms); cap = 'Capella Bangkok'
hero = lambda code, ms: t('Next flight', code, 'airplane.departure', 'LHR → BKK', ms, 'airline_tg')
cases = [w('wide', t('StayOdds', 'Nothing yet', 'sparkles', 'Add dates, flights or a price watch')), w('wide-wx', wx), w('no-trip', t('Add one in StayOdds', 'No trip yet', 'suitcase')), dict(w('hotel-first', ck(now + 17 * D), [wx], rows=[dict(title='Aman Tokyo', value='87%'), dict(title='Aman Kyoto', value='86%')]), rowsFirst=True), w('days', go(now + 14 * D, '14 days'), [fl, wx]), w('hours', go(now + 5 * H, '17:40'), [fl, wx]), w('flight-far', hero('TG917', now + 14 * D), [wx]), w('flight-gate', hero('TG910', now + 2 * H), [wx], 'colour'), w('flight-air', hero('TG911', now + 5 * H), [wx]),
  w('weather', wx, [go(now + 14 * D, '14 days')], 'colour'), w('price', pr, [], title=cap, link='stayodds://hotel/capella-bangkok'), w('score', sc, [ck(now + 17 * D)], title=cap, link='stayodds://hotel/capella-bangkok'), w('checkin', ck(now + 17 * D), [wx]), w('packing', pk, [go(now + 14 * D, '14 days')]),
  w('photo', title=cap), w('place', go(now + 14 * D, '14 days'), [fl, wx], img=None), w('dark', go(now + 14 * D, '14 days'), [fl, wx], 'dark'), w('light', go(now + 14 * D, '14 days'), [fl, wx], 'light'), w('colour', go(now + 14 * D, '14 days'), [fl, wx], 'colour'), w('score-colour', sc, [pr], 'colour', cap, link='stayodds://hotel/x'),
  w('rows', rows=[dict(title='Capella Bangkok', value='92%'), dict(title='Four Seasons Resort Koh Samui', value='94%')], title='My shortlist'), w('long', sc, [t('Best price', '£12,364', 'tag.fill')], title='Landmar Costa Los Gigantes Family Resort', link='stayodds://hotel/x'), w('long-go', t('Leave for the airport', '09:20', 'car.fill', 'Heathrow by 12:20 · 1 hr 35 min drive', now + 30 * H), [t('Next check-in', 'Wed 28 Sep', 'key.fill')]), w('compare', t('StayOdds winner', 'The Peninsula Bangkok', 'star.fill', '94%, 2 points ahead'), [t('Apart', '3.2 mi', 'arrow.left.arrow.right')], title='Capella or Peninsula', link='stayodds://compare')]
# N349: the trip's hotels picked after the big one (rowsAt: how many of the other picks come before them)
_day = t('On your trip', 'Day 2 of 4', 'sun.horizon.fill'); _h = [dict(title='Capella Bangkok', value='92%'), dict(title='Four Seasons Resort Koh Samui', value='94%')]; _l = [dict(title='Landmar Costa Los Gigantes Family Resort', value='97%')]
cases += [w('under-old', wx, [_day], 'dark', rows=_h), dict(w('under-2', wx, [], 'dark', rows=_h), rowsAt=0), dict(w('under-3', wx, [_day], 'dark', rows=_h), rowsAt=0), dict(w('under-last', wx, [_day], rows=_h), rowsAt=1),
  dict(w('under-long', wx, [_day], rows=_l), rowsAt=0), dict(w('under-count', go(now + 14 * D, '14 days'), [wx], rows=_h), rowsAt=0), dict(w('under-flight', hero('TG917', now + 14 * D), [], 'colour', rows=_h), rowsAt=0), dict(w('under-score', sc, [], rows=_h), rowsAt=0), dict(w('under-light', wx, [_day], 'light', rows=_l), rowsAt=0)]
leg = lambda code, dep, arr: dict(id=code, flightCode=code, route='LHR → BKK', departureEpochMs=dep, arrivalEpochMs=arr, mode='flight', departTime='21:25', dateLabel='Fri 15 Jan', arriveLocal='15:00 +1d', arrivePlace='Bangkok', fromCode='LHR', toCode='BKK')
snap = dict(updatedAt=now, shortlist=[], legs=[leg('TG917', now + 14 * D, now + 14 * D + 11 * H), leg('TG910', now + 2 * H, now + 13 * H), leg('TG911', now - 4 * H, now + 5 * H)], customWidgets=cases,
  flightBoard=dict(id='x', flightCode='TG 910', fromCode='LHR', toCode='BKK', departEpochMs=now + 2 * H, arriveEpochMs=now + 13 * H, gate='B42'), tripWeather=dict(tripName='Thailand', stops=[dict(id='a', place='Bangkok', hotel=cap, dates='', checkIn='2027-01-15', checkOut='2027-01-18', days=[dict(date='2027-01-15', hi=31, lo=24, code=0, rain=0)])]))
json.dump(snap, open(f'{W}/d.json', 'w'))
MAIN = '''
struct FamK: EnvironmentKey { static let defaultValue: WidgetFamily = .accessoryRectangular }
struct ShowK: EnvironmentKey { static let defaultValue = false }
struct ModeK: EnvironmentKey { static let defaultValue: WidgetRenderingMode = .fullColor }
extension EnvironmentValues { var fam: WidgetFamily { get { self[FamK.self] } set { self[FamK.self] = newValue } }; var shown: Bool { get { self[ShowK.self] } set { self[ShowK.self] = newValue } }; var rmode: WidgetRenderingMode { get { self[ModeK.self] } set { self[ModeK.self] = newValue } } }
@main struct P { @MainActor static func main() {
  let e = ProcessInfo.processInfo.environment, out = e["OUT"]!
  UserDefaults.standard.setVolatileDomain([stayOddsSnapshotKey: try! String(contentsOfFile: e["DATA"]!, encoding: .utf8)], forName: UserDefaults.argumentDomain)
  guard let s = SnapshotStore.loadIfSynced(), let all = s.customWidgets else { print("no data"); return }
  func save(_ v: some View, _ n: String) { let r = ImageRenderer(content: v.environment(\\\\.colorScheme, .dark)); r.scale = 2; if let i = r.uiImage { try? i.pngData()?.write(to: URL(fileURLWithPath: out + "/" + n + ".png")) } else { print("nothing", n) } }
  for w in all + [nil as WidgetCustom?].compactMap({ $0 }) { let en = MyWatchEntry(date: Date(), snapshot: s, widget: w), f = MyFace(w, s, at: Date())
    print(w.id, "|", f.big, "|", f.short, f.unit, "|", f.lines, "|", f.link)
    for (n, x, y) in [("40", 150.0, 69.0), ("46", 175.0, 77.0), ("49", 184.0, 81.5)] {
      save(MyWatchView(entry: en, f: f).facePhoto(photoKey: w.imageKey, regionKey: w.regionKey, ground: f.ground).frame(width: x, height: y), w.id + "-" + n) }
    save(MyWatchView(entry: en, f: f).environment(\\\\.rmode, .accented).frame(width: 175, height: 77).foregroundStyle(.white), w.id + "-tint")
    save(MyWatchView(entry: en, f: f).environment(\\\\.fam, .accessoryCircular).frame(width: 42, height: 42).background(Color(white: 0.15)).clipShape(Circle()).foregroundStyle(.white), w.id + "-round") }
  let f = MyFace(nil, s, at: Date()); save(MyWatchView(entry: MyWatchEntry(date: Date(), snapshot: s, widget: nil), f: f).facePhoto(photoKey: nil, regionKey: nil, ground: f.ground).frame(width: 150, height: 69), "none-40")
  for (g, n) in [(FaceGround.sun, "sun"), (.cream, "cream")] { _ = g; _ = n }
} }
'''.replace('\\\\', '\\')
for f in glob.glob(f'{ROOT}/targets/widgets/StayOddsSnapshot.swift') + [f'{ROOT}/targets/watch-widgets/StayOddsWatchWidgets.swift']:
    s = open(f).read().replace('@main\n', '')
    s = s.replace('\\.widgetFamily)', '\\.fam)').replace('\\.showsWidgetContainerBackground)', '\\.shown)').replace('\\.widgetRenderingMode)', '\\.rmode)')
    s = re.sub(r'UserDefaults\(suiteName: (stayOddsAppGroup|"group\.com\.stayodds\.app")\)', 'Optional(UserDefaults.standard)', s).replace('FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup)', 'Optional(Bundle.main.bundleURL)')
    open(f'{W}/src/{os.path.basename(f)}', 'w').write(s + (MAIN if 'WatchWidgets' in f else ''))
sdk = subprocess.check_output(['xcrun', '--sdk', 'watchsimulator', '--show-sdk-path'], text=True).strip()
r = subprocess.run(['xcrun', 'swiftc', '-Onone', '-swift-version', '5', '-sdk', sdk, '-target', 'arm64-apple-watchos26.0-simulator', '-parse-as-library', *glob.glob(f'{W}/src/*.swift'), '-o', f'{APP}/S'], capture_output=True, text=True)
if r.returncode: sys.exit('\n'.join(l for l in r.stderr.split('\n') if 'error:' in l)[:4000])
json.dump(dict(CFBundleIdentifier='com.stayodds.watchsheet', CFBundleExecutable='S', CFBundleName='S', CFBundlePackageType='APPL'), open(f'{W}/i.json', 'w')); subprocess.run(['plutil', '-convert', 'binary1', f'{W}/i.json', '-o', f'{APP}/Info.plist'], check=True)
for x in glob.glob(f'{ROOT}/ios/StayOddsWatchWidgets/*.jpg') + glob.glob(f'{ROOT}/ios/StayOddsWatchWidgets/*.png'): shutil.copy(x, APP)
shutil.copytree(A.photos, f'{APP}/widget-images')
q = subprocess.run(['xcrun', 'simctl', 'spawn', A.device, f'{APP}/S'], env=dict(os.environ, SIMCTL_CHILD_OUT=os.path.abspath(f'{A.out}/png'), SIMCTL_CHILD_DATA=os.path.abspath(f'{W}/d.json')), capture_output=True, text=True, timeout=100)
print(q.stdout, q.stderr[-800:]); shutil.rmtree(W)
from PIL import Image, ImageDraw
ids = [c['id'] for c in cases] + ['none']; cols = ['40', '46', '49', 'tint', 'round']; cw = [310, 360, 378, 360, 94]; g = 14
sheet = Image.new('RGB', (2 * (sum(cw) + 5 * g + 20), ((len(ids) + 1) // 2) * 196 + 10), '#3a3a3c'); d = ImageDraw.Draw(sheet)
for n, i in enumerate(ids):
    x = (n % 2) * (sum(cw) + 5 * g + 20) + 10; y = (n // 2) * 196 + 6; d.text((x, y), i, fill='white')
    for c, wd in zip(cols, cw):
        p = f'{A.out}/png/{i}-{c}.png'
        if os.path.exists(p): im = Image.open(p).convert('RGBA'); sheet.paste('black', (x, y + 16, x + im.width, y + 16 + im.height)); sheet.paste(im, (x, y + 16), im)
        x += wd + g
sheet.save(f'{A.out}/sheet.png')
