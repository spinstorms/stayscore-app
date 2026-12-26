import type { Hotel } from './types';

const CARTO_KEY = 'cb1_5db3_1_c3957b21042bb79553569521';

export interface RouteMapTile {
  key: string;
  url: string;
  left: number;
  top: number;
  size: number;
}

export interface RouteMapPin {
  id: string;
  stopNumber: number;
  location: string;
  x: number;
  y: number;
}

export interface RouteMapSegment {
  key: string;
  cx: number;
  cy: number;
  length: number;
  angleDeg: number;
}

export interface StaticRouteMapLayout {
  tiles: RouteMapTile[];
  pins: RouteMapPin[];
  segments: RouteMapSegment[];
}

function latToTileY(lat: number, z: number): number {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
}

function lngToTileX(lng: number, z: number): number {
  return ((lng + 180) / 360) * Math.pow(2, z);
}

/**
 * Pure Web Mercator tile & pin layout calculator for embedding real Carto Voyager
 * route maps inside ViewShot PNG export cards (capturable on iOS & Android without
 * native map blank-capture glitches).
 */
export function buildStaticRouteMapLayout(
  stops: Hotel[],
  width: number,
  height: number
): StaticRouteMapLayout | null {
  const geo = stops
    .map((h, idx) => ({ hotel: h, stopNumber: idx + 1 }))
    .filter(
      (s) =>
        typeof s.hotel.lat === 'number' &&
        typeof s.hotel.lng === 'number' &&
        Number.isFinite(s.hotel.lat) &&
        Number.isFinite(s.hotel.lng)
    );
  if (!geo.length || width <= 0 || height <= 0) return null;

  const lats = geo.map((s) => s.hotel.lat);
  const lngs = geo.map((s) => s.hotel.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const cLat = (minLat + maxLat) / 2;
  const cLng = (minLng + maxLng) / 2;
  const spanLat = Math.max(0.18, (maxLat - minLat) * 1.48);
  const spanLng = Math.max(0.24, (maxLng - minLng) * 1.48);

  const TILE = 180;
  let z = 9;
  if (geo.length > 1) {
    for (let cand = 11; cand >= 2; cand--) {
      const pxX = (lngToTileX(cLng + spanLng / 2, cand) - lngToTileX(cLng - spanLng / 2, cand)) * TILE;
      const pxY = Math.abs(latToTileY(cLat - spanLat / 2, cand) - latToTileY(cLat + spanLat / 2, cand)) * TILE;
      if (pxX <= width * 0.84 && pxY <= height * 0.78) {
        z = cand;
        break;
      }
      z = cand;
    }
  } else {
    z = 9;
  }

  const cxT = lngToTileX(cLng, z);
  const cyT = latToTileY(cLat, z);
  const nTiles = Math.pow(2, z);
  const tMinX = Math.floor(cxT - width / (2 * TILE)) - 1;
  const tMaxX = Math.ceil(cxT + width / (2 * TILE)) + 1;
  const tMinY = Math.max(0, Math.floor(cyT - height / (2 * TILE)) - 1);
  const tMaxY = Math.min(nTiles - 1, Math.ceil(cyT + height / (2 * TILE)) + 1);

  const tiles: RouteMapTile[] = [];
  for (let tx = tMinX; tx <= tMaxX; tx++) {
    for (let ty = tMinY; ty <= tMaxY; ty++) {
      const wrapX = ((tx % nTiles) + nTiles) % nTiles;
      tiles.push({
        key: `${z}-${tx}-${ty}`,
        url: `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrapX}/${ty}@2x.png?key=${CARTO_KEY}`,
        left: width / 2 + (tx - cxT) * TILE,
        top: height / 2 + (ty - cyT) * TILE,
        size: TILE + 1,
      });
    }
  }

  const pins: RouteMapPin[] = geo.map((s) => ({
    id: `${s.hotel.id}-${s.stopNumber}`,
    stopNumber: s.stopNumber,
    location: s.hotel.location,
    x: width / 2 + (lngToTileX(s.hotel.lng, z) - cxT) * TILE,
    y: height / 2 + (latToTileY(s.hotel.lat, z) - cyT) * TILE,
  }));

  const segments: RouteMapSegment[] = [];
  for (let i = 0; i < pins.length - 1; i++) {
    const a = pins[i];
    const b = pins[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length > 2) {
      segments.push({
        key: `seg-${i}`,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        length,
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
  }

  return { tiles, pins, segments };
}

export interface PointsMapLayout {
  tiles: RouteMapTile[];
  points: { id: string; x: number; y: number }[];
}

/**
 * Real map tiles framed around any points (e.g. two airports for a flight share card), in Carto's free basemaps.
 * style 'dark' (dark_all) suits the dark flight cards; 'voyager' is the light one the trip card uses.
 * Images load from Carto, so none of our own bandwidth is used.
 */
export function buildPointsMapLayout(
  pts: { id: string; lat: number; lng: number }[],
  width: number,
  height: number,
  style: 'dark' | 'voyager' = 'dark',
  fill = 0.62,
  maxZoom = 10
): PointsMapLayout | null {
  const geo = pts.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (!geo.length || width <= 0 || height <= 0) return null;
  // across the date line, work in one continuous longitude range
  const base = geo[0].lng;
  const lngs = geo.map((p) => (p.lng - base > 180 ? p.lng - 360 : p.lng - base < -180 ? p.lng + 360 : p.lng));
  const lats = geo.map((p) => p.lat);
  const cLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const cLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const TILE = 256;
  let z = 2;
  for (let cand = maxZoom; cand >= 1; cand--) {
    const xs = lngs.map((l) => lngToTileX(l, cand) * TILE);
    const ys = lats.map((l) => latToTileY(l, cand) * TILE);
    if (Math.max(...xs) - Math.min(...xs) <= width * fill && Math.max(...ys) - Math.min(...ys) <= height * fill) {
      z = cand;
      break;
    }
    z = cand;
  }
  const cxT = lngToTileX(cLng, z);
  const cyT = latToTileY(cLat, z);
  const nTiles = Math.pow(2, z);
  const tiles: RouteMapTile[] = [];
  const layer = style === 'dark' ? 'dark_all' : 'voyager';
  for (let tx = Math.floor(cxT - width / (2 * TILE)) - 1; tx <= Math.ceil(cxT + width / (2 * TILE)) + 1; tx++) {
    for (let ty = Math.max(0, Math.floor(cyT - height / (2 * TILE)) - 1); ty <= Math.min(nTiles - 1, Math.ceil(cyT + height / (2 * TILE)) + 1); ty++) {
      const wrapX = ((tx % nTiles) + nTiles) % nTiles;
      tiles.push({
        key: `${layer}-${z}-${tx}-${ty}`,
        url: `https://basemaps.cartocdn.com/rastertiles/${layer}/${z}/${wrapX}/${ty}@2x.png?key=${CARTO_KEY}`,
        left: width / 2 + (tx - cxT) * TILE,
        top: height / 2 + (ty - cyT) * TILE,
        size: TILE + 1,
      });
    }
  }
  const points = geo.map((p, i) => ({
    id: p.id,
    x: width / 2 + (lngToTileX(lngs[i], z) - cxT) * TILE,
    y: height / 2 + (latToTileY(p.lat, z) - cyT) * TILE,
  }));
  return { tiles, points };
}

/**
 * The trip on a satellite picture (Esri), the same shape as buildStaticRouteMapLayout: the stops fill the map at any
 * size, where whole zoom steps left them bunched in the middle.
 */
export function buildSatelliteLayout(stops: Hotel[], width: number, height: number): StaticRouteMapLayout | null {
  const geo = stops.map((h, i) => ({ h, n: i + 1 })).filter((s) => Number.isFinite(s.h.lat) && Number.isFinite(s.h.lng));
  if (!geo.length || width <= 0 || height <= 0) return null;
  const base = geo[0].h.lng as number;
  const at = geo.map((s) => {
    const l = s.h.lng as number;
    const lng = l - base > 180 ? l - 360 : l - base < -180 ? l + 360 : l;
    return { x: lngToTileX(lng, 0), y: latToTileY(s.h.lat as number, 0) };
  });
  const xs = at.map((p) => p.x), ys = at.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // points across the whole world: never closer than about 40 km across, so one city is still a place on a map
  const world = Math.max(height, Math.min(width * 1000, (width * 0.74) / Math.max(1e-7, x1 - x0), (height * 0.62) / Math.max(1e-7, y1 - y0)));
  const left = (x0 + x1) / 2 - width / 2 / world;
  const top = Math.max(0, Math.min(1 - height / world, (y0 + y1) / 2 - height / 2 / world));
  const z = Math.max(1, Math.min(15, Math.ceil(Math.log2(world / 256))));
  const n = 2 ** z;
  const size = world / n;
  const tiles: RouteMapTile[] = [];
  for (let tx = Math.floor(left * n); tx * size < left * world + width; tx++) {
    for (let ty = Math.max(0, Math.floor(top * n)); ty < n && ty * size < top * world + height; ty++) {
      tiles.push({ key: `${z}-${tx}-${ty}`, url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${((tx % n) + n) % n}`, left: tx * size - left * world, top: ty * size - top * world, size: size + 0.6 });
    }
  }
  const pins = geo.map((s, i) => ({ id: `${s.h.id}-${s.n}`, stopNumber: s.n, location: s.h.location, x: (at[i].x - left) * world, y: (at[i].y - top) * world }));
  const segments = pins.slice(1).flatMap((b, i) => {
    const a = pins[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    return length > 2 ? [{ key: `seg-${i}`, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, length, angleDeg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }] : [];
  });
  return { tiles, pins, segments };
}
