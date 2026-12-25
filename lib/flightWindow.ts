import { airportByCode, airportTimeZone, formatInZone } from './airports';
import { alongRoute, distKm, flightRoute } from './flightPath';
import { t } from './i18n';
import { windowPick, type WindowPick, type WindowSight } from './windowSeat';

/** the side to sit on for a flight between two airports, or null for a short hop or one that is dark all the way */
export function pickForFlight(fromCode: string | undefined, toCode: string | undefined, dep: number, arr: number): WindowPick | null {
  const a = airportByCode(fromCode);
  const b = airportByCode(toCode);
  if (!a || !b || distKm(a, b) < 150) return null;
  const route = flightRoute(a, b);
  return windowPick((k) => alongRoute(route, k), dep, arr, b.code);
}

export const sightName = (x: WindowSight) => (x.kind === 'sunset' ? t('Sunset') : x.kind === 'sunrise' ? t('Sunrise') : x.kind === 'shade' ? t('Out of the sun') : t(x.name));

/** "14:20 HND": the first half of the flight in the time of where you left, the rest in the time of where you land */
export function sightTime(x: WindowSight, f: { dep: number; arr: number; fromCode: string; toCode: string }): string {
  const c = x.at - f.dep > (f.arr - f.dep) / 2 ? f.toCode : f.fromCode;
  const z = airportTimeZone(c);
  return z ? `${formatInZone(new Date(x.at), z)} ${c}` : '';
}

/** dark outside from take-off to landing: no side is better */
export function darkAllTheWay(fromCode: string | undefined, toCode: string | undefined, dep: number, arr: number): boolean {
  const a = airportByCode(fromCode);
  const b = airportByCode(toCode);
  const h = (arr - dep) / 3600000;
  return !!a && !!b && distKm(a, b) >= 150 && h > 0.5 && h <= 24 && !pickForFlight(fromCode, toCode, dep, arr);
}
