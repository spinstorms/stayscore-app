import { REGIONAL_PHOTO_ASSETS, REGIONAL_COUNTRY_KEYS } from './regionalPhotoAssets';

/**
 * Regional photos bundled in the app (Wikimedia Commons, credited in the Guide): every hotel without a photo of its
 * own shows its country's photo (Indonesia → Bali, United States → Manhattan…), or its region's, so nothing is ever
 * a blank box. Also used as the instant placeholder while a hotel's own photo downloads, and if that download fails.
 */
const geo = new Map<string, { country?: string; region?: string }>();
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

/** Called once the hotel list is loaded. */
export function registerHotelGeo(hotels: { id: string; country?: string | null; region?: string | null }[]): void {
  for (const h of hotels) geo.set(h.id, { country: h.country || undefined, region: h.region || undefined });
}

/** Remember which hotel a remote photo belongs to, so the image view can show that hotel's regional placeholder. */
export function rememberPhotoOwner(uri: string, hotelId: string): void {
  if (byUri.size > 6000) byUri.clear();
  byUri.set(uri, hotelId);
}

export function regionalPhotoForPlace(country?: string | null, region?: string | null): number | undefined {
  const k = (country && REGIONAL_COUNTRY_KEYS[country]) || (region && REGION_KEYS[region]) || 'region-europe';
  return REGIONAL_PHOTO_ASSETS[k] ?? REGIONAL_PHOTO_ASSETS['region-europe'];
}

export function regionalPhotoForHotel(hotelId?: string | null): number | undefined {
  if (!hotelId) return undefined;
  const g = geo.get(hotelId);
  if (!g) return undefined;
  return regionalPhotoForPlace(g.country, g.region);
}

export function regionalPhotoForUri(uri?: string | null): number | undefined {
  if (!uri) return undefined;
  const id = byUri.get(uri);
  return id ? regionalPhotoForHotel(id) : undefined;
}
