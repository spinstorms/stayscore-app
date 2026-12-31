#!/usr/bin/env python3
"""
StayOdds widget check (Apple Watch, the flight box in the air): the real watch code at three sizes, 19 minutes and 5 hours from landing.

  python3 scripts/widget-check/watch-in-the-air.py --out DIR --photos DIR
  NEW=scripts/widget-check/waiting-for-yes/watch-in-the-air-box.py python3 ...      the same with the change waiting for Oliver's yes
"""
import argparse, glob, json, os, re, shutil, subprocess, sys, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/watch-my-widget'); ap.add_argument('--photos', required=True); ap.add_argument('--device', default='0E7ACAC3-C2E8-4554-9839-15907E300F65'); A = ap.parse_args()
W = f'{A.out}/build'; shutil.rmtree(W, ignore_errors=True); os.makedirs(f'{W}/src'); APP = f'{W}/S.app'; os.makedirs(APP); os.makedirs(f'{A.out}/png', exist_ok=True)
now = int(time.time() * 1000); H = 3_600_000; D = 24 * H
M = 60_000
leg = lambda code, a, b, dep, arr, **k: dict(dict(id=code, flightCode=code, route=f'{a} to {b}', departureEpochMs=dep, arrivalEpochMs=arr, mode='flight', fromCode=a, toCode=b, airlineLogoKey='airline_' + code[:2].lower()), **k)
snap = dict(updatedAt=now, shortlist=[], legs=[leg('AM453', 'MEX', 'CUN', now + 5 * H + 54000, now + 8 * H, dateLabel='Today')], flightBoard=dict(id='x', flightCode='AM 453', fromCode='MEX', toCode='CUN', departEpochMs=now + 5 * H, arriveEpochMs=now + 8 * H, gate="B42", departTime="21:35", arriveTime="00:35"))
json.dump(snap, open(f'{W}/d.json', 'w'))
MAIN = '''
struct FamK: EnvironmentKey { static let defaultValue: WidgetFamily = .accessoryRectangular }
struct ShowK: EnvironmentKey { static let defaultValue = false }
struct ModeK: EnvironmentKey { static let defaultValue: WidgetRenderingMode = .fullColor }
extension EnvironmentValues { var fam: WidgetFamily { get { self[FamK.self] } set { self[FamK.self] = newValue } }; var shown: Bool { get { self[ShowK.self] } set { self[ShowK.self] = newValue } }; var rmode: WidgetRenderingMode { get { self[ModeK.self] } set { self[ModeK.self] = newValue } } }
@main struct P { @MainActor static func main() {
  let e = ProcessInfo.processInfo.environment, out = e["OUT"]!
  UserDefaults.standard.setVolatileDomain([stayOddsSnapshotKey: try! String(contentsOfFile: e["DATA"]!, encoding: .utf8)], forName: UserDefaults.argumentDomain)
  guard let s = SnapshotStore.loadIfSynced() else { print("no data"); return }
  func save(_ v: some View, _ n: String) { let r = ImageRenderer(content: v.environment(\\\\.colorScheme, .dark)); r.scale = 4; if let i = r.uiImage { try? i.pngData()?.write(to: URL(fileURLWithPath: out + "/" + n + ".png")) } else { print("nothing", n) } }
  let n0 = Date(), uk = TimeZone(identifier: "Europe/London")!
  for (n, x, y) in [("40", 150.0, 69.0), ("46", 175.0, 77.0), ("49", 184.0, 81.5)] {
    func air(_ left: Double, _ f: String, _ t: String, _ l: String, _ h: String?, _ d: Int?, _ name: String) { save(InAirComplication(code: "AM 453", logoKey: "airline_am", fromCode: f, toCode: t, lands: l, home: h, delay: d, homeTz: uk, homeName: "UK", depart: n0.addingTimeInterval(left - 3 * 3600), arrive: n0.addingTimeInterval(left), at: n0).facePhoto(photoKey: "h_st-regis-costa-mujeres", regionKey: "mexico").frame(width: x, height: y).clipShape(RoundedRectangle(cornerRadius: 14)), name + "-" + n) }
    air(1194, "MEX", "CUN", "15:00", "20:00 UK", 0, "min"); air(5 * 3600 + 1194, "MEX", "CUN", "15:00", "20:00 UK", 50, "hours"); air(1194, "MEX", "LHR", "20:00", nil, 0, "home")
    save(NextLegComplicationView(entry: WatchComplicationEntry(date: n0, snapshot: s)).facePhoto(photoKey: "h_st-regis-costa-mujeres", regionKey: "mexico").frame(width: x, height: y).clipShape(RoundedRectangle(cornerRadius: 14)), "before-" + n) }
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
q = subprocess.run(['xcrun', 'simctl', 'spawn', A.device, f'{APP}/S'], env=dict(os.environ, SIMCTL_CHILD_OUT=os.path.abspath(f'{A.out}/png'), SIMCTL_CHILD_DATA=os.path.abspath(f'{W}/d.json')), capture_output=True, text=True, timeout=100)
print(q.stdout, q.stderr[-800:]); shutil.rmtree(W)
sys.exit()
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
