import { useMemo } from 'react';
import { I18nManager } from 'react-native';
import { useSafeAreaInsets as useScreenInsets, type EdgeInsets } from 'react-native-safe-area-context';

/**
 * Safe areas to use in styles. In Arabic and Farsi React Native draws a style's left on the right, but safe areas are
 * the real sides of the screen, so the room for the Duo's side bar was left on the wrong side and the bar covered the
 * page (26 Dec 2026). Native map padding wants the real sides: components/map/useMapSafeArea.ts reads them directly.
 */
export function useSafeAreaInsets(): EdgeInsets {
  const i = useScreenInsets();
  return useMemo(() => (I18nManager.isRTL ? { top: i.top, bottom: i.bottom, left: i.right, right: i.left } : i), [i]);
}
