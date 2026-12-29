import { builtInHotelPhoto } from './hotelPhotos';
import { REGIONAL_PHOTO_ASSETS, REGIONAL_COUNTRY_KEYS } from './regionalPhotoAssets';

/**
 * Regional photos bundled in the app (Wikimedia Commons, credited in the Guide): every hotel without a photo of its
 * own shows its country's photo (Indonesia → Bali, United States → Manhattan…), or its region's, so nothing is ever
 * a blank box. Also used as the instant placeholder while a hotel's own photo downloads, and if that download fails.
 */
const geo = new Map<string, { country?: string; region?: string; lat?: number; lng?: number }>();
const byUri = new Map<string, string>();

const REGION_KEYS: Record<string, string> = {
  Europe: 'region-europe',
  Asia: 'region-asia',
  Americas: 'region-americas',
  'Caribbean & Mexico': 'caribbean',
  Africa: 'region-africa',
  'Middle East': 'region-middle-east',
  'Australia & Pacific': 'region-pacific',
  'Maldives & Indian Ocean': 'region-indian-ocean',
};

/**
 * The website's drawn card for a hotel with no photo yet ("Luxury Hotel Directory" on navy, seen on Banyan Tree Dubai, 29 Dec
 * 2026): never shown in the app, which has a real photo of every hotel's country instead.
 */
export const isStandIn = (uri?: string | null): boolean => !!uri && uri.includes('/assets/placeholders/');

/** Called once the hotel list is loaded. */
export function registerHotelGeo(
  hotels: { id: string; thumbnail?: string | null; country?: string | null; region?: string | null; lat?: number | string | null; lng?: number | string | null }[]
): void {
  for (const h of hotels) {
    if (h.thumbnail) byThumb.set(h.thumbnail, h.id);
    const lat = Number(h.lat), lng = Number(h.lng);
    geo.set(h.id, { country: h.country || undefined, region: h.region || undefined, lat: Number.isFinite(lat) ? lat : undefined, lng: Number.isFinite(lng) ? lng : undefined });
  }
}

const byThumb = new Map<string, string>();
/** The hotel whose cover photo this address is, whichever copy (the website's, or the one built into the app). */
export function coverOwner(uri: string): string | undefined {
  return byThumb.get(uri) ?? byUri.get(uri) ?? /\/(?:card-photos|HotelPhotos|hotel-photos)\/([a-z0-9-]+)\.webp/.exec(uri)?.[1];
}

/** Remember which hotel a remote photo belongs to, so the image view can show that hotel's regional placeholder. */
export function rememberPhotoOwner(uri: string, hotelId: string): void {
  if (byUri.size > 6000) byUri.clear();
  byUri.set(uri, hotelId);
}

function keyForPlace(country?: string | null, region?: string | null): string {
  return (country && REGIONAL_COUNTRY_KEYS[country]) || (region && REGION_KEYS[region]) || 'region-europe';
}

/** The bundled destination photo's key for a country/region ('thailand', 'region-europe'…). */
export function regionalKeyForPlace(country?: string | null, region?: string | null): string {
  return keyForPlace(country, region);
}

/** The regional photo key for a spot on the map (e.g. a destination airport): the nearest hotel's country. */
export function regionalKeyNear(lat?: number | null, lng?: number | null): string | null {
  if (lat == null || lng == null) return null;
  let best: { d: number; country?: string; region?: string } | null = null;
  for (const g of geo.values()) {
    if (g.lat == null || g.lng == null) continue;
    const d = (g.lat - lat) ** 2 + ((g.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (!best || d < best.d) best = { d, country: g.country, region: g.region };
  }
  // within roughly 600 km, otherwise we don't know the country well enough
  return best && best.d < 30 ? keyForPlace(best.country, best.region) : null;
}

/** Web copy of a regional photo (Wikimedia Commons, where the photo lives), for widgets and Live Activities. */
export function regionalPhotoUrl(key?: string | null): string | null {
  if (!key) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const credits = require('./regionalPhotoCredits.json') as Record<string, { thumb?: string }>;
  return credits[key]?.thumb ?? null;
}

export function regionalPhotoForPlace(country?: string | null, region?: string | null): number | undefined {
  const k = keyForPlace(country, region);
  return REGIONAL_PHOTO_ASSETS[k] ?? REGIONAL_PHOTO_ASSETS['region-europe'];
}

/** by the key the widgets carry ('mexico', 'costa_rica') */
export function regionalPhotoForKey(key?: string | null): number | undefined {
  return key ? REGIONAL_PHOTO_ASSETS[key.replace(/_/g, '-')] : undefined;
}

export function regionalPhotoForHotel(hotelId?: string | null): number | undefined {
  if (!hotelId) return undefined;
  const g = geo.get(hotelId);
  if (!g) return undefined;
  return regionalPhotoForPlace(g.country, g.region);
}

export function regionalPhotoForUri(uri?: string | null): number | { uri: string } | undefined {
  if (!uri) return undefined;
  const id = byUri.get(uri);
  // the hotel's own photo when it is built into the app, else its region's
  return id ? builtInHotelPhoto(id) ?? regionalPhotoForHotel(id) : undefined;
}
