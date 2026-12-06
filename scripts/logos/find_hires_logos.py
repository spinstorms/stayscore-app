"""Look for sharper brand logos on Wikimedia Commons (free, no API key) for every file in assets/brand-logos.

Run in GitHub Actions (.github/workflows/logo-hires.yml). Writes candidates to logo-candidates/<slug>.png (trimmed,
240 px tall, transparent), plus logo-candidates/sheet-*.png (old next to new, for review) and choices.json.
Nothing replaces the app's logos here: a reviewed candidate is copied in by hand (scripts/logos/apply_hires_logos.py).
"""
import io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets" / "brand-logos"
OUT = ROOT / "logo-candidates"
OUT.mkdir(exist_ok=True)
UA = {"User-Agent": "StayOddsLogoBot/1.0 (https://stayodds.com; hello@uncharteditinerary.com)"}
# search words when the file name alone is ambiguous
NAMES = {
    "w-hotels": "W Hotels", "como": "COMO Hotels and Resorts", "edition": "EDITION Hotels", "alila": "Alila Hotels",
    "sani": "Sani Resort", "ikos": "Ikos Resorts", "oneandonly": "One&Only Resorts", "raas": "RAAS Hotels",
    "evok": "Evok Hotels", "vik": "Vik Retreats", "fufu": "Fufu Japan", "regent": "Regent Hotels", "patina": "Patina Hotels",
    "taj-hotels": "Taj Hotels", "andbeyond": "andBeyond", "gf-hoteles": "GF Hoteles", "adri-n-hoteles": "Adrián Hoteles",
    "world-of-hyatt": "World of Hyatt", "hilton-honors": "Hilton Honors", "marriott-bonvoy": "Marriott Bonvoy",
    "the-luxury-collection": "The Luxury Collection", "bulgari-hotels": "Bulgari Hotels", "kerzner-atlantis": "Atlantis Resorts",
    "sandals-beaches": "Sandals Resorts", "st-regis": "St. Regis Hotels", "1-hotels": "1 Hotels", "nobu-hotels": "Nobu Hotels",
}

def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

def api(params):
    params = {**params, "format": "json"}
    return json.loads(get("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)))

def trim(im):
    a = im.split()[-1]
    box = a.getbbox()
    return im.crop(box) if box else im

OVERRIDES = json.loads((Path(__file__).parent / "overrides.json").read_text()) if (Path(__file__).parent / "overrides.json").exists() else {}

def from_override(slug, o):
    import subprocess, tempfile
    data = get(o["url"])
    if o["url"].lower().endswith(".svg"):
        svg = data.decode("utf-8", "replace")
        if o.get("color"):
            svg = re.sub(r'fill="#(?:FFFFFF|FFF|ffffff|fff)"', f'fill="{o["color"]}"', svg)
        with tempfile.TemporaryDirectory() as td:
            Path(td, "a.svg").write_text(svg)
            subprocess.run(["rsvg-convert", "-h", "900", "-o", f"{td}/a.png", f"{td}/a.svg"], check=True)
            return Image.open(f"{td}/a.png").convert("RGBA")
    return Image.open(io.BytesIO(data)).convert("RGBA")

choices = {}
slugs = sorted(p.stem for p in SRC.glob("*.png"))
only = sys.argv[1:]
for slug in slugs:
    if only and slug not in only:
        continue
    name = NAMES.get(slug, slug.replace("-", " ").title())
    if slug in OVERRIDES:
        try:
            img = trim(from_override(slug, OVERRIDES[slug]))
            h = 240; w = max(1, round(img.width * h / img.height))
            if w > 1200: w, h = 1200, max(1, round(img.height * 1200 / img.width))
            img.resize((w, h), Image.LANCZOS).save(OUT / f"{slug}.png", optimize=True)
            choices[slug] = {"name": name, "found": OVERRIDES[slug]["url"], "page": OVERRIDES[slug].get("source"), "size": [w, h]}
        except Exception as e:  # noqa: BLE001
            choices[slug] = {"name": name, "error": "override: " + str(e)[:200]}
        continue
    try:
        res = api({"action": "query", "list": "search", "srnamespace": 6, "srlimit": 8,
                   "srsearch": f'{name} logo filetype:drawing'})["query"]["search"]
        first = re.sub(r"[^a-z0-9]", "", name.split()[0].lower())
        pick = next((r["title"] for r in res if first and first in re.sub(r"[^a-z0-9]", "", r["title"].lower())), None)
        if not pick:
            choices[slug] = {"name": name, "found": None}
            continue
        info = api({"action": "query", "titles": pick, "prop": "imageinfo", "iiprop": "url",
                    "iiurlwidth": 1600})["query"]["pages"]
        ii = next(iter(info.values()))["imageinfo"][0]
        img = Image.open(io.BytesIO(get(ii["thumburl"]))).convert("RGBA")
        img = trim(img)
        h = 240
        w = max(1, round(img.width * h / img.height))
        if w > 1200:
            w, h = 1200, max(1, round(img.height * 1200 / img.width))
        img = img.resize((w, h), Image.LANCZOS)
        img.save(OUT / f"{slug}.png", optimize=True)
        choices[slug] = {"name": name, "found": pick, "page": ii.get("descriptionurl"), "size": [w, h]}
    except Exception as e:  # noqa: BLE001
        choices[slug] = {"name": name, "error": str(e)[:200]}
    time.sleep(0.4)

(OUT / "choices.json").write_text(json.dumps(choices, indent=1, ensure_ascii=False))

# review sheets: old logo | new candidate, on grey, 20 brands per sheet
found = [s for s in choices if (OUT / f"{s}.png").exists()]
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 16)
except Exception:  # noqa: BLE001
    font = ImageFont.load_default()
for n in range(0, len(found), 20):
    part = found[n:n + 20]
    sheet = Image.new("RGBA", (1400, 110 * len(part)), (140, 140, 140, 255))
    d = ImageDraw.Draw(sheet)
    for k, s in enumerate(part):
        y = k * 110
        d.text((10, y + 45), s, fill="white", font=font)
        old = Image.open(SRC / f"{s}.png").convert("RGBA")
        sheet.alpha_composite(old, (260, y + 10))
        new = Image.open(OUT / f"{s}.png")
        new.thumbnail((900, 90))
        sheet.alpha_composite(new, (480, y + 10))
        d.line([(0, y + 109), (1400, y + 109)], fill=(90, 90, 90))
    sheet.convert("RGB").save(OUT / f"sheet-{n // 20 + 1:02d}.png")
print(f"{len(found)} candidates of {len(choices)} brands")
