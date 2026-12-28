import type { Hotel } from './types';
import { resolveHotelPhotoSource, sharpHotelPhoto } from './bundledMedia';
import { sharpPhotoUri } from './collections';
import { photoKey } from './heroPhotos';
import { widePhotoUri } from './widePhotos';

/**
 * Sharp photos everywhere (Oliver, 28 Dec 2026: "these blurry photos have to be fixed, you need to find a strategy").
 * 1. A photo drawn bigger than a list row uses the full-size original from the web (about 3,000 px and 500 KB), with the
 *    800 px copy built into the app under it until it arrives. Rows and small tiles keep the built-in copy.
 * 2. A hotel's own small photos are never stretched: scripts/soft-photos.py measured every gallery photo, and the ones
 *    under 1,000 px are in soft-photos.json by width in hundreds.
 */
let soft: Record<string, number> | null = null;
function softPhotos(): Record<string, number> {
  if (!soft) {
    soft = {};
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const file = require('../assets/data/soft-photos.json') as { widths: Record<string, string> };
      for (const [w, keys] of Object.entries(file.widths)) for (const k of keys.split('|')) soft[k] = Number(w) * 100;
    } catch {
      soft = {};
    }
  }
  return soft;
}

/** true when the photo is at least `px` wide, as far as we know */
export function isSharp(url: string, px = 1000): boolean {
  // Trip.com's names carry the size: "…_R_600_400_R5.jpg"
  const named = /_[RW]_(\d{3,4})_\d{3,4}/i.exec(url);
  const w = named ? Number(named[1]) : softPhotos()[photoKey(url)];
  return !w || w >= px;
}

/** photos looked at by eye that don't show the hotel: people as the subject, or a logo, a bank card, a blank background */
let notHotel: Set<string> | null = null;
function notHotelPhotos(): Set<string> {
  if (!notHotel) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const file = require('../assets/data/people-photos.json') as { people: string; other: string };
      notHotel = new Set([...file.people.split('|'), ...file.other.split('|')]);
    } catch {
      notHotel = new Set();
    }
  }
  return notHotel;
}

/** a party, a parade, an offer banner or people posing (Oliver, 28 Dec 2026: "we need hotel pictures, not pictures of people
 *  standing around") says nothing about the hotel: left out of its big pictures while it has others */
export const isOccasion = (url: string) =>
  /festive|countdown|xmas|christmas|new-?years?-|halloween|parade|[-_]offers?[-_.]|voucher|gift-?card|brochure/i.test(url.split('/').pop() ?? '') || notHotelPhotos().has(photoKey(url));

/** the hotel's face, sharp enough for the whole screen, with the built-in copy under it while it loads */
export function facePhoto(h: Pick<Hotel, 'id' | 'thumbnail'>) {
  const same = sharpPhotoUri(h.id, true);
  if (same) return sharpHotelPhoto(h.id, h.thumbnail, same);
  const other = widePhotoUri(h.id);
  // another picture of the same hotel: its own small photo shows at once, then fades into the sharp one. An empty dark page
  // while it downloads was worse (Oliver, 28 Dec 2026: "there was a delay where there were no photos showing")
  return other ? { source: { uri: other }, placeholder: resolveHotelPhotoSource(h.id, h.thumbnail) } : sharpHotelPhoto(h.id, h.thumbnail);
}
