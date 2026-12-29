import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Android's Back closes something drawn over the page that is not a native Modal (the flight board, its phrases, taxi card
 * and offers). Without it Back went to the page underneath and, on a tab, asked "Close StayOdds?" (29 Dec 2026).
 * The newest one open answers first.
 */
export function useAndroidBack(onBack: () => void, on = true): void {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (!on || Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back.current();
      return true;
    });
    return () => sub.remove();
  }, [on]);
}
