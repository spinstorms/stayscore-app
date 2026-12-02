import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DealsScreen } from '../app/(tabs)/(deals)/deals';
import { HolidaysScreen } from '../app/(tabs)/(holidays)/holidays';
import { WatchScreen } from '../app/(tabs)/(watch)/watch';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useAdaptiveLayout, useSideInsetStyle } from '../lib/layout';
import { useThemeColors } from '../lib/theme';
import { routes } from '../lib/nav';
import { HubSection, UnchartedHubBar } from './UnchartedHubBar';

const IOS = process.env.EXPO_OS === 'ios';
const ORDER: HubSection[] = ['watch', 'deals', 'holidays'];

const TITLES: Record<HubSection, string> = {
  watch: 'Episodes & Shorts',
  deals: 'Deals & Gear',
  holidays: 'Holiday Dates',
};

/**
 * Unified Watch · Deals · Holidays Hub with true spring slide-over transitions,
 * compact single-row top switcher on Duo/wide screens, and synced orange backdrop on Watch.
 */
export function UnchartedHubScreen({ initialSection }: { initialSection: HubSection | 'trips' }) {
  const router = useRouter();
  const safeInitial: HubSection = initialSection === 'trips' ? 'watch' : initialSection;
  const [active, setActive] = useState<HubSection>(safeInitial);
  const [visited, setVisited] = useState<Record<HubSection, boolean>>({
    watch: safeInitial === 'watch',
    deals: safeInitial === 'deals',
    holidays: safeInitial === 'holidays',
  });
  const [paneW, setPaneW] = useState(0);
  const { isDark } = useThemeColors();
  const { horizontalPadding, isSplitScreen, width } = useAdaptiveLayout();
  const sidePadding = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  const bottomPad = process.env.EXPO_OS === 'android' ? { paddingBottom: insets.bottom } : null;
  const inlineTopBar = isSplitScreen || width >= 540;

  useEffect(() => {
    if (initialSection === 'trips') {
      router.replace(routes.trips() as never);
    }
  }, [initialSection, router]);

  const index = Math.max(0, ORDER.indexOf(active));
  const scrollX = useSharedValue(index * paneW);
  const pagerRef = useRef<Animated.ScrollView>(null);

  // Mount the other two sections shortly after opening, so swiping or tapping to them never stalls
  useEffect(() => {
    const id = setTimeout(() => setVisited({ watch: true, deals: true, holidays: true }), 700);
    return () => clearTimeout(id);
  }, []);

  const select = (next: HubSection) => {
    if (next === active) return;
    lightImpact();
    setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    setActive(next);
    if (paneW > 0) pagerRef.current?.scrollTo({ x: ORDER.indexOf(next) * paneW, animated: true });
  };

  const goHome = () => {
    lightImpact();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as never);
    }
  };

  const onContainerLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== paneW) {
      setPaneW(w);
      scrollX.value = index * w;
      requestAnimationFrame(() => pagerRef.current?.scrollTo({ x: index * w, animated: false }));
    }
  };

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  // a swipe settles on a section: make it the active one (header title, toolbar, colours)
  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (paneW <= 0) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / paneW);
    const next = ORDER[Math.min(ORDER.length - 1, Math.max(0, i))];
    if (next !== active) {
      lightImpact();
      setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
      setActive(next);
    }
  };

  const creamBg = isDark ? '#12100E' : '#FAF6F0';
  // Watch's orange fades into the cream of Deals and Holidays as you swipe, instead of jumping
  const bgStyle = useAnimatedStyle(() => ({
    backgroundColor:
      paneW > 0
        ? interpolateColor(scrollX.value, [0, paneW, paneW * 2], ['#E8501A', creamBg, creamBg])
        : active === 'watch' ? '#E8501A' : creamBg,
  }));

  const isWatch = active === 'watch';
  const pageBg = isWatch ? '#E8501A' : isDark ? '#12100E' : '#FAF6F0';
  const headerInk = isWatch ? '#FFFFFF' : isDark ? '#F5F2EC' : '#1B1A17';

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]} onLayout={onContainerLayout}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, bgStyle]} />
      <Stack.Screen
        options={{
          title: t(TITLES[active]),
          headerBackVisible: true,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: pageBg },
          headerTintColor: headerInk,
          headerTitleStyle: { fontWeight: '800', color: headerInk },
          contentStyle: { backgroundColor: pageBg, ...sidePadding, ...bottomPad },
        }}
      />

      {/* Native iOS Liquid Glass right toolbar replaces any redundant in-body switcher */}
      {IOS ? (
        <Stack.Toolbar placement="right">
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
            icon={active === 'holidays' ? 'calendar.circle.fill' : 'calendar'}
            selected={active === 'holidays'}
            accessibilityLabel={t('Holiday dates')}
            onPress={() => select('holidays')}
          />
        </Stack.Toolbar>
      ) : (
        <View style={[styles.barWrap, { paddingHorizontal: horizontalPadding }]}>
          <UnchartedHubBar active={active} onSelect={select} onOrange={isWatch} />
        </View>
      )}

      {paneW > 0 ? (
        <Animated.ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={onMomentumEnd}
          contentOffset={{ x: index * paneW, y: 0 }}
          style={styles.track}
        >
          <View style={[styles.pane, { width: paneW }]}>
            {visited.watch ? <WatchScreen embedded /> : null}
          </View>
          <View style={[styles.pane, { width: paneW }]}>
            {visited.deals ? <DealsScreen embedded /> : null}
          </View>
          <View style={[styles.pane, { width: paneW }]}>
            {visited.holidays ? <HolidaysScreen embedded /> : null}
          </View>
        </Animated.ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  barWrap: {
    gap: 6,
    paddingTop: 4,
    paddingBottom: 2,
  },
  barWrapInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
    paddingBottom: 4,
  },
  barFlex: {
    flex: 1,
    minWidth: 0,
  },
  homePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  homePillText: {
    fontSize: 13,
    fontWeight: '800',
  },
  track: { flex: 1 },
  pane: { flex: 1, height: '100%' },
});
