import { useEffect, useState } from 'react';
import { isDemoFlight } from './demoTrip';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normaliseFlightNumber } from './flightLookup';
import { BRAND } from './brand';

/**
 * Day-of-flight status (gate, terminal, delay, new times) from the StayOdds `flight-status` edge function,
 * which uses Aviationstack's free plan. It only answers from 8 h before departure until take-off, at most
 * twice per flight (shared by every device), with a hard monthly cap. Before that window, in the air,
 * or when the cap is reached, the app keeps showing its own free estimate.
 */
const URL_BASE = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/flight-status';
const HOUR = 3600_000;
const CACHE_KEY = 'stayodds_flight_status_v1';
const AUTH = { headers: { apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` } };

export interface LiveFlight {
  flightStatus: string | null;
  fetchedAt: string;
  depart: { terminal: string | null; gate: string | null; delay: number | null; scheduled: string | null; estimated: string | null; actual: string | null };
  arrive: { terminal: string | null; gate: string | null; baggage: string | null; delay: number | null; scheduled: string | null; estimated: string | null };
}

type Entry = { at: number; window: 'A' | 'B'; data: LiveFlight | null };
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

export async function fetchLiveFlight(carrier: string | undefined, date: string | undefined, depart: Date | undefined): Promise<LiveFlight | null> {
  return withDelayTimes(await fetchLiveFlightRaw(carrier, date, depart));
}

async function fetchLiveFlightRaw(carrier: string | undefined, date: string | undefined, depart: Date | undefined): Promise<LiveFlight | null> {
  const flight = normaliseFlightNumber(carrier);
  if (!flight || !date || !depart) return null;
  // the example trip's demo flights never use a live lookup (those are kept for real trips)
  if (isDemoFlight(flight, date)) return null;
  const toGo = depart.getTime() - Date.now();
  const cache = await load();
  const key = `${flight}|${date}`;
  if (toGo > 8 * HOUR) return null;
  if (toGo <= 0) return cache[key]?.data ?? null; // in the air: keep the last pre-departure info, no new lookup
  const window = toGo > 2 * HOUR ? 'A' : 'B';
  const hit = cache[key];
  if (hit && (hit.window === window || hit.window === 'B')) return hit.data;
  if (key in inflight) return inflight[key];
  inflight[key] = (async () => {
    try {
      const u = `${URL_BASE}?flight=${flight}&date=${date}&departUtc=${encodeURIComponent(depart.toISOString())}`;
      const r = await fetch(u, AUTH);
      const j = r.ok ? await r.json() : null;
      const data: LiveFlight | null = j?.status === 'live' ? j : null;
      // only remember answers that came from a lookup window (not "too early"), so we ask again later
      if (j && (j.status === 'live' || ['not_found', 'cap_reached'].includes(j.reason))) {
        cache[key] = { at: Date.now(), window, data };
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => {});
      }
      return data;
    } catch {
      return null;
    } finally {
      delete inflight[key];
    }
  })();
  return inflight[key];
}

export function useLiveFlight(carrier?: string, date?: string, depart?: Date): LiveFlight | null {
  const [live, setLive] = useState<LiveFlight | null>(null);
  const t = depart?.getTime();
  useEffect(() => {
    let on = true;
    const run = () => fetchLiveFlight(carrier, date, t ? new Date(t) : undefined).then((d) => on && setLive(d));
    run();
    // re-check every 20 min while the screen is open (the cache means this only calls out when a window opens)
    const id = setInterval(run, 20 * 60_000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, [carrier, date, t]);
  return live;
}

const hhmm = (s: string | null) => (s && s.length >= 16 ? s.slice(11, 16) : null);

/** "Gate 12 · T2 · delayed 25 min · lands 17:40" — or null when there's nothing live. */
export function liveFlightLine(l: LiveFlight | null): string | null {
  if (!l) return null;
  const d = l.depart, a = l.arrive;
  const status = l.flightStatus === 'cancelled' ? 'Cancelled' : l.flightStatus === 'diverted' ? 'Diverted' : null;
  const delay = d.delay && d.delay >= 5 ? `delayed ${d.delay} min` : status ? null : 'on time';
  const leaves = d.estimated && d.estimated !== d.scheduled ? `leaves ${hhmm(d.estimated)}` : null;
  const lands = a.estimated ? `lands ${hhmm(a.estimated)}` : null;
  const parts = [status, d.terminal ? `T${d.terminal}` : null, d.gate ? `Gate ${d.gate}` : null, delay, leaves, lands].filter(Boolean);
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
}
const SCHED_KEY = 'stayodds_flight_sched_v1';

/**
 * The usual departure and arrival times for a flight number (local airport times), asked only when someone
 * types the flight number into a trip. Shared and cached on the server for 60 days, and on the phone too.
 */
export async function fetchFlightSchedule(carrier?: string | null): Promise<FlightSchedule | null> {
  const flight = normaliseFlightNumber(carrier);
  if (!flight) return null;
  let local: Record<string, { at: number; s: FlightSchedule | null }> = {};
  try {
    local = JSON.parse((await AsyncStorage.getItem(SCHED_KEY)) || '{}') || {};
  } catch {}
  const hit = local[flight];
  // a found schedule is kept 30 days; "not found" only 6 hours, so one bad answer can't hide a flight for days
  if (hit && Date.now() - hit.at < (hit.s ? 30 * 24 : 6) * HOUR) return hit.s;
  try {
    // 8 s at most (a weak signal used to leave the spinner going and the free route lookup never ran)
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${URL_BASE}?mode=schedule&flight=${flight}`, { ...AUTH, signal: ctl.signal }).finally(() => clearTimeout(timer));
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
