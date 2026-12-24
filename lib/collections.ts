import { useEffect, useState } from 'react';
import { Dimensions } from 'react-native';
import { readBig, writeBig } from './bigStore';
import { resolveHotelPhotoSource } from './bundledMedia';

/**
 * Hotel collections (overwater villas, safari lodges, ski hotels...) — the same lists as stayodds.com/collections/.
 * The website build decides which hotels belong (from each hotel's own description/location) and orders them by
 * StayOdds score; the app ships a copy and refreshes it from the site at most twice a day. Ids only: the app
 * already has every hotel.
 */
export interface HotelCollection {
  slug: string;
  title: string;
  short: string;
  sub: string;
  ids: string[];
}

const URL = 'https://stayodds.com/data/stayodds-collections.json';
// v2 (6 Dec): phones kept a copy saved before the winter collections (Northern Lights, Christmas markets, winter
// sun) were added, and only refreshed it after 12 hours
const STORE_KEY = 'stayodds_collections_v2';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

let cache: HotelCollection[] | null = null;
let inFlight: Promise<HotelCollection[] | null> | null = null;
const listeners = new Set<(c: HotelCollection[]) => void>();

function publish(c: HotelCollection[]) {
  cache = c;
  listeners.forEach((fn) => fn(c));
}

function bundled(): HotelCollection[] {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const d = require('../assets/data/collections.json') as { collections?: HotelCollection[] };
    return d?.collections ?? [];
  } catch {
    return [];
  }
}

function fetchFresh(): Promise<HotelCollection[] | null> {
  if (!inFlight) {
    inFlight = fetch(`${URL}?v=${Math.floor(Date.now() / 3600000)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { collections?: HotelCollection[] } | null) => {
        const c = d?.collections;
        if (c && c.length) {
          publish(c);
          writeBig(STORE_KEY, JSON.stringify({ savedAt: Date.now(), data: c }));
        }
        return cache;
      })
      .catch(() => cache)
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

export async function loadCollections(): Promise<HotelCollection[]> {
  if (cache) return cache;
  try {
    const raw = await readBig(STORE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { savedAt: number; data: HotelCollection[] };
      if (saved?.data?.length) {
        publish(saved.data);
        if (Date.now() - saved.savedAt > MAX_AGE_MS) fetchFresh();
        return saved.data;
      }
    }
  } catch {
    // no saved copy
  }
  publish(bundled());
  fetchFresh();
  return cache ?? [];
}

/** All collections; starts with the bundled copy so it is never empty, then updates from the site. */
export function useCollections(): HotelCollection[] {
  const [c, setC] = useState<HotelCollection[]>(() => cache ?? bundled());
  useEffect(() => {
    listeners.add(setC);
    loadCollections().then((x) => x.length && setC(x));
    return () => {
      listeners.delete(setC);
    };
  }, []);
  return c;
}


/** Sharp (1500px+, landscape) photos for the big collection cards, picked from each hotel's own gallery and measured
 *  (6 Dec 2026; the bundled card copies are 800px and looked soft on iPad and the Duo). Same list as the website. */
let sharp: Record<string, string> | null = null;
/** True when the hotel has a checked "face" photo (hero-photos.json: the picture chosen as its face, usually outside). */
export function hasHeroPhoto(hotelId: string): boolean {
  sharpPhotoUri(hotelId);
  return Boolean(hero && hero[hotelId]);
}

/** The 1500 px+ official photo we found for a hotel (collection-photos.json), or null. */
export function sharpPhotoUri(hotelId: string, big = false): string | null {
  collectionPhoto(hotelId, null);
  // the full-size original of the hotel's own card photo first (Oliver 14 Dec: Score of the Day picked Park Hyatt
  // Hadahaa's entrance because it was the biggest gallery photo, not the aerial view the card uses)
  if (!hero) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      hero = ((require('../assets/data/hero-photos.json') as { photos?: Record<string, string> }).photos ?? {}) as Record<string, string>;
    } catch {
      hero = {};
    }
  }
  const known = hero[hotelId] ?? sharp?.[hotelId];
  if (known) return known;
  // big screens only (iPad, open foldables): the full-size original of the card photo from the hotel's gallery, for
  // hotels where the gallery's first photo was checked to be the very same picture (scripts/match-gallery-photos.py,
  // 17 Dec 2026). Phones keep the lighter 800 px copy, as these originals are often 3000 px and a few MB each.
  // `big`: a photo drawn right across the screen (Compare, share cards) wants it on phones too (Oliver 24 Dec 2026)
  if (big || bigScreen()) {
    if (!gallerySame) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        gallerySame = ((require('../assets/data/gallery-sharp.json') as { photos?: Record<string, string> }).photos ?? {}) as Record<string, string>;
      } catch {
        gallerySame = {};
      }
    }
    return gallerySame[hotelId] ?? null;
  }
  return null;
}
let hero: Record<string, string> | null = null;
let gallerySame: Record<string, string> | null = null;
function bigScreen(): boolean {
  const { width, height } = Dimensions.get('window');
  return Math.min(width, height) >= 600;
}

export function collectionPhoto(hotelId: string, thumbnail?: string | null) {
  if (!sharp) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sharp = ((require('../assets/data/collection-photos.json') as { photos?: Record<string, string> }).photos ?? {}) as Record<string, string>;
    } catch {
      sharp = {};
    }
  }
  const u = sharp[hotelId];
  return u ? { uri: u } : resolveHotelPhotoSource(hotelId, thumbnail);
}
