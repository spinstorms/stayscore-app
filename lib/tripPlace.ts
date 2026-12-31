import { airportByCode, airportCountry, searchAirports } from './airports';
import { countryPhoto } from './countryPhotos';
import { airportTown } from './legSlots';
import { kmBetween } from './planeMath';
import { countryName } from './regionFlags';
import { computeStayOdds } from './scoring';
import { legFlights } from './tripExport';
import type { TripPlanMeta } from './tripExport';
import type { Hotel } from './types';

/** Where a trip with flights but no hotels yet is going (Oliver, 28 Dec 2026: QF1 added as a new trip gave a blank card and
 *  an empty page): the last airport of the way there, else where the way home starts. */
export interface TripPlace { code: string; town: string; iso: string; country: string; lat: number; lng: number }

export function tripPlace(meta?: Partial<TripPlanMeta> | null): TripPlace | null {
  const out = legFlights(meta?.arrivalLeg);
  const home = legFlights(meta?.departureLeg);
  // the last airport reached without a break: a flight that starts somewhere else (one to London, added the same day as London to
  // Singapore) is not where the trip goes (31 Dec 2026)
  let end = out[0]?.toCode;
  for (const l of out.slice(1)) {
    const here = airportByCode(end);
    const next = airportByCode(l.fromCode);
    if (l.fromCode !== end && !(here && next && kmBetween(here, next) < 200)) break;
    end = l.toCode ?? end;
  }
  const a = airportByCode(end) ?? airportByCode(home[0]?.fromCode);
  if (!a) return null;
  const iso = airportCountry(a.code) ?? '';
  return { code: a.code, town: airportTown(a.code), iso, country: iso ? countryName(iso) : '', lat: a.lat, lng: a.lng };
}

/** A trip with nothing left in it, from its name ("London to Bangkok" is Bangkok): only for its photo, never a black box */
export function placeFromName(name?: string): TripPlace | null {
  const words = (name || '').trim().split(/\s+/);
  // the end of the name, longest first: "London to New York" is New York, not York
  for (let i = Math.max(0, words.length - 3); i < words.length; i++) {
    const q = words.slice(i).join(' ');
    if (q.length < 3) continue;
    const a = searchAirports(q, 3).find((x) => airportTown(x.code).toLowerCase() === q.toLowerCase());
    if (a) return tripPlace({ arrivalLeg: { mode: 'flight', toCode: a.code } });
  }
  return null;
}

const named = new Map<string, TripPlace | null>();
/** where a trip with no hotels goes: its flights, else its own name. Every page asks this one, so a trip whose flight was
 *  taken out ("Helsinki to Bangkok") never wears some other place's photo */
export function goesTo(meta: Partial<TripPlanMeta> | null | undefined, name?: string): TripPlace | null {
  const byFlight = tripPlace(meta);
  if (!name) return byFlight;
  const byName = () => {
    if (!named.has(name)) named.set(name, placeFromName(name));
    return named.get(name) ?? null;
  };
  if (!byFlight) return byName();
  // its only flight was saved as the way home, but the trip is named for where that flight lands: "London to Singapore" with
  // London to Singapore showed London (31 Dec 2026)
  const home = meta?.arrivalLeg ? [] : legFlights(meta?.departureLeg);
  const lands = airportByCode(home[home.length - 1]?.toCode);
  const says = lands ? byName() : null;
  return says && lands && kmBetween(says, lands) < 100 ? says : byFlight;
}

const last: { key: string; list: Hotel[] } = { key: '', list: [] };
/** the best scored hotels near it, best first: a drive away, else in the same country */
export function hotelsNearPlace(hotels: Hotel[], p: TripPlace | null, n = 4): Hotel[] {
  if (!p) return [];
  const key = `${p.code}|${n}|${hotels.length}`;
  if (last.key === key) return last.list;
  const rows = hotels.filter((h) => h.thumbnail && typeof h.lat === 'number' && typeof h.lng === 'number').map((h) => ({ h, km: kmBetween(p, { lat: h.lat as number, lng: h.lng as number }) }));
  // its own country first: an island across the water from Singapore is Indonesia
  const near = rows.filter((x) => x.km < 90);
  const home = near.filter((x) => x.h.country === p.country);
  const from = home.length ? home : near.length ? near : rows.filter((x) => x.h.country === p.country);
  last.key = key;
  last.list = from.map((x) => ({ h: x.h, s: computeStayOdds(x.h).greatStayOdds ?? -1 })).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.h);
  return last.list;
}

/** the picture of the country it goes to */
export const placePhoto = (p: TripPlace | null) => (p?.iso ? countryPhoto(p.iso) : undefined);
