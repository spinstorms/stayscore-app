/**
 * Screen brightness and keep-awake for the screens you hold up to someone (taxi card, a phrase shown big) and the
 * bedside clock. expo-brightness is in builds from 1.3.6; expo-keep-awake has been in every build (it ships with expo).
 * Both are guarded, so an over-the-air update on an older build simply leaves the screen as it is.
 *
 * iPhone: the brightness is the whole screen's, so it is put back when the screen closes AND whenever the app goes to
 * the background (and raised again on return). Android: only this app's window changes, and closing hands it back to
 * the system setting.
 */
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { optionalPackage } from './nativeOptional';

type BrightnessPkg = typeof import('expo-brightness');
type KeepAwakePkg = typeof import('expo-keep-awake');

function brightness(): BrightnessPkg | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<BrightnessPkg>('ExpoBrightness', () => require('expo-brightness'));
}

function keepAwake(): KeepAwakePkg | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<KeepAwakePkg>('ExpoKeepAwake', () => require('expo-keep-awake'));
}

let tagSeq = 0;

/**
 * While `active`: the screen at `level` (0 to 1; 1 = full, for a driver to read; low for the bedside clock) and,
 * with `awake`, kept from locking. Everything is put back on close.
 */
export function useScreenBrightness(active: boolean, level: number, awake = true): void {
  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    const B = brightness();
    const K = awake ? keepAwake() : null;
    const tag = `stayodds-screen-${++tagSeq}`;
    let alive = true;
    let saved: number | null = null;
    let raised = false;

    const raise = async () => {
      if (!B) return;
      try {
        if (saved == null) saved = await B.getBrightnessAsync();
        if (!alive) return;
        // dimming (the bedside clock) never makes an already darker screen brighter
        const target = level < 0.5 && saved != null ? Math.min(saved, level) : level;
        await B.setBrightnessAsync(Math.max(0, Math.min(1, target)));
        raised = true;
      } catch {
        // brightness is a nicety: never get in the way
      }
    };
    const restore = async () => {
      if (!B || !raised) return;
      raised = false;
      try {
        if (Platform.OS === 'android') await B.restoreSystemBrightnessAsync();
        else if (saved != null) await B.setBrightnessAsync(saved);
      } catch {}
    };

    void raise();
    if (K) K.activateKeepAwakeAsync(tag).catch(() => undefined);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void raise();
      else if (Platform.OS === 'ios') void restore();
    });
    return () => {
      alive = false;
      sub.remove();
      void restore();
      if (K) {
        try {
          void K.deactivateKeepAwake(tag);
        } catch {}
      }
    };
  }, [active, level, awake]);
}

/**
 * While `active`: keep the screen from locking, brightness untouched. For the tent-mode flight board, which is meant to
 * stay up like a seat-back screen for the whole flight (Oliver 13 Dec). Released on close or when the app leaves.
 */
export function useKeepScreenOn(active: boolean): void {
  useEffect(() => {
    if (!active || Platform.OS === 'web') return;
    const K = keepAwake();
    if (!K) return;
    const tag = `stayodds-keepon-${++tagSeq}`;
    K.activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => {
      try {
        K.deactivateKeepAwake(tag);
      } catch {}
    };
  }, [active]);
}
