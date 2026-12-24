"""Quarter-screen "Get the app" card to lay over a video (24 Dec 2026, Oliver). Official store badges, StayOdds QR, stayodds.com/app.
Same look as the website repo's scripts/youtube set. Text is Inter, loaded from Google Fonts by Chrome.
  python make_app_card.py <uncharted-itinerary-live path> <work dir>      (needs pillow, numpy, opencv-python-headless)
Writes: stayodds-app-card-4k-bottom-right.png (3840x2160, see-through, already placed) and
        stayodds-app-card.png (the card alone, to place anywhere); and the same two as "-vertical", for the side of the
        screen, plus "-vertical-4k-no-background" to lay on artwork that is already cream."""
import sys, subprocess
from pathlib import Path
import numpy as np, cv2
from PIL import Image
REPO, WORK = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(); HERE = Path(__file__).resolve().parent
WORK.mkdir(parents=True, exist_ok=True)
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
URL = "https://stayodds.com/app/"

q = np.array(Image.open(REPO / "assets/stayodds-app-qr.png").convert("L"))
ys, xs = np.where(q < 128); x0, y0, n = xs.min(), ys.min(), 33; cell = (xs.max() - x0 + 1) / n
path = "".join(f"M{c+4} {r+4}h1v1h-1z" for r in range(n) for c in range(n)
               if q[int(y0 + (r + .5) * cell), int(x0 + (c + .5) * cell)] < 128)
qr = f'<svg viewBox="0 0 41 41" shape-rendering="crispEdges"><path d="{path}" fill="#1B2A42"/></svg>'
b = (REPO / "scripts/youtube/badges").as_uri()
CREAM = "#FBF7F2"   # SAND in the website repo's scripts/youtube/make.py: the same cream as every other panel
HEAD = """<!doctype html><meta charset=utf-8>
<link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,500..800&display=block">
<style>*{margin:0;box-sizing:border-box}body{width:3840px;height:2160px;font-family:Inter;font-optical-sizing:auto;position:relative}
.card{position:absolute;background:%s;box-shadow:0 24px 110px rgba(0,0,0,.42);padding:80px;display:flex;justify-content:space-between}
.w{display:flex;align-items:center;gap:34px;font-size:108px;font-weight:700;letter-spacing:-.02em;color:#1B2A42}.w img{width:176px;height:176px}
h1{line-height:1;font-weight:750;letter-spacing:-.03em;color:#1F1A16}
.u{line-height:1;font-weight:750;letter-spacing:-.025em;color:#E04E1B;margin-top:34px}
/* side by side: the official badges differ in width, so stacked at one height they look like different sizes (Oliver) */
.b{display:flex}.b img{display:block}
.r{background:#fff;border-radius:56px;text-align:center}.r svg{display:block;margin:0 auto}
.r p{margin-top:-26px;line-height:1;font-weight:650;letter-spacing:-.01em;color:#5E534A}""" % CREAM
WIDE = """.card{right:100px;bottom:120px;width:1840px;height:1000px;border-radius:80px}
.l{display:flex;flex-direction:column;justify-content:space-between;height:840px}h1{font-size:140px}.u{font-size:95px}
.b{gap:30px}.b img{height:120px}.r{width:779px;height:840px}.r svg{width:779px;height:779px}.r p{font-size:48px}"""
# same box as the side panels in make.py (1060 x 1960, 100 px from the right), so it lands exactly on top of one
TALL = """.card{right:100px;top:100px;width:1060px;height:1960px;border-radius:72px;flex-direction:column}.l{display:contents}
h1{font-size:164px}.u{font-size:107px}.b{gap:34px;order:3}.b img{height:136px}
.r{width:900px;height:966px;order:2}.r svg{width:861px;height:861px;padding-top:0;margin-top:19px}.r p{font-size:58px;margin-top:-20px}"""
BARE = ".card{background:none;box-shadow:none}"   # no cream and no shadow: for artwork that is already cream
BODY = f"""</style><div class=card><div class=l><div class=w><img src="{(REPO/'assets/stayodds-key-icon-512.png').as_uri()}">StayOdds</div>
<div><h1>Get the app</h1><div class=u>stayodds.com/app</div></div>
<div class=b><img src="{b}/app-store.png"><img src="{b}/google-play.png"></div></div>
<div class=r>{qr}<p>Scan with your phone</p></div></div>"""


def draw(name, css):
    (WORK / f"{name}.html").write_text(HEAD + css + BODY); out = HERE / f"{name}.png"
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1",
                    "--window-size=3840,2160", "--default-background-color=00000000", "--virtual-time-budget=8000",
                    f"--screenshot={out}", f"--user-data-dir={WORK/'chrome'}", (WORK / f"{name}.html").as_uri()], check=True, capture_output=True, timeout=90)
    im = Image.open(out).convert("RGBA"); assert im.size == (3840, 2160) and im.getpixel((10, 10))[3] == 0
    return im


im = draw("stayodds-app-card-4k-bottom-right", WIDE); im.crop(im.getbbox()).save(HERE / "stayodds-app-card.png")
tall = draw("stayodds-app-card-vertical-4k-right", TALL); tall.crop(tall.getbbox()).save(HERE / "stayodds-app-card-vertical.png")
draw("stayodds-app-card-vertical-4k-no-background", TALL + BARE)

# try it on real hotel photos, and read the code back at the sizes people watch at
for name, photo, im in (("bright", "pool", im), ("indoor", "living", im), ("tall-bright", "pool", tall), ("tall-indoor", "living", tall)):
    p = Image.open(REPO / f"assets/stay-photos/heights-melasti-bali/{photo}.webp").convert("RGBA")
    s = max(3840 / p.width, 2160 / p.height); p = p.resize((round(p.width * s), round(p.height * s)), Image.LANCZOS)
    l, t = (p.width - 3840) // 2, (p.height - 2160) // 2; p = p.crop((l, t, l + 3840, t + 2160)); p.alpha_composite(im)
    p.convert("RGB").resize((1920, 1080), Image.LANCZOS).save(WORK / f"preview-{name}.jpg", quality=92)
    for h in (2160, 1080, 720, 480, 360):
        f = cv2.cvtColor(np.array(p.convert("RGB").resize((h * 16 // 9, h), Image.LANCZOS)), cv2.COLOR_RGB2BGR)
        f = cv2.imdecode(cv2.imencode(".jpg", f, [cv2.IMWRITE_JPEG_QUALITY, 60])[1], 1)
        if h < 1080: f = cv2.resize(f, (1920, 1080), interpolation=cv2.INTER_CUBIC)
        got = cv2.QRCodeDetector().detectAndDecode(f)[0]; print(name, h, "OK" if got == URL else f"FAIL {got!r}")
