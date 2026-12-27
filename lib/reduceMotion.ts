import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the app should keep still: the phone's Reduce Motion (iOS) or Remove animations (Android) setting is on, or the
 * app's own Animations switch in Settings is off (Oliver, 27 Dec 2026: "maybe we could add a button to turn the animations
 * off"). Kept up to date. Looping and self-moving animations stop too (Oliver 17 Dec 2026: "more accessibility features").
 */
const KEY = 'stayodds_animations_v1';
let phone = false;
let off = false;
let chosen = false; // changed by hand before the saved choice was read
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const setPhone = (v: boolean) => {
  if (phone === !!v) return;
  phone = !!v;
  tell();
};

const phoneRead = Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
  .then((v) => setPhone(!!v))
  .catch(() => undefined);
const savedRead = AsyncStorage.getItem(KEY)
  .then((v) => {
    if (chosen || v !== 'off') return;
    off = true;
    tell();
  })
  .catch(() => undefined);
AccessibilityInfo.addEventListener?.('reduceMotionChanged', setPhone);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const isStill = () => phone || off;
const isOff = () => off;
const isPhone = () => phone;

export const useReduceMotion = (): boolean => useSyncExternalStore(subscribe, isStill, isStill);
/** the app's own switch, and the phone's own setting, apart (Settings) */
export const useAnimationsOff = (): boolean => useSyncExternalStore(subscribe, isOff, isOff);
export const usePhoneReducesMotion = (): boolean => useSyncExternalStore(subscribe, isPhone, isPhone);

/** the same answer once both settings have been read, for what plays at the very start */
export const readReduceMotion = (): Promise<boolean> => Promise.all([phoneRead, savedRead]).then(isStill);

export function setAnimationsOff(v: boolean) {
  chosen = true;
  off = v;
  tell();
  AsyncStorage.setItem(KEY, v ? 'off' : 'on').catch(() => undefined);
}
