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
  /** next to the selected hotel's plate: drawn as the small % pill, never as a plate (it would overlap) */
  compact?: boolean;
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
  degPerPx?: number,
  /** each pin's on-screen box at this zoom (null: the usual plate size) */
  boxFor?: (h: Hotel, selected: boolean) => PinBox | null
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
    return overlapClusters(hotels, pinKind, scoreFor, selectedId, degPerPx, boxFor);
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

/**
 * The part of the screen a pin covers, in points from its coordinate: `w` wide (centred), `up` above and `down` below.
 * A logo plate stands above its point (its tip is the point); a % pill or a count bubble is centred on it.
 */
export type PinBox = { w: number; up: number; down: number };
// before the plate pictures are measured: about 150 x 50 above the point (QA 12 Dec: 140 x 64 let a 160 pt Moxy and a
// 170 pt Aman plate 120 pt apart overlap)
const DEFAULT_BOX: PinBox = { w: 150, up: 52, down: 0 };
const BUBBLE_BOX: PinBox = { w: 34, up: 17, down: 17 };
const PILL_BOX: PinBox = { w: 50, up: 14, down: 14 };
// clear room kept between two pins
const GAP = 6;

function pointsFrom(o: { lat: number; lng: number }, degPerPx: number) {
  // latitude degrees per point shrink towards the poles on a Mercator map
  const latPerPt = degPerPx * Math.max(0.05, Math.cos((o.lat * Math.PI) / 180));
  return (p: { lat: number; lng: number }) => ({ x: (p.lng - o.lng) / degPerPx, y: (p.lat - o.lat) / latPerPt });
}

/** true when pin b (box bb, at b) would touch pin a (box ba, at a) on screen */
function collide(a: { lat: number; lng: number }, ba: PinBox, b: { lat: number; lng: number }, bb: PinBox, degPerPx: number): boolean {
  const { x, y } = pointsFrom(a, degPerPx)(b);
  if (Math.abs(x) >= (ba.w + bb.w) / 2 + GAP) return false;
  // vertical extents, y up: a covers [-down, up], b covers [y - down, y + up]
  return y - bb.down < ba.up + GAP && y + bb.up > -ba.down - GAP;
}

function boundsOf(list: Hotel[]): MapBounds {
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
  for (const h of list) {
    minLat = Math.min(minLat, h.lat);
    maxLat = Math.max(maxLat, h.lat);
    minLng = Math.min(minLng, h.lng);
    maxLng = Math.max(maxLng, h.lng);
  }
  const latPad = Math.max(0.002, (maxLat - minLat) * 0.3);
  const lngPad = Math.max(0.002, (maxLng - minLng) * 0.3);
  return { minLat: minLat - latPad, maxLat: maxLat + latPad, minLng: minLng - lngPad, maxLng: maxLng + lngPad };
}

/**
 * Zoomed in, no two pins may overlap (QA 12 Dec, shot 22: the Aman 88% plate sat on the selected Moxy 96% plate).
 * The selected hotel is placed first and always keeps its plate; then the best-scoring hotels in turn. A hotel whose
 * pin would touch one already placed joins it, and a group of two or more becomes one count bubble at its best
 * hotel's spot (tap it to zoom in). Hotels that would touch the selected plate join a bubble of their own beside it,
 * or, when even that bubble would sit on the plate, stay hidden until another hotel is picked.
 */
function overlapClusters(
  hotels: Hotel[],
  pinKind: (h: Hotel) => PinKind,
  scoreFor: (h: Hotel) => number | null,
  selectedId: string | null,
  degPerPx: number,
  boxFor?: (h: Hotel, selected: boolean) => PinBox | null
): MapClusterItem[] {
  const boxOf = (h: Hotel, selected = false) => boxFor?.(h, selected) ?? DEFAULT_BOX;
  const sel = selectedId ? hotels.find((h) => h.id === selectedId) ?? null : null;
  const selBox = sel ? boxOf(sel, true) : null;
  const near: Hotel[] = [];
  const groups: { lead: Hotel; box: PinBox; list: Hotel[] }[] = [];
  // best first, so each bubble sits where its best hotel is
  const order = hotels.filter((h) => h !== sel).sort((a, b) => (scoreFor(b) ?? -1) - (scoreFor(a) ?? -1));
  for (const h of order) {
    const box = boxOf(h);
    if (sel && selBox && collide(sel, selBox, h, box, degPerPx)) {
      near.push(h);
      continue;
    }
    const g = groups.find((x) => collide(x.lead, x.box, h, box, degPerPx));
    if (g) g.list.push(h);
    else groups.push({ lead: h, box, list: [h] });
  }
  const out: MapClusterItem[] = [];
  const bubble = (id: string, at: Hotel, list: Hotel[]): HotelClusterBubble => ({
    type: 'cluster',
    id,
    count: list.length,
    lat: at.lat,
    lng: at.lng,
    hasOurs: list.some((h) => pinKind(h) === 'ours'),
    hasSaved: list.some((h) => pinKind(h) === 'saved'),
    bounds: boundsOf(list),
    hotels: list,
  });
  for (const g of groups) {
    if (g.list.length === 1) {
      const h = g.lead;
      out.push({ type: 'hotel', id: h.id, hotel: h, lat: h.lat, lng: h.lng, scorePct: scoreFor(h), kind: pinKind(h) });
      continue;
    }
    // a bubble is centred on its point, so it reaches a little below where the plate would have: keep it off the
    // selected plate too
    if (sel && selBox && collide(sel, selBox, g.lead, BUBBLE_BOX, degPerPx)) {
      near.push(...g.list);
      continue;
    }
    out.push(bubble(`cluster:px:${g.lead.id}:${g.list.length}`, g.lead, g.list));
  }
  if (sel && selBox && near.length) {
    // the hotels beside the selected plate, grouped among themselves (left and right of it apart): one shows as its
    // small % pill, more as a count bubble, at the first of their spots that is clear of the plate and other pins
    const sides: Hotel[][] = [];
    for (const h of near) {
      const g = sides.find((x) => collide(x[0], PILL_BOX, h, PILL_BOX, degPerPx));
      if (g) g.push(h);
      else sides.push([h]);
    }
    for (const list of sides) {
      const box = list.length === 1 ? PILL_BOX : BUBBLE_BOX;
      const spot = list.find(
        (h) =>
          !collide(sel, selBox, h, box, degPerPx) &&
          !out.some((o) => collide(o, o.type === 'cluster' ? BUBBLE_BOX : boxOf((o as HotelScorePin).hotel), h, box, degPerPx))
      );
      if (!spot) continue;
      if (list.length === 1) {
        out.push({ type: 'hotel', id: spot.id, hotel: spot, lat: spot.lat, lng: spot.lng, scorePct: scoreFor(spot), kind: pinKind(spot), compact: true });
      } else {
        out.push(bubble(`cluster:near:${spot.id}:${list.length}`, spot, list));
      }
    }
  }
  if (sel) out.push({ type: 'hotel', id: sel.id, hotel: sel, lat: sel.lat, lng: sel.lng, scorePct: scoreFor(sel), kind: pinKind(sel) });
  return out;
}
