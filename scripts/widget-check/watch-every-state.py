#!/usr/bin/env python3
"""
StayOdds widget check (Apple Watch, EVERY wide box in EVERY state, at three watch sizes, on one sheet). Look at the whole sheet
before a build: cut-off words, and lines that stop short of an edge (Oliver, 31 Dec 2026).

  python3 scripts/widget-check/watch-every-state.py --out DIR --photos DIR --snapshot FILE.json   (then the project's .venv-art python draws the sheet)
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/watch-my-widget'); ap.add_argument('--photos', required=True); ap.add_argument('--device', default='0E7ACAC3-C2E8-4554-9839-15907E300F65'); ap.add_argument('--snapshot', required=True); A = ap.parse_args()
W = f'{A.out}/build'; shutil.rmtree(W, ignore_errors=True); os.makedirs(f'{W}/src'); APP = f'{W}/S.app'; os.makedirs(APP); os.makedirs(f'{A.out}/png', exist_ok=True)
now = int(time.time() * 1000); H = 3_600_000; D = 24 * H
M = 60_000
leg = lambda code, a, b, dep, arr, **k: dict(dict(id=code, flightCode=code, route=f'{a} to {b}', departureEpochMs=dep, arrivalEpochMs=arr, mode='flight', fromCode=a, toCode=b, airlineLogoKey='airline_' + code[:2].lower()), **k)
away = dict(homeTz='Europe/London', homeName='UK', homeAway=True, arriveHome='20:00 UK', arriveLocal='15:00')
qf = lambda dep, hrs=14, **k: dict(leg('QF 2', 'LHR', 'SIN', dep, dep + hrs * H, departTime='20:05', dateLabel='Tue 10 Aug', terminal='3', **away), **k)
bd = lambda dep, hrs=14, **k: dict(dict(id='x', flightCode='QF 2', airlineLogoKey='airline_qf', fromCode='LHR', toCode='SIN', departTime='20:05', arriveTime='17:40', departEpochMs=dep, arriveEpochMs=dep + hrs * H, terminal='3', homeTz='Europe/London', homeName='UK', liveKnown=True, delayMinutes=0), **k)
base = json.load(open(A.snapshot)); base['priceWatch'] = base.get('priceWatch') or dict(hotelId='x', hotelName='Four Seasons Resort Koh Samui', checkIn='2027-01-20', checkOut='2027-01-24', symbol='£', total=7349, startTotal=7713, dropFrom=7713, booked=False)
F = lambda l, b=None: {'legs': [l], 'flights': [l], 'flightBoard': b}
cases = [('far', F(qf(now + 222 * D))), ('far-home', F(qf(now + 40 * D, homeAway=False))), ('seat', F(qf(now + 3 * D, seat='24A'))), ('hours', F(qf(now + 5 * H, seat='24A', driveMinutes=52), bd(now + 5 * H, seat='24A', driveMinutes=52))),
  ('gate', F(qf(now + 1 * H, seat='24A'), bd(now + 1 * H, gate='B42', seat='24A'))), ('gate-late', F(qf(now + 1 * H, seat='24A', delayMinutes=35), bd(now + 1 * H, gate='B42', seat='24A', delayMinutes=35))), ('gate-new', F(qf(now + 1 * H), bd(now + 1 * H, gate='C7', gateWas='B42', seat='24A'))),
  ('air', F(qf(now - 9 * H), bd(now - 9 * H))), ('landing', F(qf(now - 14 * H + 19 * M), bd(now - 14 * H + 19 * M))), ('belt', F(qf(now - 14 * H - 9 * M), bd(now - 14 * H - 9 * M, baggage='14', hotelName='Capella Singapore', arriveTerminal='1'))), ('landed', F(qf(now - 14 * H - 9 * M), bd(now - 14 * H - 9 * M, arriveTerminal='1'))),
  ('cancelled', F(qf(now + 5 * H), bd(now + 5 * H, cancelled=True))), ('none', {'legs': [], 'flights': [], 'flightBoard': None})]
for n, c in cases: json.dump({**base, 'updatedAt': now, **c}, open(f'{W}/{n}.json', 'w'))
MAIN = '''
struct FamK: EnvironmentKey { static let defaultValue: WidgetFamily = .accessoryRectangular }
struct ShowK: EnvironmentKey { static let defaultValue = false }
struct ModeK: EnvironmentKey { static let defaultValue: WidgetRenderingMode = .fullColor }
extension EnvironmentValues { var fam: WidgetFamily { get { self[FamK.self] } set { self[FamK.self] = newValue } }; var shown: Bool { get { self[ShowK.self] } set { self[ShowK.self] = newValue } }; var rmode: WidgetRenderingMode { get { self[ModeK.self] } set { self[ModeK.self] = newValue } } }
@main struct P { @MainActor static func main() {
  let e = ProcessInfo.processInfo.environment, out = e["OUT"]!
  func save(_ v: some View, _ n: String) { let r = ImageRenderer(content: v.environment(\\\\.colorScheme, .dark)); r.scale = 4; if let i = r.uiImage { try? i.pngData()?.write(to: URL(fileURLWithPath: out + "/" + n + ".png")) } else { print("nothing", n) } }
  let n0 = Date()
  for c in e["CASES"]!.split(separator: ",") {
    UserDefaults.standard.setVolatileDomain([stayOddsSnapshotKey: try! String(contentsOfFile: e["DATA"]! + "/" + c + ".json", encoding: .utf8)], forName: UserDefaults.argumentDomain)
    guard let s = SnapshotStore.loadIfSynced() else { print("no data", c); continue }
    let en = WatchComplicationEntry(date: n0, snapshot: s)
    for (n, x, y) in [("40", 150.0, 69.0), ("46", 175.0, 77.0), ("49", 184.0, 81.5)] {
      func box(_ v: some View, _ name: String) { save(v.facePhoto(photoKey: nil, regionKey: nil).frame(width: x, height: y).clipShape(RoundedRectangle(cornerRadius: 14)), name + "-" + n) }
      box(NextLegComplicationView(entry: en), "next-" + c); box(FlightBoardComplicationView(entry: en), "board-" + c)
      if c == "far" {
        box(CompareComplicationView(entry: en), "compare"); box(HotelScoreComplicationView(entry: en), "score"); box(NearMeComplicationView(entry: en), "near"); box(PackingComplicationView(entry: en), "packing"); box(PassportComplicationView(entry: en), "passport")
        box(PriceWatchComplicationView(entry: en), "price"); box(TaxiComplicationView(entry: TaxiEntry(date: n0, stop: s.upcomingTrip?.stops.first, localName: nil, relevance: nil)), "taxi"); box(TopPickComplicationView(entry: en), "top"); box(TripComplicationView(entry: en), "trip"); box(TripWeatherComplicationView(entry: en), "weather"); box(WindowSeatComplicationView(entry: en), "window")
      }
    }
  }
} }
'''.replace('\\\\', '\\')
NEW = os.environ.get('NEW')
for f in glob.glob(f'{ROOT}/targets/widgets/StayOddsSnapshot.swift') + [f'{ROOT}/targets/watch-widgets/StayOddsWatchWidgets.swift']:
    s = open(f).read().replace('@main\n', '')
    if NEW and 'WatchWidgets' in f: exec(open(NEW).read())
    s = s.replace('\\.widgetFamily)', '\\.fam)').replace('\\.showsWidgetContainerBackground)', '\\.shown)').replace('\\.widgetRenderingMode)', '\\.rmode)')
    s = re.sub(r'UserDefaults\(suiteName: (stayOddsAppGroup|"group\.com\.stayodds\.app")\)', 'Optional(UserDefaults.standard)', s).replace('FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup)', 'Optional(Bundle.main.bundleURL)')
    open(f'{W}/src/{os.path.basename(f)}', 'w').write(s + (MAIN if 'WatchWidgets' in f else ''))
sdk = subprocess.check_output(['xcrun', '--sdk', 'watchsimulator', '--show-sdk-path'], text=True).strip()
r = subprocess.run(['xcrun', 'swiftc', '-Onone', '-swift-version', '5', '-sdk', sdk, '-target', 'arm64-apple-watchos26.0-simulator', '-parse-as-library', *glob.glob(f'{W}/src/*.swift'), '-o', f'{APP}/S'], capture_output=True, text=True)
if r.returncode: sys.exit('\n'.join(l for l in r.stderr.split('\n') if 'error:' in l)[:4000])
json.dump(dict(CFBundleIdentifier='com.stayodds.watchsheet', CFBundleExecutable='S', CFBundleName='S', CFBundlePackageType='APPL'), open(f'{W}/i.json', 'w')); subprocess.run(['plutil', '-convert', 'binary1', f'{W}/i.json', '-o', f'{APP}/Info.plist'], check=True)
for x in glob.glob(f'{ROOT}/ios/StayOddsWatchWidgets/*.jpg') + glob.glob(f'{ROOT}/ios/StayOddsWatchWidgets/*.png'): shutil.copy(x, APP)
shutil.copytree(A.photos, f'{APP}/widget-images')
q = subprocess.run(['xcrun', 'simctl', 'spawn', A.device, f'{APP}/S'], env=dict(os.environ, SIMCTL_CHILD_OUT=os.path.abspath(f'{A.out}/png'), SIMCTL_CHILD_DATA=os.path.abspath(W), SIMCTL_CHILD_CASES=','.join(n for n, _ in cases)), capture_output=True, text=True, timeout=100)
print(q.stdout, q.stderr[-800:]); shutil.rmtree(W)
names = [f'{a}-{n}' for n, _ in cases for a in ('next', 'board')] + ['compare', 'score', 'near', 'packing', 'passport', 'price', 'taxi', 'top', 'trip', 'weather', 'window']
json.dump(names, open(f'{A.out}/names.json', 'w'))
DRAW = f"""
import json, os
from PIL import Image, ImageDraw
o = {A.out!r}; ids = json.load(open(o + '/names.json')); cw = [300, 350, 368]; g = 12; cell = sum(cw) + 3 * g + 16; cols = 2; per = 20
for p in range(0, len(ids), per):
    part = ids[p:p + per]; S = Image.new('RGB', (cols * cell, ((len(part) + 1) // 2) * 190 + 6), '#3a3a3c'); d = ImageDraw.Draw(S)
    for n, i in enumerate(part):
        x = (n % 2) * cell + 8; y = (n // 2) * 190 + 4; d.text((x, y), i, fill='white')
        for c, w in zip(('40', '46', '49'), cw):
            f = o + '/png/' + i + '-' + c + '.png'
            if os.path.exists(f):
                im = Image.open(f).convert('RGBA'); im = im.resize((w, round(im.height * w / im.width))); S.paste('black', (x, y + 14, x + im.width, y + 14 + im.height)); S.paste(im, (x, y + 14), im)
            x += w + g
    S.save(f'{{o}}/sheet{{p // per + 1}}.png')
"""
subprocess.run([f'{ROOT}/.venv-art/bin/python', '-c', DRAW], check=True)
