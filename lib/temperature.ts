/**
 * Temperatures in the unit the phone uses, unless the person picked one in Settings (Oliver 14 Dec 2026).
 * iPhone: Settings > General > Language & Region > Temperature (AppleTemperatureUnit). Android 14+: Regional
 * preferences put "mu-fahrenhe" / "mu-celsius" in the locale. Otherwise the countries that use Fahrenheit (US and a
 * few others). Always shown with its unit where it stands alone, e.g. 31°C.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { NativeModules, Platform, Settings } from 'react-native';
import { deviceRegion } from './deviceCurrency';
import { keepLtr } from './i18n';

export type TempChoice = 'auto' | 'C' | 'F';

const KEY = 'stayodds_temp_unit_v1';
const F_REGIONS = new Set(['US', 'BS', 'BZ', 'KY', 'PW', 'LR', 'FM', 'MH', 'PR', 'GU', 'VI', 'AS', 'MP']);
let phoneF: boolean | null = null;
let choice: TempChoice = 'auto';
let version = 0;
const listeners = new Set<() => void>();

/** what the phone itself uses, ignoring the Settings choice */
export function phoneUsesFahrenheit(): boolean {
  if (phoneF != null) return phoneF;
  let f: boolean | null = null;
  try {
    if (Platform.OS === 'ios') {
      const u = Settings.get('AppleTemperatureUnit') ?? NativeModules.SettingsManager?.settings?.AppleTemperatureUnit;
      if (typeof u === 'string' && u) f = /fahrenheit/i.test(u);
    } else if (Platform.OS === 'android') {
      const id = String(NativeModules.I18nManager?.localeIdentifier ?? '');
      if (/mu[-_]fahrenhe/i.test(id)) f = true;
      else if (/mu[-_]celsius/i.test(id)) f = false;
    }
  } catch {}
  if (f == null) f = F_REGIONS.has(deviceRegion());
  phoneF = f;
  return f;
}

export function usesFahrenheit(): boolean {
  return choice === 'auto' ? phoneUsesFahrenheit() : choice === 'F';
}

export function getTempChoice(): TempChoice {
  return choice;
}

export function setTempChoice(c: TempChoice) {
  choice = c;
  version++;
  AsyncStorage.setItem(KEY, c).catch(() => undefined);
  listeners.forEach((l) => l());
}

/** read the saved choice at start-up (before the first weather card, ideally) */
export async function restoreTempChoice(): Promise<void> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v === 'C' || v === 'F' || v === 'auto') {
      choice = v;
      version++;
      listeners.forEach((l) => l());
    }
  } catch {}
}
void restoreTempChoice();

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
const snap = () => version;

/** re-renders when the unit changes; returns 'C' or 'F' as now used */
export function useTempUnit(): 'C' | 'F' {
  useSyncExternalStore(subscribe, snap, snap);
  return usesFahrenheit() ? 'F' : 'C';
}

/** a Celsius value as the phone shows temperatures: "31°C" or "88°F" */
export function showTemp(c: number, withUnit = true): string {
  const f = usesFahrenheit();
  const v = Math.round(f ? (c * 9) / 5 + 32 : c);
  return keepLtr(withUnit ? `${v}°${f ? 'F' : 'C'}` : `${v}°`);
}
