import AsyncStorage from '@react-native-async-storage/async-storage';
import { estimateFlightMinutes, homeAirportGuess, nearestAirport } from './airports';
import { knownSights, nominatimSearch, overpass, placesAround } from './aroundYou';
import { distanceKm, type LatLng } from './nearby';
import { privateIslands } from './privateIslands';
import type { Hotel } from './types';

/**
 * Where two or three compared hotels are, and how far each is from what matters: the airport, the town centre, the
 * main shopping, the beach and the well-known sights (Oliver 24 Dec 2026, three Koh Samui hotels: "what's the closest
 * to the city centre, the general shopping centre, which is closest to the airport").
 * Airports are bundled. Towns, shops and beaches come from OpenStreetMap through Photon, sights from Wikipedia: both
 * free, no key, asked from the phone and kept for 30 days. Distances are straight lines and the screen says so.
 */
export type NearKind = 'flight' | 'airport' | 'centre' | 'shopping' | 'beach' | 'sight' | 'island';
export interface NearRow {
  id: string;
  kind: NearKind;
  /** the place; null when each hotel is measured to its own nearest one (beaches, hotels far apart) */
  place: (LatLng & { name: string }) | null;
  /** each hotel's own place, when `place` is null */
  own?: ((LatLng & { name: string }) | null)[];
  photo?: string | null;
  /** km for each hotel, in the order given */
  km: (number | null)[];
  /** flight times from home instead of distances (hotels far apart) */
  minutes?: (number | null)[];
  /** the closest hotel, or hotels when they are level; empty when there is nothing to tell them apart */
  closest: number[];
}

/** further apart than this and there is no one airport or centre to share */
const TOGETHER_KM = 90;
const TTL = 30 * 24 * 3600 * 1000;
const KEY = 'stayodds_compare_near_v7';

type P = LatLng & { name: string; value: string; big: boolean };

/** "Thongson Beach (Nudist Beach)": the name without what is in brackets */
const tidyName = (n: unknown) => String(n || '').replace(/(['\u2019])S\b/g, '$1s').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+Municipality$/, '');
/** flats and hotels that the map has down as a beach */
const NOT_A_BEACH = /\b(apartments?|estate|hotel|resort|villas?|residences?|condo\w*)\b/i;

/** readable names only, and never a point without a place */
const readable = (p: P) => Boolean(p.name) && !(p.value === 'beach' && NOT_A_BEACH.test(p.name)) && !/[^\u0000-\u024F\u2010-\u2027]/.test(p.name) && Number.isFinite(p.lat) && Number.isFinite(p.lng);

/** Photon answers one phone's questions one after another (about a second each), so they wait in line here too. */
let line: Promise<unknown> = Promise.resolve();
/** Photon was down on 24 Dec 2026 and the page span for a minute and a half: after one failure it is left alone a while */
let photonDownUntil = 0;
function photon(at: LatLng, tags: string[], radius: number, limit: number): Promise<P[]> {
  const next = line.then(async () => {
    if (Date.now() < photonDownUntil) throw new Error('resting');
    try {
      return await askPhoton(at, tags, radius, limit);
    } catch (e) {
      photonDownUntil = Date.now() + 5 * 60 * 1000;
      throw e;
    }
  });
  line = next.catch(() => {});
  return next;
}

/**
 * The first backup: OpenStreetMap's own search, a word at a time (one a second is its rule). It has no word for "every
 * town", so a town is looked up by the name in the hotels' own addresses.
 */
async function searchPlaces(at: LatLng, w: Want, addresses: string[]): Promise<P[]> {
  const words = w.tags.filter((x) => x !== 'place:town' && x !== 'place:city').map((x) => ({ q: x.split(':')[1].replace('_', ' '), town: false }));
  if (w.tags.includes('place:town')) {
    const names = addresses.map((x) => x.split(',').map((y) => y.trim()).filter(Boolean)).map((x) => (x.length > 2 ? `${x[0]}, ${x[x.length - 1]}` : x.join(', ')));
    [...new Set(names)].filter(Boolean).forEach((q) => words.push({ q, town: true }));
  }
  const out: P[] = [];
  for (const { q, town } of words) {
    for (const e of await nominatimSearch(q, at, w.radius * 1000)) {
      const kind = String(town ? e.addresstype : e.type);
      if (town ? !/^(city|town|village|municipality)$/.test(kind) : !w.tags.some((x) => x === `${e.category}:${kind}`)) continue;
      const b = (e.boundingbox ?? []).map(Number);
      out.push({ name: tidyName(e.name), value: town ? 'town' : kind, lat: Number(e.lat), lng: Number(e.lon), big: b.length === 4 && Math.abs((b[1] - b[0]) * (b[3] - b[2])) > 1.2e-6 });
    }
  }
  return out.filter(readable);
}

/** The last resort: the same places from the public map servers, all in one question, for when Photon doesn't answer. */
type Want = { tags: string[]; radius: number };
async function backupPlaces(at: LatLng, wants: Want[]): Promise<P[]> {
  const parts = wants.flatMap((w) => w.tags.map((x) => {
    const [k, v] = x.split(':');
    return `${k === 'place' ? 'node' : 'nwr'}[${k}=${v}][name](around:${w.radius * 1000},${at.lat.toFixed(4)},${at.lng.toFixed(4)});`;
  }));
  const j = await overpass(`[out:json][timeout:12];(${parts.join('')});out center tags 500;`, 13000);
  if (!j) throw new Error('no answer');
  return (j.elements as any[])
    .map((e) => {
      const tg = e.tags ?? {};
      return { name: tidyName(tg['name:en'] || tg.name), value: String(tg.shop || tg.place || tg.natural || ''), lat: Number(e.lat ?? e.center?.lat), lng: Number(e.lon ?? e.center?.lon), big: e.type !== 'node' };
    })
    .filter(readable);
}
async function askPhoton(at: LatLng, tags: string[], radius: number, limit: number): Promise<P[]> {
  const url = `https://photon.komoot.io/reverse?lat=${at.lat.toFixed(4)}&lon=${at.lng.toFixed(4)}&radius=${radius}&limit=${limit}&lang=en${tags.map((x) => `&osm_tag=${x}`).join('')}`;
  // it now and then answers with nothing at all: ask once more
  for (let go = 0; go < 2; go++) {
    let late = false;
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => { late = true; ac.abort(); }, 4500);
      const r = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json', 'User-Agent': 'StayOdds/1.3 (travel app)' } }).finally(() => clearTimeout(timer));
      const j = JSON.parse(await r.text());
      return ((j?.features ?? []) as any[])
        .map((f) => {
          const e = f.properties?.extent as number[] | undefined;
          return {
            name: tidyName(f.properties?.name),
            value: String(f.properties?.osm_value || ''),
            lat: Number(f.geometry?.coordinates?.[1]),
            lng: Number(f.geometry?.coordinates?.[0]),
            big: Boolean(e && Math.abs((e[2] - e[0]) * (e[1] - e[3])) > 1.2e-6),
          };
        })
        .filter(readable);
    } catch (e) {
      // no answer in time: the service is down, so asking again only keeps people waiting
      if (late) throw e;
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  throw new Error('no answer');
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "Ko Samui" is marked in the middle of the island, which is jungle: an island is never a town centre */
const ISLAND = /^(ko|koh|isla|ilha|ile|isola|pulau|nusa|island of|isle of)\s|\bisland$/;

/** "Kuta Selatan" (South Kuta) is a district marked on a hillside, not a town you would go to */
const DISTRICT = /\s(selatan|utara|barat|timur|tengah)$|^(north|south|east|west)\s/;

/** The place the hotels say they are in ("Positano, Italy"), whether the map calls it a town or a village. */
function namedPlace(list: P[], places: string[]): P | null {
  const real = list.filter((p) => !ISLAND.test(fold(p.name)) && !DISTRICT.test(fold(p.name)));
  return real.find((p) => places.some((x) => new RegExp(`\\b${fold(p.name).replace(/[^a-z0-9 ]/g, '.')}\\b`).test(fold(x)))) ?? null;
}

export function pickCentre(towns: P[], villages: P[], shop: LatLng | null, mid: LatLng, places: string[]): P | null {
  const real = towns.filter((p) => !ISLAND.test(fold(p.name)) && !DISTRICT.test(fold(p.name)));
  const said = namedPlace(towns, places) ?? namedPlace(villages, places);
  if (said) return said;
  const near = (list: P[], to: LatLng) => [...list].sort((a, b) => distanceKm(to, a) - distanceKm(to, b))[0] ?? null;
  const town = near(real, mid);
  if (town && distanceKm(mid, town) <= 15) return town;
  // no town of its own (Koh Samui): the village round the main shops, else the one nearest the hotels
  // (a shopping centre a drive away says nothing about where the hotels are)
  return near(villages, shop && distanceKm(mid, shop) <= 8 ? shop : mid);
}

export function pickShopping(shops: P[], mid: LatLng): P | null {
  const pool = shops.filter((p) => !/makro|lotus|big c\b|tesco|carrefour|walmart|costco|night market|supermarket|used goods|charity|ticket office/i.test(p.name));
  const score = (p: P) => distanceKm(mid, p) - (/mall|shopping|central|centre|center|plaza|galler|outlet/i.test(p.name) ? 4 : 0) - (p.big ? 1.5 : 0);
  return [...pool].sort((a, b) => score(a) - score(b))[0] ?? null;
}

/** The closest hotel; two that are within 100 m (or 2%) of each other share it, and nobody has it when all are level. */
export function closestOf(km: (number | null)[], level = 0.1): number[] {
  const known = km.flatMap((v, i) => (v == null ? [] : [{ v, i }]));
  if (known.length < 2 || known.length !== km.length) return [];
  const best = Math.min(...known.map((x) => x.v));
  const win = known.filter((x) => x.v - best < Math.max(level, best * 0.02)).map((x) => x.i);
  return win.length === known.length ? [] : win;
}

const midOf = (hs: LatLng[]): LatLng => ({ lat: hs.reduce((t, h) => t + h.lat, 0) / hs.length, lng: hs.reduce((t, h) => t + h.lng, 0) / hs.length });

/** true when the hotels share one place, so "which is closest" makes sense */
export function hotelsTogether(hs: LatLng[]): boolean {
  return hs.every((a) => hs.every((b) => distanceKm(a, b) <= TOGETHER_KM));
}

const airportName = (n: string) => (/airport/i.test(n) ? n : `${n} Airport`);
const ownRow = (hs: Hotel[], id: string, kind: NearKind, own: ((LatLng & { name: string }) | null)[]): NearRow => {
  const km = own.map((p, i) => (p ? distanceKm(hs[i], p) : null));
  return { id, kind, place: null, own: own.map((p) => (p ? { lat: p.lat, lng: p.lng, name: p.name } : null)), km, closest: closestOf(km) };
};

/**
 * What needs no internet. Together: the airport they share. Far apart (the Maldives against Bali, Oliver 24 Dec 2026):
 * the flight from home to each one, then how far each is from its own airport.
 */
export function instantRows(hs: Hotel[]): NearRow[] {
  if (hotelsTogether(hs)) {
    const a = nearestAirport(midOf(hs).lat, midOf(hs).lng);
    // one hotel: its own private island comes before everything else
    const islands: NearRow[] = hs.length === 1 ? privateIslands(hs[0]).flatMap((x) => (x.at ? [{ id: `island:${x.name}`, kind: 'island' as const, place: { ...x.at, name: x.name }, photo: x.photo, km: [x.km], closest: [] }] : [])) : [];
    if (!a) return islands;
    const km = hs.map((h) => distanceKm(h, a));
    return [...islands, { id: 'airport', kind: 'airport', place: { lat: a.lat, lng: a.lng, name: airportName(a.name) }, km, closest: closestOf(km) }];
  }
  const own = hs.map((h) => nearestAirport(h.lat, h.lng));
  const rows: NearRow[] = [];
  const home = homeAirportGuess();
  if (home) {
    const minutes = own.map((a) => estimateFlightMinutes(home.code, a?.code));
    if (minutes.filter((m) => m != null).length > 1) {
      rows.push({ id: 'flight', kind: 'flight', place: { lat: home.lat, lng: home.lng, name: home.name }, km: hs.map((h) => distanceKm(h, home)), minutes, closest: closestOf(minutes, 10) });
    }
  }
  if (own.some(Boolean)) rows.push(ownRow(hs, 'airport', 'airport', own.map((a) => (a ? { lat: a.lat, lng: a.lng, name: airportName(a.name) } : null))));
  return rows;
}

/** A typical flight between two hotels' airports, in minutes, or null when they share one. */
export function flightBetween(a: LatLng, b: LatLng): number | null {
  return estimateFlightMinutes(nearestAirport(a.lat, a.lng)?.code, nearestAirport(b.lat, b.lng)?.code);
}

const NOT_A_SIGHT = /\b(accident|incident|crash|flight \d+|airport|airline|island|town|village|city|district|neighbou?rhood|embassy|headquarters|tournament|festival|battle|station|bombing|eruption|volcanic|diocese|earthquake|comune|commune|municipality|peninsula|province|region|subdistrict)\b/i;

/**
 * Everything else round the hotels, a line at a time through `onRows` as the answers come in. `complete` is false when
 * a source didn't answer, so it is asked again next time.
 */
export async function nearbyRows(hs: Hotel[], onRows: (rows: NearRow[]) => void): Promise<{ rows: NearRow[]; complete: boolean }> {
  const cell = hs.map((h) => h.id).join('|');
  try {
    const c = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Record<string, { at: number; rows: NearRow[] }>;
    if (c[cell] && Date.now() - c[cell].at < TTL) return { rows: c[cell].rows, complete: true };
  } catch {
    // ask again
  }
  const rows: NearRow[] = [];
  const sights: NearRow[] = [];
  const say = () => onRows([...rows, ...sights]);
  let complete = true;
  let backup = false;
  // one question to the last resort covers everything wanted round a place, so it is asked once for each
  const backups = new Map<LatLng, Promise<P[]>>();
  const ask = (at: LatLng, wants: Want[], w: Want, n: number) =>
    photon(at, w.tags, w.radius, n).catch(async () => {
      backup = true;
      const all = await searchPlaces(at, w, hs.filter((h) => distanceKm(at, h) <= TOGETHER_KM).map((h) => (h.country && !(h.location || '').includes(h.country) ? `${h.location || ''}, ${h.country}` : h.location || ''))).catch(() => {
        if (!backups.has(at)) backups.set(at, backupPlaces(at, wants));
        return backups.get(at)!;
      });
      return all.filter((p) => w.tags.some((x) => x.endsWith(`:${p.value}`)) && distanceKm(at, p) <= w.radius).sort((a, b) => distanceKm(at, a) - distanceKm(at, b)).slice(0, n);
    }).catch(() => { complete = false; return [] as P[]; });
  const tidy = (p: P): P => ({ ...p, name: p.name.replace(/^(Baan|Ban)\s+/, '') });
  const SHOPS = ['shop:mall', 'shop:department_store'];
  const TOWNS = ['place:town', 'place:city'];
  const isShop = (p: P) => p.value === 'mall' || p.value === 'department_store';
  const nearest = (list: P[], to: LatLng) => [...list].sort((a, b) => distanceKm(to, a) - distanceKm(to, b))[0] ?? null;

  if (hotelsTogether(hs)) {
    const mid = midOf(hs);
    const reach = Math.ceil(Math.max(...hs.map((h) => distanceKm(h, mid))));
    const shared = (id: string, kind: NearKind, p: LatLng & { name: string }, photo?: string | null): NearRow => {
      const km = hs.map((h) => distanceKm(h, p));
      return { id, kind, place: { lat: p.lat, lng: p.lng, name: p.name }, photo, km, closest: closestOf(km) };
    };
    const shopsW = { tags: SHOPS, radius: reach + 15 };
    const townsW = { tags: TOWNS, radius: reach + 25 };
    const villagesW = { tags: ['place:village'], radius: reach + 12 };
    const beachW = { tags: ['natural:beach'], radius: reach + 5 };
    const wants = [shopsW, townsW, villagesW, beachW];
    // the sights come from somewhere else, so they show as soon as they land and never hold the rest up
    const one = hs.length === 1;
    const sightsP = Promise.race([one ? knownSights(mid, 8) : placesAround(mid, 12), new Promise<never[]>((r) => setTimeout(() => r([]), 10000))])
      .catch(() => [])
      .then((list) => {
        list
          .filter((x) => one || !NOT_A_SIGHT.test(`${x.name} ${x.about ?? ''}`))
          .slice(0, one ? 8 : 4)
          .forEach((x) => sights.push(shared(`sight:${x.id}`, 'sight', x, x.photo)));
        if (sights.length) say();
      });
    const shop = pickShopping(await ask(mid, wants, shopsW, 20), mid);
    const towns = await ask(mid, wants, townsW, 12);
    const said = hs.map((h) => h.location || '');
    const centre = namedPlace(towns, said) ?? pickCentre(towns, await ask(mid, wants, villagesW, 25), shop, mid, said);
    // the nearest "village" to a Maldives resort is only the next resort's island
    if (centre && !(hs.length === 1 && hs[0].country === 'Maldives')) rows.push(shared('centre', 'centre', tidy(centre)));
    if (shop) rows.push(shared('shopping', 'shopping', shop));
    say();
    const beaches = await ask(mid, wants, beachW, 40);
    const beach = ownRow(hs, 'beach', 'beach', hs.map((h) => nearest(beaches, h)));
    if (beach.km.every((k) => k != null) && Math.min(...(beach.km as number[])) < 5) rows.push(beach);
    await sightsP;
  } else {
    // far apart: the same questions round each hotel on its own
    const centres: (P | null)[] = [];
    const shops: (P | null)[] = [];
    const beaches: (P | null)[] = [];
    const nearW = { tags: [...TOWNS, ...SHOPS], radius: 40 };
    const beachW = { tags: ['natural:beach'], radius: 8 };
    const wants = [nearW, beachW];
    for (const h of hs) {
      const near = await ask(h, wants, nearW, 30);
      const c = pickCentre(near.filter((p) => !isShop(p)), [], null, h, [h.location || '']);
      centres.push(c ? tidy(c) : null);
      shops.push(pickShopping(near.filter(isShop), h));
      beaches.push(nearest(await ask(h, wants, beachW, 5), h));
    }
    if (centres.some(Boolean)) rows.push(ownRow(hs, 'centre', 'centre', centres));
    if (shops.some(Boolean)) rows.push(ownRow(hs, 'shopping', 'shopping', shops));
    if (beaches.some(Boolean)) rows.push(ownRow(hs, 'beach', 'beach', beaches));
  }
  const out = [...rows, ...sights];
  if (complete && out.length) {
    try {
      const c = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Record<string, { at: number; rows: NearRow[] }>;
      for (const k of Object.keys(c)) if (Date.now() - c[k].at > TTL) delete c[k];
      // the backup knows a little less: kept for a day, not a month
      c[cell] = { at: Date.now() - (backup ? TTL - 24 * 3600 * 1000 : 0), rows: out };
      await AsyncStorage.setItem(KEY, JSON.stringify(c));
    } catch {
      // fine
    }
  }
  return { rows: out, complete };
}
