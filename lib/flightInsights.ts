import type { BoardRow } from './airportBoard';
import { AIRLINES, placesOf, routesOf, type BigAirline } from './airlineRoutes';
import { airportByCode, airportCountry } from './airports';
import { BIG_AIRPORTS } from './bigAirports';
import { distKm } from './flightPath';

/**
 * Insights about airlines, airports and live boards (Oliver, 2 Jan 2027: "make some insights for these airlines. We got all these great
 * insights for the hotels"). Every one is counted from the routes in lib/bigAirlines.json or the board on the screen; nothing is guessed.
 * Kinds, not sentences: the screen gives them their words, so they can be read in every language.
 */
export type Insight = {
  k: 'longest' | 'shortest' | 'countries' | 'base' | 'since' | 'places' | 'airlines' | 'fleet' | 'order' | 'north' | 'farthest' | 'hour' | 'most' | 'coming';
  /** the big number: miles, a count, a year, or "07:00" */ n: number | string;
  /** the route it is about */ way?: [string, string]; /** or the airport */ at?: string; /** whose */ airline?: string;
  /** its place among all of them, when it is near the top */ rank?: number; /** 'coming' only */ title?: string; plane?: string;
};
const miles = (a: string, b: string): number | null => { const x = airportByCode(a), y = airportByCode(b); return x && y ? Math.round(distKm(x, y) * 0.621371) : null; };
const countriesOf = (a: BigAirline) => new Set(placesOf(a).map(airportCountry).filter(Boolean)).size;
type Run = { a: BigAirline; from: string; to: string; mi: number };
let all: { runs: Run[]; to: Map<string, Set<string>>; by: Map<string, Set<string>>; countries: Map<string, number>; rank: Map<string, number> } | null = null;
/** worked out once, the first time somebody asks */
function sums() {
  if (all) return all;
  const runs: Run[] = [], to = new Map<string, Set<string>>(), by = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => { const s = m.get(k); if (s) s.add(v); else m.set(k, new Set([v])); };
  for (const a of AIRLINES) for (const [from, c] of routesOf(a)) {
    const mi = miles(from, c);
    if (mi == null) continue;
    runs.push({ a, from, to: c, mi }); add(to, from, c); add(to, c, from); add(by, from, a.code); add(by, c, a.code);
  }
  runs.sort((x, y) => y.mi - x.mi);
  const countries = new Map(AIRLINES.map((a) => [a.code, countriesOf(a)]));
  const rank = new Map([...countries].sort((x, y) => y[1] - x[1]).map(([c], i) => [c, i + 1]));
  return (all = { runs, to, by, countries, rank });
}
const top = (m: Map<string, Set<string>>) => [...m].reduce((x, y) => (y[1].size > x[1].size ? y : x));

export function airlineInsights(a: BigAirline): Insight[] {
  const s = sums(), runs = s.runs.filter((r) => r.a.code === a.code), long = runs[0], short = runs[runs.length - 1], rank = s.rank.get(a.code) ?? 99;
  const [base, to] = Object.entries(a.hubs).map(([h]): [string, number] => [h, new Set(runs.flatMap((r) => (r.from === h ? [r.to] : r.to === h ? [r.from] : []))).size]).reduce((x, y) => (y[1] > x[1] ? y : x));
  return [
    { k: 'longest', n: long.mi, way: [long.from, long.to] },
    { k: 'countries', n: s.countries.get(a.code) ?? 0, airline: a.code, rank: rank <= 10 ? rank : undefined },
    { k: 'base', n: to, at: base },
    a.since ? { k: 'since', n: String(a.since), airline: a.code } : { k: 'shortest', n: short.mi, way: [short.from, short.to] },
  ];
}

/** what the airlines on our map do at this airport */
export function airportFacts(code: string): { places: number; airlines: number; far: { to: string; miles: number } | null; ways: { to: string; airline: BigAirline }[]; /** who flies from there, most places first */ who: BigAirline[] } {
  const s = sums(), runs = s.runs.filter((r) => r.from === code || r.to === code), far = runs[0];
  const seen = new Map<string, BigAirline>(), count = new Map<BigAirline, number>();
  for (const r of runs) count.set(r.a, (count.get(r.a) ?? 0) + 1);
  for (const r of runs) { const o = r.from === code ? r.to : r.from; if (!seen.has(o)) seen.set(o, r.a); }
  return { places: s.to.get(code)?.size ?? 0, airlines: s.by.get(code)?.size ?? 0, far: far ? { to: far.from === code ? far.to : far.from, miles: far.mi } : null, ways: [...seen].map(([to, airline]) => ({ to, airline })), who: [...count].sort((x, y) => y[1] - x[1]).map(([a]) => a) };
}
/** the main airport for somebody here: the busiest within an hour or so, else the nearest one with a few routes */
export function airportNear(at: { lat: number; lng: number }): string | null {
  const big = new Map(BIG_AIRPORTS.map(([c, n]) => [c, n]));
  const all = [...sums().to].flatMap(([code, to]) => { const a = to.size >= 8 ? airportByCode(code) : null; return a ? [{ code, n: (big.get(code) ?? 0) * 1000 + to.size, km: distKm(at, a) }] : []; });
  const close = all.filter((x) => x.km < 100);
  return (close.length ? close.reduce((x, y) => (y.n > x.n ? y : x)) : all.length ? all.reduce((x, y) => (y.km < x.km ? y : x)) : null)?.code ?? null;
}

/** new planes on their way, read on 2 Jan 2027; one past its day is not shown */
const COMING: { title: string; plane: string; airline: string; when: string; until: string }[] = [
  { title: 'Boeing 777-9', plane: '777-9', airline: 'LH', when: '2027', until: '2027-07-01' },
  { title: 'Airbus A350-1000ULR', plane: 'A350-1000', airline: 'QF', when: '2027', until: '2027-10-01' },
];
export function worldInsights(now = Date.now()): Insight[] {
  const s = sums(), long = s.runs[0], short = s.runs[s.runs.length - 1], places = top(s.to), by = top(s.by);
  const most = [...s.countries].reduce((x, y) => (y[1] > x[1] ? y : x));
  const fleet = [...AIRLINES].filter((a) => a.planes).sort((x, y) => y.planes! - x.planes!)[0], order = [...AIRLINES].filter((a) => a.order).sort((x, y) => y.order! - x.order!)[0];
  const north = [...s.to.keys()].reduce((x, y) => (airportByCode(y)!.lat > airportByCode(x)!.lat ? y : x));
  return [
    { k: 'longest', n: long.mi, way: [long.from, long.to], airline: long.a.code },
    { k: 'countries', n: most[1], airline: most[0], rank: 1 },
    { k: 'places', n: places[1].size, at: places[0] },
    { k: 'airlines', n: by[1].size, at: by[0] },
    { k: 'fleet', n: fleet.planes!, airline: fleet.code },
    { k: 'order', n: order.order!, airline: order.code },
    { k: 'shortest', n: short.mi, way: [short.from, short.to], airline: short.a.code },
    { k: 'north', n: `${Math.round(airportByCode(north)!.lat)}°`, at: north },
    ...COMING.filter((x) => now < Date.parse(x.until)).map((x): Insight => ({ k: 'coming', n: x.when, airline: x.airline, title: x.title, plane: x.plane })),
  ];
}

/** what stands on the board now: the farthest place, the busiest hour and the place with the most flights */
export function boardInsights(code: string, rows: readonly BoardRow[]): Insight[] {
  const on = rows.filter((r) => !r.x);
  if (on.length < 8) return [];
  const most = (keys: (string | undefined)[]) => { const m = new Map<string, number>(); for (const k of keys) if (k) m.set(k, (m.get(k) ?? 0) + 1); return [...m].reduce<[string, number] | null>((x, y) => (!x || y[1] > x[1] ? y : x), null); };
  const far = on.reduce<{ to: string; mi: number; f: string } | null>((x, r) => { const mi = r.to ? miles(code, r.to) : null; return mi != null && (!x || mi > x.mi) ? { to: r.to!, mi, f: r.f } : x; }, null);
  const day = on[0].s.slice(0, 10), hour = most(on.filter((r) => r.s.startsWith(day)).map((r) => r.s.slice(11, 13))), to = most(on.map((r) => r.to));
  return [
    ...(far ? [{ k: 'farthest' as const, n: far.mi, at: far.to, airline: /^[A-Z0-9]{2}(?=\d)/.exec(far.f)?.[0] }] : []),
    ...(to && to[1] > 2 && to[0] !== far?.to ? [{ k: 'most' as const, n: to[1], at: to[0] }] : []),
    ...(hour && hour[1] > 2 ? [{ k: 'hour' as const, n: `${hour[0]}:00`, rank: hour[1] }] : []),
  ];
}
