import type { Hotel } from './types';

/**
 * Which of our logos a StayOdds score wears (Oliver, 28 Dec 2026):
 *  - gold (navy and gold): 98% and up, and the review sites agree
 *  - ours (orange): 95% and up where Oliver stayed and filmed
 *  - goldOurs (gold with an orange ring): 98% and up AND stayed there
 *  - plain: everything else
 *
 * "The review sites agree": at least two sites with 50 or more reviews each, 300 or more in all, and every site with 20 or more
 * gives 95% or more by itself. A review count alone is not enough: some hotels have thousands of perfect scores on one site while the
 * others say 84 to 94. Where Oliver stayed, no such test: their own stay is 70% of the score.
 * Our ranked lists (Top 10, Guest Favourites) are separate: they go by guest score.
 */
export type LogoTier = 'plain' | 'gold' | 'ours' | 'goldOurs';
export const GOLD_FROM = 98;
export const OURS_FROM = 95;
/** Trip.com's score counts, but not as one of the two: its reviews and Tripadvisor's alone gave gold to hotels others rate far lower */
const NOT_ONE_OF_TWO = /trip\.com/i;
const EACH = 50;
const IN_ALL = 300;
const EVERY_SITE = 95;

export function sitesAgree(h: Pick<Hotel, 'verifiedGuest'> | null | undefined): boolean {
  const sites = (h?.verifiedGuest?.licensed?.sources ?? []).filter((x) => (x.reviewCount ?? 0) >= 20);
  return (
    sites.filter((x) => (x.reviewCount ?? 0) >= EACH && !NOT_ONE_OF_TWO.test(x.name)).length >= 2 &&
    sites.reduce((n, x) => n + (x.reviewCount ?? 0), 0) >= IN_ALL &&
    sites.every((x) => x.normalized100 >= EVERY_SITE)
  );
}

export function logoTier(score: number | null | undefined, h: Pick<Hotel, 'verifiedGuest' | 'visitedByUs'> | null | undefined): LogoTier {
  if (score == null || !h) return 'plain';
  if (h.visitedByUs) return score >= GOLD_FROM ? 'goldOurs' : score >= OURS_FROM ? 'ours' : 'plain';
  return score >= GOLD_FROM && sitesAgree(h) ? 'gold' : 'plain';
}

export const TIER_NAME: Record<Exclude<LogoTier, 'plain'>, string> = { gold: 'StayOdds Gold', ours: 'Our pick', goldOurs: 'Gold and our pick' };
