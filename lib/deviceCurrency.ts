/**
 * The visitor's currency. On iPhone, Hermes' Intl reports "en-US" when the app has no British English localisation,
 * so a UK phone priced everything in dollars (9 Dec 2026). Order: the currency picked in Trips → the phone's real
 * region from the native settings (AppleLocale on iOS, localeIdentifier on Android) → Intl → GBP.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { NativeModules, Platform, Settings } from 'react-native';
import { TRIP_CURRENCIES, type TripCurrencyCode } from './tripExport';

const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'];
const MAP: Record<string, TripCurrencyCode> = { GB: 'GBP', US: 'USD', AU: 'AUD', CA: 'CAD', CH: 'CHF', JP: 'JPY', SG: 'SGD', AE: 'AED' };

function regionFrom(loc?: string | null): string {
  if (!loc) return '';
  return (String(loc).split(/[-_@]/).find((p, i) => i > 0 && /^[A-Z]{2}$/.test(p)) || '').toUpperCase();
}

/** the phone's region (GB, US, DE...) from the native settings, else Intl */
export function deviceRegion(): string {
  try {
    const n =
      Platform.OS === 'ios'
        ? Settings.get('AppleLocale') || NativeModules.SettingsManager?.settings?.AppleLocale || NativeModules.SettingsManager?.settings?.AppleLanguages?.[0]
        : NativeModules.I18nManager?.localeIdentifier;
    const r = regionFrom(n);
    if (r) return r;
  } catch {}
  try {
    return regionFrom(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return '';
  }
}

/** currency for the phone's region, without the stored choice (instant) */
export function regionCurrency(): TripCurrencyCode {
  const r = deviceRegion();
  if (EURO.includes(r)) return 'EUR';
  return MAP[r] || 'GBP';
}

const KEY = 'stayodds_trip_currency_v1';
let picked: TripCurrencyCode | null = null;
const listeners = new Set<(c: TripCurrencyCode) => void>();

/** the user's currency choice (Trips' currency menu). Everything priced, Rate Scout included, follows it at once. */
export function setUserCurrency(c: TripCurrencyCode) {
  picked = c;
  AsyncStorage.setItem(KEY, c).catch(() => undefined);
  listeners.forEach((f) => f(c));
}

/** the chosen currency, else the phone's region; updates when the choice changes (12 Dec: Rate Scout said $ on a £ trip) */
export function useUserCurrency(): TripCurrencyCode {
  const [c, setC] = useState<TripCurrencyCode>(() => picked ?? regionCurrency());
  useEffect(() => {
    let on = true;
    userCurrency().then((x) => on && setC(x));
    listeners.add(setC);
    return () => {
      on = false;
      listeners.delete(setC);
    };
  }, []);
  return c;
}

/** the currency picked in Trips, else the phone's region */
export async function userCurrency(): Promise<TripCurrencyCode> {
  if (picked) return picked;
  try {
    const c = await AsyncStorage.getItem(KEY);
    if (c && TRIP_CURRENCIES.some((x) => x.code === c)) return (picked = c as TripCurrencyCode);
  } catch {}
  return regionCurrency();
}
