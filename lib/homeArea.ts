import type { Hotel } from './types';
import { deviceRegion } from './deviceCurrency';
import { getLastLocation } from './nearby';
import { isoForCountry } from './regionFlags';

/**
 * Where the Map opens the first time: your own area, straight away, with no flying around (Oliver 22 Dec 2026: "it
 * seems to be sort of randomly zooming around a bit for no apparently good reason"). The last place StayOdds saw you
 * (GPS) at town level; without that, the country the phone is set to, framed on the StayOdds hotels there.
 */
export interface HomeArea {
  latitude: number;
  longitude: number;
  zoom: number;
  from: 'gps' | 'region';
}

let cached: HomeArea | null | undefined;

/** the home area if it has been worked out already (sync, for the first render) */
export function homeAreaNow(): HomeArea | null | undefined {
  return cached;
}

/** zoom that shows about `spanDeg` degrees of longitude across a phone-to-iPad sized map */
function zoomForSpan(spanDeg: number): number {
  return Math.max(4.5, Math.min(11, Math.log2(360 / Math.max(0.5, spanDeg)) + 0.6));
}

export async function loadHomeArea(hotels: Hotel[]): Promise<HomeArea | null> {
  const me = await getLastLocation().catch(() => null);
  if (me) {
    cached = { latitude: me.lat, longitude: me.lng, zoom: 8.5, from: 'gps' };
    return cached;
  }
  const code = deviceRegion();
  if (code) {
    const pts = hotels.filter((h) => typeof h.lat === 'number' && typeof h.lng === 'number' && !(h.lat === 0 && h.lng === 0) && isoForCountry(h.country) === code);
    if (pts.length) {
      // the middle half of the country's hotels, so one far-off island doesn't zoom the map right out
      const lats = pts.map((h) => h.lat as number).sort((a, b) => a - b);
      const lngs = pts.map((h) => h.lng as number).sort((a, b) => a - b);
      const q = (a: number[], f: number) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
      const latMid = (q(lats, 0.1) + q(lats, 0.9)) / 2;
      const lngMid = (q(lngs, 0.1) + q(lngs, 0.9)) / 2;
      const span = Math.max(q(lngs, 0.9) - q(lngs, 0.1), (q(lats, 0.9) - q(lats, 0.1)) * 1.4, 3);
      cached = { latitude: latMid, longitude: lngMid, zoom: zoomForSpan(span * 1.3), from: 'region' };
      return cached;
    }
  }
  cached = null;
  return null;
}
