/**
 * The third hotel on Compare (Oliver, 26 Dec 2026: "show the best rated hotel in the area you're staying, and maybe the
 * second best if it is selected"). Same place first; where nothing else is there, the search goes a little wider. No React.
 */
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { placeOf } from './priceYearMath.ts';

export interface Rated {
  id: string;
  name: string;
  location: string;
  country: string;
  lat: number;
  lng: number;
}
export interface BestNearby<T> {
  hotel: T;
  /** the town or island it is the best in */
  place: string;
  /** nothing else in the place itself: this one is within a drive of it */
  near: boolean;
  /** a hotel already being compared scores higher, so this is the next best */
  next: boolean;
}

function km(a: Rated, b: Rated): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const placed = (h: Rated) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && !(h.lat === 0 && h.lng === 0);

/** `score` gives a hotel's %, or null when it has none or shouldn't be offered; `reviews` settles a tie */
export function bestNearby<T extends Rated>(all: T[], picked: T[], score: (h: T) => number | null, reviews: (h: T) => number): BestNearby<T> | null {
  const taken = new Set(picked.map((h) => h.id));
  for (const me of picked) {
    const place = placeOf(me);
    if (!place) continue;
    const here = (h: T) => h.country === me.country && placeOf(h) === place;
    const rings: { near: boolean; keep: (h: T) => boolean }[] = [{ near: false, keep: here }];
    if (placed(me)) for (const d of [40, 120]) rings.push({ near: true, keep: (h) => here(h) || (placed(h) && km(me, h) <= d) });
    for (const ring of rings) {
      const rated = all.filter(ring.keep).flatMap((h) => {
        const s = score(h);
        return s == null ? [] : [{ h, s, n: reviews(h) }];
      });
      const best = rated.filter((x) => !taken.has(x.h.id)).sort((a, b) => b.s - a.s || b.n - a.n || a.h.name.localeCompare(b.h.name))[0];
      if (best) return { hotel: best.h, place, near: ring.near, next: rated.some((x) => taken.has(x.h.id) && x.s >= best.s) };
    }
  }
  return null;
}
