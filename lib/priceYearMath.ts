/**
 * "A year of prices" sums, with nothing from React Native so node can test them. The file (stayodds.com/data/
 * price-year.json, scripts/price_year_build.py) holds, for each hotel, 52 weekly prices in pounds (two base-36
 * characters each, "--" when nobody had a price) and how each weekday sits against its week.
 */
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { addDays, easter, ms, orthodoxEaster, weekday } from './priceDates.ts';
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { isBali, localHolidays, type LocalHoliday } from './localHolidays.ts';

export { addDays, easter, weekday };

const D36 = '0123456789abcdefghijklmnopqrstuvwxyz';
export const WEEKS = 52;

export interface PriceYearFile {
  v: number;
  /** Monday of the first week, YYYY-MM-DD */
  from: string;
  updatedAt: string;
  h: Record<string, string>;
  /** VIP perks rate (WhataHotel!) against the ordinary price for the same two nights, one stay a month: the dates, four
   *  characters a date for each hotel (perks, ordinary), and the day they were checked */
  pd?: string[];
  p?: Record<string, string>;
  pc?: string;
}
export interface Week {
  /** its Monday, YYYY-MM-DD */
  from: string;
  gbp: number | null;
}
export interface HotelYear {
  weeks: Week[];
  /** middle week of the year, in pounds a night */
  usual: number;
  /** prices for fewer than half the weeks: how many months they are in (the weeks then start and end with a known price) */
  months?: number;
  /** Monday to Sunday, each against its week (1 = the same) */
  days: number[] | null;
}
export type Band = 'low' | 'usual' | 'high';

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** this hotel's year from `today` on (weeks that are over are left out), or null when there isn't enough of one */
const decode = (c: string): number | null => (c.length < 2 || c === '--' ? null : 20 * Math.pow(2500, (D36.indexOf(c[0]) * 36 + D36.indexOf(c[1])) / 1295));

export interface PerksMonth {
  /** first night, YYYY-MM-DD */
  date: string;
  perks: number;
  usual: number;
  /** pounds a night the perks rate costs more (+) or less (-) */
  diff: number;
  win: 'perks' | 'same' | 'standard';
}
/** the months where both prices are known and still ahead; null with fewer than four */
export function perksYear(f: PriceYearFile | null, id: string, today: string): PerksMonth[] | null {
  const s = f?.p?.[id];
  if (!f?.pd || !s) return null;
  const out: PerksMonth[] = [];
  f.pd.forEach((date, i) => {
    const perks = decode(s.slice(i * 4, i * 4 + 2));
    const usual = decode(s.slice(i * 4 + 2, i * 4 + 4));
    if (!perks || !usual || date <= today) return;
    const r = perks / usual;
    out.push({ date, perks, usual, diff: perks - usual, win: r < 0.97 ? 'perks' : r > 1.03 ? 'standard' : 'same' });
  });
  return out.length >= 4 ? out : null;
}

/** the least a hotel's own chart is drawn from, about four months (Oliver, 28 Dec 2026: "I want prices for more hotels") */
export const SHORT_YEAR = 16;

/** `least`: weeks needed. Anything that compares hotels or speaks of the whole year keeps the 26 it has always asked for. */
export function hotelYear(f: PriceYearFile | null, id: string, today: string, least = 26): HotelYear | null {
  const s = f?.h[id];
  if (!f || f.v !== 1 || !s || s.length < WEEKS * 2) return null;
  const weeks: Week[] = [];
  for (let i = 0; i < WEEKS; i++) {
    const from = addDays(f.from, i * 7);
    if (addDays(from, 6) < today) continue;
    const c = s.slice(i * 2, i * 2 + 2);
    weeks.push({ from, gbp: decode(c) });
  }
  const have = weeks.flatMap((w) => (w.gbp ? [w.gbp] : []));
  if (have.length < least) return null;
  const d = s.slice(WEEKS * 2);
  if (have.length < 26) {
    const known = weeks.filter((w) => w.gbp);
    const cut = weeks.slice(weeks.indexOf(known[0]), weeks.indexOf(known[known.length - 1]) + 1);
    return { weeks: cut, usual: median(have), days: null, months: new Set(known.map((w) => addDays(w.from, 3).slice(0, 7))).size };
  }
  return { weeks, usual: median(have), days: d.length === 7 ? [...d].map((c) => 0.65 + D36.indexOf(c) * 0.02) : null };
}

/** a typical price as it is shown: to the nearest £1, £5, £10 or £50 */
export const roundPrice = (v: number) => {
  const step = v >= 20000 ? 1000 : v >= 5000 ? 50 : v >= 1000 ? 10 : v >= 100 ? 5 : 1;
  return Math.round(v / step) * step;
};

/** compared hotels' prices from the year of prices, but only when every one of them has it, so like is compared with like */
export function yearPrices<T extends { id: string; gbp: number | null; usual?: boolean }>(list: T[], f: PriceYearFile | null, today: string): T[] {
  const y = list.map((e) => hotelYear(f, e.id, today));
  return list.length > 1 && y.every(Boolean) ? list.map((e, i) => ({ ...e, gbp: roundPrice(y[i]!.usual), usual: true })) : list;
}

export const band = (gbp: number, usual: number): Band => (gbp < usual * 0.95 ? 'low' : gbp > usual * 1.12 ? 'high' : 'usual');

/** the cheapest and dearest weeks still wholly ahead (a week that has begun can't be booked as shown) */
export function extremes(y: HotelYear, today = ''): { low: Week & { gbp: number }; high: Week & { gbp: number } } {
  const w = y.weeks.filter((x): x is Week & { gbp: number } => x.gbp != null && x.from >= today);
  return { low: w.reduce((a, b) => (b.gbp < a.gbp ? b : a)), high: w.reduce((a, b) => (b.gbp > a.gbp ? b : a)) };
}

/** the next few weeks (up to five, the middle one) against the hotel's usual price; null when fewer than two have a price */
export function rightNow(y: HotelYear): { gbp: number; band: Band } | null {
  const w = y.weeks.slice(0, 5).flatMap((x) => (x.gbp ? [x.gbp] : []));
  if (w.length < 2) return null;
  const gbp = median(w);
  return { gbp, band: band(gbp, y.usual) };
}

/** the likely price on one night: its week's price, and what that weekday usually costs there */
export function nightPrice(y: HotelYear, day: string): number | null {
  const w = y.weeks.find((x) => day >= x.from && day <= addDays(x.from, 6));
  return w?.gbp ? w.gbp * (y.days ? y.days[weekday(day)] : 1) : null;
}

/** average night of a stay; null when any night has no price */
export function stayPrice(y: HotelYear, checkin: string, checkout: string): number | null {
  let sum = 0;
  let n = 0;
  for (let d = checkin; d < checkout && n < 60; d = addDays(d, 1)) {
    const p = nightPrice(y, d);
    if (p == null) return null;
    sum += p;
    n++;
  }
  return n ? sum / n : null;
}

/** the same length of stay started up to 3 days earlier or later (never before tomorrow) */
export function startDays(y: HotelYear, checkin: string, checkout: string, today: string): { checkin: string; checkout: string; gbp: number | null }[] {
  const out = [];
  for (let n = -3; n <= 3; n++) {
    const a = addDays(checkin, n);
    if (a <= today) continue;
    out.push({ checkin: a, checkout: addDays(checkout, n), gbp: stayPrice(y, a, addDays(checkout, n)) });
  }
  return out;
}

/** each calendar month (index 0 = January) against the hotel's usual price; null with fewer than 2 weeks */
export function monthRatios(y: HotelYear): (number | null)[] {
  const by: number[][] = Array.from({ length: 12 }, () => []);
  // a week belongs to the month its Thursday is in
  for (const w of y.weeks) if (w.gbp) by[Number(addDays(w.from, 3).slice(5, 7)) - 1].push(w.gbp / y.usual);
  return by.map((v) => (v.length >= 2 ? median(v) : null));
}

/** the middle hotel of a group, month by month: null where fewer than `min` hotels have that month */
export function groupMonths(rows: (number | null)[][], min: number): (number | null)[] {
  return Array.from({ length: 12 }, (_, m) => {
    const v = rows.flatMap((r) => (r[m] != null ? [r[m] as number] : []));
    return v.length >= min ? median(v) : null;
  });
}

export function spread(v: number[]): { mid: number; lo: number; hi: number } {
  const s = [...v].sort((a, b) => a - b);
  const q = (p: number) => {
    const x = p * (s.length - 1);
    const i = Math.floor(x);
    return s[i] + (s[Math.min(s.length - 1, i + 1)] - s[i]) * (x - i);
  };
  return { mid: q(0.5), lo: q(0.25), hi: q(0.75) };
}

// ---------- why it is dear then: only dates that can be worked out or that happen every year ----------

export interface PriceEvent {
  name: string;
  from: string;
  to: string;
}
interface Spot {
  location: string;
  country: string;
}
/** what fills hotels in this place, for the years given. `name` is an i18n key. */
export function eventsFor(p: Spot, years: number[]): PriceEvent[] {
  const loc = p.location.toLowerCase();
  const c = p.country.toLowerCase();
  const is = (re: RegExp) => re.test(c) || re.test(loc);
  const out: PriceEvent[] = [];
  for (const y of years) {
    const add = (name: string, a: string, b: string) => out.push({ name, from: a.length === 5 ? `${y}-${a}` : a, to: b.length === 5 ? `${y}-${b}` : b });
    out.push({ name: 'Christmas and New Year', from: `${y}-12-20`, to: `${y + 1}-01-03` });
    // the school holidays either side of Easter fill hotels too
    if (/united kingdom|ireland|italy|spain|portugal|france|germany|austria|netherlands|belgium|malta|croatia|maldives|mauritius|seychelles|united arab emirates|^uae$|mexico|united states|caribbean|barbados|st\. lucia/.test(c))
      add('Easter', addDays(easter(y), -9), addDays(easter(y), 7));
    if (/greece|cyprus/.test(c)) add('Easter', addDays(orthodoxEaster(y), -7), addDays(orthodoxEaster(y), 4));
    if (/greece|croatia|turkey|malta|cyprus|montenegro|albania|italy|spain|portugal|france|monaco/.test(c) || isBali(p)) add('Summer holidays', '07-01', '08-31');
    if (is(/zermatt|courchevel|moritz|verbier|gstaad|chamonix|meg[eè]ve|val d|m[eé]ribel|andermatt|davos|klosters|lech|kitzb|ischgl|s[oö]lden|cortina|aspen|vail|whistler|park city|jackson|niseko|laax|crans/)) add('Ski holidays', '02-06', '03-07');
  }
  // a few days either side of a short holiday are busy as well
  for (const h of localHolidays(p, years)) if (h.pull && !out.some((e) => e.name === h.name && e.from <= h.from && e.to >= h.to)) {
    const pad = ms(h.to) - ms(h.from) < 10 * 86400000 ? 3 : 0;
    out.push({ name: h.name, from: addDays(h.from, -pad), to: addDays(h.to, pad) });
  }
  return out;
}

export interface HolidayWeek extends LocalHoliday {
  /** the week it (mostly) falls in */
  week: number;
  /** a night over the whole holiday: each week it touches, by how many of its days are in it */
  gbp: number | null;
  /** the price of `week` itself, for the chart */
  bar: number | null;
}
/** this place's own holidays in the year shown, soonest first, each with the week it falls in; ones that are over are left out */
export function holidayWeeks(y: HotelYear, p: Spot, today: string): HolidayWeek[] {
  const y0 = Number(y.weeks[0].from.slice(0, 4));
  const last = addDays(y.weeks[y.weeks.length - 1].from, 6);
  return localHolidays(p, [y0, y0 + 1]).flatMap((h) => {
    if (h.to < today || h.from > last) return [];
    let week = -1;
    let most = 0;
    let sum = 0;
    let priced = 0;
    y.weeks.forEach((w, i) => {
      const a = w.from > h.from ? w.from : h.from;
      const e = addDays(w.from, 6);
      const days = (ms(e < h.to ? e : h.to) - ms(a)) / 86400000 + 1;
      if (days <= 0) return;
      if (days > most) [week, most] = [i, days];
      if (w.gbp) [sum, priced] = [sum + w.gbp * days, priced + days];
    });
    return week < 0 ? [] : [{ ...h, week, gbp: priced ? sum / priced : null, bar: y.weeks[week].gbp }];
  });
}

/** the names over the chart, most important first: what makes weeks dear, then the place's own holidays where there is room */
export function chartNames(dear: { name: string; week: number; gbp: number }[], hols: HolidayWeek[]): { name: string; week: number; gbp: number }[] {
  const out = [...dear].sort((a, b) => b.gbp - a.gbp);
  for (const h of hols) if (h.bar && out.length < 5 && out.every((o) => o.name !== h.name && Math.abs(o.week - h.week) >= 9)) out.push({ name: h.name, week: h.week, gbp: h.bar });
  return out;
}

/** what is on in a week: the shortest event covering it says the most (Easter rather than the whole season) */
export function eventIn(w: Week, ev: PriceEvent[]): PriceEvent | undefined {
  const mid = addDays(w.from, 3);
  return ev.filter((x) => mid >= x.from && mid <= x.to).sort((a, b) => ms(a.to) - ms(a.from) - (ms(b.to) - ms(b.from)))[0];
}

/** what fills hotels here during a stay, for dates nobody had a price for: the event covering most of its nights */
export function busyThen(p: Spot, checkin: string, checkout: string): PriceEvent | undefined {
  const y = Number(checkin.slice(0, 4));
  const nights = (e: PriceEvent) => {
    let n = 0;
    for (let d = checkin; d < checkout && n < 60; d = addDays(d, 1)) if (d >= e.from && d <= e.to) n++;
    return n;
  };
  return eventsFor(p, [y - 1, y, y + 1]).filter((e) => nights(e) > 0).sort((a, b) => nights(b) - nights(a))[0];
}

/** the first whole week on or after a day that has a price */
export const nextPriced = (y: HotelYear, day: string) => y.weeks.find((w): w is Week & { gbp: number } => w.gbp != null && w.from >= day);

/** names over the dear weeks of the chart: at most three, each over the dearest week it really falls in */
/** what to call a busy time today: once Christmas has gone, the same weeks are New Year's (Oliver, 28 Dec 2026) */
export function busyName(name: string, now = new Date()): string {
  const md = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return name === 'Christmas and New Year' && (md > '12-26' || md < '01-06') ? 'New Year' : name;
}

export function peaks(y: HotelYear, ev: PriceEvent[]): { name: string; week: number; gbp: number }[] {
  const found = new Map<string, { name: string; week: number; gbp: number }>();
  y.weeks.forEach((w, i) => {
    if (!w.gbp || band(w.gbp, y.usual) !== 'high') return;
    const e = eventIn(w, ev);
    if (e && w.gbp > (found.get(e.name)?.gbp ?? 0)) found.set(e.name, { name: e.name, week: i, gbp: w.gbp });
  });
  const out: { name: string; week: number; gbp: number }[] = [];
  for (const p of [...found.values()].sort((a, b) => b.gbp - a.gbp)) if (out.length < 3 && out.every((o) => Math.abs(o.week - p.week) >= 12)) out.push(p);
  return out.sort((a, b) => a.week - b.week);
}

/** the first week after the dearest one that is back to the usual price or less, and what it saves a night */
export function afterPeak(y: HotelYear, today = ''): { weeks: number; saves: number } | null {
  const h = extremes(y, today).high;
  const at = y.weeks.findIndex((w) => w.from === h.from);
  for (let i = at + 1; i < Math.min(y.weeks.length, at + 9); i++) {
    const g = y.weeks[i].gbp;
    if (g && g <= y.usual * 1.05) return { weeks: i - at, saves: h.gbp - g };
  }
  return null;
}

/** the place a hotel is grouped under in "Where is cheap" */
export function placeOf(p: Spot): string {
  const l = p.location.trim();
  if (p.country === 'Maldives' || p.country === 'Macau' || p.country === 'Hong Kong' || p.country === 'Singapore') return p.country;
  if (p.country === 'Indonesia' && /bali|ubud|seminyak|canggu|uluwatu|jimbaran|nusa dua|payangan/i.test(l)) return 'Bali';
  if (p.country === 'United States' && /new york|manhattan|brooklyn/i.test(l) && !/hudson|hamptons|upstate/i.test(l)) return 'New York';
  // "Gion, Kyoto", "Kyoto Prefecture", "Mayfair, London"
  const city = l.match(/\b(Kyoto|Tokyo|Osaka|London|Paris|Dubai|Bangkok|Rome|Milan|Florence|Venice|Barcelona|Madrid|Marrakech|Istanbul|Las Vegas|Miami Beach|Cape Town|Chiang Mai|Hanoi|Seoul|Shanghai|Beijing)\b/i);
  if (city) return city[1];
  const isle = l.match(/\b(Tenerife|Lanzarote|Gran Canaria|Fuerteventura|Mallorca|Menorca|Ibiza|Crete|Rhodes|Corfu|Santorini|Mykonos|Sardinia|Sicily|Maui|Oahu|Kauai|Phuket|Koh Samui|Phu Quoc|Bora Bora|Los Cabos|Los Angeles)\b/i);
  if (isle) return isle[1];
  return l.split(',')[0].trim();
}
