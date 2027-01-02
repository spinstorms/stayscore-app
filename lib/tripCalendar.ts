/**
 * "Add to Calendar" (build 1.3.6, expo-calendar): puts a trip's hotel stays (all-day, check-in to check-out) and its
 * timed flights, trains and boats straight into the phone's calendar, no .ics file. Permission is asked only when
 * the button is tapped; on iPhone (iOS 17+) it's "add only" access, so StayOdds never reads the calendar for this.
 *
 * Tapping again doesn't duplicate: what was added is remembered per trip, unchanged items are skipped and changed ones
 * are updated where the phone lets us (with add-only access iOS can't find the old event, so a changed one is added
 * fresh). Builds without the module (before 1.3.6) get calendarAvailable() false and keep the .ics export.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { airportByCode } from './airports';
import { homeLanding, legTimes } from './homeTime';
import { t } from './i18n';
import { optionalPackage } from './nativeOptional';
import { legFlights, type ScheduledStop, type TransportLeg, type TripPlanMeta } from './tripExport';

type CalPkg = typeof import('expo-calendar');

function cal(): CalPkg | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<CalPkg>(['CalendarNext', 'ExpoCalendar'], () => require('expo-calendar'));
}

export function calendarAvailable(): boolean {
  return cal() != null;
}

const KEY = 'stayodds_calendar_events_v1';
type Stored = Record<string, Record<string, { id: string; sig: string }>>;

type Item = {
  key: string;
  details: {
    title: string;
    startDate: Date;
    endDate: Date;
    allDay: boolean;
    location?: string;
    notes?: string;
    timeZone?: string;
    alarms?: { relativeOffset: number }[];
  };
};

const MODE_NAME: Record<string, string> = { flight: 'Flight', seaplane: 'Seaplane', boat: 'Boat', train: 'Train', transfer: 'Private car' };

function stayItem(st: ScheduledStop): Item | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(st.checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(st.checkOut)) return null;
  const [y1, m1, d1] = st.checkIn.split('-').map(Number);
  const [y2, m2, d2] = st.checkOut.split('-').map(Number);
  // Android all-day events are UTC midnights with an exclusive end; iPhone wants local days (noon on the last day
  // keeps the checkout day inside the event)
  const start = Platform.OS === 'android' ? new Date(Date.UTC(y1, m1 - 1, d1)) : new Date(y1, m1 - 1, d1);
  const end = Platform.OS === 'android' ? new Date(Date.UTC(y2, m2 - 1, d2 + 1)) : new Date(y2, m2 - 1, d2, 12);
  const h = st.hotel;
  const nights = st.nights === 1 ? t('1 night') : t('{n} nights', { n: st.nights });
  return {
    key: `stay:${h.id}:${st.checkIn}`,
    details: {
      title: t('Stay at {name}', { name: h.name }),
      startDate: start,
      endDate: end,
      allDay: true,
      location: [h.name, h.location, h.country].filter(Boolean).join(', '),
      notes: `${nights}. ${t('Added by StayOdds')}`,
      ...(Platform.OS === 'android' ? { timeZone: 'UTC' } : {}),
    },
  };
}

function legItem(key: string, leg: TransportLeg | undefined, homeZone: string): Item | null {
  if (!leg?.date || !leg.departTime) return null;
  const lt = legTimes(leg, homeZone);
  const dep = lt.depart;
  if (!dep) return null;
  const arr = lt.arrive && lt.arrive.getTime() > dep.getTime() ? lt.arrive : new Date(dep.getTime() + 2 * 3600000);
  const mode = leg.mode || 'flight';
  const route = leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : '';
  const name = leg.carrier?.trim() || t(MODE_NAME[mode] || 'Flight');
  const from = airportByCode(leg.fromCode);
  const bits = [
    lt.arriveLocal ? [t('Lands {time}', { time: lt.arriveLocal }), homeLanding(lt) ? t('{time} at home', { time: homeLanding(lt)! }) : ''].filter(Boolean).join(' · ') : '',
    leg.terminal ? `${t('Terminal')} ${leg.terminal}` : '',
    leg.seat ? `${t('Seat')} ${leg.seat}` : '',
    leg.bookingRef ? `${t('Booking reference')} ${leg.bookingRef}` : '',
  ].filter(Boolean);
  return {
    key: `leg:${key}:${leg.date}`,
    details: {
      title: [name, route].filter(Boolean).join(' · '),
      startDate: dep,
      endDate: arr,
      allDay: false,
      location: from ? `${from.name} (${from.code})` : leg.fromCode || undefined,
      notes: [...bits, t('Added by StayOdds')].join('\n'),
      // flights: a nudge three hours before, time to head to the airport
      alarms: mode === 'flight' || mode === 'seaplane' ? [{ relativeOffset: -180 }] : [{ relativeOffset: -60 }],
    },
  };
}

/** Entries added before whose day has changed: the new key, and the old one it takes the place of. The same stay or flight
 *  on another day, oldest first when a hotel is in the trip twice; an entry still in the plan is never taken. */
export function movedKeys(stored: string[], now: string[]): Record<string, string> {
  const what = (k: string) => k.slice(0, k.lastIndexOf(':'));
  const spare = stored.filter((k) => !now.includes(k)).sort();
  const out: Record<string, string> = {};
  for (const k of now) {
    if (stored.includes(k)) continue;
    const i = spare.findIndex((old) => what(old) === what(k));
    if (i >= 0) out[k] = spare.splice(i, 1)[0];
  }
  return out;
}

export type CalendarResult = { status: 'ok' | 'denied' | 'nothing' | 'unavailable' | 'failed'; added: number; updated: number; already: number; /** old entries the phone would not let us change: they may still be in the calendar */ left: number };

/** Adds (or updates) the trip's stays and journeys in the phone's calendar. Asks for permission here, on tap. */
export async function addTripToCalendar(opts: { tripId: string; schedule: ScheduledStop[]; meta: TripPlanMeta; homeZone: string }): Promise<CalendarResult> {
  const out: CalendarResult = { status: 'ok', added: 0, updated: 0, already: 0, left: 0 };
  const C = cal();
  if (!C) return { ...out, status: 'unavailable' };

  const items: Item[] = [];
  // each flight of a journey is its own event (connections too)
  const legItems = (id: string, leg?: TransportLeg) => legFlights(leg).map((f, i) => legItem(i ? `${id}#${i}` : id, f, opts.homeZone)).filter((x): x is Item => !!x);
  items.push(...legItems('arrival', opts.meta.arrivalLeg));
  for (const st of opts.schedule) {
    const s = stayItem(st);
    if (s) items.push(s);
  }
  for (const [pair, leg] of Object.entries(opts.meta.legsByPair || {})) {
    items.push(...legItems(pair, leg));
  }
  items.push(...legItems('departure', opts.meta.departureLeg));
  if (!items.length) return { ...out, status: 'nothing' };

  try {
    const writeOnly = Platform.OS === 'ios';
    let perm = await C.getCalendarPermissions(writeOnly);
    if (!perm.granted) perm = await C.requestCalendarPermissions(writeOnly);
    if (!perm.granted) return { ...out, status: 'denied' };

    let target: InstanceType<CalPkg['ExpoCalendar']> | null = null;
    if (Platform.OS === 'ios') {
      target = C.getDefaultCalendarSync();
    } else {
      const list = await C.getCalendars(C.EntityTypes.EVENT);
      const writable = list.filter((c) => c.allowsModifications && c.isVisible !== false);
      target = writable.find((c) => c.isPrimary) ?? writable[0] ?? null;
    }
    if (!target) return { ...out, status: 'failed' };

    let stored: Stored = {};
    try {
      stored = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Stored;
    } catch {}
    const mine = { ...(stored[opts.tripId] || {}) };

    const moved = movedKeys(Object.keys(mine), items.map((it) => it.key));
    for (const it of items) {
      const sig = JSON.stringify(it.details);
      const was = moved[it.key];
      const prev = mine[was ?? it.key];
      if (prev && !was && prev.sig === sig) {
        out.already++;
        continue;
      }
      if (prev) {
        try {
          const ev = await C.ExpoCalendarEvent.get(prev.id);
          await ev.update(it.details);
          if (was) delete mine[was];
          mine[it.key] = { id: prev.id, sig };
          out.updated++;
          continue;
        } catch {
          // gone, or add-only access: add it again below
        }
      }
      const ev = await target.createEvent(it.details);
      if (prev) out.left++;
      if (was) delete mine[was];
      mine[it.key] = { id: ev.id, sig };
      out.added++;
    }
    stored[opts.tripId] = mine;
    await AsyncStorage.setItem(KEY, JSON.stringify(stored)).catch(() => undefined);
    return out;
  } catch {
    return { ...out, status: out.added || out.updated ? 'ok' : 'failed' };
  }
}
