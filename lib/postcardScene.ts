/**
 * The words Apple's Image Playground gets for a postcard: the PLACE, drawn like an old travel picture, never the hotel's own
 * photo repainted (Oliver, 29 Dec 2026: "is that really a postcard? That's just the image of the hotel that we already
 * had"). "Poster" gave a tall sheet of paper with a border, and "postcard", "holiday" or a hotel's name are written on the
 * picture misspelt, so none of them is used. Sights are well-known ones that really stand there; anywhere else gets its landscape.
 */
import { isKind } from './hotelKinds';
import { sightFor } from './postcardSights';
import type { Hotel } from './types';

const LAND: ['w' | 'm' | 'b' | 's' | 'c', string][] = [
  ['w', 'golden grassland with flat-topped acacia trees, elephants walking far off, warm sunset'],
  ['m', 'tall mountains above a green valley, pine trees, clear morning light'],
  ['b', 'a wide sandy beach, calm clear sea, a small sailing boat, bright sky'],
  ['s', 'a rocky coast above a blue sea, a small sailing boat, bright sky'],
  ['c', 'a row of old city buildings with a leafy square, soft evening light'],
];

export function postcardScene(h: Pick<Hotel, 'id' | 'region' | 'location' | 'country'>): string {
  const where = [h.location, h.country].filter(Boolean).join(', ');
  const known = sightFor(where);
  const place = known?.place ?? (h.country || '');
  const scene = known?.scene ?? LAND.find(([k]) => isKind(h, k))?.[1] ?? 'green hills and leafy trees, clear morning light';
  return `Wide landscape scene ${place ? `of ${place} ` : ''}in the style of a vintage travel illustration: ${scene}, bold flat colours, simple shapes, filling the whole picture, no border, no frame, no lettering`;
}
