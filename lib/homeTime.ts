import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { townName } from './townName';
import {
  airportByCode,
  airportTimeZone,
  deviceTimeZone,
  estimateFlightMinutes,
  formatInZone,
  localTimeToDate,
  zoneDifferenceLabel,
  zoneOffsetMinutes,
  zoneShortName, zonePlaceName,
} from './airports';

/**
 * "Home time": flights show the local time where you land AND the time back home, so you always know
 * what time it is for the people you left behind. Home is saved the first time it's needed (the phone's
 * zone then, normally while you're at home) so it doesn't drift as the phone changes zone abroad.
 */
const KEY = 'stayodds_home_time_zone_v1';
let cached: string | null = null;
const listeners = new Set<(z: string) => void>();

export async function getHomeTimeZone(): Promise<string> {
  if (cached) return cached;
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved) {
      cached = saved;
      return saved;
    }
  } catch {
    // fall through
  }
  cached = deviceTimeZone();
  AsyncStorage.setItem(KEY, cached).catch(() => undefined);
  return cached;
}

export async function setHomeTimeZone(zone: string): Promise<void> {
  cached = zone;
  listeners.forEach((l) => l(zone));
  await AsyncStorage.setItem(KEY, zone).catch(() => undefined);
}

export function useHomeTimeZone(): string {
  const [zone, setZone] = useState<string>(cached || deviceTimeZone());
  useEffect(() => {
    let alive = true;
    void getHomeTimeZone().then((z) => alive && setZone(z));
    listeners.add(setZone);
    return () => {
      alive = false;
      listeners.delete(setZone);
    };
  }, []);
  return zone;
}

/**
 * The time back home is shown on every flight screen while any part of the trip runs on another clock (Oliver 20 Dec:
 * "the local time of the origin of the app remains visible at all times ... we want to know what time is back home").
 * Away = the departure airport, the arrival airport or the phone itself is on a different clock from home right now.
 */
export function awayFromHome(fromCode: string | null | undefined, toCode: string | null | undefined, homeZone: string, at = new Date()): boolean {
  const home = zoneOffsetMinutes(homeZone, at);
  for (const z of [airportTimeZone(fromCode), airportTimeZone(toCode), deviceTimeZone()]) {
    if (z && zoneOffsetMinutes(z, at) !== home) return true;
  }
  return false;
}

/** "00:31", the clock at home now, ticking every 20 seconds; '' while not away (see awayFromHome). */
export function useHomeNow(homeZone: string, away: boolean): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!away) return;
    const id = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(id);
  }, [away]);
  return away ? formatInZone(new Date(now), homeZone).split(' ')[0] : '';
}

/** Common home zones for the picker. */
export const HOME_ZONES: { zone: string; label: string }[] = [
  { zone: 'Europe/London', label: 'UK (London)' },
  { zone: 'Europe/Dublin', label: 'Ireland' },
  { zone: 'Europe/Paris', label: 'Central Europe (Paris, Berlin, Rome)' },
  { zone: 'Europe/Athens', label: 'Eastern Europe (Athens)' },
  { zone: 'Asia/Dubai', label: 'Dubai' },
  { zone: 'Asia/Kolkata', label: 'India' },
  { zone: 'Asia/Singapore', label: 'Singapore / Malaysia' },
  { zone: 'Asia/Jakarta', label: 'Jakarta' },
  { zone: 'Asia/Makassar', label: 'Bali' },
  { zone: 'Asia/Bangkok', label: 'Thailand' },
  { zone: 'Asia/Hong_Kong', label: 'Hong Kong' },
  { zone: 'Asia/Tokyo', label: 'Japan' },
  { zone: 'Australia/Sydney', label: 'Sydney' },
  { zone: 'Pacific/Auckland', label: 'New Zealand' },
  { zone: 'America/New_York', label: 'US East (New York)' },
  { zone: 'America/Chicago', label: 'US Central (Chicago)' },
  { zone: 'America/Denver', label: 'US Mountain (Denver)' },
  { zone: 'America/Los_Angeles', label: 'US West (Los Angeles)' },
  { zone: 'America/Toronto', label: 'Toronto' },
  { zone: 'America/Sao_Paulo', label: 'Brazil (São Paulo)' },
];

export function homeZoneLabel(zone: string): string {
  return zoneShortName(zone);
}

/** "13h", "11h 30m", "1h 05m", "90m", "1:05" → minutes. */
export function parseDurationMinutes(s?: string | null): number | null {
  if (!s) return null;
  const t = s.trim().toLowerCase();
  const colon = t.match(/^(\d{1,2}):(\d{2})$/);
  if (colon) return +colon[1] * 60 + +colon[2];
  const h = t.match(/(\d+(?:\.\d+)?)\s*h/);
  const m = t.match(/(\d+)\s*m/);
  if (!h && !m) return null;
  const mins = Math.round((h ? parseFloat(h[1]) * 60 : 0) + (m ? +m[1] : 0));
  return mins > 0 && mins < 24 * 60 ? mins : null;
}

export interface LegTimes {
  /** departure as a real moment */
  depart?: Date;
  /** arrival as a real moment */
  arrive?: Date;
  /** "17:00 +1d" in the arrival airport's own time */
  arriveLocal?: string;
  /** "09:00 +1d" at home */
  arriveHome?: string;
  /** "20:00" at home, when you leave from abroad */
  departHome?: string;
  /** arrival place short name, e.g. "Singapore" */
  arrivePlace?: string;
  /** home short name, e.g. "UK" */
  homeName: string;
  /** destination vs home right now, e.g. "+8h" */
  diffLabel?: string;
  /** HH:MM local arrival (no day marker), to save on the leg */
  arriveHHMM?: string;
  /** departure in the departure airport's own time, e.g. "07:25" */
  departLocal?: string;
  /** departure place short name, e.g. "London" */
  departPlace?: string;
  /** flight length, e.g. "3h 15m" (from the duration, or worked out from the times) */
  durationLabel?: string;
  /** departure place vs home, e.g. "+8h" */
  departDiffLabel?: string;
  /** no duration or arrival time was entered: the flight length is a typical one for the distance */
  estimated?: boolean;
}

/** Short place for an airport. Asia/Makassar is nicknamed "Bali", which is wrong for Lombok (LOP), Labuan Bajo (LBJ)
 *  and the rest of central Indonesia, so those airports use their own name (QA 12 Dec 2026, iPad demo trip). */
function placeForAirport(code: string | undefined, zone: string): string {
  // a place, not a clock code: "to Bangkok", never "to BKK" or "to GMT" (20 Dec)
  const zoneName = zonePlaceName(zone);
  const a = code ? airportByCode(code) : null;
  // the time zone's city is only the right name when the airport is in it: Trat, Koh Samui and Phuket share
  // Bangkok's zone (Oliver 14 Dec: a Trat flight read "Bangkok to Bangkok"), Lombok shares "Bali"'s
  // "UK" and "LA" stand for a country or a region: there the airport's own town ("Welcome to Edinburgh", never "Welcome to UK")
  if (a?.name && zoneName.length <= 3) return townName(a.name);
  if (a?.name && !a.name.toLowerCase().includes(zoneName.toLowerCase())) return a.name;
  return zoneName;
}

type LegLike = { date?: string; departTime?: string; arriveTime?: string; duration?: string; fromCode?: string; toCode?: string };

/**
 * legTimes for any journey: a boat, train or car often has no airport at either end, so the hotels it links give the
 * clock (`fromZone`, `toZone`). An arrival nobody entered stays unknown: never a guess.
 */
export function placeLegTimes(leg: LegLike, homeZone: string, fromZone?: string, toZone?: string): LegTimes {
  const lt = legTimes(leg, homeZone);
  const fz = airportTimeZone(leg.fromCode) || fromZone || toZone;
  if (lt.depart || !leg.date || !leg.departTime || !fz) return lt;
  const dep = localTimeToDate(leg.date, leg.departTime, fz);
  if (!dep) return lt;
  const tz = airportTimeZone(leg.toCode) || toZone || fz;
  const mins = parseDurationMinutes(leg.duration) || 0;
  let arr = leg.arriveTime ? localTimeToDate(leg.date, leg.arriveTime, tz) : mins ? new Date(dep.getTime() + mins * 60000) : null;
  while (arr && arr.getTime() <= dep.getTime()) arr = new Date(arr.getTime() + 86400000);
  const out: LegTimes = { ...lt, depart: dep };
  if (arr) {
    out.arrive = arr;
    out.arriveLocal = formatInZone(arr, tz, leg.date);
    out.arriveHHMM = formatInZone(arr, tz);
    if (tz !== homeZone) out.arriveHome = formatInZone(arr, homeZone, leg.date);
  }
  return out;
}

/** Departure/arrival in local and home time for a leg, from its date, times, duration and airports. */
export function legTimes(leg: LegLike | undefined | null, homeZone: string): LegTimes {
  const homeName = zoneShortName(homeZone);
  const out: LegTimes = { homeName };
  if (!leg) return out;
  const fromZ = airportTimeZone(leg.fromCode);
  const toZ = airportTimeZone(leg.toCode);
  // the difference on the day of the flight, not today: Bangkok is +7h from the UK in December but +6h in July,
  // when the UK is on summer time (QA 12 Dec 2026)
  const onDay = /^\d{4}-\d{2}-\d{2}$/.test(leg.date || '') ? new Date(`${leg.date}T12:00:00Z`) : new Date();
  const at = Number.isFinite(onDay.getTime()) ? onDay : new Date();
  if (toZ) {
    out.arrivePlace = placeForAirport(leg.toCode, toZ);
    out.diffLabel = zoneDifferenceLabel(homeZone, toZ, at);
  }
  if (fromZ) {
    out.departPlace = placeForAirport(leg.fromCode, fromZ);
    out.departDiffLabel = zoneDifferenceLabel(homeZone, fromZ, at);
  }
  if (leg.departTime) out.departLocal = leg.departTime;
  {
    const dm = parseDurationMinutes(leg.duration);
    const ty = estimateFlightMinutes(leg.fromCode, leg.toCode) || 0;
    if (leg.duration && dm && !(ty && dm > Math.max(ty * 2, ty + 5 * 60))) out.durationLabel = leg.duration;
  }
  if (!leg.date || !leg.departTime || !fromZ) {
    // no date yet: we can't work out the moment, but a landing time the traveller typed still shows (not --:--)
    if (leg.arriveTime) {
      out.arriveLocal = leg.arriveTime;
      out.arriveHHMM = leg.arriveTime;
    }
    return out;
  }
  const dep = localTimeToDate(leg.date, leg.departTime, fromZ);
  if (!dep) return out;
  out.depart = dep;
  if (fromZ !== homeZone) out.departHome = formatInZone(dep, homeZone, leg.date);
  let arr: Date | null = null;
  if (leg.arriveTime && toZ) {
    arr = localTimeToDate(leg.date, leg.arriveTime, toZ);
    while (arr && arr.getTime() <= dep.getTime()) arr = new Date(arr.getTime() + 86400000);
    // A saved arrival time that makes a flight far longer than the route allows (e.g. a 3-hour Reykjavik–London
    // flight shown landing "next day") is a wrong time, usually read from a booking email: ignore it and use the
    // flight length instead (Oliver, 5 Dec).
    const typical = estimateFlightMinutes(leg.fromCode, leg.toCode) || 0;
    if (arr && typical) {
      const mins = (arr.getTime() - dep.getTime()) / 60000;
      if (mins > Math.max(typical * 2, typical + 5 * 60)) arr = null;
    }
  }
  if (!arr) {
    let mins = parseDurationMinutes(leg.duration);
    const typical = estimateFlightMinutes(leg.fromCode, leg.toCode) || 0;
    if (mins && typical && mins > Math.max(typical * 2, typical + 5 * 60)) mins = 0; // a length worked out from a wrong time
    if (!mins) {
      mins = estimateFlightMinutes(leg.fromCode, leg.toCode) || 0;
      if (mins) out.estimated = true;
    }
    if (mins) arr = new Date(dep.getTime() + mins * 60000);
  }
  if (!arr) return out;
  out.arrive = arr;
  if (!out.durationLabel) {
    const m = Math.round((arr.getTime() - dep.getTime()) / 60000);
    if (m > 0 && m < 36 * 60) out.durationLabel = `${out.estimated ? '≈' : ''}${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
  }
  if (toZ) {
    out.arriveLocal = formatInZone(arr, toZ, leg.date);
    out.arriveHHMM = formatInZone(arr, toZ);
  } else if (leg.arriveTime) {
    // an airport we have no time zone for: the landing time the traveller saved is already local, so show it as it
    // is (Oliver 14 Dec: a 12:30 landing at Trat showed as 05:30, worked out in the wrong zone)
    out.arriveLocal = leg.arriveTime;
    out.arriveHHMM = leg.arriveTime;
  }
  if (!toZ || toZ !== homeZone) out.arriveHome = formatInZone(arr, homeZone, leg.date);
  return out;
}

/** "09:00": what the clock says at home when this flight lands, for beside EVERY landing time in the app; null when home shares that clock.
 *  Oliver, 2 Jan 2027: "Every flight arrival time should say that local time when you arrive. That's very, very important to me." */
export function homeLanding(lt: Pick<LegTimes, 'arriveHome' | 'arriveLocal' | 'diffLabel'> | null | undefined): string | null {
  if (!lt?.arriveHome || lt.diffLabel === 'same time' || lt.arriveHome === lt.arriveLocal) return null;
  return lt.arriveHome.split(' ')[0] || null;
}

/** One line for a leg: "lands 17:00 +1d Singapore · 09:00 +1d UK". */
export function legTimesLine(lt: LegTimes): string | null {
  if (!lt.arriveLocal && !lt.arriveHome) return null;
  const parts: string[] = [];
  const est = lt.estimated ? '≈' : '';
  if (lt.arriveLocal) parts.push(`lands ${est}${lt.arriveLocal}${lt.arrivePlace ? ` ${lt.arrivePlace}` : ''}`);
  if (lt.arriveHome && lt.arriveHome === lt.arriveLocal) parts.push(`same time as ${lt.homeName}`);
  else if (lt.arriveHome) parts.push(`${est}${lt.arriveHome} ${lt.homeName}`);
  return parts.join(' · ');
}
