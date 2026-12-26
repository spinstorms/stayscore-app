/**
 * The hotels you have stayed at, for the hotel passport (Oliver 25 Dec: "we could have a hotel passport too built from
 * that info"). From the hotels you ticked in your photo trips and the stays in your own trips that are over. Pure, so it
 * can be tested (lib/__tests__/hotelPassport.test.ts); everything stays on the phone.
 */
export interface Stay {
  hotelId: string;
  /** YYYY-MM-DD */
  from: string;
  to: string;
  /** the trip it was on: hotels of the same photo trip share its dates, so its nights count once */
  trip: string;
}
export interface StayHotel { id: string; brand?: string | null; iso?: string | null; score?: number | null }
export interface HotelPassportStats {
  /** newest first, one line per stay */
  stays: Stay[];
  hotels: number;
  nights: number;
  countries: string[];
  brands: { brand: string; n: number }[];
  /** the hotel you went back to most, when you did */
  again: { id: string; n: number } | null;
  /** the best score among them */
  best: { id: string; score: number } | null;
}
const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86400000;
const isDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** the same hotel twice over the same days (once from photos, once from a planned trip) is one stay */
export function joinStays(all: Stay[]): Stay[] {
  const out: Stay[] = [];
  // shortest first: a planned stay knows its own nights, a photo trip only the whole trip's
  for (const s of all.filter((x) => x.hotelId && isDay(x.from) && isDay(x.to) && x.to >= x.from).sort((a, b) => day(a.to) - day(a.from) - (day(b.to) - day(b.from)))) {
    if (!out.some((o) => o.hotelId === s.hotelId && day(s.from) <= day(o.to) + 1 && day(s.to) >= day(o.from) - 1)) out.push(s);
  }
  return out.sort((a, b) => b.from.localeCompare(a.from) || b.to.localeCompare(a.to));
}

/** keyOf gives every spelling of a brand the same key (Oliver 26 Dec: EDITION was in the list twice) */
export function hotelPassport(all: Stay[], hotelOf: (id: string) => StayHotel | undefined, year: number | 'all', keyOf: (brand: string) => string = (b) => b.trim().toLowerCase()): HotelPassportStats {
  const stays = all.filter((s) => hotelOf(s.hotelId) && (year === 'all' || (Number(s.from.slice(0, 4)) <= year && Number(s.to.slice(0, 4)) >= year)));
  // every night counted once, however many hotels a trip had
  const nights = new Set<number>();
  const [lo, hi] = year === 'all' ? [-Infinity, Infinity] : [day(`${year}-01-01`), day(`${year}-12-31`)];
  for (const s of stays) for (let d = day(s.from); d < day(s.to); d++) if (d >= lo && d <= hi) nights.add(d);
  const times = new Map<string, number>();
  for (const s of stays) times.set(s.hotelId, (times.get(s.hotelId) ?? 0) + 1);
  const brands = new Map<string, { brand: string; n: number }>();
  const countries = new Map<string, number>();
  let best: HotelPassportStats['best'] = null;
  for (const [id, n] of times) {
    const h = hotelOf(id)!;
    if (h.brand && !/^(independent|boutique)/i.test(h.brand)) {
      const k = keyOf(h.brand);
      const was = brands.get(k);
      // the shortest spelling is the brand's own name
      brands.set(k, { brand: was && was.brand.length <= h.brand.length ? was.brand : h.brand, n: (was?.n ?? 0) + n });
    }
    if (h.iso) countries.set(h.iso, (countries.get(h.iso) ?? 0) + n);
    if (h.score && h.score > (best?.score ?? 0)) best = { id, score: h.score };
  }
  const top = [...times.entries()].sort((a, b) => b[1] - a[1])[0];
  const order = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    stays,
    hotels: times.size,
    nights: nights.size,
    countries: order(countries).map(([c]) => c),
    brands: [...brands.values()].sort((a, b) => b.n - a.n || a.brand.localeCompare(b.brand)),
    again: top && top[1] > 1 ? { id: top[0], n: top[1] } : null,
    best,
  };
}
