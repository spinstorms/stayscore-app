/**
 * The route on a real satellite picture, for the top of a tall share card (Oliver, 26 Dec 2026: "a lot of wasted space at
 * the top"). Plain pictures and lines, not a live map, so it is in the saved picture on iPhone and Android alike.
 */
import React, { useMemo } from 'react';
import { Image, View } from 'react-native';
import { airportByCode } from '../../lib/airports';
import { alongRoute, distKm, smoothFlightPath } from '../../lib/flightPath';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';

const R = Math.PI / 180;
const X = (lng: number) => (lng + 180) / 360;
const Y = (lat: number) => (1 - Math.log(Math.tan(lat * R) + 1 / Math.cos(lat * R)) / Math.PI) / 2;

/** miles between two airports, by code */
export function routeMiles(a?: string, b?: string): number | null {
  const A = airportByCode(a), B = airportByCode(b);
  return A && B ? Math.round(distKm(A, B) * 0.621371) : null;
}

/** the pictures being fetched, so sharing can wait for them */
const waiting = new Set<string>();
export const skyLoading = (url: string, on: boolean) => { if (on) waiting.add(url); else waiting.delete(url); };
export async function routeSkyReady(ms = 5000): Promise<void> {
  const until = Date.now() + ms;
  while (waiting.size && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
}

function layout(fromCode: string, toCode: string, W: number, H: number, box: { x: number; y: number; w: number; h: number }) {
  const A = airportByCode(fromCode), B = airportByCode(toCode);
  if (!A || !B) return null;
  const path = smoothFlightPath(A, B);
  const N = 72;
  const raw = Array.from({ length: N + 1 }, (_, i) => alongRoute(path, i / N));
  // one run of longitudes over the date line
  const lng: number[] = [];
  raw.forEach((p, i) => {
    let v = p.lng;
    while (i && v - lng[i - 1] > 180) v -= 360;
    while (i && v - lng[i - 1] < -180) v += 360;
    lng.push(v);
  });
  const soft = raw.map((p, i) => ({ x: X(lng[i]), y: Y(Math.max(-80, Math.min(80, p.lat))) }));
  const xs = soft.map((q) => q.x), ys = soft.map((q) => q.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // points across the whole world: the route fills its box, never closer than about 600 km across, never past the poles
  const world = Math.max(H, Math.min(W * 60, box.w / Math.max(1e-6, x1 - x0), box.h / Math.max(1e-6, y1 - y0)));
  const left = (x0 + x1) / 2 - (box.x + box.w / 2) / world;
  const top = Math.max(0, Math.min(1 - H / world, (y0 + y1) / 2 - (box.y + box.h / 2) / world));
  const z = Math.max(1, Math.min(12, Math.ceil(Math.log2(world / 256))));
  const n = 2 ** z;
  const size = world / n;
  const tiles: { key: string; url: string; left: number; top: number }[] = [];
  for (let tx = Math.floor(left * n); tx * size < left * world + W; tx++) {
    for (let ty = Math.max(0, Math.floor(top * n)); ty < n && ty * size < top * world + H; ty++) {
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${((tx % n) + n) % n}`;
      tiles.push({ key: `${tx}/${ty}`, url, left: tx * size - left * world, top: ty * size - top * world });
    }
  }
  return { tiles, size, pts: soft.map((q) => ({ x: (q.x - left) * world, y: (q.y - top) * world })) };
}

export function RouteSky({ from, to, width: W, height: H, u, box, progress = 0.5 }: { from: string; to: string; width: number; height: number; u: number; /** where the route sits, clear of the card's words */ box: { x: number; y: number; w: number; h: number }; progress?: number }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const m = useMemo(() => layout(from, to, W, H, box), [from, to, W, H]);
  if (!m) return null;
  const { pts } = m;
  const last = pts.length - 1;
  const at = Math.max(1, Math.min(last - 1, Math.round(progress * last)));
  const p = pts[at], a = pts[at - 1], b = pts[at + 1];
  const line = 9 * u;
  const seg = (thick: number, color: string, key: string) =>
    pts.slice(1).map((q, i) => {
      const o = pts[i];
      const len = Math.hypot(q.x - o.x, q.y - o.y);
      return <View key={`${key}${i}`} style={{ position: 'absolute', left: (o.x + q.x) / 2 - (len + thick) / 2, top: (o.y + q.y) / 2 - thick / 2, width: len + thick, height: thick, borderRadius: thick / 2, backgroundColor: color, transform: [{ rotate: `${Math.atan2(q.y - o.y, q.x - o.x)}rad` }] }} />;
    });
  const label = (q: { x: number; y: number }, code: string, above: boolean) => (
    <View key={code} style={{ position: 'absolute', left: Math.max(20 * u, Math.min(W - 190 * u, q.x - 85 * u)), top: above ? q.y - 104 * u : q.y + 36 * u, width: 170 * u, alignItems: 'center' }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 24 * u, paddingVertical: 7 * u }}>
        <Text style={{ color: '#14213D', fontSize: 38 * u, fontWeight: '900' }}>{code}</Text>
      </View>
    </View>
  );
  const dot = (q: { x: number; y: number }, key: string) => <View key={key} style={{ position: 'absolute', left: q.x - 17 * u, top: q.y - 17 * u, width: 34 * u, height: 34 * u, borderRadius: 17 * u, backgroundColor: '#FFFFFF', borderWidth: 8 * u, borderColor: '#E8501A' }} />;
  const startUp = pts[0].y <= pts[last].y;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, overflow: 'hidden', backgroundColor: '#0B2038' }}>
      {m.tiles.map((x) => (
        <Image key={x.key} source={{ uri: x.url }} fadeDuration={0} onLoadStart={() => waiting.add(x.url)} onLoadEnd={() => waiting.delete(x.url)} style={{ position: 'absolute', left: x.left, top: x.top, width: m.size + 0.6, height: m.size + 0.6 }} />
      ))}
      {seg(line + 8 * u, 'rgba(6,14,28,0.35)', 'under')}
      {seg(line, '#FFFFFF', 'line')}
      {dot(pts[0], 'from')}
      {dot(pts[last], 'to')}
      {label(pts[0], from, startUp)}
      {label(pts[last], to, !startUp)}
      <View style={{ position: 'absolute', left: p.x - 44 * u, top: p.y - 44 * u, width: 88 * u, height: 88 * u, borderRadius: 44 * u, backgroundColor: '#E8501A', borderWidth: 6 * u, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }] }}>
        <Ionicons name="airplane" size={48 * u} color="#FFFFFF" />
      </View>
    </View>
  );
}
