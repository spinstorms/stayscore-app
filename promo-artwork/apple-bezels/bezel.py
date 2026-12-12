from PIL import Image, ImageDraw
import numpy as np
from collections import deque
def hole(bz):
    a=np.array(bz.split()[-1]); h,w=a.shape
    seen=np.zeros_like(a,bool); q=deque([(h//2,w//2)]); seen[h//2,w//2]=True
    while q:
        y,x=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<h and 0<=nx<w and not seen[ny,nx] and a[ny,nx]<250:
                seen[ny,nx]=True; q.append((ny,nx))
    ys,xs=np.where(seen); return seen,(xs.min(),ys.min(),xs.max()+1,ys.max()+1)
def compose(bezel_path, shot, scale=1.0):
    bz=Image.open(bezel_path).convert('RGBA')
    if scale!=1.0: bz=bz.resize((int(bz.width*scale),int(bz.height*scale)),Image.LANCZOS)
    m,(x0,y0,x1,y1)=hole(bz)
    sc=shot.convert('RGBA').resize((x1-x0+4,y1-y0+4),Image.LANCZOS)
    base=Image.new('RGBA',bz.size,(0,0,0,0))
    mask=Image.fromarray((m*255).astype('uint8')).crop((x0-2,y0-2,x1+2,y1+2))
    # dilate mask a little so no gap at the glass edge
    from PIL import ImageFilter
    mask=mask.filter(ImageFilter.MaxFilter(5))
    base.paste(sc,(x0-2,y0-2),mask)
    return Image.alpha_composite(base,bz)
