import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import { useEffect, useState } from 'react';

/**
 * The app's own Light / Dark choice (Oliver, 7 Dec 2026), like Apple Books, X and Google Maps: "Automatic" follows the
 * phone, "Light" and "Dark" fix the whole app whatever the phone is set to. Appearance.setColorScheme makes
 * useColorScheme() (and so useThemeColors(), the status bar, sheets, keyboards and date pickers) switch together, on
 * iPhone, iPad and Android alike, with no restart.
 */
export type AppearanceMode = 'system' | 'light' | 'dark';

const KEY = 'stayodds_appearance_v1';
let current: AppearanceMode = 'system';
const listeners = new Set<(m: AppearanceMode) => void>();

function apply(m: AppearanceMode) {
  try {
    // 'unspecified' hands control back to the phone ('null' on older React Native)
    Appearance.setColorScheme((m === 'system' ? 'unspecified' : m) as never);
  } catch {
    try {
      Appearance.setColorScheme((m === 'system' ? null : m) as never);
    } catch {
      /* very old runtime: the app keeps following the phone */
    }
  }
}

/** Call once at start-up: re-applies the saved choice before the first screen draws (as near as possible). */
export async function restoreAppearance(): Promise<void> {
  try {
    const v = (await AsyncStorage.getItem(KEY)) as AppearanceMode | null;
    if (v === 'light' || v === 'dark') {
      current = v;
      apply(v);
      listeners.forEach((l) => l(v));
    }
  } catch {
    /* keep following the phone */
  }
}

export function getAppearance(): AppearanceMode {
  return current;
}

export function setAppearance(m: AppearanceMode): void {
  current = m;
  apply(m);
  listeners.forEach((l) => l(m));
  AsyncStorage.setItem(KEY, m).catch(() => {});
}

export function useAppearanceMode(): AppearanceMode {
  const [m, setM] = useState(current);
  useEffect(() => {
    listeners.add(setM);
    return () => {
      listeners.delete(setM);
    };
  }, []);
  return m;
}
