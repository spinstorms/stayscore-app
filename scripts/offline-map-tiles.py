# Builds the tiles (then base64 into lib/offlineMapTiles.ts), the saved map the tent-mode flight board shows with no internet.
# Input: Natural Earth ne_50m_land.geojson (public domain). Usage: python3 scripts/offline-map-tiles.py <land.geojson> <out dir>
import json, math, sys
from PIL import Image, ImageDraw, ImageFilter
d=json.load(open(sys.argv[1]))
N=8; T=1024; S=2  # 8x8 tiles of 1024, drawn at 2x
W=N*T
def proj(lng,lat):
    lat=max(-85.0511,min(85.0511,lat))
    x=(lng+180)/360*W
    y=(1-math.log(math.tan(math.pi/4+math.radians(lat)/2))/math.pi)/2*W
    return x,y
rings=[]
for f in d['features']:
    g=f['geometry']; polys=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
    for p in polys:
        for i,r in enumerate(p):
            pts=[proj(*c) for c in r]
            xs=[a for a,b in pts]; ys=[b for a,b in pts]
            rings.append((i>0,pts,min(xs),max(xs),min(ys),max(ys)))
SEA=(17,27,38); LAND=(41,50,62); EDGE=(66,80,96)
out=sys.argv[2]
for ty in range(N):
  for tx in range(N):
    x0,y0=tx*T,ty*T
    m=Image.new('L',(T*S,T*S),0); dr=ImageDraw.Draw(m)
    e=Image.new('L',(T*S,T*S),0); de=ImageDraw.Draw(e)
    for hole,pts,a,b,c,dd in rings:
        if b<x0-2 or a>x0+T+2 or dd<y0-2 or c>y0+T+2: continue
        q=[((x-x0)*S,(y-y0)*S) for x,y in pts]
        dr.polygon(q,fill=0 if hole else 255)
        de.line(q+[q[0]],fill=255,width=3)
    m=m.resize((T,T),Image.LANCZOS); e=e.resize((T,T),Image.LANCZOS)
    img=Image.new('RGB',(T,T),SEA)
    img.paste(Image.new('RGB',(T,T),LAND),(0,0),m)
    img.paste(Image.new('RGB',(T,T),EDGE),(0,0),e)
    img=img.quantize(colors=16)
    img.save(f'{out}/t{tx}_{ty}.png')
print('done')
