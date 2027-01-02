import AsyncStorage from '@react-native-async-storage/async-storage';
import { yearsBack } from './dateLimits';
import { readTripMeta, SHOWCASE_ID } from './demoTrip';
import { deviceRegion } from './deviceCurrency';
import { t } from './i18n';
import { flagForCountry } from './regionFlags';
import type { TripCollection } from './store';
import { addDaysIso, baseHotelId, orderedStopIds, type TripPlanMeta } from './tripExport';
import { plannedStart } from './pastTrips';
import { gapDays } from './tripGaps';
import type { Hotel } from './types';

/**
 * Packing list for a trip that starts within a week (Home card, components/PackingCard.tsx). Free: the weather comes
 * from Open-Meteo (no key), asked from the phone and kept for a few hours; nothing goes to StayOdds' servers.
 * Within 16 days of the stay it is the real forecast; further out (the demo trip) it is the same dates last year,
 * shown as "Usually ...". The list itself is simple rules: clothes for the temperature, rain gear, sun cream, swimwear,
 * a plug adapter when the sockets differ from home, and the basics. Ticks are kept on the phone per trip.
 */

const META_KEY = 'stayodds_trip_plan_meta_v2';
const WX_KEY = 'stayodds_packing_wx_v3';
/** past years averaged for dates past the forecast */
const CLIMATE_YEARS = 10;
const TICKS_KEY = 'stayodds_packing_ticks_v1';
const FORECAST_TTL = 6 * 3600 * 1000;
const TYPICAL_TTL = 30 * 24 * 3600 * 1000;
const SOON_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, '0');
/** today on the phone's own calendar (not UTC), YYYY-MM-DD */
export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

// ---------------------------------------------------------------- trip stops

export interface StopDates {
  /** stop id in the trip (`<hotelId>~r<n>` for a repeat stay) */
  stopId: string;
  hotel: Hotel;
  checkIn: string;
  checkOut: string;
}

/** The trip's first day: the date set in the planner, else the first flight's date, else the earliest booking. */
export function tripStartDate(meta?: Partial<TripPlanMeta> | null): string {
  if (!meta) return '';
  const ok = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '');
  if (ok(meta.startDate)) return plannedStart(meta);
  if (ok(meta.arrivalLeg?.date)) return meta.arrivalLeg!.date!;
  return Object.values(meta.bookedCheckIn || {}).filter((d) => ok(d)).sort()[0] || '';
}

/** Each stop's dates, in the same order and with the same nights as the Trip Planner (3 nights when not set). */
export function tripStopDates(trip: TripCollection, meta: Partial<TripPlanMeta> | undefined, hotels: Hotel[], start: string): StopDates[] {
  if (!start) return [];
  const byId = new Map(hotels.map((h) => [h.id, h]));
  let cursor = start;
  let first = true;
  const out: StopDates[] = [];
  for (const stopId of orderedStopIds(trip.hotelIds, meta?.order)) {
    const nights = Math.max(1, meta?.nightsByHotel?.[stopId] ?? 3);
    const checkIn = first ? cursor : addDaysIso(cursor, gapDays(meta, stopId));
    first = false;
    const checkOut = addDaysIso(checkIn, nights);
    cursor = checkOut;
    const hotel = byId.get(baseHotelId(stopId));
    if (hotel) out.push({ stopId, hotel, checkIn, checkOut });
  }
  return out;
}

export async function readAllTripMeta(): Promise<Record<string, TripPlanMeta>> {
  try {
    return readTripMeta(await AsyncStorage.getItem(META_KEY));
  } catch {
    return {};
  }
}

export interface PackStop extends StopDates {
  city: string;
  /** ISO country code, when known */
  iso?: string;
}

export interface PackTrip {
  trip: TripCollection;
  stops: PackStop[];
  start: string;
  end: string;
  /** days until the first day (0 = today) */
  inDays: number;
  /** the example trip, shown so the card can be tried; it can be hidden */
  demo: boolean;
  hasFlight: boolean;
  /** a flight of 6 hours or more (earplugs, eye mask) */
  longFlight: boolean;
}

/** "Bangkok" from "Bangkok, Thailand" (or the country when that's all there is) */
export function cityOf(h: Hotel): string {
  const country = (h.country || '').trim().toLowerCase();
  const parts = (h.location || '').split(/[,/]/).map((x) => x.trim()).filter(Boolean);
  return parts.find((p) => p.toLowerCase() !== country) || h.country || h.name;
}

/** ISO code from the country name, using the flag table already in the app */
export function isoForCountry(country?: string | null): string | undefined {
  const flag = flagForCountry(country);
  if (!flag) return undefined;
  const cps = [...flag].map((c) => (c.codePointAt(0) ?? 0) - 0x1f1e6 + 65);
  return cps.length === 2 ? String.fromCharCode(...cps) : undefined;
}

/**
 * The trip to pack for: the soonest of your own trips starting in the next 7 days; when there isn't one, the example
 * trip (so the card can be seen working), unless it was hidden.
 */
export async function packingTrip(trips: TripCollection[], hotels: Hotel[], allowDemo = false, onlyTrip?: string): Promise<PackTrip | null> {
  if (!hotels.length) return null;
  const meta = await readAllTripMeta();
  const today = todayIso();
  const build = (trip: TripCollection, start: string, demo: boolean): PackTrip | null => {
    const m = meta[trip.id];
    const sd = tripStopDates(trip, m, hotels, start);
    if (!sd.length) return null;
    const legs = [m?.arrivalLeg, m?.departureLeg, ...Object.values(m?.legsByPair || {})];
    return {
      trip,
      start,
      end: sd[sd.length - 1].checkOut,
      inDays: Math.max(0, daysBetween(today, start)),
      demo,
      hasFlight: legs.some((l) => l?.mode === 'flight'),
      longFlight: legs.some((l) => l?.mode === 'flight' && flightHours(l.duration, l.departTime, l.arriveTime) >= 6),
      stops: sd.map((s) => ({ ...s, city: cityOf(s.hotel), iso: isoForCountry(s.hotel.country) })),
    };
  };
  const soon = trips
    .filter((tr) => tr.id !== SHOWCASE_ID && tr.hotelIds.length && (!onlyTrip || tr.id === onlyTrip))
    .map((tr) => ({ tr, start: tripStartDate(meta[tr.id]) }))
    .filter((x) => x.start && x.start >= today && (Boolean(onlyTrip) || daysBetween(today, x.start) <= SOON_DAYS))
    .sort((a, b) => a.start.localeCompare(b.start));
  for (const x of soon) {
    const p = build(x.tr, x.start, false);
    if (p) return p;
  }
  // the demo trip's packing list no longer fills Home (Oliver 14 Dec: Home was too busy, and a friend took the demo
  // for a real trip); packing shows for your own trips starting soon
  if (!allowDemo) return null;
  const demo = trips.find((tr) => tr.id === SHOWCASE_ID && tr.hotelIds.length);
  if (!demo || (await demoHidden())) return null;
  return build(demo, tripStartDate(meta[SHOWCASE_ID]) || '2027-07-10', true);
}

/** "11h 25m" → 11.4; without a duration, a long-haul guess from the times is not safe, so 0 */
function flightHours(duration?: string, _dep?: string, _arr?: string): number {
  const m = (duration || '').match(/(\d+)\s*h(?:\s*(\d+)\s*m)?/i);
  return m ? Number(m[1]) + Number(m[2] || 0) / 60 : 0;
}

const DEMO_HIDDEN_KEY = 'stayodds_packing_demo_hidden_v1';
async function demoHidden(): Promise<boolean> {
  return Boolean(await AsyncStorage.getItem(DEMO_HIDDEN_KEY).catch(() => null));
}
export async function hideDemoPacking(): Promise<void> {
  await AsyncStorage.setItem(DEMO_HIDDEN_KEY, '1').catch(() => undefined);
}

// ---------------------------------------------------------------- weather

export interface DayWx {
  date: string;
  max: number;
  min: number;
  /** chance of rain, 0 to 100 */
  rain: number;
  uv: number;
  code: number;
  /** an average of past years for this date, not a forecast */
  typical?: boolean;
}
export interface StopWx {
  days: DayWx[];
  /** every day is a 10-year average for those dates (the stay is too far off for a forecast) */
  typical: boolean;
  /** forecast for the first days, averages after */
  mixed?: boolean;
  /** how many past years the averages come from */
  years?: number;
}

async function cachedWx(cell: string): Promise<StopWx | undefined> {
  try {
    const c = JSON.parse((await AsyncStorage.getItem(WX_KEY)) || '{}') as Record<string, { at: number; v: StopWx }>;
    const hit = c[cell];
    if (!hit) return undefined;
    return Date.now() - hit.at < (hit.v.typical ? TYPICAL_TTL : FORECAST_TTL) ? hit.v : undefined;
  } catch {
    return undefined;
  }
}
async function rememberWx(cell: string, v: StopWx) {
  try {
    const c = JSON.parse((await AsyncStorage.getItem(WX_KEY)) || '{}') as Record<string, { at: number; v: StopWx }>;
    for (const k of Object.keys(c)) if (Date.now() - c[k].at > TYPICAL_TTL) delete c[k];
    c[cell] = { at: Date.now(), v };
    await AsyncStorage.setItem(WX_KEY, JSON.stringify(c));
  } catch {
    // fine
  }
}

const UA = { 'User-Agent': 'StayOdds/1.3 (travel app)', Accept: 'application/json' };
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** UV isn't in last year's records, so for "typical" weather it's estimated from how far from the equator and the month. */
function guessUv(lat: number, iso: string): number {
  const m = Number(iso.slice(5, 7));
  const summer = lat >= 0 ? m >= 5 && m <= 8 : m === 12 || m <= 2;
  const a = Math.abs(lat);
  if (a < 25) return 11;
  if (a < 35) return summer ? 9 : 5;
  if (a < 50) return summer ? 7 : 2;
  return summer ? 4 : 1;
}

/** The days the forecast really knows. Its last one or two of the 16 come back empty, and they read as "0°/0°, dry" and sunny
 *  (Edinburgh, 2 Jan 2027): those are left out, so the usual weather for the date takes their place. */
export function forecastDays(d: { time?: string[]; [k: string]: unknown }): DayWx[] {
  const at = (k: string, i: number) => (d[k] as (number | null)[] | undefined)?.[i];
  return (d.time ?? []).flatMap((date, i) =>
    typeof at('temperature_2m_max', i) !== 'number' || typeof at('temperature_2m_min', i) !== 'number'
      ? []
      : [{ date, max: num(at('temperature_2m_max', i)), min: num(at('temperature_2m_min', i)), rain: num(at('precipitation_probability_max', i)), uv: num(at('uv_index_max', i)), code: num(at('weather_code', i)) }],
  );
}

/** The weather for a stay's dates at the hotel: forecast when it's close enough, else the same dates last year. */
export async function stopWeather(lat: number, lng: number, checkIn: string, checkOut: string): Promise<StopWx | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const today = todayIso();
  // a stay that's over has no weather to come (it showed today's forecast under 11 to 13 Dec, Oliver 14 Dec)
  if (checkOut && addDaysIso(checkOut, -1) < today) return null;
  const from = checkIn < today ? today : checkIn;
  const lastDay = checkOut > from ? addDaysIso(checkOut, -1) : from;
  const cell = `${lat.toFixed(2)},${lng.toFixed(2)},${from},${lastDay}`;
  const hit = await cachedWx(cell);
  if (hit) return hit;
  const forecastEnd = addDaysIso(today, 15);
  try {
    const days: DayWx[] = [];
    // 1. the real forecast for the days that are close enough (about 16 days out)
    if (from <= forecastEnd) {
      const to = lastDay < forecastEnd ? lastDay : forecastEnd;
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,weather_code` +
        `&timezone=auto&start_date=${from}&end_date=${to}`;
      const res = await fetch(url, { headers: UA });
      if (!res.ok) return null;
      const d = (await res.json())?.daily;
      if (d?.time?.length) {
        days.push(...forecastDays(d));
      }
    }
    // 2. the rest of the stay: what those dates are usually like, from the last 10 years at the hotel (Oliver 14 Dec:
    // copying last year's weather wasn't a prediction). One small archive call per year, at most 14 days each.
    const known = days[days.length - 1]?.date;
    const restFrom = known ? addDaysIso(known, 1) : from;
    if (restFrom <= lastDay) {
      const restTo = daysBetween(restFrom, lastDay) > 13 ? addDaysIso(restFrom, 13) : lastDay;
      // the archive runs about a week behind, so the newest year used is the last one that has fully happened
      const newest = yearsBack((n) => addDaysIso(restTo, -365 * n) <= addDaysIso(today, -7));
      const years = Array.from({ length: CLIMATE_YEARS }, (_, i) => newest + i);
      const shiftBy = (iso: string, y: number) => `${Number(iso.slice(0, 4)) - y}${iso.slice(4)}`.replace(/-02-29$/, '-02-28');
      const runs = await Promise.all(
        years.map(async (y) => {
          try {
            const url =
              `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
              `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=auto` +
              `&start_date=${shiftBy(restFrom, y)}&end_date=${shiftBy(restTo, y)}`;
            const res = await fetch(url, { headers: UA });
            return res.ok ? (await res.json())?.daily ?? null : null;
          } catch {
            return null;
          }
        })
      );
      const got = runs.filter((d) => d?.time?.length);
      if (got.length) {
        const n = daysBetween(restFrom, restTo) + 1;
        for (let i = 0; i < n; i++) {
          const date = addDaysIso(restFrom, i);
          const vals = got.map((d) => ({ max: d.temperature_2m_max?.[i], min: d.temperature_2m_min?.[i], mm: d.precipitation_sum?.[i], code: d.weather_code?.[i] })).filter((v) => typeof v.max === 'number');
          if (!vals.length) continue;
          const avg = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
          // the weather most years had that day (by kind, so one storm year doesn't make every day stormy)
          const kinds: Record<number, number> = {};
          for (const v of vals) kinds[num(v.code)] = (kinds[num(v.code)] || 0) + 1;
          const code = Number(Object.entries(kinds).sort((x, y) => y[1] - x[1])[0][0]);
          days.push({
            date,
            max: avg(vals.map((v) => num(v.max))),
            min: avg(vals.map((v) => num(v.min))),
            // share of years it rained (1 mm or more) on that date: a real chance of rain
            rain: Math.round((100 * vals.filter((v) => num(v.mm) >= 1).length) / vals.length),
            uv: guessUv(lat, date),
            code,
            typical: true,
          });
        }
      }
    }
    const out: StopWx | null = days.length
      ? { days, typical: days.every((d) => d.typical), mixed: days.some((d) => d.typical) && days.some((d) => !d.typical), years: CLIMATE_YEARS }
      : null;
    if (out && out.days.length) {
      await rememberWx(cell, out);
      return out;
    }
    return null;
  } catch {
    return null;
  }
}

export interface WxSummary {
  /** average daytime high */
  high: number;
  /** hottest and coldest of the stay */
  hottest: number;
  coldest: number;
  rainLikely: boolean;
  storms: boolean;
  snow: boolean;
  uvMax: number;
  typical: boolean;
  /** headline, e.g. "31° and afternoon storms" */
  line: string;
  icon: 'thunderstorm' | 'rainy' | 'snow' | 'sunny' | 'partly-sunny' | 'cloudy' | 'cloud';
}

import { showTemp } from './temperature';
export { showTemp };

/** Sums up the first stop's weather (the headline) with every stop's extremes (the list). */
export function summarise(first: StopWx | null, all: (StopWx | null)[]): WxSummary | null {
  const days = all.flatMap((w) => w?.days ?? []);
  const lead = first?.days.length ? first.days : days;
  if (!lead.length) return null;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const share = (xs: DayWx[], f: (d: DayWx) => boolean) => xs.filter(f).length / Math.max(1, xs.length);
  const isStorm = (d: DayWx) => d.code >= 95;
  const isSnow = (d: DayWx) => (d.code >= 71 && d.code <= 77) || d.code === 85 || d.code === 86;
  const isWet = (d: DayWx) => d.rain >= 50 || (d.code >= 51 && d.code <= 67) || (d.code >= 80 && d.code <= 82) || isStorm(d);
  const high = avg(lead.map((d) => d.max));
  const storms = share(lead, isStorm) >= 0.3;
  const snow = share(lead, isSnow) >= 0.3;
  const wet = share(lead, isWet);
  const clear = share(lead, (d) => d.code <= 1);
  let what: string;
  let icon: WxSummary['icon'];
  if (snow) {
    what = t('snow');
    icon = 'snow';
  } else if (storms) {
    what = high >= 25 ? t('afternoon storms') : t('thunderstorms');
    icon = 'thunderstorm';
  } else if (wet >= 0.5) {
    what = high >= 24 ? t('tropical showers') : t('rain');
    icon = 'rainy';
  } else if (wet >= 0.25) {
    what = t('a few showers');
    icon = 'rainy';
  } else if (clear >= 0.5) {
    what = t('sunshine');
    icon = 'sunny';
  } else if (share(lead, (d) => d.code === 2) + clear >= 0.5) {
    what = t('sunny spells');
    icon = 'partly-sunny';
  } else if (share(lead, (d) => d.code === 45 || d.code === 48) >= 0.3) {
    what = t('mist and cloud');
    icon = 'cloud';
  } else {
    what = t('cloudy skies');
    icon = 'cloudy';
  }
  const typical = Boolean(first?.typical ?? all.find(Boolean)?.typical);
  const core = t('{temp} and {what}', { temp: showTemp(high), what });
  return {
    high,
    hottest: Math.max(...days.map((d) => d.max)),
    coldest: Math.min(...days.map((d) => d.min)),
    rainLikely: storms || share(days, isWet) >= 0.25,
    storms: storms || share(days, isStorm) >= 0.3,
    snow: snow || share(days, isSnow) >= 0.3,
    uvMax: Math.max(...days.map((d) => d.uv)),
    typical,
    line: typical ? t('Usually {line}', { line: core }) : core,
    icon,
  };
}

// ---------------------------------------------------------------- plugs

/** Socket types used in each country (the common ones), from the IEC's world plugs list. */
const PLUGS: Record<string, string> = {
  GB: 'G', IE: 'G', MT: 'G', CY: 'G', HK: 'G', MO: 'G', SG: 'G', MY: 'G', AE: 'G', QA: 'G', BH: 'G', KW: 'G', OM: 'DG',
  MV: 'DG', SC: 'G', MU: 'CG', KE: 'G', TZ: 'DG', UG: 'G', RW: 'CJ', ZM: 'CDG', ZW: 'DG', BW: 'DGM', GH: 'DG', NG: 'DG',
  LK: 'DGM', BN: 'G', JE: 'G', GG: 'G', IM: 'G', GI: 'CG', BM: 'AB', KY: 'AB', VG: 'AB', AG: 'AB', BB: 'AB', LC: 'G',
  GD: 'G', DM: 'DG', KN: 'DG', VC: 'AGI', TC: 'AB', BS: 'AB', JM: 'AB', TT: 'AB', VI: 'AB', PR: 'AB',
  US: 'AB', CA: 'AB', MX: 'AB', CR: 'AB', PA: 'AB', GT: 'AB', HN: 'AB', SV: 'AB', NI: 'AB', BZ: 'ABG', CO: 'AB',
  EC: 'AB', VE: 'AB', DO: 'AB', CU: 'ABC', HT: 'AB', JP: 'AB', TW: 'AB', PH: 'ABC', GU: 'AB', MH: 'AB', FM: 'AB',
  PE: 'AC', BO: 'AC', TH: 'ABCO', VN: 'AC', KH: 'ACG', LA: 'ABCE', MM: 'CDFG', BR: 'CN', CL: 'CL', AR: 'CI', UY: 'CFL',
  PY: 'C', AU: 'I', NZ: 'I', FJ: 'I', CK: 'I', PG: 'I', TO: 'I', WS: 'I', VU: 'I', CN: 'ACI', KI: 'I',
  PF: 'CE', NC: 'CF', IN: 'CDM', NP: 'CDM', BT: 'CDGM', BD: 'CDGK', PK: 'CD', ZA: 'CDMN', NA: 'DM', LS: 'M', SZ: 'M',
  MZ: 'CFM', IL: 'CH', PS: 'CH', JO: 'CDFGJ', LB: 'CDG', SA: 'G', EG: 'CF', MA: 'CE', TN: 'CE', DZ: 'CF',
  FR: 'E', BE: 'E', MC: 'E', PL: 'E', CZ: 'E', SK: 'E', IT: 'CFL', SM: 'CFL', VA: 'CFL', CH: 'CJ', LI: 'CJ', DK: 'CK',
  FO: 'CK', GL: 'CK', DE: 'CF', AT: 'CF', NL: 'CF', LU: 'CF', ES: 'CF', PT: 'CF', AD: 'CF', SE: 'CF', NO: 'CF',
  FI: 'CF', IS: 'CF', GR: 'CF', HR: 'CF', SI: 'CF', HU: 'CF', RO: 'CF', BG: 'CF', RS: 'CF', ME: 'CF', BA: 'CF',
  MK: 'CF', AL: 'CF', EE: 'CF', LV: 'CF', LT: 'CF', TR: 'CF', GE: 'CF', AM: 'CF', AZ: 'CF', RU: 'CF', UA: 'CF',
  KZ: 'CF', UZ: 'CF', MN: 'CE', KR: 'CF', ID: 'CF', TL: 'CEFI', IR: 'CF', IQ: 'CDG', ET: 'CEFL', SN: 'CDEK',
  CV: 'CF', MG: 'CDEJK', RE: 'E', MQ: 'CDE', GP: 'CDE', YT: 'CE', TG: 'C', CI: 'CE', CM: 'CE', GA: 'C',
};

/** "C, L", as on a travel adapter; nothing for a country we do not know */
export const plugsIn = (iso: string): string | null => (PLUGS[iso] ? [...PLUGS[iso]].join(', ') : null);

/** Countries on the trip whose sockets don't take a plug from home, with their socket types. */
export function adaptersNeeded(homeIso: string, isos: (string | undefined)[]): { iso: string; types: string }[] {
  const home = PLUGS[homeIso] || 'G';
  const out: { iso: string; types: string }[] = [];
  for (const iso of isos) {
    if (!iso || out.some((o) => o.iso === iso)) continue;
    const there = PLUGS[iso];
    if (!there || iso === homeIso) continue;
    // a two-pin Europlug (C) from home also fits E, F, J, K, L and N sockets
    const fits = [...home].some((p) => there.includes(p) || (p === 'C' && /[EFJKLN]/.test(there)));
    if (!fits) out.push({ iso, types: there });
  }
  return out;
}

// ---------------------------------------------------------------- the list

export type PackIcon =
  | 'airplane'
  | 'card'
  | 'battery-charging'
  | 'flash'
  | 'shirt'
  | 'umbrella'
  | 'sunny'
  | 'glasses'
  | 'water'
  | 'snow'
  | 'thermometer'
  | 'bug'
  | 'medkit'
  | 'headset'
  | 'footsteps'
  | 'moon'
  | 'cellular'
  | 'wallet'
  | 'bed';

export interface PackItem {
  id: string;
  label: string;
  /** a few words on why, e.g. "UV up to 11" */
  why?: string;
  icon: PackIcon;
  /** one of Oliver's partner deals that fits (AffiliateDeal id), shown as a small "Get one" link when it's loaded */
  deal?: string;
}

const BEACHY = /\b(resort|beach|island|villa|villas|maldives|lagoon|bay|reef|atoll|spa|seaside|cove)\b/i;
export function isBeachStay(h: Hotel): boolean {
  const reef = h.keyFacts?.beachOrReef;
  if (reef && !/^\s*(no|none|n\/a|not)/i.test(reef)) return true;
  return BEACHY.test(`${h.name} ${h.location}`);
}

const countryName = (stops: PackStop[], iso: string) => stops.find((s) => s.iso === iso)?.hotel.country || iso;

export function buildPackingList(trip: PackTrip, wx: WxSummary | null, homeIso = deviceRegion() || 'GB'): PackItem[] {
  const items: PackItem[] = [];
  const abroad = trip.stops.some((s) => s.iso && s.iso !== homeIso);
  if (abroad || trip.hasFlight) items.push({ id: 'passport', label: t('Passport'), why: t('and any visas'), icon: 'airplane' });
  items.push({ id: 'cards', label: t('Bank cards and a little cash'), icon: 'card' });
  if (abroad) {
    items.push({ id: 'money_card', label: t('A travel money card'), why: t('spend abroad without the bank fees'), icon: 'wallet', deal: 'trending-10' });
    items.push({ id: 'esim', label: t('Data: get an eSIM before you fly'), why: t('working data the moment you land'), icon: 'cellular', deal: 'sheet-1' });
  }
  items.push({ id: 'chargers', label: t('Phone charger and cables'), icon: 'battery-charging' });
  const adapters = adaptersNeeded(homeIso, trip.stops.map((s) => s.iso));
  if (adapters.length) {
    const where = adapters.map((a) => `${countryName(trip.stops, a.iso)} (${[...a.types].slice(0, 3).join(', ')})`).join(', ');
    items.push({ id: `adapter_${adapters.map((a) => a.iso).join('')}`, label: t('Plug adapter'), why: where, icon: 'flash', deal: 'trending-16' });
  }
  if (trip.hasFlight) {
    items.push({ id: 'flight', label: t('Headphones for the flight'), why: t('an adapter lets wireless ones use the seat screen'), icon: 'headset', deal: 'trending-13' });
  }
  if (trip.longFlight) items.push({ id: 'sleep', label: t('Earplugs and an eye mask'), why: t('to sleep on the long flight'), icon: 'bed', deal: 'trending-18' });

  if (wx) {
    const hi = wx.hottest;
    if (hi >= 27) items.push({ id: 'clothes_hot', label: t('Light, breathable clothes'), why: t('up to {t}', { t: showTemp(hi) }), icon: 'shirt' });
    else if (wx.high >= 20) items.push({ id: 'clothes_warm', label: t('Summer clothes and a light layer'), why: t('around {t}', { t: showTemp(wx.high) }), icon: 'shirt' });
    else if (wx.high >= 12) items.push({ id: 'clothes_cool', label: t('Layers and a light jacket'), why: t('around {t}', { t: showTemp(wx.high) }), icon: 'shirt' });
    else items.push({ id: 'clothes_cold', label: t('Warm coat, hat and gloves'), why: t('down to {t}', { t: showTemp(wx.coldest) }), icon: 'thermometer' });
    if (wx.high >= 20 && wx.coldest <= 14) items.push({ id: 'evening_layer', label: t('A jumper for cool evenings'), why: t('lows of {t}', { t: showTemp(wx.coldest) }), icon: 'moon' });
    if (wx.snow) items.push({ id: 'snow_boots', label: t('Boots with a good grip'), why: t('snow likely'), icon: 'snow' });
    if (wx.rainLikely) {
      items.push({
        id: wx.storms ? 'rain_storm' : 'rain',
        label: wx.high >= 24 ? t('Light rain jacket') : t('Umbrella or rain jacket'),
        why: wx.storms ? t('storms likely') : t('rain likely'),
        icon: 'umbrella',
      });
    }
    if (wx.uvMax >= 6) {
      items.push({ id: 'suncream', label: t('Sun cream, SPF 30 or more'), why: t('UV up to {n}', { n: Math.round(wx.uvMax) }), icon: 'sunny' });
      items.push({ id: 'hat', label: t('Sun hat and sunglasses'), icon: 'glasses' });
    }
    const tropics = trip.stops.some((s) => Math.abs(s.hotel.lat) < 24);
    if (tropics && wx.high >= 25 && wx.rainLikely) items.push({ id: 'bugs', label: t('Insect repellent'), icon: 'bug' });
  }
  const beach = trip.stops.filter((s) => isBeachStay(s.hotel));
  if (beach.length || (wx && wx.hottest > 26)) {
    items.push({ id: 'swim', label: t('Swimwear'), why: beach.length ? beach[0].hotel.name : t('pool weather'), icon: 'water' });
    if (wx && wx.hottest >= 26) items.push({ id: 'sandals', label: t('Sandals or flip-flops'), icon: 'footsteps' });
  }
  items.push({ id: 'meds', label: t('Any medicines you take'), icon: 'medkit' });
  return items;
}

// ---------------------------------------------------------------- ticks

export async function loadTicks(tripId: string): Promise<string[]> {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(TICKS_KEY)) || '{}') as Record<string, string[]>;
    return Array.isArray(all[tripId]) ? all[tripId] : [];
  } catch {
    return [];
  }
}

export async function saveTicks(tripId: string, ids: string[]): Promise<void> {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(TICKS_KEY)) || '{}') as Record<string, string[]>;
    all[tripId] = ids;
    await AsyncStorage.setItem(TICKS_KEY, JSON.stringify(all));
  } catch {
    // fine
  }
}
