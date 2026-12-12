import { useFocusEffect } from 'expo-router';
import React, { startTransition, useCallback, useState } from 'react';
import { View } from 'react-native';
import { useThemeColors } from '../lib/theme';

/**
 * Native tabs build every tab as soon as the app opens. The heavy ones (the map with 1,300+
 * pins, Compare, Explore's long list) would all be built at once and slow the start, so each
 * tab is built the first time it is opened and then kept, so coming back to it is instant.
 *
 * Mounting is scheduled on the next animation frame inside React's concurrent startTransition
 * so the tab bar capsule glide and cross-fade start immediately without dropping tap frames.
 */
export function lazyTab<P extends object>(Screen: React.ComponentType<P>, Placeholder?: React.ComponentType) {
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
    // a tab can show its own placeholder while it is built, so it never opens blank (QA 12 Dec 2026: Compare)
    if (!opened) return Placeholder ? <Placeholder /> : <View style={{ flex: 1, backgroundColor: colors.bgCanvas }} />;
    return <Screen {...props} />;
  }
  LazyTabScreen.displayName = `Lazy(${Screen.displayName || Screen.name || 'Tab'})`;
  return LazyTabScreen;
}
