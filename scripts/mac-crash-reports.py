#!/usr/bin/env python3
"""List the StayOdds crash reports this Mac has kept (simulators: app, widgets, watch app, watch widgets, share, clip).

  python3 scripts/mac-crash-reports.py [days]     default 2
One block per kind of crash: how often, first and last time, versions, and the lines that matter.
"""
import collections
import glob
import json
import os
import sys
import time

days = float(sys.argv[1]) if len(sys.argv) > 1 else 2
groups = collections.OrderedDict()
for f in sorted(glob.glob(os.path.expanduser("~/Library/Logs/DiagnosticReports/**/StayOdds*.ips"), recursive=True), key=os.path.getmtime):
    head, body = open(f, encoding="utf-8", errors="replace").read().split("\n", 1)
    head, body = json.loads(head), json.JSONDecoder().raw_decode(body)[0]
    if time.time() - time.mktime(time.strptime(head["timestamp"][:19], "%Y-%m-%d %H:%M:%S")) > days * 86400:
        continue
    images = body["usedImages"]
    back = body.get("lastExceptionBacktrace") or body["threads"][body.get("faultingThread", 0)]["frames"]
    lines = [f"{images[r['imageIndex']].get('name', '?')}: {r.get('symbol', '?')[:140]} {r.get('sourceFile', '')}:{r.get('sourceLine', '')}".rstrip(": ") for r in back]
    ours = [x for x in lines[8:] if x.startswith("StayOdds")][:4]
    g = groups.setdefault((head["app_name"], body["exception"].get("type"), *[x.split(" ")[1] for x in lines[:4] if " " in x]), {"n": 0, "seen": [], "versions": set(), "lines": lines[:8] + ours, "file": f})
    g["n"] += 1
    g["seen"].append(head["timestamp"][:16])
    g["versions"].add(f"{head.get('app_version', '?')} on {body.get('procPath', '').split('/Devices/')[-1][:8]}")
    g["file"] = f
if not groups:
    print(f"No StayOdds crash reports on this Mac in the last {days:g} days")
for k, g in groups.items():
    print(f"\n{k[0]} {k[1]}: {g['n']} times, {g['seen'][0]} to {g['seen'][-1]}, {', '.join(sorted(g['versions']))}\n  {g['file']}")
    for x in g["lines"]:
        print("   ", x)
