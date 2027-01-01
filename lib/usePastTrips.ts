import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import './ownStays'; // a trip with a hotel we do not have lasts until its check-out
import { isPastTrip } from './tripOver';
import type { TripCollection } from './store';
import type { TripPlanMeta } from './tripExport';

/** The trips split into the ones ahead (or with no dates) and the ones that are over, for lists outside the planner. */
export function usePastTrips(trips: TripCollection[], refresh?: unknown): { ahead: TripCollection[]; past: TripCollection[]; meta: Record<string, TripPlanMeta> } {
  const [meta, setMeta] = useState<Record<string, TripPlanMeta>>({});
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const v = raw ? JSON.parse(raw) : null;
        if (live && v && typeof v === 'object') setMeta(v as Record<string, TripPlanMeta>);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [trips, refresh]);
  const over = (c: TripCollection) => c.id !== 'trip_showcase_asia_maldives' && isPastTrip(c, meta[c.id]);
  return { ahead: trips.filter((c) => !over(c)), past: trips.filter(over), meta };
}
