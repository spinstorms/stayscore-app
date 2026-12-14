#!/usr/bin/env python3
"""
Writes NEXT_BUILD_FEATURES.md: every feature waiting for the next native build, from the same list the pre-build
check uses (scripts/verify-next-build.py), with whether its code is in the repo right now. Run after adding an item:

    python3 scripts/features-list.py

Keep it in the repo next to the app (Oliver 9 Dec): the list, the check and the code can't disagree.
"""
import importlib.util
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('vnb', ROOT / 'scripts' / 'verify-next-build.py')
vnb = importlib.util.module_from_spec(spec)
src = (ROOT / 'scripts' / 'verify-next-build.py').read_text()
# load the ITEMS list without running the check
ns: dict = {'Path': Path, 're': re, 'sys': __import__('sys'), '__file__': str(ROOT / 'scripts' / 'verify-next-build.py')}
exec(src.split('\ndef ')[0], ns)
items = ns['ITEMS']

out = subprocess.run(['python3', str(ROOT / 'scripts' / 'verify-next-build.py')], capture_output=True, text=True, cwd=ROOT).stdout
status = {m.group(2): m.group(1) for m in re.finditer(r'([✓✗]) (N\d+[a-z]?)\b', out)}


def num(i):
    m = re.match(r'N(\d+)([a-z]?)', i)
    return (int(m.group(1)), m.group(2)) if m else (9999, '')


# What the builds people already have contain, checked by running this same check at each build's commit
# (git worktree, 9 Dec): iPhone TestFlight 1.3.0 (39) = 8a732ae, Android 1.2.0 (6) = 0818eba.
# 9 Dec, local EAS builds (eas build --local): iPhone 1.3.1 (41) of fe5be9e and Android 1.3.0 (7) of 0574643 contain every item up to N75.
# (iPhone 1.3.0 (40) was refused by Apple: the 1.3.0 train is closed because 1.3.0 is approved.)
# Anything already in a build is working on the devices: don't "fix" it again, only new items need the next build.
NOT_IN_IPHONE_41 = set()  # build 39 lacked N65-N70; build 40 has everything up to N75
NOT_IN_ANDROID_7 = set()  # build 6 lacked N24-N70 and N56b; build 7 has everything up to N75
LAST_BUILT_IOS = 135  # iOS 1.3.9, live on the App Store 12 Dec (its commit 17f8b2f passes every item up to N135)
LAST_BUILT_ANDROID = 135  # Android 1.3.9 (20) of 17f8b2f, closed testing 13 Dec


def shipped(iid: str, plat: str) -> str:
    n = num(iid)[0]
    ios = iid not in NOT_IN_IPHONE_41 and n <= LAST_BUILT_IOS
    andr = iid not in NOT_IN_ANDROID_7 and n <= LAST_BUILT_ANDROID
    if plat.startswith('iPhone') and plat != 'iPhone + Android':
        return '✓ in iPhone 1.3.9' if ios else '**new**'
    if plat == 'Android':
        return '✓ in Android 1.3.9' if andr else '**new for Android**'
    if ios and andr:
        return '✓ in both 1.3.9 builds'
    if ios:
        return '✓ iPhone build 41 · **new for Android**'
    return '**new**'


def platform(checks) -> str:
    files = ' '.join(str(f) for f, _ in checks)
    ios = bool(re.search(r'targets/(app|widgets|watch|watch-widgets)|/ios/|\.swift|podspec', files))
    android = bool(re.search(r'android', files))
    if ios and android:
        return 'iPhone + Android'
    if ios:
        return 'iPhone' + (' / Watch' if 'watch' in files else '')
    if android:
        return 'Android'
    return 'Both'


handover = (ROOT / 'CLAUDE_HANDOVER.md').read_text()
ota = [re.sub(r'\*\*', '', m)[:260].rstrip() + ('…' if len(m) > 260 else '') for m in re.findall(r'^- \((?:OTA|JS)[^)]*\) (.+)$', handover, re.M)]

lines = [
    '# StayOdds: every feature waiting for the next build',
    '',
    f'Made by `scripts/features-list.py` on {datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M")} UTC from `scripts/verify-next-build.py`.',
    '✓ = the code is in this repo (checked now). Nothing here is built until Oliver says go; run the check before any build.',
    'Already built? = checked against the code of the latest builds (iPhone 1.3.9 on the App Store, Android 1.3.9 (20) in closed testing, both from 17f8b2f). Items marked ✓ there are in people\'s hands already and must not be redone; only **new** items (and any ✗) are for the next build.',
    'Full notes for each item (what to test after the build) are in CLAUDE_HANDOVER.md under the same number.',
    '',
    f'**{sum(1 for v in status.values() if v == "✓")} of {len(status)} ready**' + ('' if all(v == '✓' for v in status.values()) else ' · items marked ✗ still need code'),
    '',
]
todo = [it for it in sorted(items, key=lambda x: num(x[0])) if 'new' in shipped(it[0], platform(it[2])) or status.get(it[0]) != '✓']
lines += ['## For the next build (' + str(len(todo)) + ')', '']
lines += [f'- **{it[0]}** {"✓ code written" if status.get(it[0]) == "✓" else "✗ code still to write"} · {platform(it[2])}: {it[1]}' for it in todo] or ['- Nothing new yet.']
lines += [
    '',
    '## Every item, with what is already built',
    '',
    '| # | Feature | Platform | Code | Already built? |',
    '|---|---|---|---|---|',
]
for it in sorted(items, key=lambda x: num(x[0])):
    iid, title, checks = it[0], it[1], it[2]
    lines.append(f'| {iid} | {title.replace("|", "/")} | {platform(checks)} | {status.get(iid, "?")} | {shipped(iid, platform(checks))} |')
if ota:
    lines += ['', '## Already on phones by update (switch fully on with the build where noted)', '']
    lines += [f'- {x}' for x in ota]
(ROOT / 'NEXT_BUILD_FEATURES.md').write_text('\n'.join(lines) + '\n')
print(f'wrote NEXT_BUILD_FEATURES.md: {len(items)} items, {sum(1 for v in status.values() if v == "✓")} ready')
