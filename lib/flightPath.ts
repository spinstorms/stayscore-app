/**
 * A rough "usual route" for a long flight instead of a straight great-circle line: it bends around airspace
 * that airlines currently avoid (Russia, Ukraine and Belarus, and conflict zones such as Iran, Iraq, Syria,
 * Yemen, Libya and North Korea) through a few well-used corridors (Turkey → Caucasus → Caspian → Central Asia,
 * the Gulf, India, the polar route). It is an illustration, not a flight plan. Pure maths, no network.
 */
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { runOn } from './dateLimits.ts';

export type LL = { lat: number; lng: number };

// [lng, lat] rings, deliberately rough
const AVOID: [number, number][][] = [
  // Russia
  [[28, 70], [30, 60], [28, 56.5], [31.5, 52.5], [38, 47.5], [40, 43.5], [47.5, 41.8], [49, 46], [55, 51], [61, 50.5], [69, 55], [80, 50.8],
   [87, 49.2], [97, 50.5], [107, 50.5], [116, 49.8], [120, 52.5], [127, 49.8], [134, 48], [131, 43], [141, 45.5], [150, 46], [163, 52],
   [180, 62], [180, 73], [100, 79], [60, 78], [30, 70.5]],
  // Ukraine + Belarus
  [[22.5, 48], [24, 52], [23.5, 54], [26.5, 55.7], [31, 56], [32, 52.3], [40, 49.6], [39.5, 47], [35, 45.6], [33, 44.4], [30, 45.6], [28, 45.6]],
  // Iran
  [[44, 39.5], [48, 38.5], [53, 37.3], [61, 36.6], [61.3, 31], [63, 25.2], [57, 25.6], [51, 27.8], [48.6, 30], [46, 33], [45.5, 35.5]],
  // Iraq + Syria
  [[35.8, 36.6], [42, 37.2], [45, 37], [45.6, 35.4], [46.2, 33], [48.5, 30], [47.5, 29], [44.5, 29.2], [39, 32], [36, 32.3], [35.6, 34.6]],
  // Yemen
  [[42.6, 16.5], [52, 17], [53, 16.6], [52, 15], [45, 12.6], [43.3, 12.7]],
  // Libya
  [[9.5, 30], [11.5, 33], [25, 32], [25, 22], [20, 20], [14, 22.5], [10, 24.5]],
  // North Korea
  [[124.2, 40], [128, 41.5], [130.7, 42.3], [129.5, 40.7], [128.3, 38.6], [126.7, 37.8], [124.6, 38]],
];

// corridor waypoints [lat, lng]
const WAYPOINTS: [number, number][] = [
  [41.0, 29.0], [39.9, 32.9], [41.7, 44.8], [40.4, 49.9], [40.0, 53.0], [39.8, 59.0], [39.8, 64.4], [41.3, 69.3],
  [34.5, 69.2], [31.5, 74.3], [28.6, 77.2], [22.6, 88.4], [16.8, 96.2], [43.2, 76.9], [43.8, 87.6], [40.0, 116.0],
  [47.9, 106.9], [30.0, 31.2], [24.7, 46.7], [21.5, 39.2], [23.6, 58.6], [25.2, 55.3], [19.0, 72.8], [37.9, 23.7],
  [60.2, 25.0], [61.2, -149.9], [72.0, -40.0], [80.0, 10.0], [86.0, 100.0], [64.0, -22.0], [35.0, 24.0], [26.0, 51.6],
  // south from Finland and the Baltics, and across Poland, Hungary and Romania: without these Helsinki to Singapore
  // went out to Iceland and back to get round Russia (Oliver 25 Dec, AY 131)
  [57.2, 21.0], [54.0, 19.5], [52.2, 20.5], [47.5, 20.5], [44.4, 26.1], [59.4, 18.0],
  // round North Korea, then the North Pacific below the Kurils to Alaska (Tokyo to New York went by way of Europe),
  // and the Bering Strait way over the top
  [36.6, 127.2], [37.2, 123.0], [37.3, 131.5], [41.5, 144.0], [45.5, 155.0], [51.0, 167.0], [54.0, -178.0], [57.0, -160.0],
  [65.6, -168.9], [74.0, -170.0], [70.5, 18.0],
  // the Gulf to Turkey and the Caucasus over Jordan and Cyprus
  [30.3, 36.6], [34.0, 33.0], [36.9, 34.6],
  // west of Libya, over Tunisia and Algeria
  [35.0, 9.5], [29.0, 6.0], [21.0, 4.0],
];

const R = Math.PI / 180;

function inRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const blocked = (p: LL, rings = AVOID) => rings.some((ring) => inRing(p.lng, p.lat, ring));

export function distKm(a: LL, b: LL): number {
  const h = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lng - a.lng) * R) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function alongGC(a: LL, b: LL, f: number): LL {
  const [la1, lo1, la2, lo2] = [a.lat * R, a.lng * R, b.lat * R, b.lng * R];
  const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
  if (!d) return { lat: a.lat, lng: a.lng };
  const A = Math.sin((1 - f) * d) / Math.sin(d);
  const B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
  const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
  const z = A * Math.sin(la1) + B * Math.sin(la2);
  return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / R, lng: Math.atan2(y, x) / R };
}

/** Does the great-circle hop a→b cross avoided airspace (ignoring the first/last 250 km near the airports)? */
function hopClear(a: LL, b: LL, ends: LL[], rings: typeof AVOID): boolean {
  const km = distKm(a, b);
  const n = Math.max(2, Math.ceil(km / 120));
  for (let i = 1; i < n; i++) {
    const p = alongGC(a, b, i / n);
    if (ends.some((e) => distKm(p, e) < 250)) continue;
    if (blocked(p, rings)) return false;
  }
  return true;
}

const memo = new Map<string, LL[]>();

/** Points to draw for a flight: [from, …corridor waypoints…, to]. Short or unobstructed flights stay direct. */
export function flightRoute(from: LL, to: LL): LL[] {
  const key = `${from.lat.toFixed(2)},${from.lng.toFixed(2)}>${to.lat.toFixed(2)},${to.lng.toFixed(2)}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const ends = [from, to];
  let out: LL[] = [from, to];
  // a flight to or from one of those countries flies over it (Dubai to Tehran went round by Turkey)
  const rings = AVOID.filter((ring) => !ends.some((e) => inRing(e.lng, e.lat, ring)));
  if (distKm(from, to) > 1200 && !hopClear(from, to, ends, rings)) {
    const nodes: LL[] = [from, to, ...WAYPOINTS.map(([lat, lng]) => ({ lat, lng })).filter((w) => !blocked(w))];
    const N = nodes.length;
    const dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
    dist[0] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === 1) break;
      done[u] = true;
      for (let v = 0; v < N; v++) {
        if (done[v] || v === u) continue;
        const km = distKm(nodes[u], nodes[v]);
        if (km > 7000 || dist[u] + km >= dist[v]) continue;
        if (!hopClear(nodes[u], nodes[v], ends, rings)) continue;
        dist[v] = dist[u] + km;
        prev[v] = u;
      }
    }
    // no sensible way round: the straight line is nearer the truth than a tour of the world
    if (prev[1] >= 0 && dist[1] < distKm(from, to) * 1.8) {
      const path: LL[] = [];
      for (let v = 1; v >= 0; v = prev[v]) path.unshift(nodes[v]);
      out = path;
    }
  }
  memo.set(key, out);
  return out;
}

/** Point a fraction f (0–1) of the way along a multi-hop route, by distance. */
export function alongRoute(pts: LL[], f: number): LL {
  if (pts.length < 2) return pts[0];
  const legs = pts.slice(1).map((p, i) => distKm(pts[i], p));
  const total = legs.reduce((s, x) => s + x, 0) || 1;
  let want = Math.min(Math.max(f, 0), 1) * total;
  for (let i = 0; i < legs.length; i++) {
    if (want <= legs[i] || i === legs.length - 1) return alongGC(pts[i], pts[i + 1], legs[i] ? want / legs[i] : 0);
    want -= legs[i];
  }
  return pts[pts.length - 1];
}

/**
 * The drawn route bent so it runs through where the plane really is. The real plane is often 100 km or more to one side
 * of the usual route, and stood beside its own line over the sea (Oliver, 26 Dec 2026: "is it crashing?"). `cut` is the
 * plane's place in the list: flown before it, still to fly after it. The bend fades out towards both airports.
 */
export function throughPlane(path: LL[], plane: LL): { path: LL[]; cut: number } {
  if (path.length < 3) return { path: [path[0], plane, path[path.length - 1]], cut: 1 };
  let cut = 1;
  for (let i = 2; i < path.length - 1; i++) if (distKm(path[i], plane) < distKm(path[cut], plane)) cut = i;
  const dLat = plane.lat - path[cut].lat;
  const dLng = ((plane.lng - path[cut].lng + 540) % 360) - 180;
  const last = path.length - 1;
  return {
    cut,
    path: path.map((p, i) => {
      const u = i <= cut ? i / cut : (last - i) / (last - cut);
      const w = u * u * (3 - 2 * u);
      return { lat: p.lat + dLat * w, lng: p.lng + dLng * w };
    }),
  };
}

/**
 * The line for a flight whose plane was heard: what it has really flown (`trail`, from adsb.lol), then the usual route on
 * from where it is. Parts nobody heard, and the start when it was first heard later on, follow the usual route.
 * `gaps` are those parts, as [first, last] places in the line, so they can be drawn fainter: nobody knows the way it
 * went there (Oliver, 27 Dec 2026: "is that the real route line? Make sure it is").
 */
export const UNHEARD_KM = 400;
export function flightLine(path: LL[], plane: LL, trail?: [number, number][] | null): { path: LL[]; cut: number; gaps: [number, number][] } {
  const on = throughPlane(path, plane);
  const pts = (trail ?? []).map(([lat, lng]) => ({ lat, lng }));
  if (pts.length < 2 || distKm(pts[pts.length - 1], plane) > 3500) return { ...on, gaps: [[0, on.cut]] };
  const gaps: [number, number][] = [];
  const flown: LL[] = distKm(path[0], pts[0]) < 60 ? [path[0]] : (() => { const s = throughPlane(path, pts[0]); return s.path.slice(0, s.cut); })();
  if (flown.length > 1) gaps.push([0, flown.length]);
  for (const p of [...pts, plane]) {
    const from = flown[flown.length - 1], far = distKm(from, p), at = flown.length - 1, n = Math.ceil(far / 300);
    // a long stretch with no receiver goes the way flights usually do between the two places it was heard
    if (far > 1200) flown.push(...smoothFlightPath(from, p).slice(1, -1));
    else for (let k = 1; k < n; k++) flown.push(alongGC(from, p, k / n));
    flown.push(p);
    if (far > UNHEARD_KM && !(at === 0 && flown.length === 2)) gaps.push([at, flown.length - 1]);
  }
  // keep the longitudes running on over the date line, as the rest of the line does
  let last = flown[0].lng;
  const run = (p: LL) => { last = runOn(p.lng, last); return { lat: p.lat, lng: last }; };
  const cut = flown.length - 1;
  return { cut, gaps, path: [...flown, ...on.path.slice(on.cut + 1)].map(run) };
}

/** the flown part cut into pieces: heard, and not heard */
export function flownParts(cut: number, gaps: [number, number][]): { from: number; to: number; heard: boolean }[] {
  const out: { from: number; to: number; heard: boolean }[] = [];
  let at = 0;
  for (const [a, b] of gaps) {
    if (a > at) out.push({ from: at, to: a, heard: true });
    out.push({ from: a, to: Math.min(b, cut), heard: false });
    at = b;
  }
  if (at < cut) out.push({ from: at, to: cut, heard: true });
  return out;
}

const smoothMemo = new Map<string, LL[]>();

/**
 * The drawn line: the corridor route densified along great circles, then corners rounded off
 * (Chaikin cutting on the sphere) so it reads like a flown path rather than a zig-zag.
 */
export function smoothFlightPath(from: LL, to: LL): LL[] {
  const key = `${from.lat},${from.lng}>${to.lat},${to.lng}`;
  const hit = smoothMemo.get(key);
  if (hit) return hit;
  const hops = flightRoute(from, to);
  const dense: LL[] = [hops[0]];
  for (let i = 1; i < hops.length; i++) {
    // a bent route is cut into longer pieces, so the rounding below makes wide turns rather than a kink
    // (a straight route has 60 pieces at least: the plane stands on one of these points, and Amsterdam to London had only the middle
    // one, so it was drawn halfway five minutes after leaving; Oliver, 1 Jan 2027)
    const n = Math.max(hops.length > 2 ? 1 : 60, Math.ceil(distKm(hops[i - 1], hops[i]) / (hops.length > 2 ? 700 : 250)));
    for (let k = 1; k <= n; k++) dense.push(alongGC(hops[i - 1], hops[i], k / n));
  }
  if (hops.length <= 2) {
    smoothMemo.set(key, dense);
    return dense;
  }
  type V = [number, number, number];
  const toV = (p: LL): V => [Math.cos(p.lat * R) * Math.cos(p.lng * R), Math.cos(p.lat * R) * Math.sin(p.lng * R), Math.sin(p.lat * R)];
  const toLL = (v: V): LL => {
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return { lat: Math.asin(v[2] / m) / R, lng: Math.atan2(v[1], v[0]) / R };
  };
  let vs: V[] = dense.map(toV);
  for (let it = 0; it < 4; it++) {
    const out: V[] = [vs[0]];
    for (let i = 0; i < vs.length - 1; i++) {
      const a = vs[i], b = vs[i + 1];
      out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1], 0.75 * a[2] + 0.25 * b[2]]);
      out.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1], 0.25 * a[2] + 0.75 * b[2]]);
    }
    out.push(vs[vs.length - 1]);
    vs = out;
  }
  // thin back out to a sensible number of points for the map
  const step = Math.max(1, Math.floor(vs.length / 160));
  const res = vs.filter((_, i) => i % step === 0 || i === vs.length - 1).map(toLL);
  res[0] = from;
  res[res.length - 1] = to;
  smoothMemo.set(key, res);
  return res;
}
