import { airportByCode, airportsInText } from './airports';
import { canonicalCountry, inCountry, splitCountry } from './countrySearch';
import { fuzzyMatch, normText } from './fuzzy';
import { computeStayOdds } from './scoring';
import type { Hotel } from './types';
import { fmtRoadKm } from './units';

/**
 * Road trip hotels: a driving route from the free public OSRM server (no key, no cost), cut into days by how long
 * you like to drive, with the best StayOdds hotels near each night's stop. Everything else runs on the hotel list
 * already in memory: no Supabase reads, no paid APIs.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export type PlaceKind = 'me' | 'hotel' | 'city' | 'airport' | 'country';

export interface RoadPlace extends LatLng {
  id: string;
  kind: PlaceKind;
  /** short name for pills and titles ("Lyon", "Heathrow") */
  label: string;
  /** second line in the search list ("France", "Airport", "Hotel in Lyon") */
  sub?: string;
  hotelId?: string;
}

export interface RouteResult {
  coords: LatLng[];
  /** km from the start to each point of coords */
  cumKm: number[];
  /** driving minutes from the start to each point of coords */
  cumMin: number[];
  distanceKm: number;
  durationMin: number;
  /** true when the route service couldn't be reached and this is a straight line with a road factor */
  approximate: boolean;
}

export interface HotelPick {
  hotel: Hotel;
  pct: number | null;
  /** km from the night's stop */
  fromStopKm: number;
  /** km from the closest point of the route */
  offRouteKm: number;
  /** extra driving there and back, in minutes */
  detourMin: number;
}

export interface RoadDay {
  day: number;
  startMin: number;
  endMin: number;
  startKm: number;
  endKm: number;
  /** where the day ends: a night on the road, or the finish */
  end: LatLng;
  isFinish: boolean;
  /** nearest town from the hotel list, for "Night 1 near Lyon" */
  nearName: string | null;
  picks: HotelPick[];
  /** true when nothing was within 40 km and the search went a little wider */
  wider: boolean;
}

export interface RoadPlan {
  route: RouteResult;
  days: RoadDay[];
}

export const DRIVE_HOURS = [2, 3, 4, 5] as const;
export const NEAR_KM = 40;
const WIDER_KM = 80;
const ROAD_FACTOR = 1.3;
/** average speed for the straight-line fallback and for detours on local roads */
const FALLBACK_KMH = 80;
const DETOUR_KMH = 55;

// ---------- geometry ----------

export function haversineKm(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance from p to the segment a-b, in km (flat projection around p: fine at road-trip scales). */
function segDistKm(p: LatLng, a: LatLng, b: LatLng): number {
  const kx = 111.32 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110.57;
  const ax = (a.lng - p.lng) * kx;
  const ay = (a.lat - p.lat) * ky;
  const bx = (b.lng - p.lng) * kx;
  const by = (b.lat - p.lat) * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const tt = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  const x = ax + tt * dx;
  const y = ay + tt * dy;
  return Math.sqrt(x * x + y * y);
}

/** The point on the route `minutes` into the drive. */
export function pointAtMinute(route: RouteResult, minutes: number): { at: LatLng; km: number } {
  const { coords, cumMin, cumKm } = route;
  if (minutes <= 0) return { at: coords[0], km: 0 };
  for (let i = 1; i < coords.length; i++) {
    if (cumMin[i] >= minutes) {
      const span = cumMin[i] - cumMin[i - 1];
      const f = span > 0 ? (minutes - cumMin[i - 1]) / span : 0;
      return {
        at: { lat: coords[i - 1].lat + f * (coords[i].lat - coords[i - 1].lat), lng: coords[i - 1].lng + f * (coords[i].lng - coords[i - 1].lng) },
        km: cumKm[i - 1] + f * (cumKm[i] - cumKm[i - 1]),
      };
    }
  }
  return { at: coords[coords.length - 1], km: route.distanceKm };
}

function withCumulative(coords: LatLng[]): number[] {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversineKm(coords[i - 1], coords[i]));
  return cum;
}

/** Fewer points for the map (a long OSRM route can have 20,000), keeping the first and last. */
export function thinLine(coords: LatLng[], max = 1200): LatLng[] {
  if (coords.length <= max) return coords;
  const step = coords.length / max;
  const out: LatLng[] = [];
  for (let i = 0; i < max; i++) out.push(coords[Math.floor(i * step)]);
  out.push(coords[coords.length - 1]);
  return out;
}

export function boundsOf(points: LatLng[]) {
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  return { minLat, maxLat, minLng, maxLng };
}

// ---------- route ----------

/** A straight line (in small steps, so nights can be placed on it) with a 1.3 road factor. */
function straightRoute(points: LatLng[]): RouteResult {
  const coords: LatLng[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const steps = Math.max(2, Math.ceil(haversineKm(a, b) / 10));
    for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
      const f = s / steps;
      coords.push({ lat: a.lat + f * (b.lat - a.lat), lng: a.lng + f * (b.lng - a.lng) });
    }
  }
  const cumKm = withCumulative(coords).map((k) => k * ROAD_FACTOR);
  const cumMin = cumKm.map((k) => (k / FALLBACK_KMH) * 60);
  return {
    coords,
    cumKm,
    cumMin,
    distanceKm: cumKm[cumKm.length - 1] ?? 0,
    durationMin: cumMin[cumMin.length - 1] ?? 0,
    approximate: true,
  };
}

type OsrmResponse = {
  code?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry?: { coordinates?: [number, number][] };
    legs?: { distance: number; duration: number }[];
  }[];
};

/**
 * Driving route through the points from router.project-osrm.org (free, public). Driving time along the line uses
 * each leg's own time, spread by distance inside the leg. Falls back to a straight line when the service fails.
 */
export async function fetchRoute(points: LatLng[], timeoutMs = 15000): Promise<RouteResult> {
  if (points.length < 2) return straightRoute(points.length ? [points[0], points[0]] : [{ lat: 0, lng: 0 }, { lat: 0, lng: 0 }]);
  const path = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) throw new Error(`osrm ${res.status}`);
    const json = (await res.json()) as OsrmResponse;
    const r = json.routes?.[0];
    const raw = r?.geometry?.coordinates;
    if (json.code !== 'Ok' || !r || !raw || raw.length < 2) throw new Error(json.code || 'no route');
    const coords = raw.map(([lng, lat]) => ({ lat, lng }));
    const geoKm = withCumulative(coords);
    const totalGeo = geoKm[geoKm.length - 1] || 1;
    const distanceKm = r.distance / 1000;
    const durationMin = r.duration / 60;
    // scale the line's own length to the road distance OSRM reports
    const cumKm = geoKm.map((k) => (k / totalGeo) * distanceKm);
    // leg boundaries: the route point nearest each via point, in order
    const legs = r.legs ?? [];
    const cuts: number[] = [0];
    let from = 0;
    for (let w = 1; w < points.length - 1; w++) {
      let best = from;
      let bestD = Infinity;
      for (let i = from; i < coords.length; i++) {
        const d = haversineKm(coords[i], points[w]);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      cuts.push(best);
      from = best;
    }
    cuts.push(coords.length - 1);
    const cumMin = new Array<number>(coords.length).fill(0);
    let minSoFar = 0;
    for (let l = 0; l < cuts.length - 1; l++) {
      const a = cuts[l];
      const b = cuts[l + 1];
      const legMin = legs.length === cuts.length - 1 ? legs[l].duration / 60 : durationMin * ((geoKm[b] - geoKm[a]) / totalGeo);
      const legGeo = geoKm[b] - geoKm[a];
      for (let i = a; i <= b; i++) cumMin[i] = minSoFar + (legGeo > 0 ? ((geoKm[i] - geoKm[a]) / legGeo) * legMin : 0);
      minSoFar += legMin;
    }
    cumMin[coords.length - 1] = durationMin;
    return { coords, cumKm, cumMin, distanceKm, durationMin, approximate: false };
  } catch {
    return straightRoute(points);
  } finally {
    clearTimeout(timer);
  }
}

// ---------- hotels near a stop ----------

/** Nearest route-point index range to search for "off route" distance (keeps it quick on long routes). */
function offRouteKm(p: LatLng, route: RouteResult, nearIdx: number): number {
  const { coords } = route;
  const lo = Math.max(1, nearIdx - 400);
  const hi = Math.min(coords.length - 1, nearIdx + 400);
  let best = Infinity;
  for (let i = lo; i <= hi; i++) {
    const d = segDistKm(p, coords[i - 1], coords[i]);
    if (d < best) best = d;
  }
  return Number.isFinite(best) ? best : haversineKm(p, coords[nearIdx] ?? coords[0]);
}

function nearestIndex(route: RouteResult, km: number): number {
  const { cumKm } = route;
  let lo = 0;
  let hi = cumKm.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cumKm[mid] < km) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The best hotels within radius of a stop: StayOdds % first, then the smallest detour. */
export function hotelsNear(stop: LatLng, stopKm: number, route: RouteResult, hotels: Hotel[], exclude: Set<string>, limit = 3): { picks: HotelPick[]; wider: boolean } {
  const idx = nearestIndex(route, stopKm);
  const find = (radius: number) => {
    const out: HotelPick[] = [];
    for (const h of hotels) {
      if (exclude.has(h.id) || !Number.isFinite(h.lat) || !Number.isFinite(h.lng)) continue;
      if (Math.abs(h.lat - stop.lat) > radius / 100 + 0.1) continue;
      const fromStopKm = haversineKm(stop, h);
      if (fromStopKm > radius) continue;
      const off = offRouteKm(h, route, idx);
      out.push({
        hotel: h,
        pct: computeStayOdds(h).greatStayOdds,
        fromStopKm,
        offRouteKm: off,
        detourMin: Math.round(((2 * off * ROAD_FACTOR) / DETOUR_KMH) * 60),
      });
    }
    out.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || a.offRouteKm - b.offRouteKm);
    return out.slice(0, limit);
  };
  const close = find(NEAR_KM);
  if (close.length) return { picks: close, wider: false };
  return { picks: find(WIDER_KM), wider: true };
}

/** "near Lyon": the closest hotel's town within 60 km, from the list already in memory. */
export function nearestTownName(p: LatLng, hotels: Hotel[]): string | null {
  let best: Hotel | null = null;
  let bestD = 60;
  for (const h of hotels) {
    if (Math.abs(h.lat - p.lat) > 0.7) continue;
    const d = haversineKm(p, h);
    if (d < bestD && h.location) {
      bestD = d;
      best = h;
    }
  }
  return best ? best.location.split(',')[0].trim() : null;
}

// ---------- days ----------

/**
 * Cut the drive into days of at most `hoursPerDay` (a little over is allowed rather than leaving a 20-minute last
 * day), spread evenly so every day is about the same length. Each night gets its 3 best hotels; the finish too.
 */
export function planDays(route: RouteResult, hoursPerDay: number, hotels: Hotel[], finishName?: string | null): RoadDay[] {
  const dayMin = hoursPerDay * 60;
  const total = route.durationMin;
  const count = Math.max(1, Math.ceil(total / dayMin - 0.12));
  const per = total / count;
  const used = new Set<string>();
  const days: RoadDay[] = [];
  for (let d = 0; d < count; d++) {
    const startMin = d * per;
    const endMin = d === count - 1 ? total : (d + 1) * per;
    const s = pointAtMinute(route, startMin);
    const e = pointAtMinute(route, endMin);
    const isFinish = d === count - 1;
    const { picks, wider } = hotelsNear(e.at, e.km, route, hotels, used);
    picks.forEach((p) => used.add(p.hotel.id));
    days.push({
      day: d + 1,
      startMin,
      endMin,
      startKm: s.km,
      endKm: e.km,
      end: e.at,
      isFinish,
      nearName: isFinish && finishName ? finishName : nearestTownName(e.at, hotels),
      picks,
      wider,
    });
  }
  return days;
}

// ---------- place search ----------

/** Hotels grouped into towns ("Lyon, France") with the centre of their hotels. */
let townsFor: Hotel[] | null = null;
let townsCache: RoadPlace[] = [];
function towns(hotels: Hotel[]): RoadPlace[] {
  if (townsFor === hotels) return townsCache;
  const m = new Map<string, { name: string; country: string; lat: number; lng: number; n: number }>();
  for (const h of hotels) {
    const name = (h.location || '').split(',')[0].trim();
    if (!name || !Number.isFinite(h.lat)) continue;
    const key = `${normText(name)}|${normText(h.country || '')}`;
    const t = m.get(key);
    if (t) {
      t.lat += h.lat;
      t.lng += h.lng;
      t.n += 1;
    } else m.set(key, { name, country: h.country, lat: h.lat, lng: h.lng, n: 1 });
  }
  townsCache = [...m.entries()].map(([key, t]) => ({
    id: `city:${key}`,
    kind: 'city' as const,
    label: t.name,
    sub: t.country,
    lat: t.lat / t.n,
    lng: t.lng / t.n,
  }));
  townsFor = hotels;
  return townsCache;
}

/** Towns, airports, countries and hotels matching what was typed, best matches first. */
export function searchPlaces(query: string, hotels: Hotel[], limit = 10): RoadPlace[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const nq = normText(q);
  const out: RoadPlace[] = [];
  const seen = new Set<string>();
  const add = (p: RoadPlace) => {
    if (seen.has(p.id) || out.length >= limit) return;
    seen.add(p.id);
    out.push(p);
  };
  // towns whose name starts with the query come first
  const townList = towns(hotels);
  const startsTown = townList.filter((t) => normText(t.label).startsWith(nq));
  const otherTown = townList.filter((t) => !startsTown.includes(t) && fuzzyMatch(`${t.label} ${t.sub ?? ''}`, q));
  startsTown.slice(0, 5).forEach(add);
  // airports: the code ("LHR") or a name ("Heathrow")
  const ap = /^[a-z]{3}$/i.test(q) ? airportByCode(q) : null;
  const airports = [...(ap ? [ap] : []), ...airportsInText(q)];
  for (const a of airports.slice(0, 2)) add({ id: `airport:${a.code}`, kind: 'airport', label: a.name, sub: `${a.code} airport`, lat: a.lat, lng: a.lng });
  // a country: the middle of its hotels
  const { country } = splitCountry(q, hotels);
  if (country) {
    const inIt = hotels.filter((h) => inCountry(h, country));
    if (inIt.length) {
      const lat = inIt.reduce((s, h) => s + h.lat, 0) / inIt.length;
      const lng = inIt.reduce((s, h) => s + h.lng, 0) / inIt.length;
      const name = inIt.find((h) => canonicalCountry(h.country) === country)?.country ?? country;
      add({ id: `country:${country}`, kind: 'country', label: name, sub: 'Country', lat, lng });
    }
  }
  otherTown.slice(0, 3).forEach(add);
  // hotels by name, best StayOdds first
  const hotelHits = hotels
    .filter((h) => Number.isFinite(h.lat) && fuzzyMatch(h.name, q))
    .sort((a, b) => (computeStayOdds(b).greatStayOdds ?? 0) - (computeStayOdds(a).greatStayOdds ?? 0))
    .slice(0, 5);
  for (const h of hotelHits)
    add({ id: `hotel:${h.id}`, kind: 'hotel', label: h.name, sub: [h.location, h.country].filter(Boolean).join(', '), lat: h.lat, lng: h.lng, hotelId: h.id });
  return out;
}

// ---------- formatting ----------

export function fmtDrive(min: number): string {
  const m = Math.max(0, Math.round(min / 5) * 5);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function fmtKm(km: number): string {
  // the phone's unit, the same as Directions (it said km here and miles there, QA 12 Dec 2026)
  return fmtRoadKm(Math.round(km));
}
