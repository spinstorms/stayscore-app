# App Store pictures for 1.8.2: last night's captures (captures-press) and tonight's retakes (captures-182)
import sys
from pathlib import Path
R=Path(__file__).resolve().parent; sys.path.insert(0,str(R)); sys.path.insert(0,str(R/'apple-bezels'))
import importlib.util,types,re
import make_store_shots_v10 as v10
src=(R/'make_ipad_duo_shots_next.py').read_text().split('\nS=[')[0]; ns={}; exec(src,ns); pic=ns['pic']
v10.BEZEL=R/'apple-bezels'/'iphone-17-pro-max-cosmic-orange.png'
P,C=R/'captures-press',R/'captures-182'; OUT=R.parent/'app-store-screenshots'/'1.8.2'
IP=[('01-home',P/'home.png','Luxury hotels,','scored honestly.'),('02-live-flight',C/'live.png','Your flight,','live in the air.'),('03-hotel',C/'hotel.png','One honest score','for every hotel.'),('04-weather',P/'weather.png','The best month,','at a glance.'),('05-compare',P/'compare.png','Two or three hotels?','See which wins.'),('06-prices',C/'cheap.png','Find the month','it costs least.'),('07-top-10',P/'top.png','The ten best hotels,','by one clear rule.'),('08-explore',P/'explore.png','Over 4,000 hotels,','one place to look.'),('09-trip',P/'trip.png','Plan the whole trip,','flights included.'),('10-passport',P/'passport.png','Every trip,','on one globe.')]
def save(im,d,n): (OUT/d).mkdir(parents=True,exist_ok=True); im.convert('RGB').save(OUT/d/f'{n}.jpg',quality=94,subsampling=0)
job=sys.argv[1]
if job.startswith('iphone'):
    W,H={'iphone-6.9':(1320,2868),'iphone-6.1':(1206,2622)}[job]
    for n,s,a,b in IP: save(v10.make(s,a,b,None,W,H,n.startswith('01')),job,n)
elif job=='ipad':
    for n,s,a,b in [('01-home',P/'ipad-home.png','Luxury hotels,','scored honestly.'),('02-hotel',C/'ipad-hotel.png','One honest score','for every hotel.'),('03-live',P/'ipad-live.png','Your flight, live','on the map.'),('04-compare',C/'ipad-cmp.png','Two hotels?','See which wins.'),('05-explore',C/'ipad-ex.png','Over 4,000 hotels,','one place to look.'),('06-awards',C/'ipad-top.png','Every big award,','in one place.'),('07-prices',C/'ipad-cheap.png','Find the month','it costs least.')]:
        save(pic(s,a,b,2064,2752,'ipad-pro-m5-portrait.png',.93,False),'ipad-13',n)
else:
    # upright pictures first: a wide first picture shows alone in the iPhone Duo's search results (5 Dec 2026)
    for n,s,a,b in [('01-hotel','f-hotel','One honest score','for every hotel.'),('02-live','f-live','Your flight,','live in the air.'),('03-compare','f-cmp','Two hotels?','See which wins.'),('04-prices','f-cheap','Find the month','it costs least.')]:
        save(pic(C/f'{s}.png',a,b,1398,2034,'iphone-duo-closed-portrait.png',.9,False),'duo',n)
    for n,s,a,b in [('05-open-hotel','o-hotel','One honest score','for every hotel.'),('06-open-live','o-live','Your flight, live','on the map.'),('07-open-explore','o-ex','Over 4,000 hotels,','one place to look.'),('08-open-trip','o-trip','Plan the whole trip,','flights included.')]:
        save(pic(C/f'{s}.png',a,b,2853,2007,'iphone-duo-open-landscape.png',.95,True),'duo',n)
