import { localPriceRange } from './localPriceRange';

/** What a night usually costs at a hotel (assets/data/ask-facts.json, in pounds) in the person's own currency, rounded:
 *  "~£805". The My Widget price and the box its tap opens both use this one, so they always agree. */
export function usualNight(hotelId: string): string | null {
  const gbp = Number((require('../assets/data/ask-facts.json') as { h: Record<string, string> }).h[hotelId]?.split('|')[0]);
  if (!gbp) return null;
  const step = gbp >= 1000 ? 50 : 5;
  return `~${localPriceRange(`£${Math.max(step, Math.round(gbp / step) * step)}`)}`;
}
