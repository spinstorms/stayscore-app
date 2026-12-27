"""Makes assets/data/hotel-kinds.json (read by lib/hotelKinds.ts): which hotels are beach resorts, city, mountain or safari.
Works from where each hotel stands, with the free map data saved in ~/stayodds-builds/hotel-kinds (sea temperatures,
OpenStreetMap sand and coast, big cities from Wikidata). New hotels: refresh hot.json, sea.py, coast.py and osmp.py there
first, then run this with --write and read the top of each list (cb.sh there prints them) before it goes out."""
import json,os,re,math,sys
from collections import Counter
S=os.path.expanduser('~/stayodds-builds/hotel-kinds/')
H=json.load(open(S+'hot.json')); sea=json.load(open(S+'sea.json')); cities=json.load(open(S+'cities.json'))
D={h['id']:h for h in json.load(open(os.path.expanduser('~/tmp/uncharted-itinerary-live/data/stayodds-directory.json')))['hotels']}
ids=[i for i,v in sea.items() if max(v[1])>=20]; el={}
for f in ['osm_a.json','osm_0.json','osm_1.json','osm_2.json','osm_b.json']:
    if os.path.exists(S+f): el.update(json.load(open(S+f)))
asked=set(i for k in el for i in ids[int(k):int(k)+60]); pts=[[p,b] for L in el.values() for b in L for p in b[2]]
grid={}
for p,b in pts: grid.setdefault((round(p[0],2),round(p[1],2)),[]).append(p)
def km(a,b,c,d): return math.hypot((a-c)*111.2,(b-d)*111.2*math.cos(math.radians(a)))
def beach(h):
    y,x=round(h['lat'],2),round(h['lng'],2); m=99
    for i in (-1,0,1):
        for j in (-1,0,1):
            for p in grid.get((round(y+i*.01,2),round(x+j*.01,2)),[]): m=min(m,km(h['lat'],h['lng'],*p))
    return m
not_sea=set(re.findall(r"^  '([^']+)'",open(S+'notByTheSea.ts').read(),re.M))
CIT=re.compile(re.search(r'const CITIES = /(.*)/i;',open(S+'cities-regex.txt').read())[1],re.I)
WILD=re.compile(r'\b(safari|game (?:reserve|lodge|drive)s?|private reserve|wildlife|nature reserve|tented camp|bush (?:lodge|camp)|kruger|sabi sands?|serengeti|m[a]asai mara|okavango|ngorongoro|big five|national park)\b',re.I)
AF={'South Africa','Botswana','Kenya','Tanzania','Zambia','Zimbabwe','Namibia','Rwanda','Uganda','Mozambique','Malawi','Eswatini','Gabon','Madagascar','Congo','Republic of the Congo'}
RES=re.compile(r'\b(resorts?|beach(?:front)?|island|isla|reef|lagoon|cay|atoll|playa|praia|plage|spiaggia|bay)\b',re.I)
SKI=re.compile(r'\b(Courchevel|Zermatt|Aspen|Snowmass|Vail|Beaver Creek|St\.? ?Moritz|Sankt Moritz|Pontresina|Verbier|Gstaad|Davos|Klosters|Arosa|Lech|Z[uü]rs|St\.? Anton|Kitzb[uü]hel|Ischgl|S[oö]lden|Obergurgl|Saalbach|Zell am See|Kaprun|Bad Gastein|Mayrhofen|Seefeld|Kirchberg|Chamonix|Meg[eè]ve|M[eé]ribel|Val Thorens|Val[- ]d.Is[eè]re|Tignes|Les Arcs|Cortina|Courmayeur|Cervinia|Madonna di Campiglio|Corvara|San Cassiano|Alta Badia|Val Gardena|Ortisei|Selva|Whistler|Banff|Lake Louise|Mont[- ]Tremblant|Park City|Deer Valley|Jackson Hole|Teton Village|Telluride|Steamboat|Breckenridge|Big Sky|Sun Valley|Niseko|Hakuba|Andermatt|Crans[- ]Montana|Grindelwald|Wengen|Laax|Flims|Lenzerheide|Åre|Hemsedal|Trysil|Baqueira|Ba[nñ]sko|Gulmarg|Queenstown|Wanaka|Stowe|Dolomit\w*|Tux|Hintertux|Serfaus|Leogang|Alpbach|Flachau|Wagrain|Obertauern|San Vigilio|Plan de Corones|Soldeu|Andorra)\b',re.I)
MTN=re.compile(r'\b(ski|skiing|ski-in|mountains?|alpine|alps|chalets?)\b',re.I)
BF=re.compile(r'beach|sand|island|cove|bay|sea|ocean|lagoon|reef',re.I); NB=re.compile(r'no beach|golf|alpine|not on|across the road',re.I)
ISLE=re.compile(r'\b(beach|island|isla|atoll|cay|reef|lagoon|playa|praia|private islands?)\b',re.I); HI=re.compile(r'\b(marina|downtown|city|tower|airport)\b',re.I)
WILD2=re.compile(r'\b(lodge|camp|mara|ridge|phinda|kapama|shamwari|singita|andbeyond|wilderness|matetsi|mahali|sasaab|sonop|omaanda|giraffe|nyungwe|zambezi|victoria falls|luvhondo)\b',re.I)
# settled by eye, 27 Dec 2026: a rainforest or golf lodge, a town or tower hotel with sand close by / a well-known beach resort whose sand the map lacks
NOT_B=set("""the-ritz-carlton-dubai-international-financial-centre the-leela-palace-chennai-seaside-modern-palace-hotel the-moore hotel-wailea-maui amangalla-sri-lanka courtyard-by-marriott-phuket-patong-beach-resort hyatt-centric-malta lennox-miami-beach wild-coast-tented-lodge anantara-sir-bani-yas-island-al-sahel-villa-resort sal-salis-ningaloo-reef-safari-camp the-ritz-carlton-sarasota casas-del-xvi-vignette-collection-by-ihg the-vineta the-white-elephant-palm-beach six-senses-uluwatu alila-villas-uluwatu anantara-uluwatu-bali-resort the-edge-bali jumana-bali-ungasan santavenere wakax-hacienda sankara-hotel-yakushima lapa-rios the-lodge-at-sea-island-golf-club aloft-bali-kuta-at-beachwalk signiel-busan conrad-abu-dhabi-etihad-towers four-seasons-hotel-doha andaz-doha park-hyatt-zanzibar espacio-the-jewel-of-waikiki la-maison-bleue-el-gouna tayuta voco-dubai-the-palm four-seasons-hotel-alexandria-at-san-stefano princes-palace-resort grand-hotel-miramare allium-bodrum-resort-spa la-casa-que-canta-zihuatanejo""".split())
NOT_M=set("""sensei-lanai-four-seasons mountain-shadows-resort-scottsdale the-ritz-carlton-dove-mountain four-seasons-resort-rancho-encantado la-residence-phou-vao-luang-prabang""".split())
NOT_C=set("""south-beach-camps-bay-boutique-hotel jamala-wildlife-lodge""".split())
YES_B=set("""the-st-regis-dubai-the-palm w-dubai-the-palm waldorf-astoria-dubai-palm-jumeirah hilton-dubai-palm-jumeirah amanoi-vietnam esencia-riviera-maya amanvari aman-villas-at-nusa-dua w-muscat amanpuri-phuket four-seasons-jimbaran bulgari-resort-bali taaktana-labuan-bajo anantara-the-palm-dubai-resort st-regis-cap-cana tides-reach-resort shebara-resort txai-resort intercontinental-bali-sanur-resort le-blanc-spa-resort-cancun-all-inclusive-adults-only w-sardinia one-and-only-portonovi one-and-only-kea-island one-and-only-aesthesis-athens mandarin-oriental-bodrum the-romanos-costa-navarino d-maris-bay cosme-paros santa-marina-mykonos sani-resort sani-asterias hotel-pitrizza-costa-smeralda st-regis-bali porto-zante-villas-spa maia-resort-quy-nhon""".split())
coast=json.load(open(S+'coast.json'))
K={}; why={}
for h in H:
    i=h['id']; k=''; name=h['n']+' '+h['l']; text=name+' '+h['s']+' '+h['v']; s=sea.get(i); top=max(s[1]) if s else 0
    b=beach(h) if h['lat'] else 99; near_sea=bool(s) and i not in not_sea
    mald=h['c']=='Maldives' or h['r']=='Maldives'
    wild=h['c'] in AF and bool(WILD.search(text)) or bool(re.search(r'\b(safari|wildlife|game reserve|tented camp)\b',name,re.I)) and h['c'] in AF|{'India','Sri Lanka','Nepal'}
    lodge=bool(re.search(r'\b(lodge|safari|reserve|camp|eco)\b',h['n'],re.I)) and h['c'] in AF
    dc=min([(km(h['lat'],h['lng'],c[2],c[3]),-c[1],c[0]) for c in cities if abs(c[2]-h['lat'])<.12 and abs(c[3]-h['lng'])<.2] or [(99,0,'')]) if h['lat'] else (99,0,'')
    sandy=mald or near_sea and b<=.7
    urban=bool(CIT.search(h['l'] or h['n'])) or dc[0]<=5
    resort=bool(RES.search(h['n']))
    c0=coast.get(i,99)<=7.6 and near_sea; fact=bool(BF.search(h['b'])) and not NB.search(h['b'])
    sure=bool(ISLE.search(name)); priv=h['b'].lower().startswith('private')
    hot=c0 and top>=26.5 and (b<=.3 or fact and (b<=1.7 or b>50 or priv) or sure and (resort or b<=.9))
    med=c0 and 23.4<=top<26.5 and resort and (b<=.35 or priv)
    male=re.search(r'\bmal[eé]\b(?! atoll)',h['l'],re.I)
    br=not lodge and not (i in NOT_B or len(i)>38 and any(i.startswith(x[:38]) for x in NOT_B)) and (mald and not male or (hot or med) and (not urban or (resort or fact) and b<=.3 and not HI.search(h['n']))) or i in YES_B
    if br: wild=False
    if h['c'] in AF and not br and not near_sea and WILD2.search(name): wild=True
    sandy=sandy or c0 and fact
    if br: k+='b'
    elif sandy: k+='s'
    if urban and not br and not wild and dc[0]<=9: k+='c'
    if wild: k+='w'
    snow=SKI.search(h['l'] or '') or MTN.search(name+' '+h['s']) 
    if snow and not k and not (near_sea and top>=20 and b<3) and h['c'] not in AF: k+='m'
    if h['id'].startswith(tuple(NOT_M)): k=k.replace('m','')
    if i in NOT_C: k=k.replace('c','')
    if k: K[i]=k
    why[i]=(round(b,2),top,coast.get(i),dc[2],round(dc[0],1))
if __name__=='__main__':
    print('asked',len(asked),'of',len(ids),Counter(c for k in K.values() for c in k))
    O=sorted(H,key=lambda h:(-h['o'],-h['g']))
    for c in [a for a in sys.argv[1:] if len(a)==1]:
        L=[h for h in O if c in K.get(h['id'],'')]; print('\n==',c,len(L))
        for h in L[:60]: print(h['o'],h['id'][:38],'|',h['l'][:26],h['c'],why[h['id']])
    if '--write' in sys.argv:
        # one line a kind, ids in order, so a change is easy to read
        by={}
        for i,k in sorted(K.items()): by.setdefault(k,[]).append(i)
        out=os.path.join(os.path.dirname(__file__),'../assets/data/hotel-kinds.json')
        open(out,'w').write('{\n'+',\n'.join(f'"{k}": "{" ".join(v)}"' for k,v in sorted(by.items()))+'\n}\n')
