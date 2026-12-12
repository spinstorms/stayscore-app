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
  view: MapBounds | null = null,
  /** degrees of longitude per screen point at this camera: turns on overlap clustering when zoomed in */
  degPerPx?: number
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

  // Zoomed in (QA 12 Dec: plates piled on top of each other over Bangkok): hotels whose pins would overlap on screen
  // join into one count bubble, the best-scoring one's spot; tap it to zoom in and they separate.
  if ((cellDeg === 0 || hotels.length <= 24) && degPerPx && degPerPx > 0) {
    return overlapClusters(hotels, pinKind, scoreFor, selectedId, degPerPx);
  }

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

// a logo plate is about 120 to 300 x 56 points and stands above its point; two closer than this overlap
const PLATE_DX = 140;
const PLATE_DY = 64;

function overlapClusters(hotels: Hotel[], pinKind: (h: Hotel) => PinKind, scoreFor: (h: Hotel) => number | null, selectedId: string | null, degPerPx: number): MapClusterItem[] {
  const dLngMax = PLATE_DX * degPerPx;
  const groups: { lead: Hotel; list: Hotel[] }[] = [];
  const sel = selectedId ? hotels.find((h) => h.id === selectedId) ?? null : null;
  // best first, so each bubble sits where its best hotel is
  const order = hotels.filter((h) => h !== sel).sort((a, b) => (scoreFor(b) ?? -1) - (scoreFor(a) ?? -1));
  for (const h of order) {
    // latitude degrees per point shrink towards the poles on a Mercator map
    const dLatMax = PLATE_DY * degPerPx * Math.cos((h.lat * Math.PI) / 180);
    const near = (p: Hotel) => Math.abs(p.lng - h.lng) < dLngMax && Math.abs(p.lat - h.lat) < dLatMax;
    const g = groups.find((x) => near(x.lead));
    if (g) g.list.push(h);
    else groups.push({ lead: h, list: [h] });
  }
  const out: MapClusterItem[] = [];
  for (const g of groups) {
    if (g.list.length === 1) {
      const h = g.lead;
      out.push({ type: 'hotel', id: h.id, hotel: h, lat: h.lat, lng: h.lng, scorePct: scoreFor(h), kind: pinKind(h) });
      continue;
    }
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180, hasOurs = false, hasSaved = false;
    for (const h of g.list) {
      minLat = Math.min(minLat, h.lat);
      maxLat = Math.max(maxLat, h.lat);
      minLng = Math.min(minLng, h.lng);
      maxLng = Math.max(maxLng, h.lng);
      const k = pinKind(h);
      if (k === 'ours') hasOurs = true;
      if (k === 'saved') hasSaved = true;
    }
    const latPad = Math.max(0.002, (maxLat - minLat) * 0.3);
    const lngPad = Math.max(0.002, (maxLng - minLng) * 0.3);
    out.push({
      type: 'cluster',
      id: `cluster:px:${g.lead.id}:${g.list.length}`,
      count: g.list.length,
      lat: g.lead.lat,
      lng: g.lead.lng,
      hasOurs,
      hasSaved,
      bounds: { minLat: minLat - latPad, maxLat: maxLat + latPad, minLng: minLng - lngPad, maxLng: maxLng + lngPad },
      hotels: g.list,
    });
  }
  if (sel) out.push({ type: 'hotel', id: sel.id, hotel: sel, lat: sel.lat, lng: sel.lng, scorePct: scoreFor(sel), kind: pinKind(sel) });
  return out;
}
