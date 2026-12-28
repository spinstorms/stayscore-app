import type { EditorialRating, OfficialAward } from './types';

/**
 * One rule for every award shown (Oliver, 28 Dec 2026: "As long as we have a consistent rule"), the same on the website
 * (scripts/build_stayodds_site.py, one_per_award):
 *  1. an award body has ONE tile: the most exact one (a place or a number of Keys), then the newest
 *  2. the same body listed again as a critic is left out when it gives a score (the award already says it) or opens the same page
 *  3. a written piece of theirs on another page stays, as something to read
 * Only what is shown: the StayOdds score is worked out from the full lists.
 */
export function awardBodyOf(s?: string | null): string | null {
  const x = s || '';
  if (/la ?liste/i.test(x)) return 'laliste';
  if (/forbes travel/i.test(x)) return 'forbes';
  if (/michelin/i.test(x)) return 'michelin';
  if (/50 best/i.test(x)) return 'fifty';
  if (/travel ?(\+|&|and) ?leisure/i.test(x)) return 'tl';
  return null;
}
const page = (u?: string | null) => (u || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '').toLowerCase();
const exact = (a: OfficialAward) => (/no\.\s*\d|[123] michelin key|\d\/100/i.test(a.label || '') ? 1 : 0);
const year = (a: OfficialAward) => Number(String(a.year || a.label || '').match(/20\d\d/)?.[0] || 0);
/** a hotel's restaurant with a star is another award than the hotel's Keys */
const kind = (a: OfficialAward) => { const b = awardBodyOf(a.awardBody); return b === 'michelin' && /star/i.test(a.label || '') ? 'michelin-star' : b; };

export function onePerAward(awards: OfficialAward[]): OfficialAward[] {
  const best = new Map<string, OfficialAward>();
  for (const a of awards) {
    const b = kind(a);
    const had = b ? best.get(b) : undefined;
    if (b && (!had || exact(a) > exact(had) || (exact(a) === exact(had) && year(a) > year(had)))) best.set(b, a);
  }
  return awards.filter((a) => { const b = kind(a); return !b || best.get(b) === a; });
}

export function withoutAwardRepeats(eds: EditorialRating[], awards: OfficialAward[]): EditorialRating[] {
  return eds.filter((e) => {
    const b = awardBodyOf(e.sourceName);
    const same = b ? awards.filter((a) => awardBodyOf(a.awardBody) === b) : [];
    if (!same.length) return true;
    return e.normalized100 == null && !same.some((a) => page(a.sourceUrl) === page(e.sourceUrl));
  });
}
