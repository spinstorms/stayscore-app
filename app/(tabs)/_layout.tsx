import { Platform, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Ionicons } from '../../lib/SystemIcon';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { NativeTabs } from 'expo-router/native-tabs';
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { BlurTargetView } from 'expo-blur';
import { setStatusBarStyle } from 'expo-status-bar';
import { Easing } from 'react-native';
import { useAdaptiveLayout } from '../../lib/layout';
import { useDuoRailAtLaunch } from '../../lib/duoRail';
import { useThemeColors } from '../../lib/theme';
import { t as tr } from '../../lib/i18n';

const IOS = process.env.EXPO_OS === 'ios';

type IonName = keyof typeof Ionicons.glyphMap;
type MdName = keyof typeof MaterialIcons.glyphMap;
// Standardize folded phones & iPhone Duo primary rail to the exact same 5 core tabs:
// Home, Trips, Explore, Map, Compare.
// Insights, Watch, Deals, and Holidays sit in the secondary shortcut rail (wideOnly on Android, RailShortcuts on iOS).
// md: Google's own Material icon for the tab, drawn on Android so its bar matches the Pixel's system apps (Oliver 22 Dec:
// "use the exact same icons that they actually use"); the iPhone uses Apple's SF Symbols in the NativeTabs below
const TABS: { name: string; label: string; ion: IonName; ionOn: IonName; md: MdName; wideOnly?: boolean }[] = [
  { name: '(trip)', label: 'Home', ion: 'home-outline', ionOn: 'home', md: 'home' },
  { name: '(trips)', label: 'Trips', ion: 'briefcase-outline', ionOn: 'briefcase', md: 'work' },
  { name: '(explore)', label: 'Explore', ion: 'search-outline', ionOn: 'search', md: 'search' },
  { name: '(map)', label: 'Map', ion: 'map-outline', ionOn: 'map', md: 'map' },
  { name: '(compare)', label: 'Compare', ion: 'git-compare-outline', ionOn: 'git-compare', md: 'compare-arrows' },
  { name: '(insights)', label: 'Insights', ion: 'stats-chart-outline', ionOn: 'stats-chart', md: 'insights', wideOnly: true },
  { name: '(watch)', label: 'Watch', ion: 'play-circle-outline', ionOn: 'play-circle', md: 'play-circle', wideOnly: true },
  { name: '(deals)', label: 'Deals', ion: 'pricetag-outline', ionOn: 'pricetag', md: 'sell', wideOnly: true },
  { name: '(holidays)', label: 'Holidays', ion: 'gift-outline', ionOn: 'gift', md: 'redeem', wideOnly: true },
];

// Android makes a tab only when it is first tapped, so all of Explore was built while the person waited (Oliver's Pixel,
// 27 Dec 2026: "when I move between different tabs, like to explore, it takes a few seconds"). Now each tab is made
// quietly, one at a time, once Home is up; components/LazyTab.tsx then builds the slow ones when the phone is idle.
const WARM_ORDER = ['(explore)', '(insights)', '(trips)', '(compare)', '(watch)', '(map)', '(deals)', '(holidays)'];

// Real frosted blur behind the unfolded rail needs the ExpoBlur native module (1.5.9 builds on). Older builds that get
// this code over the air don't have it, so they keep the see-through rail without blur.
// OFF (Oliver 22 Dec 2026: 1.5.9 "very slow", tab switching laggy). The blur target re-draws every tab, map included,
// into a bitmap on every frame, which is far too heavy on a Fold. The rail keeps its see-through look without blur.
const BLUR_OK = false && Platform.OS === 'android' && requireOptionalNativeModule('ExpoBlur') != null;

// The rail has to sit outside the blurred area, so with blur the navigator draws no bar and hands its props up here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TabBarBridge({ props, onProps }: { props: any; onProps: (p: any) => void }) {
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    onProps({
      state: props.state,
      emitter: latest.current.emitter,
      navigateToTab: (k: string) => latest.current.navigateToTab?.(k),
    });
  }, [props.state, onProps]);
  return null;
}

const TAB_TRANSITION_SPEC = {
  animation: 'timing' as const,
  config: {
    duration: IOS ? 190 : 270,
    easing: Easing.out(Easing.cubic),
  },
};

export default function TabsLayout() {
  useDuoRailAtLaunch();
  const { isSplitScreen } = useAdaptiveLayout();
  const { colors } = useThemeColors();

  const [warm, setWarm] = useState(0);
  useEffect(() => {
    if (IOS || warm >= WARM_ORDER.length) return undefined;
    let idle: number | undefined;
    const timer = setTimeout(() => {
      idle = requestIdleCallback(() => startTransition(() => setWarm((n) => n + 1)), { timeout: 3000 });
    }, warm ? 700 : 1500);
    return () => {
      clearTimeout(timer);
      if (idle !== undefined) cancelIdleCallback(idle);
    };
  }, [warm]);

  const labelled = useMemo(() => TABS.map((t) => ({ ...t, label: tr(t.label) })), []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blurTarget = useRef<React.ComponentRef<typeof View>>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [barProps, setBarProps] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderBridge = useCallback((props: any) => <TabBarBridge props={props} onProps={setBarProps} />, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderTabBar = useCallback(
    (props: any) => (
      <FloatingTabBar
        // Oliver 9 Dec (Pixel Fold): folding the phone switched the rail to the bottom bar but left its icons and labels
        // blank; a fresh bar for each shape starts clean
        key={isSplitScreen ? 'rail' : 'bar'}
        state={props.state}
        tabs={labelled}
        rail={isSplitScreen}
        navigateToTab={props.navigateToTab}
        emitter={props.emitter}
      />
    ),
    [labelled, isSplitScreen]
  );

  // Material 3 Expressive Fade-Through running 100% on the native UI driver:
  // subtle vertical glide on the left rail, subtle horizontal glide on the bottom dock.
  const sceneStyleInterpolator = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ({ current }: { current: { progress: any } }) => {
      const opacity = current.progress.interpolate({
        inputRange: [-1, -0.35, 0, 0.35, 1],
        outputRange: [0, 0.25, 1, 0.25, 0],
      });
      const shift = current.progress.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: isSplitScreen ? [-14, 0, 14] : [-20, 0, 20],
      });
      return {
        sceneStyle: {
          opacity,
          transform: [isSplitScreen ? { translateY: shift } : { translateX: shift }],
        },
      };
    },
    [isSplitScreen]
  );

  if (IOS) {
    return (
      // the standard system tab bar everywhere (top bar on iPad, rail on the Duo); the iPad sidebar was tried and dropped
      <NativeTabs
        tintColor={colors.accent}
        minimizeBehavior="onScrollDown"
      >
        <NativeTabs.Trigger name="(trip)">
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
          <NativeTabs.Trigger.Label>{tr('Home')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(trips)">
          <NativeTabs.Trigger.Icon sf={{ default: 'suitcase', selected: 'suitcase.fill' }} md="work" />
          <NativeTabs.Trigger.Label>{tr('Trips')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(explore)">
          <NativeTabs.Trigger.Icon sf={{ default: 'magnifyingglass', selected: 'magnifyingglass' }} md="search" />
          <NativeTabs.Trigger.Label>{tr('Explore')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(map)">
          <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} md="map" />
          <NativeTabs.Trigger.Label>{tr('Map')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(compare)">
          <NativeTabs.Trigger.Icon sf="arrow.left.arrow.right" md="compare_arrows" />
          <NativeTabs.Trigger.Label>{tr('Compare')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    );
  }

  // Android: a white clock from the map, a flight page or a photo viewer could stay on Compare, Insights and Hub,
  // invisible on the cream page. Every plain page tab puts the dark clock back when it opens (the Map and Trips tabs
  // keep setting their own over their maps).
  const { isDark } = useThemeColors();
  const tabListeners = useCallback(
    ({ route }: { route: { name: string } }) => ({
      focus: () => {
        if (route.name === '(map)' || route.name === '(trips)') return;
        setStatusBarStyle(isDark ? 'light' : 'dark', true);
      },
    }),
    [isDark]
  );

  const tabs = (
    <Tabs
      screenListeners={tabListeners}
      tabBar={BLUR_OK ? renderBridge : renderTabBar}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bgCanvas },
        tabBarPosition: 'bottom',
        animation: 'fade',
        transitionSpec: TAB_TRANSITION_SPEC,
        sceneStyleInterpolator,
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: tr(t.label),
            lazy: !WARM_ORDER.slice(0, warm).includes(t.name),
            ...(t.wideOnly && !isSplitScreen ? { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } } : null),
            tabBarIcon: ({ color }) => <MaterialIcons name={t.md} size={24} color={color as string} />,
          }}
        />
      ))}
    </Tabs>
  );

  if (!BLUR_OK) return tabs;
  return (
    <View style={{ flex: 1 }}>
      <BlurTargetView ref={blurTarget} style={{ flex: 1 }}>
        {tabs}
      </BlurTargetView>
      {barProps ? (
        <FloatingTabBar
          key={isSplitScreen ? 'rail' : 'bar'}
          state={barProps.state}
          tabs={labelled}
          rail={isSplitScreen}
          navigateToTab={barProps.navigateToTab}
          emitter={barProps.emitter}
          blurTarget={blurTarget}
        />
      ) : null}
    </View>
  );
}
