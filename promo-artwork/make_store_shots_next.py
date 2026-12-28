import sys
from pathlib import Path
R=Path('/Users/oliver/Documents/Claude/stayscore-app/promo-artwork'); sys.path.insert(0,str(R))
import make_store_shots_v10 as v10
v10.BEZEL=R/"apple-bezels"/"iphone-17-pro-max-cosmic-orange.png"
C=R/'captures-next'/'iphone'
NEW=[("01-home","simple-home","Luxury hotels,","scored honestly."),("02-live-flight","full-live3","Your flight, live","on the map."),
("03-hotel","full-w","One honest score","for every hotel."),("04-weather","full-ww","The best month,","at a glance."),
("05-compare","full-compare3","Two or three hotels?","See which wins."),("06-prices","full-wc","Find the month","it costs least."),
("07-top-10","full-top","The ten best hotels,","by one clear rule."),("08-explore","full-ex","Over 4,000 hotels,","one place to look."),
("09-trip","full-tr","Plan the whole trip,","flights included."),("10-passport","full-pass","Every trip,","on one globe.")]
OUT=R.parent/"app-store-screenshots"/"next"
for size,W,H in (("iphone-6.9",1320,2868),("iphone-6.1",1206,2622)):
    (OUT/size).mkdir(parents=True,exist_ok=True)
    for n,c,a,b in NEW: v10.make(C/f"{c}.png",a,b,None,W,H,n.startswith("01")).convert("RGB").save(OUT/size/f"{n}.jpg",quality=94,subsampling=0)
from PIL import Image
ims=[Image.open(OUT/"iphone-6.9"/f"{n}.jpg").resize((396,860)) for n,*_ in NEW]
o=Image.new('RGB',(5*408,2*872),'white')
for i,m in enumerate(ims): o.paste(m,((i%5)*408,(i//5)*872))
o.save(R/'captures-next'/'sheet-iphone.jpg',quality=88)
