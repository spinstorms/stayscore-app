import AsyncStorage from '@react-native-async-storage/async-storage';
import { galleryWithoutHero } from './heroPhotos';
import { facePhoto, isSharp } from './photoSharp';
import type { ImageSource } from 'expo-image';
import { useEffect, useState } from 'react';
import { resolveHotelPhotoSource } from './bundledMedia';
import { cityPhoto } from './countryPhotos';
import { REGIONAL_COUNTRY_KEYS, REGIONAL_PHOTO_ASSETS } from './regionalPhotoAssets';
import { placePhoto, type TripPlace } from './tripPlace';
import type { Hotel } from './types';

/**
 * The photo at the top of a trip (Oliver, 28 Dec 2026: "it would be nice if we could have a more attractive picture, if
 * there was an option to change the picture"). Without a choice it is the country's own photo (longtail boats for Thailand),
 * else the first hotel. The choice stays on this phone and is never sent to our server.
 *   country:thailand · place:SG (a flight with no hotels yet) · hotel:<id> · url:<https…> · own:<file in the app's documents>
 */
const KEY = 'stayodds_trip_cover_v1';
const DIR = 'trip-covers';
type Source = ImageSource | number | undefined;
export type CoverOption = { k: string; source: Source; placeholder?: Source; label: string };

let map: Record<string, string> | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());

async function load() {
  if (map) return;
  try {
    map = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Record<string, string>;
  } catch {
    map = {};
  }
  tell();
}

export function useTripCovers(): Record<string, string> {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    listeners.add(f);
    void load();
    return () => {
      listeners.delete(f);
    };
  }, []);
  return map ?? EMPTY;
}
const EMPTY: Record<string, string> = {};

export async function setTripCover(tripId: string, k: string): Promise<void> {
  await load();
  map = { ...(map ?? {}), [tripId]: k };
  tell();
  await AsyncStorage.setItem(KEY, JSON.stringify(map)).catch(() => undefined);
}

const countryKey = (h: Hotel | undefined) => (h?.country ? REGIONAL_COUNTRY_KEYS[h.country] : undefined);
const hotelPhoto = (h: Hotel) => facePhoto(h);

/** the photo for a stored choice, or nothing when it no longer exists */
function fromKey(k: string, hotels: Hotel[]): { source: Source; placeholder?: Source } | null {
  const at = k.indexOf(':');
  const kind = k.slice(0, at);
  const v = k.slice(at + 1);
  if (kind === 'country') return REGIONAL_PHOTO_ASSETS[v] ? { source: REGIONAL_PHOTO_ASSETS[v] } : null;
  if (kind === 'place') return { source: placePhoto({ iso: v } as TripPlace) };
  if (kind === 'url') return { source: { uri: v } };
  if (kind === 'hotel') {
    const h = hotels.find((x) => x.id === v);
    return h ? hotelPhoto(h) : null;
  }
  if (kind === 'own') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
      const f = new File(Paths.document, DIR, v);
      return f.exists ? { source: { uri: f.uri } } : null;
    } catch {
      return null;
    }
  }
  return null;
}

/** what a trip shows; `hotels` are its own, in order. `skip`: photos already on the page, so two trips never look the same */
export function tripCover(choice: string | undefined, hotels: Hotel[], skip?: Set<string>, /** where its flight goes, for a trip with no hotels yet */ place?: TripPlace | null): { k: string; source: Source; placeholder?: Source } | null {
  if (choice) {
    const own = fromKey(choice, hotels);
    if (own) return { k: choice, ...own };
  }
  // the same picture can have two names, 'place:MX' (a trip with only its flight) and 'country:mexico' (one with a hotel)
  const used = new Set([...(skip ?? [])].map((k) => fromKey(k, [])?.source).filter((x) => typeof x === 'number'));
  if (place?.iso && !skip?.has(`place:${place.iso}`) && !used.has(placePhoto(place) as never)) {
    // the city it flies to when we have its photo (Bangkok is not a Phi Phi beach, 2 Jan 2027); the country's shows until it has come
    const city = cityPhoto(place.code);
    return { k: `place:${place.iso}`, source: city ?? placePhoto(place), ...(city ? { placeholder: placePhoto(place) } : null) };
  }
  const first = hotels[0];
  const c = countryKey(first);
  if (c && REGIONAL_PHOTO_ASSETS[c] && !skip?.has(`country:${c}`) && !used.has(REGIONAL_PHOTO_ASSETS[c] as never)) return { k: `country:${c}`, source: REGIONAL_PHOTO_ASSETS[c] };
  const h = hotels.find((x) => !skip?.has(`hotel:${x.id}`)) ?? first;
  return h ? { k: `hotel:${h.id}`, ...hotelPhoto(h) } : null;
}

/** every photo to pick from: the countries, then each hotel and a few of its own photos */
export function coverOptions(hotels: Hotel[]): CoverOption[] {
  const out: CoverOption[] = [];
  const seen = new Set<string>();
  const add = (o: CoverOption) => {
    if (seen.has(o.k) || !o.source) return;
    seen.add(o.k);
    out.push(o);
  };
  for (const h of hotels) {
    const c = countryKey(h);
    if (c) add({ k: `country:${c}`, source: REGIONAL_PHOTO_ASSETS[c], label: h.country as string });
  }
  for (const h of hotels) {
    add({ k: `hotel:${h.id}`, source: resolveHotelPhotoSource(h.id, h.thumbnail), label: h.name });
    for (const u of galleryWithoutHero(h.id, h.thumbnail, h.gallery).filter((u) => isSharp(u)).filter((x) => /^https?:/.test(x)).slice(0, 5)) add({ k: `url:${u}`, source: { uri: u }, label: h.name });
  }
  return out;
}

type Picker = typeof import('expo-image-picker');
function picker(): Picker | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { optionalPackage } = require('./nativeOptional') as typeof import('./nativeOptional');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<Picker>('ExponentImagePicker', () => require('expo-image-picker'));
}
export const ownPhotoAvailable = () => !!picker();

/** a photo from the person's own library, copied into the app; it is not uploaded anywhere */
export async function pickOwnCover(tripId: string): Promise<boolean> {
  const p = picker();
  if (!p) return false;
  try {
    const r = await p.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: false });
    const uri = r.canceled ? null : r.assets?.[0]?.uri;
    if (!uri) return false;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Directory, File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const dir = new Directory(Paths.document, DIR);
    if (!dir.exists) dir.create({ intermediates: true });
    const name = `${Date.now()}.jpg`;
    await new File(uri).copy(new File(dir, name));
    await setTripCover(tripId, `own:${name}`);
    return true;
  } catch {
    return false;
  }
}
