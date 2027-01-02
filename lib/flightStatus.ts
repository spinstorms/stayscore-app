import { usualDays } from './usualDays';
import { flightPass, liveFlightAllowed } from './flightPlus';
import { legEnds, rightLeg } from './flightLeg';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isDemoFlight } from './demoTrip';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normaliseFlightNumber } from './flightLookup';
import { BRAND } from './brand';
import { t } from './i18n';
import type { LegTimes } from './homeTime';

/**
 * Day-of-flight status (gate, terminal, delay, new times) from the StayOdds `flight-status` edge function,
 * which uses Aviationstack's free plan. It only answers from 8 h before departure until take-off, at most
 * twice per flight (shared by every device), with a hard monthly cap. Before that window, in the air,
 * or when the cap is reached, the app keeps showing its own free estimate.
 */
export { legEnds, rightLeg };
const URL_BASE = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/flight-status';
/** test copies of the app only read what has already been found out: a test never spends a lookup */
const FREE = typeof __DEV__ !== 'undefined' && __DEV__ ? 'free=1&' : '';
const HOUR = 3600_000;
const CACHE_KEY = 'stayodds_flight_status_v1';
const AUTH = { headers: { apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` } };

export interface LiveFlight {
  flightStatus: string | null;
  fetchedAt: string;
  /** actual = left the gate; runway = took off (from 18 Dec; a runway closure kept BA612 taxiing 25 min after pushback) */
  depart: { iata?: string | null; terminal: string | null; gate: string | null; delay: number | null; scheduled: string | null; estimated: string | null; actual: string | null; runway?: string | null; /** check-in desks, from the airport itself */ desks?: string };
  arrive: { iata?: string | null; terminal: string | null; gate: string | null; baggage: string | null; delay: number | null; scheduled: string | null; estimated: string | null; /** 'plane': worked out from where the plane really is; 'you': set by hand */ by?: string };
  /** the type actually flying, "A388" */
  aircraft?: string | null;
  /** which plane it will be, "G-XWBJ", once the airline has said (30 Dec 2026) */
  reg?: string | null;
  /** airports whose own boards the gate, belt and times come from (Avinor asks for a link) */
  airports?: { by: string; url: string }[];
  /** the FAA's word on delays at an American airport at either end: the whole airport, never this one flight */
  holds?: { code: string; kind: 'stop' | 'wait' | 'leave' | 'land' | 'closed'; min?: number; max?: number; why: string }[];
}

/** airports send "2", "T2" or "Terminal 2": kept as "2", as every screen says Terminal or T itself ("TT2", Oliver 29 Dec 2026) */
export const bareTerminal = (x: string | null | undefined): string | null => (x ? String(x).trim().replace(/^(?:Terminal\s*|T)(?=\d)/i, '') || null : null);
const bareTerminals = (l: LiveFlight | null): LiveFlight | null =>
  l && { ...l, depart: { ...l.depart, terminal: bareTerminal(l.depart?.terminal) }, arrive: { ...l.arrive, terminal: bareTerminal(l.arrive?.terminal) } };

/** a delay at a whole airport, in one plain line */
export function holdLine(h: NonNullable<LiveFlight['holds']>[number]): string | null {
  const n = h.min && h.max && h.kind !== 'wait' ? `${h.min}-${h.max}` : h.min ?? h.max, v = { airport: h.code, n: n ?? '' };
  if (h.kind === 'closed') return t('{airport} is closed for now', v);
  if (h.kind === 'stop') return t('Flights to {airport} are being held on the ground', v);
  if (n == null) return null;
  return t(h.kind === 'wait' ? 'Flights to {airport} are leaving about {n} min late' : h.kind === 'leave' ? 'Flights leaving {airport} are waiting {n} min' : 'Flights landing at {airport} are waiting {n} min', v);
}

type Entry = { at: number; window: 'A' | 'B' | 'C' | 'G' | 'H' | 'D' | 'M' | 'E'; data: LiveFlight | null };
let mem: Record<string, Entry> | null = null;
const inflight: Record<string, Promise<LiveFlight | null>> = {};

async function load(): Promise<Record<string, Entry>> {
  if (mem) return mem;
  try {
    mem = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) || '{}') || {};
  } catch {
    mem = {};
  }
  // drop anything older than two days
  for (const [k, v] of Object.entries(mem!)) if (Date.now() - v.at > 48 * HOUR) delete mem![k];
  return mem!;
}

/** "2026-12-11T07:25" + 18 min -> "2026-12-11T07:43" (date rolls over past midnight; seconds/offset dropped) */
function addMinutes(iso: string, mins: number): string {
  const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13), +iso.slice(14, 16)) + mins * 60_000;
  return new Date(t).toISOString().slice(0, 16);
}

/**
 * Aviationstack sometimes reports a delay (e.g. 18 min) while leaving the estimated time equal to the schedule,
 * which showed as "NEW TIME 07:25, was 07:25". When there's a delay of 5+ min and the estimate isn't later
 * than the schedule, the new time is the schedule plus the delay.
 */
function withDelayTimes(l: LiveFlight | null): LiveFlight | null {
  if (!l) return l;
  const fix = <T extends { delay: number | null; scheduled: string | null; estimated: string | null }>(x: T): T => {
    const d = Math.round(x.delay ?? 0);
    if (d < 5 || !x.scheduled || x.scheduled.length < 16) return x;
    const est = x.estimated && x.estimated.length >= 16 ? x.estimated.slice(0, 16) : null;
    if (est && est > x.scheduled.slice(0, 16)) return x;
    return { ...x, estimated: addMinutes(x.scheduled, d) };
  };
  return { ...l, depart: fix(l.depart), arrive: fix(l.arrive) };
}

export async function fetchLiveFlight(carrier: string | undefined, date: string | undefined, depart: Date | undefined, arrive?: Date, again = false, ends?: string): Promise<LiveFlight | null> {
  await loadManual();
  await absorbLiveActivity();
  const flight = normaliseFlightNumber(carrier);
  return withManual(withDelayTimes(rightLeg(await fetchLiveFlightRaw(carrier, date, depart, arrive, again, ends), ends)), flight && date ? `${flight}|${date}` : '');
}

// ---- "We're delayed" (Oliver 18 Dec, BA612 held by a runway closure while both feeds still said on time) ----
// A delay the traveller enters by hand. It only ever makes the flight later than the data says, and it stops
// counting once the data catches up (a bigger delay, or the take-off time) or after 12 hours.
const MANUAL_KEY = 'stayodds.flightManualDelay.v1';
let manual: Record<string, { min: number; at: number; /** in the air: landing this many min after the timetable (can be early, < 0) */ land?: number; /** the landing in the flight data when you set yours: only a different one since is newer than you */ was?: string; /** the plane itself was heard on the ground where it lands, at this local time */ down?: string }> | null = null;
const manualListeners = new Set<() => void>();
async function loadManual() {
  if (manual) return manual;
  try {
    manual = JSON.parse((await AsyncStorage.getItem(MANUAL_KEY)) || '{}') || {};
  } catch {
    manual = {};
  }
  for (const [k, v] of Object.entries(manual!)) if (Date.now() - v.at > 12 * HOUR) delete manual![k];
  return manual!;
}
/** nobody has ever looked this flight up (saved, then no internet), but you have said when it leaves or lands: your word, on top of the timetable */
function onlyYours(m: { min: number; at: number; land?: number }): LiveFlight | null {
  const mine = typeof m.land === 'number';
  if (!m.min && !mine) return null;
  return {
    flightStatus: null,
    fetchedAt: new Date(m.at).toISOString(),
    depart: { terminal: null, gate: null, delay: m.min || null, scheduled: null, estimated: null, actual: null },
    arrive: { terminal: null, gate: null, baggage: null, delay: mine ? m.land! : m.min, scheduled: null, estimated: null, by: 'you' },
  };
}
/** the flight data has changed its mind about the landing since you set yours (the same old estimate, read again, is not news) */
function newerThanYours(l: LiveFlight, m: { at: number; was?: string }): boolean {
  if (l.flightStatus === 'diverted' || l.flightStatus === 'cancelled') return true;
  const est = l.arrive.estimated;
  return !!est && !!m.was && Date.parse(l.fetchedAt) > m.at && Math.abs(minutesApart(est, m.was)) >= 3;
}
function withManual(l: LiveFlight | null, key: string): LiveFlight | null {
  const m = key && manual ? manual[key] : undefined;
  if (!l) return m ? onlyYours(m) : null;
  // the plane's own word that it is down comes before any estimate
  if (m?.down && l.arrive.scheduled && l.flightStatus !== 'landed') {
    return { ...l, flightStatus: 'landed', arrive: { ...l.arrive, estimated: m.down, delay: minutesApart(m.down, l.arrive.scheduled), by: 'plane' } };
  }
  // in the air: the landing time the traveller set (from the seat-back screen or Wi-Fi portal) wins until landing
  if (m && typeof m.land === 'number' && l.flightStatus !== 'landed' && l.arrive.scheduled && !newerThanYours(l, m)) {
    return { ...l, arrive: { ...l.arrive, delay: m.land, estimated: addMinutes(l.arrive.scheduled, m.land), by: 'you' } };
  }
  if (!m || !m.min || l.depart.runway || l.flightStatus === 'active' || l.flightStatus === 'landed') return l;
  const live = Math.round(l.depart.delay ?? 0);
  if (live >= m.min || !l.depart.scheduled) return l;
  const extra = m.min - live;
  const dep = { ...l.depart, delay: m.min, estimated: addMinutes(l.depart.scheduled, m.min) };
  const aBase = l.arrive.estimated && l.arrive.estimated.length >= 16 ? l.arrive.estimated : l.arrive.scheduled;
  const arr = aBase ? { ...l.arrive, delay: Math.max(Math.round(l.arrive.delay ?? 0), 0) + extra, estimated: addMinutes(aBase, extra) } : l.arrive;
  return { ...l, depart: dep, arrive: arr };
}
const minutesApart = (a: string, b: string) => Math.round((Date.parse(`${a.slice(0, 16)}Z`) - Date.parse(`${b.slice(0, 16)}Z`)) / 60_000);
/**
 * The plane was heard on the ground at the airport it flies to, at this moment: it has landed, whatever the estimate says. KL 1013 was
 * 38 miles from Heathrow and low while the airport's time, and every clock in the app, still gave it 24 minutes (1 Jan 2027).
 */
export async function planeIsDown(carrier: string | undefined, at: number): Promise<void> {
  const flight = normaliseFlightNumber(carrier);
  if (!flight) return;
  const { airportTimeZone, localTimeToDate, zoneOffsetMinutes } = require('./airports') as typeof import('./airports');
  const cache = await load(), m = await loadManual();
  let told = false;
  for (const [k, hit] of Object.entries(cache)) {
    const a = hit?.data?.arrive, zone = k.startsWith(`${flight}|`) && a?.scheduled ? airportTimeZone(a.iata) : null;
    if (!zone || !a?.scheduled || m[k]?.down) continue;
    const due = localTimeToDate(a.scheduled.slice(0, 10), a.scheduled.slice(11, 16), zone)?.getTime();
    // the same number flies every day: only the one due about now
    if (due == null || Math.abs(at - due) > 6 * HOUR) continue;
    m[k] = { ...(m[k] ?? { min: 0 }), at: Date.now(), down: new Date(at + zoneOffsetMinutes(zone, new Date(at)) * 60_000).toISOString().slice(0, 16) };
    told = true;
  }
  if (!told) return;
  await AsyncStorage.setItem(MANUAL_KEY, JSON.stringify(m)).catch(() => {});
  manualListeners.forEach((f) => f());
  const w = require('./widgetSync') as typeof import('./widgetSync');
  w.resyncWidgetsAndWatch();
  void w.refreshLiveActivity().catch(() => undefined);
}
/** a new delay, time, gate, belt or status: the widgets, Apple Watch and Wear OS should hear about it */
function flightChanged(a: LiveFlight | null, b: LiveFlight | null): boolean {
  if (!b) return false;
  if (!a) return true;
  const k = (l: LiveFlight) => [l.flightStatus, l.depart.delay, l.depart.estimated, l.depart.actual, l.depart.runway, l.depart.gate, l.arrive.delay, l.arrive.estimated, l.arrive.baggage].join('|');
  return k(a) !== k(b);
}
/**
 * Widgets, the Apple Watch app and its complications, and Wear OS read the flight from the shared snapshot, which was
 * only rebuilt when trips changed, so the watch kept the timetable while the phone showed the delay (Oliver 18 Dec,
 * BA612 30 min late). Now any change in the flight data rebuilds it (at most once every 20 s).
 */
let resyncTimer: ReturnType<typeof setTimeout> | null = null;
function resyncSoon() {
  if (resyncTimer) return;
  resyncTimer = setTimeout(() => {
    resyncTimer = null;
    try {
      (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
    } catch {}
  }, 20_000);
}

/** Set (min > 0) or clear (0) a delay the traveller was told about, for one flight on one date */
export async function setManualDelay(carrier: string | undefined, date: string | undefined, min: number): Promise<void> {
  const flight = normaliseFlightNumber(carrier);
  if (!flight || !date) return;
  const m = await loadManual();
  const k0 = `${flight}|${date}`;
  if (min > 0) m[k0] = { ...(m[k0] ?? {}), min: Math.round(min), at: Date.now() };
  else if (typeof m[k0]?.land === 'number') m[k0] = { ...m[k0], min: 0 };
  else delete m[k0];
  await AsyncStorage.setItem(MANUAL_KEY, JSON.stringify(m)).catch(() => {});
  manualListeners.forEach((f) => f());
  // your own delay reaches the widgets, Apple Watch and Wear OS at once (Oliver 18 Dec)
  try {
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
  } catch {}
  try {
    void (require('./widgetSync') as typeof import('./widgetSync')).refreshLiveActivity().catch(() => undefined);
  } catch {}
}
/**
 * In the air (Oliver 18 Dec): set when you'll land, e.g. from the seat-back map or the Wi-Fi portal's flight timer.
 * landAtMs = the new landing moment; schedArriveMs = the timetable landing. null clears it.
 */
export async function setManualLanding(carrier: string | undefined, date: string | undefined, landAtMs: number | null, schedArriveMs?: number): Promise<void> {
  const flight = normaliseFlightNumber(carrier);
  if (!flight || !date) return;
  const m = await loadManual();
  const k = `${flight}|${date}`;
  if (landAtMs == null || !schedArriveMs) {
    if (m[k]) {
      delete m[k].land;
      delete m[k].was;
    }
  } else {
    const known = (await load())[k]?.data?.arrive;
    m[k] = { ...(m[k] ?? { min: 0 }), land: Math.round((landAtMs - schedArriveMs) / 60000), was: known?.estimated ?? known?.scheduled ?? undefined, at: Date.now() };
  }
  await AsyncStorage.setItem(MANUAL_KEY, JSON.stringify(m)).catch(() => {});
  manualListeners.forEach((f) => f());
  try {
    void (require('./flightShareBack') as typeof import('./flightShareBack')).noteLanding(k, m[k]?.land ?? null);
  } catch {}
  try {
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
    void (require('./widgetSync') as typeof import('./widgetSync')).refreshLiveActivity().catch(() => undefined);
  } catch {}
}
export function manualLandingOf(carrier?: string, date?: string): number | null {
  const flight = normaliseFlightNumber(carrier);
  const v = flight && date && manual ? manual[`${flight}|${date}`]?.land : undefined;
  return typeof v === 'number' ? v : null;
}

/** when that landing time was set, ms */
export function manualLandingAt(carrier?: string, date?: string): number | null {
  const flight = normaliseFlightNumber(carrier);
  const m = flight && date && manual ? manual[`${flight}|${date}`] : undefined;
  return typeof m?.land === 'number' ? m.at : null;
}

/** your own delay or landing time as our server needs it, so its news to this phone's card doesn't put the old time back */
export function manualForServer(carrier?: string, date?: string): { delay?: number; land?: number; at: number } | null {
  const flight = normaliseFlightNumber(carrier);
  const m = flight && date && manual ? manual[`${flight}|${date}`] : undefined;
  if (!m || (!m.min && typeof m.land !== 'number')) return null;
  return { ...(m.min ? { delay: m.min } : {}), ...(typeof m.land === 'number' ? { land: m.land } : {}), at: m.at };
}

/** when the traveller last entered a delay or a landing time of their own, ms: newer than that, other news wins again (N367) */
export function manualSetAt(carrier?: string, date?: string): number {
  const flight = normaliseFlightNumber(carrier);
  const m = flight && date && manual ? manual[`${flight}|${date}`] : undefined;
  return m && (m.min || typeof m.land === 'number') ? m.at : 0;
}

export function manualDelayOf(carrier?: string, date?: string): number {
  const flight = normaliseFlightNumber(carrier);
  return flight && date && manual ? manual[`${flight}|${date}`]?.min ?? 0 : 0;
}

/** what every lookup sends; people who bought live times bring their pass, so free use can't use up their share */
const withPlus = async () => {
  const paid = await flightPass();
  return paid ? { headers: { ...AUTH.headers, 'x-stayodds-pass': paid } } : AUTH;
};

/** every open flight screen looks again now (live times were just bought) */
export const lookAgain = () => manualListeners.forEach((f) => f());

/** how lib/flightPlus.ts names a flight: "BA117|2026-12-27" */
export function flightPlusKey(carrier?: string, date?: string): string | null {
  const flight = normaliseFlightNumber(carrier);
  return flight && date ? `${flight}|${date}` : null;
}

/** again: "Check my flights" in Settings was pressed, so ask now whatever we already hold (the server allows two a flight) */
async function fetchLiveFlightRaw(carrier: string | undefined, date: string | undefined, depart: Date | undefined, arrive?: Date, again = false, ends?: string): Promise<LiveFlight | null> {
  const flight = normaliseFlightNumber(carrier);
  if (!flight || !date || !depart) return null;
  // the example trip's demo flights never use a live lookup (those are kept for real trips)
  if (isDemoFlight(flight, date)) return null;
  const toGo = depart.getTime() - Date.now();
  const cache = await load();
  const key = `${flight}|${date}`;
  if (toGo > 8 * HOUR) return null;
  // a saved answer about the number's other leg makes way for this one
  if (cache[key]?.data && !rightLeg(cache[key].data, ends)) delete cache[key];
  // Looks per flight, matching the server (Oliver 11/13 Dec): A 8 h-2 h, B 2 h-90 min, C 90-45 min (the gate), G last 45 min,
  // D 15-90 min after the timetable departure (took off, new landing time). Outside those, keep the last answer.
  const MIN = 60_000;
  // E (Oliver 11 Dec): for the baggage belt and arrival terminal, from 5 min after landing (belts come later than the 10 min before it that
  // this used to be, and the server's one look moved with it, 1 Jan 2027) to an hour after.
  // Only callers that know the landing time ask for it (the tent board and the Home card).
  const toLand = arrive ? arrive.getTime() - Date.now() : null;
  const inE = toLand != null && toLand <= -5 * MIN && toLand > -60 * MIN;
  // M (Oliver 11 Dec): one look halfway through the flight (40-60% of the way), still on time or late?
  const flown = arrive ? (Date.now() - depart.getTime()) / Math.max(1, arrive.getTime() - depart.getTime()) : null;
  const inM = !inE && flown != null && flown >= 0.4 && flown <= 0.6;
  // in the air our server looks for the plane itself, free (26 Dec 2026), so ask every 10 min until it has landed
  const flying = toGo <= 0 && cache[key]?.data?.flightStatus !== 'landed' && (toLand == null ? toGo > -16 * HOUR : toLand > (cache[key]?.data?.flightStatus === 'active' ? -6 * HOUR : -60 * MIN));
  if (!again && !inE && !inM && !flying && toGo <= -90 * MIN) return cache[key]?.data ?? null;
  // Gate looks earlier (Oliver 13 Dec): B 2 h-90 min, C 90-45 min (the gate), G last 45 min (again, only if no gate yet)
  // H: timetable departure to 15 min after (at the gate or taxiing; delays show up here, Oliver 18 Dec)
  const window: Entry['window'] = inE ? 'E' : inM ? 'M' : toGo > 2 * HOUR ? 'A' : toGo > 90 * MIN ? 'B' : toGo > 45 * MIN ? 'C' : toGo > 0 ? 'G' : toGo > -15 * MIN ? 'H' : 'D';
  const order = { A: 0, B: 1, C: 2, G: 3, H: 4, D: 5, M: 6, E: 7 } as const;
  const hit = cache[key];
  // last 45 min: ask again every 10 min, also when the gate is known (it can change; the server decides when a real look is
  // worth it and everybody shares its answer; Oliver, 26 Dec 2026). With no gate yet the server looks every 15, not once (Oliver 18 Dec,
  // BA612 boarded showing "Gate TBC")
  const gRetry = (window === 'G' && hit?.window === 'G' && Date.now() - hit.at >= 10 * MIN)
    // past the timetable departure and not taken off yet: ask every 10 min so a delay shows
    || ((window === 'H' || window === 'D') && !!hit && !hit.data?.depart?.runway && hit.data?.flightStatus !== 'active' && Date.now() - hit.at >= 10 * MIN)
    // an airport's own board is free and changes all day, so it is read again too (27 Dec 2026)
    || ((flying || !!hit?.data?.airports?.length) && !!hit && Date.now() - hit.at >= 10 * MIN);
  // landed, and the belt is known or half an hour has gone: nothing more can come. It went on asking every 10 min for an hour, and
  // KLM's own free limit (100 a day for everybody) was nearly used up by two flights (1 Jan 2027)
  const over = hit?.data?.flightStatus === 'landed' && (!!hit.data.arrive.baggage || (toLand != null && toLand < -30 * MIN));
  if (hit && !again && over) return hit.data;
  if (hit && !again && !gRetry && order[hit.window] >= order[window]) return hit.data;
  if (!again && key in inflight) return inflight[key];
  inflight[key] = (async () => {
    try {
      // the paywall, OFF for now (lib/flightPlus.ts): a locked flight keeps its timetable and anything already known.
      // Asked only here, so an old flight or a saved answer never uses up a free one
      if (!(await liveFlightAllowed(key))) return cache[key]?.data ?? null;
      const u = `${URL_BASE}?${FREE}flight=${flight}&date=${date}&departUtc=${encodeURIComponent(depart.toISOString())}${arrive ? `&arriveUtc=${encodeURIComponent(arrive.toISOString())}` : ''}${again ? '&fresh=1' : ''}${ends ? `&from=${ends.slice(0, 3)}&to=${ends.slice(4)}` : ''}`;
      const r = await fetch(u, await withPlus());
      let j = r.ok ? await r.json() : null;
      // added while the plane is over the sea: nobody can hear it, so the server says only "departed" and the timetable
      // showed, an hour out, though another phone's answer was saved there (AM 8, 30 Dec 2026). free=1 reads that, and
      // never spends a lookup
      if (j?.reason === 'departed' && !cache[key]?.data && !FREE) {
        const known = await fetch(u.replace('?', '?free=1&').replace('&fresh=1', ''), AUTH).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        if (known?.status === 'live') j = known;
      }
      const fresh = bareTerminals(rightLeg(j?.status === 'live' ? j : null, ends));
      // a window that gives nothing new (server says departed / cap reached) keeps the last real answer: the tent
      // board lost the 18-min delay at landing and showed 07:25 again (Oliver 11 Dec)
      const data: LiveFlight | null = fresh ?? cache[key]?.data ?? null;
      // only remember answers that came from a lookup window (not "too early"), so we ask again later
      if (j && (j.status === 'live' || ['not_found', 'cap_reached', 'departed', 'taxiing'].includes(j.reason))) {
        const before = cache[key]?.data;
        cache[key] = { at: Date.now(), window, data };
        if (flightChanged(before ?? null, data)) {
          resyncSoon();
          // every open screen (tent board, Flights, trip card) redraws now, not at its own next 10-20 min check:
          // the tent board kept the old times after the Flights screen had the delay (Oliver 18 Dec)
          setTimeout(() => manualListeners.forEach((f) => f()), 0);
        }
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => {});
      }
      return data;
    } catch {
      return cache[key]?.data ?? null;
    } finally {
      delete inflight[key];
    }
  })();
  return inflight[key];
}

/** The last live answer already saved for this flight (no network), or null. For widget snapshots built in sync code. */
/** Read the saved answers from the phone before something synchronous needs cachedLiveFlight (the widgets) */
/**
 * N168: on plane messaging Wi-Fi the app can't reach the flight data, but the Lock Screen card keeps getting it from
 * Supabase through Apple's push service. Take what the card was last pushed (delay, gate, new times, belt) into the
 * app's saved answer, when it's newer. Does nothing before the build with liveActivityState.
 */
async function absorbLiveActivity(): Promise<void> {
  try {
    const b = (require('./widgetSync') as typeof import('./widgetSync')).getNativeBridgeForFlights?.() as { liveActivityState?: () => string | null } | null;
    const raw = b?.liveActivityState?.();
    if (!raw) return;
    const st = JSON.parse(raw) as { pushedAt?: number; delayMinutes?: number; departNew?: string; arriveNew?: string; gate?: string; baggage?: string; arriveTerminal?: string; cancelled?: boolean };
    const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1')) || 'null') as { flightNumber?: string; flightDate?: string } | null;
    const flight = normaliseFlightNumber(cur?.flightNumber);
    if (!st.pushedAt || !flight || !cur?.flightDate) return;
    const cache = await load();
    const key = `${flight}|${cur.flightDate}`;
    const hit = cache[key];
    if (!hit?.data || hit.at >= st.pushedAt) return;
    const { pushedClock, pushedLanding } = require('./pushedClock') as typeof import('./pushedClock');
    const at = (iso: string | null, clock?: string) => pushedClock(iso, clock, st.delayMinutes) ?? iso;
    const d = hit.data;
    const data: LiveFlight = {
      ...d,
      flightStatus: st.cancelled ? 'cancelled' : d.flightStatus,
      depart: { ...d.depart, gate: st.gate || d.depart.gate, delay: typeof st.delayMinutes === 'number' ? st.delayMinutes : d.depart.delay, estimated: st.departNew ? at(d.depart.scheduled, st.departNew) : d.depart.estimated },
      arrive: { ...d.arrive, baggage: st.baggage || d.arrive.baggage, terminal: st.arriveTerminal ? st.arriveTerminal.replace(/^T(?=\d)/, '') : d.arrive.terminal, estimated: pushedLanding(d.arrive.scheduled, d.arrive.estimated, st.arriveNew, st.delayMinutes) },
    };
    cache[key] = { ...hit, at: st.pushedAt, data };
    AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => {});
    if (flightChanged(d, data)) {
      resyncSoon();
      setTimeout(() => manualListeners.forEach((f) => f()), 0);
    }
  } catch {}
}

/** N170: a delay entered on the Apple Watch becomes the phone's own "We're delayed" for that flight */
async function takeWatchDelay(): Promise<void> {
  try {
    const b = (require('./widgetSync') as typeof import('./widgetSync')).getNativeBridgeForFlights?.() as { takeWatchDelay?: () => string | null } | null;
    const raw = b?.takeWatchDelay?.();
    if (!raw) return;
    const m = JSON.parse(raw) as { minutes?: number; flightCode?: string; departureEpochMs?: number; /** when it was pressed (1.9.4) */ at?: number };
    if (!m.flightCode || typeof m.minutes !== 'number') return;
    const d = m.departureEpochMs ? new Date(m.departureEpochMs) : new Date();
    // the flight's local date isn't sent; the departure day in UTC, and the day before, cover it
    const iso = (x: Date) => x.toISOString().slice(0, 10);
    const days = [iso(d), iso(new Date(d.getTime() - 86_400_000))];
    const cache = await load();
    const flight = normaliseFlightNumber(m.flightCode);
    const date = days.find((x) => cache[`${flight}|${x}`]) ?? days[0];
    // set in the air: only the landing moves (minutes after the timetable landing), the same as the watch does, so the
    // plane keeps its place on the line everywhere (20 Dec watch sim: +60 in the air sent the plane back to the start)
    // (the Apple Watch says it in seconds, the Android watch in milliseconds)
    const sent = m.at ? (m.at < 1e11 ? m.at * 1000 : m.at) : 0, pressed = sent && sent <= Date.now() ? sent : Date.now();
    // by when it was pressed, not when it got here: a watch out of reach hands it over hours later
    if (m.departureEpochMs && pressed >= m.departureEpochMs) {
      await setManualLanding(m.flightCode, date, m.minutes > 0 ? 1 + m.minutes * 60000 : null, 1);
      return;
    }
    await setManualDelay(m.flightCode, date, m.minutes);
  } catch {}
}

export async function warmLiveFlightCache(): Promise<void> {
  await load().catch(() => undefined);
  await takeWatchDelay();
  await absorbLiveActivity();
  await loadManual().catch(() => undefined);
}

export function cachedLiveFlight(carrier?: string, date?: string, ends?: string): LiveFlight | null {
  const flight = normaliseFlightNumber(carrier);
  if (!mem || !flight || !date) return null;
  return withManual(rightLeg(mem[`${flight}|${date}`]?.data, ends), `${flight}|${date}`);
}

/** the saved answer exactly as a finished look hands it over (delay times filled in, then your own word), with no waiting */
function heldLiveFlight(carrier?: string, date?: string, ends?: string): LiveFlight | null {
  const flight = normaliseFlightNumber(carrier);
  if (!flight || !date) return null;
  return withManual(withDelayTimes(rightLeg(mem?.[`${flight}|${date}`]?.data, ends)), `${flight}|${date}`);
}

/**
 * What the phone already holds is shown at once, then the look that may try the internet. With no internet that look only ends when the
 * connection gives up, 4 to 10 seconds later, and a landing time you had just set by hand stood at the old time on the flight's page
 * all that while, though the Lock Screen card and the widgets already had it (2 Jan 2027).
 */
export function showThenLook<T>(held: () => T, look: () => Promise<T>, show: (v: T) => void): Promise<void> {
  show(held());
  return look().then(show);
}

export function useLiveFlight(carrier?: string, date?: string, depart?: Date, arrive?: Date, ends?: string): LiveFlight | null {
  // the answer already saved on the phone shows at once, while a newer one is asked for: a page opened on slow Wi-Fi said
  // "Landed 06:15" from the timetable while another said 05:56 (30 Dec 2026). Kept with its flight, so a page that moves on
  // to another flight never shows the last one's times
  const key = `${carrier ?? ''}|${date ?? ''}|${ends ?? ''}`;
  const [got, setGot] = useState(() => ({ key, live: cachedLiveFlight(carrier, date, ends) }));
  const t = depart?.getTime();
  const ta = arrive?.getTime();
  useEffect(() => {
    let on = true;
    Promise.all([load(), loadManual()]).then(() => on && setGot((o) => (o.key === key && o.live ? o : { key, live: cachedLiveFlight(carrier, date, ends) }))).catch(() => undefined);
    const run = () => fetchLiveFlight(carrier, date, t ? new Date(t) : undefined, ta ? new Date(ta) : undefined, false, ends).then((d) => on && setGot({ key, live: d }));
    run();
    // re-check every 10 min while the screen is open (the cache means this only calls out when a window opens),
    // and at once when the traveller enters a delay
    const id = setInterval(run, 10 * 60_000);
    // (your own time is on the phone already: it shows before the internet is tried)
    const told = () => void showThenLook(() => heldLiveFlight(carrier, date, ends), () => fetchLiveFlight(carrier, date, t ? new Date(t) : undefined, ta ? new Date(ta) : undefined, false, ends), (d) => { if (on) setGot({ key, live: d }); }).catch(() => undefined);
    manualListeners.add(told);
    // back to the app (after a while in another app or with the screen off): look again at once
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') run();
    });
    return () => {
      on = false;
      clearInterval(id);
      manualListeners.delete(told);
      sub.remove();
    };
  }, [carrier, date, t, ta, ends, key]);
  return got.key === key ? got.live : cachedLiveFlight(carrier, date, ends);
}

const hhmm = (s: string | null) => (s && s.length >= 16 ? s.slice(11, 16) : null);

/**
 * "Gate 12 · T2 · delayed 25 min · lands 17:40" — or null when there's nothing live. With timesShown, the card
 * already shows the status and the new times itself, so the line keeps only terminal and gate (never twice).
 */
export function liveFlightLine(l: LiveFlight | null, opts?: { timesShown?: boolean }): string | null {
  if (!l) return null;
  const d = l.depart, a = l.arrive;
  const status = l.flightStatus === 'cancelled' ? 'Cancelled' : l.flightStatus === 'diverted' ? 'Diverted' : null;
  const delay = d.delay && d.delay >= 5 ? `delayed ${d.delay} min` : status ? null : 'on time';
  const leaves = d.estimated && d.estimated !== d.scheduled ? `leaves ${hhmm(d.estimated)}` : null;
  const lands = a.estimated ? `lands ${hhmm(a.estimated)}` : null;
  const parts = (opts?.timesShown
    ? [d.terminal ? `T${d.terminal}` : null, d.gate ? `Gate ${d.gate}` : l.flightStatus === 'scheduled' || !l.flightStatus ? 'gate not out yet' : null]
    : [status, d.terminal ? `T${d.terminal}` : null, d.gate ? `Gate ${d.gate}` : null, delay, leaves, lands]
  ).filter(Boolean);
  if (!parts.length) return null;
  const at = new Date(l.fetchedAt);
  const ago = isNaN(at.getTime()) ? '' : ` (${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })})`;
  return `Live: ${parts.join(' · ')}${ago}`;
}

export interface FlightSchedule {
  fromCode: string | null;
  toCode: string | null;
  departTime: string | null;
  arriveTime: string | null;
  /** aircraft type when the lookup knows it ("B789") */
  aircraft?: string | null;
  /** 'matched': that date's own times; 'usual': the times of the same weekday close to today (usualDays) */
  day?: 'matched' | 'usual';
  /** the airline flies this number at different times on different days */
  varies?: boolean;
  /** when the airline's timetable was last asked for this date */
  at?: string;
  /** one number, two flights: every one of them */
  legs?: { fromCode: string | null; toCode: string | null; departTime: string | null; arriveTime: string | null }[];
}
// v3: times per date (v2 handed one Tuesday's times to every Tuesday as that day's own, 29 Dec 2026)
// v2: times per weekday (v1 kept one sample day's times for every date: BA612 said 11:40 on a Friday, Oliver 17 Dec 2026)
const SCHED_KEY = 'stayodds_flight_sched_v3';

/**
 * The usual departure and arrival times for a flight number (local airport times), asked only when someone
 * types the flight number into a trip. Shared and cached on the server for 60 days, and on the phone too.
 */
export async function fetchFlightSchedule(carrier?: string | null, date?: string | null, again = false): Promise<FlightSchedule | null> {
  const flight0 = normaliseFlightNumber(carrier);
  if (!flight0) return null;
  const day = date && /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : null;
  const flight = day ? `${flight0}@${day}` : flight0;
  let local: Record<string, { at: number; s: FlightSchedule | null }> = {};
  try {
    local = JSON.parse((await AsyncStorage.getItem(SCHED_KEY)) || '{}') || {};
  } catch {}
  const hit = local[flight];
  // a found schedule is kept 30 days; "not found" only 6 hours, so one bad answer can't hide a flight for days
  if (!again && hit && Date.now() - hit.at < (hit.s ? 30 * 24 : 6) * HOUR) return hit.s;
  try {
    // 8 s at most (a weak signal used to leave the spinner going and the free route lookup never ran)
    const plus = await withPlus();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${URL_BASE}?${FREE}mode=schedule&flight=${flight0}${day ? `&date=${day}` : ''}${again ? '&fresh=1' : ''}`, { ...plus, signal: ctl.signal }).finally(() => clearTimeout(timer));
    const j = r.ok ? await r.json() : null;
    if (!j) return null;
    const s: FlightSchedule | null = j.status === 'schedule' && j.departTime ? j : null;
    if (s || j.reason === 'not_found') {
      local[flight] = { at: Date.now(), s };
      AsyncStorage.setItem(SCHED_KEY, JSON.stringify(local)).catch(() => {});
    }
    return s;
  } catch {
    return null;
  }
}

/** the part of a number: chosen by hand, or (soft) where a plane with that number was heard flying now */
export type FlightPart = { from: string; to: string; soft?: boolean };

/** the part of a number that was chosen; times of another part are never put on it (28 Dec 2026: QF2, London to Singapore, got Singapore to Sydney) */
export function partOfSchedule(all: FlightSchedule | null, part?: FlightPart | null): FlightSchedule | null {
  if (!part || !all) return all;
  // a plane heard in the air (soft): the timetable's flight from the airport it left, and never just the first of the day
  // (Oliver, 2 Jan 2027: UA 2202 was in the air from Chicago and the app saved Bozeman to Chicago, landed five hours before)
  const own = all.legs?.find((l) => l.fromCode === part.from && l.toCode === part.to) ?? (part.soft ? all.legs?.find((l) => l.fromCode === part.from) : undefined);
  if (own) return { ...all, fromCode: own.fromCode, toCode: own.toCode, departTime: own.departTime, arriveTime: own.arriveTime };
  return part.soft || (all.fromCode === part.from && all.toCode === part.to) ? all : null;
}

const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** the times this flight keeps on that weekday now, for a day whose own are not out yet: always shown as usual times */
export async function fetchUsualTimes(carrier: string, date: string, part?: FlightPart | null): Promise<FlightSchedule | null> {
  for (const d of usualDays(date, localToday())) {
    const s = partOfSchedule(await fetchFlightSchedule(carrier, d).catch(() => null), part);
    if (s?.day === 'matched' && s.departTime && s.arriveTime) return { ...s, day: 'usual', at: undefined };
  }
  return null;
}

/** that date's own times, or else the usual ones (day says which) */
export async function fetchFlightTimes(carrier: string, date: string, part?: FlightPart | null): Promise<FlightSchedule | null> {
  const s = partOfSchedule(await fetchFlightSchedule(carrier, date).catch(() => null), part);
  return s?.day === 'matched' && s.departTime && s.arriveTime ? s : (await fetchUsualTimes(carrier, date, part)) ?? s;
}

/** "07:25" + 18 -> "07:43"; keeps a day marker ("16:00 +1d") and moves it on past midnight. */
function shiftClock(v: string | undefined, mins: number): string | undefined {
  if (!v || !mins) return v;
  const m = /^(\d{1,2}):(\d{2})(?:\s*([+-]\d+)d)?(.*)$/.exec(v.trim());
  if (!m) return v;
  const total = +m[1] * 60 + +m[2] + mins + (m[3] ? +m[3] : 0) * 1440;
  const day = Math.floor(total / 1440);
  const t = ((total % 1440) + 1440) % 1440;
  const hh = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  return `${hh}${day ? ` ${day > 0 ? '+' : ''}${day}d` : ''}${m[4] || ''}`;
}

export type LiveLegTimes = LegTimes & {
  /** minutes late leaving (5+), else 0 */
  delayMin: number;
  /** the timetable departure ("07:25") when the live one moved, for "was 07:25" */
  departWas?: string;
  /** the timetable landing when the live one moved */
  arriveWas?: string;
  cancelled: boolean;
  /** the flight data says it has left (actual departure time, or status active) */
  tookOff?: boolean;
  /** live data has said how this flight is doing: only then is it "On time", before that "Scheduled" (N254) */
  liveKnown?: boolean;
};

/**
 * The flight's times with the live delay applied, so every card (trip planner board, map clock, Home card) shows
 * the same new departure and, when the airline has moved it, the new landing. Without live data it's the timetable.
 */
export function applyLiveTimes(lt: LegTimes, l: LiveFlight | null): LiveLegTimes {
  const cancelled = l?.flightStatus === 'cancelled';
  if (!l || cancelled) return { ...lt, delayMin: 0, cancelled, ...(l ? { liveKnown: true } : {}) };
  // after take-off (the D look), the real departure time wins over the estimate
  const mins = (iso: string | null) => (iso && iso.length >= 16 ? Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +iso.slice(11, 13), +iso.slice(14, 16)) / 60000 : null);
  const act = mins(l.depart.actual), sch = mins(l.depart.scheduled);
  const actualLate = act != null && sch != null ? Math.round(act - sch) : null;
  const dDelay = actualLate != null ? (actualLate >= 5 ? actualLate : 0) : l.depart.delay && l.depart.delay >= 5 ? Math.round(l.depart.delay) : 0;
  // no landing estimate at all from the flight data but a late take-off: land that much later too, until the data says
  // otherwise (BA612 18 Dec: left 30 min late, the board and Watch still counted to the timetable landing). A real
  // estimate always wins, so crews making up time still shows (BA800 11 Dec).
  const noArrivalData = l.arrive.delay == null && (!l.arrive.estimated || l.arrive.estimated === l.arrive.scheduled);
  // a landing time read off the plane's own screen counts to the minute, early or late
  const yours = l.arrive.by === 'you' && l.arrive.delay != null;
  const aDelay = yours ? Math.round(l.arrive.delay!) : l.arrive.delay && l.arrive.delay >= 5 ? Math.round(l.arrive.delay) : noArrivalData && dDelay >= 15 ? dDelay : 0;
  const out: LiveLegTimes = { ...lt, delayMin: dDelay, cancelled: false, ...(yours && !l.flightStatus ? {} : { liveKnown: true }), tookOff: !!l.depart.runway || l.flightStatus === 'active' };
  // move the trip's time to the flight data's own clock, never by the delay on top of it: a trip that already had the
  // new time saved (BA803 13 Dec: 18:27 in the trip, 37 min late) showed 19:04 on the card (Oliver's phone, 14 Dec)
  const clockOf = (iso: string | null) => (iso && iso.length >= 16 ? iso.slice(11, 16) : null);
  const minsOf = (v?: string | null) => {
    const m = v ? /^(\d{1,2}):(\d{2})/.exec(v.trim()) : null;
    return m ? +m[1] * 60 + +m[2] : null;
  };
  const moveBy = (target: string | null, current?: string) => {
    const a = minsOf(target), b = minsOf(current);
    if (a == null || b == null) return 0;
    let d = a - b;
    if (d > 720) d -= 1440;
    if (d < -720) d += 1440;
    return d;
  };
  // the airline has moved its timetable since the trip was saved (BA15, 31 Dec 2026: 18:10 in one trip, 18:25 in the flight's own
  // data): its own time for that day wins, even with no delay. More than 3 hours apart is another flight, so it is left alone
  const retimed = (own: string | null, saved?: string) => (own && Math.abs(moveBy(own, saved)) <= 180 ? own : null);
  const depTarget = clockOf(l.depart.actual) ?? (dDelay ? clockOf(l.depart.estimated) ?? (clockOf(l.depart.scheduled) && shiftClock(clockOf(l.depart.scheduled)!, dDelay)) ?? (yours && lt.departLocal ? shiftClock(lt.departLocal.split(' ')[0], dDelay) : null) ?? null : retimed(clockOf(l.depart.scheduled), lt.departLocal));
  const dMove = depTarget ? moveBy(depTarget, lt.departLocal) : 0;
  if (dMove && lt.departLocal) {
    out.departLocal = shiftClock(lt.departLocal, dMove);
    out.departHome = shiftClock(lt.departHome, dMove);
    if (lt.depart) out.depart = new Date(lt.depart.getTime() + dMove * 60000);
  }
  const depSched = clockOf(l.depart.scheduled) ?? lt.departLocal?.split(' ')[0];
  if (dDelay && depSched && depSched !== out.departLocal?.split(' ')[0]) out.departWas = depSched;
  // landing only moves when the flight data says so (crews often make up a few minutes in the air)
  // (only the airport it leaves from has spoken: the timetable's own landing, as for the take-off above)
  const arrSched = clockOf(l.arrive.scheduled) ?? lt.arriveLocal?.split(' ')[0] ?? null;
  const arrEst = clockOf(l.arrive.estimated);
  let arrTarget = aDelay || (arrEst && arrSched && arrEst !== arrSched) ? arrEst ?? (arrSched && shiftClock(arrSched, aDelay)) ?? null : retimed(clockOf(l.arrive.scheduled), lt.arriveLocal);
  // a late departure (15+ min) can't land sooner than the timetable's flying time allows (about 20 minutes made up),
  // before or after take-off, so a stale early estimate is ignored: LO 1285 on 19 Dec left 39 min late while the data
  // said 21:37/22:04. The SAME rule as the server's live-activity-push (one arrival time on the Flights page, Lock Screen
  // card, watch and Android; Oliver 19 Dec)
  if (l.flightStatus !== 'landed' && l.arrive.by !== 'plane' && !yours && arrSched && dDelay >= 15) {
    const mins = (c: string) => { const [h, m] = c.split(':').map(Number); return h * 60 + m; };
    const estLate = arrTarget ? ((((mins(arrTarget) - mins(arrSched)) % 1440) + 2160) % 1440) - 720 : 0;
    const floor = Math.max(0, dDelay - 20); // never early after leaving late
    if (floor > estLate) arrTarget = floor ? shiftClock(arrSched, floor) ?? arrTarget : arrSched;
  }
  const aMove = arrTarget && !lt.estimated ? moveBy(arrTarget, lt.arriveLocal) : 0;
  if (aMove && lt.arriveLocal) {
    out.arriveLocal = shiftClock(lt.arriveLocal, aMove);
    out.arriveHome = shiftClock(lt.arriveHome, aMove);
    // (the trip page's flight box reads this one: it kept the timetable's time beside a card with the new one, 2 Jan 2027)
    if (lt.arriveHHMM) out.arriveHHMM = shiftClock(lt.arriveHHMM, aMove) ?? lt.arriveHHMM;
    if (lt.arrive) out.arrive = new Date(lt.arrive.getTime() + aMove * 60000);
  }
  const arrWas = arrSched ?? lt.arriveLocal?.split(' ')[0];
  if (arrTarget && arrWas && arrWas !== out.arriveLocal?.split(' ')[0]) out.arriveWas = arrWas;
  return out;
}

export interface RouteFlight {
  flight: string;
  airline: string | null;
  departTime: string;
  arriveTime: string;
  /** arrival is this many days after departure (local dates) */
  days: number;
  aircraft?: string | null;
}
// v2: per route AND date, with that date's own timetable (v1 kept "usual" times for any date)
const ROUTE_KEY = 'stayodds_flight_routes_by_date_v2';

/** why there are no times: the app then says "check with your airline", never a guess */
export type RouteMiss = 'cap_reached' | 'not_yet' | 'plan' | 'not_found' | 'past' | 'need_date' | 'offline';
export type RouteAnswer = { flights: RouteFlight[] } | { flights: null; reason: RouteMiss };

/**
 * Every flight on a route on one date, with that date's timetable (Oliver 17 Dec 2026: "No guesses ever"). Kept 12
 * hours on the phone per route and date. No answer means no times: the reason says why.
 */
export async function fetchRouteFlights(from?: string | null, to?: string | null, date?: string | null): Promise<RouteAnswer | null> {
  const a = (from || '').trim().toUpperCase();
  const b = (to || '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(a) || !/^[A-Z]{3}$/.test(b) || a === b) return null;
  const day = date && /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : null;
  if (!day) return { flights: null, reason: 'need_date' };
  const key = `${a}${b}@${day}`;
  let local: Record<string, { at: number; f: RouteFlight[] }> = {};
  try {
    local = JSON.parse((await AsyncStorage.getItem(ROUTE_KEY)) || '{}') || {};
  } catch {}
  const hit = local[key];
  if (hit && Date.now() - hit.at < 12 * HOUR) return { flights: hit.f };
  try {
    const plus = await withPlus();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch(`${URL_BASE}?${FREE}mode=route&from=${a}&to=${b}&date=${day}`, { ...plus, signal: ctl.signal }).finally(() => clearTimeout(timer));
    const j = r.ok ? await r.json() : null;
    if (!j) return { flights: null, reason: 'offline' };
    if (j.status === 'route' && Array.isArray(j.flights) && j.flights.length) {
      local[key] = { at: Date.now(), f: j.flights };
      AsyncStorage.setItem(ROUTE_KEY, JSON.stringify(local)).catch(() => {});
      return { flights: j.flights };
    }
    const reason: RouteMiss = ['cap_reached', 'not_yet', 'plan', 'not_found', 'past', 'need_date'].includes(j.reason) ? j.reason : 'offline';
    return { flights: null, reason };
  } catch {
    return { flights: null, reason: 'offline' };
  }
}

/** the flights between two airports that day, or the usual ones on that weekday when the day itself is not out yet */
export async function fetchRouteTimes(from: string, to: string, date: string): Promise<{ ans: RouteAnswer | null; usual: boolean }> {
  const ans = await fetchRouteFlights(from, to, date).catch(() => null);
  // ("offline" is also the answer for a day the data does not hold: worth a try on a day it does)
  if (!ans || ans.flights || ans.reason === 'cap_reached') return { ans, usual: false };
  const day = usualDays(date, localToday())[0];
  const other = day ? await fetchRouteFlights(from, to, day).catch(() => null) : null;
  return other?.flights ? { ans: other, usual: true } : { ans, usual: false };
}

/** what to say when there are no times for that date */
export function routeMissText(reason: RouteMiss): string {
  if (reason === 'need_date') return 'Add the date to see the flights and their times.';
  if (reason === 'not_found') return 'No flights found on this route that day. Check with your airline.';
  if (reason === 'past') return 'We can’t find that day’s flights any more. Add it by flight number with the times from your booking.';
  return 'Sorry, we can’t get the correct times for this date. Please check with your airline.';
}

/**
 * Still on the ground past the departure time, by the flight data? Only when that data was looked at well after the
 * departure time and still saw no take-off (BA612 18 Dec, held by a runway closure). Data fetched before the departure
 * says "scheduled" for every flight, and on a plane's messaging Wi-Fi it can't be refreshed, so it never keeps a flight
 * on the ground (Oliver 19 Dec, LO 492: the flight page said "Boarding, departs in 00:00" 45 minutes into the flight).
 */
export function heldOnGroundByData(l: LiveFlight | null | undefined, depMs: number | null | undefined, now = Date.now()): boolean {
  if (!l || l.flightStatus !== 'scheduled' || l.depart.runway || depMs == null) return false;
  const seen = Date.parse(l.fetchedAt);
  // only while that reading is fresh: on plane Wi-Fi no newer data may come, and a reading over 20 minutes old must not keep
  // a flight on the ground for the rest of the trip
  if (!Number.isFinite(seen)) return false;
  // nothing is in the air within 10 minutes of leaving its gate unless the data says so: KL 1013 was drawn over the sea, "In the
  // air", while it was still driving to the runway (1 Jan 2027). Later than that, only a reading taken after the departure time
  if (now >= depMs && now < depMs + 10 * 60000) return true;
  return seen > depMs && now - seen < 20 * 60000;
}
