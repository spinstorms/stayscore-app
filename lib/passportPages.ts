/**
 * The sums behind the pages of the passport book that Oliver chose from drawings on 1 Jan 2027: laps of the world, this year and
 * last, your home airport, longest and shortest, your best hotels. Pure, so it can be tested; everything stays on the phone.
 */
import type { Book, BookExtra, BookFlight, BookMode, BookStay } from './passportBook';

const DAY = 86400000;
const R = Math.PI / 180;
const nightsOf = (s: BookStay) => Math.round((Date.parse(s.to) - Date.parse(s.from)) / DAY);

// ---------- laps of the world ----------

export const ROUND_THE_WORLD = 24901;
/** more loops than this is a solid orange globe */
const MOST_LOOPS = 40;
export interface Laps { /** as it is written: 3.5 */ n: number; /** as it is drawn */ turns: number; miles: number; /** the last flight came home */ back: boolean }
export function lapsOf(b: Book, home: string | null): Laps | null {
  const n = b.miles / ROUND_THE_WORLD;
  if (n < 0.5) return null;
  const last = b.flown[b.flown.length - 1];
  return { n: Math.round(n * 10) / 10, turns: Math.min(MOST_LOOPS, n), miles: b.miles, back: !!home && last?.toIso === home };
}

// ---------- this year and last ----------

export type Measure = 'flights' | 'countries' | 'nights' | 'hotels' | 'miles';
export interface YearRow { key: Measure; now: number; before: number }
export interface TwoYears { year: number; rows: YearRow[]; /** the year is over, so "fewer" is final */ over: boolean; line: string | null }
const SHOWN: Record<BookMode, Measure[]> = { all: ['flights', 'countries', 'nights', 'miles'], flights: ['flights', 'countries', 'miles'], hotels: ['nights', 'hotels', 'countries'] };
const empty = (b: Book) => !b.flights && !b.nights && !b.countries.length;
const measure = (b: Book, k: Measure) => (k === 'countries' ? b.been : b[k]);

export function twoYears(x: { year: number | 'all'; now: number; mode: BookMode; book: Book; before: Book | null }): TwoYears | null {
  if (x.year === 'all' || !x.before || empty(x.before) || empty(x.book)) return null;
  const rows = SHOWN[x.mode].map((key) => ({ key, now: measure(x.book, key), before: measure(x.before!, key) })).filter((r) => r.now || r.before);
  if (rows.length < 2) return null;
  const over = new Date(x.now).getFullYear() > x.year;
  return { year: x.year, rows, over, line: yearsLine(rows, over) };
}

/** one warm sentence, only when this person's own numbers say so */
export function yearsLine(rows: YearRow[], over: boolean): string | null {
  const way = (k: Measure) => { const r = rows.find((v) => v.key === k); return r ? Math.sign(r.now - r.before) : 0; };
  const sky = way('flights'), beds = way('nights');
  if (!over && rows.some((r) => r.now < r.before)) return 'And the year is not over yet.';
  if (rows.every((r) => r.now > r.before)) return 'More of everything.';
  if (rows.every((r) => r.now < r.before)) return 'A quieter year. Your suitcase had a rest.';
  if (sky > 0 && beds < 0) {
    const r = rows.find((v) => v.key === 'nights')!;
    return r.now >= r.before * 0.75 ? 'More sky, a little less room service.' : 'More sky, less room service.';
  }
  if (sky < 0 && beds > 0) return 'Less sky, more room service.';
  return null;
}

// ---------- your home airport ----------

/** the way you set off on the shortest route, in degrees from north */
export function bearing(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const y = Math.sin((b.lng - a.lng) * R) * Math.cos(b.lat * R);
  const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lng - a.lng) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
}

/**
 * The airports you have left from, most often first. A take-off within a day of landing there from somewhere else is a change of
 * planes and does not count: on Edinburgh, London, New York and back, London is left twice and Edinburgh once. When two are level it is
 * the one in your own country, then the one you left first.
 */
export function airportsLeft(flown: BookFlight[], home: string | null): { code: string; n: number }[] {
  const by = new Map<string, { code: string; n: number; iso: string | null; first: number }>();
  flown.forEach((f, i) => {
    const was = flown[i - 1];
    if (was && was.to === f.from && was.from !== f.to && f.dep - was.arr < DAY) return;
    const got = by.get(f.from);
    if (got) got.n++; else by.set(f.from, { code: f.from, n: 1, iso: f.fromIso, first: f.dep });
  });
  return [...by.values()].sort((a, b) => b.n - a.n || Number(b.iso === home) - Number(a.iso === home) || a.first - b.first).map(({ code, n }) => ({ code, n }));
}

export interface Route { code: string; n: number; miles: number }
export interface HomeAirport { code: string; takeOffs: number; /** most flown first, then the furthest */ routes: Route[] }
export function homeAirport(flown: BookFlight[], home: string | null, chosen: string | null): HomeAirport | null {
  const code = chosen ?? airportsLeft(flown, home)[0]?.code;
  const out = flown.filter((f) => f.from === code && f.to !== code);
  if (out.length < 2) return null;
  const by = new Map<string, Route>();
  for (const f of out) { const r = by.get(f.to); if (r) r.n++; else by.set(f.to, { code: f.to, n: 1, miles: f.miles }); }
  return { code: code!, takeOffs: out.length, routes: [...by.values()].sort((a, b) => b.n - a.n || b.miles - a.miles || a.code.localeCompare(b.code)) };
}

// ---------- longest and shortest ----------

export interface Ends {
  flights: { long: BookFlight; short: BookFlight; /** how many times as far */ times: number } | null;
  stays: { long: { id: string; nights: number }; short: { id: string; nights: number } } | null;
}
/** a half needs two that differ: two flights on the same route have no longest */
export function endsOf(b: Book, known: (id: string) => boolean): Ends | null {
  const f = b.flown.filter((x) => x.miles > 0).sort((x, y) => y.miles - x.miles || x.dep - y.dep);
  const times = f.length > 1 ? f[0].miles / f[f.length - 1].miles : 1;
  const flights = times >= 1.1 ? { long: f[0], short: f[f.length - 1], times: times < 10 ? Math.round(times * 10) / 10 : Math.round(times) } : null;
  const s = b.stays.filter((x) => !x.shared && known(x.hotelId)).map((x) => ({ id: x.hotelId, nights: nightsOf(x) })).filter((x) => x.nights > 0).sort((x, y) => y.nights - x.nights);
  const stays = s.length > 1 && s[0].nights > s[s.length - 1].nights && s[0].id !== s[s.length - 1].id ? { long: s[0], short: s[s.length - 1] } : null;
  return flights || stays ? { flights, stays } : null;
}

// ---------- your best hotels ----------

export interface Best { id: string; score: number; /** 0: not known */ nights: number }
export function bestHotels(b: Book, scoreOf: (id: string) => number, most = 5): Best[] | null {
  const by = new Map<string, Best & { sure: boolean }>();
  for (const s of b.stays) {
    const got = by.get(s.hotelId) ?? { id: s.hotelId, score: scoreOf(s.hotelId), nights: 0, sure: true };
    got.nights += nightsOf(s);
    if (s.shared) got.sure = false;
    by.set(s.hotelId, got);
  }
  const list = [...by.values()].filter((x) => x.score > 0).map((x) => ({ id: x.id, score: x.score, nights: x.sure ? x.nights : 0 }));
  list.sort((x, y) => y.score - x.score || y.nights - x.nights || x.id.localeCompare(y.id));
  return list.length > 1 ? list.slice(0, most) : null;
}
/** how the prints lie on the page: no row ever has a hole in it */
export const printRows = (n: number): number[] => [[1], [1], [1, 1], [1, 2], [1, 1, 2], [1, 2, 2]][Math.min(5, n)];

// ---------- your records, and which pages there are ----------

/** the month with the most flights, when it had two or more; the latest one when two are level */
export function busiestMonth(b: Book): { month: number; year: number; n: number } | null {
  const by = new Map<string, number>();
  for (const f of b.flown) by.set(f.day.slice(0, 7), (by.get(f.day.slice(0, 7)) ?? 0) + 1);
  const [key, n] = [...by].sort((x, y) => y[1] - x[1] || y[0].localeCompare(x[0]))[0] ?? ['', 0];
  return n > 1 ? { month: Number(key.slice(5)), year: Number(key.slice(0, 4)), n } : null;
}
export type RecordRow = 'again' | 'most' | 'airline' | 'month';
export const recordRows = (b: Book): RecordRow[] => [
  ...(b.countries.some((c) => c.hotels.some((h) => h.times > 1)) ? ['again' as const] : []),
  ...(b.most ? ['most' as const] : []),
  ...(b.airline && b.airline.n > 1 ? ['airline' as const] : []),
  ...(busiestMonth(b) ? ['month' as const] : []),
];

export interface Extras { laps: Laps | null; years: TwoYears | null; home: HomeAirport | null; ends: Ends | null; best: Best[] | null }
export const extraPages = (x: Extras): BookExtra[] => (['laps', 'years', 'home', 'ends', 'best'] as const).filter((k) => x[k]);
