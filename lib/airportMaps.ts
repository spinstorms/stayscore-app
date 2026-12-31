import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { readAirportMap, type AirportMap } from './airportMapShape';

/**
 * Our own airport maps (Oliver, 31 Dec 2026), one small file per airport on our website, made by scripts/airport-maps/make.py from
 * OpenStreetMap. A map you have opened once stays on the phone, so it works in an airport without internet. We learn nothing about
 * who looks: it is a plain file, the same for everybody.
 */
export const AIRPORT_MAPS_URL = 'https://stayodds.com/data/airport-maps';
const DAY = 86_400_000;
const keyOf = (name: string) => `stayodds_airport_map_${name}_v1`;
type Kept = { at: number; data: unknown };

const mem = new Map<string, unknown>();
async function kept(name: string): Promise<Kept | null> {
  try { const raw = await AsyncStorage.getItem(keyOf(name)); return raw ? (JSON.parse(raw) as Kept) : null; } catch { return null; }
}
/** the web's copy, kept on the phone. 'gone': we took this airport away; null: no answer */
async function fresh(name: string): Promise<unknown | 'gone' | null> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20_000);
  try {
    const r = await fetch(`${AIRPORT_MAPS_URL}/${name}.json?d=${Math.floor(Date.now() / DAY)}`, { signal: stop.signal });
    if (r.status === 404) return 'gone';
    if (!r.ok) return null;
    const data: unknown = await r.json();
    if (name === 'index' ? !codesIn(data) : !readAirportMap(data)) return null;
    mem.set(name, data);
    void AsyncStorage.setItem(keyOf(name), JSON.stringify({ at: Date.now(), data })).catch(() => undefined);
    return data;
  } catch { return null; } finally { clearTimeout(timer); }
}
type Has = Record<string, { gates: number }>;
const codesIn = (j: unknown): Has | null => { const a = (j as { airports?: Has } | null)?.airports; return a && typeof a === 'object' ? a : null; };

/** the airports there is a map for, as far as this phone knows: asked once a day, the phone's own copy meanwhile */
let asking: Promise<Has> | null = null;
export function airportMapList(): Promise<Has> {
  return (asking ??= (async () => {
    const own = await kept('index');
    const j = own && Date.now() - own.at < DAY ? own.data : await fresh('index');
    if (!codesIn(j)) asking = null; // no internet: ask again next time
    return codesIn(j) ?? codesIn(own?.data) ?? {};
  })());
}
/** is there a map of this airport, and are its gates on it? null until we know, and where there is none */
export function useAirportMapThere(code?: string | null): { gates: number } | null {
  const [list, setList] = useState<Has | null>(null);
  useEffect(() => {
    let on = true;
    void airportMapList().then((l) => { if (on) setList(l); });
    return () => { on = false; };
  }, []);
  return list?.[(code ?? '').trim().toUpperCase()] ?? null;
}

/**
 * the map of an airport: the phone's own copy at once, however old, and a newer one for the next time when that is over a month old.
 * 'none': there is no map; 'offline': there may be, but the phone could not ask.
 */
export async function airportMap(code: string): Promise<AirportMap | 'none' | 'offline'> {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(c)) return 'none';
  const now = readAirportMap(mem.get(c));
  if (now) return now;
  const own = await kept(c), m = readAirportMap(own?.data);
  if (m) {
    mem.set(c, own!.data);
    if (Date.now() - own!.at > 30 * DAY) void fresh(c);
    return m;
  }
  const j = await fresh(c);
  return j === 'gone' ? 'none' : readAirportMap(j) ?? 'offline';
}
