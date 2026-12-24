import AsyncStorage from '@react-native-async-storage/async-storage';
import { estimateFlightMinutes, homeAirportGuess, nearestAirport } from './airports';
import { placesAround } from './aroundYou';
import { distanceKm, type LatLng } from './nearby';
import type { Hotel } from './types';

/**
 * Where two or three compared hotels are, and how far each is from what matters: the airport, the town centre, the
 * main shopping, the beach and the well-known sights (Oliver 24 Dec 2026, three Koh Samui hotels: "what's the closest
 * to the city centre, the general shopping centre, which is closest to the airport").
 * Airports are bundled. Towns, shops and beaches come from OpenStreetMap through Photon, sights from Wikipedia: both
 * free, no key, asked from the phone and kept for 30 days. Distances are straight lines and the screen says so.
 */
export type NearKind = 'flight' | 'airport' | 'centre' | 'shopping' | 'beach' | 'sight';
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
const KEY = 'stayodds_compare_near_v3';

type P = LatLng & { name: string; value: string; big: boolean };

/** Photon answers one phone's questions one after another (about a second each), so they wait in line here too. */
let line: Promise<unknown> = Promise.resolve();
function photon(at: LatLng, tags: string[], radius: number, limit: number): Promise<P[]> {
  const next = line.then(() => askPhoton(at, tags, radius, limit));
  line = next.catch(() => {});
  return next;
}
async function askPhoton(at: LatLng, tags: string[], radius: number, limit: number): Promise<P[]> {
  const url = `https://photon.komoot.io/reverse?lat=${at.lat.toFixed(4)}&lon=${at.lng.toFixed(4)}&radius=${radius}&limit=${limit}&lang=en${tags.map((x) => `&osm_tag=${x}`).join('')}`;
  // it now and then answers with nothing at all: ask once more
  for (let go = 0; go < 2; go++) {
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 12000);
      const r = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json', 'User-Agent': 'StayOdds/1.3 (travel app)' } }).finally(() => clearTimeout(timer));
      const j = JSON.parse(await r.text());
      return ((j?.features ?? []) as any[])
        .map((f) => {
          const e = f.properties?.extent as number[] | undefined;
          return {
            name: String(f.properties?.name || ''),
            value: String(f.properties?.osm_value || ''),
            lat: Number(f.geometry?.coordinates?.[1]),
            lng: Number(f.geometry?.coordinates?.[0]),
            big: Boolean(e && Math.abs((e[2] - e[0]) * (e[1] - e[3])) > 1.2e-6),
          };
        })
        // readable names only, and never a point without a place
        .filter((p) => p.name && !/[^\u0000-\u024F\u2010-\u2027]/.test(p.name) && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    } catch {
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

export function pickCentre(towns: P[], villages: P[], shop: LatLng | null, mid: LatLng, places: string[]): P | null {
  const real = towns.filter((p) => !ISLAND.test(fold(p.name)) && !DISTRICT.test(fold(p.name)));
  const said = real.find((p) => places.some((x) => new RegExp(`\\b${fold(p.name).replace(/[^a-z0-9 ]/g, '.')}\\b`).test(fold(x))));
  if (said) return said;
  const near = (list: P[], to: LatLng) => [...list].sort((a, b) => distanceKm(to, a) - distanceKm(to, b))[0] ?? null;
  const town = near(real, mid);
  if (town && distanceKm(mid, town) <= 15) return town;
  // no town of its own (Koh Samui): the village round the main shops, else the one nearest the hotels
  return near(villages, shop ?? mid);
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
    if (!a) return [];
    const km = hs.map((h) => distanceKm(h, a));
    return [{ id: 'airport', kind: 'airport', place: { lat: a.lat, lng: a.lng, name: airportName(a.name) }, km, closest: closestOf(km) }];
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

const NOT_A_SIGHT = /\b(accident|incident|crash|flight \d+|airport|airline|island|town|village|city|district|neighbou?rhood|embassy|headquarters|tournament|festival)\b/i;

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
  const say = () => onRows([...rows]);
  let complete = true;
  const ask = (at: LatLng, tags: string[], r: number, n: number) => photon(at, tags, r, n).catch(() => { complete = false; return [] as P[]; });
  const tidy = (p: P): P => ({ ...p, name: p.name.replace(/^(Baan|Ban)\s+/, '') });
  const SHOPS = ['shop:mall', 'shop:department_store'];
  const TOWNS = ['place:town', 'place:city'];
  const isShop = (p: P) => p.value === 'mall' || p.value === 'department_store';
  const nearest = (list: P[], to: LatLng) => [...list].sort((a, b) => distanceKm(to, a) - distanceKm(to, b))[0] ?? null;

  if (hotelsTogether(hs)) {
    const mid = midOf(hs);
    const reach = Math.ceil(Math.max(...hs.map((h) => distanceKm(h, mid))));
    const shared = (id: string, kind: NearKind, p: LatLng & { name: string }, photo?: string | null) => {
      const km = hs.map((h) => distanceKm(h, p));
      rows.push({ id, kind, place: { lat: p.lat, lng: p.lng, name: p.name }, photo, km, closest: closestOf(km) });
    };
    const sightsP = placesAround(mid, 12);
    const shop = pickShopping(await ask(mid, SHOPS, reach + 15, 20), mid);
    const towns = await ask(mid, TOWNS, reach + 25, 12);
    const said = hs.map((h) => h.location || '');
    const centre = pickCentre(towns, [], null, mid, said) ?? pickCentre(towns, await ask(mid, ['place:village'], reach + 12, 25), shop, mid, said);
    if (centre) shared('centre', 'centre', tidy(centre));
    if (shop) shared('shopping', 'shopping', shop);
    say();
    const beaches = await ask(mid, ['natural:beach'], reach + 5, 40);
    const beach = ownRow(hs, 'beach', 'beach', hs.map((h) => nearest(beaches, h)));
    if (beach.km.every((k) => k != null) && Math.min(...(beach.km as number[])) < 5) rows.push(beach);
    (await sightsP)
      .filter((s) => !NOT_A_SIGHT.test(`${s.name} ${s.about ?? ''}`))
      .slice(0, 4)
      .forEach((s) => shared(`sight:${s.id}`, 'sight', s, s.photo));
  } else {
    // far apart: the same questions round each hotel on its own
    const centres: (P | null)[] = [];
    const shops: (P | null)[] = [];
    const beaches: (P | null)[] = [];
    for (const h of hs) {
      const near = await ask(h, [...TOWNS, ...SHOPS], 40, 30);
      const c = pickCentre(near.filter((p) => !isShop(p)), [], null, h, [h.location || '']);
      centres.push(c ? tidy(c) : null);
      shops.push(pickShopping(near.filter(isShop), h));
      beaches.push(nearest(await ask(h, ['natural:beach'], 8, 5), h));
    }
    if (centres.some(Boolean)) rows.push(ownRow(hs, 'centre', 'centre', centres));
    if (shops.some(Boolean)) rows.push(ownRow(hs, 'shopping', 'shopping', shops));
    if (beaches.some(Boolean)) rows.push(ownRow(hs, 'beach', 'beach', beaches));
  }
  if (complete && rows.length) {
    try {
      const c = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Record<string, { at: number; rows: NearRow[] }>;
      for (const k of Object.keys(c)) if (Date.now() - c[k].at > TTL) delete c[k];
      c[cell] = { at: Date.now(), rows };
      await AsyncStorage.setItem(KEY, JSON.stringify(c));
    } catch {
      // fine
    }
  }
  return { rows, complete };
}
