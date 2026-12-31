/**
 * Our own airport maps: what is in a file, finding a gate, which floor to show, and the drawing itself (Oliver, 31 Dec 2026).
 * Plain sums only, so it is all tested (lib/__tests__/airportMaps.test.ts); lib/airportMaps.ts fetches and keeps the files, and
 * components/flights/AirportMapView.tsx shows them. The files are made by scripts/airport-maps/make.py from OpenStreetMap.
 * Everything is in metres from the middle of the airport, y going down like on a screen.
 */
export type SpotKind = /** gate */ 'g' | /** food and drink */ 'f' | /** shop */ 'p' | 'l' | /** toilets */ 'w' | /** passport control */ 'i' | /** security */ 's' | /** trains */ 't';
export type Spot = { id: string; k: SpotKind; name: string; x: number; y: number; /** which part of `names` */ hall: number; /** empty: the map does not say */ floors: number[] };
/** a corner after another, as x, y, x, y */
export type Ring = number[];
export type AirportMap = {
  code: string; link?: string;
  /** what the signs call each floor, only where the map says so */ signs: Record<string, string> | null;
  names: string[]; tabs: { name: string; halls: number[] }[];
  halls: { hall: number; rings: Ring[]; box: Box }[]; aprons: Ring[];
  rooms: { k: SpotKind | ''; ring: Ring; floors: number[]; box: Box }[];
  gates: Spot[]; places: Spot[]; box: Box;
};
/** left, top, right, bottom */
export type Box = [number, number, number, number];
/** the point in the middle of the picture, and how many screen points one metre takes */
export type Camera = { x: number; y: number; s: number };

const steps = (a: number[]): Ring => { const o = a.slice(0, 2); for (let i = 2; i + 1 < a.length; i += 2) o.push(o[i - 2] + a[i], o[i - 1] + a[i + 1]); return o; };
export function boxOf(rings: Ring[]): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings) for (let i = 0; i + 1 < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); }
  return b;
}

/** a file from the website; null when it is not one */
export function readAirportMap(j: unknown): AirportMap | null {
  const f = j as { v?: number; code?: string; link?: string; floors?: Record<string, string>; names?: string[]; tabs?: [string, number[]][]; h?: [number, ...number[][]][]; a?: number[][]; g?: [string, number, number, number, number[]?][]; p?: [SpotKind, string, number, number, number, number[]?][]; r?: [SpotKind | '', number[], number[]?][] };
  if (!f || f.v !== 1 || typeof f.code !== 'string' || !Array.isArray(f.h) || !f.h.length || !Array.isArray(f.g) || !Array.isArray(f.p) || !Array.isArray(f.names)) return null;
  const halls = f.h.map(([hall, ...rs]) => { const rings = rs.map(steps); return { hall, rings, box: boxOf(rings) }; });
  return {
    code: f.code, link: /^https:\/\//.test(f.link ?? '') ? f.link : undefined, signs: f.floors ?? null, names: f.names,
    tabs: (f.tabs ?? []).map(([name, h]) => ({ name, halls: h })), halls, aprons: (f.a ?? []).map(steps),
    rooms: (f.r ?? []).map(([k, r, fl]) => { const ring = steps(r); return { k, ring, floors: fl ?? [], box: boxOf([ring]) }; }),
    gates: f.g.map(([name, x, y, hall, fl], i) => ({ id: `g${i}`, k: 'g' as const, name, x, y, hall, floors: fl ?? [] })),
    places: f.p.map(([k, name, x, y, hall, fl], i) => ({ id: `p${i}`, k, name, x, y, hall, floors: fl ?? [] })),
    box: boxOf(halls.flatMap((h) => h.rings)),
  };
}

const flat = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** "B04", "b 4" and "Gate B4" are one gate */
const gateKey = (v: string) => v.toUpperCase().replace(/^\s*GATE\b/, '').replace(/\s+/g, '').replace(/^([A-Z]*)0+(?=\d)/, '$1');
/** every number on one sign: "C13/14" is C13 and C14 */
export function gateNumbers(sign: string): string[] {
  let letter = '';
  const each = sign.toUpperCase().split(/[/,;]/).map((p) => { const m = /^([A-Z]*)(.*)$/.exec(p.trim())!; letter = m[1] || letter; return gateKey(letter + m[2]); });
  return [gateKey(sign), ...each];
}
const terminalNo = (v?: string | null) => (v ?? '').toUpperCase().replace(/^\s*(TERMINAL|T)\s*(?=[\dA-Z])/, '').trim();
/**
 * the gates with this number. Several airports (New York JFK) use a number again in each terminal: the terminal picks one, and without
 * it all of them come back, never a guess.
 */
export function findGates(m: AirportMap, gate?: string | null, terminal?: string | null): Spot[] {
  const want = gateKey(gate ?? '');
  if (!want) return [];
  const all = m.gates.filter((g) => gateNumbers(g.name).includes(want));
  if (all.length < 2) return all;
  // Bali numbers its gates again in the domestic and the international hall, and flight news calls them "D" and "I"
  const side = (v?: string | null) => (/^(d|dom|domestic)\b/i.test((v ?? '').trim()) ? 'd' : /^(i|int|intl|international)\b/i.test((v ?? '').trim()) ? 'i' : '');
  const S = side(terminal);
  const inHall = S ? all.filter((g) => side(m.names[g.hall]) === S) : [];
  if (inHall.length) return inHall;
  const T = terminalNo(terminal);
  if (!T) return all;
  const there = all.filter((g) => { const n = terminalNo(m.names[g.hall]); return n === T || n.replace(/[^\d].*$/, '') === T; });
  return there.length ? there : all;
}

/** what you typed, among gates, places and terminals' own names: gates first, then names that start with it */
export function searchMap(m: AirportMap, typed: string, most = 30): Spot[] {
  const q = flat(typed);
  if (!q) return [];
  const g = gateKey(typed);
  const rank = (s: Spot) => (s.k === 'g' ? (gateNumbers(s.name).includes(g) ? 0 : gateNumbers(s.name).some((n) => n.startsWith(g)) ? 1 : 9) : !s.name ? 9 : flat(s.name).startsWith(q) ? 2 : flat(s.name).includes(q) ? 3 : 9);
  return [...m.gates, ...m.places].map((s) => [rank(s), s] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).slice(0, most).map(([, s]) => s);
}

/** the floors you can switch between: those with a few things on them, lowest first */
export function floorsOf(m: AirportMap, kinds?: readonly SpotKind[], halls?: readonly number[] | null): number[] {
  const n = new Map<number, number>();
  for (const s of [...m.places, ...m.gates]) if ((!kinds || kinds.includes(s.k)) && (!halls || halls.includes(s.hall))) for (const f of s.floors) n.set(f, (n.get(f) ?? 0) + 1);
  const most = Math.max(0, ...n.values());
  return [...n].filter(([, c]) => c >= Math.min(3, most)).map(([f]) => f).sort((a, b) => a - b);
}
/** the floor with the most of these on it, above ground if there is one (gates are never in a basement); null: the map does not know */
export function bestFloor(m: AirportMap, kinds: readonly SpotKind[], halls?: readonly number[] | null): number | null {
  const n = new Map<number, number>();
  for (const s of [...m.places, ...m.gates]) if (kinds.includes(s.k) && (!halls || halls.includes(s.hall))) for (const f of s.floors) n.set(f, (n.get(f) ?? 0) + 1);
  return [...n].sort((a, b) => Number(a[0] < 0) - Number(b[0] < 0) || b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0]?.[0] ?? null;
}
export const onFloor = (s: { floors: number[] }, floor: number | null) => floor == null || !s.floors.length || s.floors.includes(floor);
/** "2" or "B1" where the signs are known. Elsewhere only what the map means: "0" is the ground, "+1" one above it */
export const floorSign = (m: AirportMap, f: number): string => m.signs?.[String(f)] ?? (f > 0 ? `+${f}` : f < 0 ? `\u2212${-f}` : '0');

/** the whole of `b` inside a picture of w by h, clear of what lies over its edges */
export function fitBox(b: Box, w: number, h: number, cover = { top: 0, bottom: 0, left: 0, right: 0 }): Camera {
  const rw = Math.max(60, w - cover.left - cover.right), rh = Math.max(60, h - cover.top - cover.bottom);
  const s = Math.min(rw / Math.max(20, b[2] - b[0]), rh / Math.max(20, b[3] - b[1]));
  return { s, x: (b[0] + b[2]) / 2 - (cover.left - cover.right) / 2 / s, y: (b[1] + b[3]) / 2 - (cover.top - cover.bottom) / 2 / s };
}
/** a point in the open part of the picture */
export const lookAt = (p: { x: number; y: number }, s: number, cover = { top: 0, bottom: 0, left: 0, right: 0 }): Camera => ({ s, x: p.x - (cover.left - cover.right) / 2 / s, y: p.y - (cover.top - cover.bottom) / 2 / s });

export type MapPaint = { ground: string; apron: string; hall: string; edge: string; room: string; food: string; shop: string; lounge: string; toilets: string; check: string };
const FILL: Record<SpotKind | '', keyof MapPaint> = { '': 'room', g: 'room', f: 'food', p: 'shop', l: 'lounge', w: 'toilets', i: 'check', s: 'check', t: 'room' };
const line = (r: Ring) => { let d = `M${r[0]} ${r[1]}L`; for (let i = 2; i < r.length; i += 2) d += `${r[i]} ${r[i + 1]} `; return `${d.trimEnd()}Z`; };
const meets = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/** from here in, rooms are drawn: further out they are only specks */
export const ROOMS_FROM = 0.55;

/** the picture itself, w by h points, sharp at this distance: buildings, stands and the rooms of one floor */
export function drawMap(m: AirportMap, cam: Camera, w: number, h: number, floor: number | null, c: MapPaint): string {
  const mw = w / cam.s, mh = h / cam.s, view: Box = [cam.x - mw / 2, cam.y - mh / 2, cam.x + mw / 2, cam.y + mh / 2];
  const n = (v: number) => Math.round(v * 100) / 100;
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${n(view[0])} ${n(view[1])} ${n(mw)} ${n(mh)}"><rect x="${n(view[0] - 9)}" y="${n(view[1] - 9)}" width="${n(mw + 18)}" height="${n(mh + 18)}" fill="${c.ground}"/>`];
  const aprons = m.aprons.filter((r) => meets(boxOf([r]), view)).map(line).join('');
  if (aprons) o.push(`<path d="${aprons}" fill="${c.apron}"/>`);
  const halls = m.halls.filter((x) => meets(x.box, view)).map((x) => x.rings.map(line).join(''));
  // the line goes round all of them first and the white goes over it, so there is no line where two buildings join
  for (const d of halls) o.push(`<path d="${d}" fill="none" stroke="${c.edge}" stroke-width="${n(3 / cam.s)}" stroke-linejoin="round"/>`);
  for (const d of halls) o.push(`<path d="${d}" fill="${c.hall}" fill-rule="evenodd"/>`);
  if (cam.s >= ROOMS_FROM) {
    const by: Partial<Record<keyof MapPaint, string>> = {};
    for (const r of m.rooms) if (onFloor(r, floor) && meets(r.box, view)) by[FILL[r.k]] = (by[FILL[r.k]] ?? '') + line(r.ring);
    // plain rooms first, so a shop inside a bigger one is seen
    for (const k of ['room', 'shop', 'food', 'lounge', 'toilets', 'check'] as const) if (by[k]) o.push(`<path d="${by[k]}" fill="${c[k]}" stroke="${c.hall}" stroke-width="${n(1.4 / cam.s)}" stroke-linejoin="round"/>`);
  }
  o.push('</svg>');
  return o.join('');
}

export type Label = { spot: Spot; /** middle of the label, from the picture's top left */ x: number; y: number; as: 'sign' | 'name' | 'mark' | 'dot'; text: string };
const short = (v: string, most: number) => (v.length > most ? `${v.slice(0, most - 1).trimEnd()}\u2026` : v);
/**
 * the words that fit without touching, the most wanted first: the kind you chose, then the other gates, then the small round marks
 * (toilets, passport control, security, trains) once you are close. One that does not fit is a dot, so you see there is more to zoom to.
 */
export function placeLabels(m: AirportMap, cam: Camera, w: number, h: number, floor: number | null, want: SpotKind, taken: Box[], most = 100): Label[] {
  const used: Box[] = [...taken], out: Label[] = [];
  const at = (s: Spot) => ({ x: (s.x - cam.x) * cam.s + w / 2, y: (s.y - cam.y) * cam.s + h / 2 });
  const free = (x: number, y: number, lw: number, lh: number, gap: number) => {
    const b: Box = [x - lw / 2, y - lh / 2, x + lw / 2, y + lh / 2];
    // whole on the picture or not on it: never cut by its edge
    if ((b[0] < 3 && b[2] > 0) || (b[2] > w - 3 && b[0] < w) || (b[1] < 3 && b[3] > 0) || (b[3] > h - 3 && b[1] < h)) return false;
    if (used.some((u) => b[0] < u[2] + gap && b[2] > u[0] - gap && b[1] < u[3] + gap && b[3] > u[1] - gap)) return false;
    used.push(b);
    return true;
  };
  // some of what lies just outside too, so a small move brings words with it
  const seen = (s: Spot) => { const p = at(s); return p.x > -w * 0.25 && p.x < w * 1.25 && p.y > -h * 0.2 && p.y < h * 1.2 && (s.k === 'g' || onFloor(s, floor)); };
  const near = (a: Spot, b: Spot) => Math.hypot(a.x - cam.x, a.y - cam.y) - Math.hypot(b.x - cam.x, b.y - cam.y);
  const chosen = (want === 'g' ? m.gates : m.places.filter((s) => s.k === want)).filter(seen).sort((a, b) => (want === 'g' ? a.name.length - b.name.length : 0) || near(a, b));
  const put = (s: Spot, as: Label['as'], text: string, lw: number, lh: number, gap = 4) => { const p = at(s); if (out.length < most && free(p.x, p.y, lw, lh, gap)) { out.push({ spot: s, ...p, as, text }); return true; } return false; };
  const sign = (s: Spot) => put(s, 'sign', s.name, s.name.length * 9.4 + 15, 28);
  const mark = (s: Spot, gap = 4) => put(s, 'mark', '', 30, 30, gap);
  const left: Spot[] = [];
  for (const s of chosen) if (!(want === 'g' ? sign(s) : 'wist'.includes(s.k) || !s.name ? mark(s) : cam.s >= 0.3 && put(s, 'name', short(s.name, 22), Math.min(22, s.name.length) * 8.3 + 22, 28))) left.push(s);
  for (const s of left) put(s, 'dot', '', 9, 9, 1);
  if (cam.s >= 0.9) for (const s of m.places) if ('wist'.includes(s.k) && s.k !== want && seen(s)) mark(s, 8);
  if (want !== 'g' && cam.s >= 0.5) for (const s of m.gates) if (seen(s)) sign(s);
  return out;
}

/** what lies under a finger: the closest thing on this floor within `reach` metres */
export function spotAt(m: AirportMap, x: number, y: number, floor: number | null, want: SpotKind, reach: number): Spot | null {
  let best: Spot | null = null, far = reach;
  for (const s of [...m.gates, ...m.places]) {
    if (s.k !== 'g' && !onFloor(s, floor)) continue;
    const d = Math.hypot(s.x - x, s.y - y) * (s.k === want ? 0.6 : 1);
    if (d < far) { far = d; best = s; }
  }
  return best;
}
