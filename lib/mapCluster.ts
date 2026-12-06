import type { MapBounds, PinKind } from '../components/map/types';
import type { Hotel } from './types';

export interface HotelClusterBubble {
  type: 'cluster';
  id: string;
  count: number;
  lat: number;
  lng: number;
  hasOurs: boolean;
  hasSaved: boolean;
  bounds: MapBounds;
  hotels: Hotel[];
}

export interface HotelScorePin {
  type: 'hotel';
  id: string;
  hotel: Hotel;
  lat: number;
  lng: number;
  scorePct: number | null;
  kind: PinKind;
}

export type MapClusterItem = HotelClusterBubble | HotelScorePin;

/**
 * Spatial grid clustering for the interactive hotel map.
 * - Zoomed out (`zoom < 6.5`): groups dense hotels into count bubbles (`48`).
 * - Zoomed in (`zoom >= 6.5`): expands into individual color-coded StayOdds % score pills (`96%`).
 * - The active `selectedId` hotel is always kept unclustered so its score pill highlights cleanly.
 */
export function clusterHotels(
  hotels: Hotel[],
  zoom: number,
  pinKind: (h: Hotel) => PinKind,
  scoreFor: (h: Hotel) => number | null,
  selectedId: string | null,
  view: MapBounds | null = null
): MapClusterItem[] {
  if (!hotels.length) return [];

  // Only build pins around what's on screen (keeps zoomed-in maps fast with thousands of hotels)
  if (view) {
    const inView = hotels.filter(
      (h) =>
        h.id === selectedId ||
        (h.lat >= view.minLat && h.lat <= view.maxLat && h.lng >= view.minLng && h.lng <= view.maxLng)
    );
    // Very dense areas: keep the best-scoring 250 pins (plus the selected one)
    if (inView.length > 250 && zoom >= 6.5) {
      inView.sort((a, b) => (b.id === selectedId ? 1 : 0) - (a.id === selectedId ? 1 : 0) || (scoreFor(b) ?? -1) - (scoreFor(a) ?? -1));
      inView.length = 250;
    }
    hotels = inView;
    if (!hotels.length) return [];
  }

  // Choose grid cell size in degrees based on camera zoom level
  let cellDeg = 0;
  if (zoom < 2.2) cellDeg = 15;
  else if (zoom < 3.4) cellDeg = 9;
  else if (zoom < 4.8) cellDeg = 4.5;
  else if (zoom < 6.5) cellDeg = 1.8;

  // Zoomed in closely or small hotel set -> show individual score pills
  if (cellDeg === 0 || hotels.length <= 24) {
    return hotels.map((h) => ({
      type: 'hotel',
      id: h.id,
      hotel: h,
      lat: h.lat,
      lng: h.lng,
      scorePct: scoreFor(h),
      kind: pinKind(h),
    }));
  }

  const buckets = new Map<string, Hotel[]>();
  let selectedHotel: Hotel | null = null;

  for (const h of hotels) {
    if (selectedId && h.id === selectedId) {
      selectedHotel = h;
      continue;
    }
    const r = Math.floor((h.lat + 90) / cellDeg);
    const c = Math.floor((h.lng + 180) / cellDeg);
    const key = `${r}:${c}`;
    const arr = buckets.get(key);
    if (arr) arr.push(h);
    else buckets.set(key, [h]);
  }

  const out: MapClusterItem[] = [];

  for (const [key, list] of buckets.entries()) {
    if (list.length === 1) {
      const h = list[0];
      out.push({
        type: 'hotel',
        id: h.id,
        hotel: h,
        lat: h.lat,
        lng: h.lng,
        scorePct: scoreFor(h),
        kind: pinKind(h),
      });
    } else {
      let sumLat = 0;
      let sumLng = 0;
      let minLat = 90;
      let maxLat = -90;
      let minLng = 180;
      let maxLng = -180;
      let hasOurs = false;
      let hasSaved = false;

      for (const h of list) {
        sumLat += h.lat;
        sumLng += h.lng;
        if (h.lat < minLat) minLat = h.lat;
        if (h.lat > maxLat) maxLat = h.lat;
        if (h.lng < minLng) minLng = h.lng;
        if (h.lng > maxLng) maxLng = h.lng;
        const k = pinKind(h);
        if (k === 'ours') hasOurs = true;
        if (k === 'saved') hasSaved = true;
      }

      const latPad = Math.max(0.25, (maxLat - minLat) * 0.25);
      const lngPad = Math.max(0.25, (maxLng - minLng) * 0.25);

      out.push({
        type: 'cluster',
        id: `cluster:${key}:${list.length}`,
        count: list.length,
        lat: sumLat / list.length,
        lng: sumLng / list.length,
        hasOurs,
        hasSaved,
        bounds: {
          minLat: minLat - latPad,
          maxLat: maxLat + latPad,
          minLng: minLng - lngPad,
          maxLng: maxLng + lngPad,
        },
        hotels: list,
      });
    }
  }

  // Keep selected hotel unclustered on top so synced carousel always highlights its score pill
  if (selectedHotel) {
    out.push({
      type: 'hotel',
      id: selectedHotel.id,
      hotel: selectedHotel,
      lat: selectedHotel.lat,
      lng: selectedHotel.lng,
      scorePct: scoreFor(selectedHotel),
      kind: pinKind(selectedHotel),
    });
  }

  return out;
}
