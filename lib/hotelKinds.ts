import type { Hotel } from './types';

/**
 * What kind of place a hotel is, worked out from where it stands: sand on the map beside it, how warm the sea gets, how
 * near a big city's centre, a ski town, a game reserve. The lists used to go by loose words, so a cold-water lodge in
 * South Africa led Beach because its name has "Beach" in it, and a rainforest resort was a city break (Oliver, 27 Dec 2026:
 * "I'm not sure they should be listed as a beach resort"). Made by scripts/hotel-kinds.py; run it when hotels are added.
 *   b a beach resort · s sand or sea close by, but not what people mean by a beach resort · c city · m mountains · w safari
 */
export type HotelKind = 'b' | 's' | 'c' | 'm' | 'w';
let kinds: Map<string, string> | null = null;
function load(): Map<string, string> {
  if (kinds) return kinds;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const file = require('../assets/data/hotel-kinds.json') as Record<string, string>;
  kinds = new Map();
  for (const [k, ids] of Object.entries(file)) for (const id of ids.split(' ')) kinds.set(id, k);
  return kinds;
}
export function isKind(h: Pick<Hotel, 'id' | 'region'>, k: HotelKind): boolean {
  const mine = load().get(h.id);
  // a new Maldives hotel, not sorted yet: every one of them is on a beach
  return mine ? mine.includes(k) : k === 'b' && h.region === 'Maldives';
}
