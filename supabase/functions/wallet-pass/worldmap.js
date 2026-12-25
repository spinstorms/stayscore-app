// @ts-nocheck: Deno and Node code, shared by the function and its self-test.
/**
 * The map on the flight Passport card: the world in StayOdds orange with the countries you have flown to in white.
 * countryShapes.js is a copy of the app's lib/countryShapes.ts (Natural Earth, public domain).
 */
import { COUNTRY_SHAPES } from './countryShapes.js';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VAL = new Uint8Array(128);
for (let i = 0; i < 64; i++) VAL[A.charCodeAt(i)] = i;

let RINGS = null;
function rings() {
  if (RINGS) return RINGS;
  RINGS = [];
  for (const [iso, all] of Object.entries(COUNTRY_SHAPES)) {
    if (iso === 'AQ') continue;
    for (const s of all.split(' ')) {
      const n = [];
      let v = 0;
      let sh = 0;
      for (let i = 0; i < s.length; i++) {
        const c = VAL[s.charCodeAt(i)];
        v |= (c & 31) << sh;
        sh += 5;
        if (!(c & 32)) {
          n.push(v & 1 ? -(v >> 1) : v >> 1);
          v = sh = 0;
        }
      }
      const pts = [];
      let x = 0;
      let y = 0;
      for (let i = 0; i < n.length; i += 2) {
        x += n[i];
        y += n[i + 1];
        pts.push(x / 50, y / 50);
      }
      RINGS.push({ iso, pts });
    }
  }
  return RINGS;
}

export const cleanCountries = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map((c) => String(c).trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 250);

/** { width, height, data (RGBA), channels: 4 }: drawn at twice the size and averaged down, so edges are smooth */
export function worldMap(visited, width, height) {
  const on = new Set(visited);
  const W = width * 2;
  const H = height * 2;
  const k = W / 360;
  const top = 13 + H / k / 2; // the middle of the lived-in world sits in the middle of the card
  const px = (lng) => (lng + 180) * k;
  const py = (lat) => (top - lat) * k;
  const land = new Uint8Array(W * H); // 0 sea, 1 land, 2 been there
  const fill = (r, v) => {
    const n = r.pts.length / 2;
    let y0 = 1e9;
    let y1 = -1e9;
    for (let i = 0; i < n; i++) {
      const y = py(r.pts[i * 2 + 1]);
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y <= Math.min(H - 1, Math.floor(y1 - 0.5)); y++) {
      const xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ay = py(r.pts[i * 2 + 1]) - 0.5;
        const by = py(r.pts[j * 2 + 1]) - 0.5;
        if (ay > y === by > y) continue;
        const ax = px(r.pts[i * 2]);
        const bx = px(r.pts[j * 2]);
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = Math.max(0, Math.round(xs[i]));
        const b = Math.min(W - 1, Math.round(xs[i + 1]) - 1);
        for (let x = a; x <= b; x++) land[y * W + x] = v;
      }
    }
  };
  const box = {};
  for (const r of rings()) {
    if (!on.has(r.iso)) fill(r, 1);
    else {
      const b = (box[r.iso] ??= { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
      for (let i = 0; i < r.pts.length; i += 2) {
        b.x0 = Math.min(b.x0, px(r.pts[i])); b.x1 = Math.max(b.x1, px(r.pts[i]));
        b.y0 = Math.min(b.y0, py(r.pts[i + 1])); b.y1 = Math.max(b.y1, py(r.pts[i + 1]));
      }
    }
  }
  for (const r of rings()) if (on.has(r.iso)) fill(r, 2);
  // places too small to see (Singapore, the Maldives) get a dot
  const R = (H / 288) * 5;
  for (const b of Object.values(box)) {
    if (Math.max(b.x1 - b.x0, b.y1 - b.y0) > R * 2.4) continue;
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if (x >= 0 && y >= 0 && x < W && y < H && (x - cx) ** 2 + (y - cy) ** 2 <= R * R) land[y * W + x] = 2;
  }
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let a = 0;
      for (const o of [0, 1, W, W + 1]) {
        const v = land[y * 2 * W + x * 2 + o];
        a += v === 2 ? 0.96 : v === 1 ? 0.2 : 0;
      }
      a /= 4;
      const i = (y * width + x) * 4;
      // the same orange as the whole card at the bottom edge, a little lighter at the top
      const f = 1 - y / height;
      const bg = [178 + 26 * f, 66 + 22 * f, 15 + 16 * f];
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(bg[c] + (255 - bg[c]) * a);
      data[i + 3] = 255;
    }
  }
  return { width, height, data, channels: 4 };
}
