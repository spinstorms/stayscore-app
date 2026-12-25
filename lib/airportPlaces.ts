import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * What's inside the big airports (Oliver 25 Dec: "open up and say Starbucks, McDonald's, what lounges there are"):
 * lounges, coffee, food, bars, shops and services, by terminal and nearest gate. From OpenStreetMap, collected by the
 * website (scripts/build_airport_places.py) and served as one small file per airport, so nothing is looked up live and
 * nothing costs anything. Must show "© OpenStreetMap contributors".
 */
export type AirportKind = 'lounge' | 'coffee' | 'food' | 'bar' | 'shop' | 'pharmacy' | 'money' | 'bags' | 'shower' | 'prayer' | 'water' | 'hotel';
export interface AirportPlace { name: string; kind: AirportKind; terminal: string; /** one line for a name found several times */ gates: string[]; count: number; /** null when the airport's own page names it but the map has no spot for it */ lat: number | null; lng: number | null; hours: string }
export interface AirportPlaces { code: string; terminals: string[]; places: AirportPlace[] }
type Raw = { code: string; terminals: string[]; places: [string, AirportKind, string, string, number, number, string, string][] };

const BASE = 'https://stayodds.com/data/airports/';
const DAY = 86_400_000;
const mem = new Map<string, unknown>();

/** the saved copy at once when it is under a week old, the web otherwise, and an old copy when there is no signal */
async function get<T>(name: string, days: number): Promise<T | null> {
  if (mem.has(name)) return mem.get(name) as T;
  const key = `stayodds_airport_${name}_v1`;
  let old: T | null = null;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      const d = JSON.parse(raw) as { at: number; data: T };
      if (Date.now() - d.at < days * DAY) { mem.set(name, d.data); return d.data; }
      old = d.data;
    }
  } catch { /* read it again */ }
  try {
    const r = await fetch(`${BASE}${name}.json?d=${Math.floor(Date.now() / DAY)}`);
    if (!r.ok) return old;
    const data = (await r.json()) as T;
    mem.set(name, data);
    void AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), data })).catch(() => undefined);
    return data;
  } catch {
    return old;
  }
}

/** the airports we have a list for, so the button only shows where there is something behind it */
export async function airportHasPlaces(code?: string | null): Promise<boolean> {
  if (!code) return false;
  const ix = await get<Record<string, number>>('index', 0.25);
  return !!ix?.[code.toUpperCase()];
}

/** the same name in the same terminal is one line with all its gates */
export function groupPlaces(raw: Raw): AirportPlaces {
  const by = new Map<string, AirportPlace>();
  for (const [name, kind, terminal, gate, lat, lng, hours] of raw.places) {
    const k = `${kind}|${terminal}|${name.toLowerCase()}`;
    const have = by.get(k);
    if (have) {
      have.count++;
      if (gate && !have.gates.includes(gate)) have.gates.push(gate);
      if (!have.hours) have.hours = hours;
    } else by.set(k, { name, kind, terminal, gates: gate ? [gate] : [], count: 1, lat, lng, hours });
  }
  return { code: raw.code, terminals: raw.terminals, places: [...by.values()] };
}

export async function airportPlaces(code: string): Promise<AirportPlaces | null> {
  const raw = await get<Raw>(code.toUpperCase(), 7);
  return raw?.places?.length ? groupPlaces(raw) : null;
}

/** "Terminal 5", "T5", "5" from the flight data -> the list's own name for it, else null (show every terminal) */
export function matchTerminal(list: string[], t?: string | null): string | null {
  const v = (t || '').toUpperCase().replace(/^TERMINAL\s*/, '').replace(/^T(?=\w)/, '').trim();
  if (!v) return null;
  const full: Record<string, string> = { N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST', I: 'INTERNATIONAL', D: 'DOMESTIC', M: 'MAIN' };
  return list.find((x) => x.toUpperCase() === v) ?? list.find((x) => x.toUpperCase() === full[v]) ?? list.find((x) => /^\d/.test(v) && x === v.replace(/\D.*$/, '')) ?? null;
}
