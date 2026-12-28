# test watch faces that show our own complications in real slots
import os,subprocess,sys,glob
N=os.path.dirname(os.path.abspath(__file__)); SDK=os.path.expanduser('~/Library/Android/sdk')
BT=sorted(glob.glob(SDK+'/build-tools/*'))[-1]; PL=sorted(glob.glob(SDK+'/platforms/android-3[5-7]*/android.jar'))[-1]
S=['Countdown','HotelScore','NextLeg','NearYou','Taxi','Weather','TopPick','FlightBoard','Compare','Passport','WindowSeat','PriceWatch','Packing']
P='com.stayodds.app/com.stayodds.app.wear.%sComplicationService'
def slot(i,name,typ,x,y,w,h):
    if typ=='SHORT_TEXT':
        body=f'''<Complication type="SHORT_TEXT">
<PartDraw x="0" y="0" width="{w}" height="{h}"><Ellipse x="0" y="0" width="{w}" height="{h}"><Fill color="#FF26303A"/></Ellipse></PartDraw>
<PartImage x="{w//2-14}" y="12" width="28" height="28" tintColor="#FFFFB38A"><Image resource="[COMPLICATION.MONOCHROMATIC_IMAGE]"/></PartImage>
<PartText x="6" y="42" width="{w-12}" height="32"><Text align="CENTER" ellipsis="TRUE"><Font family="SYNC_TO_DEVICE" size="26" color="#FFFFFFFF"><Template>%s<Parameter expression="[COMPLICATION.TEXT]"/></Template></Font></Text></PartText>
<PartText x="10" y="74" width="{w-20}" height="24"><Text align="CENTER" ellipsis="TRUE"><Font family="SYNC_TO_DEVICE" size="18" color="#FFBFC8D0"><Template>%s<Parameter expression="[COMPLICATION.TITLE]"/></Template></Font></Text></PartText>
</Complication>'''
        box=f'<BoundingOval x="0" y="0" width="{w}" height="{h}"/>'
    else:
        body=f'''<Complication type="LONG_TEXT">
<PartDraw x="0" y="0" width="{w}" height="{h}"><RoundRectangle x="0" y="0" width="{w}" height="{h}" cornerRadiusX="30" cornerRadiusY="30"><Fill color="#FF26303A"/></RoundRectangle></PartDraw>
<PartText x="16" y="8" width="{w-32}" height="28"><Text align="START" ellipsis="TRUE"><Font family="SYNC_TO_DEVICE" size="22" color="#FFFFB38A"><Template>%s<Parameter expression="[COMPLICATION.TITLE]"/></Template></Font></Text></PartText>
<PartText x="16" y="36" width="{w-32}" height="{h-42}"><Text align="START" ellipsis="TRUE" maxLines="2"><Font family="SYNC_TO_DEVICE" size="23" color="#FFFFFFFF"><Template>%s<Parameter expression="[COMPLICATION.TEXT]"/></Template></Font></Text></PartText>
</Complication>'''
        box=f'<BoundingRoundBox x="0" y="0" width="{w}" height="{h}" cornerRadius="30"/>'
    return f'<ComplicationSlot slotId="{i}" x="{x}" y="{y}" width="{w}" height="{h}" supportedTypes="{typ} EMPTY"><DefaultProviderPolicy primaryProvider="{P%name}" primaryProviderType="{typ}" defaultSystemProvider="EMPTY" defaultSystemProviderType="EMPTY"/>{box}{body}<Complication type="EMPTY"/></ComplicationSlot>'
faces=[]
for i in range(0,13,5): faces.append([(n,'SHORT_TEXT') for n in S[i:i+5]])
for i in range(0,13,3): faces.append([(n,'LONG_TEXT') for n in S[i:i+3]])
for f,items in enumerate(faces,1):
    d=f'{N}/f{f}'; [os.makedirs(f'{d}/res/{k}',exist_ok=True) for k in ('raw','xml','values','drawable')]
    pos=[(172,20,110,110),(30,140,110,110),(172,172,110,110),(314,140,110,110),(172,325,110,110)] if items[0][1]=='SHORT_TEXT' else [(82,62,290,100),(42,177,370,100),(82,292,290,100)]
    slots=''.join(slot(i,n,t,*pos[i]) for i,(n,t) in enumerate(items))
    open(f'{d}/res/raw/watchface.xml','w').write(f'<WatchFace width="454" height="454"><Metadata key="CLOCK_TYPE" value="DIGITAL"/><Scene backgroundColor="#FF000000">{slots}</Scene></WatchFace>')
    open(f'{d}/res/xml/watch_face_info.xml','w').write('<WatchFaceInfo><Preview value="@drawable/preview"/><Editable value="true"/></WatchFaceInfo>')
    open(f'{d}/res/values/s.xml','w').write(f'<resources><string name="n">Check {f}</string></resources>')
    subprocess.run(['cp',os.path.expanduser('~/Documents/Claude/stayscore-app/promo-artwork/play-next/icon-512.png'),f'{d}/res/drawable/preview.png'])
    open(f'{d}/AndroidManifest.xml','w').write(f'''<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.check.face{f}" android:versionCode="1"><uses-sdk android:minSdkVersion="33" android:targetSdkVersion="34"/><uses-feature android:name="android.hardware.type.watch"/><application android:label="@string/n" android:hasCode="false"><meta-data android:name="com.google.android.wearable.standalone" android:value="true"/><property android:name="com.google.wear.watchface.format.version" android:value="1"/></application></manifest>''')
    r=subprocess.run(f'cd {d} && rm -f *.flat *.apk; {BT}/aapt2 compile --dir res -o c.zip && {BT}/aapt2 link -o u.apk -I {PL} --manifest AndroidManifest.xml c.zip && {BT}/zipalign -f 4 u.apk a.apk && {BT}/apksigner sign --ks ~/.android/debug.keystore --ks-pass pass:android a.apk',shell=True,capture_output=True,text=True)
    print(f,r.returncode,r.stderr[-300:])
