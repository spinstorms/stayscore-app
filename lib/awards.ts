import type { Hotel } from './types';
import { fmtNum, fmtNumEn } from './format';

export type AwardListId = 'w50' | 'tl100' | 'laliste' | 'michelin3' | 'michelin2' | 'michelin1';

export function michelinKeys(h: Hotel): number | null {
  for (const a of h.officialAwards || []) {
    if (/michelin/i.test(`${a.awardBody || ''} ${a.label || ''}`)) {
      const m = String(a.label || '').match(/([123])\s*michelin\s*key/i);
      if (m) return Number(m[1]);
    }
  }
  return null;
}

export function w50Rank(h: Hotel): number | null {
  for (const a of h.officialAwards || []) {
    if (/50\s*best/i.test(a.awardBody || '')) {
      const m = String(a.label || '').match(/No\.\s*(\d+)\s+in the World/i);
      if (m) return Number(m[1]);
    }
  }
  return null;
}

export function tlRank(h: Hotel): number | null {
  for (const a of h.officialAwards || []) {
    if (/travel\s*\+\s*leisure/i.test(a.awardBody || '')) {
      const m = String(a.label || '').match(/No\.\s*(\d+)\s+Hotel in the World/i);
      if (m) return Number(m[1]);
    }
  }
  return null;
}

export function laListeScore(h: Hotel): number | null {
  for (const a of h.officialAwards || []) {
    if (/la\s*liste/i.test(`${a.awardBody || ''} ${a.label || ''}`)) {
      const m = String(a.label || '').match(/(\d+(?:\.\d+)?)\s*\/\s*100/);
      return m ? Number(m[1]) : 0;
    }
  }
  return null;
}

export function guestScore(h: Hotel): number | null {
  const g = h.verifiedGuest?.licensed?.normalized100;
  return typeof g === 'number' ? g : null;
}

export function matchesAwardList(h: Hotel, id: AwardListId): boolean {
  if (id === 'w50') return w50Rank(h) != null;
  if (id === 'tl100') return tlRank(h) != null;
  if (id === 'laliste') return laListeScore(h) != null;
  return michelinKeys(h) === Number(id.slice(-1));
}

/** Hotels on a list, in order: official rank for W50/T+L, published score for LA LISTE, guest score for MICHELIN Keys. */
export function awardList(hotels: Hotel[], id: AwardListId): Hotel[] {
  const rows = hotels.filter((h) => matchesAwardList(h, id));
  if (id === 'w50') return rows.sort((a, b) => (w50Rank(a) ?? 999) - (w50Rank(b) ?? 999));
  if (id === 'tl100') return rows.sort((a, b) => (tlRank(a) ?? 999) - (tlRank(b) ?? 999));
  if (id === 'laliste') {
    return rows.sort(
      (a, b) => (laListeScore(b) ?? -1) - (laListeScore(a) ?? -1) || (guestScore(b) ?? -1) - (guestScore(a) ?? -1) || a.name.localeCompare(b.name)
    );
  }
  return rows.sort((a, b) => (guestScore(b) ?? -1) - (guestScore(a) ?? -1) || a.name.localeCompare(b.name));
}

export const AWARD_LISTS: {
  id: AwardListId;
  short: string;
  title: string;
  officialTotal: number;
  note: (n: number) => string;
  sourceUrl: string;
}[] = [
  {
    id: 'w50',
    short: 'Top 100',
    title: "The World's 50 Best Hotels 2026",
    officialTotal: 100,
    note: (n) => `${n} of 100 ranked hotels, in official order.`,
    sourceUrl: 'https://www.the50.com/hotels/best-in-the-world/',
  },
  {
    id: 'tl100',
    short: 'T+L 100',
    title: "Travel + Leisure World's Best 2026: Top 100",
    officialTotal: 100,
    note: (n) => `${n} of 100 reader-voted hotels, in published order.`,
    sourceUrl: 'https://www.travelandleisure.com/worlds-best-awards-top-100-hotels-in-the-world-11952519',
  },
  {
    id: 'laliste',
    short: 'LA LISTE',
    title: 'LA LISTE Top 1000 Hotels 2026',
    officialTotal: 1477,
    note: (n) => `${n} ranked hotels, ordered by published LA LISTE score.`,
    sourceUrl: 'https://www.laliste.com/hotels/top-1000',
  },
  {
    id: 'michelin3',
    short: '3 Keys',
    title: '2026 MICHELIN Guide: 3 Keys',
    officialTotal: 155,
    note: (n) => keyNote(n, 155, 'three-Key'),
    sourceUrl: 'https://guide.michelin.com/en/article/travel/all-the-key-hotels-in-the-world-michelin-guide',
  },
  {
    id: 'michelin2',
    short: '2 Keys',
    title: '2026 MICHELIN Guide: 2 Keys',
    officialTotal: 657,
    note: (n) => keyNote(n, 657, 'two-Key'),
    sourceUrl: 'https://guide.michelin.com/en/article/travel/all-the-key-hotels-in-the-world-michelin-guide',
  },
  {
    id: 'michelin1',
    short: '1 Key',
    title: '2026 MICHELIN Guide: 1 Key',
    officialTotal: 2017,
    note: (n) => keyNote(n, 2017, 'one-Key'),
    sourceUrl: 'https://guide.michelin.com/en/article/travel/all-the-key-hotels-in-the-world-michelin-guide',
  },
];

export const MICHELIN_EXPLAINER = {
  title: 'What is a MICHELIN Key?',
  body:
    "The Key is the MICHELIN Guide's distinction for hotels, its equivalent of the Star for restaurants. Keys are awarded by MICHELIN inspectors after anonymous stays or visits, and recognise a unique hospitality concept, distinctive character, a warm welcome and a very high level of service.",
  levels: ['One Key: "a very special stay"', 'Two Keys: "an exceptional stay"', 'Three Keys: "an extraordinary stay"'],
  footer: 'The 2026 selection has 155 Three-Key, 657 Two-Key and 2,017 One-Key hotels worldwide.',
  sourceUrl: 'https://guide.michelin.com/us/en/article/travel/one-two-three-michelin-keys-hotels-have-own-distinction-michelin-guide',
};

export const W50_EXPLAINER = {
  title: "How the World's 50 Best Hotels is ranked",
  body:
    "The list is voted by The World's 50 Best Hotels Academy: travel experts in 13 regions, each panel split equally between travel journalists, hoteliers and seasoned luxury travellers, with a 50/50 gender balance. Each member votes for seven hotels in order of preference, must have stayed at every hotel they vote for in the last three years and upload proof of the stay, and cannot vote for hotels they own or have a financial interest in. Voting is confidential and independently adjudicated by Deloitte. Ranks 51–100 are published as the extended list.",
  sourceUrl: 'https://www.the50.com/hotels/best-in-the-world/how-the-voting-works.html',
};

export const TL_EXPLAINER = {
  title: "About the Travel + Leisure World's Best Awards",
  body:
    "The World's Best Awards are voted by Travel + Leisure readers each year. Hotels are rated on their rooms and facilities, location, service, food and overall value. StayOdds shows the published 2026 top 100 hotels in the world in their published order; the photos and scores on StayOdds are our own sources, not T+L's.",
  sourceUrl: 'https://www.travelandleisure.com/worlds-best-awards-top-100-hotels-in-the-world-11952519',
};

export const LALISTE_EXPLAINER = {
  title: 'About LA LISTE',
  body:
    'LA LISTE ranks hotels by combining hundreds of guidebooks and publications with millions of online reviews into one score out of 100. Its 2026 hotel ranking covers the top 1,000 positions, with ties. StayOdds shows each hotel’s published LA LISTE score as an award, linked to its LA LISTE page.',
  sourceUrl: 'https://www.laliste.com/hotels/top-1000',
};

/** Forbes Travel Guide level: 5 = Five-Star, 4 = Four-Star, 3 = Recommended (as on the website). */
export function forbesRank(h: Hotel): number | null {
  let best: number | null = null;
  for (const a of h.officialAwards || []) {
    const txt = `${a.awardBody || ''} ${a.label || ''}`;
    if (/forbes/i.test(txt)) {
      let val = 1;
      if (/five[- ]star/i.test(txt)) val = 5;
      else if (/four[- ]star/i.test(txt)) val = 4;
      else if (/recommended/i.test(txt)) val = 3;
      if (best == null || val > best) best = val;
    }
  }
  return best;
}

export type AwardFilterId = 'keys' | 'stars' | 'w50' | 'tl100' | 'laliste' | 'forbes5';
export type DiningMap = Record<string, { distinction: string }[] | undefined>;

export function hasStarRestaurant(h: Hotel, dining: DiningMap): boolean {
  return (dining[h.id] || []).some((r) => /MICHELIN Star/.test(r.distinction || ''));
}

/** how many stars a hotel's best restaurant has, and that restaurant's name */
export function bestStar(h: Hotel, dining: Record<string, { name?: string; distinction: string }[] | undefined>): { stars: number; name: string } | null {
  let best: { stars: number; name: string } | null = null;
  for (const r of dining[h.id] || []) {
    const n = Number(/^([123]) MICHELIN Star/.exec(r.distinction || '')?.[1] || 0);
    if (n && (!best || n > best.stars)) best = { stars: n, name: r.name || '' };
  }
  return best;
}

/** The world map's multi-select award filters, same ids and wording as stayodds.com/hotels/. */
export const AWARD_FILTERS: { id: AwardFilterId; label: string; test: (h: Hotel, dining: DiningMap) => boolean }[] = [
  { id: 'keys', label: 'MICHELIN Keys', test: (h) => michelinKeys(h) != null },
  { id: 'stars', label: 'MICHELIN-starred restaurant', test: (h, d) => hasStarRestaurant(h, d) },
  { id: 'w50', label: "World's 50 Best", test: (h) => w50Rank(h) != null },
  { id: 'tl100', label: "T+L World's Best 100", test: (h) => tlRank(h) != null },
  { id: 'laliste', label: 'LA LISTE Top 1000', test: (h) => laListeScore(h) != null },
  { id: 'forbes5', label: 'Forbes Five-Star', test: (h) => forbesRank(h) === 5 },
];

export function applyAwardFilters(
  list: Hotel[],
  selected: AwardFilterId[],
  match: 'all' | 'any',
  dining: DiningMap
): Hotel[] {
  const sel = AWARD_FILTERS.filter((f) => selected.includes(f.id));
  if (!sel.length) return list;
  return match === 'any'
    ? list.filter((h) => sel.some((f) => f.test(h, dining)))
    : list.filter((h) => sel.every((f) => f.test(h, dining)));
}

type AwardLike = { awardBody?: string | null; label?: string | null; year?: string | number | null };

/** Which StayOdds award list a hotel's award belongs to (null for one-off awards with no list in the app). */
export function awardListIdOf(a: AwardLike): AwardListId | null {
  const text = `${a.awardBody || ''} ${a.label || ''}`;
  if (/50\s*best/i.test(a.awardBody || '') && /No\.\s*\d+\s+in the World/i.test(a.label || '')) return 'w50';
  if (/travel\s*\+\s*leisure/i.test(a.awardBody || '') && /No\.\s*\d+\s+Hotel in the World/i.test(a.label || '')) return 'tl100';
  if (/la\s*liste/i.test(text)) return 'laliste';
  const k = String(a.label || '').match(/([123])\s*michelin\s*key/i);
  if (k && /michelin/i.test(text)) return `michelin${k[1]}` as AwardListId;
  return null;
}

/**
 * A chip that says which list it is (Oliver 21 Dec: "No. 6 Hotel in the World" didn't say whose list).
 * T+L and World's 50 Best ranks name the list; everything else keeps its own label.
 */
export function awardShortLabel(a: AwardLike): string {
  const label = String(a.label || '').trim();
  const id = awardListIdOf(a);
  const year = String(a.year || '').match(/\d{4}/)?.[0] || label.match(/\((\d{4})\)/)?.[1] || '';
  if (id === 'tl100') {
    const n = label.match(/No\.\s*(\d+)/i)?.[1];
    return `No. ${n} · T+L World's Best${year ? ` ${year}` : ''}`;
  }
  if (id === 'w50') {
    const n = label.match(/No\.\s*(\d+)/i)?.[1];
    return `No. ${n} · World's 50 Best Hotels${year ? ` ${year}` : ''}`;
  }
  return label;
}

/** The in-app page for that list (app/awards.tsx). */
export function awardListHref(id: AwardListId): string {
  return `/awards?list=${id}`;
}

/** "120 of 155 three-Key hotels", or "All 156" once we hold every one (Oliver 22 Dec: it read "156 of 155") */
function keyNote(n: number, total: number, label: string): string {
  return n >= total ? `All ${fmtNum(n)} ${label} hotels, ordered by verified guest score.` : `${n} of ${fmtNumEn(total)} ${label} hotels, ordered by verified guest score.`;
}
