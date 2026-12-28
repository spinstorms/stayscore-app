import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
R=Path('/Users/oliver/Documents/Claude/stayscore-app/promo-artwork'); sys.path.insert(0,str(R)); sys.path.insert(0,str(R/'apple-bezels'))
from make_store_shots_v9 import canvas, font, INK, ORANGE, compose
from make_play_shots_next import sheet
OUT=R.parent/'app-store-screenshots'/'next'
def pic(src,a,b,W,H,bez,wf,one):
    im=canvas(W,H).convert('RGB'); d=ImageDraw.Draw(im)
    if one:
        size=int(H*.062)
        while d.textlength(a+' '+b,font=font(size))>W*.92: size-=2
        f=font(size); t=d.textlength(a+' ',font=f); x=(W-t-d.textlength(b,font=f))/2; y=int(H*.04)
        d.text((x,y),a,font=f,fill=INK,anchor='lt'); d.text((x+t,y),b,font=f,fill=ORANGE,anchor='lt'); top=int(y+size*1.45)
    else:
        size=int(W*.082)
        while max(d.textlength(a,font=font(size)),d.textlength(b,font=font(size)))>W*.9: size-=2
        f=font(size); y=int(H*.035)
        for i,(t,c) in enumerate(((a,INK),(b,ORANGE))): d.text((W/2,y+i*size*1.12),t,font=f,fill=c,anchor='mt')
        top=int(y+size*2.24+H*.018)
    dv=compose(str(R/'apple-bezels'/bez),Image.open(src).convert('RGB')); dv=dv.crop(dv.getbbox())
    s=min(W*wf/dv.width,(H*.982-top)/dv.height); dv=dv.resize((int(dv.width*s),int(dv.height*s)),Image.LANCZOS)
    x=(W-dv.width)//2; sh=Image.new('L',im.size,0); ImageDraw.Draw(sh).rounded_rectangle((x+20,top+30,x+dv.width-20,top+dv.height-4),radius=80,fill=110)
    im.paste(Image.new('RGB',im.size,(130,72,40)),(0,0),sh.filter(ImageFilter.GaussianBlur(W*.02))); im.paste(dv,(x,top),dv); return im
S=[("home","Luxury hotels,","scored honestly."),("live","Your flight, live","on the map."),("hotel","One honest score","for every hotel."),("cmp","Two hotels?","See which wins."),("top","The ten best hotels,","by one clear rule."),("ex","Over 4,000 hotels,","one place to look."),("trip","Plan the whole trip,","flights included."),("cheap","Find the month","it costs least.")]
for folder,pre,W,H,bez,wf,one in (("ipad-13","pad",2064,2752,"ipad-pro-m5-portrait.png",.93,False),("iphone-duo-landscape","duo",1902,1338,"iphone-duo-open-landscape.png",.95,True),("iphone-duo-portrait","dc",1398,2034,"iphone-duo-closed-portrait.png",.9,False)):
    (OUT/folder).mkdir(parents=True,exist_ok=True); fs=[]
    for n,(k,a,b) in enumerate(S,1):
        p=OUT/folder/f"{n:02d}-{k}.jpg"; pic(R/'captures-next'/'apple-wide'/f"{pre}-{k}.png",a,b,W,H,bez,wf,one).save(p,quality=94,subsampling=0); fs.append(p)
    sheet(fs,R/'captures-next'/f"sheet-{pre}.jpg",4,620 if not one else 400)
