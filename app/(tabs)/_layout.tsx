import { Platform, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Ionicons } from '../../lib/SystemIcon';
import { Tabs } from 'expo-router';
import { FloatingTabBar } from '../../components/FloatingTabBar';
import { TABS } from '../../components/tabList';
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

/**
 * Changing tab on Android: the new page fades in over the old one, which stays solid under it until it is covered. Both used
 * to fade at once and slide sideways: the map went black, the next page snapped in, and a pale strip ran down the edge
 * (Oliver's Pixel, 30 Dec 2026: "kind of flashes up white instead of having a nice smooth transition").
 * Android always puts the arriving page on top, and every page must stay tied to the progress value: with a plain opacity
 * the change never finished and the next page stayed hidden behind the map.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fadeOver = (focused: boolean) => ({ current }: { current: { progress: any } }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate(focused ? { inputRange: [-1, 0, 1], outputRange: [0, 1, 0] } : { inputRange: [-1, -0.999, 0.999, 1], outputRange: [0, 1, 1, 0] }),
  },
});

const TAB_TRANSITION_SPEC = {
  animation: 'timing' as const,
  config: {
    // the next page is put in place first: a fade that starts while Android is still busy with that is skipped, and it cuts
    delay: IOS ? 0 : 90,
    duration: IOS ? 190 : 270,
    easing: Easing.out(Easing.cubic),
  },
};

export default function TabsLayout() {
  useDuoRailAtLaunch();
  const { isSplitScreen } = useAdaptiveLayout();
  const { colors, isDark } = useThemeColors();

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

  if (IOS) {
    return (
      // the standard system tab bar everywhere (top bar on iPad, rail on the Duo); the iPad sidebar was tried and dropped
      <NativeTabs
        // the iPad's bar stays light grey at night until a native build (next build list), and orange on it could not be read:
        // the open tab is plain white there (30 Dec 2026)
        tintColor={isDark ? (Platform.OS === 'ios' && Platform.isPad ? '#FFFFFF' : '#FF8B5E') : '#E8501A'}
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
        <NativeTabs.Trigger name="(flights)">
          <NativeTabs.Trigger.Icon sf="airplane" md="flight" />
          <NativeTabs.Trigger.Label>{tr('Flights')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(explore)">
          <NativeTabs.Trigger.Icon sf={{ default: 'magnifyingglass', selected: 'magnifyingglass' }} md="search" />
          <NativeTabs.Trigger.Label>{tr('Explore')}</NativeTabs.Trigger.Label>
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
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={({ navigation }) => ({
            sceneStyleInterpolator: fadeOver(navigation.isFocused()),
            title: tr(t.label),
            lazy: !WARM_ORDER.slice(0, warm).includes(t.name),
            ...(t.wideOnly && !isSplitScreen ? { tabBarButton: () => null, tabBarItemStyle: { display: 'none' as const } } : null),
            tabBarIcon: ({ color }) => <MaterialIcons name={t.md} size={24} color={color as string} />,
          })}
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
