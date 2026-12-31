import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Does the phone keep something for this trip that is not in the trip itself: a hotel we don't have, with its booking number, or
 * plans for a day? A trip with either is never "only this flight", so moving or deleting the flight leaves it (31 Dec 2026).
 */
export async function tripHoldsMore(tripId: string | undefined): Promise<boolean> {
  if (!tripId) return false;
  for (const key of ['stayodds_own_stays_v1', 'stayodds_trip_day_plans_v1']) {
    try {
      const list = JSON.parse((await AsyncStorage.getItem(key)) || '{}')?.[tripId];
      if (Array.isArray(list) && list.length) return true;
    } catch {
      return true; // can't tell: keep the trip
    }
  }
  return false;
}
