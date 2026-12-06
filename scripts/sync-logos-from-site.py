#!/usr/bin/env python3
"""Bundle the website's brand and hotel logos in the app (no download on the phone, no bandwidth).

Copies assets/brand-logos/*.png the app doesn't have yet and every assets/hotel-logos/*.png from the website repo
(spinstorms/uncharted-itinerary-live), then rewrites BRAND_LOGO_ASSETS and HOTEL_LOGO_ASSETS in lib/bundledMedia.ts.
Usage: python3 scripts/sync-logos-from-site.py /path/to/uncharted-itinerary-live
"""
import re
import shutil
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else APP.parent / "uncharted-itinerary-live"


def block(name: str, folder: str, keys: list[str], ext: str = "png") -> str:
    rows = "\n".join(f"  '{k}': require('../assets/{folder}/{k}.{ext}')," for k in keys)
    return f"export const {name}: Record<string, number> = {{\n{rows}\n}};"


def main() -> int:
    added = []
    for sub in ("brand-logos", "hotel-logos"):
        (APP / "assets" / sub).mkdir(parents=True, exist_ok=True)
        for f in sorted((SITE / "assets" / sub).glob("*.png")):
            dst = APP / "assets" / sub / f.name
            if sub == "hotel-logos" or not dst.exists():
                if not dst.exists() or dst.read_bytes() != f.read_bytes():
                    shutil.copyfile(f, dst)
                    added.append(f"{sub}/{f.name}")
    p = APP / "lib" / "bundledMedia.ts"
    s = p.read_text(encoding="utf-8")
    brands = sorted(x.stem for x in (APP / "assets" / "brand-logos").glob("*.png"))
    hotels = sorted(x.stem for x in (APP / "assets" / "hotel-logos").glob("*.png"))
    s = re.sub(r"export const BRAND_LOGO_ASSETS: Record<string, number> = \{.*?\n\};", lambda m: block("BRAND_LOGO_ASSETS", "brand-logos", brands), s, flags=re.S)
    hb = "/** The hotel's own logo (independents and one-off hotels), keyed by property id; same files as stayodds.com. */\n" + block("HOTEL_LOGO_ASSETS", "hotel-logos", hotels)
    if "HOTEL_LOGO_ASSETS" in s:
        s = re.sub(r"/\*\* The hotel's own logo.*?\*/\nexport const HOTEL_LOGO_ASSETS: Record<string, number> = \{.*?\n\};", lambda m: hb, s, flags=re.S)
    else:
        s = s.replace("export const CARD_PHOTO_ASSETS", hb + "\n\nexport const CARD_PHOTO_ASSETS", 1)
    p.write_text(s, encoding="utf-8")
    print(f"{len(added)} files copied; {len(brands)} brand logos, {len(hotels)} hotel logos bundled")
    return 0


if __name__ == "__main__":
    sys.exit(main())
