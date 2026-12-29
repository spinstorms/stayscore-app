#!/usr/bin/env python3
"""
StayOdds widget check (iPhone): the real iPhone widget code drawn with the same data as the Android check, at every Home
Screen size each widget has, so the two can be laid side by side.

  python3 scripts/widget-check/iphone.py --data plane.json --photos photos --out /tmp/iphone     the widgets as they are now
  … --ref HEAD                        as they were in that commit
  … --data plane.json,empty.json      several snapshots (saved by check.py data): one folder each
  … --sizes pro,standard,se,ipad      other phones: one folder each (pro is the biggest iPhone, se the smallest)
  … --only NearMe,TopPick             only these widgets
  … --catalog hotel-catalog.json --at 13.7,100.5     "near you" with distances and directions, as on a phone with a location

It draws with a small test program that a booted simulator runs straight from the Mac (nothing is installed on it and no
app is opened or changed), swaps the widget size and background for ones a normal program may set, and saves each picture
as <widget>-s, -m, -l or -x. What it cannot show: the Lock Screen, tinted Home Screens, and WidgetKit's own refusals
(check those on a phone or in the widget gallery).
"""
import argparse, glob, json, os, re, shutil, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='/tmp/widget-iphone'); ap.add_argument('--ref'); ap.add_argument('--device', default='D6FEB967-7FE3-4591-9DC4-B83924D0183F'); ap.add_argument('--data', help='widget snapshots (JSON) saved by check.py, with commas between', required=True); ap.add_argument('--photos', help='folder with the hotel photos (widget-images)', required=True)
ap.add_argument('--sizes', default='pro'); ap.add_argument('--only', default=''); ap.add_argument('--catalog'); ap.add_argument('--at')
A = ap.parse_args(); os.makedirs(A.out, exist_ok=True); W = f'{A.out}/build'; shutil.rmtree(W, ignore_errors=True); os.makedirs(f'{W}/src'); APP = f'{W}/Sheet.app'; os.makedirs(APP)
if A.ref: subprocess.run(f'git -C "{ROOT}" archive {A.ref} targets/widgets | tar -x -C "{W}"', shell=True, check=True)
src = f'{W if A.ref else ROOT}/targets/widgets'
for f in glob.glob(f'{src}/*.swift'):
    s = open(f).read()
    s = s.replace('@Environment(\\.widgetFamily)', '@Environment(\\.sheetFamily)').replace('.containerBackground(for: .widget)', '.sheetGround').replace('@main\n', '')
    s = re.sub(r'UserDefaults\(suiteName: (stayOddsAppGroup|"group\.com\.stayodds\.app")\)', 'Optional(UserDefaults.standard)', s)
    s = s.replace('FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: stayOddsAppGroup)', 'Optional(Bundle.main.bundleURL)')
    if f.endswith('StayOddsWidgets.swift'): s += open(f'{ROOT}/scripts/widget-check/IPhoneSheet.swift').read().replace(', SHEETBOARD', ', board: s?.flightBoard' if 'var board: WidgetFlightBoard? = nil' in s else '').replace(', SHEETMORE', ', more: TopPickProvider.others(s)' if 'static func others(' in s else '')
    open(f'{W}/src/{os.path.basename(f)}', 'w').write(s)
sdk = subprocess.check_output(['xcrun', '--sdk', 'iphonesimulator', '--show-sdk-path'], text=True).strip()
r = subprocess.run(['xcrun', 'swiftc', '-Onone', '-swift-version', '5', '-sdk', sdk, '-target', 'arm64-apple-ios26.0-simulator', '-parse-as-library', *glob.glob(f'{W}/src/*.swift'), '-o', f'{APP}/Sheet'], capture_output=True, text=True)
if r.returncode: sys.exit('\n'.join(l for l in r.stderr.split('\n') if 'error:' in l)[:4000])
json.dump(dict(CFBundleIdentifier='com.stayodds.widgetsheet', CFBundleExecutable='Sheet', CFBundleName='Sheet', CFBundlePackageType='APPL', CFBundleShortVersionString='1', CFBundleVersion='1', UILaunchScreen={}, MinimumOSVersion='26.0', CFBundleSupportedPlatforms=['iPhoneSimulator']), open(f'{W}/i.json', 'w'))
subprocess.run(['plutil', '-convert', 'binary1', f'{W}/i.json', '-o', f'{APP}/Info.plist'], check=True)
app = subprocess.check_output(['xcrun', 'simctl', 'get_app_container', A.device, 'com.stayodds.app'], text=True).strip()   # its pictures only
for x in glob.glob(f'{app}/PlugIns/*.appex/*.png') + glob.glob(f'{app}/PlugIns/*.appex/*.jpg'): shutil.copy(x, APP)
for x in glob.glob(f'{ROOT}/assets/region-photos-native/*.jpg'): shutil.copy(x, APP)
if not A.ref:   # a logo changed since that app was built
    for x in glob.glob(f'{ROOT}/assets/brand-logos/*.png'): shutil.copy(x, f"{APP}/logo_{os.path.basename(x).replace('-', '_')}")
shutil.copytree(A.photos, f'{APP}/widget-images')
if A.catalog: shutil.copy(A.catalog, f'{APP}/hotel-catalog.json')
cases, sizes, n = A.data.split(','), A.sizes.split(','), 0
for c in cases:
    for z in sizes:
        name = '-'.join(([os.path.basename(c).rsplit('.', 1)[0]] if len(cases) > 1 else []) + ([z] if len(sizes) > 1 else []))
        out = os.path.abspath(f'{A.out}/{name}'); os.makedirs(out, exist_ok=True)
        if os.path.exists(f'{out}/done'): os.remove(f'{out}/done')
        env = dict(os.environ, SIMCTL_CHILD_SHEET_DATA=os.path.abspath(c), SIMCTL_CHILD_SHEET_OUT=out, SIMCTL_CHILD_SHEET_SIZE=z, SIMCTL_CHILD_SHEET_ONLY=A.only, SIMCTL_CHILD_SHEET_AT=A.at or '')
        q = subprocess.run(['xcrun', 'simctl', 'spawn', A.device, f'{APP}/Sheet'], capture_output=True, text=True, env=env, timeout=300)
        if not os.path.exists(f'{out}/done'): sys.exit(f'the test page never finished ({name}): {q.stderr[-1500:]}')
        if q.stdout.strip(): print(name, q.stdout.strip())
        os.remove(f'{out}/done'); n += len(glob.glob(f'{out}/*.png'))
shutil.rmtree(W)
print(n, 'pictures in', A.out)
