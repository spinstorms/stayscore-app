// @ts-nocheck: Deno and Node code, shared by the function and its self-test.
/**
 * The map on the flight Passport card: a passport cover, navy with the world in gold foil and the countries you have flown to lit up.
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
  // a passport cover: navy, the fine wavy lines of a real passport page, the world in gold foil, your countries glowing
  // (Oliver, 26 Dec 2026: the card was "a bit boring", make it more special)
  const been = new Float32Array(width * height);
  const rest_ = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = y * 2 * W + x * 2;
      const n = y * width + x;
      const a = land[o], b = land[o + 1], c = land[o + W], d = land[o + W + 1];
      been[n] = ((a === 2) + (b === 2) + (c === 2) + (d === 2)) / 4;
      rest_[n] = ((a === 1) + (b === 1) + (c === 1) + (d === 1)) / 4;
    }
  }
  const s = height / 144; // sizes below are in points on the iPhone card
  const glow = blur(blur(been, width, height, Math.round(3 * s)), width, height, Math.round(3 * s));
  const data = new Uint8Array(width * height * 4);
  const line = (v, gap, half) => {
    const d = Math.abs(v / gap - Math.round(v / gap)) * gap;
    return d < half ? 1 : d < half + 1 ? half + 1 - d : 0;
  };
  // the waves only depend on x, so they are worked out once a column
  const w1 = new Float32Array(width);
  const w2 = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    w1[x] = Math.sin(x / (23 * s)) * 9 * s + Math.sin(x / (61 * s)) * 6 * s;
    w2[x] = Math.sin(x / (23 * s) + 2.1) * 9 * s + Math.sin(x / (47 * s)) * 6 * s;
  }
  for (let y = 0; y < height; y++) {
    const f = 1 - y / height; // the bottom edge is exactly the card's own navy (PASSPORT_LOOK)
    const fade = Math.min(1, (height - 1 - y) / (16 * s));
    for (let x = 0; x < width; x++) {
      const n = y * width + x;
      const i = n * 4;
      const sheen = 0.5 + 0.5 * Math.sin((x + y * 1.4) / (52 * s)); // foil catches the light in slanting bands
      let r = 16 + 14 * f, g = 26 + 24 * f, b = 56 + 46 * f;
      const print = Math.max(line(y + w1[x], 7 * s, 0.22 * s), line(y + w2[x], 7 * s, 0.22 * s)) * 0.17 * fade;
      r += (222 - r) * print; g += (184 - g) * print; b += (110 - b) * print;
      const rest = rest_[n] * (0.3 + 0.1 * sheen);
      r += (205 - r) * rest; g += (164 - g) * rest; b += (92 - b) * rest;
      const halo = Math.min(1, glow[n] * 1.5) * 0.55;
      r += (255 - r) * halo; g += (176 - g) * halo; b += (64 - b) * halo;
      const v = been[n];
      r += (255 - r) * v; g += (212 + 30 * sheen - g) * v; b += (122 + 74 * sheen - b) * v;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }
  return { width, height, data, channels: 4 };
}

/** a soft blur in two passes whose cost does not grow with the radius */
function blur(src, w, h, r) {
  const mid = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) sum += src[y * w + x + r];
      if (x - r - 1 >= 0) sum -= src[y * w + x - r - 1];
      if (x >= 0) mid[y * w + x] = sum / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) sum += mid[(y + r) * w + x];
      if (y - r - 1 >= 0) sum -= mid[(y - r - 1) * w + x];
      if (y >= 0) out[y * w + x] = sum / n;
    }
  }
  return out;
}
