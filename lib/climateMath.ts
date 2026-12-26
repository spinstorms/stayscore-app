/**
 * "Weather through the year" (stayodds.com/data/climate-year.json, scripts/climate_year.py): each hotel's usual
 * afternoon high (Celsius) and rain (mm) for the twelve months, and which months are good for price and weather
 * together. assets/stayodds-weather-year.js on the website follows the same rules: change both. Months are 0 to 11.
 */
export interface ClimateFile {
  v: number;
  h: Record<string, [number[], number[]]>;
}
export interface HotelClimate {
  high: number[];
  rain: number[];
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
  return r && r[0]?.length === 12 && r[1]?.length === 12 ? { high: r[0], rain: r[1] } : null;
}

/** the months we already call best (lib/insights getBestMonths), without any the records show to be very wet. Snow in a
 *  ski season is not held against it. `best` counts January as 1, as getBestMonths does; the answer counts it as 0. */
export function goodMonths(best: number[], c: HotelClimate): number[] {
  const mid = [...c.rain].sort((a, b) => a - b)[6];
  return best.map((m) => m - 1).filter((m) => !(c.rain[m] > 150 && c.rain[m] > mid * 1.5 && c.high[m] > 8)).sort((a, b) => a - b);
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

/** a cell's colour: the temperature alone, no verdict (a cold month is what a ski hotel is for) */
export const heat = (c: number): string => (c < 8 ? '#CFE3F2' : c < 16 ? '#E3EEF0' : c < 24 ? '#F3E9D6' : c < 30 ? '#FBDDB0' : c < 34 ? '#F8C08A' : '#F29A66');
