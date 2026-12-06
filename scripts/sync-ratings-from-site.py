#!/usr/bin/env python3
"""Copy the website's saved Tripadvisor and Google ratings into the app's compact bundled format.

The app reads {"hotels": {id: {"r": rating, "n": reviewCount, "d": checked, "u": url}}}; the site's files use full field
names, so they must NEVER be copied over as they are (3 Dec 2026: a raw copy made the app ignore every saved rating).
Usage: python3 scripts/sync-ratings-from-site.py /path/to/uncharted-itinerary-live
"""
import json, sys
from datetime import date
from pathlib import Path

site = Path(sys.argv[1])
app = Path(__file__).resolve().parent.parent / "assets" / "data"
corr = json.loads((site / "data" / "property-corrections.json").read_text()).get("properties") or {}
no_place = {k for k, v in corr.items() if "google_place_id" in v and not v["google_place_id"]}
ta = json.loads((site / "data" / "tripadvisor.json").read_text()).get("hotels", {})
gg = json.loads((site / "data" / "google-ratings.json").read_text()).get("hotels", {})
ta_on = json.loads((site / "data" / "tripadvisor-settings.json").read_text()).get("enabled", True) if (site / "data" / "tripadvisor-settings.json").exists() else True

def compact(v, url=False):
    out = {"r": v["rating"], "n": v.get("reviewCount")}
    if v.get("fetched"): out["d"] = v["fetched"]
    if url and v.get("url"): out["u"] = v["url"]
    return out

ta_out = {k: compact(v, True) for k, v in sorted(ta.items()) if ta_on and v.get("rating") is not None}
gg_out = {k: compact(v) for k, v in sorted(gg.items()) if v.get("rating") is not None and k not in no_place}
today = date.today().isoformat()
(app / "tripadvisor.json").write_text(json.dumps({"updated": today, "hotels": ta_out}, separators=(",", ":")))
(app / "google-ratings.json").write_text(json.dumps({"updated": today, "hotels": gg_out}, separators=(",", ":")))
# Extra review sites collected in the browser (Booking.com / Expedia / Hotels.com guest scores, critic reviews):
# compact rows [source, score, scale, reviews, url, critic?, byline, checked] - combined exactly like the website
ex = json.loads((site / "data" / "browser-extra-sources.json").read_text()) if (site / "data" / "browser-extra-sources.json").exists() else {}
ex_out = {}
for k, rows in sorted(ex.items()):
    if not isinstance(rows, list):
        continue
    out = [[r.get("source"), r.get("score"), r.get("scale"), r.get("reviews"), r.get("url"),
            1 if r.get("type") == "critic" else 0, r.get("byline"), r.get("checked")] for r in rows if r.get("url")]
    if out:
        ex_out[k] = out
(app / "extra-sources.json").write_text(json.dumps({"updated": today, "hotels": ex_out}, separators=(",", ":"), ensure_ascii=False))
print(f"Tripadvisor {len(ta_out)}  Google {len(gg_out)}  Extra sources {len(ex_out)} hotels")
