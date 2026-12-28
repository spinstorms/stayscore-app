import { galleryWithoutHero, photoKey } from './heroPhotos';
import { facePhoto, isOccasion, isSharp } from './photoSharp';
import type { Hotel } from './types';

type Face = ReturnType<typeof facePhoto>;

/** The hotel's nth photo after its face, sharp and of the hotel itself, for a page that shows the same hotel more than once
 *  (never the same picture twice). Its face when it has no others. */
export function otherPhoto(h: Hotel, n = 0): Face {
  const face = facePhoto(h);
  const src = face.source as { uri?: string } | number | undefined;
  const key = typeof src === 'object' && src?.uri ? photoKey(src.uri) : '';
  const list = galleryWithoutHero(h.id, h.thumbnail, h.gallery).filter((u) => /^https?:/.test(u) && photoKey(u) !== key && isSharp(u) && !isOccasion(u));
  const u = list[n] ?? list[0];
  return u ? ({ source: { uri: u }, placeholder: undefined } as Face) : face;
}
