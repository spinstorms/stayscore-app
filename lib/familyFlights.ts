/**
 * Friends and family flights (Oliver 14 Dec: "a friends and family tab for the flight tracking so then you could track
 * them ... and it just shows up as a flight"). Kept on the phone only, apart from the trips: a name, the flight number
 * and the date. The route and usual times come from the same free lookups the trip planner uses when you type a
 * flight number, and live status from the same capped flight-status lookup. The Flight board widget picks these up
 * like any other flight (lib/flightBoardWidget.ts), with the person's name where the hotel would be.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lookupFlightRoute } from './flightLookup';
import { flightFromText } from './flightText';
import { fetchFlightSchedule } from './flightStatus';
import { estimateFlightMinutes } from './airports';
import type { TransportLeg } from './tripExport';

export const FAMILY_FLIGHTS_KEY = 'stayodds_family_flights_v1';

export interface FamilyFlight extends TransportLeg {
  id: string;
  /** "Mum", "Sam" */
  who: string;
}

export async function loadFamilyFlights(): Promise<FamilyFlight[]> {
  try {
    const arr = JSON.parse((await AsyncStorage.getItem(FAMILY_FLIGHTS_KEY)) || '[]');
    return Array.isArray(arr) ? arr.filter((f) => f && f.mode === 'flight' && f.fromCode && f.toCode && f.who) : [];
  } catch {
    return [];
  }
}

async function save(list: FamilyFlight[]): Promise<void> {
  await AsyncStorage.setItem(FAMILY_FLIGHTS_KEY, JSON.stringify(list));
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
  } catch {}
}

/** new times from "Check my flights" in Settings */
export async function setFamilyFlightTimes(id: string, departTime: string, arriveTime?: string | null): Promise<void> {
  await save((await loadFamilyFlights()).map((f) => (f.id === id ? { ...f, departTime, ...(arriveTime ? { arriveTime, duration: undefined } : {}) } : f)));
}

export async function removeFamilyFlight(id: string): Promise<void> {
  await save((await loadFamilyFlights()).filter((f) => f.id !== id));
}

/** another day, number or name for a flight you follow; it keeps its place and its id */
export async function changeFamilyFlight(id: string, to: Omit<FamilyFlight, 'id'>): Promise<void> {
  await save((await loadFamilyFlights()).map((f) => (f.id === id ? { ...to, id } : f)));
}

/** "2026-12-20", "20/12/2026", "20 Dec" (this year, or next if it has passed) -> "2026-12-20" */
export function parseFlightDate(text: string): string | null {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(t);
  const now = new Date();
  const ymd = (y: number, mo: number, d: number) => {
    const dt = new Date(y, mo - 1, d);
    if (dt.getMonth() !== mo - 1) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const guessYear = (mo: number, d: number) => {
    const y = now.getFullYear();
    // the nearest one: a date up to six months gone is this year's (a flight already flown, Oliver 19 Dec: 18 Dec typed
    // on the 19th went to next year), further back is next year's
    return new Date(y, mo - 1, d) < new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()) ? y + 1 : y;
  };
  if (m) {
    const d = +m[1];
    const mo = +m[2];
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : guessYear(mo, d);
    return ymd(y, mo, d);
  }
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  m = /^(\d{1,2})\s*([a-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/i.exec(t);
  if (m) {
    const mo = MON.indexOf(m[2].toLowerCase()) + 1;
    if (!mo) return null;
    const d = +m[1];
    return ymd(m[3] ? +m[3] : guessYear(mo, d), mo, d);
  }
  return null;
}

/**
 * Adds a flight for someone: looks up the route and usual times from the flight number. Returns the flight, or why it
 * couldn't be added.
 */
export async function addFamilyFlight(input: { /** the part of it that was chosen, for a number that makes two flights */ part?: { from: string; to: string } | null; who: string; flight: string; date: string; /** "14:05", when the lookup doesn't know the times */ time?: string; /** a shared link already has the route and the times, so nothing is looked up */ known?: { from: string; to: string; departTime: string; arriveTime: string } }): Promise<{ ok: true; flight: FamilyFlight } | { ok: false; reason: string }> {
  const who = input.who.trim();
  const flight = flightFromText(input.flight);
  const date = parseFlightDate(input.date);
  if (!who) return { ok: false, reason: 'Add their name, like Mum or Sam.' };
  if (!flight) return { ok: false, reason: 'That flight number doesn\'t look right. Try one like BA 117.' };
  if (!date) return { ok: false, reason: 'Add the date they fly, like 20 Dec.' };
  const tm = /^(\d{1,2})[:.]?(\d{2})$/.exec((input.time || '').trim());
  const typedTime = tm && +tm[1] < 24 && +tm[2] < 60 ? `${tm[1].padStart(2, '0')}:${tm[2]}` : undefined;
  const k = input.known;
  const all = k ? null : await fetchFlightSchedule(flight, date).catch(() => null);
  const own = input.part && all?.day === 'matched' ? all.legs?.find((l) => l.fromCode === input.part!.from && l.toCode === input.part!.to) : undefined;
  const sch = own && all ? { ...all, ...own } : input.part && all && !(all.fromCode === input.part.from && all.toCode === input.part.to) ? null : all;
  const route = k ? { fromCode: k.from, toCode: k.to } : sch?.fromCode && sch?.toCode ? null : input.part ? { fromCode: input.part.from, toCode: input.part.to } : await lookupFlightRoute(flight).catch(() => null);
  const fromCode = sch?.fromCode || route?.fromCode;
  const toCode = sch?.toCode || route?.toCode;
  if (!fromCode || !toCode) return { ok: false, reason: `We couldn't find ${flight}. Check the number, or try again with a connection.` };
  const carrier = flight.replace(/^([A-Z0-9]{2})(\d)/, '$1 $2');
  const f: FamilyFlight = {
    id: `${flight}|${date}|${Date.now().toString(36)}`,
    who,
    mode: 'flight',
    carrier,
    date,
    fromCode: fromCode.toUpperCase(),
    toCode: toCode.toUpperCase(),
    // only that date's own timetable, never another day's times
    departTime: k?.departTime || typedTime || (sch?.day === 'matched' ? sch.departTime : null) || undefined,
    arriveTime: k ? k.arriveTime : typedTime ? undefined : (sch?.day === 'matched' ? sch.arriveTime : null) || undefined,
    aircraft: sch?.aircraft || undefined,
  };
  if (!f.arriveTime) {
    const est = estimateFlightMinutes(f.fromCode, f.toCode);
    if (est) f.duration = `${Math.floor(est / 60)}h ${est % 60}m`;
  }
  if (!f.departTime) return { ok: false, reason: `We found ${flight} (${f.fromCode} to ${f.toCode}) but not its times. Add the time it leaves.` };
  const list = await loadFamilyFlights();
  await save([...list.filter((x) => !(x.carrier === f.carrier && x.date === f.date && x.who === f.who)), f]);
  return { ok: true, flight: f };
}
