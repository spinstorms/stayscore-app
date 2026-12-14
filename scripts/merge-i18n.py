#!/usr/bin/env python3
"""Merge hand-written translation batches into lib/i18n-dict.json.

Batch format (i18n-src/*.txt): an English line, then one line with 11 translations separated by "|" in this
order: es, pt-BR, fr, de, it, ar, ja, id, fa, zh-Hans, ko. Entries already in the dictionary are kept unless the
batch gives a new value. Keys that start or end with symbols (·, →, ↗, :) are also stored without them, so the
app-wide Text translator matches them however the text is joined on screen.
"""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ["es", "pt-BR", "fr", "de", "it", "ar", "ja", "id", "fa", "zh-Hans", "ko"]
EDGE = re.compile(r"^([\s↗→←✕›‹»«·•|:\-–—▶★☆✓✗()]*)([\s\S]*?)([\s↗→←✕›‹»«·•|:\-–—▶★☆✓✗()]*)$")


def strip_edges(en, tr):
    a, core, b = EDGE.match(en).groups()
    if not core or (not a and not b):
        return None
    ta, tcore, tb = EDGE.match(tr).groups()
    return core, (tcore or tr)


def main():
    d = json.loads((ROOT / "lib/i18n-dict.json").read_text(encoding="utf-8"))
    n = 0
    for f in sorted((ROOT / "i18n-src").glob("*.txt")):
        lines = [l.rstrip("\n") for l in f.read_text(encoding="utf-8").split("\n") if l.strip()]
        if len(lines) % 2:
            sys.exit(f"{f.name}: odd number of lines")
        for i in range(0, len(lines), 2):
            en = html.unescape(lines[i]).strip()
            parts = lines[i + 1].split("|")
            if len(parts) != len(LANGS):
                sys.exit(f"{f.name}:{i + 2}: {len(parts)} translations for {en!r}")
            row = d.setdefault(en, {})
            for l, t in zip(LANGS, parts):
                if t.strip():
                    row[l] = html.unescape(t.strip())
            n += 1
            for l, t in zip(LANGS, parts):
                s = strip_edges(en, t.strip())
                if s and s[0] not in d:
                    d.setdefault(s[0] + "\u0000tmp", {})[l] = s[1]
    # promote stripped keys that don't clash with a real entry
    for k in [k for k in d if k.endswith("\u0000tmp")]:
        real = k[:-4]
        if real not in d:
            d[real] = d[k]
        del d[k]
    (ROOT / "lib/i18n-dict.json").write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"merged {n} entries; dictionary now {len(d)}")


if __name__ == "__main__":
    main()
