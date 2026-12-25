#!/usr/bin/env python3
"""Stops an over-the-air update before it starts when the app has more pictures than Expo allows (1,000 per update).
Counts the files the code asks for, plus the ones the libraries bring (20: the count was 981 when Expo said 1,001)."""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIMIT, LIBRARIES = 1000, 20
pat = re.compile(r"""require\(\s*['"]([^'"]+\.(?:png|jpe?g|webp|gif|ttf|otf|mp3|mp4|m4a|wav|svg|heic|txt|csv|db))['"]""")
seen = set()
for d in ("app", "components", "lib", "constants", "hooks"):
    for f in (ROOT / d).rglob("*.ts*"):
        if "__tests__" in f.parts:
            continue
        for m in pat.findall(f.read_text(encoding="utf-8")):
            seen.add(str((f.parent / m).resolve()) if m.startswith(".") else m)
total = len(seen) + LIBRARIES
print(f"{total} of {LIMIT} pictures and sounds")
if total > LIMIT:
    sys.exit("Too many for one update. Run: python3 scripts/inline-small-airline-logos.py 120")
