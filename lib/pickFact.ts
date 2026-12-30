import type { InsightFact } from './insightFacts';

/** for a hotel's page: its own place first, then its country, then anywhere */
export function factFor(all: InsightFact[], turn: number, hotel?: { location?: string | null; country?: string | null }, nearOnly = false): InsightFact | null {
  // the hotel's own weather chart is on its page: the area's rain and heat beside it would be a second, slightly different number
  const facts = hotel ? all.filter((f) => !/^(wet|hot|steady):/.test(f.key)) : all;
  if (!facts.length) return null;
  const loc = (hotel?.location ?? '').toLowerCase();
  const near = loc ? facts.filter((f) => loc.includes(f.place.toLowerCase())) : [];
  const home = hotel?.country ? facts.filter((f) => f.country === hotel.country) : [];
  // nothing about this hotel's country: a price from somewhere else still belongs beside prices, "Oberstdorf has snow on the
  // ground 96 days a year" on a Maldives hotel does not (30 Dec 2026)
  const prices = hotel ? facts.filter((f) => f.tab === 'prices') : [];
  const from = near.length ? near : home.length ? home : nearOnly ? [] : prices.length ? prices : facts;
  if (!from.length) return null;
  return from[turn % from.length];
}
