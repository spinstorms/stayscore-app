import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { PastVisit } from './photoTrips';

/** Trips found in your photos and kept (Oliver 25 Dec: "past trips from photos, that's a cool idea"). On this phone only:
 * a country, dates, a rough place and the hotels you said you stayed at. Never the photos. */
export interface SavedVisit extends PastVisit {
  /** hotels you said yes to */
  stayed: string[];
}
export const PAST_PLACES_KEY = 'stayodds_past_places_v1';
const KEY = PAST_PLACES_KEY;
const listeners = new Set<(v: SavedVisit[]) => void>();
let mem: SavedVisit[] | null = null;

export async function loadPastPlaces(): Promise<SavedVisit[]> {
  if (mem) return mem;
  try {
    const d = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    mem = Array.isArray(d) ? d.filter((v) => v && v.id && v.country && v.from && v.to).map((v) => ({ ...v, stayed: Array.isArray(v.stayed) ? v.stayed : [], hotelIds: Array.isArray(v.hotelIds) ? v.hotelIds : [] })) : [];
  } catch {
    mem = [];
  }
  return mem!;
}
export async function savePastPlaces(v: SavedVisit[]): Promise<void> {
  mem = [...v].sort((a, b) => b.from.localeCompare(a.from));
  await AsyncStorage.setItem(KEY, JSON.stringify(mem)).catch(() => undefined);
  for (const l of listeners) l(mem);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./cloudPassport') as typeof import('./cloudPassport')).passportChanged();
  } catch {}
}
/** the trips you kept, live */
export function usePastPlaces(): SavedVisit[] {
  const [v, setV] = useState<SavedVisit[]>(mem ?? []);
  useEffect(() => {
    let on = true;
    void loadPastPlaces().then((x) => { if (on) setV(x); });
    listeners.add(setV);
    return () => { on = false; listeners.delete(setV); };
  }, []);
  return v;
}
export const placeCountries = (v: SavedVisit[], year: number | 'all'): string[] =>
  [...new Set(v.filter((x) => year === 'all' || (Number(x.from.slice(0, 4)) <= year && Number(x.to.slice(0, 4)) >= year)).map((x) => x.country))];
