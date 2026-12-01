import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectionTick } from '../lib/haptics';
import { ANDROID_BAR_HEIGHT, ANDROID_RAIL_PILL } from '../lib/layout';
import { Fonts, useThemeColors } from '../lib/theme';

export type FloatingTab = {
  name: string;
  label: string;
  ion: keyof typeof Ionicons.glyphMap;
  ionOn: keyof typeof Ionicons.glyphMap;
  wideOnly?: boolean;
};

/**
 * Android's Material 3 Expressive adaptive navigation:
 * - Folded phones: Material 3 floating pill dock with smooth rounded active capsule & native ripples
 * - Unfolded foldables / tablets: Compact, vertically centered Material 3 Navigation Rail (7 items,
 *   no duplicate Deals/Holidays — Hub opens the Watch · Deals · Holidays top switcher) with unified
 *   smooth-pill active state parity across every tab.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FloatingTabBar({ state, tabs, rail }: { state: any; tabs: FloatingTab[]; rail: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useThemeColors();

  // Keep the unfolded rail crisp & airy (no duplicate Deals/Holidays since Hub has them at top)
  const shown = tabs.filter((t) => {
    if (!rail) return !t.wideOnly;
    return t.name !== '(deals)' && t.name !== '(holidays)';
  });

  const activeRouteName = state.routes[state.index]?.name;
  const isInHub =
    activeRouteName === '(watch)' || activeRouteName === '(deals)' || activeRouteName === '(holidays)';

  const m3Surface = isDark ? 'rgba(29, 25, 22, 0.96)' : 'rgba(252, 247, 241, 0.97)';
  const m3Outline = isDark ? 'rgba(255, 226, 209, 0.13)' : 'rgba(120, 68, 42, 0.12)';
  const m3ActivePill = isDark ? 'rgba(232, 80, 26, 0.24)' : 'rgba(232, 80, 26, 0.15)';
  const m3Ripple = isDark ? 'rgba(255, 138, 92, 0.22)' : 'rgba(232, 80, 26, 0.14)';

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
        {shown.map((t) => {
          const route = state.routes.find((r: { name: string }) => r.name === t.name);
          if (!route) return null;
          const focused =
            activeRouteName === t.name || (rail && t.name === '(watch)' && isInHub);
          const onPress = () => {
            if (activeRouteName !== t.name) {
              selectionTick();
              const href = TAB_HREF[t.name];
              if (href) router.navigate(href as never);
            }
          };

          const tint = focused ? colors.accent : colors.inkMuted;

          return (
            <Pressable
              key={t.name}
              onPress={onPress}
              android_ripple={
                Platform.OS === 'android'
                  ? { color: m3Ripple, borderless: true, radius: 28 }
                  : undefined
              }
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={rail && t.name === '(watch)' ? 'Hub' : t.label}
              style={({ pressed }) => [
                rail ? styles.railItem : styles.barItem,
                pressed && { transform: [{ scale: 0.94 }] },
              ]}
            >
              {/* Smooth full-capsule Material 3 active indicator (identical across all tabs) */}
              <View
                style={[
                  rail ? styles.railIndicator : styles.barIndicator,
                  focused && { backgroundColor: m3ActivePill },
                ]}
              >
                <Ionicons
                  name={focused ? t.ionOn : t.ion}
                  size={focused ? 21 : 20}
                  color={tint}
                />
              </View>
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
                {rail && t.name === '(watch)' ? 'Hub' : t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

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
    borderRadius: 36,
    borderWidth: 1,
    elevation: 10,
    shadowColor: '#1A110B',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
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
  railItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: ANDROID_RAIL_PILL - 10,
    paddingVertical: 4,
    gap: 3,
  },
  barItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    gap: 2,
  },
  railIndicator: {
    width: 50,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barIndicator: {
    width: 52,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 10.5, fontFamily: Fonts.sansBold, letterSpacing: 0.1 },
});
