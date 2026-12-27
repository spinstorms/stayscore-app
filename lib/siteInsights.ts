import { readBig, writeBig } from './bigStore';

/**
 * Data behind stayodds.com/insights/. The website build computes it from the whole directory and
 * embeds it in the page (`const D = {...};`), so the app reads the same numbers from there rather
 * than recomputing them. Saved on the phone and refreshed at most twice a day.
 */
export const INSIGHTS_PAGE_URL = 'https://stayodds.com/insights/';
export const SITE_URL = 'https://stayodds.com';

export interface RangeStat {
  n: number;
  median: number;
  q1: number;
  q3: number;
  min?: number;
  max?: number;
}
export interface HotelRef {
  id: string;
  name: string;
  g: number;
  rc: number;
}

export interface SiteInsights {
  disappoint: { id: string; name: string; guest: number; reviews: number; rank: number; of: number; group: string; awards: SiteAward[] }[];
  brands: (RangeStat & { brand: string; best: string; worst: string; logo?: string })[];
  tiers: Record<string, RangeStat>;
  scatter: { id: string; n: string; c: number; g: number }[];
  price: (RangeStat & { band: string; top: HotelRef[] })[];
  areas: (RangeStat & { area: string; best: string })[];
  favourites: (HotelRef & { where: string })[];
  ours: (HotelRef & { ours: number; gap: number })[];
  rivals: { km: number; where: string; hi: HotelRef; lo: HotelRef; gap: number }[];
  dining: { starred: RangeStat; keyedNoStar: RangeStat; all: RangeStat } | null;
  water: { brand: string; n: number; free: number; pct: number }[];
  waterCharged: { id: string; name: string; status: string; summary: string }[];
  telOver: (HotelRef & { t: number; gap: number })[];
  telUnder: (HotelRef & { t: number; gap: number })[];
  telN: number;
  value: (HotelRef & { gbp: number; where: string; dates: string[]; /** its cheapest month and what a night usually costs then */ low?: { m: number; gbp: number } })[];
  valueChecked: string;
  /** "updated 26 November 2026" line from the page */
  updated?: string;
  nHotels?: string;
  /** headline numbers for the hero (site build from 3 Dec 2026) */
  stats?: { hotels: number; reviews: number; brands: number; countries: number; top?: number };
  /** site path of a photo / brand logo for every hotel the page names */
  photos?: Record<string, string>;
  hlogos?: Record<string, string>;
  /** the Prices and Weather tabs (site build from 26 Dec 2026) */
  year?: YearInsightsData | null;
}

/** a place, shown with the photo of its best rated hotel */
export interface YearPlace { place: string; country: string; id: string; hotel: string }
/** months are 0 to 11, prices in pounds, temperatures in °C, rain in mm, changes in whole per cent of the usual price */
export interface YearInsightsData {
  nPriced: number;
  swing: (YearPlace & { n: number; gbp: number; lo: number; loP: number; hi: number; hiP: number })[];
  ny: (YearPlace & { x: number })[];
  more: (YearPlace & { p: number })[];
  less: (YearPlace & { p: number })[];
  months: (YearPlace & { t: number; r: number; p: number; ramadan?: 1 })[][];
  sun: (YearPlace & { n: number; high: number[]; rain: number[] })[];
  wet: (YearPlace & { m: number; mm: number; dry: number; dmm: number })[];
  // the rest of the Weather tab (27 Dec 2026); a site copy from before that has none of these
  /** every place: highs, rain and price against its usual price, by month */
  wx?: (YearPlace & {
    h: number[]; r: number[]; p: (number | null)[] | null;
    /** nights, sea, humidity (%), clear daytime sky (%), latitude: only where we have a real record */
    lo?: number[]; sea?: number[]; rh?: number[]; clear?: number[]; lat?: number;
  })[];
  hot?: (YearPlace & { t: number; m: number })[];
  cool?: (YearPlace & { t: number; r: number; p: number })[];
  save?: (YearPlace & { p: number; m: number[]; mm: number })[];
  swaps?: (YearPlace & { m: number; mm: number; to: YearPlace & { mm: number; t: number } })[];
  steady?: (YearPlace & { lo: number; hi: number })[];
  changes?: (YearPlace & { lo: number; hi: number })[];
  // snow, sea, humidity, sky and daylight (27 Dec 2026, later the same day)
  /** days a year with an inch of snow on the ground, deepest snow of a usual winter in cm, Christmas Days with snow in % */
  snow?: (YearPlace & { d: number; top: number; x?: number })[];
  xmas?: (YearPlace & { x: number })[];
  sea?: (YearPlace & { t: number; m: number; lo: number })[];
  swim?: (YearPlace & { t: number; h: number; r: number })[][];
  /** dew point by month in °C: from 21 the air feels sticky */
  sticky?: (YearPlace & { n: number; rh: number; m: number; dp: number[] })[];
  always?: string[];
  dry?: (YearPlace & { rh: number; m: number; t: number })[];
  clear?: (YearPlace & { c: number; m: number; best: number })[];
  fresh?: (YearPlace & { m: number; t: number; lo: number })[];
  /** longest and shortest day in minutes: 1440 is sun all night, 0 is no sunrise */
  light?: (YearPlace & { hi: number; lo: number })[];
}

const STORE_KEY = 'stayodds_site_insights_v1';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
let cache: SiteInsights | null = null;
let inFlight: Promise<SiteInsights | null> | null = null;

export function parseInsightsPage(html: string): SiteInsights | null {
  const m = html.match(/const D\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]) as SiteInsights;
    const up = html.match(/StayOdds insights\s*·\s*updated\s*([^<]+)</);
    if (up) d.updated = up[1].trim();
    const nh = html.match(/What\s+([\d,]+)\s+luxury hotels look like/);
    if (nh) d.nHotels = nh[1];
    return d;
  } catch {
    return null;
  }
}

/** the copy built into the app */
function bundledCopy(): SiteInsights | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const b = require('../assets/data/insights.json') as SiteInsights;
    return b?.brands ? b : null;
  } catch {
    return null;
  }
}
/** a copy from before the Prices and Weather tabs gets the built-in ones, with their photos, until a newer page is in */
function withYear(d: SiteInsights): SiteInsights {
  const b = d.year ? null : bundledCopy();
  return b?.year ? { ...d, year: b.year, photos: { ...b.photos, ...d.photos } } : d;
}

function fetchFresh(): Promise<SiteInsights | null> {
  if (!inFlight) {
    inFlight = fetch(`${INSIGHTS_PAGE_URL}?v=${Date.now()}`, { headers: { Accept: 'text/html' } })
      .then((r) => (r.ok ? r.text() : ''))
      .then((html) => {
        const page = html ? parseInsightsPage(html) : null;
        const d = page && withYear(page);
        if (d) {
          cache = d;
          writeBig(STORE_KEY, JSON.stringify({ savedAt: Date.now(), data: d }));
        }
        return d || cache;
      })
      .catch(() => cache)
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

export async function loadSiteInsights(options?: { force?: boolean }): Promise<SiteInsights | null> {
  if (options?.force) return fetchFresh();
  if (cache) return cache;
  try {
    const raw = await readBig(STORE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { savedAt: number; data: SiteInsights };
      cache = withYear(saved.data);
      if (Date.now() - saved.savedAt > MAX_AGE_MS) fetchFresh();
      return cache;
    }
  } catch {
    // no saved copy
  }
  const bundled = bundledCopy();
  if (bundled) {
    cache = bundled;
    fetchFresh();
    return cache;
  }
  return fetchFresh();
}

/** An award as the website sends it: plain text before 21 Dec 2026, then { t: label, href: its list page }. */
export type SiteAward = string | { t?: string; href?: string } | null | undefined;
/** The award's label, whichever shape the website sent (an object straight into <Text> crashes the screen). */
export function awardText(a: SiteAward): string {
  if (typeof a === 'string') return a;
  return a && typeof a.t === 'string' ? a.t : '';
}
/** The award's list page on stayodds.com, when the website gives one. */
export function awardHref(a: SiteAward): string | null {
  return a && typeof a === 'object' && typeof a.href === 'string' && a.href ? a.href : null;
}

/** Order the website uses for the awards chart. */
export const TIER_ORDER = ['3 MICHELIN Keys', '2 MICHELIN Keys', '1 MICHELIN Key', 'Forbes Five-Star', "World's 50 Best Top 100", 'No major award'];
