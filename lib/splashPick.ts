import { isSaving } from './dataSaving';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CARD_PHOTO_ASSETS } from './bundledMedia';
import { computeStayOdds } from './scoring';
import { sharpPhotoUri } from './collections';
import { Image as ExpoImage } from 'expo-image';
import type { Hotel } from './types';

/**
 * The loading screen's hotel (Oliver 17 Dec 2026, option 3 "Tonight's score": "as long as it updates to a new hotel
 * every time"). Only hotels whose photo ships inside the app, so the picture is there the instant the app opens with no
 * download. Each launch shows the next one in a saved list; the list is refreshed once the hotel data has loaded, ready
 * for the next launch. The very first launch (nothing saved yet) keeps the plain brand screen.
 */
export type SplashHotel = {
  id: string;
  name: string;
  place: string;
  odds: number;
  critics: boolean;
  stayed: boolean;
  /** the full-size original of the same photo, so it stays sharp on big screens (iPad Pro 13") */
  big?: string;
};

/** bundled photos that don't make a good welcome picture (checked by eye 17 Dec 2026: a bathroom, a plain block,
 *  a roof close-up, a plain house); these hotels still appear everywhere else */
const SKIP = new Set(['element-by-westin-ubud', 'courtyard-seminyak', 'the-temple-house-chengdu', 'otahuna-lodge-christchurch']);

const LIST_KEY = 'stayodds.splashHotels.v1';
const IDX_KEY = 'stayodds.splashIdx.v1';

function guestSources(h: Hotel): number {
  return (((h.verifiedGuest?.licensed as { sources?: unknown[] } | undefined)?.sources ?? []) as unknown[]).length;
}

/** strong, fully sourced hotels with a bundled photo: our filmed stays first, then critics' picks, 40 at most */
export function splashCandidates(hotels: Hotel[]): SplashHotel[] {
  const out: (SplashHotel & { n: number })[] = [];
  for (const h of hotels) {
    if (!CARD_PHOTO_ASSETS[h.id] || SKIP.has(h.id)) continue;
    const critics = (h.officialAwards?.length ?? 0) > 0;
    if (!critics && !h.visitedByUs) continue;
    const n = guestSources(h);
    if (n < 2) continue;
    const odds = computeStayOdds(h).greatStayOdds ?? 0;
    if (odds < 90) continue;
    const place = [h.location, h.country].filter(Boolean).join(', ');
    out.push({ id: h.id, name: h.name, place, odds, critics, stayed: Boolean(h.visitedByUs), big: sharpPhotoUri(h.id) ?? undefined, n });
  }
  out.sort((a, b) => Number(b.stayed) - Number(a.stayed) || b.odds - a.odds || b.n - a.n || a.id.localeCompare(b.id));
  return out.slice(0, 40).map(({ n: _n, ...x }) => x);
}

/** the hotel for this launch (and moves the turn on, so the next launch shows another) */
export async function takeSplashHotel(): Promise<SplashHotel | null> {
  try {
    const [raw, idxRaw] = await Promise.all([AsyncStorage.getItem(LIST_KEY), AsyncStorage.getItem(IDX_KEY)]);
    if (!raw) return null;
    const list = JSON.parse(raw) as SplashHotel[];
    const usable = list.filter((x) => CARD_PHOTO_ASSETS[x.id] && !SKIP.has(x.id));
    if (!usable.length) return null;
    const idx = Number(idxRaw ?? 0) || 0;
    void AsyncStorage.setItem(IDX_KEY, String((idx + 1) % 100000)).catch(() => undefined);
    return usable[idx % usable.length];
  } catch {
    return null;
  }
}

let savedOnce = false;
/** keep the saved list fresh from today's data (once per app run) */
export function rememberSplashHotels(hotels: Hotel[]): void {
  if (savedOnce || hotels.length < 50) return;
  savedOnce = true;
  const list = splashCandidates(hotels);
  if (!list.length) return;
  void AsyncStorage.setItem(LIST_KEY, JSON.stringify(list)).catch(() => undefined);
  // fetch the next launch's full-size photo now, onto the disk, so it shows sharp straight away next time
  void AsyncStorage.getItem(IDX_KEY)
    .then((idxRaw) => {
      const usable = list.filter((x) => !SKIP.has(x.id));
      const next = usable[(Number(idxRaw ?? 0) || 0) % usable.length];
      if (next?.big && !isSaving('data')) void ExpoImage.prefetch(next.big, 'disk').catch(() => undefined);
    })
    .catch(() => undefined);
}

export function splashPhoto(id: string): number | undefined {
  return CARD_PHOTO_ASSETS[id];
}
