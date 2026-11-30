import { Stack } from 'expo-router';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdaptiveLayout, useAndroidBarSpace, useTabSideInsetStyle } from '../lib/layout';
import { Colors, Fonts, useThemeColors, type ThemePalette } from '../lib/theme';

type Tone = 'default' | 'uncharted' | 'sand' | 'band' | 'bandSand' | 'map';

function resolveTone(tone: Tone, colors: ThemePalette) {
  switch (tone) {
    case 'uncharted':
      return { header: colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: colors.uncharted };
    case 'sand':
      return { header: colors.sand, tint: colors.accentDark, title: colors.inkPrimary, bg: colors.sand };
    case 'band':
      return { header: colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: colors.bgCanvas };
    case 'bandSand':
      return { header: colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: colors.sand };
    case 'map':
      return { header: '#07131A', tint: '#FFFFFF', title: '#FFFFFF', bg: '#07131A' };
    default:
      return { header: colors.bgWhite, tint: colors.accent, title: colors.inkPrimary, bg: colors.bgCanvas };
  }
}

export const TONES: Record<Tone, { header: string; tint: string; title: string; bg: string }> = {
  default: { header: Colors.bgWhite, tint: Colors.accent, title: Colors.inkPrimary, bg: Colors.bgCanvas },
  uncharted: { header: Colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: Colors.uncharted },
  sand: { header: Colors.sand, tint: Colors.accentDark, title: Colors.inkPrimary, bg: Colors.sand },
  band: { header: Colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: Colors.bgCanvas },
  bandSand: { header: Colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: Colors.sand },
  map: { header: '#07131A', tint: '#FFFFFF', title: '#FFFFFF', bg: '#07131A' },
};

export function StayOddsWordmark() {
  const { colors } = useThemeColors();
  return (
    <View style={styles.brandRow}>
      <Image source={require('../assets/images/stayodds-logo-white.png')} style={styles.brandLogo} accessibilityIgnoresInvertColors />
      <Text style={[styles.wordmark, { color: colors.inkPrimary }]}>
        StayOdds<Text style={[styles.wordmarkDot, { color: colors.coral }]}>.</Text>
      </Text>
    </View>
  );
}

/**
 * The native Stack each tab lives in. Native headers move into the iPhone Duo rail
 * automatically; the side padding keeps screen content clear of the rail and notches.
 */
export function TabStack({
  screen,
  title,
  wordmark,
  hideHeader,
  tone,
}: {
  screen: string;
  title: string;
  wordmark?: boolean;
  hideHeader?: boolean;
  tone?: Tone;
}) {
  const { colors } = useThemeColors();
  const t = resolveTone(tone ?? 'default', colors);
  const sidePadding = useTabSideInsetStyle();
  const barSpace = useAndroidBarSpace();
  const insets = useSafeAreaInsets();
  const { isSplitScreen } = useAdaptiveLayout();
  const compactChrome = hideHeader || (process.env.EXPO_OS !== 'ios' && isSplitScreen);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.header },
        headerTintColor: t.tint,
        headerTitleStyle: { fontWeight: '700', color: t.title, fontFamily: Fonts.sansBold },
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        headerShown: !compactChrome,
        contentStyle: {
          backgroundColor: t.bg,
          ...(hideHeader ? null : sidePadding),
          ...(compactChrome && !hideHeader ? { paddingTop: insets.top } : null),
          ...(process.env.EXPO_OS === 'android' && isSplitScreen && !hideHeader ? { paddingBottom: insets.bottom } : null),
          ...(barSpace && !hideHeader ? { paddingBottom: barSpace } : null),
        },
      }}
    >
      <Stack.Screen
        name={screen}
        options={{ title, headerTitle: wordmark ? () => <StayOddsWordmark /> : title }}
      />
    </Stack>
  );
}

const styles = StyleSheet.create({
  brandLogo: { width: 26, height: 26, borderRadius: 7, marginRight: 7 },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  wordmark: { fontSize: 23, fontFamily: Fonts.serifBold, fontWeight: '800', color: Colors.inkPrimary, letterSpacing: -0.6 },
  wordmarkDot: { color: Colors.coral, fontSize: 27, fontWeight: '900' },
});
