import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';

type VerticalBarModule = { setVerticalBarBehavior?: (behavior: 'automatic' | 'disabled') => void };

/**
 * iPhone Duo, app opened while folded: iOS decides where the bars go before our tabs exist and doesn't look again until
 * something changes (a fold, a turn), so the tab bar sat at the bottom and the header button top left (Oliver 23 Dec).
 * Apple's setNeedsUpdateOfVerticalBarConfiguration makes it look again; expo-status-bar calls it whenever the behaviour
 * is set, but skips 'automatic' until 'disabled' has been set once. Both are set in the same moment, so 'automatic' is
 * what counts. Does nothing on other phones, before iOS 27.1, or on builds without the call.
 */
function recheckVerticalBar() {
  try {
    const bar = requireOptionalNativeModule<VerticalBarModule>('ExpoStatusBar');
    if (typeof bar?.setVerticalBarBehavior !== 'function') return;
    bar.setVerticalBarBehavior('disabled');
    bar.setVerticalBarBehavior('automatic');
  } catch {
    // an older build: iOS puts the rail right at the next fold or turn
  }
}

/** Call once from the tabs layout: puts the Duo's tab rail at the side as soon as the tabs are on screen. */
export function useDuoRailAtLaunch() {
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const frame = requestAnimationFrame(recheckVerticalBar);
    return () => cancelAnimationFrame(frame);
  }, []);
}
