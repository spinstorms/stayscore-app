/**
 * Flights taken off Home by hand (Oliver, 31 Dec 2026: "press and hold on it to delete or archive it without having to go into
 * the flight"). Only Home leaves them out: they stay in Flights, in their trip, on the widgets and in the Passport once flown.
 * Kept on this phone, by flightLegKey.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const HOME_ARCHIVE_KEY = 'stayodds_home_archived_flights_v1';
const YEAR = 365 * 24 * 3600000;

/** the saved list, without anything put away more than a year ago */
export function readArchive(raw: string | null, now: number): Record<string, number> {
  try {
    const all = JSON.parse(raw || '{}');
    if (!all || typeof all !== 'object' || Array.isArray(all)) return {};
    return Object.fromEntries(Object.entries(all).filter((x): x is [string, number] => typeof x[1] === 'number' && now - x[1] < YEAR));
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();
/** told when a flight is put away, brought back or deleted from Home, so the open page changes at once */
export function onHomeFlights(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}
export const homeFlightsChanged = () => listeners.forEach((f) => f());

export async function archivedFlights(): Promise<Record<string, number>> {
  return readArchive(await AsyncStorage.getItem(HOME_ARCHIVE_KEY).catch(() => null), Date.now());
}

export async function archiveFlight(key: string, away: boolean): Promise<void> {
  const all = await archivedFlights();
  if (away) all[key] = Date.now();
  else delete all[key];
  await AsyncStorage.setItem(HOME_ARCHIVE_KEY, JSON.stringify(all)).catch(() => undefined);
  homeFlightsChanged();
}
