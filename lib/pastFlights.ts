/**
 * Flights that aren't part of a trip in the app: a history brought in from Flighty or another app, and old boarding
 * passes (Oliver 25 Dec). They show in Flights, the Passport and its widgets like any other flight. Kept on the phone, and on
 * the person's other devices when they switch that on (lib/sync.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FileFlight } from './flightFile';
import { flightLegKey, type TransportLeg } from './tripExport';

export const PAST_FLIGHTS_KEY = 'stayodds_past_flights_v1';

export interface LogFlight extends TransportLeg {
  id: string;
  /** minutes late reaching the gate, when the other app knew it */
  lateMin?: number;
  source?: string;
}

let memo: { raw: string; list: LogFlight[] } | null = null;

export async function loadPastFlights(): Promise<LogFlight[]> {
  const raw = (await AsyncStorage.getItem(PAST_FLIGHTS_KEY).catch(() => null)) || '[]';
  if (memo?.raw === raw) return memo.list;
  let list: LogFlight[] = [];
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) list = arr.filter((f) => f && f.id && f.date && f.fromCode && f.toCode);
  } catch {
    // unreadable: nothing to show
  }
  memo = { raw, list };
  return list;
}

const listeners = new Set<() => void>();
/** tells an open Flights page that the list changed, also when it came from another device */
export function onPastFlights(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

function tellSync(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./sync') as typeof import('./sync')).notePassportChange();
  } catch {}
}

/** the list as it came from the person's other devices (lib/sync.ts) */
export const replacePastFlights = (list: LogFlight[]): Promise<void> => save(list);

async function save(list: LogFlight[]): Promise<void> {
  await AsyncStorage.setItem(PAST_FLIGHTS_KEY, JSON.stringify(list));
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
  } catch {}
  for (const l of listeners) l();
}

/** Adds the ones not there yet. A flight already kept only gains what it was missing (seat, plane, times). */
export async function addPastFlights(flights: (FileFlight | TransportLeg)[], source: string): Promise<{ added: number; already: number }> {
  const list = [...(await loadPastFlights())];
  const at = new Map(list.map((f, i) => [f.id, i]));
  let added = 0;
  let already = 0;
  for (const f of flights) {
    if (!f.date || !f.fromCode || !f.toCode) continue;
    const id = flightLegKey(f);
    const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v != null && v !== '')) as unknown as LogFlight;
    const i = at.get(id);
    if (i != null) {
      list[i] = { ...clean, ...list[i] };
      already++;
      continue;
    }
    at.set(id, list.length);
    list.push({ ...clean, mode: 'flight', id, source });
    added++;
  }
  await save(list);
  tellSync();
  return { added, already };
}

export async function removePastFlight(id: string): Promise<void> {
  await save((await loadPastFlights()).filter((f) => f.id !== id));
  tellSync();
}

/** everything that came from one app, in one go (a wrong file) */
export async function removePastFlightsFrom(source: string): Promise<number> {
  const list = await loadPastFlights();
  const keep = list.filter((f) => f.source !== source);
  if (keep.length !== list.length) {
    await save(keep);
    tellSync();
  }
  return list.length - keep.length;
}
