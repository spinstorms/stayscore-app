import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { useThemeColors } from '../lib/theme';
import { GlassSurface } from './GlassSurface';

export type HubSection = 'watch' | 'deals' | 'holidays';

const ITEMS: { key: HubSection; label: string; icon: keyof typeof Ionicons.glyphMap; route: () => string }[] = [
  { key: 'watch', label: 'Watch', icon: 'play-circle-outline', route: routes.watch },
  { key: 'deals', label: 'Deals', icon: 'pricetag-outline', route: routes.deals },
  { key: 'holidays', label: 'Holidays', icon: 'gift-outline', route: routes.holidays },
];

/**
 * Sliding Liquid Glass segmented switcher for Watch · Deals · Holidays.
 * Mirrors the fluid sliding selection pill feel of the native iOS 26/27 tab rail.
 */
export function UnchartedHubBar({ active }: { active: HubSection }) {
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const [barW, setBarW] = useState(0);
  const activeIndex = ITEMS.findIndex((i) => i.key === active);
  const translateX = useSharedValue(0);

  const PAD = 4;
  const segW = barW > 0 ? (barW - PAD * 2) / ITEMS.length : 0;

  useEffect(() => {
    if (segW > 0) {
      translateX.value = withSpring(activeIndex * segW, {
        damping: 22,
        stiffness: 260,
        mass: 0.7,
      });
    }
  }, [activeIndex, segW, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== barW) {
      setBarW(w);
      translateX.value = activeIndex * ((w - PAD * 2) / ITEMS.length);
    }
  };

  return (
    <View style={styles.outer} onLayout={onLayout}>
      <GlassSurface
        style={styles.pill}
        fallbackBackground={isDark ? 'rgba(30, 28, 26, 0.92)' : 'rgba(255, 255, 255, 0.92)'}
        fallbackBorderColor={colors.border}
        tintColor={isDark ? 'rgba(30, 28, 26, 0.55)' : 'rgba(255, 255, 255, 0.7)'}
        colorScheme={isDark ? 'dark' : 'light'}
        interactive
      >
        {segW > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slider,
              {
                width: segW,
                backgroundColor: colors.accent,
              },
              indicatorStyle,
            ]}
          />
        ) : null}

        {ITEMS.map((item) => {
          const isOn = item.key === active;
          return (
            <Pressable
              key={item.key}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: isOn }}
              onPress={() => {
                if (isOn) return;
                lightImpact();
                router.replace(item.route() as never);
              }}
            >
              <Ionicons
                name={item.icon}
                size={15}
                color={isOn ? '#FFFFFF' : colors.inkSecondary}
              />
              <Text
                style={[
                  styles.label,
                  { color: isOn ? '#FFFFFF' : colors.inkPrimary },
                  isOn && { fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                {t(item.label)}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    marginBottom: 12,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 999,
    position: 'relative',
    overflow: 'hidden',
  },
  slider: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 999,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
    zIndex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});
