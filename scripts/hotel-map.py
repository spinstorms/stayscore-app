"""assets/images/hotel-map.webp: the Map card on the simple pages. Natural Earth land (public domain, from lib/offlineMapTiles.ts)
with every StayOdds hotel as a dot. python3 scripts/hotel-map.py <a json with data.hotels: id, lat, lng>"""
import sys
import json,re,math,os
from PIL import Image,ImageDraw
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','')
src=open(R+'lib/offlineMapTiles.ts').read()
import base64,io
N=8; T=512
W=Image.new('RGB',(N*T,N*T))
rows=re.findall(r'"(iVBOR[^"]+)"',src); assert len(rows)==64,len(rows)
for n,b in enumerate(rows):
    W.paste(Image.open(io.BytesIO(base64.b64decode(b))).convert('RGB').resize((T,T),Image.LANCZOS),((n//8)*T,(n%8)*T))
size=N*T
def m(lat,lng):
    s=math.sin(math.radians(lat)); return ((lng+180)/360*size,(0.5-math.log((1+s)/(1-s))/(4*math.pi))*size)
x0,y0=m(60,-22); x1,y1=m(-36,142)
c=W.crop((int(x0),int(y0),int(x1),int(y1))); k=2*1500/c.width; c=c.resize((3000,int(c.height*k)),Image.LANCZOS)
import numpy as np
a=np.asarray(c.convert('L')).astype(float); lo,hi=np.percentile(a,2),np.percentile(a,97); f=np.clip((a-lo)/(hi-lo),0,1)[...,None]
yy=np.linspace(0,1,a.shape[0])[:,None,None]
sea=np.array([24,122,140])*(1-yy)+np.array([10,78,98])*yy; land=np.array([244,232,212])
c=Image.fromarray((sea*(1-f)+land*f).astype('uint8')); d=ImageDraw.Draw(c)
for h in json.load(open(sys.argv[1]))['data']['hotels']:
    if not isinstance(h.get('lat'),(int,float)) or not h['lat']: continue
    x,y=m(h['lat'],h['lng']); x=(x-x0)*k; y=(y-y0)*k; r=8
    d.ellipse((x-r-3,y-r-3,x+r+3,y+r+3),fill='#FFFFFF'); d.ellipse((x-r,y-r,x+r,y+r),fill='#E8501A')
c=c.resize((1500,c.height//2),Image.LANCZOS); c.save(R+'assets/images/hotel-map.webp',quality=82); print(c.size,os.path.getsize(R+'assets/images/hotel-map.webp'))
