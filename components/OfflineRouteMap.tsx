/**
 * The saved map for the tent-mode flight board (Oliver 13 Dec: "save the maps for the length of the flight so we don't
 * end up with a blank screen without internet"). Apple's and Google's maps only show tiles they can download, so in
 * plane mode the board went blank. This map ships inside the app (Natural Earth land, 64 small tiles, about 1.2 MB),
 * so it works anywhere, like a seat-back screen: the land and sea, the route (flown part in the flight colour, the
 * rest white), the two airports and the plane, framed on the whole route inside the open part of the screen.
 */
import { floatLight } from '../lib/theme';
import { RoutePlane } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, View } from 'react-native';
import { OFFLINE_TILES, OFFLINE_TILE_N, OFFLINE_TILE_PX } from '../lib/offlineMapTiles';
import { SAT_CREDIT, SAT_MAX_Z, SAT_MIN_Z, satUri, useSatelliteTiles } from '../lib/satelliteCorridor';
import { Text } from '../lib/TText';

type LL = { lat: number; lng: number };
const WORLD = OFFLINE_TILE_N * OFFLINE_TILE_PX;

function merc(p: LL): { x: number; y: number } {
  const lat = Math.max(-85.0511, Math.min(85.0511, p.lat));
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * WORLD, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD };
}

export function OfflineRouteMap({
  width, height, cover, path, flown, ahead, plane, heading, from, to, fromCode, toCode, flightColor, planeIcon, zoom, follow, noCredit,
}: {
  width: number;
  height: number;
  /** the parts of the screen covered by the board's own controls */
  cover: { top: number; left: number; right: number; bottom: number };
  path: LL[];
  flown: LL[];
  /** the way still to fly, from the plane (the whole route before take-off) */
  ahead: LL[];
  plane: LL | null;
  heading: number;
  from: LL;
  to: LL;
  fromCode: string;
  toCode: string;
  flightColor: string;
  planeIcon?: React.ReactNode;
  /** the board's + and − buttons: each step doubles or halves the scale */
  zoom?: number;
  /** a small picture of the route: the satellite credit is on the Photo credits page (Settings) instead (Oliver, 28 Dec 2026) */
  noCredit?: boolean;
  /** keep the plane in the middle (the board's follow button) */
  follow?: boolean;
}) {
  // pinch to zoom and drag to move, like a seat-back map (Oliver 19 Dec on LO 492: "why can't I zoom in on the maps?").
  // The tiles are sharp to about 2x; further in they soften but the route, airports and plane stay crisp.
  const [k, setK] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const g = useRef({ d0: 0, k0: 1, p0: { x: 0, y: 0 }, k: 1, pan: { x: 0, y: 0 } });
  g.current.k = k;
  g.current.pan = pan;
  // the follow button or the + and − buttons put the map back on the route or the plane
  useEffect(() => { setPan({ x: 0, y: 0 }); }, [follow, zoom]);
  const responder = useMemo(() => {
    const dist = (ts: { pageX: number; pageY: number }[]) => (ts.length >= 2 ? Math.hypot(ts[0].pageX - ts[1].pageX, ts[0].pageY - ts[1].pageY) : 0);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, gs) => Math.abs(gs.dx) + Math.abs(gs.dy) > 4 || gs.numberActiveTouches > 1,
      onPanResponderGrant: (e) => {
        g.current.d0 = dist(e.nativeEvent.touches as never);
        g.current.k0 = g.current.k;
        g.current.p0 = g.current.pan;
      },
      onPanResponderMove: (e, gs) => {
        const ts = e.nativeEvent.touches as unknown as { pageX: number; pageY: number }[];
        if (ts.length >= 2) {
          const d = dist(ts);
          if (!g.current.d0) { g.current.d0 = d; g.current.k0 = g.current.k; return; }
          setK(Math.max(0.25, Math.min(32, (g.current.k0 * d) / g.current.d0)));
        } else {
          g.current.d0 = 0;
          setPan({ x: g.current.p0.x + gs.dx, y: g.current.p0.y + gs.dy });
        }
      },
      onPanResponderRelease: () => { g.current.d0 = 0; },
      onPanResponderTerminationRequest: () => false,
    });
  }, []);
  const frame = useMemo(() => {
    // the route in world pixels; a route across the date line is shifted so it stays in one piece
    let pts = path.map(merc);
    const xs0 = pts.map((p) => p.x);
    const dl = xs0.length > 0 && Math.max(...xs0) - Math.min(...xs0) > WORLD / 2;
    if (dl) pts = pts.map((p) => ({ x: p.x < WORLD / 2 ? p.x + WORLD : p.x, y: p.y }));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const openW = Math.max(80, width - cover.left - cover.right);
    const openH = Math.max(80, height - cover.top - cover.bottom);
    // fit the route with room for the airport pills, never closer than the tiles look sharp (2x), never past a world
    const base = Math.min(2, Math.max(width / WORLD, Math.min((openW * 0.8) / Math.max(1, maxX - minX), (openH * 0.75) / Math.max(1, maxY - minY))));
    return { base, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, openW, openH, dl };
  }, [path, width, height, cover.top, cover.left, cover.right, cover.bottom]);

  const toWorld = (p: LL) => {
    const m = merc(p);
    return { x: frame.dl && m.x < WORLD / 2 ? m.x + WORLD : m.x, y: m.y };
  };
  // Follow, like Flighty (Oliver 19 Dec): close in on the plane and the next stretch of the route (about 900 km, the
  // next hour or so) instead of the whole flight, with the plane kept on screen as it moves. Never closer than ~500 km
  // across, so there is always land to see.
  const followFrame = useMemo(() => {
    if (!follow || !plane) return null;
    const P = toWorld(plane);
    const kmPx = WORLD / (40075 * Math.max(0.2, Math.cos((plane.lat * Math.PI) / 180)));
    let minX = P.x, maxX = P.x, minY = P.y, maxY = P.y;
    let km = 0;
    for (let i = 1; i < ahead.length && km < 900; i++) {
      const a = ahead[i - 1], b = ahead[i];
      km += 111 * Math.hypot(b.lat - a.lat, (b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180));
      const q = toWorld(b);
      minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
    }
    const span = 500 * kmPx;
    const w = Math.max(span, maxX - minX), h = Math.max(span, maxY - minY);
    const base = Math.min((frame.openW * 0.8) / w, (frame.openH * 0.75) / h);
    return { base, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, plane?.lat, plane?.lng, ahead, frame]);

  const scale = Math.max(width / WORLD, Math.min(24, (followFrame?.base ?? frame.base) * k * Math.pow(2, zoom ?? 0)));
  // the middle of the open part of the screen holds the plane and what's ahead (follow), the plane (zoomed in) or the
  // middle of the route
  const mid = followFrame ? { x: followFrame.cx, y: followFrame.cy } : plane && scale > frame.base * 1.5 ? toWorld(plane) : { x: frame.cx, y: frame.cy };
  const ox = cover.left + frame.openW / 2 - mid.x * scale + pan.x;
  const oy = cover.top + frame.openH / 2 - mid.y * scale + pan.y;
  const wrap = (p: LL) => {
    const m = toWorld(p);
    return { x: m.x * scale + ox, y: m.y * scale + oy };
  };
  const tile = OFFLINE_TILE_PX * scale;
  // only the tiles on screen (and the world repeated to the east for routes over the date line)
  const tiles: { key: string; src: { uri: string }; left: number; top: number }[] = [];
  const firstCol = Math.floor(-ox / tile);
  const lastCol = Math.floor((width - ox) / tile);
  const firstRow = Math.max(0, Math.floor(-oy / tile));
  const lastRow = Math.min(OFFLINE_TILE_N - 1, Math.floor((height - oy) / tile));
  for (let c = firstCol; c <= lastCol; c++) {
    const tx = ((c % OFFLINE_TILE_N) + OFFLINE_TILE_N) % OFFLINE_TILE_N;
    for (let r = firstRow; r <= lastRow; r++) tiles.push({ key: `${c}_${r}`, src: OFFLINE_TILES[tx][r], left: ox + c * tile, top: oy + r * tile });
  }

  // the satellite strip saved before take-off (lib/satelliteCorridor), over the built-in map where it has tiles: the
  // zoom that fits the screen, with the one below it underneath to fill any gaps
  useSatelliteTiles();
  const sat: { key: string; uri: string; left: number; top: number; size: number }[] = [];
  const zFit = Math.log2((WORLD * scale) / 256);
  const zTop = Math.max(SAT_MIN_Z, Math.min(SAT_MAX_Z, Math.ceil(zFit - 0.25)));
  // never stretched into a blur: past about 1.5x the sharpest saved level the plain map shows instead (Oliver 20 Dec:
  // "those NASA satellite images look really low quality ... we don't want blurry imagery")
  const satSharp = zFit <= SAT_MAX_Z + 0.6;
  for (const z of !satSharp ? [] : zTop > SAT_MIN_Z ? [zTop - 1, zTop] : [zTop]) {
    const n = 2 ** z;
    const ts = (WORLD * scale) / n;
    const c0 = Math.floor(-ox / ts), c1 = Math.floor((width - ox) / ts);
    const r0 = Math.max(0, Math.floor(-oy / ts)), r1 = Math.min(n - 1, Math.floor((height - oy) / ts));
    if ((c1 - c0 + 1) * (r1 - r0 + 1) > 120) continue;
    for (let c = c0; c <= c1; c++) {
      const x = ((c % n) + n) % n;
      for (let r = r0; r <= r1; r++) {
        const uri = satUri(z, x, r);
        if (uri) sat.push({ key: `s${z}_${c}_${r}`, uri, left: ox + c * ts, top: oy + r * ts, size: ts });
      }
    }
  }

  const seg = (a: LL, b: LL, color: string, th: number, key: string) => {
    const p = wrap(a);
    const q = wrap(b);
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len < 0.5) return null;
    const ang = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    return (
      <View key={key} style={{ position: 'absolute', left: (p.x + q.x) / 2 - len / 2, top: (p.y + q.y) / 2 - th / 2, width: len + 1, height: th, borderRadius: th / 2, backgroundColor: color, transform: [{ rotate: `${ang}deg` }] }} />
    );
  };
  const pin = (p: LL, code: string, k: string) => {
    const s = wrap(p);
    return (
      <View key={k} style={{ position: 'absolute', left: s.x - 30, top: s.y - 13, width: 60, alignItems: 'center' }}>
        <View style={{ backgroundColor: floatLight(0.95), borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: '#1B1A17', fontSize: 13, fontWeight: '900' }}>{code}</Text>
        </View>
      </View>
    );
  };
  const pl = plane ? wrap(plane) : null;

  return (
    <View {...responder.panHandlers} style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden', backgroundColor: '#111B26' }}>
      {tiles.map((t) => (
        <Image key={t.key} source={t.src} fadeDuration={0} style={{ position: 'absolute', left: t.left, top: t.top, width: tile + 0.5, height: tile + 0.5 }} />
      ))}
      {sat.map((t) => (
        <Image key={t.key} source={{ uri: t.uri }} fadeDuration={0} style={{ position: 'absolute', left: t.left, top: t.top, width: t.size + 0.5, height: t.size + 0.5 }} />
      ))}
      {ahead.slice(1).map((b, i) => seg(ahead[i], b, 'rgba(255,255,255,0.75)', 3, `a${i}`))}
      {flown.slice(1).map((b, i) => seg(flown[i], b, flightColor, 5, `f${i}`))}
      {pin(from, fromCode, 'from')}
      {pin(to, toCode, 'to')}
      {pl ? (
        <View style={{ position: 'absolute', left: pl.x - 16, top: pl.y - 16, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          {planeIcon ?? (
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: flightColor, borderWidth: 2.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 4 }}>
              <RoutePlane size={17} color="#FFFFFF" turn={heading - 90} />
            </View>
          )}
        </View>
      ) : null}
      {sat.length && !noCredit ? (
        <Text style={{ position: 'absolute', right: cover.right + 6, bottom: cover.bottom + 4, color: 'rgba(255,255,255,0.7)', fontSize: 9 }}>{SAT_CREDIT}</Text>
      ) : null}
    </View>
  );
}
