/**
 * One country in your Passport (Oliver 25 Dec: "click on the countries ... interesting analytics, just like with the hotel
 * brands"): how often you've been, for how long, through which airports and with which airlines. From your own flights only.
 */
export interface StatLeg { from: string; to: string; dep: number; arr: number; airline: string; miles: number; lateMin?: number; /** lib/flightYear */ year?: number }
export interface Bar { key: string; n: number }
export interface CountryStats {
  iso: string;
  home: boolean;
  /** landings from another country and stayed a day or more, or no onward flight known */
  visits: number;
  /** landed and flew on within a day */
  stopovers: number;
  /** days on the ground, from the visits whose way out is known */
  days: number;
  longest: { days: number; from: number; to: number } | null;
  first: number | null;
  last: number | null;
  next: number | null;
  flights: number;
  domestic: number;
  miles: number;
  airports: Bar[];
  airlines: Bar[];
  /** visits (home: every landing) by year, gaps filled so the bars read as time */
  years: { year: number; n: number }[];
  /** 12 numbers, January first */
  months: number[];
  /** average minutes late landing here, when at least 3 flights say */
  late: number | null;
}
const DAY = 86_400_000;

/** the country you land in most from abroad: that's home, where "visits" make no sense */
export function homeCountry(legs: StatLeg[], countryOf: (c: string) => string | null): string | null {
  const n = new Map<string, number>();
  for (const l of legs) {
    const a = countryOf(l.from), b = countryOf(l.to);
    if (b && a !== b) n.set(b, (n.get(b) ?? 0) + 1);
  }
  const top = [...n].sort((a, b) => b[1] - a[1]);
  return top.length && top[0][1] >= 3 && top[0][1] >= 1.5 * (top[1]?.[1] ?? 0) ? top[0][0] : null;
}

const bars = (m: Map<string, number>): Bar[] => [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
const add = (m: Map<string, number>, k: string) => { if (k) m.set(k, (m.get(k) ?? 0) + 1); };

export function countryStats(iso: string, all: StatLeg[], now: number, countryOf: (c: string) => string | null, home: string | null): CountryStats {
  // the same flight written down twice (a changed or shared flight number) is one trip
  const seen = new Set<string>();
  const legs = [...all].sort((a, b) => a.dep - b.dep).filter((l) => {
    const k = `${l.from}-${l.to}-${new Date(l.dep).toDateString()}`;
    return seen.has(k) ? false : !!seen.add(k);
  });
  const flown = legs.filter((l) => l.dep <= now);
  const isHome = home === iso;
  const airports = new Map<string, number>(), airlines = new Map<string, number>(), years = new Map<number, number>();
  const months = Array.from({ length: 12 }, () => 0);
  const late: number[] = [];
  let visits = 0, stopovers = 0, days = 0, flights = 0, domestic = 0, miles = 0;
  let longest: CountryStats['longest'] = null;
  let first: number | null = null, last: number | null = null;
  flown.forEach((l, i) => {
    const a = countryOf(l.from), b = countryOf(l.to);
    if (a !== iso && b !== iso) return;
    flights++;
    miles += l.miles;
    if (a === iso && b === iso) domestic++;
    if (a === iso) add(airports, l.from);
    if (b === iso) add(airports, l.to);
    add(airlines, l.airline);
    first = Math.min(first ?? l.dep, l.dep);
    last = Math.max(last ?? 0, l.arr);
    if (b === iso && l.lateMin != null) late.push(l.lateMin);
    if (b !== iso || a === iso) return;
    // a landing from abroad: the visit lasts until the flight out, as long as the flights in between join up
    let out: number | null = null;
    for (let j = i + 1; j < legs.length; j++) {
      const c = countryOf(legs[j].from), d = countryOf(legs[j].to);
      if (c !== iso) break;
      if (d !== iso) { out = legs[j].dep; break; }
    }
    const stay = out == null ? null : out - l.arr;
    if (!isHome && stay != null && stay < DAY) { stopovers++; return; }
    visits++;
    const d = new Date(l.arr);
    years.set(d.getFullYear(), (years.get(d.getFullYear()) ?? 0) + 1);
    months[d.getMonth()]++;
    // over four months with no flight is a missing flight, not a stay
    if (!isHome && stay != null && out != null && stay <= 120 * DAY) {
      const n = Math.max(1, Math.round((Math.min(out, now) - l.arr) / DAY));
      days += n;
      if (!longest || n > longest.days) longest = { days: n, from: l.arr, to: out };
    }
  });
  const ys = [...years.keys()].sort((a, b) => a - b);
  const span: { year: number; n: number }[] = [];
  if (ys.length) for (let y = ys[0]; y <= ys[ys.length - 1]; y++) span.push({ year: y, n: years.get(y) ?? 0 });
  const next = legs.find((l) => l.dep > now && countryOf(l.to) === iso && countryOf(l.from) !== iso);
  return {
    iso, home: isHome, visits, stopovers, days, longest, first, last, next: next?.dep ?? null, flights, domestic, miles,
    airports: bars(airports), airlines: bars(airlines), years: span, months,
    late: late.length >= 3 ? Math.round(late.reduce((a, b) => a + b, 0) / late.length) : null,
  };
}
