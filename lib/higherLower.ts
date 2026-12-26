import { CARD_PHOTO_ASSETS } from './bundledMedia';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';
import { brandLogoSource, widgetPhotoUrl } from './widgetSync';

/**
 * Higher or Lower: which hotels can be dealt, and in what order. Only hotels with a StayOdds score and a real photo of
 * their own (the same test the widgets use, so never a stand-in country photo), the better known first: a brand
 * logo, awards, critics' ratings and plenty of guest reviews all count.
 */

export const HIGHER_LOWER_BEST_KEY = 'stayodds_higher_lower_best_v1';

export type HLCard = { hotel: Hotel; score: number };

function reviewTotal(h: Hotel): number {
  const lic = h.verifiedGuest?.licensed;
  const fromSources = (lic?.sources ?? []).reduce((n, s) => n + (s.reviewCount ?? 0), 0);
  return Math.max(fromSources, lic?.reviewCount ?? 0) + (h.verifiedGuest?.google?.reviewCount ?? 0);
}

function fame(h: Hotel): number {
  let f = 0;
  try {
    if (brandLogoSource(h.brand, h.id, false)) f += 3;
  } catch {
    // no logo
  }
  if (CARD_PHOTO_ASSETS[h.id]) f += 2;
  if (h.visitedByUs) f += 2;
  f += Math.min(6, 2 * (h.officialAwards?.length ?? 0));
  f += Math.min(3, h.editorialRatings?.length ?? 0);
  f += Math.min(2, (h.verifiedGuest?.licensed?.sources?.length ?? 0) * 0.7);
  const r = reviewTotal(h);
  if (r > 0) f += Math.min(4, Math.log10(r));
  return f;
}

/** The deck: every hotel fit to play, best known first (the top of the list is what gets dealt). */
/** With no internet: only hotels whose photo is inside the app, so every card has its picture. */
export function offlineCards(hotels: Hotel[]): HLCard[] {
  return buildHigherLowerPool(hotels.filter((h) => CARD_PHOTO_ASSETS[h.id]));
}

export function buildHigherLowerPool(hotels: Hotel[]): HLCard[] {
  const seen = new Set<string>();
  const all: (HLCard & { fame: number })[] = [];
  for (const h of hotels) {
    if (!h?.id || seen.has(h.id) || !h.name) continue;
    seen.add(h.id);
    let score: number | null = null;
    try {
      score = computeStayOdds(h).greatStayOdds;
    } catch {
      score = null;
    }
    if (score == null || !Number.isFinite(score) || score <= 0) continue;
    let photo: string | null = null;
    try {
      photo = widgetPhotoUrl(h);
    } catch {
      photo = null;
    }
    if (!photo) continue;
    all.push({ hotel: h, score: Math.round(score), fame: fame(h) });
  }
  all.sort((a, b) => b.fame - a.fame);
  // the best-known 220 (or all of them when there are few), so a long game still meets new hotels
  const keep = all.length <= 60 ? all.length : Math.max(60, Math.min(220, Math.round(all.length * 0.6)));
  return all.slice(0, keep).map(({ hotel, score }) => ({ hotel, score }));
}

function shuffle<T>(xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The next hotel to face `current`: never the same score (no ties to argue over), not one seen lately, from another
 * country when possible, and a gap of 2 to 25 points when there is one, so it is neither a coin toss nor too easy.
 */
export function pickNextCard(pool: HLCard[], current: HLCard | null, recentIds: string[]): HLCard | null {
  if (!pool.length) return null;
  const recent = new Set(recentIds);
  const fresh = pool.filter((c) => !recent.has(c.hotel.id) && c.hotel.id !== current?.hotel.id);
  const base = fresh.length ? fresh : pool.filter((c) => c.hotel.id !== current?.hotel.id);
  if (!current) return shuffle(base)[0] ?? null;
  const differ = base.filter((c) => c.score !== current.score);
  if (!differ.length) return null;
  const tiers: ((c: HLCard) => boolean)[] = [
    (c) => c.hotel.country !== current.hotel.country && Math.abs(c.score - current.score) >= 2 && Math.abs(c.score - current.score) <= 25,
    (c) => c.hotel.country !== current.hotel.country,
    () => true,
  ];
  for (const ok of tiers) {
    const hits = differ.filter(ok);
    if (hits.length) return shuffle(hits)[0];
  }
  return differ[0];
}

/** "Chao Phraya River, Bangkok" in Thailand → "Bangkok, Thailand". */
export function placeLine(h: Hotel): string {
  const last = (h.location || '').split(/[,/]/).map((x) => x.trim()).filter(Boolean).pop() || '';
  const country = (h.country || '').trim();
  if (!last || last.toLowerCase() === country.toLowerCase()) return country;
  return country ? `${last}, ${country}` : last;
}
