import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DealsScreen } from '../app/(tabs)/(deals)/deals';
import { HolidaysScreen } from '../app/(tabs)/(holidays)/holidays';
import { WatchScreen } from '../app/(tabs)/(watch)/watch';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useAdaptiveLayout, useSideInsetStyle } from '../lib/layout';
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
 * Unified Trips · Watch · Deals · Holidays Hub with true spring slide-over transitions,
 * compact single-row top switcher on Duo/wide screens, and synced orange backdrop on Watch.
 */
export function UnchartedHubScreen({ initialSection }: { initialSection: HubSection }) {
  const router = useRouter();
  const [active, setActive] = useState<HubSection>(initialSection);
  const [visited, setVisited] = useState<Record<HubSection, boolean>>({
    trips: initialSection === 'trips',
    watch: initialSection === 'watch',
    deals: initialSection === 'deals',
    holidays: initialSection === 'holidays',
  });
  const [paneW, setPaneW] = useState(0);
  const { isDark } = useThemeColors();
  const { horizontalPadding, isSplitScreen, width } = useAdaptiveLayout();
  const sidePadding = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  const bottomPad = process.env.EXPO_OS === 'android' ? { paddingBottom: insets.bottom } : null;
  const inlineTopBar = isSplitScreen || width >= 540;

  const index = ORDER.indexOf(active);
  const offset = useSharedValue(0);

  const select = (next: HubSection) => {
    if (next === active) return;
    lightImpact();
    setVisited((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    setActive(next);
  };

  const goHome = () => {
    lightImpact();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as never);
    }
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

  const isWatch = active === 'watch';
  const pageBg = isWatch ? '#E8501A' : isDark ? '#141210' : '#FAF6F0';
  const pillBg = isWatch ? '#FFFFFF' : isDark ? '#26211D' : '#FFEFE4';
  const pillBorder = isWatch ? 'rgba(255,255,255,0.4)' : isDark ? '#342B24' : '#F2D7C3';
  const pillInk = isWatch ? '#1B1A17' : isDark ? '#F5F2EC' : '#1B1A17';

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]} onLayout={onContainerLayout}>
      <Stack.Screen
        options={{
          title: t(TITLES[active]),
          headerBackVisible: true,
          headerStyle: { backgroundColor: isWatch ? '#E8501A' : pageBg },
          headerTintColor: isWatch ? '#FFFFFF' : '#E8501A',
          headerTitleStyle: { fontWeight: '800', color: isWatch ? '#FFFFFF' : pillInk },
          contentStyle: { backgroundColor: pageBg, ...sidePadding, ...bottomPad },
        }}
      />

      {/* Place hub section shortcuts on the RIGHT toolbar so iOS keeps the native Back button on the LEFT */}
      {IOS ? (
        <Stack.Toolbar placement="right">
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

      <View
        style={[
          styles.barWrap,
          inlineTopBar && styles.barWrapInline,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <Pressable
          onPress={goHome}
          accessibilityRole="button"
          accessibilityLabel={t('Return to Home')}
          style={[styles.homePill, { backgroundColor: pillBg, borderColor: pillBorder }]}
        >
          <Ionicons name="arrow-back" size={14} color="#E8501A" />
          <Text style={[styles.homePillText, { color: pillInk }]}>{t('Home')}</Text>
        </Pressable>
        <View style={inlineTopBar ? styles.barFlex : undefined}>
          <UnchartedHubBar active={active} onSelect={select} onOrange={isWatch} />
        </View>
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
  track: { flex: 1, flexDirection: 'row' },
  pane: { flex: 1, height: '100%' },
});
