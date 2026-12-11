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
    // Android's own fetch says "okhttp/4.x", which Wikipedia refuses (403), so Around you, the taxi card and the bedside
    // clock never appeared on Android foldables (12 Dec). Android lets the app name itself; iOS already sends StayOdds.
    const ua = 'StayOdds/1.3 (hello@uncharteditinerary.com)';
    const r = await fetch(url, { headers: { Accept: 'application/json', 'Api-User-Agent': ua, ...(Platform.OS === 'android' ? { 'User-Agent': ua } : null) } });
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
const OSM_CATS = Object.keys(OSM) as AroundCategory[];

/** Which of our categories an OpenStreetMap element belongs to, from its tags (one combined query answers them all). */
function osmCategory(tg: Record<string, string>): AroundCategory | null {
  const a = tg.amenity, sh = tg.shop, le = tg.leisure;
  if (a === 'restaurant') return 'food';
  if (a === 'cafe' || sh === 'bakery') return 'coffee';
  if (/^(bar|pub|nightclub|biergarten)$/.test(a || '')) return 'nightlife';
  if (/^(spa|sauna|fitness_centre)$/.test(le || '') || a === 'public_bath' || sh === 'massage') return 'wellness';
  if (sh) return 'shopping';
  if (le || tg.natural || tg.tourism === 'viewpoint') return 'nature';
  return null;
}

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

// a day per hotel: restaurants and parks don't move, and it keeps us light on the free servers
const CAT_CACHE = 'stayodds_around_osm_v2';
const OSM_TTL = 24 * 3600 * 1000;
type OsmByCat = Partial<Record<AroundCategory, NearPlace[]>>;

async function cachedOsm(key: string): Promise<OsmByCat | null> {
  try {
    const raw = await AsyncStorage.getItem(CAT_CACHE);
    const c = raw ? (JSON.parse(raw) as Record<string, { at: number; by: OsmByCat }>) : {};
    const hit = c[key];
    return hit && Date.now() - hit.at < OSM_TTL ? hit.by : null;
  } catch {
    return null;
  }
}

async function keepOsm(key: string, by: OsmByCat): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CAT_CACHE);
    const c = raw ? JSON.parse(raw) : {};
    for (const k of Object.keys(c)) if (Date.now() - c[k].at > OSM_TTL) delete c[k];
    c[key] = { at: Date.now(), by };
    await AsyncStorage.setItem(CAT_CACHE, JSON.stringify(c));
  } catch {
    // fine
  }
}

function fromWiki(p: AroundPlace, cat: AroundCategory): NearPlace {
  return { id: `w${p.id}`, name: p.name, about: p.about, photo: p.photo, lat: p.lat, lng: p.lng, km: p.km, cat };
}

// public Overpass servers (free, no key). They're often full, half down (an HTML error page) or slow, so the query goes
// to all of them at once and the first proper answer wins; the others are cancelled.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

function overpass(body: string, timeoutMs = 20000): Promise<any | null> {
  const ctls = OVERPASS.map(() => new AbortController());
  return new Promise((resolve) => {
    let left = OVERPASS.length;
    let done = false;
    const finish = (v: any | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      ctls.forEach((c) => c.abort());
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    OVERPASS.forEach((url, i) => {
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'StayOdds/1.3 (hotel app; around your hotel)' },
        body: `data=${encodeURIComponent(body)}`,
        signal: ctls[i].signal,
      })
        .then(async (r) => {
          if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return null;
          const j = await r.json();
          return Array.isArray(j?.elements) ? j : null;
        })
        .catch(() => null)
        .then((j) => {
          if (j) finish(j);
          else if (--left === 0) finish(null);
        });
    });
  });
}

/** Every OpenStreetMap category in one request (each with its own radius and its own 60-place cap). null = no server answered. */
async function osmAll(here: LatLng, scale = 1): Promise<OsmByCat | null> {
  const parts = OSM_CATS.map((cat) => {
    const spec = OSM[cat]!;
    const m = Math.min(15000, Math.round(spec.m * scale));
    return `(${spec.q.map((q) => `${q}(around:${m},${here.lat},${here.lng});`).join('')});out center 60;`;
  });
  const j = await overpass(`[out:json][timeout:25];${parts.join('')}`);
  if (!j) return null;
  const by: OsmByCat = {};
  const seen = new Set<string>();
  for (const e of j.elements as any[]) {
    const tg = e?.tags ?? {};
    const cat = osmCategory(tg);
    const name = String(tg['name:en'] || tg.name || '').trim();
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (!cat || !name || typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (OSM_LODGING.has(tg.tourism) || LODGING.test(name)) continue;
    const k = `${cat}:${name.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const kind = tg.amenity || tg.shop || tg.leisure || tg.natural || tg.tourism || '';
    const cuisine = typeof tg.cuisine === 'string' ? tg.cuisine.split(';')[0].replace(/_/g, ' ') : '';
    const base = ABOUT_OSM[kind] || (kind ? kind.replace(/_/g, ' ').replace(/^./, (c: string) => c.toUpperCase()) : null);
    const about = cuisine && cat === 'food' ? `${cuisine.replace(/^./, (c: string) => c.toUpperCase())} ${String(base || '').toLowerCase()}`.trim() : base;
    (by[cat] ??= []).push({ id: `o${e.type?.[0] ?? ''}${e.id}`, name, about, photo: null, lat, lng, km: distanceKm(here, { lat, lng }), cat });
  }
  for (const c of Object.keys(by) as AroundCategory[]) by[c]!.sort((a, b) => a.km - b.km);
  return by;
}

// Photon (komoot's free OpenStreetMap search, no key): the same places, asked category by category with a couple of
// words each. Used when no Overpass server answers, which on a busy evening is often.
const PHOTON: Partial<Record<AroundCategory, { words: string[]; tags: string[] }>> = {
  food: { words: ['restaurant', 'kitchen'], tags: ['amenity:restaurant'] },
  coffee: { words: ['coffee', 'cafe'], tags: ['amenity:cafe'] },
  nightlife: { words: ['bar', 'pub'], tags: ['amenity:bar', 'amenity:pub', 'amenity:nightclub'] },
  shopping: { words: ['market', 'shopping'], tags: ['shop:mall', 'shop:department_store', 'shop:gift', 'shop:clothes', 'shop:boutique', 'amenity:marketplace'] },
  wellness: { words: ['spa', 'massage'], tags: ['leisure:spa', 'shop:massage', 'amenity:public_bath', 'leisure:sauna'] },
  nature: { words: ['park', 'garden'], tags: ['leisure:park', 'leisure:garden', 'leisure:nature_reserve', 'tourism:viewpoint'] },
};

async function photonOne(here: LatLng, cat: AroundCategory, word: string, scale: number): Promise<NearPlace[] | null> {
  const spec = PHOTON[cat]!;
  const m = Math.min(15000, OSM[cat]!.m * scale);
  const dLat = m / 111000;
  const dLng = m / (111000 * Math.max(0.2, Math.cos((here.lat * Math.PI) / 180)));
  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(word)}&lat=${here.lat}&lon=${here.lng}&limit=40&lang=en` +
    `&bbox=${here.lng - dLng},${here.lat - dLat},${here.lng + dLng},${here.lat + dLat}` +
    spec.tags.map((tg) => `&osm_tag=${encodeURIComponent(tg)}`).join('');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'StayOdds/1.3 (hotel app; around your hotel)' }, signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    const out: NearPlace[] = [];
    for (const f of (j?.features ?? []) as any[]) {
      const pr = f?.properties ?? {};
      const [lng, lat] = f?.geometry?.coordinates ?? [];
      const name = String(pr.name || '').trim();
      if (!name || typeof lat !== 'number' || typeof lng !== 'number' || LODGING.test(name)) continue;
      const kind = String(pr.osm_value || '');
      const about = ABOUT_OSM[kind] || (kind ? kind.replace(/_/g, ' ').replace(/^./, (c: string) => c.toUpperCase()) : null);
      out.push({ id: `p${pr.osm_type ?? ''}${pr.osm_id}`, name, about, photo: null, lat, lng, km: distanceKm(here, { lat, lng }), cat });
    }
    return out;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function photonAll(here: LatLng, scale = 1): Promise<OsmByCat | null> {
  const cats = Object.keys(PHOTON) as AroundCategory[];
  const res = await Promise.all(cats.map((c) => Promise.all(PHOTON[c]!.words.map((w) => photonOne(here, c, w, scale)))));
  if (res.every((r) => r.every((x) => x === null))) return null;
  const by: OsmByCat = {};
  cats.forEach((c, i) => {
    const seen = new Set<string>();
    const list = res[i].flatMap((x) => x ?? []).filter((p) => {
      const k = p.name.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (list.length) by[c] = list.sort((a, b) => a.km - b.km);
  });
  return by;
}

const countOf = (by: OsmByCat | null) => (by ? Object.values(by).reduce((n, l) => n + (l?.length ?? 0), 0) : 0);

/**
 * Cafes, restaurants, bars, shops, spas and parks near the hotel: Overpass first (all servers at once, 20 s), with
 * Photon asked at the same time as the fallback. In the countryside (few places) both look four times as far.
 * Cached a day per hotel.
 */
async function osmNear(here: LatLng): Promise<OsmByCat | null> {
  const key = `${here.lat.toFixed(3)},${here.lng.toFixed(3)}`;
  const hit = await cachedOsm(key);
  if (hit) return hit;
  const ask = async (scale: number) => {
    const photon = photonAll(here, scale);
    const op = await osmAll(here, scale);
    return op ?? (await photon);
  };
  let by = await ask(1);
  if (by && countOf(by) < 25) {
    const wide = await ask(4);
    if (countOf(wide) > countOf(by)) by = wide;
  }
  if (by && countOf(by)) await keepOsm(key, by);
  return by;
}

export type AroundSets = Partial<Record<AroundCategory, NearPlace[]>>;

/** Wikipedia's photographed places near the hotel, split into Sights and Nature (fast, so the panel shows them first). */
export async function wikiSets(here: LatLng): Promise<AroundSets> {
  const wiki = (await placesAround(here, 50)).filter((p) => !LODGING.test(`${p.about ?? ''} ${p.name}`));
  const isNature = (p: AroundPlace) => NATURE.test(`${p.about ?? ''} ${p.name}`);
  return { sights: wiki.filter((p) => !isNature(p)).map((p) => fromWiki(p, 'sights')), nature: wiki.filter(isNature).map((p) => fromWiki(p, 'nature')) };
}

/** OpenStreetMap's cafes, restaurants, bars, shops, spas and parks near the hotel. null when no server answered. */
export async function osmSets(here: LatLng): Promise<AroundSets | null> {
  return osmNear(here);
}

/**
 * Put the two together: Nature = Wikipedia's then OpenStreetMap's (no repeats), and Top picks = a mix of the best few
 * of every category (so it isn't the same list as Sights). Categories with nothing in them are left out.
 */
export function mergeSets(wiki: AroundSets, osm: AroundSets | null, limit = 30): AroundSets {
  const out: AroundSets = { ...(osm ?? {}) };
  out.sights = wiki.sights ?? [];
  const names = new Set((wiki.nature ?? []).map((p) => p.name.toLowerCase()));
  out.nature = [...(wiki.nature ?? []), ...((osm?.nature ?? []).filter((p) => !names.has(p.name.toLowerCase())))];
  const take: [AroundCategory, number][] = [['sights', 4], ['nature', 2], ['food', 2], ['coffee', 2], ['nightlife', 1], ['shopping', 1], ['wellness', 1]];
  const top: NearPlace[] = [];
  for (const [c, n] of take) top.push(...(out[c] ?? []).slice(0, n));
  out.top = top.sort((a, b) => Number(Boolean(b.photo)) - Number(Boolean(a.photo)) || a.km - b.km);
  for (const c of Object.keys(out) as AroundCategory[]) {
    out[c] = (out[c] ?? []).slice(0, limit);
    if (!out[c]!.length) delete out[c];
  }
  return out;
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
