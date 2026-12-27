import { bestNearby, type BestNearby } from './bestNearby';
import { getPropertyStatusMeta } from './propertyStatus';
import { computeStayOdds, isVisitedProperty } from './scoring';
import type { Hotel } from './types';

/**
 * The third hotel for a comparison: the best rated where these two are, or the next best when that one is already here
 * (Oliver, 26 and 27 Dec 2026). One rule for the simple and the full Compare, so both suggest the same hotel.
 */
export const thirdHotel = (hotels: Hotel[], a: Hotel, b: Hotel): BestNearby<Hotel> | null =>
  bestNearby(
    hotels,
    [a, b],
    (h) => (getPropertyStatusMeta(h).tone === 'danger' ? null : computeStayOdds(h).greatStayOdds ?? null),
    (h) => h.verifiedGuest?.licensed?.reviewCount ?? 0
  );

/** nothing rated around them: one of our own stays, then anything else */
export const thirdFallback = (hotels: Hotel[], a: Hotel, b: Hotel): Hotel | undefined => {
  const rest = hotels.filter((h) => h.id !== a.id && h.id !== b.id);
  return rest.find(isVisitedProperty) ?? rest[0];
};
