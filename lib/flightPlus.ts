/**
 * Selling live flight tracking (Oliver, 25 Dec 2026: "make it possible to put flight tracking behind a paywall once
 * downloads grow"). SWITCHED OFF: everybody has live flights free.
 *
 * To switch it on: make the subscription in App Store Connect and Play Console, then set flightPlus.on to true and list
 * the product ids in data/app-flags.json on the website. No app update is needed (1.7.0 and later).
 *
 * It only ever locks when all of this is true: the website says on, this build can sell (1.7.0+), the store really has
 * something to buy, the store answered that this person hasn't bought it, and this month's free flights are used up (a flight
 * somebody shared with them is always free, plusKnown in flightPlusRules.ts). Any
 * doubt (no signal, store down, old build) leaves flight tracking open.
 *
 * The server checks too: it asks Apple or Google about the purchase and gives this phone a pass for live lookups
 * (flightPass below; supabase/functions/flight-plus in the website repo). Without a pass live lookups still work, but
 * only from the free share of the month's lookups, so paying people never run out because of free use.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { nativeVersion } from './nativeVersion';
import { BRAND } from './brand';
import { plusKnown, plusLocked, plusMonth, readPass, readPlusFlags, type PlusFlags, type PlusPass, type PlusProduct } from './flightPlusRules';

export type { PlusProduct } from './flightPlusRules';

type NativePurchases = {
  products(ids: string[]): Promise<PlusProduct[]>;
  buy(id: string): Promise<'bought' | 'cancelled' | 'pending' | 'failed'>;
  active(): Promise<string[]>;
  proofs?(): Promise<string[]>;
  restore(): Promise<boolean>;
  manage(): Promise<void>;
  addListener?(name: 'onPurchasesChanged', cb: () => void): { remove(): void };
};

const native = Platform.OS === 'web' ? null : requireOptionalNativeModule<NativePurchases>('StayOddsPurchases');
const FLAGS_URL = 'https://stayodds.com/data/app-flags.json';
const FLAGS_KEY = 'stayodds.appFlags.v1';
const OWNED_KEY = 'stayodds.flightPlusOwned.v1';
const USED_KEY = 'stayodds.flightPlusUsed.v1';
const PASS_KEY = 'stayodds.flightPlusPass.v1';
const PASS_URL = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/flight-plus';
const HOUR = 3600_000;

export type PlusState = { on: boolean; owned: boolean; products: PlusProduct[]; freeFlights: number; used: string[]; iconPreview: boolean };
const OPEN: PlusState = { on: false, owned: false, products: [], freeFlights: 0, used: [], iconPreview: false };

let state: PlusState = OPEN;
let checkedAt = 0;
let checking: Promise<PlusState> | null = null;
const listeners = new Set<() => void>();
const set = (next: PlusState) => {
  state = next;
  listeners.forEach((l) => l());
};

/** a plane's messaging Wi-Fi leaves ordinary requests hanging for a minute: give up soon, the saved answer will do */
async function quick(url: string, init: RequestInit, ms: number): Promise<{ ok: boolean; text: string }> {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: c.signal });
    return { ok: r.ok, text: await r.text() };
  } finally {
    clearTimeout(timer);
  }
}

async function flags(): Promise<PlusFlags> {
  try {
    const r = await quick(FLAGS_URL, { cache: 'no-cache' } as RequestInit, 3000);
    if (r.ok) {
      const text = r.text;
      const read = readPlusFlags(JSON.parse(text), Platform.OS);
      await AsyncStorage.setItem(FLAGS_KEY, text).catch(() => undefined);
      return read;
    }
  } catch {}
  try {
    return readPlusFlags(JSON.parse((await AsyncStorage.getItem(FLAGS_KEY)) || 'null'), Platform.OS);
  } catch {
    return readPlusFlags(null, Platform.OS);
  }
}

let subscribed = false;
async function check(): Promise<PlusState> {
  if (!native) return OPEN;
  const f = await flags();
  // off: the store is never contacted
  const iconPreview = f.iconPreview.includes(nativeVersion());
  if (!f.on || !f.ids.length) return { ...OPEN, iconPreview };
  if (!subscribed && native.addListener) {
    subscribed = true;
    native.addListener('onPurchasesChanged', () => void refreshFlightPlus(true));
  }
  const [products, mine, was, used] = await Promise.all([
    native.products(f.ids).catch(() => [] as PlusProduct[]),
    native.active().catch(() => null),
    AsyncStorage.getItem(OWNED_KEY).catch(() => null),
    AsyncStorage.getItem(USED_KEY).catch(() => null),
  ]);
  // the store didn't answer: no lock, whatever the last answer was
  if (!mine) return { ...OPEN, iconPreview, owned: was === '1' };
  const owned = mine.some((id) => f.ids.includes(id));
  if ((was === '1') !== owned) await AsyncStorage.setItem(OWNED_KEY, owned ? '1' : '0').catch(() => undefined);
  let list: string[] = [];
  try {
    list = JSON.parse(used || '[]');
  } catch {}
  return { on: true, owned, products, freeFlights: f.freeFlights, used: Array.isArray(list) ? list : [], iconPreview };
}

export async function refreshFlightPlus(force = false): Promise<PlusState> {
  if (!force && Date.now() - checkedAt < 6 * HOUR) return state;
  if (checking) return checking;
  checking = check()
    .catch(() => OPEN)
    .then((s) => {
      checkedAt = Date.now();
      set(s);
      return s;
    })
    .finally(() => {
      checking = null;
    });
  return checking;
}

/** Is live tracking being sold? Free for everybody while this is false */
export const onSale = async (): Promise<boolean> => !!native && (await refreshFlightPlus()).on;

/** May this flight have live times? Counts it as one of the free ones when there are some. `key` is "BA117|2026-12-27". */
export async function liveFlightAllowed(key: string): Promise<boolean> {
  if (!native) return true;
  const s = await refreshFlightPlus();
  if (plusLocked(s, key)) return false;
  if (s.on && !s.owned && s.products.length && !plusKnown(s.used, key)) {
    const used = [...s.used, `${key}@${plusMonth()}`].slice(-200);
    set({ ...s, used });
    await AsyncStorage.setItem(USED_KEY, JSON.stringify(used)).catch(() => undefined);
  }
  return true;
}

/** A flight somebody shared is free to follow and never counts. Remembered even while nothing is sold. */
export async function sharedFlightFree(key: string | null): Promise<void> {
  if (!native || !key) return;
  try {
    const was = JSON.parse((await AsyncStorage.getItem(USED_KEY)) || '[]');
    const list: string[] = Array.isArray(was) ? was : [];
    if (plusKnown(list, key)) return;
    const used = [...list, `${key}@shared`].slice(-200);
    await AsyncStorage.setItem(USED_KEY, JSON.stringify(used));
    if (state.on) set({ ...state, used });
  } catch {}
}

let pass: PlusPass | null | undefined;
let passing: Promise<string | null> | null = null;
let passTriedAt = 0;

/** This phone's pass for live lookups, or null. Only asked for when something was bought; renewed a day before it ends. */
export async function flightPass(): Promise<string | null> {
  if (!native?.proofs || !(await refreshFlightPlus()).owned) return null;
  if (pass === undefined) pass = readPass(await AsyncStorage.getItem(PASS_KEY).catch(() => null));
  const now = Date.now();
  if (pass && pass.until - now > 24 * HOUR) return pass.pass;
  const still = pass && pass.until > now ? pass.pass : null;
  // the server not answering is asked again after ten minutes, not on every lookup
  if (now - passTriedAt < HOUR / 6) return still;
  passing ??= (async () => {
    passTriedAt = Date.now();
    try {
      const proofs = await native.proofs!();
      if (!proofs.length) return still;
      const r = await quick(PASS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` },
        body: JSON.stringify({ platform: Platform.OS, proofs }),
      }, 8000);
      const next = r.ok ? readPass(r.text) : null;
      if (!next) return still;
      pass = next;
      await AsyncStorage.setItem(PASS_KEY, JSON.stringify(next)).catch(() => undefined);
      return next.pass;
    } catch {
      return still;
    }
  })().finally(() => {
    passing = null;
  });
  return passing;
}

/** For the Lock Screen card our server keeps up to date: a locked flight says so, a paid one brings its pass. */
export async function cardPlus(key: string | null): Promise<{ noLive?: true; plusPass?: string }> {
  if (!native || !key) return {};
  const s = await refreshFlightPlus();
  if (plusLocked(s, key)) return { noLive: true };
  const p = await flightPass();
  return p ? { plusPass: p } : {};
}

export function useFlightPlus(key?: string | null) {
  const [s, setS] = useState(state);
  useEffect(() => {
    const l = () => setS(state);
    listeners.add(l);
    void refreshFlightPlus().then(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return { ...s, locked: !!key && plusLocked(s, key) };
}

/** just paid or restored: get the pass, then live times start on open screens and on a Lock Screen card already running */
async function unlocked(): Promise<boolean> {
  passTriedAt = 0;
  if (!(await refreshFlightPlus(true)).owned) return false;
  void flightPass()
    .then(() => {
      (require('./flightStatus') as typeof import('./flightStatus')).lookAgain();
      return (require('./widgetSync') as typeof import('./widgetSync')).registerRunningCard();
    })
    .catch(() => undefined);
  return true;
}

export async function buyFlightPlus(id: string) {
  if (!native) return 'failed' as const;
  const r = await native.buy(id).catch(() => 'failed' as const);
  if (r === 'bought') {
    await unlocked();
  }
  return r;
}

export async function restoreFlightPlus(): Promise<boolean> {
  if (!native) return false;
  await native.restore().catch(() => false);
  return unlocked();
}

export const manageFlightPlus = () => native?.manage().catch(() => undefined);
