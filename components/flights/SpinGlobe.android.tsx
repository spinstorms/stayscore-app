import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { airportCountry } from '../../lib/airports';
import { bold, facing, NEARER, OUTLINED } from '../../lib/globeFace';
import { selectionTick } from '../../lib/haptics';
import { flagEmoji } from '../../lib/regionFlags';
import { globePage } from './globePage';
import type { WorldAirportsMapProps } from './WorldAirportsMap';

let page: string | null = null;
/** the page with NASA's picture of the Earth in it, made once, the first time a globe is opened */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ready = () => (page ??= globePage((require('./earthPicture') as { EARTH: string }).EARTH));

const rgb = (h: string) => [1, 3, 5].map((i) => Math.round((parseInt(h.slice(i, i + 2), 16) / 255) * 1000) / 1000);
let made = 0;
const next = () => (made += 1);

/** The same globe as the iPhone's, drawn by us (components/flights/globePage.ts) */
export default function SpinGlobe({ pins, ways, tell, picked, hubs, still, covered = 0, beside = 0, onPick, onCannot }: WorldAirportsMapProps & { onCannot: () => void }) {
  const [html, setHtml] = useState<string | null>(null);
  const [up, setUp] = useState(false), [round, setRound] = useState(0);
  const web = useRef<WebView<object>>(null), cannot = useRef(onCannot);
  useEffect(() => { cannot.current = onCannot; });
  // after the page's own first drawing, which must not wait for it
  useEffect(() => { const k = setTimeout(() => setHtml(ready()), still ? 400 : 30); return () => clearTimeout(k); }, [still]);
  // the routes are sent again only when they change, not for every tap
  const routes = useMemo(() => {
    const at = new Map(pins.map((p, i) => [p.code, i])), colors: string[] = [], seen = new Map<string, number>();
    const list = (ways ?? []).map((w) => { let k = seen.get(w.color); if (k === undefined) { k = colors.push(w.color) - 1; seen.set(w.color, k); } return [at.get(w.a.code) ?? -1, at.get(w.b.code) ?? -1, k]; });
    return { id: next(), pins: pins.map((p) => { const iso = airportCountry(p.code); return [p.code, p.lat, p.lng, iso ? flagEmoji(iso) : '', tell?.[p.code] ?? '']; }), ways: list, colors: colors.map((x) => rgb(list.length <= 400 ? bold(x, list.length > OUTLINED).core : x)) };
  }, [pins, ways, tell]);
  const face = useMemo(() => {
    const p = pins.find((x) => x.code === (picked ?? hubs?.[0])), near = !still && pins.length !== 2, f = facing(p, pins, true, undefined, near ? 0.8 : 0.6);
    return { lat: f.latitude, lng: f.longitude, z: near ? NEARER : 1, keep: !!picked && pins.length !== 2, key: `${p?.code ?? ''}${pins.length === 2 ? pins[1].code : ''}` };
  }, [pins, picked, hubs, still]);
  const data = useMemo(() => JSON.stringify({ ...routes, picked: picked ?? null, still: !!still, face, pad: { l: beside, r: 0, t: still ? 78 : pins.length === 2 ? 76 : 0, b: covered } }), [routes, picked, still, face, covered, beside, pins.length]);
  useEffect(() => { if (up) web.current?.injectJavaScript(`window.G&&G(${data});true;`); }, [up, data]);
  // the system took the page away to save memory: once it is drawn again, after that Google's map
  const again = () => { setUp(false); if (round) cannot.current(); else setRound(1); };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={still ? 'none' : 'auto'}>
      {html ? (
        <WebView
          key={round}
          ref={web}
          source={{ html, baseUrl: 'about:blank' }}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={(r) => !/^https?:/.test(r.url)}
          style={[StyleSheet.absoluteFill, { backgroundColor: '#000000' }]}
          javaScriptEnabled
          domStorageEnabled={false}
          scrollEnabled={false}
          overScrollMode="never"
          textZoom={100}
          setBuiltInZoomControls={false}
          setSupportMultipleWindows={false}
          nestedScrollEnabled
          onRenderProcessGone={again}
          onMessage={(e) => {
            let m: { k?: string; code?: string };
            try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
            if (m.k === 'page') setUp(true);
            else if (m.k === 'no') cannot.current();
            else if (m.k === 'lost') again();
            else if (m.k === 'tap' && m.code) { selectionTick(); onPick?.(m.code); }
          }}
        />
      ) : null}
    </View>
  );
}
