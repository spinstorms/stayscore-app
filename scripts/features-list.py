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

def num(i):
    m = re.match(r'N(\d+)([a-z]?)', i)
    return (int(m.group(1)), m.group(2)) if m else (9999, '')

lines = [
    '# StayOdds: every feature waiting for the next build',
    '',
    f'Made by `scripts/features-list.py` on {datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M")} UTC from `scripts/verify-next-build.py`.',
    '✓ = the code is in this repo (checked now). Nothing here is built until Oliver says go; run the check before any build.',
    'Full notes for each item (what to test after the build) are in CLAUDE_HANDOVER.md under the same number.',
    '',
    f'**{sum(1 for v in status.values() if v == "✓")} of {len(status)} ready**' + ('' if all(v == '✓' for v in status.values()) else ' · items marked ✗ still need code'),
    '',
    '| # | Feature | Platform | Code |',
    '|---|---|---|---|',
]
for it in sorted(items, key=lambda x: num(x[0])):
    iid, title, checks = it[0], it[1], it[2]
    lines.append(f'| {iid} | {title.replace("|", "/")} | {platform(checks)} | {status.get(iid, "?")} |')
if ota:
    lines += ['', '## Already on phones by update (switch fully on with the build where noted)', '']
    lines += [f'- {x}' for x in ota]
(ROOT / 'NEXT_BUILD_FEATURES.md').write_text('\n'.join(lines) + '\n')
print(f'wrote NEXT_BUILD_FEATURES.md: {len(items)} items, {sum(1 for v in status.values() if v == "✓")} ready')
