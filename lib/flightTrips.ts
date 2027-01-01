/**
 * Flights screen edits that change the trips (Oliver 17 Dec: "swipe to delete flights ... and then obviously that will
 * update the trip", "add the flights in the flights menu, and then it gets added into the trip if the dates match up").
 * Both write the same saved trip plan the Trip Planner uses, then tell the open planner to reload it, resync the
 * widgets and Watch, and mark the change for iCloud/partner sync. Times come from that date's own timetable, from what the
 * person types, or, far off, from the same weekday now, marked as usual times and checked again nearer the day (usualDays).
 */
import { gapDays } from './tripGaps';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readTripMeta, SHOWCASE_ID } from './demoTrip';
import { parseFlightDate } from './familyFlights';
import { lookupFlightRoute } from './flightLookup';
import { flightFromText } from './flightText';
import { t } from './i18n';
import { fetchFlightSchedule, fetchFlightTimes, partOfSchedule } from './flightStatus';
import { tripStartDate } from './packing';
import type { TripCollection } from './store';
import { airportByCode } from './airports';
import { sameWay } from './importTrip';
import { addToOpenTrip, directionOf, kmBetween, type LatLng } from './legSlots';
import { addDaysIso, chainLegs, flightLegKey, legFlights, legPairKey, orderedStopIds, type TransportLeg, type TripPlanMeta } from './tripExport';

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

/** Takes a flight (by flightLegKey) out of every trip that holds it, or out of `only` that one. Returns how many trips changed. */
export async function removeFlightFromTrips(key: string, only?: string): Promise<number> {
  const meta = await readMeta();
  let changed = 0;
  for (const [id, m] of Object.entries(meta)) {
    if (!m || (only && id !== only)) continue;
    let hit = false;
    const next: TripPlanMeta = { ...m, legsByPair: { ...(m.legsByPair || {}) } };
    // a journey keeps its other flights when one of them goes (delete the WAW to LHR connection, keep TOS to WAW)
    const without = (leg?: TransportLeg): TransportLeg | undefined | false => {
      const all = legFlights(leg);
      if (!all.some((x) => flightLegKey(x) === key)) return false;
      const rest = all.filter((x) => flightLegKey(x) !== key);
      return rest.length ? chainLegs(rest) : undefined;
    };
    const a = without(m.arrivalLeg);
    if (a !== false) {
      if (a) next.arrivalLeg = a;
      else delete next.arrivalLeg;
      // moved to its own trip: a start date that only came from it was never this trip's
      if (only && !a && m.startFrom === key && m.startDate === legFlights(m.arrivalLeg)[0]?.date && !Object.keys(m.bookedCheckIn || {}).length) {
        delete next.startDate;
        delete next.startFrom;
      }
      hit = true;
    }
    const d = without(m.departureLeg);
    if (d !== false) {
      if (d) next.departureLeg = d;
      else delete next.departureLeg;
      hit = true;
    }
    for (const [pk, leg] of Object.entries(m.legsByPair || {})) {
      const r = without(leg);
      if (r === false) continue;
      if (r) next.legsByPair[pk] = r;
      else delete next.legsByPair[pk];
      hit = true;
    }
    if (hit) {
      meta[id] = next;
      changed++;
    }
  }
  if (changed) await writeMeta(meta);
  return changed;
}

/**
 * A flight that went into the wrong trip goes into the right one, whole: its seat, booking code, notes and cost go with it (Oliver,
 * 31 Dec 2026: "rather than having to delete it and re-add it"). It is put in the new trip first, so it can never be lost between
 * the two. False when it is not in that trip any more.
 */
export async function moveFlight(key: string, fromTripId: string, to: TripCollection, nameOf: (hotelId: string) => string, placeOf: (stopId: string) => LatLng | null | undefined): Promise<boolean> {
  const meta = await readMeta();
  const m = meta[fromTripId];
  const leg = [m?.arrivalLeg, m?.departureLeg, ...Object.values(m?.legsByPair || {})].flatMap((l) => legFlights(l)).find((l) => flightLegKey(l) === key);
  if (!leg || to.id === fromTripId) return false;
  const match = (leg.date ? matchTrip(leg.date, [to], meta, nameOf, true, { leg, placeOf }) : null) ?? { tripId: to.id, tripName: to.name, slot: { kind: 'arrival' as const }, where: '' };
  await addFlightToTrip(match, leg, 'add');
  await removeFlightFromTrips(key, fromTripId);
  return true;
}

/** New times for one flight, in every trip that holds it ("Check my flights" in Settings). Returns how many trips changed. */
export async function setFlightTimes(key: string, departTime: string, arriveTime?: string | null): Promise<number> {
  const meta = await readMeta();
  let changed = 0;
  for (const [id, m] of Object.entries(meta)) {
    if (!m) continue;
    let hit = false;
    const fix = (leg: TransportLeg): TransportLeg => {
      const all = legFlights(leg);
      if (!all.some((x) => flightLegKey(x) === key)) return leg;
      hit = true;
      // the length is worked out from the times again
      return chainLegs(all.map((x) => (flightLegKey(x) === key ? { ...x, departTime, usualTimes: undefined, ...(arriveTime ? { arriveTime, duration: undefined } : {}) } : x)));
    };
    const next: TripPlanMeta = { ...m, legsByPair: Object.fromEntries(Object.entries(m.legsByPair || {}).map(([k, l]) => [k, fix(l)])) };
    if (m.arrivalLeg) next.arrivalLeg = fix(m.arrivalLeg);
    if (m.departureLeg) next.departureLeg = fix(m.departureLeg);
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
  /** the new flight connects with the one already there (lands where it leaves, same or next day): add it, ask nothing */
  joins?: boolean;
  /** the journey it joins sits in the wrong place (out of the trip's own airport saved as the flight there): move it */
  moveFrom?: Slot;
}

/** Lands where the other leaves (or leaves where it lands), on the same day or the next. */
function connects(existing: TransportLeg | undefined, leg: TransportLeg): boolean {
  const all = legFlights(existing);
  if (!all.length || all.some((x) => flightLegKey(x) === flightLegKey(leg))) return false;
  const first = all[0];
  const last = all[all.length - 1];
  const near = (a?: string, b?: string) => !!a && !!b && (a === b || addDaysIso(a, 1) === b);
  const up = (c?: string) => (c || '').toUpperCase();
  if (up(last.toCode) && up(last.toCode) === up(leg.fromCode) && near(last.date, leg.date)) return true;
  if (up(first.fromCode) && up(first.fromCode) === up(leg.toCode) && near(leg.date, first.date)) return true;
  return false;
}

/** Which trip, and which place in it, a flight on this date belongs to (the day before the trip starts to the day after it ends). */
export function matchTrip(
  date: string,
  trips: TripCollection[],
  meta: Record<string, TripPlanMeta>,
  nameOf: (hotelId: string) => string,
  /** a trip the person picked: place it whatever its dates */ anyDate = false,
  /** the flight itself and where each stay is: a connection joins its journey, and the airports say there or home */
  opts?: { leg?: TransportLeg; placeOf?: (stopId: string) => LatLng | null | undefined },
): TripMatch | null {
  let best: { m: TripMatch; dist: number } | null = null;
  const leg = opts?.leg;
  for (const t of trips) {
    if (t.id === SHOWCASE_ID) continue;
    const m = meta[t.id];
    const pts = opts?.placeOf
      ? orderedStopIds(t.hotelIds, m?.order).map((id) => opts.placeOf!(id)).filter((x): x is LatLng => !!x && Number.isFinite(x.lat) && Number.isFinite(x.lng))
      : [];
    // 1. it connects with a flight already in this trip (TOS to WAW is there, WAW to LHR joins it)
    if (leg) {
      const slots: [Slot, string, TransportLeg | undefined][] = [
        [{ kind: 'arrival' }, 'your flight there', m?.arrivalLeg],
        [{ kind: 'departure' }, 'your flight home', m?.departureLeg],
        ...Object.entries(m?.legsByPair || {}).map(([pair, l]): [Slot, string, TransportLeg | undefined] => [{ kind: 'pair', pair }, `${nameOf(pair.split('__')[0])} to ${nameOf(pair.split('__')[1])}`, l]),
      ];
      const hit = slots.find(([, , l]) => connects(l, leg));
      if (hit) {
        const first = legFlights(hit[2])[0];
        const dir = first ? directionOf(first, pts) : null;
        // a journey out of the trip's own airport saved as the flight there (Oliver 19 Dec, LO 492) moves to the flight home
        // (or, with no stay positions, a journey after the trip's first day: you were already there)
        const started = tripStartDate(m);
        const late = !!started && !!first?.date && first.date > started;
        if (hit[0].kind === 'arrival' && (dir === 'leaving' || (dir !== 'coming' && late)) && !m?.departureLeg) {
          return { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: hit[2], joins: true, moveFrom: hit[0] };
        }
        if (hit[0].kind === 'departure' && dir === 'coming' && !m?.arrivalLeg) {
          return { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: hit[2], joins: true, moveFrom: hit[0] };
        }
        return { tripId: t.id, tripName: t.name, slot: hit[0], where: hit[1], existing: hit[2], joins: true };
      }
    }
    const start = tripStartDate(m) || (anyDate ? date : '');
    if (!start) continue;
    // the same days on the other side of the world: another trip, not a connection (31 Dec 2026). Bangkok is still near enough
    // to a stay in Phuket. A trip the person picked is never questioned.
    if (leg && !anyDate) {
      // one rule with bookings that come by email (lib/importTrip): leaving from the same home says nothing about where it goes
      const at = (c?: string) => { const a = airportByCode(c); return a ? [a as LatLng] : []; };
      const flights = [m?.arrivalLeg, m?.departureLeg, ...Object.values(m?.legsByPair || {})].flatMap((l) => legFlights(l));
      const home = [...at(legFlights(m?.arrivalLeg)[0]?.fromCode), ...at(legFlights(m?.departureLeg).slice(-1)[0]?.toCode)];
      // a trip with hotels only knows no home yet: on the way out it is where you leave from (London to Doha, for Bali)
      const from = at(leg.fromCode)[0], via = at(leg.toCode)[0];
      if (!home.length && date <= start && from && via && pts.some((p) => kmBetween(via, p) < kmBetween(from, p))) home.push(from);
      const places = [...pts, ...flights.flatMap((l) => [...at(l.fromCode), ...at(l.toCode)])];
      if (!sameWay([{ kind: 'transport', mode: 'flight', fromCode: leg.fromCode, toCode: leg.toCode, source: '' }], { id: t.id, name: t.name, places, home }, (c) => at(c)[0] ?? null)) continue;
    }
    const stops = orderedStopIds(t.hotelIds, m?.order);
    let cursor = start;
    const outs: string[] = [];
    const ins: string[] = [];
    for (const id of stops) {
      if (ins.length) cursor = addDaysIso(cursor, gapDays(m, id));
      ins.push(cursor);
      cursor = addDaysIso(cursor, Math.max(1, m?.nightsByHotel?.[id] ?? 3));
      outs.push(cursor);
    }
    const end = cursor;
    if (!anyDate && (date < addDaysIso(start, -1) || date > addDaysIso(end, 1))) continue;
    let mt: TripMatch | null = null;
    if (leg && !stops.length && (m?.arrivalLeg || m?.departureLeg)) {
      // only flights so far: there or back by the flights themselves. The flight home moved into London to Singapore was saved as a
      // second way there, and the trip turned round (31 Dec 2026)
      const r = addToOpenTrip({ arrivalLeg: m.arrivalLeg, departureLeg: m.departureLeg }, { ...leg, date });
      const there = r.arrivalLeg !== m.arrivalLeg, back = r.departureLeg !== m.departureLeg;
      mt = there && back
        ? { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', moveFrom: { kind: 'arrival' } }
        : there
          ? { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: m.arrivalLeg }
          : { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: m.departureLeg };
    } else if (date <= start || !stops.length) {
      mt = { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: m?.arrivalLeg };
    } else if (date >= end) {
      mt = { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: m?.departureLeg };
    } else {
      // between two stays: the move whose check-out day is that date (or the nearest one, a day either side)
      let bi = -1;
      let bd = 99;
      for (let i = 0; i < stops.length - 1; i++) {
        // any day between the two hotels is the move itself
        const d = date > outs[i] && date < ins[i + 1] ? 0 : Math.min(...[outs[i], ins[i + 1]].map((x) => Math.abs((Date.parse(x) - Date.parse(date)) / 86400000)));
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      if (bi >= 0 && (bd <= 1 || anyDate)) {
        const pair = legPairKey(stops[bi], stops[bi + 1]);
        mt = { tripId: t.id, tripName: t.name, slot: { kind: 'pair', pair }, where: `${nameOf(stops[bi])} to ${nameOf(stops[bi + 1])}`, existing: m?.legsByPair?.[pair] };
      }
      // one hotel (no move between stays), or no move near that date. The trip has already started, so you're there:
      // a flight now is the way home, never the way there (Oliver 19 Dec: LO 492 the day after Norway started went in as
      // "Getting there" because the nearer end was the start). Only a flight on the first day is the flight there.
      if (!mt) {
        const home = date > start;
        mt = home
          ? { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: m?.departureLeg }
          : { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: m?.arrivalLeg };
      }
    }
    if (!mt) continue;
    // 2. arriving or leaving, from the airports: a flight out of the trip's own airport is the flight home, whatever
    // the dates say (Oliver 19 Dec: TOS to WAW went in as "your flight there" on a trip with no start date)
    if (leg && mt.slot.kind !== 'pair') {
      const dir = directionOf(leg, pts);
      if (dir === 'leaving') mt = { tripId: t.id, tripName: t.name, slot: { kind: 'departure' }, where: 'your flight home', existing: m?.departureLeg };
      else if (dir === 'coming') mt = { tripId: t.id, tripName: t.name, slot: { kind: 'arrival' }, where: 'your flight there', existing: m?.arrivalLeg };
    }
    const dist = date < start ? Date.parse(start) - Date.parse(date) : date > end ? Date.parse(date) - Date.parse(end) : 0;
    if (!best || dist < best.dist) best = { m: mt, dist };
  }
  return best?.m ?? null;
}

export type FlightLookup =
  | { ok: true; leg: TransportLeg }
  | { ok: false; reason: string; needTimes?: boolean; /** all but the times: enough for a flight already flown */ bare?: TransportLeg };

/** The flight from its number and date: route from the lookups, times only from that date's timetable or as typed. */
export async function lookupMyFlight(input: { flight: string; date: string; leaves?: string; lands?: string; /** the part of it that was chosen, for a number that makes two flights */ part?: { from: string; to: string } | null }): Promise<FlightLookup> {
  const flight = flightFromText(input.flight);
  const date = parseFlightDate(input.date);
  if (!flight) return { ok: false, reason: "That flight number doesn't look right. Try one like BA 117." };
  if (!date) return { ok: false, reason: 'Add the date you fly, like 20 Dec.' };
  const hhmm = (s?: string) => {
    const tm = /^(\d{1,2})[:.]?(\d{2})$/.exec((s || '').trim());
    return tm && +tm[1] < 24 && +tm[2] < 60 ? `${tm[1].padStart(2, '0')}:${tm[2]}` : undefined;
  };
  const leaves = hhmm(input.leaves);
  const lands = hhmm(input.lands);
  // typed times win, so nothing more is looked up for them
  const sch = leaves && lands ? partOfSchedule(await fetchFlightSchedule(flight, date).catch(() => null), input.part) : await fetchFlightTimes(flight, date, input.part);
  const route = sch?.fromCode && sch?.toCode ? null : input.part ? { fromCode: input.part.from, toCode: input.part.to } : await lookupFlightRoute(flight).catch(() => null);
  const fromCode = sch?.fromCode || route?.fromCode;
  const toCode = sch?.toCode || route?.toCode;
  if (!fromCode || !toCode) return { ok: false, reason: t("We don't know {flight} yet. Say where it flies from and to.", { flight }) };
  const known = sch?.day === 'matched' || sch?.day === 'usual';
  const departTime = leaves || (known ? sch?.departTime : null) || undefined;
  const arriveTime = leaves ? lands : lands || (known ? sch?.arriveTime : null) || undefined;
  if (!departTime || !arriveTime) {
    return {
      ok: false,
      needTimes: true,
      // the flight is known, only that day's timetable is not (Oliver, 29 Dec 2026: QF2 in August read as "not flying")
      reason: t("We know {flight}, but not its times for that day yet. Type them from your booking.", { flight: flight.replace(/^([A-Z0-9]{2})(\d)/, '$1 $2') }),
      bare: { mode: 'flight', carrier: flight.replace(/^([A-Z0-9]{2})(\d)/, '$1 $2'), date, fromCode: fromCode.toUpperCase(), toCode: toCode.toUpperCase(), aircraft: sch?.aircraft || undefined },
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
      ...(sch?.day === 'usual' && !leaves && !lands ? { usualTimes: true } : {}),
      aircraft: sch?.aircraft || undefined,
    },
  };
}

/** Puts the flight in its place in the trip: 'add' keeps what was there and makes one journey of them (a connection or a
 * second flight that day), 'replace' swaps it out. */
export async function addFlightToTrip(match: TripMatch, leg: TransportLeg, how: 'add' | 'replace' = match.joins ? 'add' : 'replace'): Promise<void> {
  const meta = await readMeta();
  const cur: TripPlanMeta = meta[match.tripId] || { nightsByHotel: {}, rateByHotel: {}, order: [], legsByPair: {} };
  const next: TripPlanMeta = { ...cur, legsByPair: { ...(cur.legsByPair || {}) } };
  // the journey moves out of its wrong place first (a start date it set by being there goes with it)
  if (match.moveFrom?.kind === 'arrival' && cur.arrivalLeg) {
    if (next.startDate && next.startDate === legFlights(cur.arrivalLeg)[0]?.date) delete next.startDate;
    next.departureLeg = cur.arrivalLeg;
    delete next.arrivalLeg;
  } else if (match.moveFrom?.kind === 'departure' && cur.departureLeg) {
    next.arrivalLeg = cur.departureLeg;
    delete next.departureLeg;
  }
  // the same flight is in one place only: adding it again (into its right place) takes it out of the old one
  const key = flightLegKey(leg);
  const strip = (l?: TransportLeg) => {
    const all = legFlights(l);
    if (!all.some((x) => flightLegKey(x) === key)) return l;
    const rest = all.filter((x) => flightLegKey(x) !== key);
    return rest.length ? chainLegs(rest) : undefined;
  };
  if (match.slot.kind !== 'arrival' && next.arrivalLeg && strip(next.arrivalLeg) !== next.arrivalLeg) {
    if (next.startDate && next.startDate === leg.date && !strip(next.arrivalLeg)) delete next.startDate;
    next.arrivalLeg = strip(next.arrivalLeg);
    if (!next.arrivalLeg) delete next.arrivalLeg;
  }
  if (match.slot.kind !== 'departure' && next.departureLeg) {
    next.departureLeg = strip(next.departureLeg);
    if (!next.departureLeg) delete next.departureLeg;
  }
  for (const [pk, l] of Object.entries(next.legsByPair)) {
    if (match.slot.kind === 'pair' && match.slot.pair === pk) continue;
    const r = strip(l);
    if (r) next.legsByPair[pk] = r;
    else delete next.legsByPair[pk];
  }
  const put = (old?: TransportLeg) => (how === 'add' && old ? chainLegs([old, leg]) : leg);
  if (match.slot.kind === 'arrival') {
    next.arrivalLeg = put(next.arrivalLeg);
    if (!next.startDate && next.arrivalLeg.date) {
      next.startDate = next.arrivalLeg.date;
      next.startFrom = flightLegKey(legFlights(next.arrivalLeg)[0]);
    }
  } else if (match.slot.kind === 'departure') next.departureLeg = put(next.departureLeg);
  else next.legsByPair[match.slot.pair] = put(cur.legsByPair?.[match.slot.pair]);
  meta[match.tripId] = next;
  await writeMeta(meta);
}
