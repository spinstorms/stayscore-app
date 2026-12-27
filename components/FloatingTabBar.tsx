import { MaterialIcons } from '@expo/vector-icons';
import { Ionicons } from '../lib/SystemIcon';
import { openFeedback, openSuggestHotel } from './SupportModals';
import { openGuide } from './GuideSheet';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Modal } from './FadeModal';
import { Text } from '../lib/TText';
import { t as tr } from '../lib/i18n';
import { routes } from '../lib/nav';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from '../lib/safeArea';
import { selectionTick } from '../lib/haptics';
import { ANDROID_BAR_HEIGHT, ANDROID_RAIL_PILL } from '../lib/layout';
import { Fonts, useThemeColors } from '../lib/theme';
import { loadMaterialYouPalette, type MaterialYouPalette } from '../lib/widgetSync';
import { dkTone } from '../lib/appearance';

export type FloatingTab = {
  name: string;
  label: string;
  ion: keyof typeof Ionicons.glyphMap;
  ionOn: keyof typeof Ionicons.glyphMap;
  /** Google's Material icon, used in place of the Ionicon (Oliver 22 Dec: the system's own icons on Android) */
  md?: keyof typeof MaterialIcons.glyphMap;
  wideOnly?: boolean;
};

type ItemLayout = { x: number; y: number; width: number; height: number };

const INDICATOR_W_RAIL = 52;
const INDICATOR_W_BAR = 54;
const INDICATOR_H = 32;
const INDICATOR_RADIUS = INDICATOR_H / 2;

const SPRING_PILL = { damping: 22, stiffness: 300, mass: 0.72 };
const SPRING_PRESS = { damping: 20, stiffness: 380, mass: 0.5 };

const TabItem = memo(function TabItem({
  tab,
  focused,
  rail,
  tint,
  onPress,
  onLayoutItem,
}: {
  tab: FloatingTab;
  focused: boolean;
  rail: boolean;
  tint: string;
  onPress: () => void;
  onLayoutItem: (name: string, layout: ItemLayout) => void;
}) {
  const pressScale = useSharedValue(1);
  const iconScale = useSharedValue(focused ? 1 : 0.96);

  useEffect(() => {
    iconScale.value = withSpring(focused ? 1.06 : 0.96, SPRING_PRESS);
  }, [focused, iconScale]);

  const itemAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { x, y, width, height } = e.nativeEvent.layout;
      onLayoutItem(tab.name, { x, y, width, height });
    },
    [onLayoutItem, tab.name]
  );

  const labelText = rail && tab.name === '(watch)' ? 'Hub' : tab.label;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => {
        pressScale.value = withSpring(0.92, SPRING_PRESS);
      }}
      onPressOut={() => {
        pressScale.value = withSpring(1, SPRING_PRESS);
      }}
      onLayout={handleLayout}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={labelText}
      style={rail ? styles.railItem : styles.barItem}
    >
      <Animated.View style={[styles.itemInner, itemAnimStyle]}>
        <Animated.View style={[rail ? styles.railIndicatorSlot : styles.barIndicatorSlot, iconAnimStyle]}>
          {tab.md ? <MaterialIcons name={tab.md} size={focused ? 24 : 23} color={tint} /> : <Ionicons name={focused ? tab.ionOn : tab.ion} size={focused ? 21 : 20} color={tint} />}
        </Animated.View>
        <Text
          style={[
            styles.label,
            {
              color: tint,
              fontWeight: focused ? '800' : '600',
            },
          ]}
          numberOfLines={1}
        >
          {labelText}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

/**
 * Android's Material 3 Expressive adaptive navigation:
 * - Folded phones: Material 3 floating pill dock with Reanimated spring-gliding rounded capsule
 * - Unfolded foldables / tablets: Compact, vertically centered Material 3 Navigation Rail (7 items,
 *   no duplicate Deals/Holidays — Hub opens the Watch · Deals · Holidays top switcher) with a single
 *   gliding capsule indicator and zero square ripple artifacts.
 */
export const FloatingTabBar = memo(function FloatingTabBar({
  state,
  tabs,
  rail,
  navigateToTab,
  emitter,
  blurTarget,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  tabs: FloatingTab[];
  rail: boolean;
  navigateToTab?: (routeKey: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  emitter?: any;
  /** Set when the build has native blur: the rail frosts whatever is behind it */
  blurTarget?: React.RefObject<React.ComponentRef<typeof View> | null>;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useThemeColors();

  // Keep the unfolded rail crisp & airy (no duplicate Deals/Holidays since Hub has them at top)
  const shown = useMemo(
    () =>
      tabs.filter((t) => {
        if (!rail) return !t.wideOnly;
        return t.name !== '(deals)' && t.name !== '(holidays)';
      }),
    [tabs, rail]
  );

  const activeRouteName: string | undefined = state.routes[state.index]?.name;
  const isInHub =
    activeRouteName === '(watch)' || activeRouteName === '(deals)' || activeRouteName === '(holidays)';
  const inMore = isInHub || activeRouteName === '(insights)';
  const visualActiveName = rail && isInHub ? '(watch)' : !rail && inMore ? 'more' : activeRouteName;
  // Folded phones: Watch, Deals, Holidays and Insights live behind a "More" item (the rail shows them directly)
  const [moreOpen, setMoreOpen] = useState(false);

  const [layouts, setLayouts] = useState<Record<string, ItemLayout>>({});
  const hasPositionedRef = useRef(false);

  const indicatorX = useSharedValue(0);
  const indicatorY = useSharedValue(0);
  const indicatorOpacity = useSharedValue(0);

  // Rail <-> bottom bar: app/(tabs)/_layout.tsx gives each shape its own bar (key), so it starts clean. The old reset here
  // ran on mount too and wiped the item positions just measured, so the active pill never showed (Oliver 9 Dec, Pixel Fold).

  const handleItemLayout = useCallback((name: string, layout: ItemLayout) => {
    setLayouts((prev) => {
      const existing = prev[name];
      if (
        existing &&
        Math.abs(existing.x - layout.x) < 0.5 &&
        Math.abs(existing.y - layout.y) < 0.5 &&
        Math.abs(existing.width - layout.width) < 0.5 &&
        Math.abs(existing.height - layout.height) < 0.5
      ) {
        return prev;
      }
      return { ...prev, [name]: layout };
    });
  }, []);

  const indicatorW = rail ? INDICATOR_W_RAIL : INDICATOR_W_BAR;

  useEffect(() => {
    if (!visualActiveName) return;
    const target = layouts[visualActiveName];
    if (!target) return;

    // Position the capsule directly behind the icon slot (top padding + centered horizontally)
    const itemPadTop = rail ? 4 : 5;
    const nextX = target.x + (target.width - indicatorW) / 2;
    const nextY = target.y + itemPadTop;

    if (!hasPositionedRef.current) {
      hasPositionedRef.current = true;
      indicatorX.value = nextX;
      indicatorY.value = nextY;
      indicatorOpacity.value = 1;
    } else {
      indicatorX.value = withSpring(nextX, SPRING_PILL);
      indicatorY.value = withSpring(nextY, SPRING_PILL);
      indicatorOpacity.value = 1;
    }
  }, [visualActiveName, layouts, rail, indicatorW, indicatorX, indicatorY, indicatorOpacity]);

  const glidingPillStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    transform: [{ translateX: indicatorX.value }, { translateY: indicatorY.value }],
  }));

  // 1.2.0 Android look: dark = photo-led cinema (direction A), light = Material You tonal (direction B)
  // Unfolded rail: frosted and see-through so the map and photos show softly behind it; the phone bar stays solid
  const frosted = rail && !!blurTarget;
  const m3Surface = rail
    ? frosted
      ? (isDark ? 'rgba(33, 26, 22, 0.42)' : 'rgba(255, 248, 243, 0.42)')
      : (isDark ? 'rgba(33, 26, 22, 0.80)' : 'rgba(255, 246, 240, 0.80)')
    : (isDark ? 'rgba(33, 26, 22, 0.97)' : 'rgba(255, 246, 240, 0.98)');
  const m3Outline = isDark ? 'rgba(255, 226, 209, 0.16)' : rail ? 'rgba(120, 68, 42, 0.10)' : 'rgba(120, 68, 42, 0.12)';
  // Android 12+: the active pill takes the phone's Material You wallpaper accent; icons keep StayOdds colours
  const [monet, setMonet] = useState<MaterialYouPalette | null>(null);
  useEffect(() => {
    let alive = true;
    loadMaterialYouPalette().then((p) => alive && setMonet(p)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  // Selected tab is always StayOdds orange: the wallpaper (Material You) colour came out pale blue or lilac and clashed
  void monet;
  const m3ActivePill = isDark ? 'rgba(255, 90, 36, 0.22)' : 'rgba(232, 80, 26, 0.13)';

  return (
    <View
      pointerEvents="box-none"
      style={
        rail
          ? [styles.railWrap, { top: insets.top + 14, bottom: insets.bottom + 14, left: insets.left + 10 }]
          : [styles.barWrap, { bottom: insets.bottom + 8, left: insets.left + 12, right: insets.right + 12 }]
      }
    >
      <View
        style={[
          styles.pill,
          rail ? styles.railPill : styles.barPill,
          {
            backgroundColor: m3Surface,
            borderColor: m3Outline,
          },
        ]}
      >
        {frosted ? (
          <BlurView
            pointerEvents="none"
            blurTarget={blurTarget}
            blurMethod="dimezisBlurViewSdk31Plus"
            intensity={70}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {/* Single spring-gliding rounded capsule indicator — never square, never flashes */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glidingIndicator,
            {
              width: indicatorW,
              height: INDICATOR_H,
              borderRadius: INDICATOR_RADIUS,
              backgroundColor: m3ActivePill,
            },
            glidingPillStyle,
          ]}
        />

        {shown.map((t) => {
          // On some cold starts the navigator's state arrives before every tab route is registered; rendering nothing
          // left an empty dark dock. Keep the button and fall back to plain navigation until the route exists.
          const route = state.routes.find((r: { name: string; key: string }) => r.name === t.name) || { key: '', name: t.name };
          const focused = visualActiveName === t.name;

          const onPress = () => {
            if (activeRouteName === t.name) return;
            selectionTick();
            if (emitter && route.key) {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (event?.defaultPrevented) return;
            }
            if (navigateToTab && route.key) {
              navigateToTab(route.key);
            } else {
              const href = TAB_HREF[t.name];
              if (href) router.navigate(href as never);
            }
          };

          const tint = focused ? (isDark ? '#FF7A47' : '#D9480F') : isDark ? 'rgba(255,255,255,0.62)' : '#736760';

          return (
            <TabItem
              key={t.name}
              tab={t}
              focused={focused}
              rail={rail}
              tint={tint}
              onPress={onPress}
              onLayoutItem={handleItemLayout}
            />
          );
        })}

        {!rail ? (
          <TabItem
            key="more"
            tab={MORE_TAB}
            focused={visualActiveName === 'more'}
            rail={false}
            tint={visualActiveName === 'more' ? (isDark ? '#FFFFFF' : '#7C2D12') : isDark ? 'rgba(255,255,255,0.72)' : '#5A4A42'}
            onPress={() => {
              selectionTick();
              setMoreOpen(true);
            }}
            onLayoutItem={handleItemLayout}
          />
        ) : null}
      </View>

      <Modal visible={moreOpen} transparent animationType="fade" onRequestClose={() => setMoreOpen(false)} statusBarTranslucent>
        <Pressable accessibilityRole="button" style={styles.moreScrim} onPress={() => setMoreOpen(false)} accessibilityLabel={tr('Close')}>
          <Pressable accessibilityRole="button"
            onPress={() => {}}
            style={[styles.moreSheet, { paddingBottom: insets.bottom + 18, backgroundColor: isDark ? dkTone('#1E1814') : '#FFF8F3' }]}
          >
            <View style={[styles.moreHandle, { backgroundColor: isDark ? 'rgba(255,255,255,0.25)' : 'rgba(60,30,15,0.2)' }]} />
            <Text style={[styles.moreTitle, { color: isDark ? '#FFFFFF' : '#1F1A16' }]}>{tr('More from StayOdds')}</Text>
            <View style={styles.moreGrid}>
              {MORE_ITEMS.map((it) => (
                <Pressable
                  key={it.key}
                  onPress={() => {
                    selectionTick();
                    setMoreOpen(false);
                    if (it.action) setTimeout(it.action, 300);
                    else router.navigate(it.href() as never);
                  }}
                  style={({ pressed }) => [
                    styles.moreTile,
                    { backgroundColor: isDark ? dkTone('#2A211B') : '#FFFFFF', borderColor: isDark ? 'rgba(255,226,209,0.13)' : '#EADFD3', opacity: pressed ? 0.85 : 1 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={tr(it.label)}
                >
                  <View style={[styles.moreIcon, { backgroundColor: it.colour }]}>
                    <Ionicons name={it.ion} size={22} color="#FFFFFF" />
                  </View>
                  <Text style={[styles.moreLabel, { color: isDark ? '#FFFFFF' : '#1F1A16' }]}>{tr(it.label)}</Text>
                  <Text style={[styles.moreSub, { color: isDark ? '#C9BBAF' : '#6B6158' }]} numberOfLines={2}>
                    {tr(it.sub)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
});

const MORE_TAB: FloatingTab = { name: 'more', label: 'More', ion: 'grid-outline', ionOn: 'grid', md: 'apps' };
const MORE_ITEMS: { key: string; label: string; sub: string; ion: keyof typeof Ionicons.glyphMap; colour: string; href: () => string; action?: () => void }[] = [
  { key: 'watch', label: 'Watch', sub: 'Our hotel films and travel shorts', ion: 'play', colour: '#E11D2E', href: routes.watch },
  { key: 'deals', label: 'Deals', sub: 'Codes, points cards and our kit', ion: 'pricetag', colour: '#E8501A', href: routes.deals },
  { key: 'holidays', label: 'Holidays', sub: 'Where to stay for Christmas, Easter and more', ion: 'gift', colour: '#0F766E', href: routes.holidays },
  { key: 'insights', label: 'Insights', sub: 'What guests love and complain about', ion: 'stats-chart', colour: '#1F3A5F', href: routes.insights },
  { key: 'byweather', label: 'By weather', sub: 'Hot, dry or snowy, month by month', ion: 'partly-sunny', colour: '#C2410C', href: () => '/by-weather' },
  { key: 'suggest', label: 'Suggest a hotel', sub: "Missing one? We'll add it with its score", ion: 'add-circle', colour: '#0F766E', href: () => '', action: () => openSuggestHotel() },
  { key: 'feedback', label: 'Feedback', sub: 'Feature ideas or something not working', ion: 'chatbubble-ellipses', colour: '#1F1A16', href: () => '', action: () => openFeedback() },
  // the Guide on every device: Home's shortcut chips, its only door, are hidden on big tablets (QA 12 Dec 2026)
  { key: 'guide', label: 'Guide', sub: 'How StayOdds works, the tours and tips again', ion: 'help-circle', colour: '#C2410C', href: () => '', action: () => openGuide() },
  // StayOdds inside ChatGPT, Claude, Gemini and Grok (Oliver 15 Dec)
  { key: 'connectai', label: 'Connect AI', sub: 'Use StayOdds in ChatGPT, Claude, Gemini or Grok', ion: 'sparkles', colour: '#1F1A16', href: () => '/connect-ai' },
  // everything you can change, in one place (Oliver 14 Dec)
  { key: 'settings', label: 'Settings', sub: 'Look, language, °C or °F, currency, home time', ion: 'settings', colour: '#6B5BD6', href: () => '/settings' },
];

const TAB_HREF: Record<string, string> = {
  '(trip)': '/',
  '(trips)': '/my-trips',
  '(explore)': '/explore',
  '(map)': '/map',
  '(compare)': '/compare',
  '(holidays)': '/holidays',
  '(insights)': '/insights',
  '(watch)': '/watch',
  '(deals)': '/deals',
};

const styles = StyleSheet.create({
  railWrap: {
    position: 'absolute',
    width: ANDROID_RAIL_PILL,
    justifyContent: 'center',
    zIndex: 20,
    elevation: 20,
  },
  barWrap: { position: 'absolute', height: ANDROID_BAR_HEIGHT + 4, zIndex: 20, elevation: 20 },
  pill: {
    position: 'relative',
    borderRadius: 36,
    borderWidth: 1,
    elevation: 3,
    shadowColor: '#1A110B',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    overflow: 'hidden',
  },
  railPill: {
    paddingVertical: 14,
    gap: 8,
    alignItems: 'center',
  },
  barPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
  },
  glidingIndicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  railItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: ANDROID_RAIL_PILL - 10,
    paddingVertical: 4,
    borderRadius: 18,
    overflow: 'hidden',
  },
  barItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderRadius: 20,
    overflow: 'hidden',
  },
  itemInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  railIndicatorSlot: {
    width: INDICATOR_W_RAIL,
    height: INDICATOR_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barIndicatorSlot: {
    width: INDICATOR_W_BAR,
    height: INDICATOR_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, fontFamily: Fonts.sansBold, letterSpacing: 0.1 },
  moreScrim: { flex: 1, backgroundColor: 'rgba(10,6,4,0.55)', justifyContent: 'flex-end' },
  moreSheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 10 },
  moreHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 14 },
  moreTitle: { fontSize: 20, fontFamily: Fonts.sansBold, fontWeight: '900', marginBottom: 14, marginLeft: 4 },
  moreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moreTile: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 20, padding: 14, gap: 6, minHeight: 128 },
  moreIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  moreLabel: { fontSize: 16, fontWeight: '900' },
  moreSub: { fontSize: 12.5, lineHeight: 17 },
});
