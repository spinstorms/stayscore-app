/**
 * Prices for your dates on the Map and in Explore search (Oliver 17 Dec 2026, looking for hotels in Rovaniemi: "open up
 * the map and filter by the prices for the dates... and show those on the search as well").
 *
 * One shared store: the dates (the same saved dates as every hotel page's dates box), the currency, and the live price
 * each hotel has had for those dates. Prices are only looked up when someone asks (a tap on "Prices for your dates"
 * or "Price these"), never by themselves, and at most PRICE_LIMIT hotels a tap, because each lookup of five hotels
 * counts against the live price service's daily allowance.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fmtNum } from './format';
import { useEffect, useState } from 'react';
import { loadSavedDates, saveDates, shortDate, type TripDates } from './dates';
import { regionCurrency } from './deviceCurrency';
import {
  fetchLiveStopRates,
  getCurrencySymbol,
  liveRatesBusy,
  TRIP_CURRENCIES,
  type LiveStopRate,
  type TripCurrencyCode,
} from './tripExport';
import type { Hotel } from './types';

/** the most hotels priced by one tap (four lookups of five) */
export const PRICE_LIMIT = 20;

type State = {
  dates: TripDates | null;
  currency: TripCurrencyCode;
  /** hotel id -> its price for `dates` (null: no rooms those dates); missing: not looked up yet */
  prices: Record<string, LiveStopRate | null>;
  loading: boolean;
  /** the service's daily allowance ran out on the last tap */
  busy: boolean;
  /** show only hotels at or under this price a night (null: any price) */
  maxPerNight: number | null;
};

let state: State = { dates: null, currency: 'GBP', prices: {}, loading: false, busy: false, maxPerNight: null };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

let started = false;
function start() {
  if (started) return;
  started = true;
  loadSavedDates().then((d) => {
    if (d && !state.dates) set({ dates: d });
  });
  AsyncStorage.getItem('stayodds_trip_currency_v1')
    .then((c) => set({ currency: c && TRIP_CURRENCIES.some((x) => x.code === c) ? (c as TripCurrencyCode) : regionCurrency() }))
    .catch(() => set({ currency: regionCurrency() }));
}

export function useDatePrices(): State {
  const [, bump] = useState(0);
  useEffect(() => {
    start();
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}

/** new dates: old prices are for other dates, so they go, and the price cap with them */
export function setPriceDates(d: TripDates) {
  saveDates(d);
  set({ dates: d, prices: {}, maxPerNight: null, busy: false });
}

export function clearDatePrices() {
  set({ prices: {}, maxPerNight: null, busy: false });
}

export function setMaxPerNight(v: number | null) {
  set({ maxPerNight: v });
}

/** hotels the live price service can price (it has the hotel's id) */
export function priceable(h: Hotel): boolean {
  return Boolean(h.nuiteeHotelId);
}

/** look up prices for these hotels (the first PRICE_LIMIT not looked up yet) for the chosen dates */
export async function priceHotels(hotels: Hotel[], dates?: TripDates): Promise<number> {
  const d = dates ?? state.dates;
  if (!d) return 0;
  const want = hotels.filter((h) => priceable(h) && !(h.id in state.prices)).slice(0, PRICE_LIMIT);
  if (!want.length) return 0;
  set({ loading: true, busy: false });
  const byNuitee = new Map(want.map((h) => [String(h.nuiteeHotelId), h.id]));
  const got = await fetchLiveStopRates([...byNuitee.keys()], d.checkin, d.checkout, state.currency, d.adults);
  // dates changed while we waited: these answers are for the old dates
  if (state.dates !== d && dates == null) {
    set({ loading: false });
    return 0;
  }
  const prices = { ...state.prices };
  for (const [nid, id] of byNuitee) if (nid in got) prices[id] = got[nid];
  set({ prices, loading: false, busy: liveRatesBusy() });
  return Object.keys(got).length;
}

/** "£480", "£1,240", "¥98k": short enough for a map pin */
export function shortMoney(amount: number, currency: TripCurrencyCode): string {
  const sym = getCurrencySymbol(currency);
  const n = Math.round(amount);
  const body = n >= 100000 ? `${Math.round(n / 1000)}k` : fmtNum(n);
  return /^[A-Za-z]/.test(sym) ? `${sym} ${body}` : `${sym}${body}`;
}

/** a hotel's price a night for the dates, short, or null when not looked up or no rooms */
export function pinPrice(id: string, s: State = state): string | null {
  const r = s.prices[id];
  return r ? shortMoney(r.perNight, s.currency) : null;
}

/** price caps that split the priced hotels into rough thirds, rounded to a friendly number */
export function priceSteps(s: State = state): number[] {
  const v = Object.values(s.prices)
    .filter((r): r is LiveStopRate => Boolean(r))
    .map((r) => r.perNight)
    .sort((a, b) => a - b);
  if (v.length < 3) return [];
  const nice = (x: number) => {
    const step = x >= 2000 ? 250 : x >= 500 ? 100 : x >= 100 ? 50 : 10;
    return Math.ceil(x / step) * step;
  };
  const steps = [nice(v[Math.floor(v.length / 3)]), nice(v[Math.floor((2 * v.length) / 3)])];
  return Array.from(new Set(steps)).filter((x) => x < v[v.length - 1]);
}

/** does this hotel pass the price cap? (no cap: everything does) */
export function underCap(id: string, s: State = state): boolean {
  if (s.maxPerNight == null) return true;
  const r = s.prices[id];
  return Boolean(r && r.perNight <= s.maxPerNight);
}

/** "18–20 Dec", or "30 Dec – 2 Jan" across months */
export function datesShort(d: TripDates | null): string {
  if (!d) return '';
  const a = shortDate(d.checkin);
  const b = shortDate(d.checkout);
  const [ad, am] = a.split(' ');
  const [bd, bm] = b.split(' ');
  return am && am === bm ? `${ad}–${bd} ${bm}` : `${a} – ${b}`;
}
