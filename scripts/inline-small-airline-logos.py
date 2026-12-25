#!/usr/bin/env python3
"""Keeps over-the-air updates under Expo's limit of 1,000 pictures each (25 Dec 2026: one new map made it 1,001 and
41 updates failed). The smallest airline logos are written into lib/airlineLogosInline.ts as text, so they still work
offline and look the same, but no longer count. Run again after adding pictures if scripts/check-asset-count.py says so.
Usage: python3 scripts/inline-small-airline-logos.py [how many, default 70]"""
import base64, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TS = ROOT / "lib/airlineLogoAssets.ts"
OUT = ROOT / "lib/airlineLogosInline.ts"
n = int(sys.argv[1]) if len(sys.argv) > 1 else 70
src = TS.read_text(encoding="utf-8")
# back to plain files first, so running it twice gives the same result
src = re.sub(r"src: INLINE\['(\w\w)'\]", r"src: require('../assets/airline-logos/\1.png')", src)
src = re.sub(r"^import \{ INLINE \}.*\n", "", src, flags=re.M)
codes = re.findall(r"src: require\('\.\./assets/airline-logos/(\w\w)\.png'\)", src)
small = sorted(sorted(codes, key=lambda c: (ROOT / f"assets/airline-logos/{c}.png").stat().st_size)[:n])
lines = [f"  '{c}': {{ uri: 'data:image/png;base64,{base64.b64encode((ROOT / f'assets/airline-logos/{c}.png').read_bytes()).decode()}' }}," for c in small]
OUT.write_text("// Made by scripts/inline-small-airline-logos.py. Do not edit by hand.\nexport const INLINE: Record<string, { uri: string }> = {\n" + "\n".join(lines) + "\n};\n", encoding="utf-8")
for c in small:
    src = src.replace(f"src: require('../assets/airline-logos/{c}.png')", f"src: INLINE['{c}']")
src = src.replace("{ src: number; ratio: number }", "{ src: number | { uri: string }; ratio: number }")
src = src.replace("/** IATA code", "import { INLINE } from './airlineLogosInline';\n/** IATA code", 1)
TS.write_text(src, encoding="utf-8")
print(len(small), "logos,", OUT.stat().st_size // 1024, "KB of text")
