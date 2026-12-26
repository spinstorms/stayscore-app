import { MAIN_AIRLINE } from './airlineMain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerAirport } from './airports';

/**
 * Finds the airports for a flight number (e.g. "BA 800" → LHR → KEF) from adsbdb.com, a free public
 * flight-route database with no key or cost. Routes can change by season, so the app always says
 * "check against your booking". Results are cached on the phone so each flight number is asked once.
 */
export interface FlightRoute {
  flight: string;
  fromCode: string;
  toCode: string;
  fromCity?: string;
  toCity?: string;
  airline?: string;
}

const CACHE_KEY = 'stayodds_flight_routes_v1';
type Cached = FlightRoute & { ap?: [string, number, number, string, string?][] ; at: number };
let cache: Record<string, Cached | null> | null = null;
/** a "not found" is only trusted for 6 hours: one bad answer or network blip must not hide a flight for good */
const MISS_MS = 6 * 3600_000;
const MISS_KEY = 'stayodds_flight_route_misses_v1';
let misses: Record<string, number> | null = null;
async function loadMisses(): Promise<Record<string, number>> {
  if (misses) return misses;
  try {
    misses = JSON.parse((await AsyncStorage.getItem(MISS_KEY)) || '{}') || {};
  } catch {
    misses = {};
  }
  return misses!;
}

async function loadCache(): Promise<Record<string, Cached | null>> {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) || '{}') || {};
  } catch {
    cache = {};
  }
  for (const r of Object.values(cache!)) for (const a of r?.ap || []) registerAirport(a[0], a[1], a[2], a[3], a[4]);
  return cache!;
}

/** "ba 0800" → "BA800"; null if it doesn't look like a flight number. */
export function normaliseFlightNumber(text?: string | null): string | null {
  const m = (text || '').trim().toUpperCase().match(/^([A-Z0-9]{2})[\s -]*0*(\d{1,4})[A-Z]?$/);
  if (!m || /^\d{2}$/.test(m[1])) return null;
  return `${m[1]}${m[2]}`;
}

export async function lookupFlightRoute(text?: string | null): Promise<FlightRoute | null> {
  const flight = normaliseFlightNumber(text);
  if (!flight) return null;
  const c = await loadCache();
  const hit = c[flight];
  if (hit) return hit;
  // older versions kept "not found" (null) for ever; drop those and retry
  if (hit === null) delete c[flight];
  const m = await loadMisses();
  if (m[flight] && Date.now() - m[flight] < MISS_MS) return null;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const ask = (path: string) => fetch(`https://api.adsbdb.com/v0/${path}`, { signal: ctl.signal });
    let res = await ask(`callsign/${flight}`);
    // short numbers (QF1, EK4) are only known the airline's long way: QFA1, UAE4 (Oliver, 26 Dec 2026: QF1 wasn't found)
    if (!res.ok) {
      const code = flight.slice(0, 2);
      let icao: string | undefined = MAIN_AIRLINE[code];
      if (!icao) {
        const list = await ask(`airline/${code}`).then((r) => (r.ok ? r.json() : null)).then((r) => (Array.isArray(r?.response) ? (r.response as { iata?: string; icao?: string }[]) : []));
        icao = list.find((x) => x.iata === code && x.icao)?.icao;
      }
      if (icao) res = await ask(`callsign/${icao}${flight.slice(2)}`);
    }
    clearTimeout(timer);
    if (!res.ok) {
      if (res.status === 404) {
        m[flight] = Date.now();
        AsyncStorage.setItem(MISS_KEY, JSON.stringify(m)).catch(() => undefined);
      }
      return null;
    }
    const j = await res.json();
    const fr = j?.response?.flightroute;
    const o = fr?.origin;
    const d = fr?.destination;
    if (!o?.iata_code || !d?.iata_code) return null;
    const ap: Cached['ap'] = [
      [o.iata_code, o.latitude, o.longitude, o.name, o.country_iso_name],
      [d.iata_code, d.latitude, d.longitude, d.name, d.country_iso_name],
    ];
    for (const a of ap) registerAirport(a[0], a[1], a[2], a[3], a[4]);
    const route: Cached = {
      flight,
      fromCode: o.iata_code,
      toCode: d.iata_code,
      fromCity: o.municipality,
      toCity: d.municipality,
      airline: fr?.airline?.name,
      ap,
      at: Date.now(),
    };
    c[flight] = route;
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(c)).catch(() => undefined);
    return route;
  } catch {
    return null;
  }
}

/** Load cached airports at start-up so times for learned airports show straight away. */
export function primeFlightRoutes(): void {
  void loadCache();
}
