import AsyncStorage from '@react-native-async-storage/async-storage';
import { fmtNearKm } from './units';
import { Linking, Platform } from 'react-native';
import type { TripCollection } from './store';
import type { Hotel } from './types';
import { SHOWCASE_ID } from './demoTrip';
import { distanceKm, getCurrentLocation, getLastLocation, type LatLng } from './nearby';
import { SUBJECT, type SubjectKey } from './palette';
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
const SKIP = /\b(company|corporation|school|college|university|football|club|politician|businessman|airline|railway station|bus station|disambiguation|municipality|constituency|electoral|road|street|highway|motorway|hospital|bank|band|album|song|ship|aircraft|census|region|county|district|capital region|province|parish|shopping (mall|centre|center)|mall|m[eé]tro station|subway station|transit station|mrt station|tram stop|station in|accident|crash|incident|massacre|attack|government of|ministry|embassy|former (country|state|empire)|airport|airfield|air base|(18|19|20)\d\d\s?[–-]\s?(18|19|20)\d\d)\b/i;

// the town itself is not a sight ("City in Thailand"), but "Museum in New York City" is
const PLACE = /^(the )?(\w+ )?(city|town|village|commune|settlement|island country|country) (in|of|on)\b/i;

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
      .filter((p) => p?.thumbnail?.source && p?.coordinates?.[0] && !SKIP.test(`${p.description ?? ''} ${p.title ?? ''}`) && !PLACE.test(p.description ?? '') && !LODGING.test(`${p.description ?? ''} ${p.title ?? ''}`))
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

/** what is worth going to see, by Wikipedia's own short description (or the name) */
const SEE = /\b(islands?|isles?|islets?|beach|temple|shrine|pagoda|museum|galler(y|ies)|palace|castle|fort|fortress|citadel|park|gardens?|lake|lagoon|mountain|volcano|peak|waterfalls?|canyon|gorge|cave|hot springs?|glacier|reef|marine reserve|nature reserve|church|cathedral|basilica|abbey|monastery|mosque|market|bazaar|souk|square|plaza|tower|bridge|monument|memorial|statue|lighthouse|ruins|archaeological|amphitheatre|theme park|amusement park|zoo|aquarium|opera house|concert hall|vineyard|viewpoint|pier|promenade|landmark|observation|skyscraper|bay|cape|national park|world heritage|tourist attraction|historic)\b/i;
const NOT_SEE = /\b(atoll|airport|air base|station|school|university|college|hospital|hotel|resort|accident|crash|battle|bombing|earthquake|company|bank|embassy|consulate|council|district|province|regency|subdistrict|parish|constituency|municipality|diocese|archdiocese|stadium|football|railway|road|motorway|prison|headquarters|ministry|department|agency|organi[sz]ation|society|newspaper|television|radio|shipwreck|language|people|sea|ocean|gulf|strait|continent|peninsula|archipelago of|country|state in|capital)\b/i;
/** round a whole city the best known articles are its districts and companies, and New York and Tokyo had no sights at all: so only pages that speak of these */
const WORTH = ' (landmark OR museum OR temple OR palace OR castle OR cathedral OR mosque OR beach OR "tourist attraction" OR monument OR garden)';
/** in a list that should make you want to go */
const DULL = /\b(camp|informal settlement|suburb|neighbou?rhood|naval|military|barracks|cemetery|mall|shopping|residential|office|apartment|under construction|proposed|demolished|destroyed|former)\b/i;
/** never a night picture, a satellite one or a drawing (Oliver: "light and airy", never night shots): London's came at dusk. The file's own name tells */
const DARK = /night|noche|nacht|nuit|notte|noite|dusk|evening|sunset|sunrise|twilight|illuminat|blue[ _]hour|landsat|satellite|sentinel|iss0|locator|_map|logo|coat_of|black[ _]and[ _]white|\.svg|\b1[89]\d\d\b/i;
/** taken after dark though nothing in the file's name says so (seen on 2 Jan 2027) */
const AFTER_DARK = ['Westminster Cathedral', 'Universal Studios Singapore', '3Arena'];
const SIGHTS_KEY = 'stayodds_known_sights_v4';
/** maps, flags and crests are not photos of a place ("Alif_Alif_Atoll.jpg" is a chart), and a museum's old black and white picture says little about a trip */
const DRAWING = /\.svg|\.gif|\.png$|map|locat|flag|coat|logo|seal_of|emblem|diagram|plan_of|atoll\.jpe?g|tropenmuseum|kitlv|bundesarchiv|(?:^|[^0-9])1[89]\d\d(?:[^0-9]|$)/i;

/** A real photo of a place whose article has none: Wikimedia's own library, only when the picture's title starts with the place ("... visits Thoddoo" was a crowd at an opening). */
async function commonsPhoto(name: string, ua: string): Promise<string> {
  const r = await fetch(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrnamespace=6&gsrlimit=5' +
      `&gsrsearch=${encodeURIComponent(`filetype:bitmap filemime:jpeg "${name}" -map -logo -flag`)}&prop=imageinfo&iiprop=url%7Csize&iiurlwidth=640`,
    { headers: { Accept: 'application/json', 'Api-User-Agent': ua, ...(Platform.OS === 'android' ? { 'User-Agent': ua } : null) } },
  );
  if (!r.ok) return '';
  const found: any[] = ((await r.json())?.query?.pages ?? []).filter((p: any) => String(p.title).toLowerCase().startsWith(`file:${name.toLowerCase()}`) && !DRAWING.test(String(p.title).replace(/\.jpe?g$/i, '')));
  return String(found[0]?.imageinfo?.[0]?.thumburl ?? '');
}

/**
 * The best-known sights round a hotel, the most famous first: close by in a city, up to 30 km out by the sea or in the
 * wild (Oliver, 27 Dec 2026: "the Gili Islands were nearby, so you need to do a bit more research into what is around the
 * hotels"). Wikipedia, free and without a key, asked from the phone when a hotel is opened and kept for 30 days.
 */
export async function knownSights(here: LatLng, limit = 8, /** from an airport: the whole town and round it at once, not the fields beside the runway */ wide = false): Promise<AroundPlace[]> {
  const cell = `${here.lat.toFixed(2)},${here.lng.toFixed(2)}${wide ? 'w4' : ''}`;
  const keep = 30 * 24 * 3600 * 1000;
  try {
    const c = JSON.parse((await AsyncStorage.getItem(SIGHTS_KEY)) || '{}') as Record<string, { at: number; list: AroundPlace[] }>;
    if (c[cell] && Date.now() - c[cell].at < keep) return c[cell].list.slice(0, limit);
  } catch {
    // ask again
  }
  const ua = 'StayOdds/1.3 (hello@uncharteditinerary.com)';
  const ask = async (metres: number): Promise<AroundPlace[]> => {
    const r = await fetch(
      'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search' +
        `&gsrsearch=${encodeURIComponent(`nearcoord:${metres}m,${here.lat.toFixed(4)},${here.lng.toFixed(4)}${wide ? WORTH : ''}`)}&gsrsort=incoming_links_desc&gsrlimit=50&gsrnamespace=0` +
        '&prop=pageimages%7Ccoordinates%7Cdescription%7Cinfo&inprop=url&piprop=thumbnail&pithumbsize=640&pilimit=max&colimit=max',
      { headers: { Accept: 'application/json', 'Api-User-Agent': ua, ...(Platform.OS === 'android' ? { 'User-Agent': ua } : null) } },
    );
    if (!r.ok) throw new Error(String(r.status));
    const pages: any[] = (await r.json())?.query?.pages ?? [];
    return pages
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
      .filter((p) => p?.coordinates?.[0] && SEE.test(`${p.description ?? ''} ${p.title}`) && !NOT_SEE.test(`${p.description ?? ''} ${p.title}`))
      .map((p) => {
        const at = { lat: Number(p.coordinates[0].lat), lng: Number(p.coordinates[0].lon) };
        return {
          id: String(p.pageid),
          // "Maalhos (Alif Alif Atoll)": the name without what is in brackets
          name: String(p.title).replace(/\s*\([^)]*\)\s*$/, ''),
          about: p.description ? String(p.description).replace(/^./, (c: string) => c.toUpperCase()) : null,
          photo: DRAWING.test(String(p.thumbnail?.source ?? '').split('/').pop() ?? '') ? '' : String(p.thumbnail?.source ?? ''),
          ...at,
          km: distanceKm(here, at),
          url: String(p.fullurl || `https://en.wikipedia.org/?curid=${p.pageid}`),
        };
      })
      .filter((p) => p.km <= (metres / 1000) * 1.05 && p.km > 0.15);
  };
  let list = await ask(wide ? 30000 : 4000);
  if (!wide && list.length < 5) {
    const far = await ask(30000);
    list = [...list, ...far.filter((x) => !list.some((y) => y.id === x.id))];
  }
  if (wide) list = list.filter((x) => x.photo && !AFTER_DARK.includes(x.name) && !DARK.test(decodeURIComponent(x.photo).replace(/_/g, ' ').replace(/^.*\//, '') + decodeURIComponent(x.photo).replace(/^.*\//, '')) && !DULL.test(`${x.about ?? ''} ${x.name}`));
  list = list.slice(0, 12);
  for (const p of list.filter((x) => !x.photo).slice(0, 3)) p.photo = await commonsPhoto(p.name, ua).catch(() => '');
  try {
    const c = JSON.parse((await AsyncStorage.getItem(SIGHTS_KEY)) || '{}');
    for (const k of Object.keys(c)) if (Date.now() - c[k].at > keep) delete c[k];
    c[cell] = { at: Date.now(), list };
    await AsyncStorage.setItem(SIGHTS_KEY, JSON.stringify(c));
  } catch {
    // fine
  }
  return list.slice(0, limit);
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

// the phone's unit setting, like Directions and Road trip (lib/units.ts); one rule for every place list
export const fmtKm = (km: number) => fmtNearKm(km);

// ---------------------------------------------------------------- categories (Map tab, Oliver 11 Dec)

export type AroundCategory = 'top' | 'food' | 'coffee' | 'sights' | 'nature' | 'nightlife' | 'shopping' | 'wellness';

/** The chips, in order, with an icon and the palette colour of their subject (lib/palette.ts) for the map dots and list
 * tiles: eating and drinking is wine, water is blue, no subject is plain ink. Plain white vanished on the white list, so
 * shops and parks had no tile while their neighbours did (Oliver's iPad, 28 Dec 2026). Labels go through t() on screen. */
const cat = (key: AroundCategory, label: string, icon: string, about: SubjectKey) => ({ key, label, icon, color: about === 'plain' ? '#33505A' : (SUBJECT[about].bg as string), ink: about === 'plain' ? '#FFFFFF' : (SUBJECT[about].ink as string) });
export const AROUND_CATEGORIES: { key: AroundCategory; label: string; icon: string; color: string; ink: string }[] = [
  cat('top', 'Top picks', 'sparkles', 'ours'),
  cat('food', 'Food', 'restaurant', 'food'),
  cat('coffee', 'Coffee', 'cafe', 'food'),
  cat('sights', 'Sights', 'camera', 'plain'),
  cat('nature', 'Nature', 'leaf', 'plain'),
  cat('nightlife', 'Nightlife', 'wine', 'food'),
  cat('shopping', 'Shopping', 'bag-handle', 'plain'),
  cat('wellness', 'Wellness', 'water', 'water'),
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
const CAT_CACHE = 'stayodds_around_osm_v3';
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

// Two free OpenStreetMap services, no keys. Nominatim (OpenStreetMap's own search) answers "cafe" inside a box in
// under a second and is up when the Overpass servers aren't (12 Dec: Overpass timing out or 502 most of the evening),
// so it goes first, one request a second as its rules ask. Overpass then fills in only the categories still empty.
// Nominatim's usage policy: name the app and a way to reach us (no personal email), at most one request a second,
// and cache the answers. Overpass gets the same.
const UA = 'StayOdds/1.3 (hotel app, places around your hotel; +https://stayodds.com)';
const REFERER = 'https://stayodds.com/';
const NOMINATIM: Partial<Record<AroundCategory, string[]>> = {
  food: ['restaurant'],
  coffee: ['cafe', 'bakery'],
  nightlife: ['bar', 'pub'],
  shopping: ['mall', 'department store', 'boutique'],
  wellness: ['spa', 'sauna', 'massage'],
  nature: ['park', 'garden', 'viewpoint', 'waterfall'],
};
const NOMI_CATS = Object.keys(NOMINATIM) as AroundCategory[];
const NOMI_KIND_CAT: Record<string, AroundCategory> = { restaurant: 'food', fast_food: 'food', food_court: 'food', cafe: 'coffee', bakery: 'coffee', bar: 'nightlife', pub: 'nightlife', nightclub: 'nightlife', biergarten: 'nightlife', spa: 'wellness', sauna: 'wellness', massage: 'wellness', public_bath: 'wellness', fitness_centre: 'wellness' };

let nomiNext = 0;
/** Nominatim's rule: at most one request a second from an app. Every caller waits its turn. */
async function nomiTurn(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nomiNext);
  nomiNext = at + 1100;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

function boxAround(here: LatLng, m: number) {
  const dLat = m / 111000;
  const dLng = m / (111000 * Math.max(0.2, Math.cos((here.lat * Math.PI) / 180)));
  return { w: here.lng - dLng, e: here.lng + dLng, s: here.lat - dLat, n: here.lat + dLat };
}

/** What OpenStreetMap's own search finds for a word or a place name, in a box round a point. Throws when it doesn't answer. */
export async function nominatimSearch(q: string, here: LatLng, m: number): Promise<any[]> {
  await nomiTurn();
  const b = boxAround(here, m);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=40&bounded=1&accept-language=en&viewbox=${b.w.toFixed(5)},${b.n.toFixed(5)},${b.e.toFixed(5)},${b.s.toFixed(5)}`,
      { headers: { Accept: 'application/json', 'User-Agent': UA, Referer: REFERER }, signal: ctl.signal }
    );
    if (!r.ok) throw new Error(`nominatim ${r.status}`);
    const j = await r.json();
    return Array.isArray(j) ? j : [];
  } finally {
    clearTimeout(timer);
  }
}

function aboutOf(kind: string, cuisine?: string, cat?: AroundCategory): string | null {
  const base = ABOUT_OSM[kind] || (kind ? kind.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : null);
  const cu = typeof cuisine === 'string' ? cuisine.split(';')[0].replace(/_/g, ' ') : '';
  return cu && cat === 'food' ? `${cu.replace(/^./, (c) => c.toUpperCase())} ${String(base || '').toLowerCase()}`.trim() : base;
}

async function nominatimOne(here: LatLng, cat: AroundCategory, word: string, m: number): Promise<NearPlace[] | null> {
  await nomiTurn();
  const b = boxAround(here, m);
  const url =
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(word)}&format=jsonv2&limit=40&bounded=1&accept-language=en&extratags=1` +
    `&viewbox=${b.w.toFixed(5)},${b.n.toFixed(5)},${b.e.toFixed(5)},${b.s.toFixed(5)}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA, Referer: REFERER }, signal: ctl.signal });
    if (!r.ok) {
      if (__DEV__) console.log('[around] nominatim', word, r.status);
      return null;
    }
    const j = (await r.json()) as any[];
    const out: NearPlace[] = [];
    for (const e of Array.isArray(j) ? j : []) {
      const name = String(e?.name || '').trim();
      const lat = Number(e?.lat);
      const lng = Number(e?.lon);
      const kind = String(e?.type || '');
      if (!name || !isFinite(lat) || !isFinite(lng) || LODGING.test(name) || OSM_LODGING.has(kind)) continue;
      // "bar" also finds a "Wine Bar and Restaurant" tagged as a bar: file it by its tag, not the word asked
      const c = NOMI_KIND_CAT[kind] ?? (e?.category === 'shop' ? 'shopping' : cat);
      out.push({ id: `n${String(e?.osm_type ?? '')[0] ?? ''}${e?.osm_id}`, name, about: aboutOf(kind, e?.extratags?.cuisine, c), photo: null, lat, lng, km: distanceKm(here, { lat, lng }), cat: c });
    }
    if (__DEV__) console.log('[around] nominatim', word, out.length);
    return out;
  } catch (err) {
    if (__DEV__) console.log('[around] nominatim failed', word, String(err));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// public Overpass servers (free, no key). They're often full, half down (an HTML error page) or slow, so the query goes
// to all of them at once and the first proper answer wins; the others are cancelled.
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

export function overpass(body: string, timeoutMs = 20000): Promise<any | null> {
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
      // a full server says so at once and asks to be tried again a little later: twice, waiting longer each time
      const go = (tries: number): Promise<any | null> =>
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': UA, Referer: REFERER },
          body: `data=${encodeURIComponent(body)}`,
          signal: ctls[i].signal,
        }).then(async (r) => {
          if (r.status === 429 || (r.status >= 502 && r.status <= 504)) {
            if (__DEV__) console.log('[around] overpass busy', url, r.status, tries);
            if (tries >= 2) return null;
            await new Promise((ok) => setTimeout(ok, tries ? 4000 : 1500));
            return done ? null : go(tries + 1);
          }
          if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) {
            if (__DEV__) console.log('[around] overpass', url, r.status);
            return null;
          }
          const j = await r.json();
          return Array.isArray(j?.elements) && j.elements.length ? j : null;
        });
      go(0)
        .catch(() => null)
        .then((j) => {
          if (j) finish(j);
          else if (--left === 0) finish(null);
        });
    });
  });
}

/** The given categories from Overpass in one light query (a box, not a circle: much quicker on the servers). */
async function overpassCats(here: LatLng, cats: AroundCategory[], scale: number): Promise<OsmByCat | null> {
  if (!cats.length) return {};
  const parts = cats.map((cat) => {
    const spec = OSM[cat]!;
    const b = boxAround(here, Math.min(15000, Math.round(spec.m * scale)));
    const bb = `(${b.s.toFixed(5)},${b.w.toFixed(5)},${b.n.toFixed(5)},${b.e.toFixed(5)})`;
    return `(${spec.q.map((q) => `${q}${bb};`).join('')});out center 40;`;
  });
  const j = await overpass(`[out:json][timeout:18];${parts.join('')}`);
  if (__DEV__) console.log('[around] overpass', cats.join(','), j ? j.elements.length : 'no answer');
  if (!j) return null;
  const by: OsmByCat = {};
  for (const e of j.elements as any[]) {
    const tg = e?.tags ?? {};
    const cat = osmCategory(tg);
    const name = String(tg['name:en'] || tg.name || '').trim();
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    if (!cat || !name || typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (OSM_LODGING.has(tg.tourism) || LODGING.test(name)) continue;
    const kind = tg.amenity || tg.shop || tg.leisure || tg.natural || tg.tourism || '';
    (by[cat] ??= []).push({ id: `o${e.type?.[0] ?? ''}${e.id}`, name, about: aboutOf(kind, tg.cuisine, cat), photo: null, lat, lng, km: distanceKm(here, { lat, lng }), cat });
  }
  return by;
}

function addTo(by: OsmByCat, more: NearPlace[]) {
  for (const p of more) {
    const list = (by[p.cat] ??= []);
    const k = p.name.toLowerCase();
    if (!list.some((q) => q.name.toLowerCase() === k)) list.push(p);
  }
  for (const c of Object.keys(by) as AroundCategory[]) by[c]!.sort((a, b) => a.km - b.km);
}

/**
 * Cafes, restaurants, bars, shops, spas and parks near the hotel. Nominatim first, category by category (food and
 * coffee first), each one passed on as soon as it lands; in the countryside (few places) it looks four times as far.
 * Then Overpass for whatever is still empty. Gives up after `deadlineMs`, keeping what it has. Cached a day per hotel.
 */
// a hotel already being looked up (the panel closed and opened again, or two screens at once): share that lookup
const inFlight = new Map<string, { by: OsmByCat; listeners: Set<(by: OsmByCat, done: boolean) => void>; done: Promise<void> }>();

async function osmNear(here: LatLng, onUpdate: (by: OsmByCat, done: boolean) => void, deadlineMs: number): Promise<void> {
  const key = `${here.lat.toFixed(3)},${here.lng.toFixed(3)}`;
  const hit = await cachedOsm(key);
  if (hit) {
    onUpdate(hit, true);
    return;
  }
  const running = inFlight.get(key);
  if (running) {
    if (Object.keys(running.by).length) onUpdate({ ...running.by }, false);
    running.listeners.add(onUpdate);
    return running.done;
  }
  const job = { by: {} as OsmByCat, listeners: new Set([onUpdate]), done: Promise.resolve() };
  inFlight.set(key, job);
  const tell = (b: OsmByCat, done: boolean) => job.listeners.forEach((fn) => fn(b, done));
  job.done = lookUp(here, key, job.by, tell, deadlineMs).finally(() => inFlight.delete(key));
  return job.done;
}

async function lookUp(here: LatLng, key: string, by: OsmByCat, onUpdate: (by: OsmByCat, done: boolean) => void, deadlineMs: number): Promise<void> {
  const stopAt = Date.now() + deadlineMs;
  const late = () => Date.now() > stopAt;
  let answered = false;
  for (const cat of NOMI_CATS) {
    let found = 0;
    for (const scale of [1, 4]) {
      for (const word of NOMINATIM[cat]!) {
        if (late()) break;
        const got = await nominatimOne(here, cat, word, Math.min(15000, OSM[cat]!.m * scale));
        if (got) answered = true;
        if (got?.length) {
          found += got.filter((p) => p.cat === cat).length;
          addTo(by, got);
          onUpdate({ ...by }, false);
        }
      }
      if (found >= 3 || late()) break;
    }
  }
  const empty = NOMI_CATS.filter((c) => !by[c]?.length);
  if (empty.length && !late()) {
    const op = await overpassCats(here, empty, answered ? 2 : 1);
    if (op) addTo(by, Object.values(op).flatMap((l) => l ?? []));
  }
  onUpdate({ ...by }, true);
  // kept for a day whenever a service answered, even with nothing found, so the same hotel isn't asked again that
  // day (only a lookup where every service failed is tried again next time)
  if (answered || Object.keys(by).length) await keepOsm(key, by);
}

export type AroundSets = Partial<Record<AroundCategory, NearPlace[]>>;

/** Wikipedia's photographed places near the hotel, split into Sights and Nature (fast, so the panel shows them first). */
export async function wikiSets(here: LatLng): Promise<AroundSets> {
  const wiki = (await placesAround(here, 50)).filter((p) => !LODGING.test(`${p.about ?? ''} ${p.name}`));
  const isNature = (p: AroundPlace) => NATURE.test(`${p.about ?? ''} ${p.name}`);
  return { sights: wiki.filter((p) => !isNature(p)).map((p) => fromWiki(p, 'sights')), nature: wiki.filter(isNature).map((p) => fromWiki(p, 'nature')) };
}

/**
 * OpenStreetMap's cafes, restaurants, bars, shops, spas and parks near the hotel, passed on as each category lands.
 * `done` is true at the end (or after the deadline): the panel then stops saying "More on the way".
 */
export async function osmSets(here: LatLng, onUpdate: (sets: AroundSets, done: boolean) => void, deadlineMs = 22000): Promise<void> {
  return osmNear(here, onUpdate, deadlineMs);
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
