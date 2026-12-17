#!/usr/bin/env python3
"""Mock-ups of the StayOdds 1.4.6 press emails (Oliver 16 Dec 2026: "mock up an email for each of them... I don't want
you sending the wrong stuff"). Nothing is sent. One HTML page shows every email the way it would arrive: From, To,
Subject, the banner at the top, the text, then a row of screenshots. Reads emails.json, banner.jpg and shots/*.jpg.

  python3 press-kit-1.4.6/make_mockups.py  ->  press-kit-1.4.6/mockups.html (+ a PNG of it, made separately)"""
import html
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
d = json.loads((HERE / "emails.json").read_text(encoding="utf-8"))
ORDER = ["duo-open-map-prices", "search-prices", "duo-why-score", "duo-open-hotel", "duo-closed-lookaround", "iphone17-home", "widget-maker",
         "2-hotel-vote-card", "1-hotel-vote-pick", "hotel-page", "iphone18pro-lookaround", "iphone18promax-features"]
shots = [HERE / "shots" / f"{n}.jpg" for n in ORDER if (HERE / "shots" / f"{n}.jpg").exists()]


def body(o: dict) -> str:
    c = d["common"]
    bullets = "".join(f"<li>{b}</li>" for b in c[4])
    shot_row = "".join(f'<img class="shot" src="shots/{s.name}">' for s in shots)
    return f"""
<p>Hi {html.escape(o['site'])} team,</p>
<img class="banner" src="banner.jpg" alt="StayOdds 1.4.6">
<p>{c[0]}</p>
<p>{c[1]}</p>
<p>{c[2]}</p>
<p>{o['angle']}</p>
<p>{c[3]}</p>
<ul>{bullets}</ul>
<p>{c[5]}</p>
<p>{c[6]}</p>
<p>App Store: <a href="{d['appStore']}">{d['appStore']}</a></p>
<div class="shots">{shot_row}</div>
<p>Thanks,<br>Oliver<br>Uncharted Itinerary and StayOdds</p>"""


cards = []
for o in d["outlets"]:
    form = not o["to"].count("@") or o["to"].startswith(("web form", "site didn't"))
    cards.append(f"""
<section class="mail{' form' if form else ''}">
  <div class="hdr">
    <div><span>From</span>{html.escape(d['from'])}</div>
    <div><span>To</span>{html.escape(o['to'])}{' <em>(' + html.escape(o['toSource']) + ')</em>' if o.get('toSource') else ''}</div>
    <div><span>Subject</span><b>{html.escape(o['subject'])}</b></div>
  </div>
  <div class="msg">{body(o)}</div>
</section>""")

page = f"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>StayOdds 1.4.6 press emails (mock-ups, not sent)</title>
<style>
body{{margin:0;background:#EDE7E1;font:15px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text",Helvetica,sans-serif;color:#1F1A17}}
.top{{max-width:760px;margin:24px auto 8px;padding:0 16px}} .top h1{{font-size:22px;margin:0 0 4px}} .top p{{margin:0;color:#6B5E55}}
.mail{{max-width:760px;margin:18px auto;background:#fff;border-radius:16px;box-shadow:0 6px 24px rgba(60,40,20,.12);overflow:hidden}}
.mail.form .hdr{{background:#FFF4E5}}
.hdr{{padding:14px 20px;background:#F7F4F1;border-bottom:1px solid #E7DFD8;font-size:13.5px}}
.hdr div{{padding:2px 0}} .hdr span{{display:inline-block;width:64px;color:#8A7C72}} .hdr em{{color:#A0522D;font-style:normal;font-size:12px}}
.msg{{padding:6px 22px 18px}} .banner{{width:100%;border-radius:10px;margin:6px 0 4px}}
ul{{padding-left:20px}} li{{margin:4px 0}} a{{color:#C2410C}}
.shots{{display:flex;gap:8px;overflow-x:auto;margin:12px 0}} .shot{{height:300px;border-radius:12px}}
</style></head><body>
<div class="top"><h1>StayOdds 1.4.6 press emails</h1>
<p>Mock-ups only. Nothing has been sent. Orange headers are sites with a web form instead of an email address.</p></div>
{''.join(cards)}
</body></html>"""
(HERE / "mockups.html").write_text(page, encoding="utf-8")
print("wrote", HERE / "mockups.html", len(d["outlets"]), "emails,", len(shots), "screenshots")
