#!/usr/bin/env python3
"""The app icons people can swap between (Oliver, 25 Dec 2026). Every one keeps the StayOdds key, redrawn in its own scene.

Writes assets/app-icons/<name>.png (1024, the iPhone icon), small/<name>.png (264, for the picker in Settings) and
<name>-fg.png / <name>-bg.png (Android's two layers). Run: python3 scripts/make-app-icons.py [names] (needs Pillow).
"""
import math
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'app-icons'
N = 1024
K = 3  # drawn this much bigger, then shrunk, so every edge is smooth
W = N * K


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def sky(stops, angle=90):
    """a gradient; stops = [(0, '#..'), (1, '#..')], 90 = top to bottom, 45 = top left to bottom right"""
    n = 256
    a = math.radians(angle)
    dx, dy = math.cos(a), math.sin(a)
    lo, hi = min(0, dx) + min(0, dy), max(0, dx) + max(0, dy)
    im = Image.new('RGB', (n, n))
    px = im.load()
    st = [(p, hexc(c)) for p, c in stops]
    for y in range(n):
        for x in range(n):
            t = ((x / (n - 1)) * dx + (y / (n - 1)) * dy - lo) / (hi - lo)
            for (p0, c0), (p1, c1) in zip(st, st[1:]):
                if t <= p1 or (p1, c1) == st[-1]:
                    f = min(1, max(0, (t - p0) / max(1e-6, p1 - p0)))
                    px[x, y] = tuple(round(c0[i] + (c1[i] - c0[i]) * f) for i in range(3))
                    break
    return im.resize((W, W), Image.BICUBIC)


# the key exactly as on the store icon: its outline, traced from assets/images/icon.png (1024 grid)
DISC = (382, 358, 190)
RING = (403, 382, 211)
BLADE = [(600, 456), (641.5, 497), (641.5, 523), (628.5, 546), (839, 757), (836, 850.5), (729, 853.5), (723, 847), (723, 773), (716, 766),
         (658, 763), (654.5, 704), (648.5, 698), (593, 698), (587, 692), (587, 653), (547.5, 614), (521.5, 630), (499, 627), (460, 588), (440, 500), (520, 430)]


def mask(draw_fn):
    m = Image.new('L', (W, W), 0)
    draw_fn(ImageDraw.Draw(m))
    return m


def circle(d, x, y, r, fill=255):
    d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill=fill)


BODY = mask(lambda d: (circle(d, *RING), d.polygon([(x * K, y * K) for x, y in BLADE], fill=255)))
COIN = mask(lambda d: circle(d, *DISC))


def paint(base, m, fill):
    fill = fill if isinstance(fill, Image.Image) else Image.new('RGB', (W, W), hexc(fill))
    base.paste(fill, (0, 0), m)


def key(body, coin, inside=None):
    """the key on a clear layer; `inside` draws a scene in the round head"""
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    paint(im, ImageChops.lighter(BODY, COIN), body)
    paint(im, COIN, coin)
    if inside:
        scene = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        inside(ImageDraw.Draw(scene))
        scene.putalpha(ImageChops.multiply(scene.getchannel('A'), COIN))
        im.alpha_composite(scene)
    return im


def poly(d, pts, c):
    d.polygon([(x * K, y * K) for x, y in pts], fill=hexc(c) + (255,))


def dot(d, x, y, r, c, a=255):
    d.ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill=hexc(c) + (a,))


def plane(d, cx, cy, s, c, turn=0):
    """a plane from above, nose up, then turned"""
    half = [(0, -100), (11, -84), (14, -40), (96, 22), (96, 42), (14, 16), (10, 62), (38, 86), (38, 100), (0, 88)]
    pts = half + [(-x, y) for x, y in reversed(half)]
    a = math.radians(turn)
    poly(d, [(cx + (x * math.cos(a) - y * math.sin(a)) * s, cy + (x * math.sin(a) + y * math.cos(a)) * s) for x, y in pts], c)


def curve(p0, p1, p2, n=24):
    return [((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]) for t in (i / n for i in range(n + 1))]


def fuji(im, slope, foot, snow='#FFFFFF', wave=('#1D3F73', '#F7F1E6')):
    """Mount Fuji behind the key, with a band of the Japanese wave pattern at its foot"""
    cx, top, base = 752, 352, 930
    left = curve((cx - 62, top), (cx - 190, 730), (cx - 760, base))
    right = curve((cx + 62, top), (cx + 190, 730), (cx + 760, base))
    lip = [(cx - 62, top), (cx - 30, top + 12), (cx - 4, top + 3), (cx + 26, top + 13), (cx + 62, top)]
    m = mask(lambda d: d.polygon([(x * K, y * K) for x, y in lip + right + left[::-1]], fill=255))
    im.paste(sky([(0.42, slope), (0.9, foot)]), (0, 0), m)
    # the snow: the top of the mountain, with a jagged lower edge
    zig = [(cx - 300, 560), (cx - 118, 560), (cx - 92, 518), (cx - 58, 588), (cx - 26, 526), (cx + 8, 620), (cx + 40, 532), (cx + 70, 580), (cx + 98, 520), (cx + 124, 560), (cx + 300, 560), (cx + 300, 300), (cx - 300, 300)]
    cap = ImageChops.multiply(m, mask(lambda d: d.polygon([(x * K, y * K) for x, y in zig], fill=255)))
    paint(im, cap, snow)
    d = ImageDraw.Draw(im)
    r = 74
    for row in range(4):
        y = 912 + row * r * 0.5
        for k in range(-1, 16):
            x = (k + (0.5 if row % 2 else 0)) * r
            for q, c in ((1, wave[0]), (0.8, wave[1]), (0.6, wave[0]), (0.4, wave[1]), (0.2, wave[0])):
                circle(d, x, y + 0, r * q * 0.5 + (2 if q == 1 else 0), fill=hexc(c))
    return im


def jet(im):
    """a plane climbing away behind the key, with its trail, over soft clouds"""
    d = ImageDraw.Draw(im)
    for x, y, r in ((60, 960, 150), (230, 1000, 170), (430, 1015, 140), (620, 1040, 170), (820, 1000, 150), (990, 960, 170)):
        circle(d, x, y, r, fill=hexc('#EAF6FF'))
    a = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    ImageDraw.Draw(a).polygon([(x * K, y * K) for x, y in ((735, 268), (757, 290), (330, 760), (270, 700))], fill=(255, 255, 255, 120))
    im = im.convert('RGBA')
    im.alpha_composite(a)
    plane(ImageDraw.Draw(im), 800, 222, 1.62, '#FFFFFF', 45)
    return im.convert('RGB')


def moon(d):
    x, y, r = DISC
    for a, b, c, o in ((-70, -60, 34, 60), (40, -95, 20, 50), (62, 38, 44, 55), (-38, 78, 24, 50), (-112, 34, 16, 45)):
        dot(d, x + a, y + b, c, '#B9A77E', o)


def stars(im, pts):
    d = ImageDraw.Draw(im)
    for x, y, r in pts:
        circle(d, x, y, r, fill=(255, 246, 222))
    return im


def shape(im, pts, c):
    ImageDraw.Draw(im).polygon([(x * K, y * K) for x, y in pts], fill=hexc(c))


def box(im, x0, y0, x1, y1, c):
    shape(im, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], c)


def sea(im, bands):
    """bands of water, each with a gentle wavy top edge"""
    for k, (y, c, h) in enumerate(bands):
        shape(im, [(x, y + h * math.sin(x / 82 + k * 1.7)) for x in range(0, N + 9, 8)] + [(N, N), (0, N)], c)
    return im


def palm(im, x, y, h, lean, leaf, trunk):
    """a palm: foot at x, y"""
    tx, ty = x + lean, y - h
    out = curve((x - 9, y), (x + lean * 0.25, y - h * 0.6), (tx - 5, ty))
    back = curve((tx + 5, ty), (x + lean * 0.25 + 12, y - h * 0.6), (x + 11, y))
    shape(im, out + back, trunk)
    for ang, ln in ((-168, 1), (-140, 1.02), (-100, 0.8), (-60, 0.9), (-28, 1.05), (4, 1), (172, 0.85)):
        a = math.radians(ang)
        L = 118 * ln
        ex, ey = tx + L * math.cos(a), ty + L * math.sin(a) + 52
        mx, my = tx + L * 0.55 * math.cos(a), ty + L * 0.75 * math.sin(a) - 26
        shape(im, curve((tx, ty), (mx, my - 14), (ex, ey)) + curve((ex, ey), (mx, my + 22), (tx, ty + 8)), leaf)


def villa(im, x, y, s, roof, wall, post):
    """a thatched overwater villa on stilts; x, y = middle of its floor"""
    for dx in (-72, -26, 26, 72):
        box(im, x + dx * s - 5 * s, y, x + dx * s + 5 * s, y + 74 * s, post)
    box(im, x - 104 * s, y - 6 * s, x + 104 * s, y + 9 * s, post)
    box(im, x - 70 * s, y - 62 * s, x + 70 * s, y - 6 * s, wall)
    box(im, x - 20 * s, y - 50 * s, x + 20 * s, y - 6 * s, '#FFE3A3')
    shape(im, curve((x - 112 * s, y - 54 * s), (x - 34 * s, y - 96 * s), (x - 8 * s, y - 176 * s)) + curve((x + 8 * s, y - 176 * s), (x + 34 * s, y - 96 * s), (x + 112 * s, y - 54 * s)), roof)


def maldives(im, round_=False):
    """overwater villas on their jetty, a sandbank, and the seaplane coming in"""
    sea(im, ((610, '#1FB6C4', 5), (742, '#4FD3CF', 9), (880, '#A5EBDD', 12)))
    box(im, 640, 640, N, 652, '#7A4A2B')
    for x, s in ((930, 1.08), (752, 0.92)):
        villa(im, x, 640, s, '#8A5530', '#F3D9AE', '#7A4A2B')
    shape(im, curve((0, 872), (250, 846), (520, N + 6)) + [(0, N + 6)], '#FBE7BE')
    palm(im, 120, 890, 262, 74, '#0F7F62', '#7A4A2B')
    # a Twin Otter on floats, seen from the side, nose to the left
    # further in and smaller where the launcher cuts a circle (Android)
    px, py, ps = (738, 252, 0.84) if round_ else (806, 236, 1.18)
    f = lambda pts: [(px + x * ps, py + y * ps) for x, y in pts]
    shape(im, f([(-92, 2), (-80, -12), (-52, -26), (20, -28), (104, -12), (132, -62), (152, -62), (142, -4), (112, 6), (10, 18), (-70, 16)]), '#FFFFFF')
    shape(im, f([(104, -12), (132, -62), (152, -62), (142, -4), (112, 6)]), '#E8453C')
    shape(im, f([(-92, 2), (142, -6), (112, 6), (10, 18), (-70, 16)]), '#E8453C')
    shape(im, f([(-78, -14), (-54, -25), (-46, -25), (-46, -10), (-80, -8)]), '#23557A')
    for x in (-32, -12, 8, 28):
        shape(im, f([(x, -21), (x + 11, -21), (x + 11, -10), (x, -10)]), '#23557A')
    shape(im, f([(-58, -42), (34, -42), (44, -34), (-50, -32)]), '#D7E6EE')
    shape(im, f([(-74, -46), (-56, -48), (-34, -40), (-56, -33), (-74, -35)]), '#23557A')
    for x in (-40, 34):
        shape(im, f([(x, 14), (x + 6, 14), (x + 6, 40), (x, 40)]), '#D7E6EE')
    shape(im, f([(-88, 36), (-74, 34), (70, 36), (78, 42), (50, 52), (-64, 52)]), '#FFFFFF')
    return im


def bali(im):
    """the gates of heaven: a split gate of carved stone with Mount Agung between its halves"""
    shape(im, curve((60, 890), (560, 740), (672, 470)) + [(690, 484), (706, 472), (720, 482)] + curve((734, 470), (840, 740), (1340, 890)), '#C9574A')
    shape(im, [(690, 484), (706, 472), (720, 482)] + curve((734, 470), (840, 740), (1340, 890)) + [(760, 890), (716, 700), (736, 590)], '#A8413F')
    cx, gap = 704, 74
    dark, mid, lit = '#3D1733', '#6A2A4A', '#9C4456'
    tiers = ((30, 214), (50, 276), (74, 342), (100, 416), (128, 498), (158, 590), (190, 694))
    for side in (-1, 1):
        i = cx + side * gap
        at = lambda w: i + side * w
        shape(im, [(i, 150), (at(16), 214), (i, 214)], dark)
        for k, (w, y) in enumerate(tiers):
            y2 = tiers[k + 1][1] if k + 1 < len(tiers) else 824
            # each storey: a cornice with a turned-up corner, then a carved wall
            shape(im, [(i, y), (at(w + 2), y), (at(w + 14), y - 30), (at(w + 22), y + 4), (at(w + 10), y + 22), (i, y + 22)], mid)
            shape(im, [(i, y + 22), (at(w), y + 22), (at(w + 4), y2), (i, y2)], dark)
            if y2 - y > 60:
                shape(im, [(at(12), y + 36), (at(w - 8), y + 36), (at(w - 8), y + 44), (at(12), y + 44)], lit)
        box(im, min(i, at(226)), 818, max(i, at(226)), 846, mid)
        box(im, min(i, at(246)), 846, max(i, at(246)), 900, dark)
    for k in range(4):
        box(im, cx - 78 - k * 12, 824 + k * 22, cx + 78 + k * 12, 847 + k * 22, (lit, mid)[k % 2])
    box(im, 0, 896, N, N, '#2A0F26')
    palm(im, 86, 912, 250, 46, '#2E3B2A', '#2A0F26')
    return im


def prang(im, x, base, h, c, hi, fat=1.0):
    """a tower of Wat Arun: rounded corn-cob top on steep steps that flare at the foot (outline taken from a photo)"""
    prof = ((0.045, 0.004), (0.05, 0.02), (0.075, 0.036), (0.13, 0.05), (0.25, 0.062), (0.285, 0.066), (0.29, 0.088), (0.32, 0.088), (0.325, 0.078), (0.43, 0.092), (0.435, 0.112), (0.46, 0.112), (0.465, 0.104),
            (0.57, 0.128), (0.575, 0.152), (0.6, 0.152), (0.605, 0.146), (0.7, 0.178), (0.705, 0.206), (0.73, 0.206), (0.735, 0.2), (0.83, 0.244), (0.835, 0.276), (0.86, 0.276), (0.865, 0.27), (1, 0.33))
    side = [(x + w * h * fat, base - h + t * h) for t, w in prof]
    shape(im, side + [(2 * x - a, b) for a, b in reversed(side)], c)
    box(im, x - h * 0.006, base - h, x + h * 0.006, base - h * 0.94, c)
    for t, w in ((0.13, 0.05), (0.19, 0.057), (0.25, 0.062), (0.305, 0.088), (0.448, 0.112), (0.588, 0.152), (0.718, 0.206), (0.848, 0.276)):
        box(im, x - w * h * fat * 0.92, base - h + t * h - h * 0.006, x + w * h * fat * 0.92, base - h + t * h + h * 0.006, hi)
    if h > 400:  # the niche in the middle, and the stair
        shape(im, [(x - 13, base - h * 0.585), (x - 13, base - h * 0.63), (x, base - h * 0.665), (x + 13, base - h * 0.63), (x + 13, base - h * 0.585)], hi)
        shape(im, [(x - 11, base - h * 0.4), (x + 11, base - h * 0.4), (x + 22, base), (x - 22, base)], hi)


def bangkok(im):
    """Wat Arun, the temple of dawn, across the river, with a longtail boat"""
    d = ImageDraw.Draw(im)
    circle(d, 762, 470, 200, fill=hexc('#FFCB69'))
    for x, h in ((566, 330), (958, 330), (636, 270), (892, 270)):
        prang(im, x, 806, h, '#7A3160', '#D06A7C', 0.62)
    prang(im, 762, 806, 676, '#4A1A4C', '#F0A85A', 0.86)
    box(im, 0, 800, N, N, '#31123F')
    for y, x0, x1 in ((836, 640, 900), (868, 690, 960), (902, 600, 860), (936, 700, 940), (842, 60, 240)):
        d.rounded_rectangle([x0 * K, y * K, x1 * K, (y + 10) * K], radius=5 * K, fill=hexc('#F0A85A' if x0 > 500 else '#6B2A5B'))
    # longtail boat: low hull, tall prow with its garland, a canopy
    hull = curve((92, 868), (230, 934), (420, 906)) + curve((420, 906), (478, 890), (512, 806)) + [(526, 810)] + curve((526, 810), (508, 916), (430, 948)) + curve((430, 948), (210, 966), (92, 868))
    shape(im, hull, '#B4632F')
    shape(im, curve((110, 886), (230, 946), (428, 922)) + curve((428, 922), (420, 940), (404, 950)) + curve((404, 950), (220, 962), (110, 886)), '#7C3B22')
    shape(im, [(490, 852), (518, 858), (513, 880), (482, 872)], '#FF5D8F')
    shape(im, [(486, 868), (514, 876), (508, 896), (476, 886)], '#FFD25E')
    shape(im, curve((176, 846), (270, 816), (372, 846)) + [(372, 858), (176, 858)], '#1F8A70')
    for x in (190, 272, 354):
        box(im, x, 856, x + 6, 916, '#E9C9A0')
    return im


def borabora(im):
    """Mount Otemanu as it is seen from the resorts across the lagoon (outline taken from a photo)"""
    o = [(1150, 160), (1200, 148), (1250, 150), (1281, 136), (1295, 129), (1330, 127), (1352, 122), (1360, 109), (1369, 103), (1378, 96), (1387, 96), (1391, 84), (1394, 71), (1399, 63), (1405, 63), (1410, 70), (1414, 83), (1421, 97),
         (1430, 103), (1437, 110), (1449, 121), (1463, 131), (1484, 136), (1497, 141), (1512, 143), (1530, 151), (1560, 153), (1610, 158)]
    f = lambda x, y: (800 + (x - 1402) * 3.5, 232 + (y - 63) * 3.32)
    shape(im, [f(*q) for q in o] + [(1100, 660), (-60, 660)], '#1E5B45')
    # sunlit green on the left of each ridge, bare rock at the top
    shape(im, [f(*q) for q in ((1281, 136), (1295, 129), (1330, 127), (1352, 122), (1360, 109), (1369, 103), (1378, 96), (1387, 96), (1384, 112), (1392, 126), (1380, 142), (1386, 158), (1360, 172), (1330, 176), (1290, 168), (1240, 170), (1180, 166), (1150, 160), (1200, 148), (1250, 150))], '#2F8A5B')
    shape(im, [f(*q) for q in ((1387, 96), (1391, 84), (1394, 71), (1399, 63), (1405, 63), (1410, 70), (1414, 83), (1421, 97), (1430, 103), (1437, 110), (1428, 114), (1419, 110), (1411, 122), (1402, 108), (1394, 116), (1385, 110))], '#4B5B63')
    shape(im, [f(*q) for q in ((1387, 96), (1391, 84), (1394, 71), (1399, 63), (1402, 63), (1400, 78), (1403, 90), (1398, 104), (1392, 112), (1385, 108))], '#82949B')
    shape(im, [f(*q) for q in ((1449, 121), (1463, 131), (1484, 136), (1470, 146), (1476, 160), (1456, 172), (1446, 156), (1452, 140))], '#2A7A53')
    sea(im, ((630, '#0F8FC7', 3), (700, '#19B9D4', 8), (820, '#5FDCD8', 10), (932, '#F7E6BF', 10)))
    box(im, 850, 672, N, 680, '#6B4327')
    for x in (905, 1000):
        villa(im, x, 672, 0.6, '#8A5530', '#F3D9AE', '#6B4327')
    palm(im, 170, 960, 300, -56, '#0E6B4A', '#6B4327')
    palm(im, 205, 960, 214, 62, '#138058', '#6B4327')
    return im


def iceland(im):
    """northern lights over a snowy mountain"""
    glow = Image.new('RGBA', (W // 3, W // 3), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for k, (y, h, c) in enumerate(((300, 300, (62, 240, 170)), (210, 240, (70, 215, 200)), (420, 230, (150, 110, 235)))):
        for x in range(-20, N + 20, 3):
            yy = y + 70 * math.sin(x / 170 + k * 1.3) + 22 * math.sin(x / 57 + k)
            hh = h * (0.72 + 0.28 * math.sin(x / 41 + k * 2))
            for t in range(24):
                q = t / 24
                d.line([(x, yy - hh * q), (x, yy - hh * (q + 1 / 24))], fill=c + (int(150 * (1 - q) ** 1.6),), width=4)
    glow = glow.filter(ImageFilter.GaussianBlur(7)).resize((W, W), Image.BICUBIC)
    im = im.convert('RGBA')
    im.alpha_composite(glow)
    im = im.convert('RGB')
    stars(im, [(700, 110, 5), (930, 180, 4.5), (860, 70, 4), (130, 120, 4.5), (90, 520, 4.5)])
    # Kirkjufell: the church-shaped mountain, dark rock with snow lying on its level ledges and thick at the top
    ridge = [(400, 862), (470, 822), (540, 760), (592, 688), (636, 604), (680, 520), (716, 454), (746, 408), (770, 388), (794, 394), (816, 430), (840, 490), (866, 560), (898, 640), (938, 724), (990, 802), (1056, 862)]
    m = mask(lambda q: q.polygon([(x * K, y * K) for x, y in ridge], fill=255))
    im.paste(sky([(0.36, '#5C82A6'), (0.86, '#27506F')]), (0, 0), m)
    jag = lambda x, k: 7 * math.sin(x / 9.1 + k * 2.1) + 5 * math.sin(x / 4.3 + k) + 9 * math.sin(x / 31 + k * 1.7)
    ledges = mask(lambda q: [q.polygon([(x * K, (y + (x - 770) * 0.05 + jag(x, k) * 0.35) * K) for x in range(380, 1070, 5)] + [(x * K, (y + t + (x - 770) * 0.05 + jag(x, k + 3) * 0.8) * K) for x in range(1069, 379, -5)], fill=255)
                              for k, (y, t) in enumerate(((330, 142), (500, 20), (548, 13), (596, 18), (648, 10), (700, 15), (760, 9), (812, 12)))])
    paint(im, ImageChops.multiply(m, ledges), '#EAF4FA')
    dark = mask(lambda q: q.polygon([(x * K, y * K) for x, y in ridge[8:] + [(862, 862), (818, 740), (834, 620), (790, 500)]], fill=120))
    paint(im, ImageChops.multiply(m, dark), '#12304C')
    shape(im, curve((0, 742), (120, 690), (300, 800)) + [(300, 900), (0, 900)], '#6F93B3')
    shape(im, curve((0, 742), (120, 690), (300, 800)) + curve((300, 812), (130, 716), (0, 760)), '#EAF4FA')
    box(im, 0, 846, N, N, '#12324F')
    for y, x0, x1, c in ((872, 640, 940, '#3FA99A'), (902, 720, 990, '#2C7F86'), (934, 660, 880, '#3FA99A')):
        ImageDraw.Draw(im).rounded_rectangle([x0 * K, y * K, x1 * K, (y + 11) * K], radius=5 * K, fill=hexc(c))
    # its waterfall in front, falling over a dark ledge into a pool
    shape(im, [(0, 796), (70, 786), (150, 792), (226, 806), (318, 800), (410, 822), (500, 862), (556, 930), (600, N), (0, N)], '#0A1C30')
    for x0, w0, w1, t in ((104, 26, 44, 789), (166, 12, 24, 795), (212, 34, 58, 804), (318, 16, 30, 801)):
        fall = curve((x0, t), (x0 - 2, t + 60), (x0 - (w1 - w0) / 2, 948)) + curve((x0 - (w1 - w0) / 2 + w1, 948), (x0 + w0 + 2, t + 60), (x0 + w0, t))
        shape(im, fall, '#DDF1FA')
        for q in (0.3, 0.62):
            shape(im, [(x0 + w0 * q, t + 10), (x0 + w0 * q + 3, t + 10), (x0 + w0 * q + 3, 940), (x0 + w0 * q - 2, 940)], '#9CCBE0')
    shape(im, curve((20, 966), (220, 918), (430, 966)) + [(470, N), (0, N)], '#2F7C9C')
    for x, y, r in ((92, 946, 17), (122, 940, 20), (152, 946, 15), (206, 942, 19), (236, 938, 23), (268, 944, 17), (320, 946, 15), (342, 948, 11)):
        circle(ImageDraw.Draw(im), x, y, r, fill=hexc('#DDF1FA'))
    return im


def london(im):
    """Big Ben and the Houses of Parliament, a red bus on the bridge (proportions taken from a photo)"""
    d = ImageDraw.Draw(im)
    stone, shade, roof, line = '#E3B768', '#B98543', '#39456B', '#8F6233'
    # Parliament
    box(im, 0, 716, 700, 860, stone)
    for x in range(8, 700, 26):
        box(im, x, 738, x + 9, 790, line)
        shape(im, [(x + 11, 718), (x + 16, 694), (x + 21, 718)], shade)
    box(im, 64, 560, 154, 860, stone)
    box(im, 130, 560, 154, 860, shade)
    for x in (64, 94, 124, 154):
        shape(im, [(x - 7, 566), (x, 528), (x + 7, 566)], shade)
    for y in (596, 650):
        for x in (78, 104):
            box(im, x, y, x + 13, y + 40, line)
    box(im, 106, 470, 110, 540, roof)
    shape(im, [(110, 472), (146, 480), (110, 494)], '#D8232A')
    # the Elizabeth Tower
    x = 800
    box(im, x - 55, 484, x + 55, 864, stone)
    box(im, x + 30, 484, x + 55, 864, shade)
    for dx in (-40, -22, -4, 14):
        box(im, x + dx, 520, x + dx + 8, 846, '#C99A50')
    for y in (590, 676, 762):
        box(im, x - 55, y, x + 55, y + 9, shade)
    box(im, x - 63, 360, x + 63, 486, stone)
    box(im, x + 40, 360, x + 63, 486, shade)
    box(im, x - 69, 480, x + 69, 494, line)
    box(im, x - 69, 352, x + 69, 366, line)
    circle(d, x, 424, 52, fill=hexc(roof))
    circle(d, x, 424, 45, fill=hexc('#FFF8E6'))
    for k in range(12):
        a = math.radians(k * 30)
        d.line([((x + 34 * math.cos(a)) * K, (424 + 34 * math.sin(a)) * K), ((x + 41 * math.cos(a)) * K, (424 + 41 * math.sin(a)) * K)], fill=hexc(roof), width=5 * K)
    d.line([(x * K, 424 * K), (x * K, 390 * K)], fill=hexc(roof), width=7 * K)
    d.line([(x * K, 424 * K), ((x + 24) * K, 436 * K)], fill=hexc(roof), width=8 * K)
    # belfry, roof, lantern, spire
    box(im, x - 58, 306, x + 58, 354, stone)
    for dx in (-46, -27, -8, 11, 30):
        shape(im, [(x + dx, 352), (x + dx, 322), (x + dx + 7.5, 312), (x + dx + 15, 322), (x + dx + 15, 352)], roof)
    for sgn in (-1, 1):
        shape(im, [(x + sgn * 62, 308), (x + sgn * 56, 268), (x + sgn * 50, 308)], shade)
    shape(im, curve((x - 58, 308), (x - 36, 270), (x - 30, 232)) + curve((x + 30, 232), (x + 36, 270), (x + 58, 308)), roof)
    box(im, x - 32, 198, x + 32, 234, stone)
    for dx in (-24, -5, 14):
        box(im, x + dx, 206, x + dx + 10, 230, roof)
    shape(im, curve((x - 34, 200), (x - 12, 160), (x - 3, 104)) + curve((x + 3, 104), (x + 12, 160), (x + 34, 200)), roof)
    circle(d, x, 102, 7, fill=hexc(stone))
    box(im, x - 2.5, 70, x + 2.5, 100, stone)
    # Westminster Bridge and the bus
    box(im, 0, 856, N, 880, '#3F7D68')
    box(im, 0, 880, N, N, '#1D3350')
    for cx in (120, 400, 680, 960):
        d.pieslice([(cx - 122) * K, 900 * K, (cx + 122) * K, 1130 * K], 180, 360, fill=hexc('#7FA9C9'))
        d.pieslice([(cx - 108) * K, 916 * K, (cx + 108) * K, 1130 * K], 180, 360, fill=hexc('#35597F'))
    d.rounded_rectangle([196 * K, 736 * K, 392 * K, 850 * K], radius=13 * K, fill=hexc('#D8232A'))
    box(im, 196, 790, 392, 797, '#FFFFFF')
    for wx in (208, 244, 280, 316, 352):
        box(im, wx, 750, wx + 28, 780, '#CFE6F5')
        box(im, wx, 804, wx + 28, 830, '#CFE6F5')
    for wx in (236, 352):
        circle(d, wx, 850, 17, fill=hexc('#14203A'))
        circle(d, wx, 850, 7, fill=hexc('#CFD6E2'))
    return im


def newyork(im):
    """the Empire State Building, the Chrysler Building and the Statue of Liberty"""
    back, front, line, lit = '#3C4B86', '#17234A', '#33457C', '#FFD25E'
    d = ImageDraw.Draw(im)
    for x0, w, y in ((236, 60, 742), (300, 74, 700), (380, 58, 758), (444, 78, 716), (528, 70, 668), (604, 66, 610), (978, 60, 640)):
        box(im, x0, y, x0 + w, N, back)
    box(im, 230, 800, N, N, back)

    # Chrysler Building: slim shaft, the crown of arches with its lit triangles, the needle
    x = 932
    box(im, x - 46, 520, x + 46, N, '#25356A')
    box(im, x - 60, 700, x + 60, N, '#25356A')
    for dx in (-26, 0, 26):
        box(im, x + dx - 3, 548, x + dx + 3, 900, '#4A5CA0')
    for k in range(5):
        w, y = 46 - k * 9, 520 - k * 34
        d.ellipse([(x - w) * K, (y - w * 1.55) * K, (x + w) * K, (y + w * 1.55) * K], fill=hexc('#25356A' if k % 2 == 0 else '#33457C'))
    for k, n in enumerate((5, 4, 3, 2)):
        w, y = 40 - k * 9, 506 - k * 35
        for i in range(n):
            a = math.radians(180 + 180 * (i + 0.5) / n)
            tx, ty = x + w * 0.78 * math.cos(a), y + w * 1.15 * math.sin(a)
            shape(im, [(tx - 5, ty + 8), (tx + 5, ty + 8), (tx, ty - 9)], lit)
    shape(im, [(x - 8, 372), (x, 214), (x + 8, 372)], '#25356A')

    # Empire State Building: its real setbacks, the mast and the antenna
    x = 768
    for w, y in ((122, 836), (86, 722), (60, 430), (50, 366), (39, 322)):
        box(im, x - w, y, x + w, N, front)
    for dx in (-39, -20, 0, 20, 39):
        box(im, x + dx - 4, 452, x + dx + 4, 716, line)
    for dx in (-68, -39, -20, 0, 20, 39, 68):
        box(im, x + dx - 4, 744, x + dx + 4, 900, line)
    box(im, x - 39, 322, x + 39, 334, lit)
    box(im, x - 50, 366, x + 50, 376, lit)
    box(im, x - 60, 430, x + 60, 440, lit)
    for dx in (-24, -8, 8, 24):
        box(im, x + dx - 3, 340, x + dx + 3, 362, lit)
    shape(im, [(x - 27, 322), (x - 19, 296), (x - 15, 232), (x + 15, 232), (x + 19, 296), (x + 27, 322)], front)
    box(im, x - 5, 240, x + 5, 316, lit)
    d.ellipse([(x - 15) * K, 212 * K, (x + 15) * K, 250 * K], fill=hexc(front))
    box(im, x - 5, 160, x + 5, 218, front)
    shape(im, [(x - 3, 162), (x, 84), (x + 3, 162)], front)

    # the harbour, with the Statue of Liberty
    box(im, 0, 896, N, N, '#101A3C')
    for y, x0, x1, c in ((924, 640, 900, '#E0846F'), (954, 560, 780, '#E0846F'), (930, 330, 520, line), (966, 380, 600, line)):
        d.rounded_rectangle([x0 * K, y * K, x1 * K, (y + 10) * K], radius=5 * K, fill=hexc(c))
    x, g, dk = 146, '#7FD1B4', '#4FA38C'
    shape(im, [(x - 96, 940), (x - 78, 908), (x + 78, 908), (x + 96, 940)], '#0B132E')
    shape(im, [(x - 50, 910), (x - 38, 842), (x + 38, 842), (x + 50, 910)], '#C9A98A')
    box(im, x - 44, 834, x + 44, 846, '#E2C6A6')
    shape(im, [(x - 32, 836), (x - 27, 770), (x - 25, 716), (x - 14, 694), (x + 14, 694), (x + 25, 716), (x + 25, 770), (x + 33, 836)], g)
    for x0, x1 in ((-14, -20), (2, 0), (15, 19)):
        shape(im, [(x + x0 - 2, 740), (x + x0 + 3, 740), (x + x1 + 4, 836), (x + x1 - 4, 836)], dk)
    shape(im, [(x + 12, 700), (x + 25, 716), (x + 45, 640), (x + 32, 634)], g)
    box(im, x + 27, 624, x + 51, 636, g)
    shape(im, curve((x + 30, 624), (x + 26, 602), (x + 41, 580)) + curve((x + 41, 580), (x + 56, 604), (x + 48, 624)), lit)
    shape(im, [(x - 38, 732), (x - 22, 724), (x - 14, 766), (x - 30, 774)], dk)
    dot2 = lambda cx, cy, r, c: circle(d, cx, cy, r, fill=hexc(c))
    dot2(x, 678, 16, g)
    for a in (-160, -135, -110, -90, -70, -45, -20):
        t = math.radians(a)
        shape(im, [(x + 15 * math.cos(t - 0.2), 670 + 15 * math.sin(t - 0.2)), (x + 35 * math.cos(t), 670 + 35 * math.sin(t)), (x + 15 * math.cos(t + 0.2), 670 + 15 * math.sin(t + 0.2))], g)
    return im


# ---------- the three flight icons, a plane and no key (Oliver, 25 Dec 2026): sunset, night, day ----------
PX, PY, PS = 548, 436, 3.35


def on_plane(x, y):
    """a point on the plane (nose up, 100 = nose to middle) on the 1024 grid, turned 45"""
    a = math.radians(45)
    return PX + (x * math.cos(a) - y * math.sin(a)) * PS, PY + (x * math.sin(a) + y * math.cos(a)) * PS


def clear():
    return Image.new('RGBA', (W, W), (0, 0, 0, 0))


def haze(im, alpha, c):
    """lays a soft shape down in one flat colour, so its edges never go muddy"""
    b = Image.new('RGBA', (W, W), hexc(c) + (0,))
    b.putalpha(alpha)
    im.alpha_composite(b)


def cloud_row(im, c, dy=0, flip=False):
    l = clear()
    d = ImageDraw.Draw(l)
    for x, y, r in ((60, 960, 150), (230, 1000, 170), (430, 1015, 140), (620, 1040, 170), (820, 1000, 150), (990, 960, 170)):
        circle(d, N - x if flip else x, y + dy, r, fill=hexc(c) + (255,))
    im.alpha_composite(l)


def trail(im, c, a):
    """widens and fades away from the tail"""
    l = clear()
    ImageDraw.Draw(l).polygon([(x * K, y * K) for x, y in (on_plane(*p) for p in ((-9, 84), (9, 84), (30, 330), (-30, 330)))], fill=hexc(c) + (255,))
    (x0, y0), (x1, y1) = on_plane(0, 84), on_plane(0, 250)
    n = 128
    f = Image.new('L', (n, n))
    px = f.load()
    length = (x1 - x0) ** 2 + (y1 - y0) ** 2
    for j in range(n):
        for i in range(n):
            t = ((i * 8 - x0) * (x1 - x0) + (j * 8 - y0) * (y1 - y0)) / length
            px[i, j] = round(a * max(0, min(1, 1 - t * 0.75)))
    l.putalpha(ImageChops.multiply(l.getchannel('A'), f.resize((W, W), Image.BICUBIC)))
    im.alpha_composite(l)


def big_plane(c):
    l = clear()
    plane(ImageDraw.Draw(l), PX, PY, PS, c, 45)
    # corners just softened, as the plane is the hero
    a = l.getchannel('A').filter(ImageFilter.GaussianBlur(5 * K)).point(lambda v: max(0, min(255, (v - 118) * 12)))
    o = Image.new('RGBA', (W, W), hexc(c) + (255,))
    o.putalpha(a)
    return o


def lamp(im, x, y, r, c, core):
    g = Image.new('L', (W, W), 0)
    ImageDraw.Draw(g).ellipse([(x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K], fill=235)
    haze(im, g.resize((512, 512)).filter(ImageFilter.GaussianBlur(r * 0.21)).resize((W, W), Image.BICUBIC), c)
    d = ImageDraw.Draw(im)
    circle(d, x, y, core * 1.7, fill=hexc(c) + (255,))
    circle(d, x, y, core * 0.8, fill=(255, 255, 255, 255))


def day_flight():
    im = sky([(0, '#1767C2'), (0.6, '#5DB4F0'), (1, '#BFE4FB')]).convert('RGBA')
    trail(im, '#FFFFFF', 150)
    cloud_row(im, '#EAF6FF')
    p = big_plane('#FFFFFF')
    return im, p, p, 60


def night_flight():
    im = sky([(0, '#070C26'), (0.55, '#18235A'), (1, '#3C4C93')]).convert('RGBA')
    d = ImageDraw.Draw(im)
    for x, y, r in ((120, 130, 7), (250, 70, 4), (330, 190, 5.5), (95, 330, 4.5), (210, 430, 6.5), (70, 560, 5), (480, 90, 4), (905, 455, 6), (960, 300, 4), (850, 620, 5), (955, 700, 4), (600, 745, 4.5), (170, 650, 4), (700, 60, 5), (945, 90, 6.5), (410, 300, 3.5), (770, 730, 3.5)):
        circle(d, x, y, r, fill=(255, 246, 222, 255))
    trail(im, '#C9D6FF', 105)
    cloud_row(im, '#5C6DB4', -26, True)
    cloud_row(im, '#8C9BD6', 18)
    p = big_plane('#EEF2FF')
    lit = p.copy()
    # as on a real plane: red on the left wing, green on the right, white at the tail
    for x, y, r, c, core in ((-90, 33, 46, '#FF3B3B', 10), (90, 33, 46, '#2BE07A', 10), (0, 84, 40, '#FFFFFF', 8), (0, -92, 30, '#FFE9A8', 6)):
        lamp(lit, *on_plane(x, y), r, c, core)
    d = ImageDraw.Draw(lit)
    for y in range(-60, 50, 14):
        for x in (-6.5, 6.5):
            circle(d, *on_plane(x, y), 4.6, fill=hexc('#FFC24D') + (255,))
    return im, lit, p, 110


def sunset_flight():
    im = sky([(0, '#43277F'), (0.3, '#B23F86'), (0.58, '#FF6F5B'), (0.82, '#FFB257'), (1, '#FFD98A')]).convert('RGBA')
    g = Image.new('L', (W, W), 0)
    circle(ImageDraw.Draw(g), 400, 690, 330, fill=190)
    haze(im, g.resize((512, 512)).filter(ImageFilter.GaussianBlur(50)).resize((W, W), Image.BICUBIC), '#FFC27A')
    circle(ImageDraw.Draw(im), 400, 720, 215, fill=hexc('#FFE3A0') + (255,))
    trail(im, '#FFF3E2', 165)
    cloud_row(im, '#E8698A', -34, True)
    cloud_row(im, '#FFC9B8', 14)
    p = big_plane('#FFFFFF')
    return im, p, p, 75


NAVY, CORAL, PALE = '#1B2A42', '#EC7A59', '#F6EBDD'
CREAM = lambda: sky([(0, '#F8F2E2'), (1, '#E1D9C2')], 45)
MIDNIGHT = lambda: sky([(0, '#2A3F63'), (1, '#121D31')], 45)


def two_clouds(im, near, far):
    im = im.convert('RGBA')
    cloud_row(im, far, 34, True)
    cloud_row(im, near, 84)
    return im


def sunset_sky():
    im = sky([(0, '#43277F'), (0.3, '#B23F86'), (0.58, '#FF6F5B'), (0.82, '#FFB257'), (1, '#FFD98A')]).convert('RGBA')
    g = Image.new('L', (W, W), 0)
    circle(ImageDraw.Draw(g), 400, 420, 330, fill=190)
    haze(im, g.resize((512, 512)).filter(ImageFilter.GaussianBlur(50)).resize((W, W), Image.BICUBIC), '#FFC27A')
    return two_clouds(im, '#FFC9B8', '#E8698A')


def maldives_icon():
    scene = lambda r=False: maldives(sky([(0, '#49B7E8'), (0.6, '#CFF1F5'), (1, '#CFF1F5')]), r)
    k = key('#FFFFFF', '#FF7A5C')
    return scene(), k, k, 70, scene(True)


def small_plane(im, c, round_=False):
    """the plane in the top right corner; round launchers (Android) cut the corners, so there it sits further in"""
    im = im.convert('RGBA')
    plane(ImageDraw.Draw(im), *((762, 258, 1.18) if round_ else (800, 222, 1.62)), c, 45)
    return im


def key_and_plane(scene, body, coin, c):
    """the key with a small plane: hotels and flights (Oliver 26 Dec 2026). The last item is the Android scene."""
    k = key(body, coin)
    return small_plane(scene(), c), k, k, 85, small_plane(scene(), c, True)


def passport_icon():
    """navy and gold, from the passport's cover (Oliver, 28 Dec 2026), with fine lines as on a banknote"""
    light, deep = sky([(0, '#F7E2AE'), (0.45, '#E2BE78'), (1, '#B98A3E')], 45), sky([(0, '#D9B064'), (1, '#A87830')], 45)

    def scene(round_=False):
        im = sky([(0, '#2A3C78'), (0.5, '#17285A'), (1, '#0E1838')], 45).convert('RGBA')
        lines = Image.new('RGBA', (W, W), (226, 190, 120, 0))
        d = ImageDraw.Draw(lines)
        for n in range(-14, 40):
            d.line([(x, n * 46 * K + 26 * K * math.sin(x / (150 * K) + n * 0.42)) for x in range(0, W + 1, 12)], fill=(226, 190, 120, 26), width=int(2.2 * K))
        im.alpha_composite(lines)
        paint(im, small_plane(Image.new('RGBA', (W, W), (0, 0, 0, 0)), '#FFFFFF', round_).getchannel('A'), light)
        return im
    k = key(deep, light)
    return scene(), k, k, 110, scene(True)


ICONS = {
    'passport': passport_icon,
    # name: (background, key), and for the flight icons what casts the shadow and how dark it is
    # A is the main icon, E its dark mode (write_main), and both can be picked too
    'main': lambda: key_and_plane(CREAM, NAVY, CORAL, NAVY),
    'midnight': lambda: key_and_plane(MIDNIGHT, PALE, CORAL, PALE),
    'coralplane': lambda: key_and_plane(CREAM, NAVY, CORAL, CORAL),
    'coralplane-dark': lambda: key_and_plane(MIDNIGHT, PALE, CORAL, CORAL),
    'original': lambda: (CREAM(), key(NAVY, CORAL)),
    'sunset': lambda: key_and_plane(sunset_sky, '#FFFFFF', '#FFC95C', '#FFFFFF'),
    'morning': lambda: key_and_plane(lambda: two_clouds(sky([(0, '#F7B79B'), (0.55, '#FCDCC4'), (1, '#FFF3E4')]), '#FFFFFF', '#FBE3D3'), NAVY, CORAL, '#FFFFFF'),
    'bluesky': lambda: key_and_plane(lambda: two_clouds(sky([(0, '#4FA6E6'), (0.6, '#A6D8F7'), (1, '#DDF1FD')]), '#FFFFFF', '#E3F3FD'), NAVY, CORAL, '#FFFFFF'),
    'sunsetflight': sunset_flight,
    'nightflight': night_flight,
    'dayflight': day_flight,
    'night': lambda: (stars(sky([(0, '#0B1233'), (1, '#26305F')]), [(690, 150, 7), (820, 270, 4.5), (900, 130, 5), (760, 420, 4), (905, 470, 6), (150, 690, 5.5), (270, 800, 4), (120, 880, 6.5), (420, 880, 4.5), (110, 130, 4.5), (560, 90, 4)]),
                      key('#F4ECD6', '#F0DFB4', moon)),
    'runway': lambda: (jet(sky([(0, '#1767C2'), (0.6, '#5DB4F0'), (1, '#BFE4FB')])), key('#FFFFFF', '#FF7A3D')),
    # white snow on a white sky was hard to see; pink dawn from 1.7.5 (Oliver 26 Dec 2026)
    'fuji': lambda: (fuji(sky([(0, '#F0708F'), (0.5, '#FBA9A0'), (1, '#FFDDB8')]), '#34407F', '#7C74B4'), key('#FFFFFF', '#C8102E')),
    'maldives': lambda: maldives_icon(),
    'bali': lambda: (bali(sky([(0, '#F2643D'), (0.5, '#FFB057'), (0.85, '#FFE0A0'), (1, '#FFE0A0')])), key('#FFF6E3', '#1F8A70')),
    'bangkok': lambda: (bangkok(sky([(0, '#5B2A86'), (0.45, '#D9557A'), (0.8, '#FF9A56'), (1, '#FF9A56')])), key('#FFF3DC', '#FFC23D')),
    'borabora': lambda: (borabora(sky([(0, '#2E8FE0'), (0.6, '#A9DEF7'), (1, '#A9DEF7')])), key('#FFFFFF', '#F2438C')),
    'iceland': lambda: (iceland(sky([(0, '#071633'), (0.7, '#123A5C'), (1, '#123A5C')])), key('#F3FAFF', '#6FF0C0')),
    'london': lambda: (london(sky([(0, '#3F6FB5'), (0.5, '#F2A58E'), (0.8, '#FFD9B0'), (1, '#FFD9B0')])), key('#FFFFFF', '#D8232A')),
    'newyork': lambda: (newyork(sky([(0, '#2B3A7D'), (0.45, '#E0647A'), (0.8, '#FFB36B'), (1, '#FFB36B')])), key('#FFFFFF', '#FFC61A')),
    'black': lambda: (sky([(0, '#1C1C1F'), (1, '#000000')], 45), key('#FFFFFF', '#E8531B')),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    small = Image.open(ROOT / 'assets' / 'images' / 'icon.png').convert('RGB')
    (OUT / 'small').mkdir(exist_ok=True)
    small.resize((264, 264), Image.LANCZOS).save(OUT / 'small' / 'classic.png', optimize=True)
    only = sys.argv[1:]
    for name, make in ICONS.items():
        if only and name not in only:
            continue
        bg, k, *cast = make()
        caster, dark, *own = cast or (k, 70)
        bg = bg.convert('RGB')
        android = own[0].convert('RGB') if own else bg
        # a soft shadow lifts the key off its scene
        sh = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        sh.putalpha(caster.getchannel('A').point(lambda v: v * dark // 255))
        sh = ImageChops.offset(sh, 0, 12 * K).filter(ImageFilter.GaussianBlur(16 * K))
        full = bg.convert('RGBA')
        full.alpha_composite(sh)
        full.alpha_composite(k)
        full.convert('RGB').resize((N, N), Image.LANCZOS).save(OUT / f'{name}.png', optimize=True)
        full.convert('RGB').resize((264, 264), Image.LANCZOS).save(OUT / 'small' / f'{name}.png', optimize=True)
        # Android: the scene, and the key at the size of the store icon's own Android layer (inside the 66/108 safe circle)
        # a launcher shows the middle two thirds of the scene layer, so the scene is drawn that size with its edges carried on
        if name.endswith('-dark'):  # iPhone's dark mode only
            (OUT / 'small' / f'{name}.png').unlink()
            continue
        inner = android.resize((288, 288), Image.LANCZOS)
        wide = Image.new('RGB', (432, 432))
        wide.paste(inner.crop((0, 0, 288, 1)).resize((288, 72)), (72, 0))
        wide.paste(inner.crop((0, 287, 288, 288)).resize((288, 72)), (72, 360))
        wide.paste(inner, (72, 72))
        wide.paste(wide.crop((72, 0, 73, 432)).resize((72, 432)), (0, 0))
        wide.paste(wide.crop((359, 0, 360, 432)).resize((72, 432)), (360, 0))
        wide.save(OUT / f'{name}-bg.png', optimize=True)
        s = 0.664
        fg = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        k2 = k.resize((round(N * s), round(N * s)), Image.LANCZOS)
        fg.alpha_composite(k2, (172, 172))
        if own:  # Settings on Android shows circles: the picture with the plane further in, as on the Home Screen
            near = own[0].convert('RGBA')
            near.alpha_composite(sh)
            near.alpha_composite(k)
            near.convert('RGB').resize((264, 264), Image.LANCZOS).save(OUT / 'small' / f'{name}.android.png', optimize=True)
        fg.resize((432, 432), Image.LANCZOS).save(OUT / f'{name}-fg.png', optimize=True)

    if not only or 'main' in only:
        write_main()
        write_marks()


def write_main():
    """the store icon (app.json): A, E in dark mode, a white one for iPhone's tinted look and Android's themed icons"""
    img = ROOT / 'assets' / 'images'
    for a, b in (('main', 'icon-main'), ('midnight', 'icon-main-dark')):
        Image.open(OUT / f'{a}.png').save(img / f'{b}.png', optimize=True)
    # the Apple Watch cuts icons to a circle, so its plane sits further in (plugins/withStayOddsExtensions.js)
    _, k, caster, dark, near = ICONS['main']()
    sh = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    sh.putalpha(caster.getchannel('A').point(lambda v: v * dark // 255))
    near = near.convert('RGBA')
    near.alpha_composite(ImageChops.offset(sh, 0, 12 * K).filter(ImageFilter.GaussianBlur(16 * K)))
    near.alpha_composite(k)
    near.convert('RGB').resize((N, N), Image.LANCZOS).save(img / 'icon-main-watch.png', optimize=True)
    white = key('#FFFFFF', '#FFFFFF')
    t = small_plane(Image.new('RGBA', (W, W), (0, 0, 0, 255)), '#FFFFFF')
    t.alpha_composite(white)
    t.convert('RGB').resize((N, N), Image.LANCZOS).save(img / 'icon-main-tinted.png', optimize=True)
    m = small_plane(white, '#FFFFFF', True)
    r = round(N * 0.664)
    mono = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    mono.alpha_composite(m.resize((r, r), Image.LANCZOS), (172, 172))
    mono.save(img / 'android-main-monochrome.png', optimize=True)
    for layer, to in (('fg', 'foreground'), ('bg', 'background')):
        Image.open(OUT / f'main-{layer}.png').save(img / f'android-main-{to}.png', optimize=True)


def mark(body, coin, c):
    """the key and its plane on nothing, cut to its edges"""
    m = small_plane(key(body, coin), c)
    return m.crop(m.getbbox())


def write_marks():
    """every other built-in place with the logo (Oliver 26 Dec 2026: the plane was missing on the loading screen): the
    loading screen, the white logo (widgets, watch, App Clip), the iMessage icons and the website's tab icon"""
    img = ROOT / 'assets' / 'images'
    # loading screen on #0B1720: the dark mode colours. Android cuts it to a circle, so all of it stays inside one
    m = mark(PALE, CORAL, PALE)
    r = N * 0.92 / math.hypot(*m.size)
    m = m.resize((round(m.width * r), round(m.height * r)), Image.LANCZOS)
    s = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    s.alpha_composite(m, ((N - m.width) // 2, (N - m.height) // 2))
    s.save(img / 'splash-icon.png', optimize=True)
    # the white logo keeps its thin cream edge
    q = 1024
    w = Image.new('RGBA', (q, q), (0, 0, 0, 0))
    d = ImageDraw.Draw(w)
    d.rounded_rectangle([0, 0, q - 1, q - 1], 230, fill=hexc('#E9DFCB') + (255,))
    d.rounded_rectangle([9, 9, q - 10, q - 10], 222, fill=(255, 255, 255, 255))
    w.alpha_composite(small_plane(key(NAVY, CORAL), NAVY).resize((q, q), Image.LANCZOS))
    w.resize((256, 256), Image.LANCZOS).save(img / 'stayodds-logo-white.png', optimize=True)
    main_ = Image.open(img / 'icon-main.png').convert('RGBA')
    cut = Image.new('L', (N, N), 0)
    ImageDraw.Draw(cut).rounded_rectangle([0, 0, N - 1, N - 1], round(N * 0.225), fill=255)
    main_.putalpha(cut)
    for name in ('stayodds-logo', 'favicon'):
        main_.resize((192, 192), Image.LANCZOS).save(img / f'{name}.png', optimize=True)
    # iMessage: square ones are the main icon, the wide ones the same key and plane on a wide cream card
    im_dir = ROOT / 'targets' / 'messages' / 'Assets.xcassets' / 'iMessage App Icon.stickersiconset'
    mk = mark(NAVY, CORAL, NAVY)
    for f in sorted(im_dir.glob('icon-*.png')):
        fw, fh = Image.open(f).size
        if fw == fh:
            o = Image.open(img / 'icon-main.png').convert('RGB').resize((fw, fh), Image.LANCZOS)
        else:
            o = CREAM().convert('RGBA').resize((fw * 4, fh * 4), Image.LANCZOS)
            h = round(fh * 4 * 0.78)
            k = mk.resize((round(mk.width * h / mk.height), h), Image.LANCZOS)
            o.alpha_composite(k, ((o.width - k.width) // 2, (o.height - k.height) // 2))
            o = o.convert('RGB').resize((fw, fh), Image.LANCZOS)
        o.save(f, optimize=True)


if __name__ == '__main__':
    main()
