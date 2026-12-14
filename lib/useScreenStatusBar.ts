import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback } from 'react';
import { useSplashVisible } from './splashState';

/**
 * The status bar style for a tab screen on iPhone and iPad. With native tabs, iOS asks the root stack's "(tabs)" screen
 * (expo-status-bar's <StatusBar> only reaches modals), so this sets `statusBarStyle` on every navigator from this
 * screen up while it is focused, and hands back to 'auto' when it isn't (the trip page does the same,
 * components/TripsBuilderScreen.tsx). QA 12 Dec: the Map tab's clock was black on the satellite map.
 */
export function useScreenStatusBar(style: 'light' | 'dark' | 'auto') {
  const navigation = useNavigation();
  // light on the navy launch splash, then the screen's own style once it has gone
  const splash = useSplashVisible();
  const eff = splash ? 'light' : style;
  useFocusEffect(
    useCallback(() => {
      if (process.env.EXPO_OS !== 'ios') return undefined;
      type Nav = { getParent?: () => Nav | undefined; setOptions?: (o: object) => void };
      const chain: Nav[] = [];
      for (let p: Nav | undefined = navigation as unknown as Nav; p; p = p.getParent?.()) chain.push(p);
      const set = (v: string) => {
        for (const n of chain) {
          try {
            n.setOptions?.({ statusBarStyle: v });
          } catch {
            // not a native stack screen
          }
        }
      };
      set(eff);
      return () => set('auto');
    }, [navigation, eff])
  );
}
