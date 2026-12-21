import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutChangeEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../lib/TText';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { useThemeColors } from '../lib/theme';
import { GlassSurface } from './GlassSurface';
import { dkTone } from '../lib/appearance';

export type HubSection = 'watch' | 'deals' | 'holidays';

const ITEMS: { key: HubSection; label: string; icon: keyof typeof Ionicons.glyphMap; route: () => string }[] = [
  { key: 'watch', label: 'Watch', icon: 'play-circle-outline', route: routes.watch },
  { key: 'deals', label: 'Deals', icon: 'pricetag-outline', route: routes.deals },
  { key: 'holidays', label: 'Holidays', icon: 'calendar-outline', route: routes.holidays },
];

/**
 * Consistent floating Apple Liquid Glass segmented switcher for Watch · Deals · Holidays.
 * Automatically clears the status bar and iPadOS/foldable floating top-left toolbar.
 */
export function UnchartedHubBar({
  active,
  onSelect,
  onOrange = false,
}: {
  active: HubSection;
  onSelect?: (section: HubSection) => void;
  onOrange?: boolean;
}) {
  const router = useRouter();
  const { isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [barW, setBarW] = useState(0);
  const activeIndex = ITEMS.findIndex((i) => i.key === active);
  const translateX = useSharedValue(0);

  const PAD = 4;
  const segW = barW > 0 ? (barW - PAD * 2) / ITEMS.length : 0;
  const compact = barW > 0 && barW < 340;
  // Android: the page (TabStack) already clears the status bar, with a header on phones or top padding on open
  // foldables, so adding it again left an empty band above the bar (Material 3 audit 21 Dec, Pixel Fold)
  const topPad = process.env.EXPO_OS === 'android' ? 4 : Math.max(insets.top, 8) + (width >= 580 ? 52 : 6);

  useEffect(() => {
    if (segW > 0) {
      translateX.value = withSpring(activeIndex * segW, {
        damping: 20,
        stiffness: 240,
        mass: 0.72,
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

  const sliderBg = onOrange ? '#FFFFFF' : isDark ? '#F5F2EC' : '#1D1916';
  const activeText = onOrange ? '#C2410C' : isDark ? dkTone('#1D1916') : '#FFFFFF';
  const ink = onOrange ? '#FFFFFF' : isDark ? '#F5F2EC' : '#1B1A17';
  const sub = onOrange ? 'rgba(255,255,255,0.88)' : isDark ? '#B9AFA4' : '#575049';

  return (
    <View style={[styles.outer, { paddingTop: topPad }]} onLayout={onLayout}>
      <GlassSurface
        style={styles.pill}
        fallbackBackground={onOrange ? 'rgba(130, 32, 6, 0.30)' : isDark ? 'rgba(34, 30, 27, 0.78)' : 'rgba(255, 255, 255, 0.76)'}
        fallbackBorderColor={onOrange ? 'rgba(255,255,255,0.32)' : isDark ? 'rgba(255,255,255,0.12)' : 'rgba(29, 25, 22, 0.10)'}
        tintColor={onOrange ? 'rgba(130, 32, 6, 0.32)' : isDark ? 'rgba(34, 30, 27, 0.65)' : 'rgba(255, 255, 255, 0.68)'}
        colorScheme={onOrange || isDark ? 'dark' : 'light'}
        interactive
      >
        {segW > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slider,
              {
                width: segW,
                backgroundColor: sliderBg,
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
              style={[styles.tab, compact && styles.tabCompact]}
              accessibilityRole="tab"
              accessibilityState={{ selected: isOn }}
              onPress={() => {
                if (isOn) return;
                lightImpact();
                if (onSelect) {
                  onSelect(item.key);
                } else {
                  router.replace(item.route() as never);
                }
              }}
            >
              <Ionicons
                name={item.icon}
                size={compact ? 14 : 15}
                color={isOn ? activeText : sub}
              />
              <Text
                style={[
                  styles.label,
                  compact && styles.labelCompact,
                  { color: isOn ? activeText : ink },
                  isOn && { fontWeight: '800' },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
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
    maxWidth: 520,
    alignSelf: 'center',
    marginBottom: 10,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  slider: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 20,
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingVertical: 8,
    paddingHorizontal: 6,
    zIndex: 1,
  },
  tabCompact: {
    gap: 3,
    paddingHorizontal: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  labelCompact: {
    fontSize: 11.5,
  },
});
