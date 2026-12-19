/**
 * Your bags: the bags a traveller takes on a trip, kept on the phone only (AsyncStorage, no server, no Supabase).
 *
 * What we can and can't do (checked Dec 2026): Apple gives other apps no way to read where an AirTag or any Find My
 * item is, and Google's Find Hub has no public API. So StayOdds never sees the tag. What it can do:
 * - open Find My (findmy://items) or Find Hub, where the bag's location really is;
 * - keep the bag's "Share Item Location" link (iOS 18.2+: Find My makes a link anyone can open, for airlines; it
 *   lasts 7 days or until the bag is back with you) and share it with the flight number and route. Apple's guide
 *   ("Share location of a lost item"): Find My only offers it once the item is away from the sharing device; next to
 *   you it only offers sharing with a person (Oliver found this 16 Dec), so the link is made when a bag goes missing;
 * - remind the traveller 20 minutes after landing to check the bags made it (a local notification, no server).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, Share } from 'react-native';
import { readTripMeta } from './demoTrip';
import { legTimes } from './homeTime';
import { t } from './i18n';
import { cancelTripAlert, scheduleTripAlert } from './localNotifications';
import { allTripLegs, flightLegKey, type TransportLeg } from './tripExport';

export const TRIP_BAGS_KEY = 'stayodds_trip_bags_v1';
/** the landing reminder already scheduled per trip: { [tripId]: { key, id } } */
const BAG_ALERTS_KEY = 'stayodds_trip_bags_alerts_v1';

export type BagType = 'checked' | 'cabin';
export type BagTracker = 'airtag' | 'google' | 'tile' | 'none';

export interface TripBag {
  id: string;
  /** "Big blue case" */
  name: string;
  type: BagType;
  tracker: BagTracker;
  /** Find My "Share Item Location" link (or Find Hub's), pasted in by the traveller */
  shareLink?: string;
  /** when the link was added: Apple's links stop working after 7 days */
  linkAddedAt?: number;
  addedAt: number;
}

type Store = Record<string, TripBag[]>;

export const BAG_TRACKERS: { key: BagTracker; label: string }[] = [
  { key: 'airtag', label: 'AirTag' },
  { key: 'google', label: 'Google tracker' },
  { key: 'tile', label: 'Tile' },
  { key: 'none', label: 'None' },
];

export const BAG_TYPES: { key: BagType; label: string }[] = [
  { key: 'checked', label: 'Checked' },
  { key: 'cabin', label: 'Cabin' },
];

/** Apple's share links last 7 days */
export const SHARE_LINK_DAYS = 7;

// ---- storage ----

async function readStore(): Promise<Store> {
  try {
    const raw = await AsyncStorage.getItem(TRIP_BAGS_KEY);
    const p = raw ? JSON.parse(raw) : {};
    return p && typeof p === 'object' ? (p as Store) : {};
  } catch {
    return {};
  }
}

async function writeStore(s: Store): Promise<void> {
  try {
    await AsyncStorage.setItem(TRIP_BAGS_KEY, JSON.stringify(s));
  } catch {}
}

const listeners = new Set<() => void>();
function changed() {
  listeners.forEach((l) => l());
}

export async function getTripBags(tripId: string): Promise<TripBag[]> {
  const s = await readStore();
  return Array.isArray(s[tripId]) ? s[tripId] : [];
}

export async function saveTripBag(tripId: string, bag: TripBag): Promise<void> {
  const s = await readStore();
  const list = Array.isArray(s[tripId]) ? s[tripId] : [];
  const i = list.findIndex((b) => b.id === bag.id);
  s[tripId] = i >= 0 ? list.map((b) => (b.id === bag.id ? bag : b)) : [...list, bag];
  await writeStore(s);
  changed();
}

export async function removeTripBag(tripId: string, bagId: string): Promise<void> {
  const s = await readStore();
  s[tripId] = (s[tripId] || []).filter((b) => b.id !== bagId);
  if (!s[tripId].length) delete s[tripId];
  await writeStore(s);
  changed();
}

export function newBagId(): string {
  return `bag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** The trip's bags, kept in step across every screen showing them. */
export function useTripBags(tripId: string | undefined) {
  const [bags, setBags] = useState<TripBag[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    const load = () => {
      void (tripId ? getTripBags(tripId) : Promise.resolve<TripBag[]>([])).then((b) => {
        if (!live) return;
        setBags(b);
        setLoaded(true);
      });
    };
    load();
    listeners.add(load);
    return () => {
      live = false;
      listeners.delete(load);
    };
  }, [tripId, tick]);
  return { bags, loaded, reload };
}

// ---- links ----

/** A pasted share link, tidied: the first https link in the text (people paste "Here's my bag: https://..."). */
export function cleanShareLink(raw: string): string | null {
  const m = String(raw || '').match(/https:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;]+$/, '') : null;
}

/** Looks like an Apple Find My item link (any https link is still accepted). */
export function isAppleShareLink(url: string): boolean {
  return /^https:\/\/([a-z0-9-]+\.)*icloud\.com\//i.test(url);
}

/** Whole days left on an Apple share link (they last 7 days); null when we don't know when it was made. */
export function linkDaysLeft(bag: TripBag, now = Date.now()): number | null {
  if (!bag.shareLink || !bag.linkAddedAt) return null;
  return Math.max(0, Math.ceil((bag.linkAddedAt + SHARE_LINK_DAYS * 86400000 - now) / 86400000));
}

// ---- the trip's flights ----

export type BagFlight = { leg: TransportLeg; fromCode?: string; toCode?: string };

export type NextBagFlight = {
  leg: TransportLeg;
  fromCode?: string;
  toCode?: string;
  depart?: Date;
  arrive?: Date;
  arrivePlace?: string;
  /** "10:40", landing in the arrival airport's own time */
  arriveLocal?: string;
  /** "BA 800 · LHR → KEF" */
  label: string;
};

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Every flight in a trip plan, in trip order (getting there, between stops, going home). */
export function flightsOfMeta(meta: {
  arrivalLeg?: TransportLeg;
  departureLeg?: TransportLeg;
  legsByPair?: Record<string, TransportLeg>;
} | null | undefined): BagFlight[] {
  if (!meta) return [];
  const legs = allTripLegs(meta).filter(
    (l): l is TransportLeg => !!l && (l.mode === 'flight' || l.mode === 'seaplane')
  );
  return legs.map((leg) => ({ leg, fromCode: leg.fromCode, toCode: leg.toCode }));
}

/** A trip's flights straight from the saved plan (for screens outside the planner). */
export async function loadTripFlights(tripId: string): Promise<BagFlight[]> {
  try {
    const all = readTripMeta(await AsyncStorage.getItem('stayodds_trip_plan_meta_v2'));
    return flightsOfMeta(all[tripId]);
  } catch {
    return [];
  }
}

type Timed = { f: BagFlight; lt: ReturnType<typeof legTimes> };
const fromOf = (x: Timed) => (x.f.fromCode || x.f.leg.fromCode || '').toUpperCase();
const toOf = (x: Timed) => (x.f.toCode || x.f.leg.toCode || '').toUpperCase();
const depOf = (x: Timed) => x.lt.depart?.getTime() ?? Date.parse(`${x.f.leg.date || '9999-12-31'}T12:00:00`);
const arrOf = (x: Timed) => x.lt.arrive?.getTime() ?? depOf(x) + 3 * 3600000;
/** b is a connection after a: it leaves from where a lands, within a day */
const connects = (a: Timed, b: Timed) => !!toOf(a) && toOf(a) === fromOf(b) && depOf(b) >= arrOf(a) - 3600000 && depOf(b) - arrOf(a) < 24 * 3600000;

function asNext(x: Timed): NextBagFlight {
  const from = x.f.fromCode || x.f.leg.fromCode || '';
  const to = x.f.toCode || x.f.leg.toCode || '';
  const route = from && to ? `${from} → ${to}` : from || to;
  const label = [x.f.leg.carrier?.trim(), route].filter(Boolean).join(' · ');
  return { leg: x.f.leg, fromCode: from, toCode: to, depart: x.lt.depart, arrive: x.lt.arrive, arrivePlace: x.lt.arrivePlace, arriveLocal: x.lt.arriveHHMM, label };
}

function timedFlights(flights: BagFlight[], homeZone: string): Timed[] {
  return flights
    .map((f) => ({ f, lt: legTimes({ ...f.leg, fromCode: f.fromCode || f.leg.fromCode, toCode: f.toCode || f.leg.toCode }, homeZone) }))
    .sort((a, b) => depOf(a) - depOf(b));
}

/** index of the flight the bags are on now (see nextBagFlight), or -1 */
function currentIndex(timed: Timed[], now: number): number {
  return timed.findIndex((x, i) => {
    const keep = x.lt.arrive ? x.lt.arrive.getTime() + 6 * 3600000 > now : x.lt.depart ? x.lt.depart.getTime() + 3 * 3600000 > now : x.f.leg.date ? x.f.leg.date >= isoDay(new Date(now)) : false;
    if (!keep) return false;
    // landed at a connection: the bags go on with the next flight (Oliver 19 Dec in Warsaw: LO 1285 to Heathrow was
    // missing while the card still showed the landed LO 492)
    const next = timed[i + 1];
    if (x.lt.arrive && x.lt.arrive.getTime() <= now && next && connects(x, next)) return false;
    return true;
  });
}

/**
 * The flight the bags are on: the one in the air or still to land (kept until 6 hours after landing, so the
 * "Landed?" line stays while you wait at the belt, unless it was a connection), else the next one to leave.
 */
export function nextBagFlight(flights: BagFlight[], homeZone: string, now = Date.now()): NextBagFlight | null {
  const timed = timedFlights(flights, homeZone);
  const i = currentIndex(timed, now);
  return i < 0 ? null : asNext(timed[i]);
}

/** Every flight of the journey the bags are on, connections included, in order (TOS → WAW, then WAW → LHR). */
export function bagJourney(flights: BagFlight[], homeZone: string, now = Date.now()): NextBagFlight[] {
  const timed = timedFlights(flights, homeZone);
  const i = currentIndex(timed, now);
  if (i < 0) return [];
  let lo = i;
  let hi = i;
  while (lo > 0 && connects(timed[lo - 1], timed[lo])) lo--;
  while (hi < timed.length - 1 && connects(timed[hi], timed[hi + 1])) hi++;
  return timed.slice(lo, hi + 1).map(asNext);
}

/** Landing day: the flight lands today (phone's clock) or landed in the last 6 hours. */
export function isLandingDay(f: NextBagFlight | null, now = Date.now()): boolean {
  if (!f) return false;
  if (f.arrive) {
    const a = f.arrive.getTime();
    return isoDay(f.arrive) === isoDay(new Date(now)) || (now >= a && now - a < 6 * 3600000);
  }
  return !!f.leg.date && f.leg.date === isoDay(new Date(now));
}

/** Has it landed (by the timetable)? */
export function hasLanded(f: NextBagFlight | null, now = Date.now()): boolean {
  return !!f?.arrive && now >= f.arrive.getTime();
}

// ---- opening Find My / Find Hub ----

/** The finder app for this phone: Find My on Apple devices, Find Hub on Android. */
export function finderName(): string {
  return Platform.OS === 'android' ? 'Find Hub' : 'Find My';
}

async function tryOpen(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens Find My (Items tab) on iPhone/iPad, or Google's Find Hub on Android. iOS only answers canOpenURL for schemes
 * listed in LSApplicationQueriesSchemes (findmy isn't, yet), so a "no" there isn't trusted: we still try to open it,
 * and fall back to the web version if nothing opens.
 */
export async function openFinder(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    for (const url of ['findmy://items', 'findmy://']) {
      let can = true;
      try {
        can = await Linking.canOpenURL(url);
      } catch {}
      if (can && (await tryOpen(url))) return true;
    }
    // not listed in LSApplicationQueriesSchemes: canOpenURL said no without knowing, so try anyway
    if (await tryOpen('findmy://items')) return true;
    return tryOpen('https://www.icloud.com/find');
  }
  if (Platform.OS === 'android') {
    // Play Store's launch link opens an installed app by its package (Find Hub, formerly Find My Device)
    if (await tryOpen('market://launch?id=com.google.android.apps.adm')) return true;
    return tryOpen('https://www.google.com/android/find');
  }
  return tryOpen('https://www.icloud.com/find');
}

// ---- sharing with the airline ----

/** The message for the airline's baggage desk: the bag, the link and the flight. */
export function airlineShareText(bags: TripBag[], flight: NextBagFlight | null): string {
  const withLink = bags.filter((b) => b.shareLink);
  const lines: string[] = [];
  const flightBits = flight
    ? [flight.leg.carrier?.trim(), flight.fromCode && flight.toCode ? `${flight.fromCode} to ${flight.toCode}` : null, flight.leg.date]
        .filter(Boolean)
        .join(', ')
    : '';
  lines.push(flightBits ? t('My bag location for flight {f}.', { f: flightBits }) : t('My bag location.'));
  for (const b of withLink) {
    lines.push('');
    lines.push(`${b.name} (${b.type === 'cabin' ? t('cabin bag') : t('checked bag')})`);
    lines.push(b.shareLink as string);
  }
  if (flight?.leg.bookingRef) {
    lines.push('');
    lines.push(`${t('Booking reference')}: ${flight.leg.bookingRef}`);
  }
  return lines.join('\n');
}

/** Opens the share sheet with the bag links plus the flight number and route. */
export async function shareWithAirline(bags: TripBag[], flight: NextBagFlight | null): Promise<void> {
  const message = airlineShareText(bags, flight);
  try {
    await Share.share({ message, title: t('Bag location') });
  } catch {}
}

// ---- the landing reminder ----

type AlertStore = Record<string, { key: string; id: string }>;

/**
 * One local reminder per trip, 20 minutes after the bags' flight lands: "Check your bags made it". Re-run whenever
 * the bags or the flight change: it replaces the old one when the landing time moves, and cancels it when the trip
 * has no bags left or no flight to land. Needs the expo-notifications build (1.3.6+); older builds skip it quietly.
 */
export async function syncBagReminder(tripId: string, bags: TripBag[], flight: NextBagFlight | null): Promise<void> {
  let store: AlertStore = {};
  try {
    const raw = await AsyncStorage.getItem(BAG_ALERTS_KEY);
    store = raw ? (JSON.parse(raw) as AlertStore) : {};
  } catch {}
  const at = flight?.arrive ? new Date(flight.arrive.getTime() + 20 * 60000) : null;
  const want = bags.length && at && at.getTime() > Date.now() && flight ? `${flightLegKey(flight.leg)}@${at.getTime()}` : null;
  const had = store[tripId];
  if (had?.key === want) return;
  if (had) {
    await cancelTripAlert(had.id);
    delete store[tripId];
  }
  if (want && at) {
    const name = finderName();
    const title = t('Check your bags made it');
    const body =
      bags.length === 1
        ? t('Open {app} to see where {bag} is.', { app: name, bag: bags[0].name })
        : t('Open {app} to see where your {n} bags are.', { app: name, n: bags.length });
    const id = await scheduleTripAlert(at, title, body, `stayodds://trip-bags?tripId=${encodeURIComponent(tripId)}`);
    if (id) store[tripId] = { key: want, id };
  }
  try {
    await AsyncStorage.setItem(BAG_ALERTS_KEY, JSON.stringify(store));
  } catch {}
}
