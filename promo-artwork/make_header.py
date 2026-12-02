"""StayOdds App Store header / search artwork, clean version.

Warm sand background with the coral sun from the logo, the headline, and two upright iPhone captures
(Trip Planner + map) straight from the Xcode simulator. All copy and both phones sit inside Apple's
art safe area; outside it there is only background.

Usage: python3 make_header2.py trip.png map.png out_dir
"""
import asyncio, base64, pathlib, sys
from PIL import Image, ImageCms
from playwright.async_api import async_playwright

H = pathlib.Path(__file__).parent
trip, mapimg, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)

def uri(p, mime='image/png'):
    return f'data:{mime};base64,' + base64.b64encode(pathlib.Path(p).read_bytes()).decode()

FONT = uri(H / 'fraunces-latin-600-normal.woff2', 'font/woff2')
LOGO = uri(H / 'stayodds-logo.png')
ratio = Image.open(trip).width / Image.open(trip).height  # phone screen aspect (1320/2868 for 6.9")

ASSETS = [
    ('app-store-universal-5244x2950', 5244, 2950, (1921, 660, 1402, 962)),
    ('app-store-header-3840x1646', 3840, 1646, (1097, 493, 1646, 661)),
    ('app-store-search-3840x2560', 3840, 2560, (836, 765, 2168, 1030)),
]


import math
def palm(bx, by, s, flip=1, col='#143F44'):
    tx, ty = bx - flip*s*0.22, by - s
    out = [f'<path d="M{bx},{by} Q{bx+flip*s*0.02},{by-s*0.55} {tx},{ty}" stroke="{col}" stroke-width="{s*0.045}" fill="none" stroke-linecap="round"/>']
    for a in [-170,-140,-110,-75,-40,-10,20]:
        r = math.radians(a if flip==1 else 180-a)
        L = s*0.42
        ex, ey = tx + math.cos(r)*L, ty + math.sin(r)*L*0.55 + s*0.16
        mx, my = tx + math.cos(r)*L*0.5, ty + math.sin(r)*L*0.55 - s*0.08
        nx, ny = -math.sin(r)*s*0.05, math.cos(r)*s*0.05
        out.append(f'<path d="M{tx},{ty} Q{mx+nx},{my+ny} {ex},{ey} Q{mx-nx},{my-ny} {tx},{ty}Z" fill="{col}"/>')
    return ''.join(out)

def scene(W, Hh, safe, narrow, phones_cx):
    sx, sy, sw, sh = safe
    hz = sy + sh*(0.97 if not narrow else 0.62)
    R = sh*(0.62 if not narrow else 0.42)
    cx = phones_cx
    stripes = ''.join(f'<rect x="{cx-R}" y="{hz-R*k}" width="{2*R}" height="{R*0.035*(1+i*0.5)}" fill="url(#sky)"/>' for i,k in enumerate([0.14,0.26,0.37]))
    refl = ''.join(f'<rect x="{cx-R*(0.7-i*0.12)}" y="{hz+sh*0.03+i*sh*0.045}" width="{2*R*(0.7-i*0.12)}" height="{sh*0.012}" rx="{sh*0.006}" fill="#FF8A4C" opacity="{0.55-i*0.1}"/>' for i in range(5))
    waves = ''.join(f'<path d="M0,{hz+sh*(0.05+i*0.07)} ' + ' '.join(f'q{sh*0.12},{-sh*0.018} {sh*0.24},0' for _ in range(int(W/(sh*0.24))+2)) + f'" stroke="#BFF0EC" stroke-opacity="{0.35-i*0.05}" stroke-width="{sh*0.006}" fill="none"/>' for i in range(5))
    clouds = ''
    for (fx, fy, k) in [(0.05,0.1,1),(0.62,0.04,0.8),(0.88,0.22,0.6),(-0.12,0.35,0.7),(1.08,0.08,0.9)]:
        x, y, c = sx+sw*fx, sy+sh*fy, sh*0.09*k
        clouds += f'<g fill="#FFFFFF" opacity=".85"><ellipse cx="{x}" cy="{y}" rx="{c*1.6}" ry="{c*0.55}"/><ellipse cx="{x-c*0.5}" cy="{y-c*0.3}" rx="{c*0.7}" ry="{c*0.5}"/><ellipse cx="{x+c*0.45}" cy="{y-c*0.4}" rx="{c*0.8}" ry="{c*0.6}"/></g>'
    # flight arc
    ax0, ay0 = sx - sh*0.35, sy + sh*0.02
    ax1, ay1 = sx + sw + sh*0.35, sy + sh*0.05
    arc = f'<path d="M{ax0},{ay0} Q{(ax0+ax1)/2},{sy-sh*0.42} {ax1},{ay1}" stroke="#E8501A" stroke-opacity=".55" stroke-width="{sh*0.006}" stroke-dasharray="{sh*0.03} {sh*0.025}" fill="none" stroke-linecap="round"/>'
    pins = ''.join(f'<circle cx="{x}" cy="{y}" r="{sh*0.018}" fill="#E8501A"/><circle cx="{x}" cy="{y}" r="{sh*0.008}" fill="#fff"/>' for x,y in [(ax0,ay0),(ax1,ay1)])
    # plane at t=0.7 along quad
    t=0.7; qx=(ax0+ax1)/2; qy=sy-sh*0.42
    px=(1-t)**2*ax0+2*(1-t)*t*qx+t*t*ax1; py=(1-t)**2*ay0+2*(1-t)*t*qy+t*t*ay1
    dx=2*(1-t)*(qx-ax0)+2*t*(ax1-qx); dy=2*(1-t)*(qy-ay0)+2*t*(ay1-qy); ang=math.degrees(math.atan2(dy,dx))
    p=sh*0.05
    plane=f'<g transform="translate({px},{py}) rotate({ang})" fill="#E8501A"><path d="M{-p},{-p*0.12} L{p*0.75},{-p*0.12} Q{p},{0} {p*0.75},{p*0.12} L{-p},{p*0.12}Z"/><path d="M{-p*0.05},0 L{-p*0.45},{-p*0.85} L{-p*0.2},{-p*0.85} L{p*0.35},0 L{-p*0.2},{p*0.85} L{-p*0.45},{p*0.85}Z"/><path d="M{-p*0.95},0 L{-p*1.1},{-p*0.4} L{-p*0.85},{-p*0.4} L{-p*0.6},0 L{-p*0.85},{p*0.4} L{-p*1.1},{p*0.4}Z"/></g>'
    ps = sh*(1.05 if not narrow else 0.75)
    palms = palm(sx - sh*0.75, hz + sh*0.08, ps*0.72, 1, '#1D5459') + palm(sx - sh*0.25, hz + sh*0.06, ps, 1) \
          + palm(sx + sw + sh*0.75, hz + sh*0.08, ps*0.7, -1, '#1D5459') + palm(sx + sw + sh*0.25, hz + sh*0.06, ps, -1)
    island = f'<ellipse cx="{sx-sh*0.5}" cy="{hz+sh*0.07}" rx="{sh*0.5}" ry="{sh*0.06}" fill="#F2D3A6"/><ellipse cx="{sx+sw+sh*0.5}" cy="{hz+sh*0.07}" rx="{sh*0.5}" ry="{sh*0.06}" fill="#F2D3A6"/>'
    return f'''<svg class="bg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="{hz}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFF6EA"/><stop offset=".7" stop-color="#FFE6CC"/><stop offset="1" stop-color="#FFC9A0"/></linearGradient>
<linearGradient id="sun" x1="0" y1="{hz-R}" x2="0" y2="{hz}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFB25B"/><stop offset="1" stop-color="#EE5A24"/></linearGradient>
<linearGradient id="sea" x1="0" y1="{hz}" x2="0" y2="{Hh}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3FB8B2"/><stop offset="1" stop-color="#0D5F6B"/></linearGradient></defs>
<rect width="{W}" height="{hz}" fill="url(#sky)"/>
{clouds}
<circle cx="{cx}" cy="{hz}" r="{R}" fill="url(#sun)"/>{stripes}
{arc}{pins}{plane}
<rect y="{hz}" width="{W}" height="{Hh-hz}" fill="url(#sea)"/>{refl}{waves}
{island}{palms}
</svg>'''

def page(W, Hh, safe):
    sx, sy, sw, sh = safe
    narrow = sw / sh < 1.6
    phone_h = sh * (0.98 if not narrow else 0.6)
    phone_w = phone_h * ratio
    bezel = phone_w * 0.035
    phones_w = phone_w * 1.78
    copy_w = sw if narrow else sw - phones_w - sh * 0.08
    h1 = min(copy_w / 7.4, sh * 0.15) if not narrow else sh * 0.075
    sun = max(W, Hh) * 0.55
    return f"""<!doctype html><html><head><style>
@font-face {{ font-family: Fraunces; src: url({FONT}) format('woff2'); }}
* {{ margin:0; padding:0; box-sizing:border-box; }}
body {{ width:{W}px; height:{Hh}px; overflow:hidden; font-family: Inter, sans-serif;
  background:#FFF6EA; position:relative; }}
.bg {{ position:absolute; left:0; top:0; }}
.sun {{ position:absolute; width:{sun}px; height:{sun}px; border-radius:50%;
  left:{(sx + sw/2 if narrow else sx + sw - phones_w/2) - sun/2}px; top:{sy + sh/2 - sun/2}px;
  background: radial-gradient(circle, rgba(232,80,26,.20) 0%, rgba(232,80,26,.10) 38%, rgba(232,80,26,0) 70%); }}
.safe {{ position:absolute; left:{sx}px; top:{sy}px; width:{sw}px; height:{sh}px;
  display:flex; align-items:center; justify-content:{'center' if narrow else 'space-between'}; {'flex-direction:column; gap:' + str(sh*0.04) + 'px; text-align:center;' if narrow else ''} }}
.copy {{ width:{copy_w}px; color:#1B1A17; }}
.brand {{ display:flex; align-items:center; {'justify-content:center;' if narrow else ''} gap:{h1*0.22}px; font-weight:800; font-size:{h1*0.42}px; color:#1B2A33; }}
.brand img {{ width:{h1*0.6}px; height:{h1*0.6}px; border-radius:{h1*0.14}px; box-shadow:0 2px 8px rgba(0,0,0,.12); }}
.brand b {{ color:#E8501A; }}
h1 {{ font-family:Fraunces, serif; font-weight:600; font-size:{h1}px; line-height:1.02; letter-spacing:-1px; margin-top:{h1*0.32}px; }}
h1 em {{ font-style:normal; color:#D24A17; }}
.sub {{ margin-top:{h1*0.28}px; font-size:{h1*0.25}px; line-height:1.4; color:#4A443C; font-weight:600; max-width:{copy_w*0.95}px; {'margin-left:auto; margin-right:auto;' if narrow else ''} }}
.phones {{ position:relative; width:{phones_w}px; height:{phone_h}px; }}
.phone {{ position:absolute; top:0; width:{phone_w}px; height:{phone_h}px; border-radius:{phone_w*0.16}px; padding:{bezel}px;
  background:#121212; box-shadow: 0 {phone_h*0.03}px {phone_h*0.07}px rgba(70,35,15,.28), inset 0 0 0 {bezel*0.18}px #3a3a3a; }}
.phone img {{ display:block; width:100%; height:100%; border-radius:{phone_w*0.13}px; }}
.p1 {{ left:0; z-index:2; }}
.p2 {{ right:0; top:{phone_h*0.0}px; transform: scale(.94); transform-origin: right center; z-index:1; }}
</style></head><body>
{scene(W, Hh, safe, narrow, (sx + sw/2) if narrow else (sx + sw - phones_w/2))}
<div class="safe">
  <div class="copy">
    <div class="brand"><img src="{LOGO}"/><span>StayOdds<b>.</b></span></div>
    <h1>Plan the trip. {'' if narrow else '<br/>'}<em>Pick the right hotel.</em></h1>
    <div class="sub">Multi-hotel trips on a 3D globe, and real guest scores next to the critics for 3,800+ luxury hotels.</div>
  </div>
  <div class="phones">
    <div class="phone p1"><img src="{uri(trip)}"/></div>
    <div class="phone p2"><img src="{uri(mapimg)}"/></div>
  </div>
</div>
</body></html>"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for name, W, Hh, safe in ASSETS:
            pg = await b.new_page(viewport={'width': W, 'height': Hh})
            await pg.set_content(page(W, Hh, safe))
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=str(out / f'{name}.png'))
            await pg.close()
        await b.close()

asyncio.run(main())
srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
for name, *_ in ASSETS:
    f = out / f'{name}.png'
    Image.open(f).convert('RGB').save(f, optimize=True, dpi=(72, 72), icc_profile=srgb)
    print(f, Image.open(f).size)
