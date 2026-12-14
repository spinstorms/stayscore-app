/**
 * The saved map for the tent-mode flight board (Oliver 13 Dec: "save the maps for the length of the flight so we don't
 * end up with a blank screen without internet"). Apple's and Google's maps only show tiles they can download, so in
 * plane mode the board went blank. This map ships inside the app (Natural Earth land, 64 small tiles, about 1.2 MB),
 * so it works anywhere, like a seat-back screen: the land and sea, the route (flown part in the flight colour, the
 * rest white), the two airports and the plane, framed on the whole route inside the open part of the screen.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Image, View } from 'react-native';
import { OFFLINE_TILES, OFFLINE_TILE_N, OFFLINE_TILE_PX } from '../lib/offlineMapTiles';
import { Text } from '../lib/TText';

type LL = { lat: number; lng: number };
const WORLD = OFFLINE_TILE_N * OFFLINE_TILE_PX;

function merc(p: LL): { x: number; y: number } {
  const lat = Math.max(-85.0511, Math.min(85.0511, p.lat));
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * WORLD, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD };
}

export function OfflineRouteMap({
  width, height, cover, path, flown, ahead, plane, heading, from, to, fromCode, toCode, flightColor, planeIcon,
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
}) {
  const frame = useMemo(() => {
    // the route in world pixels; a route across the date line is shifted so it stays in one piece
    let pts = path.map(merc);
    const xs0 = pts.map((p) => p.x);
    if (Math.max(...xs0) - Math.min(...xs0) > WORLD / 2) pts = pts.map((p) => ({ x: p.x < WORLD / 2 ? p.x + WORLD : p.x, y: p.y }));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const openW = Math.max(80, width - cover.left - cover.right);
    const openH = Math.max(80, height - cover.top - cover.bottom);
    // fit the route with room for the airport pills, never closer than the tiles look sharp (2x), never past a world
    const scale = Math.min(2, Math.max(width / WORLD, Math.min((openW * 0.8) / Math.max(1, maxX - minX), (openH * 0.75) / Math.max(1, maxY - minY))));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const ox = cover.left + openW / 2 - cx * scale;
    const oy = cover.top + openH / 2 - cy * scale;
    const wrap = (p: LL) => {
      const m = merc(p);
      return { x: (xs0.length && Math.max(...xs0) - Math.min(...xs0) > WORLD / 2 && m.x < WORLD / 2 ? m.x + WORLD : m.x) * scale + ox, y: m.y * scale + oy };
    };
    return { scale, ox, oy, wrap };
  }, [path, width, height, cover.top, cover.left, cover.right, cover.bottom]);

  const { scale, ox, oy, wrap } = frame;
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
        <View style={{ backgroundColor: 'rgba(245,240,232,0.95)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: '#1B1A17', fontSize: 13, fontWeight: '900' }}>{code}</Text>
        </View>
      </View>
    );
  };
  const pl = plane ? wrap(plane) : null;

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden', backgroundColor: '#111B26' }}>
      {tiles.map((t) => (
        <Image key={t.key} source={t.src} fadeDuration={0} style={{ position: 'absolute', left: t.left, top: t.top, width: tile + 0.5, height: tile + 0.5 }} />
      ))}
      {ahead.slice(1).map((b, i) => seg(ahead[i], b, 'rgba(255,255,255,0.75)', 3, `a${i}`))}
      {flown.slice(1).map((b, i) => seg(flown[i], b, flightColor, 5, `f${i}`))}
      {pin(from, fromCode, 'from')}
      {pin(to, toCode, 'to')}
      {pl ? (
        <View style={{ position: 'absolute', left: pl.x - 16, top: pl.y - 16, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
          {planeIcon ?? (
            <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: flightColor, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="airplane" size={16} color="#1B1A17" style={{ transform: [{ rotate: `${heading - 90}deg` }] }} />
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}
