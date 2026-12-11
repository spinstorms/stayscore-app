import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { fetchLiveStopRate, type TripCurrencyCode } from './tripExport';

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
/** Re-check due alerts (max once / 12 h each). Returns the alerts with a new drop. */
export async function checkPriceWatches(force = false): Promise<PriceWatch[]> {
  if (running) return [];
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
