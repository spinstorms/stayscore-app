# Puts a 454x454 Wear OS capture into Google's official Pixel Watch 5 (Stephen Curry Edition) product render.
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import sys
SS=3; CX,CY=360,362; R_GLASS=249; R_SCREEN=238
base=Image.open(sys.argv[0].rsplit('/',1)[0]+'/_base_pixel_watch_5_curry.jpg').convert('RGB')
W,H=base.size
def disc(r, blur=0):
    m=Image.new('L',(W*SS,H*SS),0); ImageDraw.Draw(m).ellipse(((CX-r)*SS,(CY-r)*SS,(CX+r)*SS,(CY+r)*SS),fill=255)
    m=m.resize((W,H),Image.LANCZOS)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m
def make(src,out):
    im=base.copy()
    black=Image.new('RGB',(W,H),(0,0,0)); im.paste(black,(0,0),disc(R_GLASS-3,1.2))
    scr=Image.open(src).convert('RGB').resize((2*R_SCREEN,2*R_SCREEN),Image.LANCZOS)
    layer=Image.new('RGB',(W,H)); layer.paste(scr,(CX-R_SCREEN,CY-R_SCREEN))
    im.paste(layer,(0,0),disc(R_SCREEN))
    # soft glass sheen, upper left, very faint
    sheen=Image.new('L',(W,H),0); ImageDraw.Draw(sheen).ellipse((CX-R_GLASS*1.5,CY-R_GLASS*1.9,CX+R_GLASS*0.7,CY+R_GLASS*0.05),fill=22)
    sheen=ImageChops.multiply(sheen.filter(ImageFilter.GaussianBlur(40)),disc(R_GLASS-3))
    im=Image.composite(Image.new('RGB',(W,H),(255,255,255)),im,sheen)
    im.save(out+'.png'); im.save(out+'.webp',quality=88,method=6)
for a in sys.argv[1:]:
    s,o=a.split('=');make(s,o)
