import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The simple Home (Oliver, 26 Dec 2026: "the app is too complicated", from two people): three big choices first, and
 * today's Home one tap behind them. On for everybody until they ask for the full one.
 * - 'simple': the simple Home
 * - 'visit': the full Home for now (tapped Hotels); the simple one is back at the next start
 * - 'full': the full Home every time ("Get the full experience", or Settings)
 */
export type HomeView = 'simple' | 'visit' | 'full';

const KEY = 'stayodds_simple_home_v1';
// null until the phone's own choice is read, so nobody sees the wrong Home for a moment
let view: HomeView | null = null;
const listeners = new Set<() => void>();
const set = (v: HomeView) => {
  if (v === view) return;
  view = v;
  listeners.forEach((l) => l());
};

AsyncStorage.getItem(KEY)
  .then((v) => view ?? set(v === 'off' ? 'full' : 'simple'))
  .catch(() => view ?? set('simple'));

/** the simple Home on or off, remembered */
export function setSimpleHome(on: boolean) {
  set(on ? 'simple' : 'full');
  AsyncStorage.setItem(KEY, on ? 'on' : 'off').catch(() => undefined);
}

/** today's full Home for this visit only (Hotels) */
export const visitFullHome = () => set('visit');

/** back from that visit */
export const backToSimpleHome = () => set('simple');

export function useHomeView(): HomeView | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => view,
    () => view,
  );
}
