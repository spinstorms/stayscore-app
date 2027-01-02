/**
 * Where the routes and their names go on the compass of "Your home airport". The rule (1 Jan 2027):
 *  - at most eight routes, the most flown first;
 *  - a line points the real way. Where several go the same way it may lean up to 12 degrees, so that lines stay 11 degrees apart;
 *  - a name never lies on another name, a dot, a line or the letters of the compass. A route with no free place is not drawn, and
 *    the page says how many more there are.
 */
export interface CompassRoute { code: string; name: string; n: number; miles: number; /** the real bearing */ deg: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface Spoke { code: string; name: string; n: number; deg: number; /** the way it is drawn */ drawn: number; x: number; y: number; label: Box }
export const MOST_ROUTES = 8, MOST_LEAN = 12, APART = 11;
export const HUB = 21, LABEL = 14;
const rad = Math.PI / 180;

/** about how wide words in heavy type come out, a little more rather than less */
export function wordsWidth(s: string, size: number): number {
  let n = 0;
  for (const ch of s) n += /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 1.02 : /[MW@%]/.test(ch) ? 0.92 : /[mw]/.test(ch) ? 0.88 : /[Iil.,'’|!: ]/.test(ch) ? 0.31 : /[fjrt()-]/.test(ch) ? 0.42 : /\p{Lu}|\d/u.test(ch) ? 0.69 : 0.59;
  return n * size;
}
const meet = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const nearBox = (b: Box, x: number, y: number) => Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h));
/** does a line run through a box? */
function crosses(b: Box, x0: number, y0: number, x1: number, y1: number, gap: number): boolean {
  let lo = 0, hi = 1;
  for (const [p, d, a, z] of [[x0, x1 - x0, b.x - gap, b.x + b.w + gap], [y0, y1 - y0, b.y - gap, b.y + b.h + gap]]) {
    if (Math.abs(d) < 1e-9) { if (p < a || p > z) return false; continue; }
    const t0 = (a - p) / d, t1 = (z - p) / d;
    lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo <= hi;
}
const between = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** in the page's own points: the circle's middle and radius, and how wide the page is */
export function compassLayout(routes: CompassRoute[], g: { w: number; cx: number; cy: number; r: number }): { spokes: Spoke[]; left: number } {
  const k = g.r / 154;
  const far = Math.max(1, ...routes.map((r) => r.miles));
  const letters = [0, 90, 180, 270].map((a) => ({ x: g.cx + Math.sin(a * rad) * (g.r + 1), y: g.cy - Math.cos(a * rad) * (g.r + 1) }));
  const spokes: Spoke[] = [];
  for (const r of routes) {
    if (spokes.length >= MOST_ROUTES) break;
    const reach = (46 + 55 * Math.sqrt(r.miles / far)) * k;
    const w = wordsWidth(r.name, LABEL) + (r.n > 1 ? wordsWidth(` x${r.n}`, LABEL) : 0) + 2, h = 18;
    let best: { cost: number; s: Spoke } | null = null;
    for (const lean of [0, 3, -3, 6, -6, 9, -9, 12, -12]) {
      const a = r.deg + lean;
      if (spokes.some((s) => between(s.drawn, a) < APART)) continue;
      const ux = Math.sin(a * rad), uy = -Math.cos(a * rad);
      for (const more of [0, 12, -10, 24, -20, 36, -30, 48]) {
        const len = Math.max(42 * k, Math.min(g.r - 34, reach + more * k));
        const x = g.cx + ux * len, y = g.cy + uy * len;
        if (spokes.some((s) => Math.hypot(s.x - x, s.y - y) < 15 || nearBox(s.label, x, y) < 8 || crosses(s.label, g.cx, g.cy, x, y, 2))) continue;
        const places: [number, number][] = [[9, -h / 2], [-9 - w, -h / 2], [-w / 2, 9], [-w / 2, -9 - h], [7, 3], [7, -3 - h], [-7 - w, 3], [-7 - w, -3 - h]];
        for (const [dx, dy] of places) {
          const label = { x: x + dx, y: y + dy, w, h };
          if (label.x < 7 || label.x + w > g.w - 7) continue;
          if (nearBox(label, g.cx, g.cy) < HUB + 3 || crosses(label, g.cx, g.cy, x - ux * 7, y - uy * 7, 1)) continue;
          if (letters.some((p) => nearBox(label, p.x, p.y) < 16)) continue;
          if (spokes.some((s) => meet(label, s.label, 3) || nearBox(label, s.x, s.y) < 8 || crosses(label, g.cx, g.cy, s.x, s.y, 2))) continue;
          const edge = Math.max(...[0, w].flatMap((ex) => [0, h].map((ey) => Math.hypot(label.x + ex - g.cx, label.y + ey - g.cy))));
          // outside the circle only when there is no other place, and on the far side of the dot rather than the near one
          const cost = Math.abs(lean) * 1.5 + Math.abs(more) * 0.25 + Math.max(0, edge - (g.r - 16)) * 0.8 - ((dx + w / 2) * ux + (dy + h / 2) * uy) * 0.08;
          if (!best || cost < best.cost) best = { cost, s: { code: r.code, name: r.name, n: r.n, deg: r.deg, drawn: a, x, y, label } };
        }
      }
    }
    if (best) spokes.push(best.s);
  }
  return { spokes, left: routes.length - spokes.length };
}
