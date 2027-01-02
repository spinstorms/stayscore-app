/**
 * What goes on the pages of the passport book (Oliver, 26 Dec 2026: "an interactive hotel passport for the year, for
 * lifetime, basically showing countries and then pictures of the hotels and maybe a map ... something like that for flights
 * as well, maybe separately, maybe combined"). Only what has happened: a passport has no stamps for trips to come. Pure, so
 * it can be tested; everything stays on the phone.
 */
export type BookMode = 'all' | 'hotels' | 'flights';
export interface BookFlight { key: string; from: string; to: string; fromIso: string | null; toIso: string | null; dep: number; arr: number; /** YYYY-MM-DD where it landed */ day: string; miles: number; airline: string; flight: string }
export interface BookStay { hotelId: string; iso: string; from: string; to: string; /** hotels of one photo trip share its dates, so the nights in each are not known */ shared?: boolean }
export interface BookVisit { iso: string; from: string; to: string }
export interface Stamp { key: string; kind: 'flight' | 'transit' | 'stay' | 'visit'; day: string; code?: string; flight?: string; hotelId?: string; nights?: number }
export interface BookCountry { iso: string; nights: number; flights: number; hotels: { id: string; from: string; to: string; times: number }[]; stamps: Stamp[]; airports: string[]; first: string; last: string; /** you only changed planes there: it has a page for its stamp, but is never counted as visited */ through: boolean }
export interface Book {
  countries: BookCountry[];
  hotels: number; nights: number; flights: number; miles: number; airports: number;
  longest: BookFlight | null;
  airline: { code: string; n: number } | null;
  most: { iso: string; n: number } | null;
  /** countries you were really in, not only changed planes in */
  been: number;
  /** the flights and stays it was made from, oldest first */
  flown: BookFlight[];
  stays: BookStay[];
}
const DAY = 86400000;
const num = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY;

export function bookYears(flights: BookFlight[], stays: BookStay[], visits: BookVisit[], now: number): number[] {
  const ys = new Set<number>();
  for (const f of flights) if (f.arr <= now) ys.add(Number(f.day.slice(0, 4)));
  for (const s of [...stays, ...visits]) ys.add(Number(s.from.slice(0, 4)));
  return [...ys].filter(Boolean).sort((a, b) => b - a);
}

export function buildBook(x: { flights: BookFlight[]; stays: BookStay[]; visits: BookVisit[]; home: string | null; mode: BookMode; year: number | 'all'; now: number }): Book {
  const { mode, year, now, home } = x;
  const inYear = (from: string, to: string) => year === 'all' || (Number(from.slice(0, 4)) <= year && Number(to.slice(0, 4)) >= year);
  // the same flight written down twice (a trip and the history) is one
  const seen = new Set<string>();
  const every = mode === 'hotels' ? [] : [...x.flights].sort((a, b) => a.dep - b.dep).filter((f) => { const k = `${f.from}-${f.to}-${f.day}`; return seen.has(k) ? false : !!seen.add(k); });
  const flown = every.filter((f) => f.arr <= now && inYear(f.day, f.day));
  const stays = mode === 'flights' ? [] : x.stays.filter((s) => inYear(s.from, s.to));
  const visits = mode === 'all' ? x.visits.filter((s) => inYear(s.from, s.to)) : [];
  const by = new Map<string, BookCountry>();
  const page = (iso: string) => { let c = by.get(iso); if (!c) by.set(iso, (c = { iso, nights: 0, flights: 0, hotels: [], stamps: [], airports: [], first: '', last: '', through: false })); return c; };
  // straight back to where you came from is a day out, not a change of planes
  const changing = (a: BookFlight | undefined, b: BookFlight | undefined) => !!a && !!b && b.fromIso === a.toIso && a.fromIso !== a.toIso && b.toIso !== a.toIso && b.to !== a.from && b.dep - a.arr < DAY;
  const real = new Set<string>();
  for (const f of flown) {
    const i = every.indexOf(f);
    if (f.toIso && !changing(f, every[i + 1])) real.add(f.toIso);
    if (f.fromIso && !changing(every[i - 1], f)) real.add(f.fromIso);
    for (const [iso, code] of [[f.fromIso, f.from], [f.toIso, f.to]] as const) {
      // home has a page only for hotels there: nobody stamps your passport for going home
      if (!iso || (iso === home && mode !== 'flights')) continue;
      const c = page(iso);
      if (!c.airports.includes(code)) c.airports.push(code);
      if (iso === f.fromIso || f.fromIso !== f.toIso) c.flights++;
    }
    if (f.toIso && f.toIso !== f.fromIso && f.toIso !== home) {
      page(f.toIso).stamps.push({ key: f.key, kind: changing(f, every[i + 1]) ? 'transit' : 'flight', day: f.day, code: f.to, flight: f.flight });
    }
  }
  const [lo, hi] = year === 'all' ? [-Infinity, Infinity] : [num(`${year}-01-01`), num(`${year}-12-31`)];
  const nights = new Map<string, Set<number>>();
  const all = new Set<number>();
  for (const s of [...stays].sort((a, b) => a.from.localeCompare(b.from))) {
    const c = page(s.iso);
    const got = c.hotels.find((h) => h.id === s.hotelId);
    if (got) { got.times++; got.from = s.from; got.to = s.to; } else c.hotels.push({ id: s.hotelId, from: s.from, to: s.to, times: 1 });
    const set = nights.get(s.iso) ?? new Set<number>();
    nights.set(s.iso, set);
    for (let d = num(s.from); d < num(s.to); d++) if (d >= lo && d <= hi) { set.add(d); all.add(d); }
    if (mode === 'hotels') c.stamps.push({ key: `${s.hotelId}${s.from}`, kind: 'stay', day: s.from, hotelId: s.hotelId, nights: num(s.to) - num(s.from) });
  }
  for (const [iso, set] of nights) page(iso).nights = set.size;
  // a trip found in your photos: a stamp of its own when no flight there that week already gives one
  for (const v of visits) {
    if (v.iso === home) continue;
    const c = page(v.iso);
    if (!c.stamps.some((s) => Math.abs(num(s.day) - num(v.from)) <= 4)) c.stamps.push({ key: `v${v.iso}${v.from}`, kind: 'visit', day: v.from });
  }
  const countries = [...by.values()].filter((c) => c.stamps.length || c.hotels.length || c.airports.length);
  for (const c of countries) {
    c.through = !c.hotels.length && !real.has(c.iso) && !c.stamps.some((s) => s.kind === 'visit');
    c.stamps.sort((a, b) => a.day.localeCompare(b.day));
    const days = [...c.stamps.map((s) => s.day), ...c.hotels.map((h) => h.from)].sort();
    c.first = days[0] ?? '';
    c.last = days[days.length - 1] ?? '';
  }
  // a year reads from January on; a lifetime starts with the latest
  countries.sort((a, b) => (a.iso === home ? 1 : 0) - (b.iso === home ? 1 : 0) || (year === 'all' ? b.last.localeCompare(a.last) : a.first.localeCompare(b.first)) || a.iso.localeCompare(b.iso));
  const lines = new Map<string, number>();
  for (const f of flown) if (f.airline) lines.set(f.airline, (lines.get(f.airline) ?? 0) + 1);
  const air = [...lines].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const times = (c: BookCountry) => c.stamps.filter((s) => s.kind !== 'transit').length;
  const most = countries.filter((c) => c.iso !== home).sort((a, b) => times(b) - times(a))[0];
  return {
    countries,
    hotels: new Set(stays.map((s) => s.hotelId)).size,
    nights: all.size,
    flights: flown.length,
    miles: flown.reduce((n, f) => n + f.miles, 0),
    airports: new Set(flown.flatMap((f) => [f.from, f.to])).size,
    longest: flown.reduce<BookFlight | null>((a, f) => (f.miles > (a?.miles ?? 0) ? f : a), null),
    airline: air ? { code: air[0], n: air[1] } : null,
    most: most && times(most) > 1 ? { iso: most.iso, n: times(most) } : null,
    been: countries.filter((c) => !c.through).length,
    flown,
    stays,
  };
}

/** lib/passportPages.ts works out what is on them */
export type BookExtra = 'laps' | 'years' | 'home' | 'ends' | 'best';
export type BookPage =
  | { kind: 'cover' } | { kind: 'world' } | { kind: 'records' } | { kind: BookExtra } | { kind: 'next' } | { kind: 'blank' } | { kind: 'back' }
  | { kind: 'country'; c: BookCountry; hotels: BookCountry['hotels']; part: number };
/** hotels past the first four go on pages of their own */
export function bookPages(b: Book, spread: boolean, extra: BookExtra[] = [], /** how many rows "Your records" has: one or two leave the page half empty */ records = 0): BookPage[] {
  const out: BookPage[] = [{ kind: 'cover' }, { kind: 'world' }];
  if (records >= 3) out.push({ kind: 'records' });
  for (const kind of extra) out.push({ kind });
  for (const c of b.countries) {
    out.push({ kind: 'country', c, hotels: c.hotels.slice(0, 4), part: 0 });
    for (let i = 4, n = 1; i < c.hotels.length; i += 6, n++) out.push({ kind: 'country', c, hotels: c.hotels.slice(i, i + 6), part: n });
  }
  out.push({ kind: 'next' });
  // an open book shows two pages, and the back cover is the back of the last sheet
  if (spread) { if (out.length % 2 === 0) out.push({ kind: 'blank' }); out.push({ kind: 'back' }); }
  return out;
}
