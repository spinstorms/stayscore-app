/**
 * Is the trip really over? The recap used to open on the last check-out DAY, so it came up on the flight home while
 * BA803 was still in the air (Oliver 13 Dec: "it shouldn't do that... use location and once we are in the airport
 * say that; worst case it comes up when about to land"). Now, when the trip ends with a flight home, it waits for:
 *  - the flight data saying it has landed, or
 *  - the phone being at the arrival airport after take-off (the same location check as hasLeftAirport), or
 *  - the landing time (with any known delay) being 10 minutes away or past.
 */
import { legTimes } from './homeTime';
import { legFlights, type TransportLeg, type TripPlanMeta } from './tripExport';

const MIN = 60000;

/** the trip's flight home, when it has one with a time */
function homeLeg(meta: TripPlanMeta | null | undefined): TransportLeg | null {
  // the last flight of the journey home (via Warsaw: the one that lands at home)
  const chain = legFlights(meta?.departureLeg);
  const leg = chain[chain.length - 1];
  if (!leg || (leg.mode && leg.mode !== 'flight') || !leg.date) return null;
  return leg;
}

/** Sync answer from times only (saved delay included when the cache is loaded): true once it's about to land. */
export function homeFlightAboutToLand(meta: TripPlanMeta | null | undefined, homeZone: string, now = Date.now()): boolean {
  const leg = homeLeg(meta);
  if (!leg) return true;
  let lt = legTimes(leg, homeZone);
  try {
    const fs = require('./flightStatus') as typeof import('./flightStatus');
    const live = fs.cachedLiveFlight(leg.carrier, leg.date, fs.legEnds(leg));
    if (live?.flightStatus === 'landed') return true;
    if (live) lt = fs.applyLiveTimes(lt, live);
  } catch {}
  const dep = lt.depart?.getTime();
  const arr = lt.arrive?.getTime();
  if (arr && (!dep || arr > dep)) return now >= arr - 10 * MIN;
  if (dep) return now >= dep + 3 * 3600000; // no landing time: give it a long flight's worth
  // only a date: the day after
  return now >= Date.parse(`${leg.date}T23:59:00`);
}

/** Full answer: times, the saved flight data, and the phone being at the arrival airport after take-off. */
export async function homeFlightLanded(meta: TripPlanMeta | null | undefined, homeZone: string, now = Date.now()): Promise<boolean> {
  const leg = homeLeg(meta);
  if (!leg) return true;
  try {
    await (require('./flightStatus') as typeof import('./flightStatus')).warmLiveFlightCache();
  } catch {}
  if (homeFlightAboutToLand(meta, homeZone, now)) return true;
  const dep = legTimes(leg, homeZone).depart?.getTime();
  if (!dep || now < dep + 30 * MIN || !leg.toCode) return false;
  try {
    const { airportByCode } = require('./airports') as typeof import('./airports');
    const nb = require('./nearby') as typeof import('./nearby');
    const ap = airportByCode(leg.toCode);
    if (!ap) return false;
    const here = (await nb.getCurrentLocation().catch(() => null)) ?? (await nb.getLastLocation());
    return Boolean(here && nb.distanceKm(here, { lat: ap.lat, lng: ap.lng }) < 8);
  } catch {
    return false;
  }
}
