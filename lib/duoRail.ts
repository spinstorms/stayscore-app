import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { whenSplash } from './splashState';

type VerticalBarModule = { setVerticalBarBehavior?: (behavior: 'automatic' | 'disabled') => void };

/**
 * iPhone Duo, app opened while folded: iOS decides where the bars go before our tabs exist and doesn't look again until
 * something changes (a fold, a turn), so the tab bar sat at the bottom and the header button top left (Oliver 23 Dec).
 * Apple's setNeedsUpdateOfVerticalBarConfiguration makes it look again; expo-status-bar calls it whenever the behaviour
 * is set, but iOS only looks again when the value really changes, so 'automatic' alone does nothing. Both are set in the
 * same moment and 'automatic' is what counts. Does nothing on other phones, before iOS 27.1, or without the call.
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

/**
 * Call once from the tabs layout: puts the Duo's tab rail at the side while the splash still covers the screen.
 *
 * iOS ignores the look until the native key splash has gone and the app has drawn once. A look as the tabs mount was
 * lost whenever the launch waited for the update check (Oliver 23 Dec: "I'm still getting the rail at the bottom";
 * measured on a release build: lost at the moment the key splash goes, works 0.3 s later). So: look shortly after the
 * key splash goes, again as our splash starts to fade, and once more just after for a slow phone.
 */
export function useDuoRailAtLaunch() {
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stopKeyGone = whenSplash('keyGone', () => {
      timers.push(setTimeout(recheckVerticalBar, 300));
    });
    const stopLeaving = whenSplash('leaving', () => {
      recheckVerticalBar();
      timers.push(setTimeout(recheckVerticalBar, 1000));
    });
    return () => {
      stopKeyGone();
      stopLeaving();
      timers.forEach(clearTimeout);
    };
  }, []);
}
