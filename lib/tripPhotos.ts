import { useMemo } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { useStayOdds } from './store';
import { baseHotelId } from './tripExport';
import { tripCover, useTripCovers } from './tripCover';
import { goesTo, hotelsNearPlace } from './tripPlace';
import { usePastTrips } from './usePastTrips';

/** the photo each of these trips wears everywhere else: the one somebody chose, else where it goes. Never the same one twice */
export function useTripPhotos(ids: string[], on: boolean): Record<string, ImageSourcePropType | null> {
  const { hotels, tripCollections } = useStayOdds();
  const { meta } = usePastTrips(tripCollections, on);
  const covers = useTripCovers();
  const key = ids.join('|');
  return useMemo(() => {
    const out: Record<string, ImageSourcePropType | null> = {};
    if (!on) return out;
    const byId = new Map(hotels.map((h) => [h.id, h]));
    const used = new Set<string>();
    for (const id of key.split('|')) {
      const trip = tripCollections.find((x) => x.id === id);
      if (!trip) continue;
      const own = trip.hotelIds.flatMap((x) => byId.get(baseHotelId(x)) ?? byId.get(x) ?? []);
      const goes = own.length ? null : goesTo(meta[id], trip.name);
      const pic = tripCover(covers[id], own.length ? own : hotelsNearPlace(hotels, goes), used, goes);
      if (pic) used.add(pic.k);
      out[id] = (pic?.source as ImageSourcePropType | undefined) ?? null;
    }
    return out;
  }, [key, on, hotels, tripCollections, meta, covers]);
}
