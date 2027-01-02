/**
 * The drawings on the passport's own pages, made on the phone like the maps in lib/mapPicture.ts: a globe with a thread wound
 * round it, the star of a compass, the arc of a flight and a dotted line. Drawn at twice the size and averaged.
 */
import type { Ring } from './countryAt';
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { fillShape, finish } from './mapPicture.ts';

type RGBA = [number, number, number, number];
type Big = { px: Uint8Array; W: number; H: number };
const R = Math.PI / 180;
const GOLD: RGBA = [226, 190, 120, 255], FAINT: RGBA = [226, 190, 120, 51], PAPER: RGBA = [248, 241, 226, 255], ORANGE: RGBA = [232, 80, 26, 255];
const big = (w: number, h: number): Big => ({ px: new Uint8Array(w * h * 4), W: w * 2, H: h * 2 });

/** a round pen drawn along a line; `where` keeps it inside a shape */
function pen(b: Big, pts: number[], width: number, value: number, where?: (x: number, y: number) => boolean) {
  const r = Math.max(0.6, width / 2), step = Math.max(1, width / 5);
  const spans: number[] = [];
  for (let y = -Math.floor(r); y <= r; y++) spans.push(y, Math.sqrt(Math.max(0, r * r - y * y)));
  const dot = (x: number, y: number) => {
    if (where && !where(x, y)) return;
    const row = Math.round(y);
    for (let i = 0; i < spans.length; i += 2) {
      const Y = row + spans[i];
      if (Y < 0 || Y >= b.H) continue;
      const a = Math.max(0, Math.round(x - spans[i + 1])), z = Math.min(b.W, Math.round(x + spans[i + 1]));
      if (z > a) b.px.fill(value, Y * b.W + a, Y * b.W + z);
    }
  };
  for (let i = 2; i < pts.length; i += 2) {
    const dx = pts[i] - pts[i - 2], dy = pts[i + 1] - pts[i - 1];
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
    for (let k = i === 2 ? 0 : 1; k <= n; k++) dot(pts[i - 2] + (dx * k) / n, pts[i - 1] + (dy * k) / n);
  }
}

// ---------- the globe ----------

const TILT = 16 * R;
/** the side of the world to show: Europe, Africa and Asia in one view, the Americas, or Asia and Australia */
export const globeSide = (homeLng: number | null): number => (homeLng == null ? 62 : homeLng < -30 ? -80 : homeLng > 95 ? 118 : 62);
function onGlobe(lng0: number, lat: number, lng: number): [number, number, number] {
  const a = lat * R, o = (lng - lng0) * R;
  return [Math.cos(a) * Math.sin(o), Math.cos(TILT) * Math.sin(a) - Math.sin(TILT) * Math.cos(a) * Math.cos(o), Math.sin(TILT) * Math.sin(a) + Math.cos(TILT) * Math.cos(a) * Math.cos(o)];
}
/** the land and a faint net of lines, to lie on a round dark sea */
export function globePicture(rings: Ring[], lng0: number, size: number): string {
  const b = big(size, size), c = size;
  const net = (f: (t: number) => [number, number]) => {
    let run: number[] = [];
    for (let t = 0; t <= 90; t++) {
      const [x, y, z] = onGlobe(lng0, ...f(t / 90));
      if (z > 0) run.push(c + x * c, c - y * c);
      if (z <= 0 || t === 90) { if (run.length > 2) pen(b, run, (size / 260) * 1.5, 2); run = []; }
    }
  };
  for (let l = -60; l <= 60; l += 30) net((t) => [l, t * 360 - 180]);
  for (let o = -180; o < 180; o += 30) net((t) => [t * 170 - 85, o]);
  for (const r of rings) {
    if (r.iso === 'AQ') continue;
    const xs: number[] = [], ys: number[] = [];
    let seen = false;
    for (let i = 0; i < r.pts.length; i += 2) {
      let [x, y, z] = onGlobe(lng0, r.pts[i + 1], r.pts[i]);
      // what lies behind is pushed out to the edge, so a country cut by it still closes
      if (z > 0) seen = true; else { const m = Math.hypot(x, y) || 1; x /= m; y /= m; }
      xs.push(c + x * c); ys.push(c - y * c - 0.5);
    }
    if (seen) fillShape(b.px, b, xs, ys, 1);
  }
  return finish(b.px, b.W, b.H, GOLD, FAINT);
}

/** how far out the thread runs, in globe radiuses */
export const THREAD = 1.17;
const LEAN = 17 * R, ROLL = -20 * R, END = 0.4 * Math.PI;
/** how much of the globe's height the loops take: a few lie close together, many fill it */
const heightFor = (turns: number) => (turns > 7 ? 1.4 : Math.min(1.12, 0.42 * turns));
function onThread(turns: number, t: number): [number, number, number] {
  const th = (t - turns) * 2 * Math.PI + END, tall = heightFor(turns), h = tall / 2 - (tall * t) / turns;
  const q = Math.sqrt(THREAD * THREAD - h * h);
  const x = -q * Math.cos(th), z = q * Math.sin(th);
  const y = h * Math.cos(LEAN) - z * Math.sin(LEAN);
  return [x * Math.cos(ROLL) - y * Math.sin(ROLL), x * Math.sin(ROLL) + y * Math.cos(ROLL), h * Math.sin(LEAN) + z * Math.cos(LEAN)];
}
/** the space between two loops, in globe radiuses */
export const loopGap = (turns: number) => heightFor(turns) / Math.max(1, turns);

/** the thread: one turn for every lap. `r` is the globe's radius in the picture, whose middle is the globe's */
export function threadPicture(turns: number, w: number, h: number, r: number, line: number): string {
  const b = big(w, h);
  const steps = Math.ceil(turns * 110);
  const front: number[][] = [], back: number[][] = [];
  let run: number[] = [], kind = 0;
  const close = () => { if (run.length > 2) (kind === 1 ? front : back).push(run); };
  for (let i = 0; i <= steps; i++) {
    const [x, y, z] = onThread(turns, (turns * i) / steps);
    const now = z >= 0 ? 1 : x * x + y * y < 1 ? 0 : 2;
    const px = w + x * r * 2, py = h - y * r * 2;
    if (now !== kind) { if (kind && now) run.push(px, py); close(); run = []; kind = now; }
    if (kind) run.push(px, py);
  }
  close();
  const inside = (x: number, y: number) => Math.hypot(x - w, y - h) < r * 2;
  for (const p of back) pen(b, p, line * 1.7, 3);
  for (const p of front) pen(b, p, line * 3.4, 1, inside);
  for (const p of front) pen(b, p, line * 2, 2);
  return finish(b.px, b.W, b.H, PAPER, ORANGE);
}
/** where the numbers and the plane sit, in globe radiuses from its middle (y down) */
export function threadMarks(turns: number, every: number): { marks: { k: number; x: number; y: number }[]; plane: { x: number; y: number; turn: number } } {
  const laps = Math.floor(turns), marks: { k: number; x: number; y: number }[] = [];
  for (let k = every; k <= laps; k += every) {
    const [x, y] = onThread(turns, Math.max(0, turns - (laps - k + 1) - 0.0075));
    marks.push({ k, x, y: -y });
  }
  const a = onThread(turns, turns), b = onThread(turns, turns - 0.01);
  return { marks, plane: { x: a[0], y: -a[1], turn: Math.atan2(-(a[1] - b[1]), a[0] - b[0]) / R } };
}

// ---------- the compass, the arc and the dots ----------

/** the eight-pointed star, its long points at the edge of the picture */
export function starPicture(size: number): string {
  const b = big(size, size), c = size;
  const star = (from: number, long: number, short: number) => {
    for (let k = 0; k < 4; k++) {
      const a = (from + k * 90) * R;
      const p = (t: number, r: number) => [c + Math.sin(t) * r * c, c - Math.cos(t) * r * c];
      for (const side of [-1, 1]) {
        const s = p(a + (side * Math.PI) / 4, short), e = p(a, long);
        fillShape(b.px, b, [c, s[0], e[0]], [c, s[1], e[1]], side < 0 ? 1 : 2);
      }
    }
  };
  star(45, 82 / 122, 17 / 122);
  star(0, 1, 21 / 122);
  return finish(b.px, b.W, b.H, [240, 223, 184, 158], [201, 166, 97, 158]);
}

/** a flight's arc from the left bottom corner to the right one, as tall as the picture */
export function arcPicture(w: number, h: number, line: number, ink: RGBA): string {
  const b = big(w, h), pts: number[] = [], m = line;
  for (let i = 0; i <= 80; i++) { const t = i / 80; pts.push(m + (b.W - 2 * m) * t, b.H - m - (b.H - 2 * m) * 4 * t * (1 - t)); }
  pen(b, pts, line * 2, 1);
  return finish(b.px, b.W, b.H, ink, ink);
}

/** a dotted line, its dots `gap` apart; shown through a window as long as it has to be */
export function dotsPicture(dots: number, gap: number, size: number, ink: RGBA): string {
  const b = big(dots * gap, size);
  for (let i = 0; i < dots; i++) { const x = i * gap * 2 + gap; pen(b, [x, size, x, size], size * 1.9, 1); }
  return finish(b.px, b.W, b.H, ink, ink);
}
