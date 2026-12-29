/**
 * Builds the app's hotel list from the raw StayOdds tables. Pure (no React Native imports), so the
 * same code runs on the phone and in scripts/snapshot-data.mjs, which prepares the bundled copy
 * at build time; the phone then has nothing to work out on first launch.
 */
import { hotelForFilm } from './filmMatch';
import { BRAND } from './brand';
import { PLACEHOLDER_IDS } from './placeholders';
import type { AffiliateDeal, Hotel, VideoItem } from './types';
import { saysNothing } from './plainFacts';

// Oliver 17 Dec 2026: "Can we add a Westin logo? And not just Marriott". When a hotel's brand is only the Marriott
// Bonvoy programme but its own name says which Marriott brand it is, use that brand (and its logo). The website build
// does the same (scripts/build_stayodds_site.py _fix_marriott_brands), so this only matters until the data catches up.
const MARRIOTT_SUB_BRANDS: [RegExp, string][] = [
  [/\bjw marriott\b/, 'JW Marriott'],
  [/\britz-carlton reserve\b/, 'Ritz-Carlton Reserve'],
  [/\britz-carlton\b/, 'The Ritz-Carlton'],
  [/\bst\.? regis\b/, 'St. Regis'],
  [/\bedition\b/, 'EDITION'],
  [/\bluxury collection\b/, 'The Luxury Collection'],
  [/\bw (hotel|resort|retreat)|^w [a-z]/, 'W Hotels'],
  [/\belement by westin\b/, 'Element by Westin'],
  [/\bwestin\b/, 'Westin'],
  [/\bfour points\b/, 'Four Points by Sheraton'],
  [/\bsheraton\b/, 'Sheraton'],
  [/\ble m[eé]ridien\b/, 'Le Méridien'],
  [/\brenaissance\b/, 'Renaissance'],
  [/\baloft\b/, 'Aloft Hotels'],
  [/\bcourtyard\b/, 'Courtyard by Marriott'],
];
export function marriottSubBrand(name: string, brand: string): string {
  if (!['', 'marriott bonvoy', 'marriott', 'marriott international'].includes(brand.trim().toLowerCase())) return brand;
  if (!brand.trim()) return brand;
  const n = name.trim().toLowerCase();
  for (const [re, sub] of MARRIOTT_SUB_BRANDS) if (re.test(n)) return sub;
  return brand;
}

const LIVE_BASE_URL = BRAND.liveApiBaseUrl;


const MACRO_REGIONS = ['Europe', 'Asia', 'Maldives & Indian Ocean', 'Australia & Pacific', 'Americas', 'Caribbean & Mexico', 'Middle East', 'Africa'];
const COUNTRY_REGION: Record<string, string> = {
  Thailand: 'Asia', Indonesia: 'Asia', 'Sri Lanka': 'Asia', Kenya: 'Africa', 'United States': 'Americas', USA: 'Americas',
  'Saint Barthélemy': 'Caribbean & Mexico', 'Costa Rica': 'Americas', Belize: 'Americas',
};
/** Keep every hotel in one of the 8 map regions so a stray value never becomes its own one-hotel chip. */
function canonRegion(country: string, region: string): string {
  if (MACRO_REGIONS.includes(region)) return region;
  if (COUNTRY_REGION[country]) return COUNTRY_REGION[country];
  const r = region.toLowerCase();
  if (r.includes('maldives') || r.includes('indian ocean')) return 'Maldives & Indian Ocean';
  if (r.includes('caribbean') || r.includes('mexico')) return 'Caribbean & Mexico';
  if (r.includes('australia') || r.includes('pacific')) return 'Australia & Pacific';
  if (r.includes('europe')) return 'Europe';
  if (r.includes('middle east')) return 'Middle East';
  if (r.includes('africa')) return 'Africa';
  if (r.includes('america')) return 'Americas';
  return region ? 'Asia' : 'Global';
}

export function resolveHotelThumbnail(id: string, rawHero?: string | null): string {
  const hero = String(rawHero || '').trim();
  const isBlocked =
    !hero ||
    hero.includes('www.fourseasons.com') ||
    hero.includes('www.lungarnocollection.com') ||
    hero.endsWith('/logo.jpg');
  const ownPlaceholder = PLACEHOLDER_IDS.has(id)
    ? `${LIVE_BASE_URL}/assets/placeholders/${id}.webp?v=169`
    : `${LIVE_BASE_URL}/assets/placeholders/default-stayodds.webp?v=169&h=${id}`;
  const missingPlaceholder = /\/assets\/placeholders\/([^/?]+)\.webp/.exec(hero);
  if (missingPlaceholder && !PLACEHOLDER_IDS.has(missingPlaceholder[1])) return ownPlaceholder;
  if (!isBlocked && /^https?:\/\//i.test(hero)) {
    const hdHero = hero.includes('bstatic.com') ? hero.replace(/\/max\d+(?:x\d+)?\//, '/max1280x900/') : hero;
    return hdHero.includes('uncharteditinerary.com/assets/') && !hdHero.includes('?') ? `${hdHero}?v=169` : hdHero;
  }
  if (!isBlocked && hero.startsWith('assets/')) return `${LIVE_BASE_URL}/${hero}?v=169`;
  return ownPlaceholder;
}

function photoCreditFrom(src: unknown, thumb: string): { text: string; url: string } | null {
  if (typeof src !== 'string' || !src.startsWith('wikimedia|') || !/^https?:/i.test(thumb)) return null;
  const [, lic = '', artist = '', page = ''] = src.split('|');
  const text = `Photo: ${artist.trim() || 'Wikimedia Commons'}${lic.trim() ? `, ${lic.trim()}` : ''} via Wikimedia Commons`;
  return { text, url: page.trim() };
}

export type SavedRating = { r: number; n?: number | null; d?: string | null; u?: string | null };
/** Extra review sites found in the browser: [source, score, scale, reviews, url, critic(1/0), byline, checked]. */
export type ExtraRow = [string, number | null, number | null, number | null, string, number, string | null, string | null];

type GuestPart = { name: string; rating: number; scale: number; normalized100: number; reviewCount: number | null; verifiedAt?: string; url?: string };

/** Booking.com / Expedia / Hotels.com guest scores from extra-sources.json (20+ reviews only), like the website. */
function extraGuestParts(rows?: ExtraRow[]): GuestPart[] {
  const out: GuestPart[] = [];
  (rows || []).forEach(([source, score, scale, reviews, url, critic, , checked]) => {
    if (critic || score == null || !scale) return;
    const n = Number(reviews || 0);
    if (n < 20) return;
    out.push({ name: String(source || 'Guest reviews'), rating: Number(score), scale: Number(scale),
      normalized100: pyRound((Number(score) / Number(scale)) * 100), reviewCount: n, verifiedAt: checked || undefined, url });
  });
  return out;
}

/** Critic reviews from extra-sources.json: a published score (e.g. Telegraph 8/10) counts; others are listed only. */
function extraCritics(rows?: ExtraRow[]): { sourceName: string; sourceUrl: string; rawScore: string; normalized100: number | null; takeaway: string }[] {
  return (rows || [])
    .filter((r) => r[5] && /^http/.test(String(r[4] || '')))
    .map(([source, score, scale, , url, , byline]) => {
      const has = score != null && !!scale;
      return {
        sourceName: String(source || 'Critic'),
        sourceUrl: url,
        rawScore: has ? `${Number(score)}/${Number(scale)}` : 'Editorial Review',
        normalized100: has ? pyRound((Number(score) / Number(scale)) * 100) : null,
        takeaway: `${source} review${byline ? ` by ${byline}` : ''}.`,
      };
    });
}

const hostOf = (u?: string) => {
  const m = String(u || '').match(/^https?:\/\/([^/]+)/i);
  return m ? m[1].replace(/^www\./, '').toLowerCase() : '';
};

/**
 * One guest score from every real guest rating, weighted by review count: exactly the website's
 * combined_guest_score(). Booking guests out of 10; Tripadvisor and Google (saved copies) out of 5.
 */
// Same as the website's scripts/site_weights.py (Oliver 11 Dec 2026): guest ratings are averaged by review count, but no
// one site may count for more than 40% (half, with two sites), and a site is never trimmed below 1,000 reviews' worth.
// Stops two sites that give almost every hotel top marks (Trip.com and Tripadvisor China, same group since 2019) from
// outvoting Google and verified booking guests.
const SITE_CAP = 0.4;
const SITE_FLOOR = 1000;
export function cappedWeights(counts: number[]): number[] {
  const pos = counts.filter((c) => c > 0);
  if (pos.length < 2) return counts.map((c) => (c > 0 ? c : 0));
  const cap = Math.max(SITE_CAP, 1 / pos.length);
  const w = [...pos].sort((a, b) => a - b);
  let t = w[w.length - 1];
  for (let k = 0; k < w.length; k++) {
    const rest = w.length - k;
    if (cap * rest >= 1) continue;
    const small = w.slice(0, k).reduce((a, b) => a + b, 0);
    const tTry = (cap * small) / (1 - cap * rest);
    if ((k === 0 || w[k - 1] <= tTry) && w[k] >= tTry) {
      t = tTry;
      break;
    }
  }
  t = Math.max(t, SITE_FLOOR);
  return counts.map((c) => (c > 0 ? Math.min(c, t) : 0));
}

function combineGuestScores(gs?: Record<string, any> | null, ta?: SavedRating | null, gg?: SavedRating | null, extra?: GuestPart[]): Hotel['verifiedGuest'] {
  const parts: GuestPart[] = [];
  if (gs && gs.normalized_100 != null) {
    parts.push({
      name: 'Verified booking guests',
      rating: Number(gs.rating),
      scale: Number(gs.scale || 10),
      normalized100: Math.trunc(Number(gs.normalized_100)),
      reviewCount: gs.review_count != null ? Number(gs.review_count) : null,
      verifiedAt: gs.verified_at || undefined,
    });
  }
  if (ta && ta.r != null && (ta.n || 0) >= 20) {
    parts.push({ name: 'Tripadvisor', rating: Number(ta.r), scale: 5, normalized100: pyRound(Number(ta.r) * 20), reviewCount: Number(ta.n), verifiedAt: ta.d || undefined, url: ta.u || undefined });
  }
  if (gg && gg.r != null && (gg.n || 0) >= 20) {
    parts.push({ name: 'Google', rating: Number(gg.r), scale: 5, normalized100: pyRound(Number(gg.r) * 20), reviewCount: Number(gg.n), verifiedAt: gg.d || undefined });
  }
  (extra || []).forEach((x) => {
    if (!parts.some((p) => p.name.toLowerCase() === x.name.toLowerCase())) parts.push(x);
  });
  if (!parts.length) return null;
  // Tripadvisor with fewer than 20 reviews: listed for information only, never counted (same as the website)
  const listed =
    ta && ta.r != null && (ta.n || 0) > 0 && (ta.n || 0) < 20
      ? [{ name: 'Tripadvisor', rating: Number(ta.r), scale: 5, reviewCount: Number(ta.n), url: ta.u || undefined, counted: false, why: 'under 20 reviews' }]
      : undefined;
  const counts = parts.map((p) => p.reviewCount || 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const w = cappedWeights(counts);
  const wTotal = w.reduce((a, b) => a + b, 0);
  const n100 = total && wTotal
    ? pyRound(parts.reduce((a, p, i) => a + p.normalized100 * w[i], 0) / wTotal)
    : pyRound(parts.reduce((a, p) => a + p.normalized100, 0) / parts.length);
  return {
    licensed: {
      sourceName: parts.length > 1 ? 'Guest Reviews' : parts[0].name,
      rating: pyRound(n100) / 10,
      scale: 10,
      normalized100: n100,
      reviewCount: total || null,
      attribution: parts.map((p) => p.name).join(' + '),
      verifiedAt: parts.map((p) => p.verifiedAt || '').sort().pop() || null,
      sources: parts,
      ...(listed ? { listed } : {}),
    },
  } as Hotel['verifiedGuest'];
}

/** Python's round(): halves go to the even number, so the app and the website round the same way. */
function pyRound(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}

export interface StayOddsPayload {
  hotels: Hotel[];
  visitedCount: number;
  worldCount: number;
  videos: VideoItem[];
  shorts: VideoItem[];
  deals: AffiliateDeal[];
  updatedAt: string;
}

/** The raw tables and site files the directory is built from. Also the shape of the bundled snapshot. */
export interface RawDirectory {
  props: Record<string, any>[];
  facts: Record<string, any>[];
  fhReviews: Record<string, any>[];
  licensedScores: Record<string, any>[];
  awards: Record<string, any>[];
  editorial: Record<string, any>[];
  ytReviews: Record<string, any>[];
  bookingLinks: Record<string, any>[];
  videosRes: { videos?: VideoItem[]; shorts?: VideoItem[] };
  affRes: { curated?: AffiliateDeal[]; fromVideos?: AffiliateDeal[] };
  snapshotAt?: string;
  /** saved Tripadvisor and Google ratings, the same copies stayodds.com uses */
  savedRatings?: { tripadvisor?: Record<string, SavedRating>; google?: Record<string, SavedRating>; extra?: Record<string, ExtraRow[]> };
}

/** Same hotel twice in the database (data/property-corrections.json "merge" on the website): duplicate id -> id we keep.
 *  The duplicate's awards, critic reviews and videos move to the kept hotel (each only once); its guest ratings are the
 *  same reviews as the kept hotel's, so they are dropped rather than counted twice. */
export const MERGED_HOTELS: Record<string, string> = {
  'the-dorchester-dorchester-collection': 'the-dorchester-london',
  'mandarin-oriental-lake-como': 'mandarin-oriental-lago-di-como',
  'the-breakers': 'the-breakers-palm-beach',
  'jackalope-hotel-mornington-peninsula': 'jackalope-hotel-mornington',
  'cavas-wine-lodge': 'awasi-mendoza',
  'jk-place-capri': 'j-k-place-capri',
  'art-paradiso-paradise-city': 'art-paradiso',
  'nyungwe-tea-forest-resort': 'one-and-only-nyungwe-house',
  'primland-auberge-resorts-collection': 'the-lodge-at-primland-auberge-collection',
  'courtyard-danang-han-river': 'courtyard-by-marriott-danang-han-river',
  'domaine-de-murtoli-l-hotel-de-la-ferme': 'domaine-de-murtoli',
  'airelles-gordes-la-bastide': 'la-bastide-de-gordes',
  'airelles-venezia-a-virtuoso-preview-property': 'airelles-palladio-venezia',
  'andaz-vienna-am-belvedere': 'hyatt-regency-vienna',
  'boutique-hotel-puglia-paragon-700-boutique-hotel-spa': 'paragon-700-boutique-hotel-spa',
  'bowie-house-auberge-resorts-collection': 'bowie-house-auberge-collection',
  'shanghai-jianyeli-capella-hotel': 'capella-shanghai-jian-ye-li',
  'chicago-athletic-association-the-unbound-collection': 'chicago-athletic-association',
  'mandarin-oriental-conservatorium-amsterdam': 'conservatorium-hotel',
  'courtyard-bangkok-sukhumvit-20': 'courtyard-by-marriott-bangkok-sukhumvit-20',
  'courtyard-by-marriott-bali-seminyak-resort': 'courtyard-seminyak',
  'courtyard-phuket-patong-beach': 'courtyard-by-marriott-phuket-patong-beach-resort',
  'crown-sydney': 'crown-towers-sydney',
  'so-berlin-das-stue': 'das-stue',
  'delaire-graff-lodges-and-spa': 'delaire-graff-estate',
  'esperanza-auberge-cabo': 'esperanza-auberge-collection',
  'fairfield-bali-kuta-sunset-road': 'fairfield-by-marriott-bali-kuta-sunset-road',
  'four-seasons-resort-koh-samui': 'four-seasons-koh-samui',
  'ham-yard-hotel-firmdale-hotels': 'ham-yard-hotel',
  'hilton-garden-inn-bali-ngurah-rai': 'hilton-garden-inn-bali-ngurah-rai-airport',
  'iniala-harbour-house': 'iniala-valletta',
  'the-st-regis-le-morne-resort-mauritius': 'jw-marriott-mauritius',
  'le-domaine-de-beaulieu': 'le-chateau-de-beaulieu',
  'le-royal-monceau': 'le-royal-monceau-raffles-paris',
  'longueville-manor': 'longueville-manor-hotel-and-restaurant',
  'lumiere-with-inspirato': 'lumiere-by-dunton',
  'lympstone-manor-hotel-restaurant-and-vineyard': 'lympstone-manor',
  'park-hyatt-aviara-resort-golf-club-spa': 'park-hyatt-aviara',
  'the-charles-hotel-a-rocco-forte-hotel': 'rocco-forte-charles-hotel',
  'solage-auberge-resorts-collection': 'solage-auberge-collection',
  'the-beaumont-hotel': 'the-beaumont-mayfair',
  'the-dolli-at-acropolis-a-hotel-to-live': 'the-dolli-at-acropolis',
  'the-leela-palace-bengaluru-garden-city-s-only-modern-palace-hotel': 'the-leela-palace-bengaluru-garden-citys',
  'the-lodge-at-blue-sky-auberge-resorts-collection': 'the-lodge-at-blue-sky-auberge-collection',
  'the-oberoi-vanyavilas-wildlife-resort-ranthambore': 'the-oberoi-vanyavilas',
  'the-stavrand-russian-river-valley': 'the-stavrand',
  'villa-sant-andrea-a-belmond-hotel-taormina-mare': 'villa-santandrea-a-belmond-hotel',
  'courtyard-by-marriott-chiang-mai': 'courtyard-chiang-mai',
};

/** Hotels that have closed for good (website: property-corrections.json "remove"); left out of the app too. */
export const REMOVED_HOTELS = new Set<string>(['hilton-frankfurt-gravenbruch', 'the-opposite-house-beijing', 'soneva-kiri']);

function foldMerged(raw: RawDirectory): RawDirectory {
  const props = raw.props.filter((r) => !MERGED_HOTELS[String(r.id)] && !REMOVED_HOTELS.has(String(r.id)));
  const move = (rows: Record<string, any>[], key: (r: Record<string, any>) => string) => {
    const seen = new Set<string>();
    const out: Record<string, any>[] = [];
    for (const r of rows) {
      const pid = String(r.property_id);
      const row = MERGED_HOTELS[pid] ? { ...r, property_id: MERGED_HOTELS[pid] } : r;
      const k = `${row.property_id}|${key(row)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(row);
    }
    return out;
  };
  return {
    ...raw,
    props,
    awards: move(raw.awards, (r) => `${r.award_body ?? ''}|${r.label ?? ''}|${r.award_year ?? ''}`),
    editorial: move(raw.editorial, (r) => `${r.source_name ?? ''}|${r.source_url ?? ''}`),
    ytReviews: move(raw.ytReviews, (r) => String(r.source_url ?? r.id)),
  };
}

/** Drops merged duplicates from an already-built list (bundled snapshot, saved copy on the phone). */
export function withoutMerged(payload: StayOddsPayload): StayOddsPayload {
  // a saved copy built before 12 Dec 2026 still has "£400–£700/night": read it as "£400 to £700/night"
  if (payload?.hotels?.some((h) => h.priceRange && /[–—]/.test(h.priceRange))) {
    payload = { ...payload, hotels: payload.hotels.map((h) => (h.priceRange && /[–—]/.test(h.priceRange) ? { ...h, priceRange: h.priceRange.replace(/\s*[–—]\s*/g, ' to ') } : h)) };
  }
  // and one with web page code in a critic's line (28 Dec 2026)
  const coded = (h: Hotel) => [...(h.editorialRatings ?? []), ...(h.youtubeReviews ?? [])].some((r) => /&#?\w+;/.test(r.takeaway ?? ''));
  if (payload?.hotels?.some(coded)) {
    const clean = <T extends { takeaway?: string }>(r: T): T => (r.takeaway ? { ...r, takeaway: plainText(r.takeaway) } : r);
    payload = { ...payload, hotels: payload.hotels.map((h) => (coded(h) ? { ...h, editorialRatings: h.editorialRatings?.map(clean), youtubeReviews: h.youtubeReviews?.map(clean) } : h)) };
  }
  if (!payload?.hotels?.some((h) => MERGED_HOTELS[h.id] || REMOVED_HOTELS.has(h.id))) return payload;
  return { ...payload, hotels: payload.hotels.filter((h) => !MERGED_HOTELS[h.id] && !REMOVED_HOTELS.has(h.id)) };
}

/** Web page code left in a sentence ("Aman&#x27;s", seen on Amanpuri 28 Dec 2026) read as the letters it stands for */
export function plainText(v: string): string {
  if (!v.includes('&')) return v;
  const NAMED: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', hellip: '...' };
  return v
    .replace(/&amp;(?=#?\w+;)/g, '&')
    .replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (m, n: string) => {
      const c = /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n);
      return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m;
    })
    .replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m);
}

function takeaway(v: unknown): string {
  const t = plainText(String(v || '')).trim();
  // filler with nothing to say ("Great hotel", "Nice stay.") is left off rather than shown as a takeaway (QA 12 Dec)
  if (/^(an? )?(really |very )?(great|good|nice|lovely|excellent|amazing|fantastic|wonderful|beautiful|perfect)( hotel| stay| place| resort| property| location)?[.!]*$/i.test(t)) return '';
  return t.length < 4 || saysNothing(t) ? '' : t;
}

/**
 * Notes on a hotel we have not stayed at must never read as our own words (Oliver 24 Dec 2026: "Room design feels dated
 * to me" on Vana Belle): first-person wording is taken out, with nobody named in its place.
 */
export function thirdPerson(v: string): string {
  if (!FIRST_PERSON.test(v)) return v;
  // a creator's quote or a video title stays exactly as it was said
  return v.split(/("[^"]*"?|\u201c[^\u201d]*\u201d?)/).map((part, i) => (i % 2 ? part : reword(part))).join('');
}
const FIRST_PERSON = /\b(?:I|I['\u2019](?:m|ve|d|ll)|me|my|mine|myself)\b/;
function reword(v: string): string {
  if (!FIRST_PERSON.test(v)) return v;
  return v
    .replace(/\s+(?:to|for) me\b/g, '')
    .replace(/\b[Ii]n my (?:opinion|view|experience),?\s*/g, '')
    .replace(/\bI (?:found|thought|felt|think|feel|would say)(?: that)?\s+/g, '')
    .replace(/\bI (believe|know|love|like|prefer|recommend)\b/g, 'the reviewer $1s')
    .replace(/\bmy (review|visit)\b/g, 'the $1')
    .replace(/\bI['\u2019]ve\b/g, 'the reviewer has')
    .replace(/\bI['\u2019]m\b/g, 'the reviewer is')
    .replace(/\bI['\u2019](?:d|ll)\b/g, 'the reviewer would')
    .replace(/\bI\b/g, 'the reviewer')
    .replace(/\b(?:me|myself)\b/g, 'the reviewer')
    .replace(/\b(?:my|mine)\b/g, "the reviewer's")
    .replace(/(^|[.:\u2022]\s+)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
}

/** Turns the raw tables into the app's hotel list. Pure and fast: also used for the bundled snapshot. */
export function buildPayload(rawIn: RawDirectory): StayOddsPayload {
  const raw = foldMerged(rawIn);
  const { props, facts, fhReviews, licensedScores, awards, editorial, ytReviews, bookingLinks, videosRes, affRes } = raw;

  const factMap = new Map(facts.map((r) => [String(r.property_id), r]));
  const fhMap = new Map(fhReviews.map((r) => [String(r.property_id), r]));
  // A guest rating needs at least 20 reviews; thinner ones are left off. A hotel can have several
  // (booking-platform guests out of 10, Tripadvisor out of 5): they are combined below, weighted by review count.
  // Same rule as stayodds.com (build_stayodds_site.py): Tripadvisor and Google come from the saved
  // rating files, not the database rows; one booking-guest row per hotel, with 20+ reviews.
  const guestMap = new Map<string, Record<string, any>>();
  licensedScores
    .filter((r) => r.partner_source !== 'tripadvisor' && r.partner_source !== 'google')
    .filter((r) => (r.review_count != null ? Number(r.review_count) >= 20 : r.partner_source !== 'nuitee_connect'))
    .forEach((r) => guestMap.set(String(r.property_id), r));
  const savedTa = raw.savedRatings?.tripadvisor || {};
  const savedGoogle = raw.savedRatings?.google || {};
  const savedExtra = raw.savedRatings?.extra || {};

  const awardsMap = new Map<string, any[]>();
  awards.forEach((r) => {
    const k = String(r.property_id);
    awardsMap.set(k, [
      ...(awardsMap.get(k) || []),
      {
        awardBody: r.award_body,
        label: r.label,
        year: r.award_year,
        normalized100: r.normalized_100,
        sourceUrl: r.source_url,
      },
    ]);
  });

  const edMap = new Map<string, any[]>();
  editorial.forEach((r) => {
    const k = String(r.property_id);
    edMap.set(k, [
      ...(edMap.get(k) || []),
      {
        sourceName: r.source_name,
        sourceUrl: r.source_url,
        rawScore: r.raw_score,
        normalized100: r.normalized_100,
        takeaway: r.takeaway ? thirdPerson(plainText(String(r.takeaway))) : r.takeaway,
      },
    ]);
  });

  const ytMap = new Map<string, any[]>();
  ytReviews.forEach((r) => {
    const k = String(r.property_id);
    ytMap.set(k, [
      ...(ytMap.get(k) || []),
      {
        creatorName: r.creator_name,
        sourceUrl: r.source_url,
        sentiment: r.sentiment,
        takeaway: r.takeaway ? thirdPerson(plainText(String(r.takeaway))) : r.takeaway,
      },
    ]);
  });

  const bkMap = new Map<string, any[]>();
  bookingLinks.forEach((r) => {
    const k = String(r.property_id);
    bkMap.set(k, [
      ...(bkMap.get(k) || []),
      {
        channelType: r.channel_type,
        partnerName: r.partner_name,
        url: r.url,
        mobileAllowed: Boolean(r.mobile_allowed),
        perksSummary: r.perks_summary,
        priority: r.priority,
      },
    ]);
  });

  const hotels: Hotel[] = props.map((p) => {
    const id = String(p.id);
    const f = factMap.get(id) || {};
    const fh = fhMap.get(id);
    const gs = guestMap.get(id);
    const links = (bkMap.get(id) || []).sort((a, b) => (a.priority || 1) - (b.priority || 1));
    // Mobile Booking Compliance: prefer mobileAllowed link (StayOdds SEO web page or VIP/mobile-approved partner)
    const mobileBooking =
      links.find((l) => l.mobileAllowed)?.url || `${LIVE_BASE_URL}/stayodds/${id}/`;

    const rated = Boolean(fh && fh.overall_score != null);
    return {
      id,
      name: String(p.name || ''),
      location: String(p.city || ''),
      country: String(p.country || ''),
      region: canonRegion(String(p.country || ''), String(p.region || '')),
      lat: Number(p.lat || 0),
      lng: Number(p.lng || 0),
      brand: marriottSubBrand(String(p.name || ''), String(p.brand || '')),
      // 'from £400 to £700/night', not an en dash (UI text rule; QA 12 Dec 2026)
      priceRange: p.price_tier ? String(p.price_tier).replace(/\s*[–—]\s*/g, ' to ') : undefined,
      reviewedDate: fh?.reviewed_date || undefined,
      videoId: fh?.youtube_video_id || undefined,
      inLiveFeed: Boolean(fh?.in_live_feed),
      visitedByUs: Boolean(p.visited_by_founder),
      coverageType: fh?.coverage_type || 'Global Directory',
      tier: p.tier || 'global_directory',
      googlePlaceId: p.google_place_id || null,
      nuiteeHotelId: p.nuitee_hotel_id || null,
      thumbnail: resolveHotelThumbnail(id, p.hero_image_url),
      photoCredit: photoCreditFrom(p.image_license_source, resolveHotelThumbnail(id, p.hero_image_url)),
      scores: rated && fh
        ? {
            rooms: fh.rooms_score != null ? Number(fh.rooms_score) : null,
            grounds: fh.grounds_score != null ? Number(fh.grounds_score) : null,
            food: fh.food_score != null ? Number(fh.food_score) : null,
            service: fh.service_score != null ? Number(fh.service_score) : null,
            value: fh.value_score != null ? Number(fh.value_score) : null,
          }
        : null,
      overall: rated && fh ? Number(fh.overall_score) : null,
      verdict: String(fh?.verdict || ''),
      whereWeDiffer: String(fh?.where_we_differ || ''),
      // junk left by a bad write (Ritz-Carlton Fari had just "E" and "A") shows nothing rather than a stray letter
      standout: fh ? takeaway(f.standout) : thirdPerson(takeaway(f.standout)),
      watchOut: fh ? takeaway(f.watch_out) : thirdPerson(takeaway(f.watch_out)),
      keyFacts: {
        poolHeating: f.pool_heating || undefined,
        beachOrReef: f.beach_or_reef || undefined,
        renovationYear: f.renovation_year || null,
        transferLogistics: f.transfer_logistics || undefined,
      },
      propertyStatus:
        f.operating_status || f.renovations_extensions || f.nearby_construction
          ? {
              operatingStatus: f.operating_status || undefined,
              renovationsExtensions: f.renovations_extensions ? thirdPerson(String(f.renovations_extensions)) : undefined,
              nearbyConstruction: f.nearby_construction || undefined,
              sourceUrl: f.status_source_url || undefined,
              sourceNote: f.status_source_note || undefined,
              verifiedAt: f.status_verified_at || undefined,
            }
          : null,
      redFlags: Array.isArray(f.red_flag_tags) ? f.red_flag_tags : [],
      bookingUrl: mobileBooking,
      bookingLinks: links,
      shorts: Array.isArray(fh?.shorts) ? fh.shorts : [],
      verifiedGuest: combineGuestScores(gs, savedTa[id], savedGoogle[id], extraGuestParts(savedExtra[id])),
      editorialRatings: [
        ...(edMap.get(id) || []),
        ...extraCritics(savedExtra[id]).filter(
          (c) => !(edMap.get(id) || []).some((e) => hostOf(e.sourceUrl) === hostOf(c.sourceUrl))
        ),
      ],
      youtubeReviews: ytMap.get(id) || [],
      officialAwards: awardsMap.get(id) || [],
    };
  });

  // our own hotels whose review row has no video id get their film from the channel list by title (Reykjavik EDITION, 22 Dec)
  for (const v of videosRes.videos || []) {
    const h = hotelForFilm(v, hotels.filter((x) => !x.videoId));
    if (h && v.id) h.videoId = v.id;
  }
  const visitedCount = hotels.filter((h) => h.visitedByUs).length;
  const payload: StayOddsPayload = {
    hotels,
    visitedCount,
    worldCount: hotels.length - visitedCount,
    videos: videosRes.videos || [],
    shorts: videosRes.shorts || [],
    deals: [...(affRes.curated || []), ...(affRes.fromVideos || [])],
    updatedAt: raw.snapshotAt || new Date().toISOString(),
  };
  return payload;
}
