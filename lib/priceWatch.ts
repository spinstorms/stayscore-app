import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { userCurrency } from './deviceCurrency';
import type { TripCollection } from './store';
import { baseHotelId, fetchLiveStopRate, getCurrencySymbol, type TripCurrencyCode } from './tripExport';
import type { Hotel } from './types';

/**
 * Price-drop alerts. The user turns an alert on from a hotel's live price (their dates, their currency).
 * StayOdds then re-checks only those hotels, at most once every 12 hours each, when the app opens; no checks run
 * for anything the user didn't ask for. When the all-in price for the same dates falls by 5% (and at least 10 in
 * the currency) below the lowest price we've told them about, it shows on Home and, on builds with the native
 * notifier (1.3.0+), as a notification.
 */
export interface PriceWatch {
  hotelId: string;
  hotelName: string;
  nuiteeId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  currency: TripCurrencyCode;
  /** price when the alert was turned on */
  startTotal: number;
  /** lowest price we've shown / notified */
  lowTotal: number;
  /** latest price seen */
  lastTotal: number;
  lastChecked: number;
  /** set when a new low is found; cleared when the user has seen it */
  dropFrom?: number;
  dropAt?: number;
  /** a stay the user booked, watched automatically from what they paid (startTotal = price paid) */
  booked?: boolean;
  tripId?: string;
  /** free cancellation on the booking until this day (YYYY-MM-DD), when known */
  freeCancelUntil?: string;
}

const KEY = 'stayodds_price_watch_v1';
const CHECK_EVERY_MS = 12 * 60 * 60 * 1000;
const MIN_DROP_PCT = 0.05;
const MIN_DROP_ABS = 10;
const MAX_WATCHES = 20;

let watches: PriceWatch[] | null = null;
const listeners = new Set<(w: PriceWatch[]) => void>();

const today = () => new Date().toISOString().slice(0, 10);

async function load(): Promise<PriceWatch[]> {
  if (watches) return watches;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    watches = raw ? (JSON.parse(raw) as PriceWatch[]) : [];
  } catch {
    watches = [];
  }
  // drop alerts for stays that have started
  watches = watches.filter((w) => w.checkIn >= today());
  // alerts set before the background check existed reach it on the first open of a 1.3.4+ build
  mirrorToNative(watches);
  return watches;
}

type NativePrice = { setPriceWatches?: (json: string) => unknown; priceWatchLows?: () => string };
function nativePrice(): NativePrice | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('StayOddsWidgetBridge') as NativePrice | null;
  } catch {
    return null;
  }
}

/** N98 (1.3.4+): the phone checks these about once a day in the background, with the app closed. */
function mirrorToNative(list: PriceWatch[]) {
  const b = nativePrice();
  if (typeof b?.setPriceWatches !== 'function') return;
  try {
    b.setPriceWatches(
      JSON.stringify(
        list.map((w) => ({ key: watchKey(w), hotelId: w.hotelId, hotelName: w.hotelName, nuiteeId: w.nuiteeId, checkIn: w.checkIn, checkOut: w.checkOut, adults: w.adults, currency: w.currency, lowTotal: w.lowTotal }))
      )
    );
  } catch {
    // older build
  }
}

/** Drops the background check already announced, so the app doesn't announce them again. */
function nativeLows(): Record<string, number> {
  const b = nativePrice();
  if (typeof b?.priceWatchLows !== 'function') return {};
  try {
    return JSON.parse(b.priceWatchLows() || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

async function save(next: PriceWatch[]) {
  watches = next;
  mirrorToNative(next);
  listeners.forEach((fn) => fn(next));
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export const watchKey = (w: Pick<PriceWatch, 'hotelId' | 'checkIn' | 'checkOut'>) => `${w.hotelId}|${w.checkIn}|${w.checkOut}`;

export async function addPriceWatch(w: Omit<PriceWatch, 'lowTotal' | 'lastTotal' | 'lastChecked'>): Promise<void> {
  // turning an alert on by hand (or saving what you paid) undoes "stop watching" for that stay
  await setOff(watchKey(w), false);
  const list = (await load()).filter((x) => watchKey(x) !== watchKey(w));
  list.unshift({ ...w, lowTotal: w.startTotal, lastTotal: w.startTotal, lastChecked: Date.now() });
  await save(list.slice(0, MAX_WATCHES));
}

export async function removePriceWatch(key: string): Promise<void> {
  await save((await load()).filter((x) => watchKey(x) !== key));
}

/** The user has seen the drop (Home card tapped / hotel opened). */
export async function markDropSeen(key: string): Promise<void> {
  await save((await load()).map((x) => (watchKey(x) === key ? { ...x, dropFrom: undefined, dropAt: undefined } : x)));
}

type Notifier = (title: string, body: string, url: string) => Promise<unknown>;
function nativeNotifier(): Notifier | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    const b = requireOptionalNativeModule('StayOddsWidgetBridge') as { notifyNow?: Notifier } | null;
    return typeof b?.notifyNow === 'function' ? (b.notifyNow as Notifier) : null;
  } catch {
    return null;
  }
}

let running = false;
let rerun = false;
/** Re-check due alerts (max once / 12 h each). Returns the alerts with a new drop. */
export async function checkPriceWatches(force = false): Promise<PriceWatch[]> {
  if (running) {
    // a booked stay was added while a check ran: look at it once this one finishes
    rerun = true;
    return [];
  }
  running = true;
  const found: PriceWatch[] = [];
  try {
    const list = await load();
    const lows = nativeLows();
    // a drop the background check already announced counts as shown (lowTotal), so it isn't announced twice
    const next = list.map((w) => {
      const n = lows[watchKey(w)];
      return typeof n === 'number' && n < w.lowTotal ? { ...w, lowTotal: n, lastTotal: n, dropFrom: w.dropFrom ?? w.lowTotal, dropAt: w.dropAt ?? Date.now() } : w;
    });
    for (let i = 0; i < next.length; i++) {
      const w = next[i];
      if (!force && Date.now() - w.lastChecked < CHECK_EVERY_MS) continue;
      const r = await fetchLiveStopRate(w.nuiteeId, w.checkIn, w.checkOut, w.currency, w.adults, true);
      const upd: PriceWatch = { ...w, lastChecked: Date.now() };
      if (r?.total) {
        upd.lastTotal = r.total;
        if (r.total <= w.lowTotal * (1 - MIN_DROP_PCT) && w.lowTotal - r.total >= MIN_DROP_ABS) {
          upd.dropFrom = w.lowTotal;
          upd.dropAt = Date.now();
          upd.lowTotal = r.total;
          found.push(upd);
        }
      }
      next[i] = upd;
    }
    await save(next);
    const notify = nativeNotifier();
    if (notify) {
      for (const w of found) {
        const sym = w.currency === 'GBP' ? '£' : w.currency === 'EUR' ? '€' : w.currency === 'USD' ? '$' : `${w.currency} `;
        const oldP = `${sym}${w.dropFrom?.toLocaleString('en-GB')}`;
        const newP = `${sym}${w.lastTotal.toLocaleString('en-GB')}`;
        const plain = `${oldP} → ${newP} for your dates.`;
        // on-device AI (N72) words it, using the real prices; falls back to the plain line
        let body = plain;
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { priceDropLine } = require('./onDeviceAI') as typeof import('./onDeviceAI');
          body = await priceDropLine(w.hotelName, oldP, newP, `${w.checkIn} to ${w.checkOut}`, plain);
        } catch {}
        if (w.booked) {
          // "Capella Bangkok is £180 less than you paid" + the cancellation deadline, when it's known
          const head = bookedDropLine(w);
          await notify(head.title, head.body || plain, `stayodds://hotel/${w.hotelId}`).catch(() => null);
          continue;
        }
        await notify(
          `Price drop: ${w.hotelName}`,
          body,
          `stayodds://hotel/${w.hotelId}`
        ).catch(() => null);
      }
    }
  } finally {
    running = false;
  }
  if (rerun) {
    rerun = false;
    void checkPriceWatches();
  }
  return found;
}

/** Live list of alerts; checks due ones when the app opens or comes back to the front. */
export function usePriceWatches(): PriceWatch[] {
  const [w, setW] = useState<PriceWatch[]>(() => watches ?? []);
  useEffect(() => {
    listeners.add(setW);
    load().then((x) => {
      setW([...x]);
      checkPriceWatches();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') checkPriceWatches();
    });
    return () => {
      listeners.delete(setW);
      sub.remove();
    };
  }, []);
  return w;
}

// ---------------------------------------------------------------- booked stays, watched automatically

/**
 * Stays the user has booked are watched without being asked, measured from what they paid: a stay counts as booked
 * when "What I paid" is filled in for it in the Trip Planner (stayodds_paid_v1, `<tripId>:<stopId>`). A booking
 * imported without a price has nothing to compare with, so it isn't watched. Same limits as every alert: checked at
 * most every 12 hours, 5% and at least 10 lower, 20 alerts at most (booked stays never push out one the user set).
 * "Stop watching" on a stay is remembered (stayodds_price_watch_off_v1) and respected until the user turns it on again.
 * The free-cancellation day is read from the trip plan's `freeCancelUntil[stopId]` when a booking recorded one.
 */
const PAID_KEY = 'stayodds_paid_v1';
const META_KEY = 'stayodds_trip_plan_meta_v2';
const OFF_KEY = 'stayodds_price_watch_off_v1';

let offKeys: Set<string> | null = null;
async function loadOff(): Promise<Set<string>> {
  if (offKeys) return offKeys;
  try {
    offKeys = new Set(JSON.parse((await AsyncStorage.getItem(OFF_KEY)) || '[]') as string[]);
  } catch {
    offKeys = new Set();
  }
  return offKeys;
}
async function setOff(key: string, off: boolean) {
  const s = await loadOff();
  if (off === s.has(key)) return;
  if (off) s.add(key);
  else s.delete(key);
  await AsyncStorage.setItem(OFF_KEY, JSON.stringify([...s])).catch(() => undefined);
}

/** A booked stay StayOdds can watch, with whether the user switched the watch off. */
export interface BookedStay {
  key: string;
  tripId: string;
  hotelId: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  paid: number;
  currency: TripCurrencyCode;
  freeCancelUntil?: string;
  off: boolean;
}

let booked: BookedStay[] = [];
const bookedListeners = new Set<(b: BookedStay[]) => void>();
let lastInputs: { trips: TripCollection[]; hotels: Hotel[] } | null = null;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Fri 15 Jan" */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Free cancellation still open (the deadline is today or later). */
export function cancelStillOpen(w: Pick<PriceWatch, 'freeCancelUntil'>): boolean {
  return Boolean(w.freeCancelUntil && /^\d{4}-\d{2}-\d{2}$/.test(w.freeCancelUntil) && w.freeCancelUntil >= localToday());
}

/** For a booked stay that got cheaper: "Capella Bangkok is £180 less than you paid." and "Free cancellation until Fri 15 Jan" */
export function bookedDropLine(w: PriceWatch): { title: string; body: string; saved: number } {
  const saved = Math.max(0, w.startTotal - w.lastTotal);
  const title = `${w.hotelName} is ${getCurrencySymbol(w.currency)}${saved.toLocaleString('en-GB')} less than you paid`;
  const body = cancelStillOpen(w) ? `Free cancellation until ${dayLabel(w.freeCancelUntil!)}` : '';
  return { title, body, saved };
}

/**
 * Brings the automatic watches in line with the trips: adds one for each booked stay with a price paid (checked on
 * the next run), marks the ones "What I paid" already made as booked, and drops booked watches whose stay changed.
 */
export async function syncBookedWatches(trips: TripCollection[], hotels: Hotel[]): Promise<void> {
  if (!hotels.length) return;
  lastInputs = { trips, hotels };
  let paid: Record<string, number> = {};
  let meta: Record<string, any> = {};
  try {
    paid = JSON.parse((await AsyncStorage.getItem(PAID_KEY)) || '{}');
    meta = JSON.parse((await AsyncStorage.getItem(META_KEY)) || '{}');
  } catch {
    return;
  }
  // lazy, so the packing module (and its weather code) is only loaded where it's used
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { tripStartDate, tripStopDates } = require('./packing') as typeof import('./packing');
  const currency = await userCurrency();
  const off = await loadOff();
  const today = localToday();
  const found: BookedStay[] = [];
  for (const trip of trips) {
    const m = meta[trip.id];
    const start = tripStartDate(m);
    if (!start) continue;
    for (const s of tripStopDates(trip, m, hotels, start)) {
      const v = paid[`${trip.id}:${s.stopId}`];
      if (typeof v !== 'number' || !(v > 0) || s.checkIn < today || !s.hotel.nuiteeHotelId) continue;
      const hotelId = baseHotelId(s.stopId);
      const key = watchKey({ hotelId, checkIn: s.checkIn, checkOut: s.checkOut });
      const fc = m?.freeCancelUntil?.[s.stopId];
      found.push({
        key,
        tripId: trip.id,
        hotelId,
        hotelName: s.hotel.name,
        checkIn: s.checkIn,
        checkOut: s.checkOut,
        paid: Math.round(v),
        currency,
        freeCancelUntil: typeof fc === 'string' ? fc.slice(0, 10) : undefined,
        off: off.has(key),
      });
    }
  }
  booked = found;
  bookedListeners.forEach((fn) => fn(found));

  const list = await load();
  const want = new Map(found.filter((b) => !b.off).map((b) => [b.key, b]));
  let changed = false;
  let added = false;
  // booked watches whose stay moved, lost its price or was switched off
  let next = list.filter((w) => {
    if (!w.booked) return true;
    const keep = want.has(watchKey(w));
    if (!keep) changed = true;
    return keep;
  });
  next = next.map((w) => {
    const b = want.get(watchKey(w));
    if (!b) return w;
    want.delete(b.key);
    const firstTime = !w.booked;
    if (!firstTime && w.tripId === b.tripId && w.freeCancelUntil === b.freeCancelUntil && w.startTotal === b.paid) return w;
    changed = true;
    // a watch "What I paid" turned on: from now on it's a booked stay; first time round, check it on the next run
    return {
      ...w,
      booked: true,
      tripId: b.tripId,
      freeCancelUntil: b.freeCancelUntil,
      startTotal: b.paid,
      lowTotal: w.startTotal === b.paid ? w.lowTotal : b.paid,
      lastChecked: firstTime && w.lastTotal === w.startTotal ? 0 : w.lastChecked,
    };
  });
  for (const b of want.values()) {
    if (next.length >= MAX_WATCHES) break;
    const h = hotels.find((x) => x.id === b.hotelId);
    if (!h?.nuiteeHotelId) continue;
    next.push({
      hotelId: b.hotelId,
      hotelName: b.hotelName,
      nuiteeId: h.nuiteeHotelId,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      adults: 2,
      currency: b.currency,
      startTotal: b.paid,
      lowTotal: b.paid,
      lastTotal: b.paid,
      lastChecked: 0,
      booked: true,
      tripId: b.tripId,
      freeCancelUntil: b.freeCancelUntil,
    });
    changed = added = true;
  }
  if (changed) await save(next);
  if (added) void checkPriceWatches();
}

/** Switch the automatic watch for a booked stay off (or back on). */
export async function setBookedWatch(key: string, on: boolean): Promise<void> {
  await setOff(key, !on);
  if (!on) await removePriceWatch(key);
  booked = booked.map((b) => (b.key === key ? { ...b, off: !on } : b));
  bookedListeners.forEach((fn) => fn(booked));
  if (on && lastInputs) await syncBookedWatches(lastInputs.trips, lastInputs.hotels);
}

/** The booked stays StayOdds can watch (on and off), kept up to date by syncBookedWatches. */
export function useBookedStays(): BookedStay[] {
  const [b, setB] = useState<BookedStay[]>(booked);
  useEffect(() => {
    bookedListeners.add(setB);
    setB(booked);
    return () => {
      bookedListeners.delete(setB);
    };
  }, []);
  return b;
}
