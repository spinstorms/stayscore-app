import type { Hotel } from './types';

/**
 * The area a set of search results covers, for "Map of Singapore" buttons (Oliver, 6 Dec 2026).
 * Odd far-away matches (a brand name that also exists elsewhere) are left out so the map isn't zoomed out to
 * the world. Returns the bounds as "minLat,maxLat,minLng,maxLng" for the Map tab's `bounds` param.
 */
export function searchAreaBounds(hotels: Hotel[]): string | null {
  let pts = hotels.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat !== 0 || h.lng !== 0));
  if (!pts.length) return null;
  if (pts.length > 4) {
    const med = (a: number[]) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const mLat = med(pts.map((h) => h.lat));
    const mLng = med(pts.map((h) => h.lng));
    const near = pts.filter((h) => Math.abs(h.lat - mLat) < 12 && Math.abs(h.lng - mLng) < 18);
    if (near.length >= Math.ceil(pts.length * 0.6)) pts = near;
  }
  const lats = pts.map((h) => h.lat);
  const lngs = pts.map((h) => h.lng);
  return [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)].map((x) => x.toFixed(4)).join(',');
}
