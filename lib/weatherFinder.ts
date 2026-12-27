import type { YearInsightsData } from './siteInsights';

/** "Where is it warm and dry in February?" over the places in Insights (Oliver, 27 Dec 2026). */
export type Heat = 'hot' | 'warm' | 'mild' | 'cold';
export type Extra = 'dry' | 'sea' | 'sky' | 'air' | 'price';
export type Found = NonNullable<YearInsightsData['wx']>[number] & { t: number; mm: number; price: number | null; warmSea: number | null };

/** afternoon highs in °C */
export const HEAT: Record<Heat, [number, number]> = { hot: [30, 99], warm: [24, 29], mild: [16, 23], cold: [-60, 9] };

export function findByWeather(wx: NonNullable<YearInsightsData['wx']>, month: number, heat: Heat | null, extras: readonly Extra[]): Found[] {
  const want = (e: Extra) => extras.includes(e);
  return wx
    .map((x) => ({ ...x, t: x.h[month], mm: x.r[month], price: x.p?.[month] ?? null, warmSea: x.sea?.[month] ?? null }))
    .filter((x) => {
      if (!Number.isFinite(x.t) || !Number.isFinite(x.mm)) return false;
      if (heat && (x.t < HEAT[heat][0] || x.t > HEAT[heat][1])) return false;
      if (want('dry') && x.mm > 40) return false;
      // a place with no record of it is left out, never guessed
      if (want('sea') && !(x.warmSea != null && x.warmSea >= 25)) return false;
      if (want('sky') && !((x.clear?.[month] ?? 0) >= 60)) return false;
      if (want('air') && !(x.rh && x.rh[month] <= 60)) return false;
      if (want('price') && !(x.price != null && x.price < 0)) return false;
      return true;
    })
    // the driest and clearest first, a good price breaking near ties; asked for cold, the coldest first
    .sort((a, b) => (heat === 'cold' ? a.t - b.t : a.mm - b.mm + ((a.price ?? 0) - (b.price ?? 0)) * 0.8 + ((b.clear?.[month] ?? 50) - (a.clear?.[month] ?? 50)) * 0.5));
}
