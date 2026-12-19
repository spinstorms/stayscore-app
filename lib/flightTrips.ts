/**
 * Flights screen edits that change the trips (Oliver 17 Dec: "swipe to delete flights ... and then obviously that will
 * update the trip", "add the flights in the flights menu, and then it gets added into the trip if the dates match up").
 * Both write the same saved trip plan the Trip Planner uses, then tell the open planner to reload it, resync the
 * widgets and Watch, and mark the change for iCloud/partner sync. Times only ever come from that date's own timetable
 * or from what the person types (never another day's times).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readTripMeta, SHOWCASE_ID } from './demoTrip';
import { parseFlightDate } from './familyFlights';
import { lookupFlightRoute, normaliseFlightNumber } from './flightLookup';
import { fetchFlightSchedule } from './flightStatus';
import { tripStartDate } from './packing';
import type { TripCollection } from './store';
import { addDaysIso, flightLegKey, legPairKey, orderedStopIds, type TransportLeg, type TripPlanMeta } from './tripExport';

const META_KEY = 'stayodds_trip_plan_meta_v2';

async function readMeta(): Promise<Record<string, TripPlanMeta>> {
  return readTripMeta(await AsyncStorage.getItem(META_KEY).catch(() => null));
}

async function writeMeta(meta: Record<string, TripPlanMeta>): Promise<void> {
  await AsyncStorage.setItem(META_KEY, JSON.stringify(meta));
  /* eslint-disable @typescript-eslint/no-require-imports */
  try {
    const sync = require('./sync') as typeof import('./sync');
    sync.notifyMetaChanged();
    sync.noteLocalChange();
  } catch {}
  try {
    (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
  } catch {}
  /* eslint-enable @typescript-eslint/no-require-imports */
}

/** Takes a flight (by flightLegKey) out of every trip that holds it. Returns how many trips changed. */
export async function removeFlightFromTrips(key: string): Promise<number> {
  const meta = await readMeta();
  let changed = 0;
  for (const [id, m] of Object.entries(meta)) {
    if (!m) continue;
    let hit = false;
    const next: TripPlanMeta = { ...m, legsByPair: { ...(m.legsByPair || {}) } };
    if (m.arrivalLeg && flightLegKey(m.arrivalLeg) === key) {
      delete next.arrivalLeg;
      hit = true;
    }
    if (m.departureLeg && flightLegKey(m.departureLeg) === key) {
      delete next.departureLeg;
      hit = true;
    }
    for (const [pk, leg] of Object.entries(m.legsByPair || {})) {
      if (leg && flightLegKey(leg) === key) {
        delete next.legsByPair[pk];
        hit = true;
      }
    }
    if (hit) {
      meta[id] = next;
      changed++;
    }
  }
  if (changed) await writeMeta(meta);
  return changed;
}

type Slot = { kind: 'arrival' } | { kind: 'departure' } | { kind: 'pair'; pair: string };

export interface TripMatch {
  tripId: string;
  tripName: string;
  slot: Slot;
  /** what the slot is called in the message: "your flight there", "your flight home", "Bangkok to Krabi" */
  where: string;
  /** the flight already in that place, if any (replacing it needs a yes) */
  existing?: TransportLeg;
}

/** Which trip, and which place in it, a flight on this date belongs to (the day before the trip starts to the day after it ends). */
export function matchTrip(date: string, trips: TripCollection[], meta: Record<string, TripPlanMeta>, nameOf: (hotelId: string) => string, /** a trip the person picked: place it whatever its dates */ anyDate = false): TripMatch | null {
  let best: { m: TripMatch; dist: number } | null = null;
  for (const t of trips) {
    if (t.id === SHOWCASE_ID) continue;
    const m = meta[t.id];
    const start = tripStartDate(m) || (anyDate ? date : '');
    if (!start) continue;
    const stops = orderedStopIds(t.hotelIds, m?.order);
    let cursor = start;
    const outs: string[] = [];
    for (const id of stops) {
      cursor = addDaysIso(cursor, Math.max(1, m?.nightsByHotel?.[id] ?? 3));
      outs.push(cursor);
    }
    const end = cursor;
    if (!anyDate && (date < addDaysIso(start, -1) || date > addDaysIso(end, 1))) continue;
    let mt: TripMatch | null = null;
    if (date <= start || !stops.length) {
      mt = { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: m?.arrivalLeg };
    } else if (date >= end) {
      mt = { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: m?.departureLeg };
    } else {
      // between two stays: the move whose check-out day is that date (or the nearest one, a day either side)
      let bi = -1;
      let bd = 99;
      for (let i = 0; i < stops.length - 1; i++) {
        const d = Math.abs((Date.parse(outs[i]) - Date.parse(date)) / 86400000);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      if (bi >= 0 && (bd <= 1 || anyDate)) {
        const pair = legPairKey(stops[bi], stops[bi + 1]);
        mt = { tripId: t.id, tripName: t.name, slot: { kind: 'pair', pair }, where: `${nameOf(stops[bi])} to ${nameOf(stops[bi + 1])}`, existing: m?.legsByPair?.[pair] };
      }
      // one hotel (no move between stays), or no move near that date: the nearer end of the trip. A one-stop trip with
      // a flight mid-stay found nothing, so tapping the trip did nothing (Oliver 19 Dec, Tromsø flight home on Norway)
      if (!mt) {
        const home = Date.parse(end) - Date.parse(date) <= Date.parse(date) - Date.parse(start);
        mt = home
          ? { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: m?.departureLeg }
          : { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: m?.arrivalLeg };
      }
    }
    if (!mt) continue;
    const dist = date < start ? Date.parse(start) - Date.parse(date) : date > end ? Date.parse(date) - Date.parse(end) : 0;
    if (!best || dist < best.dist) best = { m: mt, dist };
  }
  return best?.m ?? null;
}

export type FlightLookup =
  | { ok: true; leg: TransportLeg }
  | { ok: false; reason: string; needTimes?: boolean };

/** The flight from its number and date: route from the lookups, times only from that date's timetable or as typed. */
export async function lookupMyFlight(input: { flight: string; date: string; leaves?: string; lands?: string }): Promise<FlightLookup> {
  const flight = normaliseFlightNumber(input.flight);
  const date = parseFlightDate(input.date);
  if (!flight) return { ok: false, reason: "That flight number doesn't look right. Try one like BA 117." };
  if (!date) return { ok: false, reason: 'Add the date you fly, like 20 Dec.' };
  const hhmm = (s?: string) => {
    const tm = /^(\d{1,2})[:.]?(\d{2})$/.exec((s || '').trim());
    return tm && +tm[1] < 24 && +tm[2] < 60 ? `${tm[1].padStart(2, '0')}:${tm[2]}` : undefined;
  };
  const leaves = hhmm(input.leaves);
  const lands = hhmm(input.lands);
  const sch = await fetchFlightSchedule(flight, date).catch(() => null);
  const route = sch?.fromCode && sch?.toCode ? null : await lookupFlightRoute(flight).catch(() => null);
  const fromCode = sch?.fromCode || route?.fromCode;
  const toCode = sch?.toCode || route?.toCode;
  if (!fromCode || !toCode) return { ok: false, reason: `We couldn't find ${flight}. Check the number, or try again with a connection.` };
  const matched = sch?.day === 'matched';
  const departTime = leaves || (matched ? sch?.departTime : null) || undefined;
  const arriveTime = leaves ? lands : lands || (matched ? sch?.arriveTime : null) || undefined;
  if (!departTime || !arriveTime) {
    return {
      ok: false,
      needTimes: true,
      reason: `We found ${flight} (${fromCode.toUpperCase()} to ${toCode.toUpperCase()}) but can't get the correct times for that date. Add them from your booking.`,
    };
  }
  return {
    ok: true,
    leg: {
      mode: 'flight',
      carrier: flight.replace(/^([A-Z0-9]{2})(\d)/, '$1 $2'),
      date,
      fromCode: fromCode.toUpperCase(),
      toCode: toCode.toUpperCase(),
      departTime,
      arriveTime,
      aircraft: sch?.aircraft || undefined,
    },
  };
}

/** Puts the flight in its place in the trip (replacing what was there). */
export async function addFlightToTrip(match: TripMatch, leg: TransportLeg): Promise<void> {
  const meta = await readMeta();
  const cur: TripPlanMeta = meta[match.tripId] || { nightsByHotel: {}, rateByHotel: {}, order: [], legsByPair: {} };
  const next: TripPlanMeta = { ...cur, legsByPair: { ...(cur.legsByPair || {}) } };
  if (match.slot.kind === 'arrival') {
    next.arrivalLeg = leg;
    if (!next.startDate && leg.date) next.startDate = leg.date;
  } else if (match.slot.kind === 'departure') next.departureLeg = leg;
  else next.legsByPair[match.slot.pair] = leg;
  meta[match.tripId] = next;
  await writeMeta(meta);
}
