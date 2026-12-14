/**
 * Regions people search by that no hotel names in its own text, matched by where the hotel is (Oliver 14 Dec:
 * "when I type in Lapland, it shows me Mexico": Skyra Retreat says Rovaniemi and Arctic Bath says Harads, so the
 * search fell back to typo matching and found "flatland" in a Mexican write-up).
 */
import type { Hotel } from './types';

type Area = { countries?: string[]; minLat?: number; maxLat?: number; /** Norway's Lapland is Troms and Finnmark, not Lofoten */ norwayMinLng?: number };

const AREAS: Record<string, Area> = {
  // Finnish, Swedish and Norwegian Lapland: roughly everything above 65.5° N in the three countries
  lapland: { countries: ['Finland', 'Sweden', 'Norway'], minLat: 65.5, norwayMinLng: 17 },
  lappi: { countries: ['Finland'], minLat: 65.5 },
  'finnish lapland': { countries: ['Finland'], minLat: 65.5 },
  'swedish lapland': { countries: ['Sweden'], minLat: 65.5 },
  'norwegian lapland': { countries: ['Norway'], minLat: 68.5, norwayMinLng: 17 },
  arctic: { minLat: 66.3 },
  'arctic circle': { minLat: 66.3 },
  'the arctic': { minLat: 66.3 },
  scandinavia: { countries: ['Sweden', 'Norway', 'Denmark'] },
  nordics: { countries: ['Sweden', 'Norway', 'Denmark', 'Finland', 'Iceland'] },
};

/** the area a whole search names ("lapland", "Swedish Lapland"), else null */
export function areaFor(search: string): Area | null {
  const q = search.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(hotels? in|in) /, '');
  return AREAS[q] ?? null;
}

export function inArea(h: Hotel, a: Area): boolean {
  if (a.countries && !a.countries.some((c) => (h.country || '').toLowerCase() === c.toLowerCase())) return false;
  const lat = Number(h.lat);
  if ((a.minLat != null || a.maxLat != null) && !Number.isFinite(lat)) return false;
  if (a.minLat != null && lat < a.minLat) return false;
  if (a.maxLat != null && lat > a.maxLat) return false;
  if (a.norwayMinLng != null && (h.country || '').toLowerCase() === 'norway') {
    if (lat < 68.5 || !(Number(h.lng) >= a.norwayMinLng)) return false;
  }
  return true;
}
