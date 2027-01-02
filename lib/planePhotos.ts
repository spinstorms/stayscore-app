import { Platform } from 'react-native';
import { aircraftName, airlineCode } from './aircraft';
import { atLeastVersion } from './nativeVersion';
import { PLANE_PHOTO_IDS } from './planePhotoIds';

/**
 * A photo of the plane you fly on, for the top of the flight card (Oliver, 27 Dec 2026). From Wikimedia Commons, free to
 * use with the photographer named; the files are inside the store app (1.7.12+) and on stayodds.com/assets/planes.
 * Only ever the right airline and type. No photo of that airline: the same family of plane in plain white (Oliver: "a
 * Boeing plane without a livery"). Neither: null, and the card shows the place you fly to.
 */
type Credit = { by: string; lic: string; url: string };
const PHOTOS = require('./plane-photos.json') as Record<string, Credit>;

// "Boeing 777-300 ER" and "777-300ER" are the same plane: the letters join the number
const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/(\d)-(er|lr|neo)(?=-|$)/g, '$1$2').replace(/-dreamliner$/, '')
  // every A330-900 is a neo, whether or not the name says so
  .replace(/^(airbus-a330-[89]00)$/, '$1neo').replace(/^airbus-a380-800$/, 'airbus-a380');
/** "boeing-777-300er" → "boeing-777", "airbus-a321neo" → "airbus-a321" */
const familyOf = (slug: string) => slug.match(/^(?:boeing-7\d7|airbus-a\d{3}|embraer-e\d{3}|atr-\d\d|bombardier-crj)/)?.[0];

let ids: Set<string> | null = null;
let base: string | null | undefined;
/** the copy inside the store app (1.7.12+, plugins/withPlanePhotos.js): there at once and with no internet */
function builtIn(key: string): string | undefined {
  if (Platform.OS === 'web' || !atLeastVersion(1, 7, 12)) return undefined;
  ids ??= new Set(PLANE_PHOTO_IDS.split(' '));
  if (!ids.has(key)) return undefined;
  if (base === undefined) {
    if (Platform.OS === 'android') base = 'file:///android_asset/plane-photos/';
    else {
      try {
        const { Paths } = require('expo-file-system') as typeof import('expo-file-system');
        base = `${Paths.bundle.uri.replace(/\/?$/, '/')}PlanePhotos/`;
      } catch {
        base = null;
      }
    }
  }
  return base ? `${base}${key}.webp` : undefined;
}

export interface PlanePhoto { uri: string; credit: string; page: string; white: boolean }

/** the airline's own plane inside the Android app (assets/plane-photos), for the flight's notification; never the plain white one */
export function planePhotoKey(carrier?: string | null, aircraft?: string | null): string | undefined {
  const photo = planePhotos(carrier, aircraft).find((x) => !x.white && x.uri.startsWith('file:'));
  return photo?.uri.split('/').pop()?.replace(/\.webp$/, '');
}

/** the photos to try, best first: each from inside the app, then from the website should that one ever fail */
export function planePhotos(carrier?: string | null, aircraft?: string | null): PlanePhoto[] {
  const slug = slugOf(aircraftName(aircraft));
  if (!slug) return [];
  const code = airlineCode(carrier);
  const keys = Object.keys(PHOTOS);
  const family = familyOf(slug);
  // "Airbus A350" typed by hand, with no variant: any A350 of that airline
  const airline = code ? (PHOTOS[`${code}-${slug}`] ? `${code}-${slug}` : keys.find((k) => k.startsWith(`${code}-${slug}-`))) : undefined;
  const white = PHOTOS[`white-${slug}`] ? `white-${slug}` : family ? keys.find((k) => k.startsWith(`white-${family}`)) : undefined;
  return [airline, white].filter((k): k is string => !!k).flatMap((k) => [builtIn(k), `https://stayodds.com/assets/planes/${k}.webp`].filter((uri): uri is string => !!uri).map((uri) => ({
    uri, credit: `${PHOTOS[k].by}, ${PHOTOS[k].lic}`, page: PHOTOS[k].url, white: k.startsWith('white-'),
  })));
}

/** the plane itself when the airline has none yet: one in its maker's colours, or another operator's (the globe's list of planes, never a flight card) */
export function typePhotos(aircraft: string): string[] {
  const slug = slugOf(aircraftName(aircraft));
  return PHOTOS[`type-${slug}`] ? [`https://stayodds.com/assets/planes/type-${slug}.webp`] : [];
}
