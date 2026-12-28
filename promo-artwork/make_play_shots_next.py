import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
R=Path('/Users/oliver/Documents/Claude/stayscore-app/promo-artwork'); sys.path.insert(0,str(R))
import make_play_shots as mps
from make_play_shots import font, INK, ORANGE
def canvas(W,H):
    """Google's set has its own sky background, not the cream and peach of the iPhone set (Oliver, 28 Dec 2026)"""
    a,b,c=(226,242,250),(168,214,236),(104,176,214); g=Image.new('RGB',(1,H))
    for y in range(H):
        t=y/(H-1); p,q,k=(a,b,t/.55) if t<.55 else (b,c,(t-.55)/.45); g.putpixel((0,y),tuple(int(p[i]+(q[i]-p[i])*k) for i in range(3)))
    return g.resize((W,H)).convert('RGBA')
mps.canvas=canvas
from make_site_android_149 import framed, OPEN, SHUT, ART, clean_shield
mps.clean_status=lambda im: clean_shield(im,164,296,40,112)  # the plane and the shield beside the clock
import make_store_shots_v9 as v9; v9.ICON=R.parent/'assets'/'images'/'icon-main.png'
OUT=R/"play-next"; C=R/'captures-next'/'android'
TAB=ART/"pixel_tablet"
def tidy_tablet(im):
    """wipes the emulator's own icons beside the tablet's clock: everything after the first wide gap, up to the middle"""
    bg=im.getpixel((im.width//2,14)); y0,y1=20,84
    ink=[x for x in range(140,900) if any(sum(abs(a-b) for a,b in zip(im.getpixel((x,y)),bg))>90 for y in range(y0,y1,3))]
    end=next((a for a,b in zip(ink,ink[1:]) if b-a>14),None)
    if end: ImageDraw.Draw(im).rectangle((end+4,y0,900,y1),fill=bg)
def wide(src,a,b,W,H,skin,box):
    """one headline on one line, the framed device under it, whole"""
    im=canvas(W,H).convert('RGB'); d=ImageDraw.Draw(im); size=int(H*.066)
    while d.textlength(a+' '+b,font=font(size))>W*.9: size-=2
    f=font(size); t=d.textlength(a+' ',font=f); x=(W-t-d.textlength(b,font=f))/2; y=int(H*.045)
    d.text((x,y),a,font=f,fill=INK,anchor='lt'); d.text((x+t,y),b,font=f,fill=ORANGE,anchor='lt')
    shot=Image.open(src).convert('RGB')
    if box is None: tidy_tablet(shot)
    dv=framed(clean_shield(shot,*box) if box else shot,skin); dv=dv.crop(dv.getbbox())
    top=int(y+size*1.45); s=min(W*.94/dv.width,(H*.975-top)/dv.height); dv=dv.resize((int(dv.width*s),int(dv.height*s)),Image.LANCZOS)
    x=(W-dv.width)//2; sh=Image.new('L',im.size,0); ImageDraw.Draw(sh).rounded_rectangle((x+20,top+30,x+dv.width-20,top+dv.height-4),radius=60,fill=110)
    im.paste(Image.new('RGB',im.size,(20,58,84)),(0,0),sh.filter(ImageFilter.GaussianBlur(W*.02))); im.paste(dv,(x,top),dv); return im
def sheet(fs,o,c,h):
    I=[Image.open(f).convert('RGB') for f in fs]; I=[i.resize((int(i.width*h/i.height),h)) for i in I]; w=I[0].width+12; r=-(-len(I)//c); g=Image.new('RGB',(w*c,(h+12)*r),'white')
    for n,i in enumerate(I): g.paste(i,((n%c)*w,(n//c)*(h+12)))
    g.save(o,quality=88)
if __name__=='__main__':
    which=sys.argv[1]
    if which=='phone':
        S=[("home","Hotels and flights,","in one app."),("live2","Your flight, live","on the map."),("hotel","One honest score","for every hotel."),("cmp","Two hotels?","See which wins."),("cheap","Find the month","it costs least."),("top","Every big award,","in one place."),("ex","Over 4,000 hotels,","one place to look."),("trip","Plan the whole trip,","flights included.")]
        (OUT/'phone').mkdir(parents=True,exist_ok=True); fs=[]
        for n,(k,a,b) in enumerate(S,1):
            p=OUT/'phone'/f"{n:02d}-{k}.jpg"; mps.make(C/f"ph-{k}.png",a,b,1440,2560,n==1).convert('RGB').save(p,quality=94,subsampling=0); fs.append(p)
        sheet(fs,R/'captures-next'/'sheet-play-phone.jpg',4,860)
    if which=='fold':
        S=[("live","Your flight, live","on the map."),("home","Hotels and flights,","in one app."),("hotel","One honest score","for every hotel."),("cmp","Two hotels?","See which wins."),("top","Every big award,","in one place."),("trip","Plan the whole trip,","flights included."),("cheap","Find the month","it costs least.")]
        (OUT/'foldable').mkdir(parents=True,exist_ok=True); fs=[]
        for n,(k,a,b) in enumerate(S,1):
            p=OUT/'foldable'/f"{n:02d}-{k}.jpg"; wide(C/f"fo-{k}.png",a,b,2160,2160,OPEN,(240,372,44,94)).save(p,quality=94,subsampling=0); fs.append(p)
        # Google asks for one 4:3 of the open screen and one 10:16 of the folded one in this set
        for n,k,src,a,b,W,H,skin,box in [(2,'home','fo-home','Hotels and flights,','in one app.',2160,1620,OPEN,(240,372,44,94)),(8,'folded','fc-hotel','One honest score','for every hotel.',1350,2160,SHUT,(164,296,40,112))]:
            for old in (OUT/'foldable').glob(f'{n:02d}-*'): old.unlink()
            p=OUT/'foldable'/f"{n:02d}-{k}.jpg"; wide(C/f"{src}.png",a,b,W,H,skin,box).save(p,quality=94,subsampling=0)
            if p not in fs: fs.append(p)
        sheet(fs,R/'captures-next'/'sheet-play-fold.jpg',4,560)
    if which=='tablet':
        S=[("home","Hotels and flights,","in one app."),("live","Your flight, live","on the map."),("hotel","One honest score","for every hotel."),("cmp","Two hotels?","See which wins."),("top","Every big award,","in one place."),("trip","Plan the whole trip,","flights included.")]
        (OUT/'tablet').mkdir(parents=True,exist_ok=True); fs=[]
        for n,(k,a,b) in enumerate(S,1):
            p=OUT/'tablet'/f"{n:02d}-{k}.jpg"; wide(C/f"tb-{k}.png",a,b,2560,1440,TAB,None).save(p,quality=94,subsampling=0); fs.append(p)
        sheet(fs,R/'captures-next'/'sheet-play-tablet.jpg',3,520)
