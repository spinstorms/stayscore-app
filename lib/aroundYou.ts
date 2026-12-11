import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import type { TripCollection } from './store';
import type { Hotel } from './types';
import { SHOWCASE_ID } from './demoTrip';
import { distanceKm, getCurrentLocation, getLastLocation, type LatLng } from './nearby';
import { daysBetween, readAllTripMeta, todayIso, tripStartDate, tripStopDates } from './packing';

/**
 * "Around you" when you've arrived (Oliver 11 Dec, landing in Iceland): once the phone is within 30 km of one of your
 * trip's hotels, suggest places to visit near where you are, with real photos, like Wanderlog's nearby suggestions.
 * Source: Wikipedia's free GeoSearch (no key, no cost), asked from the phone itself, so none of our bandwidth is used.
 * Answers are kept for 6 hours per ~2 km square.
 */

export interface AroundPlace {
  id: string;
  name: string;
  about: string | null;
  photo: string;
  lat: number;
  lng: number;
  km: number;
  url: string;
}

// v2: hotels and lodging are dropped from the list (Oliver 11 Dec)
const CACHE_KEY = 'stayodds_around_you_v2';
const TTL = 6 * 3600 * 1000;

// not things to visit: people, companies, schools, sports clubs, transport, admin areas
const SKIP = /\b(company|corporation|school|college|university|football|club|politician|businessman|airline|railway station|bus station|disambiguation|municipality|constituency|electoral|road|street|highway|motorway|hospital|bank|band|album|song|ship|aircraft|census|region|county|district|capital region|province|parish|shopping (mall|centre|center)|mall)\b/i;

/** The trip hotel the phone is near (within 30 km), and where the phone is. */
export async function whereOnTrip(trips: TripCollection[], hotels: Hotel[], fresh = false): Promise<{ here: LatLng; stay: Hotel } | null> {
  const here = (fresh ? await getCurrentLocation() : null) ?? (await getLastLocation()) ?? (await getCurrentLocation());
  if (!here) return null;
  const byId = new Map(hotels.map((h) => [h.id, h]));
  let best: Hotel | null = null;
  let bd = Infinity;
  for (const tr of trips) {
    for (const id of tr.hotelIds) {
      const h = byId.get(id);
      if (!h || typeof h.lat !== 'number' || typeof h.lng !== 'number') continue;
      const d = distanceKm(here, { lat: h.lat, lng: h.lng });
      if (d < bd) { bd = d; best = h; }
    }
  }
  // 30 km: at the place, not just in the same country (a London hotel on a trip mustn't trigger it at home in Windsor)
  return best && bd <= 30 ? { here, stay: best } : null;
}

export async function placesAround(here: LatLng, limit = 12): Promise<AroundPlace[]> {
  const cell = `${here.lat.toFixed(2)},${here.lng.toFixed(2)}`;
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const c = raw ? (JSON.parse(raw) as Record<string, { at: number; list: AroundPlace[] }>) : {};
    const hit = c[cell];
    if (hit && Date.now() - hit.at < TTL) return hit.list.slice(0, limit);
  } catch {
    // ask again
  }
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
    `&generator=geosearch&ggscoord=${here.lat}%7C${here.lng}&ggsradius=10000&ggslimit=50` +
    '&prop=pageimages%7Ccoordinates%7Cdescription%7Cinfo&inprop=url&piprop=thumbnail&pithumbsize=640';
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', 'Api-User-Agent': 'StayOdds/1.3 (hello@uncharteditinerary.com)' } });
    if (!r.ok) return [];
    const j = await r.json();
    const pages: any[] = Object.values(j?.query?.pages ?? {});
    const list: AroundPlace[] = pages
      .filter((p) => p?.thumbnail?.source && p?.coordinates?.[0] && !SKIP.test(`${p.description ?? ''} ${p.title ?? ''}`) && !LODGING.test(`${p.description ?? ''} ${p.title ?? ''}`))
      .map((p) => {
        const lat = p.coordinates[0].lat, lng = p.coordinates[0].lon;
        return {
          id: String(p.pageid),
          name: String(p.title),
          about: p.description ? String(p.description).replace(/^./, (c: string) => c.toUpperCase()) : null,
          photo: String(p.thumbnail.source),
          lat,
          lng,
          km: distanceKm(here, { lat, lng }),
          url: String(p.fullurl || `https://en.wikipedia.org/?curid=${p.pageid}`),
        };
      })
      // nearest first, but a photo-rich landmark a little further out still makes the list
      .sort((a, b) => a.km - b.km);
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      const c = raw ? JSON.parse(raw) : {};
      for (const k of Object.keys(c)) if (Date.now() - c[k].at > TTL) delete c[k];
      c[cell] = { at: Date.now(), list };
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(c));
    } catch {
      // fine
    }
    return list.slice(0, limit);
  } catch {
    return [];
  }
}

/** Walking / driving directions in the phone's own maps app. */
export function openDirections(p: { lat: number; lng: number; name: string }) {
  const q = encodeURIComponent(p.name);
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${q}`
      : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  void Linking.openURL(url).catch(() => undefined);
}

export const fmtKm = (km: number) => {
  const miles = /^en-(GB|US)/.test(Intl.DateTimeFormat().resolvedOptions().locale || '');
  if (miles) {
    const mi = km * 0.621371;
    return mi < 0.2 ? `${Math.round(mi * 1760)} yd` : `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
  }
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
};

// ---------------------------------------------------------------- categories (Map tab, Oliver 11 Dec)

export type AroundCategory = 'top' | 'food' | 'coffee' | 'sights' | 'nature' | 'nightlife' | 'shopping' | 'wellness';

/** The chips, in order, with an icon and a colour for the map dots and list tiles. Labels go through t() on screen. */
export const AROUND_CATEGORIES: { key: AroundCategory; label: string; icon: string; color: string }[] = [
  { key: 'top', label: 'Top picks', icon: 'sparkles', color: '#E8501A' },
  { key: 'food', label: 'Food', icon: 'restaurant', color: '#D9480F' },
  { key: 'coffee', label: 'Coffee', icon: 'cafe', color: '#8B5A2B' },
  { key: 'sights', label: 'Sights', icon: 'camera', color: '#1D4ED8' },
  { key: 'nature', label: 'Nature', icon: 'leaf', color: '#15803D' },
  { key: 'nightlife', label: 'Nightlife', icon: 'wine', color: '#7C3AED' },
  { key: 'shopping', label: 'Shopping', icon: 'bag-handle', color: '#BE185D' },
  { key: 'wellness', label: 'Wellness', icon: 'water', color: '#0E7490' },
];

/** A place in a category: Wikipedia places carry a photo; OpenStreetMap ones (cafes, bars…) may not. */
export interface NearPlace {
  id: string;
  name: string;
  about: string | null;
  photo: string | null;
  lat: number;
  lng: number;
  km: number;
  cat: AroundCategory;
}

// hotels and other places to stay are never suggested: you're already staying somewhere
const LODGING = /\b(hotel|hostel|motel|guest ?house|guesthouse|bed and breakfast|b&b|aparthotel|apartments?|lodge|resort|inn|campsite|camping)\b/i;
const NATURE = /\b(park|garden|gardens|waterfall|falls|beach|mountain|volcano|glacier|lake|lagoon|river|forest|nature reserve|reserve|hill|cliff|cliffs|bay|island|canyon|gorge|cave|crater|hot spring|geyser|valley|wood|woods|botanical)\b/i;

const OSM_LODGING = new Set(['hotel', 'hostel', 'motel', 'guest_house', 'apartment', 'chalet', 'camp_site', 'caravan_site', 'alpine_hut']);

/** Overpass (OpenStreetMap, free, no key) filters per category, and how far to look. */
const OSM: Partial<Record<AroundCategory, { q: string[]; m: number }>> = {
  food: { q: ['nwr["amenity"="restaurant"]["name"]'], m: 1500 },
  coffee: { q: ['nwr["amenity"="cafe"]["name"]', 'nwr["shop"="bakery"]["name"]'], m: 1500 },
  nightlife: { q: ['nwr["amenity"~"^(bar|pub|nightclub|biergarten)$"]["name"]'], m: 2000 },
  shopping: { q: ['nwr["shop"~"^(mall|department_store|clothes|boutique|gift|books|jewelry|art|craft|chocolate|wine|deli|antiques|shoes|perfumery)$"]["name"]'], m: 2000 },
  wellness: { q: ['nwr["leisure"~"^(spa|sauna)$"]["name"]', 'nwr["amenity"="public_bath"]["name"]', 'nwr["shop"="massage"]["name"]', 'nwr["leisure"="fitness_centre"]["name"]'], m: 4000 },
  nature: { q: ['nwr["leisure"~"^(park|nature_reserve|garden)$"]["name"]', 'nwr["natural"~"^(beach|peak|waterfall|volcano|hot_spring|cave_entrance|bay)$"]["name"]', 'nwr["tourism"="viewpoint"]["name"]'], m: 6000 },
};

const ABOUT_OSM: Record<string, string> = {
  restaurant: 'Restaurant',
  cafe: 'Cafe',
  bakery: 'Bakery',
  bar: 'Bar',
  pub: 'Pub',
  nightclub: 'Nightclub',
  biergarten: 'Beer garden',
  spa: 'Spa',
  sauna: 'Sauna',
  public_bath: 'Baths',
  massage: 'Massage',
  fitness_centre: 'Gym',
  park: 'Park',
  nature_reserve: 'Nature reserve',
  garden: 'Garden',
  beach: 'Beach',
  peak: 'Peak',
  waterfall: 'Waterfall',
  volcano: 'Volcano',
  hot_spring: 'Hot spring',
  cave_entrance: 'Cave',
  viewpoint: 'Viewpoint',
  mall: 'Shopping centre',
  department_store: 'Department store',
};

const CAT_CACHE = 'stayodds_around_cat_v1';

async function cached(key: string): Promise<NearPlace[] | null> {
  try {
    const raw = await AsyncStorage.getItem(CAT_CACHE);
    const c = raw ? (JSON.parse(raw) as Record<string, { at: number; list: NearPlace[] }>) : {};
    const hit = c[key];
    return hit && Date.now() - hit.at < TTL ? hit.list : null;
  } catch {
    return null;
  }
}

async function keep(key: string, list: NearPlace[]): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CAT_CACHE);
    const c = raw ? JSON.parse(raw) : {};
    for (const k of Object.keys(c)) if (Date.now() - c[k].at > TTL) delete c[k];
    c[key] = { at: Date.now(), list };
    await AsyncStorage.setItem(CAT_CACHE, JSON.stringify(c));
  } catch {
    // fine
  }
}

function fromWiki(p: AroundPlace, cat: AroundCategory): NearPlace {
  return { id: `w${p.id}`, name: p.name, about: p.about, photo: p.photo, lat: p.lat, lng: p.lng, km: p.km, cat };
}

// public Overpass servers (free, no key); they're often full or half down (an HTML error page), so the next is tried
const OVERPASS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];

async function overpass(body: string): Promise<any | null> {
  for (const url of OVERPASS) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'StayOdds/1.3 (hotel app; around your hotel)' },
        body: `data=${encodeURIComponent(body)}`,
        signal: ctl.signal,
      });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
        const j = await r.json();
        if (Array.isArray(j?.elements)) return j;
      }
    } catch {
      // next server
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** null when no Overpass server answered (not the same as nothing there) */
async function fromOsm(here: LatLng, cat: AroundCategory, scale = 1): Promise<NearPlace[] | null> {
  const spec = OSM[cat];
  if (!spec) return [];
  const m = Math.min(15000, Math.round(spec.m * scale));
  const body = `[out:json][timeout:20];(${spec.q.map((q) => `${q}(around:${m},${here.lat},${here.lng});`).join('')});out center 80;`;
  try {
    const j = await overpass(body);
    if (!j) return null;
    const seen = new Set<string>();
    const out: NearPlace[] = [];
    for (const e of (j?.elements ?? []) as any[]) {
      const tg = e?.tags ?? {};
      const name = String(tg['name:en'] || tg.name || '').trim();
      const lat = e.lat ?? e.center?.lat;
      const lng = e.lon ?? e.center?.lon;
      if (!name || typeof lat !== 'number' || typeof lng !== 'number') continue;
      if (OSM_LODGING.has(tg.tourism) || LODGING.test(name)) continue;
      const k = name.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      const kind = tg.amenity || tg.shop || tg.leisure || tg.natural || tg.tourism || '';
      const cuisine = typeof tg.cuisine === 'string' ? tg.cuisine.split(';')[0].replace(/_/g, ' ') : '';
      const base = ABOUT_OSM[kind] || (kind ? kind.replace(/_/g, ' ').replace(/^./, (c: string) => c.toUpperCase()) : null);
      const about = cuisine && cat === 'food' ? `${cuisine.replace(/^./, (c: string) => c.toUpperCase())} ${String(base || '').toLowerCase()}`.trim() : base;
      out.push({ id: `o${e.type?.[0] ?? ''}${e.id}`, name, about, photo: null, lat, lng, km: distanceKm(here, { lat, lng }), cat });
    }
    return out.sort((a, b) => a.km - b.km);
  } catch {
    return null;
  }
}

/** In a city a short walk is plenty; in the countryside (few places) look four times as far. */
async function osmNear(here: LatLng, cat: AroundCategory): Promise<NearPlace[] | null> {
  const first = await fromOsm(here, cat);
  if (first === null || first.length >= 5) return first;
  const wide = await fromOsm(here, cat, 4);
  return wide && wide.length > first.length ? wide : first;
}

/**
 * Places in one category around a point (the hotel you're staying at): Top picks and Sights are Wikipedia's
 * photographed places (as on the board), Nature mixes those with OpenStreetMap parks and viewpoints, and Food, Coffee,
 * Nightlife, Shopping and Wellness come from OpenStreetMap. All free, no keys, asked from the phone, kept 6 hours.
 */
export async function placesByCategory(here: LatLng, cat: AroundCategory, limit = 30): Promise<NearPlace[] | null> {
  const key = `${cat}:${here.lat.toFixed(2)},${here.lng.toFixed(2)}`;
  const hit = await cached(key);
  if (hit) return hit.slice(0, limit);
  const wiki = cat === 'top' || cat === 'sights' || cat === 'nature' ? (await placesAround(here, 50)).filter((p) => !LODGING.test(`${p.about ?? ''} ${p.name}`)) : [];
  let list: NearPlace[];
  if (cat === 'top') list = wiki.map((p) => fromWiki(p, NATURE.test(`${p.about ?? ''} ${p.name}`) ? 'nature' : 'sights'));
  else if (cat === 'sights') list = wiki.filter((p) => !NATURE.test(`${p.about ?? ''} ${p.name}`)).map((p) => fromWiki(p, 'sights'));
  else if (cat === 'nature') {
    const w = wiki.filter((p) => NATURE.test(`${p.about ?? ''} ${p.name}`)).map((p) => fromWiki(p, 'nature'));
    const names = new Set(w.map((p) => p.name.toLowerCase()));
    const osm = await osmNear(here, 'nature');
    if (osm === null && !w.length) return null;
    list = [...w, ...(osm ?? []).filter((p) => !names.has(p.name.toLowerCase()))];
  } else {
    const osm = await osmNear(here, cat);
    if (osm === null) return null;
    list = osm;
  }
  if (list.length) await keep(key, list);
  return list.slice(0, limit);
}

/**
 * The stay to show "Around" for on the Map tab: a trip stop you're staying at today, or arriving at today or tomorrow
 * (from the Trip Planner's dates); otherwise one of your trip's hotels within 30 km of the phone. Not the example trip
 * by dates (it's always in the future), but it counts by place, like the board.
 */
export async function aroundStay(trips: TripCollection[], hotels: Hotel[]): Promise<{ stay: Hotel; when: 'now' | 'today' | 'tomorrow' | 'near' } | null> {
  if (!hotels.length) return null;
  const meta = await readAllTripMeta();
  const today = todayIso();
  let soon: { stay: Hotel; when: 'today' | 'tomorrow' } | null = null;
  for (const tr of trips) {
    if (tr.id === SHOWCASE_ID || !tr.hotelIds.length) continue;
    const start = tripStartDate(meta[tr.id]);
    for (const s of tripStopDates(tr, meta[tr.id], hotels, start)) {
      if (typeof s.hotel.lat !== 'number' || typeof s.hotel.lng !== 'number') continue;
      if (s.checkIn < today && today < s.checkOut) return { stay: s.hotel, when: 'now' };
      const d = daysBetween(today, s.checkIn);
      if (d === 0) return { stay: s.hotel, when: 'today' };
      if (d === 1 && !soon) soon = { stay: s.hotel, when: 'tomorrow' };
    }
  }
  if (soon) return soon;
  const w = await whereOnTrip(trips, hotels).catch(() => null);
  return w ? { stay: w.stay, when: 'near' } : null;
}
