import { keepSavedList } from './dataRefresh';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { affiliateUrl } from './affiliate';
import savedTripadvisor from '../assets/data/tripadvisor.json';
import savedGoogle from '../assets/data/google-ratings.json';
import savedExtra from '../assets/data/extra-sources.json';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { readBig, writeBig } from './bigStore';
import { BRAND } from './brand';
import { buildPayload, withoutMerged, type RawDirectory, type SavedRating, type ExtraRow, type StayOddsPayload } from './payload';
import type { AffiliateDeal, Hotel, VideoItem } from './types';

export { buildPayload, type RawDirectory, type StayOddsPayload } from './payload';

export const LIVE_BASE_URL = BRAND.liveApiBaseUrl;

/** Saved Tripadvisor and Google ratings: the same copies stayodds.com scores with, so the scores match */
function withSavedRatings(raw: RawDirectory): RawDirectory {
  return {
    ...raw,
    savedRatings: {
      tripadvisor: (savedTripadvisor as { hotels: Record<string, SavedRating> }).hotels,
      google: (savedGoogle as { hotels: Record<string, SavedRating> }).hotels,
      extra: (savedExtra as unknown as { hotels: Record<string, ExtraRow[]> }).hotels,
    },
  };
}
const CACHE_KEY = 'stayodds_supabase_cache_v29';



export interface LiveGoogleRating {
  status: 'ok' | 'cap_reached' | 'unavailable';
  placeId: string;
  rating: number | null;
  scale: number;
  normalized100: number | null;
  reviewCount: number | null;
  googleMapsUri?: string | null;
  attribution: string;
  policyNotice?: string;
  fetchedAt: string;
}

async function sbSelect<T>(table: string, select = '*'): Promise<T[]> {
  const pageSize = 1000;
  const all: T[] = [];
  for (let offset = 0; offset < 50000; offset += pageSize) {
    const url = `${BRAND.supabaseUrl}/rest/v1/${table}?select=${encodeURIComponent(select)}&limit=${pageSize}&offset=${offset}`;
    const res = await fetch(url, {
      headers: {
        apikey: BRAND.supabasePublishableKey,
        Authorization: `Bearer ${BRAND.supabasePublishableKey}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error(`Supabase ${table} HTTP ${res.status}`);
    const page = (await res.json()) as T[];
    all.push(...page);
    if (page.length < pageSize) break;
  }
  return all;
}

async function fetchLiveJson<T>(path: string): Promise<T> {
  const res = await fetch(`${LIVE_BASE_URL}${path}?v=${Date.now()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return (await res.json()) as T;
}

const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours: data changes at most a few times a day; cached copy shows instantly

interface CachedEnvelope {
  /** when the copy was last known to be up to date */
  cachedAt: number;
  /** when the whole list was last downloaded, and which version of it (data-version.json) */
  fullAt?: number;
  v?: string;
  data: StayOddsPayload;
}

/** the version of the hotel list on the website now, or null when it can't be reached */
async function siteVersion(): Promise<string | null> {
  return fetchLiveJson<{ v?: string }>('/data/data-version.json').then((j) => j?.v || null, () => null);
}

let inFlightDirectoryFetch: Promise<StayOddsPayload> | null = null;

function parseCachedPayload(raw: string | null): { data: StayOddsPayload; isFresh: boolean; ageMs?: number } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    // Support both new { cachedAt, data } envelope and legacy raw StayOddsPayload
    const data: StayOddsPayload | null =
      parsed.data && Array.isArray(parsed.data.hotels)
        ? (parsed.data as StayOddsPayload)
        : Array.isArray(parsed.hotels)
        ? (parsed as StayOddsPayload)
        : null;

    if (!data || !Array.isArray(data.hotels) || data.hotels.length === 0) return null;

    const cachedAt =
      typeof parsed.cachedAt === 'number'
        ? parsed.cachedAt
        : data.updatedAt
        ? Date.parse(data.updatedAt)
        : 0;
    const ageMs = Number.isFinite(cachedAt) && cachedAt > 0 ? Date.now() - cachedAt : Infinity;
    return { data: withoutMerged(data), isFresh: ageMs >= 0 && ageMs < CACHE_TTL_MS, ageMs };
  } catch {
    return null;
  }
}

export async function loadCachedDataWithMeta(): Promise<{ data: StayOddsPayload; isFresh: boolean; ageMs?: number } | null> {
  try {
    const raw = await readBig(CACHE_KEY);
    return parseCachedPayload(raw);
  } catch {
    return null;
  }
}

export async function loadCachedData(): Promise<StayOddsPayload | null> {
  const cached = await loadCachedDataWithMeta();
  return cached ? cached.data : null;
}

/**
 * Fetches live luxury hotel directory directly from Supabase Postgres (public RLS read),
 * paired with live-synced YouTube episodes & Google Sheet deals.
 * Uses a 60-minute client cache and in-flight deduplication to minimize Supabase egress
 * while failing gracefully to live Supabase queries if storage is unavailable.
 */
const backgroundRefreshListeners = new Set<(d: StayOddsPayload) => void>();
const DATA_VERSION_KEY = 'stayodds_data_version_v1';
let lastVersionCheck = 0;

/**
 * Bandwidth-light freshness: a few-byte file on the website says when the hotel data really changed
 * (new pins, photos, scores). Only then is the full directory downloaded again; otherwise the saved copy stays.
 */
async function refreshIfDataChanged(current?: StayOddsPayload, every = 30 * 60 * 1000): Promise<void> {
  if (Date.now() - lastVersionCheck < every) return;
  lastVersionCheck = Date.now();
  try {
    const v = await siteVersion();
    if (!v) return;
    const seen = await AsyncStorage.getItem(DATA_VERSION_KEY);
    if (seen === v) return;
    if (inFlightDirectoryFetch) return;
    inFlightDirectoryFetch = fetchStayOddsDataFromNetwork()
      .catch((e) => {
        if (current) return current;
        throw e;
      })
      .finally(() => {
        inFlightDirectoryFetch = null;
      });
    const fresh = await inFlightDirectoryFetch;
    if (fresh && fresh !== current && fresh.hotels?.length) {
      await AsyncStorage.setItem(DATA_VERSION_KEY, v);
      backgroundRefreshListeners.forEach((l) => l(fresh));
    }
  } catch {
    // keep the saved copy
  }
}
/**
 * Coming back to the app: iOS and Android keep StayOdds open in the background for hours, and the data was only
 * checked at a cold start, so a phone opened before a photo fix kept the old placeholder cards all day (Oliver,
 * 15 Dec 2026, Christmas in Lapland). Same light check as above, at most every 30 minutes.
 */
export function checkForNewerData(): void {
  void refreshIfDataChanged();
}
/** A hotel this phone doesn't know: it may have been added since, so look now, not at the next half hour (94 new ones, 1 Jan 2027). */
export function lookForNewHotels(): void {
  void refreshIfDataChanged(undefined, 60 * 1000);
}
/** Called when a quiet background refresh brings newer data (so open screens update without a restart). */
export function onBackgroundRefresh(l: (d: StayOddsPayload) => void): () => void {
  backgroundRefreshListeners.add(l);
  return () => backgroundRefreshListeners.delete(l);
}

export async function fetchStayOddsData(options?: { forceRefresh?: boolean }): Promise<StayOddsPayload> {
  const forceRefresh = Boolean(options?.forceRefresh);

  if (!forceRefresh) {
    const cached = await loadCachedDataWithMeta();
    if (cached && cached.isFresh && cached.data.hotels.length > 0) {
      // show the saved copy straight away; if it's over an hour old, quietly fetch fixes (photos, pins, scores)
      // so they show next time the screen reads the data, without waiting the full cache lifetime
      if ((cached.ageMs ?? 0) > 30 * 60 * 1000 && !inFlightDirectoryFetch) void refreshIfDataChanged(cached.data);
      return cached.data;
    }
  }

  if (inFlightDirectoryFetch) {
    return inFlightDirectoryFetch;
  }

  inFlightDirectoryFetch = (forceRefresh ? fetchStayOddsDataFromNetwork() : savedListIfUnchanged().then((kept) => kept ?? fetchStayOddsDataFromNetwork())).finally(() => {
    inFlightDirectoryFetch = null;
  });
  return inFlightDirectoryFetch;
}


/** The website's photo for each hotel (card photos, the hotel's own gallery, official photos) beats the database's first photo. */
async function withSitePhotos(payload: StayOddsPayload): Promise<StayOddsPayload> {
  try {
    const res = await fetchLiveJson<{ photos?: Record<string, string>; galleries?: Record<string, string[]> }>('/data/app-photos.json');
    const photos = res?.photos || {};
    const galleries = res?.galleries || {};
    for (const h of payload.hotels as Array<{ id: string; thumbnail?: string; gallery?: string[] }>) {
      const p = photos[h.id];
      if (p && /^https?:\/\//.test(p) && !p.includes('/placeholders/')) h.thumbnail = p;
      if (galleries[h.id]?.length) h.gallery = galleries[h.id];
    }
  } catch {
    // keep the database photos
  }
  return payload;
}

/**
 * Same live-price rules as stayodds.com (data/live-rate-coverage.json): hotels sold only on their own website (Aman,
 * for example) or with a LiteAPI match we can't trust get no live-price lookup, and book on the official site. Without
 * this the trip planner kept saying "Tap for live prices" for hotels that can never return one (Oliver, 5 Dec).
 */
async function withLiveRatePolicy(payload: StayOddsPayload): Promise<StayOddsPayload> {
  try {
    const pol = await fetchLiveJson<{ officialSites?: Record<string, { partner?: string; url?: string }>; blockLiveRates?: Record<string, string>; verifiedLiveRates?: string[] }>(
      '/data/live-rate-coverage.json'
    );
    const verified = new Set(pol.verifiedLiveRates || []);
    const official = pol.officialSites || {};
    const blocked = new Set([...Object.keys(official), ...Object.keys(pol.blockLiveRates || {})].filter((id) => !verified.has(id)));
    for (const h of payload.hotels as Array<{ id: string; nuiteeHotelId?: string | null; bookingUrl: string }>) {
      if (!blocked.has(h.id)) continue;
      h.nuiteeHotelId = null;
      const site = official[h.id];
      if (site?.url) h.bookingUrl = site.url;
    }
  } catch {
    // keep the database values
  }
  return payload;
}

/**
 * The website's hand corrections (data/property-corrections.json) applied in the app too, so a confirmed rename or a
 * closed / merged hotel shows the same everywhere straight away, even while database writes are held (Oliver, 5 Dec).
 */
async function withCorrections(payload: StayOddsPayload): Promise<StayOddsPayload> {
  try {
    const c = await fetchLiveJson<{ properties?: Record<string, { name?: string; nuitee_hotel_id?: string | null }>; merge?: Record<string, string>; remove?: Record<string, string>; no_guest_rating?: Record<string, string> }>(
      '/data/property-corrections.json'
    );
    const props = c.properties || {};
    const gone = new Set([...Object.keys(c.merge || {}), ...Object.keys(c.remove || {})]);
    const hotels = (payload.hotels as Array<{ id: string; name: string; nuiteeHotelId?: string | null }>).filter((h) => !gone.has(h.id));
    // Oliver 6 Dec 2026: umbrella resorts, towers, club levels and villas inside a resort show no guest rating
    const blank = new Set(Object.keys(c.no_guest_rating || {}));
    for (const h of hotels) {
      if (blank.has(h.id)) (h as { verifiedGuest?: unknown }).verifiedGuest = null;
      const f = props[h.id];
      if (!f) continue;
      if (typeof f.name === 'string' && f.name.trim()) h.name = f.name.trim();
      if ('nuitee_hotel_id' in f && !f.nuitee_hotel_id) h.nuiteeHotelId = null;
    }
    return { ...payload, hotels: hotels as unknown as StayOddsPayload['hotels'] };
  } catch {
    return payload;
  }
}

/**
 * The saved copy is over 12 hours old: if the website still has the same version of the hotel list, keep it and fetch
 * only the videos and deals, which change on their own (60 KB instead of 3.4 MB). Null = download the list.
 */
async function savedListIfUnchanged(): Promise<StayOddsPayload | null> {
  try {
    const raw = await readBig(CACHE_KEY);
    const saved = parseCachedPayload(raw);
    if (!raw || !saved) return null;
    const { fullAt, v } = JSON.parse(raw) as CachedEnvelope;
    if (!v || !keepSavedList({ savedVersion: v, siteVersion: await siteVersion(), fullAt, now: Date.now() })) return null;
    const [videosRes, affRes] = await fetchVideosAndDeals();
    const data: StayOddsPayload = {
      ...saved.data,
      ...(videosRes.videos?.length ? { videos: videosRes.videos, shorts: videosRes.shorts || [] } : null),
      ...(affRes.curated || affRes.fromVideos ? { deals: [...(affRes.curated || []), ...(affRes.fromVideos || [])] } : null),
    };
    const envelope: CachedEnvelope = { cachedAt: Date.now(), fullAt, v, data };
    void writeBig(CACHE_KEY, JSON.stringify(envelope));
    return data;
  } catch {
    return null;
  }
}

async function fetchStayOddsDataFromNetwork(): Promise<StayOddsPayload> {
  // the version first: if the site publishes while the list is on its way, the next check fetches it again
  const v = await siteVersion();
  const payload = await withCorrections(await withLiveRatePolicy(await withSitePhotos(buildPayload(withSavedRatings(await fetchRawDirectory())))));
  // Never cache empty or failed responses
  if (payload.hotels.length > 0) {
    const envelope: CachedEnvelope = { cachedAt: Date.now(), fullAt: Date.now(), v: v ?? undefined, data: payload };
    writeBig(CACHE_KEY, JSON.stringify(envelope));
    // the half-hourly check knows this version is already here, so it is not downloaded twice
    if (v) AsyncStorage.setItem(DATA_VERSION_KEY, v).catch(() => {});
  }
  return payload;
}

type Row = Record<string, any>;
type AppTables = {
  properties?: Row[]; property_facts?: Row[]; first_hand_reviews?: Row[]; licensed_guest_scores?: Row[];
  official_awards?: Row[]; editorial_ratings?: Row[]; youtube_reviews?: Row[]; booking_links?: Row[];
};

/**
 * The hotel tables, read from the website (data/app-tables.json on GitHub Pages, free) instead of Supabase, so
 * people using the app cost no Supabase egress (Oliver, 6 Dec 2026). Same rows the app used to fetch from Supabase;
 * Supabase is only asked if the website copy can't be reached.
 */
async function fetchTables(): Promise<Row[][]> {
  try {
    const t = await fetchLiveJson<AppTables>('/data/app-tables.json');
    if (Array.isArray(t.properties) && t.properties.length > 100) {
      return [t.properties, t.property_facts || [], t.first_hand_reviews || [], t.licensed_guest_scores || [],
        t.official_awards || [], t.editorial_ratings || [], t.youtube_reviews || [], t.booking_links || []];
    }
  } catch {
    // fall back to Supabase below
  }
  return Promise.all([
    sbSelect<Row>('properties'),
    sbSelect<Row>('property_facts').catch(() => []),
    sbSelect<Row>('first_hand_reviews').catch(() => []),
    sbSelect<Row>('licensed_guest_scores').catch(() => []),
    sbSelect<Row>('official_awards').catch(() => []),
    sbSelect<Row>('editorial_ratings').catch(() => []),
    sbSelect<Row>('youtube_reviews').catch(() => []),
    sbSelect<Row>('booking_links').catch(() => []),
  ]);
}

type VideosFile = { videos?: VideoItem[]; shorts?: VideoItem[] };
type DealsFile = { curated?: AffiliateDeal[]; fromVideos?: AffiliateDeal[] };

function fetchVideosAndDeals(): Promise<[VideosFile, DealsFile]> {
  return Promise.all([
    fetchLiveJson<VideosFile>('/data/videos.json').catch((): VideosFile => ({})),
    fetchLiveJson<DealsFile>('/data/affiliates.json').catch((): DealsFile => ({})),
  ]);
}

export async function fetchRawDirectory(): Promise<RawDirectory> {
  const [[props, facts, fhReviews, licensedScores, awards, editorial, ytReviews, bookingLinks], [videosRes, affRes]] =
    await Promise.all([fetchTables(), fetchVideosAndDeals()]);
  return { props, facts, fhReviews, licensedScores, awards, editorial, ytReviews, bookingLinks, videosRes, affRes };
}


let snapshotPayload: StayOddsPayload | null = null;
/**
 * The directory as it was when the app was built (assets/data/snapshot.json, prepared by
 * scripts/snapshot-data.mjs on every EAS build). Used on first launch and offline, so the app
 * never opens to a loading screen. Older raw-table snapshots are still understood.
 */
export function loadBundledSnapshot(): StayOddsPayload | null {
  if (snapshotPayload) return snapshotPayload;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const snap = require('../assets/data/snapshot.json') as Partial<StayOddsPayload> & Partial<RawDirectory>;
    if (Array.isArray(snap?.hotels) && snap.hotels.length) snapshotPayload = withoutMerged(snap as StayOddsPayload);
    else if (Array.isArray(snap?.props) && snap.props.length) snapshotPayload = buildPayload(withSavedRatings(snap as RawDirectory));
    return snapshotPayload;
  } catch {
    return null;
  }
}

const liveGoogleMemoryCache = new Map<string, LiveGoogleRating>();
const liveGoogleInFlight = new Map<string, Promise<LiveGoogleRating | null>>();

/**
 * ToS-compliant on-demand live Google Places rating fetch for Detail screens ONLY.
 * Deduplicated in memory during the active app session; never cached permanently in Postgres or AsyncStorage.
 */
export async function fetchLiveGoogleRating(placeId?: string | null): Promise<LiveGoogleRating | null> {
  if (!placeId) return null;
  const cached = liveGoogleMemoryCache.get(placeId);
  if (cached) return cached;
  const pending = liveGoogleInFlight.get(placeId);
  if (pending) return pending;

  const fallbackMapsUrl = `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
  const req = (async (): Promise<LiveGoogleRating | null> => {
    try {
      const res = await fetch(
        `${BRAND.liveGoogleEdgeUrl}?place_id=${encodeURIComponent(placeId)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) {
        return {
          status: 'unavailable',
          placeId,
          rating: null,
          scale: 5,
          normalized100: null,
          reviewCount: null,
          googleMapsUri: fallbackMapsUrl,
          attribution: 'Google Maps',
          policyNotice: '',
          fetchedAt: new Date().toISOString(),
        };
      }
      const data = await res.json();
      if (data.status !== 'ok' || typeof data.rating !== 'number') {
        return {
          status: data.status === 'cap_reached' ? 'cap_reached' : 'unavailable',
          placeId,
          rating: null,
          scale: 5,
          normalized100: null,
          reviewCount: null,
          googleMapsUri: data.googleMapsUri || fallbackMapsUrl,
          attribution: 'Google Maps',
          policyNotice: '',
          fetchedAt: new Date().toISOString(),
        };
      }
      const okResult: LiveGoogleRating = {
        status: 'ok',
        placeId,
        rating: data.rating,
        scale: 5,
        normalized100: data.normalized100 ?? Math.round(data.rating * 20),
        reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : null,
        googleMapsUri: data.googleMapsUri || fallbackMapsUrl,
        attribution: data.attribution || 'Powered by Google',
        policyNotice: data.policyNotice || 'Reviews are not verified by Google.',
        fetchedAt: data.fetchedAt || new Date().toISOString(),
      };
      liveGoogleMemoryCache.set(placeId, okResult);
      return okResult;
    } catch {
      return {
        status: 'unavailable',
        placeId,
        rating: null,
        scale: 5,
        normalized100: null,
        reviewCount: null,
        googleMapsUri: fallbackMapsUrl,
        attribution: 'Google Maps',
        policyNotice: '',
        fetchedAt: new Date().toISOString(),
      };
    } finally {
      liveGoogleInFlight.delete(placeId);
    }
  })();

  liveGoogleInFlight.set(placeId, req);
  return req;
}

export async function openExternalUrl(url: string) {
  if (!url) return;
  url = affiliateUrl(url); // partner booking sites → Travelpayouts tracked link (same destination page)
  try {
    if (url.includes('youtube.com') || url.includes('youtu.be')) {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
        return;
      }
    }
    await WebBrowser.openBrowserAsync(url, {
      toolbarColor: '#E8501A',
      controlsColor: '#FFFFFF',
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
    });
  } catch {
    Linking.openURL(url).catch(() => {});
  }
}

export function getHotelVideoUrl(h: Hotel): string | null {
  if (!h.videoId) return null;
  if (h.coverageType === 'Short Tour') {
    return `https://www.youtube.com/shorts/${h.videoId}`;
  }
  return `https://www.youtube.com/watch?v=${h.videoId}`;
}
