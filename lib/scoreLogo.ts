import type { Hotel } from './types';

/**
 * Our three awards, one clear rule each (Oliver, 28 Dec 2026: "every hotel on there has an award and it's got lots of good reviews. So
 * maybe that should be the gold award. And then the ones that we recommended are ... orange ... anything which is both will get the
 * gold with the orange around it"):
 *  - gold, "StayOdds Gold" (navy and gold): an expert award, 1,000 or more guest reviews on three or more sites, and a StayOdds score
 *    of 97% or more. The Top 10 is the ten best of these.
 *  - ours, "StayOdds Recommended" (orange): we stayed there ourselves and it scores 90% or more. Stayed there = our own full-length film,
 *    or STAYED: a stay whose film is not out yet. A hotel we only have a short clip of does not count (Oliver, 28 Dec 2026)
 *  - goldOurs (gold with an orange ring): both
 *  - plain: everything else
 * An expert award is one given by inspectors or a panel: a MICHELIN Key, Forbes Five-Star or World's 50 Best. La Liste and Travel +
 * Leisure are built from reviews and readers' votes, which the score has already. The same rule as the website
 * (uncharted-itinerary-live/scripts/score_logo.py and build_top_lists.py).
 */
export type LogoTier = 'plain' | 'gold' | 'ours' | 'goldOurs';
export const GOLD_FROM = 97;
export const OURS_FROM = 90;
const STAYED = new Set(['hiliwatu-ubud', 'park-hyatt-maldives', 'cap-karoso-sumba']);
/** our own stay, not only a short clip of the hotel */
export const weStayed = (h: Pick<Hotel, 'visitedByUs' | 'coverageType'> & { id?: string }) => Boolean(h.visitedByUs) && (h.coverageType === 'Full Review' || STAYED.has(h.id ?? ''));
/** a review site counts as one of the three from this many reviews */
const EACH = 100;
const SITES = 3;
const IN_ALL = 1000;

export function enoughReviews(h: Pick<Hotel, 'verifiedGuest'> | null | undefined): boolean {
  const sites = h?.verifiedGuest?.licensed?.sources ?? [];
  return sites.filter((x) => (x.reviewCount ?? 0) >= EACH).length >= SITES && sites.reduce((n, x) => n + (x.reviewCount ?? 0), 0) >= IN_ALL;
}

export function hasExpertAward(h: Pick<Hotel, 'officialAwards'> | null | undefined): boolean {
  return (h?.officialAwards ?? []).some(
    (a) => /^http/.test(a.sourceUrl || '') && (/[123] MICHELIN|Five-Star/.test(a.label || '') || (/No\. \d+ (Hotel )?in the World/.test(a.label || '') && !/travelandleisure/.test(a.sourceUrl)))
  );
}

export function logoTier(score: number | null | undefined, h: Pick<Hotel, 'verifiedGuest' | 'visitedByUs' | 'coverageType' | 'officialAwards' | 'propertyStatus'> & { id?: string } | null | undefined): LogoTier {
  if (score == null || !h) return 'plain';
  // a hotel that has closed keeps its score and no award
  if (/closed/i.test(h.propertyStatus?.operatingStatus || '')) return 'plain';
  const gold = score >= GOLD_FROM && hasExpertAward(h) && enoughReviews(h);
  if (weStayed(h) && score >= OURS_FROM) return gold ? 'goldOurs' : 'ours';
  return gold ? 'gold' : 'plain';
}

export const TIER_NAME: Record<Exclude<LogoTier, 'plain'>, string> = { gold: 'StayOdds Gold', ours: 'StayOdds Recommended', goldOurs: 'Gold and Recommended' };
