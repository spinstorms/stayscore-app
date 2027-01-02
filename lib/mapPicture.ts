/**
 * Pictures drawn on the phone for the passport book: the world with your countries lit up, one country's outline, and the
 * fine wavy lines of passport paper. No downloads and no map service, so they work offline and stay sharp in a shared
 * picture. Natural Earth outlines (lib/countryShapes.ts), drawn at twice the size and averaged, saved as a 16-colour PNG.
 */
import type { Ring } from './countryAt';

type RGBA = [number, number, number, number];
export type Point = { lat: number; lng: number };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(b: Uint8Array): string {
  const out: string[] = [];
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
    if (s.length > 4096) { out.push(s); s = ''; }
  }
  return out.join('') + s;
}

let CRC: Uint32Array | null = null;
function crc(b: Uint8Array, from: number, to: number): number {
  if (!CRC) {
    CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = from; i < to; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** px holds a colour number (0 to 15) for every point */
export function pngFile(px: Uint8Array, w: number, h: number, colours: RGBA[]): Uint8Array {
  const row = Math.ceil(w / 2) + 1;
  const raw = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * row + 1 + (x >> 1)] |= x & 1 ? px[y * w + x] : px[y * w + x] << 4;
  const blocks = Math.ceil(raw.length / 65535);
  const idat = new Uint8Array(raw.length + blocks * 5 + 6);
  idat[0] = 0x78; idat[1] = 1;
  let o = 2;
  let a = 1, d = 0;
  for (let i = 0; i < raw.length; i += 65535) {
    const n = Math.min(65535, raw.length - i);
    idat[o++] = i + n >= raw.length ? 1 : 0;
    idat[o++] = n & 255; idat[o++] = n >> 8; idat[o++] = ~n & 255; idat[o++] = (~n >> 8) & 255;
    idat.set(raw.subarray(i, i + n), o);
    o += n;
  }
  for (let i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; d = (d + a) % 65521; }
  idat[o++] = d >> 8; idat[o++] = d & 255; idat[o++] = a >> 8; idat[o++] = a & 255;
  const head = new Uint8Array([w >>> 24, (w >> 16) & 255, (w >> 8) & 255, w & 255, h >>> 24, (h >> 16) & 255, (h >> 8) & 255, h & 255, 4, 3, 0, 0, 0]);
  const parts: [string, Uint8Array][] = [
    ['IHDR', head],
    ['PLTE', new Uint8Array(colours.flatMap((c) => c.slice(0, 3)))],
    ['tRNS', new Uint8Array(colours.map((c) => c[3]))],
    ['IDAT', idat],
    ['IEND', new Uint8Array(0)],
  ];
  const file = new Uint8Array(8 + parts.reduce((n, [, b]) => n + b.length + 12, 0));
  file.set([137, 80, 78, 71, 13, 10, 26, 10]);
  let q = 8;
  const u32 = (n: number) => { file[q++] = n >>> 24; file[q++] = (n >> 16) & 255; file[q++] = (n >> 8) & 255; file[q++] = n & 255; };
  for (const [name, b] of parts) {
    u32(b.length);
    const from = q;
    for (let i = 0; i < 4; i++) file[q++] = name.charCodeAt(i);
    file.set(b, q);
    q += b.length;
    u32(crc(file, from, q));
  }
  return file;
}
const uri = (px: Uint8Array, w: number, h: number, colours: RGBA[]) => `data:image/png;base64,${base64(pngFile(px, w, h, colours))}`;

const R = Math.PI / 180;
/** Mercator, in degrees both ways, so shapes look the way people know them */
const up = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-84, Math.min(84, lat)) * R) / 2)) / R;

/** the world map: Miller's, the same shapes with the far north squeezed, so Greenland fits on the page whole */
const upWorld = (lat: number) => (1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * R))) / R;

type View = { up?: (lat: number) => number; k: number; x0: number; y0: number; W: number; H: number };
const project = (v: View, lat: number, lng: number) => ({ x: (lng - v.x0) * v.k, y: (v.y0 - (v.up ?? up)(lat)) * v.k });

function fillRing(land: Uint8Array, v: View, r: Ring, value: number) {
  const n = r.pts.length / 2;
  const xs: number[] = new Array(n), ys: number[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const q = project(v, r.pts[i * 2 + 1], r.pts[i * 2]);
    xs[i] = q.x; ys[i] = q.y - 0.5;
  }
  fillShape(land, v, xs, ys, value);
}

/** any closed shape, its corners in points of the big picture */
export function fillShape(land: Uint8Array, v: { W: number; H: number }, xs: number[], ys: number[], value: number) {
  const n = xs.length;
  let lo = 1e9, hi = -1e9;
  for (const y of ys) { if (y < lo) lo = y; if (y > hi) hi = y; }
  const from = Math.max(0, Math.ceil(lo)), to = Math.min(v.H - 1, Math.floor(hi));
  if (to < from) return;
  // each edge drops its crossings into the rows it passes: quick even for Canada's thousand points
  const rows: number[][] = Array.from({ length: to - from + 1 }, () => []);
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = Math.min(ys[i], ys[j]), b = Math.max(ys[i], ys[j]);
    for (let y = Math.max(from, Math.ceil(a)); y <= to && y < b; y++) rows[y - from].push(xs[i] + ((y - ys[i]) * (xs[j] - xs[i])) / (ys[j] - ys[i]));
  }
  rows.forEach((c, i) => {
    c.sort((p, q) => p - q);
    for (let k = 0; k + 1 < c.length; k += 2) {
      const a = Math.max(0, Math.round(c[k])), b = Math.min(v.W, Math.round(c[k + 1]));
      if (b > a) land.fill(value, (from + i) * v.W + a, (from + i) * v.W + b);
    }
  });
}

/** two inks over nothing, averaged from twice the size: 15 mixes fit in 16 colours. A 3 is half of each */
export function finish(land: Uint8Array, W: number, H: number, one: RGBA, two: RGBA): string {
  const w = W / 2, h = H / 2;
  const colours: RGBA[] = [];
  const at: number[] = [];
  for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) {
    at[a * 5 + b] = colours.length;
    const wa = a * one[3], wb = b * two[3], sum = wa + wb || 1;
    colours.push([0, 1, 2].map((k) => Math.round((one[k] * wa + two[k] * wb) / sum)).concat(Math.round((wa + wb) / 4)) as RGBA);
  }
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * 2 * W + x * 2;
    let a = 0, b = 0, half = 0;
    for (const v of [land[o], land[o + 1], land[o + W], land[o + W + 1]]) { if (v === 1) a++; else if (v === 2) b++; else if (v === 3) half++; }
    a += half >> 1; b += half >> 1;
    px[y * w + x] = at[a * 5 + b];
  }
  return uri(px, w, h, colours);
}

export interface MapPicture { uri: string; width: number; height: number; /** where a place is, 0 to 1 across and down */ at: (p: Point) => { x: number; y: number } }

/** the lived-in world (56 south to 84 north), about half as tall as it is wide */
export const WORLD_RATIO = (upWorld(84) - upWorld(-56)) / 360;
/** a part of the world map, as shares of it: its left and top edge, and its width (the height follows, same shape) */
export type WorldWindow = { x: number; y: number; s: number };
export const WHOLE: WorldWindow = { x: 0, y: 0, s: 1 };
const TOP = upWorld(84), TALL = TOP - upWorld(-56);
export function worldPicture(rings: Ring[], visited: string[], width: number, land: RGBA, been: RGBA, win: WorldWindow = WHOLE): MapPicture {
  const on = new Set(visited);
  const w = Math.round(width), h = Math.round(width * WORLD_RATIO);
  const v: View = { k: (w * 2) / 360 / win.s, x0: -180 + win.x * 360, y0: TOP - win.y * TALL, up: upWorld, W: w * 2, H: h * 2 };
  const px = new Uint8Array(v.W * v.H);
  for (const r of rings) if (r.iso !== 'AQ' && !on.has(r.iso)) fillRing(px, v, r, 1);
  for (const r of rings) if (on.has(r.iso)) fillRing(px, v, r, 2);
  return { uri: finish(px, v.W, v.H, land, been), width: w, height: h, at: (p) => { const q = project(v, p.lat, p.lng); return { x: q.x / v.W, y: q.y / v.H }; } };
}
/** the place under a finger on that map (0 to 1 across and down) */
export function placeAt(win: WorldWindow, x: number, y: number): Point {
  const m = TOP - (win.y + y * win.s) * TALL;
  return { lat: (Math.atan(Math.exp((m * R) / 1.25)) - Math.PI / 4) / 0.4 / R, lng: -180 + (win.x + x * win.s) * 360 };
}
/** the part of the world to show for one country, with the places you have been to in it */
export function countryWindow(rings: Ring[], iso: string, points: Point[]): WorldWindow {
  const use = mainRings(rings, iso, points);
  const lng = [...use.flatMap((r) => [r.x0, r.x1]), ...points.map((p) => p.lng)];
  const lat = [...use.flatMap((r) => [r.y0, r.y1]), ...points.map((p) => p.lat)].map((v) => Math.max(-56, Math.min(84, v)));
  if (!lng.length) return WHOLE;
  const x0 = (Math.min(...lng) + 180) / 360, x1 = (Math.max(...lng) + 180) / 360;
  const y0 = (TOP - upWorld(Math.max(...lat))) / TALL, y1 = (TOP - upWorld(Math.min(...lat))) / TALL;
  // a little of the neighbours around it, and never so close that a small island is a blob
  const s = Math.max(0.035, Math.min(1, Math.max(x1 - x0, y1 - y0) * 1.45));
  const keep = (v: number) => Math.max(0, Math.min(1 - s, v));
  return { x: keep((x0 + x1) / 2 - s / 2), y: keep((y0 + y1) / 2 - s / 2), s };
}

/** the land behind a short flight, with its real coasts: `at` is where the left top corner is and how many points a degree
 * takes; `up` says how high a latitude sits, in the same degrees */
export function coastPicture(rings: Ring[], at: { left: number; top: number; k: number }, width: number, height: number, up: (lat: number) => number, land: RGBA, lit: string[], bright: RGBA): string {
  const v: View = { k: at.k * 2, x0: at.left, y0: at.top, up, W: Math.round(width) * 2, H: Math.round(height) * 2 };
  const px = new Uint8Array(v.W * v.H);
  // a flight over the Pacific runs off the edge of the world: the other side is drawn again next to it
  for (const turn of [-360, 0, 360]) {
    if (at.left > 180 + turn || at.left + width / at.k < -180 + turn) continue;
    const side = { ...v, x0: v.x0 - turn };
    for (const r of rings) fillRing(px, side, r, lit.includes(r.iso) ? 2 : 1);
  }
  return finish(px, v.W, v.H, land, bright);
}

/** the parts of a country worth drawing: its largest piece and what lies near it (France without Guiana, Spain without the
 *  Canaries), plus the pieces you have been to */
export function mainRings(rings: Ring[], iso: string, points: Point[]): Ring[] {
  const mine = rings.filter((r) => r.iso === iso);
  if (mine.length < 2) return mine;
  const gap = (a: Ring, b: Ring) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
  const size = (r: Ring) => (r.x1 - r.x0) * (r.y1 - r.y0);
  const group = (seed: Ring) => {
    const got = new Set([seed]);
    const todo = [seed];
    while (todo.length) { const a = todo.pop()!; for (const b of mine) if (!got.has(b) && gap(a, b) < 5) { got.add(b); todo.push(b); } }
    return got;
  };
  const near = (p: Point) => mine.reduce((a, b) => (gap(b, { ...b, x0: p.lng, x1: p.lng, y0: p.lat, y1: p.lat }) < gap(a, { ...a, x0: p.lng, x1: p.lng, y0: p.lat, y1: p.lat }) ? b : a));
  const main = group(mine.reduce((a, b) => (size(b) > size(a) ? b : a)));
  const been = new Set(points.flatMap((p) => [...group(near(p))]));
  const all = new Set([...main, ...been]);
  const span = (s: Set<Ring>) => Math.max(...[...s].map((r) => r.x1)) - Math.min(...[...s].map((r) => r.x0));
  return [...(been.size && span(all) > Math.max(30, span(main) * 1.6) ? been : all)];
}

/** fewer corners than this and a country's outline no longer looks like it */
export const MIN_POINTS = 14;

export function countryPicture(rings: Ring[], iso: string, points: Point[], width: number, height: number, ink: RGBA): MapPicture | null {
  const use = mainRings(rings, iso, points);
  // Singapore is six points in this map data and came out as a kite: no outline at all is better than that
  if (use.reduce((n, r) => n + r.pts.length / 2, 0) < MIN_POINTS) return null;
  const w = Math.round(width), h = Math.round(height);
  let x0 = Math.min(...use.map((r) => r.x0)), x1 = Math.max(...use.map((r) => r.x1));
  let y0 = up(Math.min(...use.map((r) => r.y0))), y1 = up(Math.max(...use.map((r) => r.y1)));
  for (const p of points) { x0 = Math.min(x0, p.lng); x1 = Math.max(x1, p.lng); y0 = Math.min(y0, up(p.lat)); y1 = Math.max(y1, up(p.lat)); }
  // room round the edge, so a pin on the coast is not cut off
  const k = Math.min((w * 2 * 0.86) / Math.max(0.05, x1 - x0), (h * 2 * 0.86) / Math.max(0.05, y1 - y0));
  const v: View = { k, x0: (x0 + x1) / 2 - w / k, y0: (y0 + y1) / 2 + h / k, W: w * 2, H: h * 2 };
  const px = new Uint8Array(v.W * v.H);
  for (const r of use) {
    fillRing(px, v, r, 2);
    // an atoll smaller than a dot still shows
    const c = project(v, (r.y0 + r.y1) / 2, (r.x0 + r.x1) / 2);
    if ((r.x1 - r.x0) * k < 5) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const X = Math.round(c.x + x), Y = Math.round(c.y + y);
      if (x * x + y * y <= 9 && X >= 0 && Y >= 0 && X < v.W && Y < v.H) px[Y * v.W + X] = 2;
    }
  }
  return { uri: finish(px, v.W, v.H, ink, ink), width: w, height: h, at: (p) => { const q = project(v, p.lat, p.lng); return { x: q.x / v.W, y: q.y / v.H }; } };
}

/** the fine crossing waves printed on a passport's pages */
export function wavesPicture(w: number, h: number, ink: RGBA): string {
  const colours: RGBA[] = Array.from({ length: 16 }, (_, i) => [ink[0], ink[1], ink[2], Math.round((ink[3] * i) / 15)]);
  const px = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    const a = Math.sin(x / 46) * 18 + Math.sin(x / 121) * 12;
    const b = Math.sin(x / 46 + 2.1) * 18 + Math.sin(x / 93) * 12;
    for (let y = 0; y < h; y++) {
      let on = 0;
      for (const v of [y + a, y + b]) { const d = Math.abs(v / 15 - Math.round(v / 15)) * 15; on = Math.max(on, d < 0.6 ? 1 : d < 1.6 ? 1.6 - d : 0); }
      px[y * w + x] = Math.round(on * 15);
    }
  }
  return uri(px, w, h, colours);
}
