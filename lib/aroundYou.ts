import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import type { TripCollection } from './store';
import type { Hotel } from './types';
import { distanceKm, getCurrentLocation, getLastLocation, type LatLng } from './nearby';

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

const CACHE_KEY = 'stayodds_around_you_v1';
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
      .filter((p) => p?.thumbnail?.source && p?.coordinates?.[0] && !SKIP.test(`${p.description ?? ''} ${p.title ?? ''}`))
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
