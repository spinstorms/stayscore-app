import { Stack } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { DealsScreen } from '../app/(tabs)/(deals)/deals';
import { HolidaysScreen } from '../app/(tabs)/(holidays)/holidays';
import { WatchScreen } from '../app/(tabs)/(watch)/watch';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useAdaptiveLayout } from '../lib/layout';
import { useThemeColors } from '../lib/theme';
import { TripsBuilderScreen } from './TripsBuilderScreen';
import { HubSection, UnchartedHubBar } from './UnchartedHubBar';

const IOS = process.env.EXPO_OS === 'ios';
const ORDER: HubSection[] = ['trips', 'watch', 'deals', 'holidays'];

const TITLES: Record<HubSection, string> = {
  trips: 'My Trips',
  watch: 'Episodes & Shorts',
  deals: 'Deals & Gear',
  holidays: 'Holiday Dates',
};

/**
 * Unified Trips · Watch · Deals · Holidays Hub with true spring slide-over transitions
 * and synced iOS Duo side-rail active highlight (`selected`), matching the
 * fluid sliding feel of the lower NativeTabs rail.
 */
export function UnchartedHubScreen({ initialSection }: { initialSection: HubSection }) {
  const [active, setActive] = useState<HubSection>(initialSection);
  const [visited, setVisited] = useState<Record<HubSection, boolean>>({
    trips: initialSection === 'trips',
    watch: initialSection === 'watch',
    deals: initialSection === 'deals',
    holidays: initialSection === 'holidays',
  });
  const [paneW, setPaneW] = useState(0);
  const { isDark } = useThemeColors();
  const { horizontalPadding } = useAdaptiveLayout();

  const index = ORDER.indexOf(active);
  const offset = useSharedValue(0);

  const select = (next: HubSection) => {
    if (next === active) return;
    lightImpact();
    setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    setActive(next);
  };

  useEffect(() => {
    if (paneW > 0) {
      offset.value = withSpring(-index * paneW, {
        damping: 24,
        stiffness: 230,
        mass: 0.78,
      });
    }
  }, [index, paneW, offset]);

  const onContainerLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== paneW) {
      setPaneW(w);
      offset.value = -index * w;
    }
  };

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  const pageBg = isDark ? '#141210' : '#FAF6F0';

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]} onLayout={onContainerLayout}>
      <Stack.Screen options={{ title: t(TITLES[active]) }} />

      {IOS ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button
            icon={active === 'trips' ? 'suitcase.fill' : 'suitcase'}
            selected={active === 'trips'}
            accessibilityLabel={t('My Trips')}
            onPress={() => select('trips')}
          />
          <Stack.Toolbar.Button
            icon={active === 'watch' ? 'play.circle.fill' : 'play.circle'}
            selected={active === 'watch'}
            accessibilityLabel={t('Watch our stays')}
            onPress={() => select('watch')}
          />
          <Stack.Toolbar.Button
            icon={active === 'deals' ? 'tag.fill' : 'tag'}
            selected={active === 'deals'}
            accessibilityLabel={t('Deals')}
            onPress={() => select('deals')}
          />
          <Stack.Toolbar.Button
            icon={active === 'holidays' ? 'gift.fill' : 'gift'}
            selected={active === 'holidays'}
            accessibilityLabel={t('Holiday dates')}
            onPress={() => select('holidays')}
          />
        </Stack.Toolbar>
      ) : null}

      <View style={[styles.barWrap, { paddingHorizontal: horizontalPadding }]}>
        <UnchartedHubBar active={active} onSelect={select} />
      </View>

      {paneW > 0 ? (
        <Animated.View style={[styles.track, { width: paneW * ORDER.length }, trackStyle]}>
          <View style={[styles.pane, { width: paneW }]}>
            {visited.trips ? <TripsBuilderScreen embedded /> : null}
          </View>
          <View style={[styles.pane, { width: paneW }]}>
            {visited.watch ? <WatchScreen embedded /> : null}
          </View>
          <View style={[styles.pane, { width: paneW }]}>
            {visited.deals ? <DealsScreen embedded /> : null}
          </View>
          <View style={[styles.pane, { width: paneW }]}>
            {visited.holidays ? <HolidaysScreen embedded /> : null}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  barWrap: { paddingTop: 10, paddingBottom: 2 },
  track: { flex: 1, flexDirection: 'row' },
  pane: { flex: 1, height: '100%' },
});
