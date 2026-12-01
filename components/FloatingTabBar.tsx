import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightImpact } from '../lib/haptics';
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
 * Android's adaptive floating tab bar:
 * - Folded phones: clean 5-tab floating pill matching iOS (Home, Explore, Map, Compare, Insights)
 * - Unfolded foldables / tablets: left floating navigation rail with Watch, Deals, and Holidays included
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FloatingTabBar({ state, tabs, rail }: { state: any; tabs: FloatingTab[]; rail: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const shown = tabs.filter((t) => rail || !t.wideOnly);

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
            backgroundColor: isDark ? 'rgba(30, 28, 26, 0.96)' : 'rgba(255, 255, 255, 0.96)',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 43, 51, 0.06)',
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
              lightImpact();
              const href = TAB_HREF[t.name];
              if (href) router.navigate(href as never);
            }
          };
          return (
            <Pressable
              key={t.name}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={t.label}
              style={[
                rail ? styles.railItem : styles.barItem,
                focused && { backgroundColor: colors.accentSoft },
                !focused && isTrips && {
                  backgroundColor: isDark ? 'rgba(232, 80, 26, 0.22)' : 'rgba(232, 80, 26, 0.13)',
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(255, 122, 71, 0.45)' : 'rgba(232, 80, 26, 0.35)',
                },
              ]}
            >
              <Ionicons
                name={focused || isTrips ? t.ionOn : t.ion}
                size={22}
                color={focused || isTrips ? colors.accent : colors.inkMuted}
              />
              <Text
                style={[styles.label, { color: focused || isTrips ? colors.accent : colors.inkMuted }]}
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
  barWrap: { position: 'absolute', height: ANDROID_BAR_HEIGHT, zIndex: 20, elevation: 20 },
  pill: {
    borderRadius: 28,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  railPill: { flex: 1, paddingVertical: 14, justifyContent: 'space-evenly', alignItems: 'center' },
  barPill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4 },
  railItem: { alignItems: 'center', justifyContent: 'center', width: ANDROID_RAIL_PILL - 12, paddingVertical: 8, borderRadius: 18, gap: 2 },
  barItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, borderRadius: 18, gap: 1 },
  label: { fontSize: 11, fontFamily: Fonts.sansBold, fontWeight: '700' },
});
