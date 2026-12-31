import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState, I18nManager, useWindowDimensions } from 'react-native';
import { noteStep, pageName, report, suddenEnd, trailNow, TRAIL_KEY, watchCrashes } from '../lib/crashTrail';
import { useFoldablePosture } from '../lib/layout';
import { nativeVersion } from '../lib/nativeVersion';
import { useSafeAreaInsets } from '../lib/safeArea';

const keep = (open: boolean): Promise<void> => AsyncStorage.setItem(TRAIL_KEY, JSON.stringify(trailNow(open, nativeVersion()))).catch(() => undefined);
/** before the app restarts itself into an update: that is not a sudden end */
export const closeTrail = () => keep(false);

/** draws nothing: writes down the last pages and screen shapes, for the crash report (lib/crashTrail.ts) */
export function CrashTrail() {
  const page = pageName(useSegments());
  const { width, height } = useWindowDimensions();
  const i = useSafeAreaInsets();
  const { posture } = useFoldablePosture();
  const shape = `shape ${Math.round(width)}x${Math.round(height)} t${Math.round(i.top)} b${Math.round(i.bottom)} l${Math.round(i.left)} r${Math.round(i.right)} ${posture}${I18nManager.isRTL ? ' rtl' : ''}`;
  useEffect(() => {
    watchCrashes();
    let on = true;
    void AsyncStorage.getItem(TRAIL_KEY).catch(() => null).then((raw) => {
      const last = suddenEnd(raw);
      if (last) report('EndedSuddenly', last);
      if (on) void keep(AppState.currentState === 'active');
    });
    const sub = AppState.addEventListener('change', (s) => { void keep(s === 'active'); });
    return () => { on = false; sub.remove(); };
  }, []);
  useEffect(() => { noteStep(shape); }, [shape]);
  useEffect(() => {
    noteStep(page);
    // after the page has settled, so opening it stays quick and the memory is the page's own
    const t = setTimeout(() => { if (AppState.currentState === 'active') void keep(true); }, 1500);
    return () => clearTimeout(t);
  }, [page]);
  return null;
}
