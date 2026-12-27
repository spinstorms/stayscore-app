import { useFocusEffect } from 'expo-router';
import React, { startTransition, useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { useThemeColors } from '../lib/theme';

/**
 * Native tabs build every tab as soon as the app opens. The heavy ones (the map with 1,300+
 * pins, Compare, Explore's long list) would all be built at once and slow the start, so each
 * tab is built the first time it is opened and then kept, so coming back to it is instant.
 *
 * Mounting is scheduled on the next animation frame inside React's concurrent startTransition
 * so the tab bar capsule glide and cross-fade start immediately without dropping tap frames.
 *
 * `readyAfter` (Explore, 24 Dec 2026): build the tab in the background this long after the app opened, once the phone
 * is idle, so the first tap on it shows the finished page. React does it in small slices, so Home keeps moving.
 * On Android the time counts from when the tab itself is made (app/(tabs)/_layout.tsx, one tab after another).
 */
export function lazyTab<P extends object>(Screen: React.ComponentType<P>, Placeholder?: React.ComponentType, readyAfterIos?: number, readyAfterAndroid?: number) {
  const readyAfter = Platform.OS === 'android' ? readyAfterAndroid : readyAfterIos;
  function LazyTabScreen(props: P) {
    const [opened, setOpened] = useState(false);
    const { colors } = useThemeColors();
    useFocusEffect(
      useCallback(() => {
        if (opened) return;
        const raf = requestAnimationFrame(() => {
          startTransition(() => {
            setOpened(true);
          });
        });
        return () => cancelAnimationFrame(raf);
      }, [opened])
    );
    useEffect(() => {
      if (opened || !readyAfter) return undefined;
      let idle: number | undefined;
      const timer = setTimeout(() => {
        const build = () => startTransition(() => setOpened(true));
        if (typeof requestIdleCallback === 'function') idle = requestIdleCallback(build, { timeout: 4000 });
        else build();
      }, readyAfter);
      return () => {
        clearTimeout(timer);
        if (idle !== undefined) cancelIdleCallback(idle);
      };
    }, [opened]);
    // a tab can show its own placeholder while it is built, so it never opens blank (QA 12 Dec 2026: Compare)
    if (!opened) return Placeholder ? <Placeholder /> : <View style={{ flex: 1, backgroundColor: colors.bgCanvas }} />;
    return <Screen {...props} />;
  }
  LazyTabScreen.displayName = `Lazy(${Screen.displayName || Screen.name || 'Tab'})`;
  return LazyTabScreen;
}
