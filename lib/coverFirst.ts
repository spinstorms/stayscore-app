import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** The trip's cover comes up first: when a trip is added, and when one is tapped in Quick view. A switch at its foot turns
 * that off; Tools > Trip cover opens it any time (Oliver, 31 Dec 2026: "It seems hidden"). */
const KEY = 'stayodds_cover_first_v1';
let on = true;
const listeners = new Set<() => void>();
const say = (next: boolean) => { on = next; listeners.forEach((l) => l()); };
void AsyncStorage.getItem(KEY).then((v) => { if (v === 'off') say(false); }).catch(() => undefined);

export const setCoverFirst = (next: boolean) => {
  say(next);
  AsyncStorage.setItem(KEY, next ? 'on' : 'off').catch(() => undefined);
};
export const coverFirst = () => on;
export const useCoverFirst = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, coverFirst, coverFirst);
