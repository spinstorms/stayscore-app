/**
 * "Weather through the year" (stayodds.com/data/climate-year.json, scripts/climate_year.py): each hotel's usual
 * afternoon high (Celsius) and rain (mm) for the twelve months, and which months are good for price and weather
 * together. assets/stayodds-weather-year.js on the website follows the same rules: change both. Months are 0 to 11.
 */
export interface ClimateFile {
  v: number;
  /** afternoon high, rain, and the sea for hotels on or near it (scripts/sea_by_hotel.py on the website) */
  h: Record<string, [number[], number[], number[]?]>;
}
export interface HotelClimate {
  high: number[];
  rain: number[];
  /** the sea off the hotel (Celsius), only for hotels on or near it */
  sea?: number[];
}
export interface BestTime {
  /** both: good weather at or below the usual price; least: good weather always costs more, these months the least;
   *  weather: no year of prices for this hotel */
  kind: 'both' | 'least' | 'weather';
  months: number[];
  /** the average price of those months against the usual one: -0.2 is 20% less */
  diff: number;
}

export function hotelClimate(f: ClimateFile | null, id: string): HotelClimate | null {
  const r = f?.h[id];
  return r && r[0]?.length === 12 && r[1]?.length === 12 ? { high: r[0], rain: r[1], ...(r[2]?.length === 12 ? { sea: r[2] } : null) } : null;
}

/** the months we already call best (lib/insights getBestMonths), without any the records show to be very wet. Snow in a
 *  ski season is not held against it. `best` counts January as 1, as getBestMonths does; the answer counts it as 0. */
export function goodMonths(best: number[], c: HotelClimate): number[] {
  const mid = [...c.rain].sort((a, b) => a - b)[6];
  const ok = best.map((m) => m - 1).filter((m) => !(c.rain[m] > 150 && c.rain[m] > mid * 1.5 && c.high[m] > 8)).sort((a, b) => a - b);
  // never a rainy month (80 mm, as the weather line colours it) with three times the rain of the driest good one (28 Dec 2026:
  // Bangkok starred April, with its dry winter unmarked). Where every month is much alike, as on Koh Samui, they all stay
  const least = Math.min(...ok.map((m) => c.rain[m]));
  const dry = ok.filter((m) => c.rain[m] < 80 || c.rain[m] < least * 3 || c.high[m] <= 8);
  return dry.length >= 2 ? dry : ok;
}

export function bestTime(good: number[], ratios: (number | null)[] | null): BestTime | null {
  const priced = good.flatMap((m) => (ratios?.[m] != null ? [{ m, r: ratios[m] as number }] : [])).sort((a, b) => a.r - b.r);
  if (!priced.length) return good.length && good.length < 10 ? { kind: 'weather', months: good, diff: 0 } : null;
  const low = priced.filter((x) => x.r <= 1).slice(0, 6);
  const take = low.length ? low : priced.filter((x) => x.r <= priced[0].r + 0.05).slice(0, 3);
  return { kind: low.length ? 'both' : 'least', months: take.map((x) => x.m).sort((a, b) => a - b), diff: take.reduce((s, x) => s + x.r, 0) / take.length - 1 };
}

/** the months that are good at every hotel compared: price and weather together where there are any, else the weather */
export function sharedMonths(hotels: { good: number[]; best: BestTime | null }[]): { kind: 'both' | 'weather'; months: number[] } | null {
  if (hotels.length < 2) return null;
  const every = (lists: number[][]) => lists[0].filter((m) => lists.every((l) => l.includes(m)));
  if (hotels.every((h) => h.best?.kind === 'both')) {
    const both = every(hotels.map((h) => h.best?.months ?? []));
    if (both.length) return { kind: 'both', months: both };
  }
  const good = every(hotels.map((h) => h.good));
  return good.length && good.length < 10 ? { kind: 'weather', months: good } : null;
}

/** hotels near each other share one weather (Oliver, 26 Dec 2026, three on Koh Samui: "You only need the weather once"):
 *  within 40 km and never more than 2 degrees apart, so a mountain lodge above a beach keeps its own */
export function sameWeather<T extends { lat?: number; lng?: number; w: HotelClimate | null }>(rows: T[]): { rows: T[]; w: HotelClimate | null }[] {
  const out: T[][] = [];
  const near = (a: T, b: T) => {
    if (!a.w || !b.w || a.lat == null || b.lat == null || a.lng == null || b.lng == null) return false;
    const R = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * R) / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(((b.lng - a.lng) * R) / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(x))) <= 40 && a.w.high.every((h, m) => Math.abs(h - (b.w as HotelClimate).high[m]) <= 2);
  };
  for (const r of rows) {
    const g = out.find((l) => l.every((x) => near(x, r)));
    if (g) g.push(r);
    else out.push([r]);
  }
  const seaOf = (l: T[]) => {
    const seas = l.flatMap((r) => (r.w?.sea ? [r.w.sea] : []));
    return seas.length ? { sea: mean(seas) } : null;
  };
  const mean = (l: number[][]) => l[0].map((_, m) => Math.round(l.reduce((s, x) => s + x[m], 0) / l.length));
  return out.map((l) => ({ rows: l, w: l.length === 1 ? l[0].w : { high: mean(l.map((r) => (r.w as HotelClimate).high)), rain: mean(l.map((r) => (r.w as HotelClimate).rain)), ...seaOf(l) } }));
}

/** [4, 5, 10] -> [[4, 5], [10, 10]]; `wrap` joins December to January, for naming them */
export function runs(months: number[], wrap = false): [number, number][] {
  const out: [number, number][] = [];
  for (const m of months) {
    const last = out[out.length - 1];
    if (last && last[1] === m - 1) last[1] = m;
    else out.push([m, m]);
  }
  if (wrap && out.length > 1 && out[0][0] === 0 && out[out.length - 1][1] === 11) {
    const end = out.pop() as [number, number];
    out[0] = [end[0], out[0][1]];
    out.push(out.shift() as [number, number]);
  }
  return out;
}

/** the sea's own colours, so its row is never read as the air */
export const seaHeat = (c: number): string => (c < 12 ? '#DDE9F2' : c < 18 ? '#CCE2EE' : c < 23 ? '#BCE0E6' : c < 27 ? '#A8DDDC' : '#90D8CF');
/** a cell's colour: the temperature alone, no verdict (a cold month is what a ski hotel is for) */
export const heat = (c: number): string => (c < 8 ? '#CFE3F2' : c < 16 ? '#E3EEF0' : c < 24 ? '#F3E9D6' : c < 30 ? '#FBDDB0' : c < 34 ? '#F8C08A' : '#F29A66');
