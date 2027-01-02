import type { Pin } from './airportPins';
import { alongGC } from './flightPath';

const R = Math.PI / 180;
/** degrees apart, over the globe */
export const apart = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.acos(Math.max(-1, Math.min(1, Math.sin(a.lat * R) * Math.sin(b.lat * R) + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.cos((a.lng - b.lng) * R)))) / R;
/** Apple's globe comes much closer near a pole and breaks the line there; our own one on Android has no such trouble */
const APPLE = 45;

/** where the globe faces: one route alone is seen whole, both its ends; else close to the airport */
export function facing(p: Pin | undefined, pins: readonly Pin[], poles = false, cap = APPLE, /** how far up towards the airport: seen from nearer, more */ lean = 0.6): { latitude: number; longitude: number } {
  if (!p) return { latitude: 24, longitude: 50 };
  if (pins.length !== 2) return { latitude: p.lat * lean, longitude: p.lng };
  const mid = alongGC(pins[0], pins[1], 0.5);
  if (poles || Math.abs(mid.lat) <= cap) return { latitude: mid.lat, longitude: mid.lng };
  // the way goes over the top (Singapore to New York): the place below the cap from where the farther end is nearest
  let best = { latitude: 0, longitude: 0 }, least = 999;
  for (let lat = -cap; lat <= cap; lat += 5) for (let lng = -180; lng < 180; lng += 5) {
    const d = Math.max(apart({ lat, lng }, pins[0]), apart({ lat, lng }, pins[1]));
    if (d < least) { least = d; best = { latitude: lat, longitude: lng }; }
  }
  return best;
}
/** the globe opens this much nearer than whole, so it runs off the edges and you see there is more to turn to (Oliver, 2 Jan 2027: "way too zoomed out ... trying to show
 *  all of the routes"). One route alone still shows both its ends */
export const NEARER = 1.5;
/** how many degrees of the map one route alone needs; null: the whole globe */
export function spanOf(pins: readonly Pin[]): number | null {
  const d = pins.length === 2 ? apart(pins[0], pins[1]) : 99;
  return d < 40 ? Math.max(3, d * 2.2) : null;
}

/** Apple's map has nothing above 85 degrees, and a route over the Pole was drawn with a gap. That one goes round it in a smooth bend; no places between for any other */
export function overTop(a: { lat: number; lng: number }, b: { lat: number; lng: number }): { lat: number; lng: number }[] {
  const turn = ((b.lng - a.lng + 540) % 360) - 180;
  if (Math.abs(turn) < 120 || ![3, 4, 5, 6, 7].some((i) => Math.abs(alongGC(a, b, i / 10).lat) > 79)) return [];
  const on = (p: { lat: number; lng: number }) => [Math.cos(p.lat * R) * Math.cos(p.lng * R), Math.cos(p.lat * R) * Math.sin(p.lng * R), Math.sin(p.lat * R)];
  const A = on(a), B = on(b), C = on({ lat: 40 * Math.sign(alongGC(a, b, 0.5).lat), lng: a.lng + turn / 2 });
  return Array.from({ length: 39 }, (_, i) => {
    const t = (i + 1) / 40, [x, y, z] = A.map((v, k) => (1 - t) * (1 - t) * v + 0.4 * t * (1 - t) * C[k] + t * t * B[k]);
    return { lat: Math.atan2(z, Math.hypot(x, y)) / R, lng: Math.atan2(y, x) / R };
  });
}

/** Thousands of lines at once made Apple's map slow (Oliver, 2 Jan 2027: "it struggles"). From far away only so many are drawn: every place keeps its longest one,
 *  then the longest of the rest, for the shortest cannot be told apart from there. The same two airports are one line. */
export function thin<W extends { a: Pin; b: Pin }>(ways: readonly W[], most: number): readonly W[] {
  if (ways.length <= most) return ways;
  const one = new Map<string, W>();
  for (const w of ways) { const k = w.a.code < w.b.code ? w.a.code + w.b.code : w.b.code + w.a.code; if (!one.has(k)) one.set(k, w); }
  const all = [...one.values()].map((w) => ({ w, d: apart(w.a, w.b) })).sort((x, y) => y.d - x.d);
  if (all.length <= most) return all.map((x) => x.w);
  const met = new Set<string>(), first: W[] = [], rest: W[] = [];
  for (const { w } of all) { if (met.has(w.a.code) && met.has(w.b.code)) rest.push(w); else { met.add(w.a.code); met.add(w.b.code); first.push(w); } }
  return [...first, ...rest].slice(0, most);
}

export interface Look { lat: number; lng: number; zoom: number }
/** The way from one view of the globe to another, as a camera would fly it: round the globe, out a little in the middle of a long way, in at the end.
 *  `t` from 0 to 1, slow at both ends */
export function between(a: Look, b: Look, t: number): Look {
  const k = t * t * (3 - 2 * t), d = apart(a, b), p = d > 0.5 && d < 179 ? alongGC(a, b, k) : { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + ((((b.lng - a.lng + 540) % 360) - 180) * k) };
  // never further out than the whole globe, or the nearer of the two views
  const out = Math.max(0, Math.min(a.zoom, b.zoom) - 1.9) * Math.min(1, d / 50);
  return { ...p, zoom: a.zoom + (b.zoom - a.zoom) * k - out * Math.sin(Math.PI * k) };
}

/** a route's colour at full strength, and the outline that lifts it off the sea and the land: white, or navy round a pale one (Oliver, 2 Jan 2027: "it
 *  doesn't look like it's very confident, those lines") */
export function bold(hex: string, /** with no outline: bright enough to stand on the dark sea by itself */ bare = false): { core: string; edge: string } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  if (d < 0.08) return { core: hex, edge: l > 0.6 ? '#0B2233' : '#FFFFFF' };
  const h = (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, L = bare ? Math.max(0.58, Math.min(l, 0.62)) : Math.min(l, 0.5), S = Math.max(bare ? 1 : 0.85, Math.min(1, d / (1 - Math.abs(2 * l - 1))));
  const f = (n: number) => { const k = (n + h / 30) % 12; return L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }, c = [f(0), f(8), f(4)];
  return { core: `#${c.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`, edge: 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] > 0.62 ? '#0B2233' : '#FFFFFF' };
}
/** with more routes than this, no outline: on British Airways (204 places) it took 60 to 90 MB more memory and up to four times the work to open (measured 2 Jan 2027) */
export const OUTLINED = 60;
