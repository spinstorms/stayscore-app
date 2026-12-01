import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightImpact, selectionTick } from '../lib/haptics';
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
 * - Folded phones: Material 3 tonal-pill floating dock with active icon capsule & native ink ripples
 * - Unfolded foldables / tablets: Material 3 Left Navigation Rail with Trips expressive FAB pill & full hub tabs
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FloatingTabBar({ state, tabs, rail }: { state: any; tabs: FloatingTab[]; rail: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const shown = tabs.filter((t) => rail || !t.wideOnly);

  const m3Surface = isDark ? 'rgba(29, 25, 22, 0.97)' : 'rgba(252, 247, 241, 0.97)';
  const m3Outline = isDark ? 'rgba(255, 226, 209, 0.12)' : 'rgba(120, 68, 42, 0.12)';
  const m3ActivePill = isDark ? 'rgba(255, 122, 71, 0.24)' : 'rgba(232, 80, 26, 0.16)';
  const m3Ripple = isDark ? 'rgba(255, 138, 92, 0.22)' : 'rgba(232, 80, 26, 0.14)';

  return (
    <View
      pointerEvents="box-none"
      style={
        rail
          ? [styles.railWrap, { top: insets.top + 10, bottom: insets.bottom + 10, left: insets.left + 10 }]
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
          const focused = state.routes[state.index]?.name === t.name;
          const isTrips = t.name === '(trips)';
          const onPress = () => {
            if (!focused) {
              if (isTrips) lightImpact();
              else selectionTick();
              const href = TAB_HREF[t.name];
              if (href) router.navigate(href as never);
            }
          };

          const iconColor = focused
            ? colors.accent
            : isTrips
              ? isDark
                ? '#FF8A5C'
                : '#D94816'
              : colors.inkMuted;

          return (
            <Pressable
              key={t.name}
              onPress={onPress}
              android_ripple={
                Platform.OS === 'android'
                  ? { color: m3Ripple, borderless: false, radius: rail ? 34 : 38 }
                  : undefined
              }
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={t.label}
              style={({ pressed }) => [
                rail ? styles.railItem : styles.barItem,
                pressed && { transform: [{ scale: 0.94 }] },
              ]}
            >
              {/* Material 3 Expressive Tonal Indicator Pill behind icon */}
              <View
                style={[
                  rail ? styles.railIndicator : styles.barIndicator,
                  focused && { backgroundColor: m3ActivePill },
                  !focused && isTrips && {
                    backgroundColor: isDark ? 'rgba(232, 80, 26, 0.16)' : 'rgba(232, 80, 26, 0.10)',
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(255, 138, 92, 0.42)' : 'rgba(232, 80, 26, 0.30)',
                  },
                ]}
              >
                <Ionicons
                  name={focused || isTrips ? t.ionOn : t.ion}
                  size={focused ? 21 : 20}
                  color={iconColor}
                />
              </View>
              <Text
                style={[
                  styles.label,
                  {
                    color: focused ? colors.accent : isTrips ? iconColor : colors.inkMuted,
                    fontWeight: focused ? '800' : '600',
                  },
                ]}
                numberOfLines={1}
              >
                {t.label}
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
  railWrap: { position: 'absolute', width: ANDROID_RAIL_PILL, justifyContent: 'center', zIndex: 20, elevation: 20 },
  barWrap: { position: 'absolute', height: ANDROID_BAR_HEIGHT + 4, zIndex: 20, elevation: 20 },
  pill: {
    borderRadius: 32,
    borderWidth: 1,
    elevation: 10,
    shadowColor: '#1A110B',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    overflow: 'hidden',
  },
  railPill: { flex: 1, paddingVertical: 14, justifyContent: 'space-evenly', alignItems: 'center' },
  barPill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 6 },
  railItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: ANDROID_RAIL_PILL - 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 3,
    overflow: 'hidden',
  },
  barItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderRadius: 22,
    gap: 2,
    overflow: 'hidden',
  },
  railIndicator: {
    width: 52,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barIndicator: {
    width: 54,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 10.5, fontFamily: Fonts.sansBold, letterSpacing: 0.1 },
});
