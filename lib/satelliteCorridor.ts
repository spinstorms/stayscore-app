/**
 * Satellite pictures along the route, saved before take-off so the offline flight map shows real land and sea in plane
 * mode (Oliver 19 Dec on LO 1285: "offline satellite maps should be automatic for flights").
 *
 * Source: NASA GIBS, Blue Marble Next Generation (free and open, NASA asks only for the acknowledgement shown on the
 * map). EOX Sentinel-2 cloudless was the first plan, but since June 2026 it needs a paid licence for commercial apps.
 * Phones download the tiles straight from NASA, so nothing passes through our GitHub or Supabase bandwidth.
 *
 * Only a strip along the route, zooms 3 to 7 (about 1.2 km a pixel at 7), at most ~500 tiles (~10 MB). Mobile data is fine too
 * (Oliver 20 Dec: a changed flight with no Wi-Fi shouldn't leave you with no satellite map): on mobile data it saves zooms
 * 3 to 6 (about half the tiles, ~1 to 4 MB), and Wi-Fi tops up zoom 7 later.
 * The tiles are kept in one shared folder, so flights over the same area reuse them.
 */
import { useEffect, useState } from 'react';
import { optionalPackage } from './nativeOptional';

type LL = { lat: number; lng: number };
type FsPkg = typeof import('expo-file-system');
type NetPkg = typeof import('expo-network');

const IS_WEB = process.env.EXPO_OS === 'web';
const URL = (z: number, x: number, y: number) =>
  `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`;
export const SAT_ZOOMS = [3, 4, 5, 6, 7];
export const SAT_MIN_Z = 3;
export const SAT_MAX_Z = 7;
export const SAT_CREDIT = 'Imagery: NASA GIBS, Blue Marble';
const MAX_TILES = 520;
const CACHE_LIMIT = 4000;

function fs(): FsPkg | null {
  if (IS_WEB) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<FsPkg>('FileSystem', () => require('expo-file-system'));
}
function net(): NetPkg | null {
  if (IS_WEB) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<NetPkg>('ExpoNetwork', () => require('expo-network'));
}

export const satKey = (z: number, x: number, y: number) => `${z}_${x}_${y}`;

// ---- which tiles are saved (shared by every map on screen) ----
let saved: Set<string> | null = null;
let baseUri = '';
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

function folder() {
  const F = fs();
  if (!F) return null;
  try {
    const d = new F.Directory(F.Paths.document, 'sat-tiles');
    if (!d.exists) d.create();
    return d;
  } catch {
    return null;
  }
}

function loadSaved(): Set<string> {
  if (saved) return saved;
  saved = new Set();
  const d = folder();
  if (!d) return saved;
  try {
    baseUri = d.uri.endsWith('/') ? d.uri : `${d.uri}/`;
    for (const item of d.list()) {
      const name = (item as { name?: string }).name || '';
      if (name.endsWith('.jpg')) saved.add(name.slice(0, -4));
    }
    // keep the folder from growing without end: past the limit start again (the next flight refills its own strip)
    if (saved.size > CACHE_LIMIT) {
      d.delete();
      d.create();
      saved = new Set();
    }
  } catch {
    // unreadable folder: show the built-in map only
  }
  return saved;
}

/** the saved tile's file address, or null */
export function satUri(z: number, x: number, y: number): string | null {
  const s = loadSaved();
  return s.has(satKey(z, x, y)) && baseUri ? `${baseUri}${satKey(z, x, y)}.jpg` : null;
}

/** re-renders when new tiles arrive; returns a counter to put in deps */
export function useSatelliteTiles(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    loadSaved();
    const f = () => setN((v) => v + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return n;
}

// ---- the strip along the route ----
function tileOf(p: LL, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const lat = Math.max(-85.05, Math.min(85.05, p.lat));
  const s = Math.sin((lat * Math.PI) / 180);
  const x = Math.floor(((p.lng + 180) / 360) * n);
  const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  return { x: ((x % n) + n) % n, y: Math.max(0, Math.min(n - 1, y)) };
}

/** points along the great circle, about every 25 km */
export function greatCircle(a: LL, b: LL): LL[] {
  const r = Math.PI / 180;
  const [la1, lo1, la2, lo2] = [a.lat * r, a.lng * r, b.lat * r, b.lng * r];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
  if (!d) return [a, b];
  const steps = Math.max(2, Math.ceil((d * 6371) / 25));
  const out: LL[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
    const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
    const zz = A * Math.sin(la1) + B * Math.sin(la2);
    out.push({ lat: Math.atan2(zz, Math.hypot(x, y)) / r, lng: Math.atan2(y, x) / r });
  }
  return out;
}

/** the tiles a route needs: the route's tiles and their neighbours at each zoom, lowest zooms first */
export function corridorTiles(path: LL[]): { z: number; x: number; y: number }[] {
  const out: { z: number; x: number; y: number }[] = [];
  const seen = new Set<string>();
  for (const z of SAT_ZOOMS) {
    const n = 2 ** z;
    for (const p of path) {
      const t = tileOf(p, z);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const x = (((t.x + dx) % n) + n) % n;
          const y = t.y + dy;
          if (y < 0 || y >= n) continue;
          const k = satKey(z, x, y);
          if (seen.has(k)) continue;
          seen.add(k);
          out.push({ z, x, y });
        }
      }
    }
    // a very long route: stop before the strip gets big (the lower zooms already cover it)
    if (out.length > MAX_TILES) return out.slice(0, MAX_TILES);
  }
  return out;
}

const running = new Set<string>();

/**
 * Saves the strip for a flight, once, on any connection (on mobile data without the most detailed zoom). Safe to call on every render of a
 * flight screen: it does nothing if the strip is saved or a download for it is running.
 */
export async function prepareSatelliteForRoute(from: LL | null | undefined, to: LL | null | undefined): Promise<void> {
  const F = fs();
  const N = net();
  if (!F || !from || !to || !Number.isFinite(from.lat) || !Number.isFinite(to.lat)) return;
  const id = `${from.lat.toFixed(2)},${from.lng.toFixed(2)}>${to.lat.toFixed(2)},${to.lng.toFixed(2)}`;
  if (running.has(id)) return;
  const have = loadSaved();
  let wifi = false;
  try {
    const st = N ? await N.getNetworkStateAsync() : null;
    if (!st || st.isConnected === false || st.isInternetReachable === false) return;
    wifi = st.type === N!.NetworkStateType.WIFI || st.type === N!.NetworkStateType.ETHERNET;
  } catch {
    return;
  }
  const want = corridorTiles(greatCircle(from, to)).filter((t) => !have.has(satKey(t.z, t.x, t.y)) && (wifi || t.z < SAT_MAX_Z));
  if (!want.length) return;
  const d = folder();
  if (!d) return;
  running.add(id);
  try {
    let i = 0;
    let since = 0;
    const worker = async () => {
      while (i < want.length) {
        const t = want[i++];
        const k = satKey(t.z, t.x, t.y);
        try {
          const file = new F.File(d, `${k}.jpg`);
          if (!file.exists) await F.File.downloadFileAsync(URL(t.z, t.x, t.y), file);
          have.add(k);
          if (++since >= 25) { since = 0; notify(); }
        } catch {
          // a missing tile (open sea at a zoom NASA skips) or a dropped connection: the built-in map shows there
        }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    notify();
  } finally {
    running.delete(id);
  }
}
