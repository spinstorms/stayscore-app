import { sharpPhotoUri } from './collections';

/**
 * A photo sharp enough to fill an iPad Pro (2,752 px across), for the full-screen weather (Oliver, 28 Dec 2026: "I am worried
 * about the resolution of the pictures"). The checked full-size photo of the hotel first; without one, the sharpest landscape
 * photo in its own gallery, measured by scripts/measure-gallery-photos.py (wide-photos.json).
 */
type File = { photos: Record<string, string>; bright: Record<string, string> };
let file: File | null = null;
const load = (): File => {
  if (!file) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      file = require('../assets/data/wide-photos.json') as File;
    } catch {
      file = { photos: {}, bright: {} };
    }
  }
  return file;
};
// most come from one place, kept as their number alone
const full = (u: string) => (/^\d+$/.test(u) ? `https://static.cupid.travel/hotels/${u}.jpg` : u);

/** the sunny photo picked by eye for this hotel's weather, when its cover isn't one */
export function brightPhotoUri(hotelId: string): string | null {
  const u = load().bright[hotelId];
  return u ? full(u) : null;
}

export function widePhotoUri(hotelId: string): string | null {
  const f = load();
  // a sunny photo before a night one: the weather should make you want to go (Oliver, 28 Dec 2026: "light and airy")
  if (f.bright[hotelId]) return full(f.bright[hotelId]);
  const known = sharpPhotoUri(hotelId, true);
  if (known) return known;
  return f.photos[hotelId] ? full(f.photos[hotelId]) : null;
}
