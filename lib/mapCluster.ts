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
  const groups: { lead: Hotel; box: PinBox; list: Hotel[]; compact?: boolean }[] = [];
  // best first, so each bubble sits where its best hotel is
  const order = hotels.filter((h) => h !== sel).sort((a, b) => (scoreFor(b) ?? -1) - (scoreFor(a) ?? -1));
  for (const h of order) {
    const box = boxOf(h);
    if (sel && selBox && collide(sel, selBox, h, box, degPerPx)) {
      near.push(h);
      continue;
    }
    if (!groups.some((x) => collide(x.lead, x.box, h, box, degPerPx))) {
      groups.push({ lead: h, box, list: [h] });
      continue;
    }
    // no room for its logo plate, but room for its small % pill: show the pill, so a hotel keeps its own score on the
    // map (Oliver 17 Dec, open Duo over Bangkok: the Mandarin Oriental, Dusit Thani and three more were one "5" bubble
    // with space round it). Only a hotel with no room even for the pill joins a count bubble.
    const pillFree =
      !groups.some((x) => collide(x.lead, x.box, h, PILL_BOX, degPerPx)) && !(sel && selBox && collide(sel, selBox, h, PILL_BOX, degPerPx));
    if (pillFree) {
      groups.push({ lead: h, box: PILL_BOX, list: [h], compact: true });
      continue;
    }
    const g = groups.find((x) => collide(x.lead, x.box, h, PILL_BOX, degPerPx)) ?? groups.find((x) => collide(x.lead, x.box, h, box, degPerPx));
    if (g) g.list.push(h);
    else groups.push({ lead: h, box: PILL_BOX, list: [h], compact: true });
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
      out.push({ type: 'hotel', id: h.id, hotel: h, lat: h.lat, lng: h.lng, scorePct: scoreFor(h), kind: pinKind(h), ...(g.compact ? { compact: true } : {}) });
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
    const stranded: Hotel[] = [];
    for (const list of sides) {
      const box = list.length === 1 ? PILL_BOX : BUBBLE_BOX;
      const spot = list.find(
        (h) =>
          !collide(sel, selBox, h, box, degPerPx) &&
          !out.some((o) => collide(o, o.type === 'cluster' ? BUBBLE_BOX : (o as HotelScorePin).compact ? PILL_BOX : boxOf((o as HotelScorePin).hotel), h, box, degPerPx))
      );
      if (!spot) {
        // every one of them sits under the plate (QA 12 Dec, retest: Thailand with Capella picked showed only its plate
        // while the header said 43 stays): one count bubble just below the selected hotel's point, where its plate
        // never reaches
        stranded.push(...list);
        continue;
      }
      if (list.length === 1) {
        out.push({ type: 'hotel', id: spot.id, hotel: spot, lat: spot.lat, lng: spot.lng, scorePct: scoreFor(spot), kind: pinKind(spot), compact: true });
      } else {
        out.push(bubble(`cluster:near:${spot.id}:${list.length}`, spot, list));
      }
    }
    if (stranded.length) {
      const below = (selBox.down + BUBBLE_BOX.up + GAP) * degPerPx * Math.cos((sel.lat * Math.PI) / 180);
      if (stranded.length === 1) {
        // one hotel is its own % pill there, never a "1" bubble (Oliver 17 Dec, open Duo: an orange "1" under Capella)
        const h = stranded[0];
        out.push({ type: 'hotel', id: h.id, hotel: h, lat: sel.lat - below, lng: sel.lng, scorePct: scoreFor(h), kind: pinKind(h), compact: true });
      } else {
        out.push({ ...bubble(`cluster:near:${sel.id}:${stranded.length}`, stranded[0], stranded), lat: sel.lat - below, lng: sel.lng });
      }
    }
  }
  // Groups are spaced by their plates, which stand above their point, but a count bubble or a % pill is centred on
  // it, so two of them can still touch (Oliver 17 Dec, open Duo: a "3" bubble sat on a "2" over the river). Any small
  // pin touching another small pin joins it, so nothing overlaps.
  const merged: MapClusterItem[] = [];
  const small = (o: MapClusterItem) => o.type === 'cluster' || Boolean((o as HotelScorePin).compact);
  const listOf = (o: MapClusterItem): Hotel[] => (o.type === 'cluster' ? o.hotels : [(o as HotelScorePin).hotel]);
  const boxOfItem = (o: MapClusterItem) => (o.type === 'cluster' ? BUBBLE_BOX : PILL_BOX);
  for (const o of out) {
    if (!small(o)) {
      merged.push(o);
      continue;
    }
    const i = merged.findIndex((m) => small(m) && collide(m, boxOfItem(m), o, boxOfItem(o), degPerPx));
    if (i < 0) {
      merged.push(o);
      continue;
    }
    const m = merged[i];
    const list = [...listOf(m), ...listOf(o)];
    merged[i] = { ...bubble(`cluster:px:${listOf(m)[0].id}:${list.length}`, listOf(m)[0], list), lat: m.lat, lng: m.lng };
  }
  if (sel) merged.push({ type: 'hotel', id: sel.id, hotel: sel, lat: sel.lat, lng: sel.lng, scorePct: scoreFor(sel), kind: pinKind(sel) });
  return merged;
}

/**
 * Last pass for the zoomed-out map and the globe (QA 12 Dec, final: "609", "80" and "342" bubbles piled on each other
 * on the iPad globe, "67%" sat on "73%" and the "4" and "27" bubbles on a "98%" pill). The grid groups hotels by
 * fixed cells, so pins from neighbouring cells, or squeezed together towards the globe's rim, can still touch. Each
 * pin is put on screen with `project` (null: round the back of the globe, left off); the selected one first, then the
 * biggest bubbles and best scores. A pin that would touch one already placed joins it (two pins become one count
 * bubble), so nothing ever overlaps; a pin touching the selected hotel's pin joins another neighbour or is left off.
 */
export function mergeOnScreen(
  items: MapClusterItem[],
  project: (lat: number, lng: number) => { x: number; y: number } | null,
  boxOf: (it: MapClusterItem) => PinBox,
  keepId: string | null
): MapClusterItem[] {
  type Placed = { it: MapClusterItem; x: number; y: number; box: PinBox; list: Hotel[] };
  const bubbleBox = (n: number): PinBox => {
    const w = 18 + 9 * String(n).length;
    return { w, up: 17, down: 17 };
  };
  const touches = (a: Placed, b: { x: number; y: number; box: PinBox }) => {
    if (Math.abs(b.x - a.x) >= (a.box.w + b.box.w) / 2 + GAP) return false;
    // screen y grows downwards: a covers [y - up, y + down]
    return b.y - b.box.up < a.y + a.box.down + GAP && b.y + b.box.down > a.y - a.box.up - GAP;
  };
  const weight = (it: MapClusterItem) => (it.type === 'cluster' ? 1000 + it.count : (it.scorePct ?? 0));
  const order = [...items].sort((a, b) => (b.id === keepId ? 1 : 0) - (a.id === keepId ? 1 : 0) || weight(b) - weight(a));
  const placed: Placed[] = [];
  for (const it of order) {
    const p = project(it.lat, it.lng);
    if (!p) continue;
    const box = boxOf(it);
    const list = it.type === 'cluster' ? it.hotels : [it.hotel];
    const me = { x: p.x, y: p.y, box };
    const hit = placed.filter((o) => touches(o, me));
    if (!hit.length || it.id === keepId) {
      placed.push({ it, x: p.x, y: p.y, box, list });
      continue;
    }
    const into = hit.find((o) => o.it.id !== keepId);
    if (!into) continue;
    into.list = into.list.concat(list);
    const n = into.list.length;
    const lead = into.it;
    const bounds = boundsOf(into.list);
    into.it = {
      type: 'cluster',
      id: `cluster:m:${lead.id}:${n}`,
      count: n,
      lat: lead.lat,
      lng: lead.lng,
      hasOurs: (lead.type === 'cluster' ? lead.hasOurs : lead.kind === 'ours') || (it.type === 'cluster' ? it.hasOurs : it.kind === 'ours'),
      hasSaved: (lead.type === 'cluster' ? lead.hasSaved : lead.kind === 'saved') || (it.type === 'cluster' ? it.hasSaved : it.kind === 'saved'),
      bounds,
      hotels: into.list,
    };
    into.box = bubbleBox(n);
  }
  // a bubble that grew can now touch its neighbours: one more round settles it
  const out: Placed[] = [];
  for (const o of placed) {
    const into = out.find((q) => q.it.id !== keepId && o.it.id !== keepId && touches(q, o));
    if (!into) {
      out.push(o);
      continue;
    }
    into.list = into.list.concat(o.list);
    const n = into.list.length;
    into.it = {
      type: 'cluster',
      id: `cluster:m:${into.it.id}:${n}`,
      count: n,
      lat: into.it.lat,
      lng: into.it.lng,
      hasOurs: (into.it.type === 'cluster' ? into.it.hasOurs : into.it.kind === 'ours') || (o.it.type === 'cluster' ? o.it.hasOurs : o.it.kind === 'ours'),
      hasSaved: (into.it.type === 'cluster' ? into.it.hasSaved : into.it.kind === 'saved') || (o.it.type === 'cluster' ? o.it.hasSaved : o.it.kind === 'saved'),
      bounds: boundsOf(into.list),
      hotels: into.list,
    };
    into.box = bubbleBox(n);
  }
  return out.map((o) => o.it);
}
