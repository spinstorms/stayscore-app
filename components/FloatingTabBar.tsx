import { MaterialIcons } from '@expo/vector-icons';
import { Ionicons } from '../lib/SystemIcon';
import { useRouter } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { MoreSheet } from './MoreSheet';
import { Text } from '../lib/TText';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from '../lib/safeArea';
import { selectionTick } from '../lib/haptics';
import { getLanguage, t as tr } from '../lib/i18n';
import { ANDROID_BAR_HEIGHT, ANDROID_RAIL_PILL } from '../lib/layout';
import { Fonts, useThemeColors, floatLight } from '../lib/theme';
import { loadMaterialYouPalette, type MaterialYouPalette } from '../lib/widgetSync';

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

// the rail is icons only, like the iPhone's and Material 3 Expressive's floating toolbar (Oliver, 28 Dec 2026)
const INDICATOR_W_RAIL = 44;
const INDICATOR_H_RAIL = 44;
const INDICATOR_W_BAR = 46;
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

  const labelText = tab.label;
  // seven names share a phone's width: the languages with long words get a shorter one and a slightly smaller row (all the
  // same size), so none is cut ("Penerbang…", 30 Dec 2026)
  const lang = getLanguage();
  const short = SHORT_NAMES[lang]?.[labelText] ?? labelText;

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
          {tab.md ? <MaterialIcons name={tab.md} size={rail ? 25 : focused ? 24 : 23} color={tint} /> : <Ionicons name={focused ? tab.ionOn : tab.ion} size={focused ? 21 : 20} color={tint} />}
        </Animated.View>
        {/* the name stays for screen readers (accessibilityLabel above) */}
        {rail ? null : (
          <Text
            style={[
              styles.label,
              {
                color: tint,
                fontSize: SHORT_NAMES[lang] ? 10.5 : 11,
                fontWeight: focused ? '800' : '600',
              },
            ]}
            numberOfLines={1}
            // seven names share the width: with Android's largest text they ran into each other ("Compa.", 2 Jan 2027)
            maxFontSizeMultiplier={1.1}
          >
            {short}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
});

/**
 * Android's Material 3 Expressive adaptive navigation:
 * - Folded phones: Material 3 floating pill dock with Reanimated spring-gliding rounded capsule
 * - Unfolded foldables / tablets: a slim, vertically centered rail: the same five, then Flights and More.
 */
export const FloatingTabBar = memo(function FloatingTabBar({
  state,
  tabs,
  rail,
  navigateToTab,
  emitter,
  blurTarget,
  over,
  go,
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
  /** a page is open over the tabs (components/PageRail.tsx): which button is lit, and how to leave the page for a tab */
  over?: 'flights' | 'more' | 'page';
  go?: (href: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useThemeColors();

  // the same five on both shapes; the rail adds Flights, and More opens the rest (Oliver, 27 Dec 2026)
  const shown = useMemo(
    () =>
      tabs.filter((t) => {
        return !t.wideOnly;
      }),
    [tabs]
  );

  const activeRouteName: string | undefined = state.routes[state.index]?.name;
  const isInHub =
    activeRouteName === '(watch)' || activeRouteName === '(deals)' || activeRouteName === '(holidays)';
  const inMore = isInHub || activeRouteName === '(insights)';
  const visualActiveName = over === 'flights' || over === 'more' ? over : inMore ? 'more' : activeRouteName;
  // Watch, Deals, Holidays and Insights live behind "More", folded and open (Oliver, 27 Dec 2026: "the more button, which has
  // like the deals and stuff ... I just can't find now": the rail had none)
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
    const itemPadTop = rail ? 2 : 5;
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
      ? (isDark ? 'rgba(33, 26, 22, 0.42)' : 'rgba(255, 255, 255, 0.20)')
      : // see-through without a live blur, which made the Fold slow (22 Dec 2026): Explore puts a still, blurred piece of its
        // photo behind the rail instead (ExploreSpotlight), so it reads as frosted glass (Oliver, 28 Dec 2026)
        (isDark ? (visualActiveName === '(map)' ? 'rgba(24, 19, 16, 0.86)' : 'rgba(24, 19, 16, 0.55)') : visualActiveName === '(map)' ? 'rgba(255, 255, 255, 0.90)' : 'rgba(255, 255, 255, 0.50)')
    : (isDark ? 'rgba(33, 26, 22, 0.97)' : floatLight(0.98));
  const m3Outline = isDark ? 'rgba(255, 226, 209, 0.16)' : rail ? 'rgba(255, 255, 255, 0.75)' : 'rgba(120, 68, 42, 0.12)';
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
  const m3ActivePill = rail && !isDark ? 'rgba(255, 236, 226, 0.88)' : isDark ? 'rgba(255, 90, 36, 0.22)' : 'rgba(232, 80, 26, 0.13)';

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
            // the tint paints its own white on top of the blur, stronger with the intensity: this pair keeps the photo showing
            // through, like the iPhone's glass (Oliver, 28 Dec 2026: "I want it to be see-through")
            intensity={34}
            tint={isDark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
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
              height: rail ? INDICATOR_H_RAIL : INDICATOR_H,
              borderRadius: rail ? INDICATOR_H_RAIL / 2 : INDICATOR_RADIUS,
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
            if (activeRouteName === t.name && !over) {
              // the page's own answer to a second tap (Trips goes back to all the trips), as on iPhone
              if (emitter && route.key) emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              return;
            }
            selectionTick();
            if (go) {
              go(TAB_HREF[t.name] ?? '/');
              return;
            }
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

          const tint = focused ? (isDark ? '#FF7A47' : '#D9480F') : isDark ? (rail ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.62)') : rail ? '#1B1A17' : '#736760';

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

        {/* Flights is a page over the tabs, not one of them: you need it on the day you fly (Oliver, 27 Dec 2026) */}
        {/* on the folded screen too, where the header has Insights instead (Oliver, 28 Dec 2026: "that needs to be reflected on
            the outside screen") */}
        {(
          <TabItem
            key="flights"
            tab={{ ...FLIGHTS_TAB, label: tr('Flights') }}
            focused={over === 'flights'}
            rail={rail}
            tint={over === 'flights' ? (isDark ? '#FF7A47' : '#D9480F') : isDark ? (rail ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.62)') : rail ? '#1B1A17' : '#736760'}
            onPress={() => {
              if (over === 'flights') return;
              selectionTick();
              router.push('/flights' as never);
            }}
            onLayoutItem={handleItemLayout}
          />
        )}
          <TabItem
            key="more"
            tab={{ ...MORE_TAB, label: tr('More') }}
            focused={visualActiveName === 'more'}
            rail={rail}
            tint={visualActiveName === 'more' ? (isDark ? '#FF7A47' : '#D9480F') : isDark ? (rail ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.62)') : rail ? '#1B1A17' : '#736760'}
            onPress={() => {
              selectionTick();
              setMoreOpen(true);
            }}
            onLayoutItem={handleItemLayout}
          />
      </View>

      <MoreSheet visible={moreOpen} onClose={() => setMoreOpen(false)} />
    </View>
  );
});

const SHORT_NAMES: Partial<Record<string, Record<string, string>>> = {
  de: { Vergleichen: 'Vergleich' },
  id: { Penerbangan: 'Pesawat' },
};
const FLIGHTS_TAB: FloatingTab = { name: 'flights', label: 'Flights', ion: 'airplane-outline', ionOn: 'airplane', md: 'flight' };
const MORE_TAB: FloatingTab = { name: 'more', label: 'More', ion: 'grid-outline', ionOn: 'grid', md: 'apps' };

const TAB_HREF: Record<string, string> = {
  '(trip)': '/',
  '(trips)': '/my-trips',
  '(explore)': '/explore',
  '(map)': '/hotel-map',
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
    paddingVertical: 6,
    gap: 2,
    alignItems: 'center',
    // an outside shadow only: elevation's shows through the glass as a grey smudge
    elevation: 0,
    shadowOpacity: 0,
    boxShadow: '0 6px 22px rgba(20, 14, 10, 0.24)',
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
    width: ANDROID_RAIL_PILL - 8,
    height: 48,
    paddingVertical: 2,
    borderRadius: 24,
    overflow: 'hidden',
  },
  barItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderRadius: 20,
  },
  itemInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  railIndicatorSlot: {
    width: INDICATOR_W_RAIL,
    height: INDICATOR_H_RAIL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barIndicatorSlot: {
    width: INDICATOR_W_BAR,
    height: INDICATOR_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, fontFamily: Fonts.sansBold, letterSpacing: 0, marginHorizontal: -8, paddingHorizontal: 2, textAlign: 'center' },
});
