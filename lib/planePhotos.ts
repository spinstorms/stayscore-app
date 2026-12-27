import { aircraftName, airlineCode } from './aircraft';

/**
 * A photo of the plane you fly on, for the top of the flight card (Oliver, 27 Dec 2026). From Wikimedia Commons, free to
 * use with the photographer named; the files are on stayodds.com/assets/planes and stay on the phone once seen.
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

export interface PlanePhoto { uri: string; credit: string; page: string; white: boolean }

/** the photos to try, best first */
export function planePhotos(carrier?: string | null, aircraft?: string | null): PlanePhoto[] {
  const slug = slugOf(aircraftName(aircraft));
  if (!slug) return [];
  const code = airlineCode(carrier);
  const keys = Object.keys(PHOTOS);
  const family = familyOf(slug);
  // "Airbus A350" typed by hand, with no variant: any A350 of that airline
  const airline = code ? (PHOTOS[`${code}-${slug}`] ? `${code}-${slug}` : keys.find((k) => k.startsWith(`${code}-${slug}-`))) : undefined;
  const white = PHOTOS[`white-${slug}`] ? `white-${slug}` : family ? keys.find((k) => k.startsWith(`white-${family}`)) : undefined;
  return [airline, white].filter((k): k is string => !!k).map((k) => ({
    uri: `https://stayodds.com/assets/planes/${k}.webp`, credit: `${PHOTOS[k].by}, ${PHOTOS[k].lic}`, page: PHOTOS[k].url, white: k.startsWith('white-'),
  }));
}
