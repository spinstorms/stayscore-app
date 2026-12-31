"""App Store pictures for 1.8.18, every device, from captures of the newest app (31 Dec 2026).
  .venv-art/bin/python promo-artwork/make_store_shots_1818.py CAPTURES     CAPTURES: i-*.png iPhone, p-*.png iPad, d-*.png open Duo, c-*.png folded Duo"""
import sys, shutil
from pathlib import Path
R=Path(__file__).resolve().parent; sys.path.insert(0,str(R)); sys.path.insert(0,str(R/'apple-bezels'))
import make_store_shots_v10 as v10
src=(R/'make_ipad_duo_shots_next.py').read_text().split('S=[("home"')[0]; exec(src)
C=Path(sys.argv[1]); OUT=R.parent/'app-store-screenshots'/'1.8.18'; shutil.rmtree(OUT,ignore_errors=True)
v10.BEZEL=R/'apple-bezels'/'iphone-17-pro-max-cosmic-orange.png'
T=dict(home=("Honest hotel scores,","live flight tracking."),live=("Your flight, live","on the map."),hotel=("One honest score","for every hotel."),board=("Airport boards,","right on your screen."),weather=("The best month,","at a glance."),
  cmp=("Two or three hotels?","See which wins."),trip=("Plan the whole trip,","flights included."),ex=("Over 4,000 hotels,","one place to look."),top=("The ten best hotels,","by one clear rule."),cheap=("Find the month","it costs least."),**{'pass':("Every trip,","on one globe.")})
for size,W,H in (('iphone-6.9',1320,2868),('iphone-6.1',1206,2622)):
    (OUT/size).mkdir(parents=True)
    for n,k in enumerate('home live hotel board weather cmp trip ex top pass'.split(),1): v10.make(C/f'i-{k}.png',*T[k],None,W,H,n==1).convert('RGB').save(OUT/size/f'{n:02d}-{k}.jpg',quality=94,subsampling=0)
(OUT/'ipad-13').mkdir()
for n,k in enumerate('home live hotel board cmp trip ex top cheap'.split(),1): pic(C/f'p-{k}.png',*T[k],2064,2752,'ipad-pro-m5-portrait.png',.93,False).save(OUT/'ipad-13'/f'{n:02d}-{k}.jpg',quality=94,subsampling=0)
(OUT/'duo').mkdir()
for n,x in enumerate('d-home d-live d-hotel d-board d-trip c-live c-hotel c-cmp c-top c-cheap'.split(),1):
    o=x[0]=='d'; k=x[2:]; pic(C/f'{x}.png',*T[k],*((2853,2007,'iphone-duo-open-landscape.png',.95,True) if o else (1398,2034,'iphone-duo-closed-portrait.png',.93,False))).save(OUT/'duo'/f'{n:02d}-{"open" if o else "folded"}-{k}.jpg',quality=94,subsampling=0)
shutil.copytree(R.parent/'press-kit-apple'/'store-watch-31dec',OUT/'watch-ultra',ignore=lambda d,f:[x for x in f if not x.startswith('stayodds-watch-framed-')])
