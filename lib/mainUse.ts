import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * What somebody came for, asked once when the app is first opened (Oliver, 1 Jan 2027: "Ask them what they want and make that
 * change too", after a first user wrote "I was here for the flight tracking not the hotel advertisement").
 * - 'flights': the app opens on Flights, and Home shows Flights first
 * - 'hotels' and 'both': Home as it always was
 * Nobody who already had the app is asked; everybody can change it in Settings.
 */
export type MainUse = 'flights' | 'hotels' | 'both';
const KEY = 'stayodds_main_use_v1';
const isUse = (v: unknown): v is MainUse => v === 'flights' || v === 'hotels' || v === 'both';

let use: MainUse | null = null;
let set = false;
const listeners = new Set<() => void>();
const loaded: Promise<MainUse | null> = AsyncStorage.getItem(KEY)
  .catch(() => null)
  .then((v) => {
    if (!set && isUse(v)) {
      use = v;
      listeners.forEach((l) => l());
    }
    return use;
  });

/** null: never asked, or not answered */
export const readMainUse = () => loaded.then(() => use);

export function setMainUse(v: MainUse) {
  set = true;
  use = v;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, v).catch(() => undefined);
}

export const useMainUse = (): MainUse | null =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => use,
    () => use
  );

/** a cold start with nothing else asked for: only then does the app open on Flights */
export const opensOnFlights = (v: MainUse | null, start: { url?: string | null; action: boolean; path: string }) => v === 'flights' && !start.url && !start.action && start.path === '/';
