import { useAnimationsOff } from '../lib/reduceMotion';
import { ScreenEnter } from './Motion';
import { Stack } from 'expo-router';
import { dkTone } from '../lib/appearance';
import React from 'react';
import { Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useAdaptiveLayout, useAndroidBarSpace, useTabSideInsetStyle } from '../lib/layout';
import { Colors, Fonts, useThemeColors, type ThemePalette } from '../lib/theme';

type Tone = 'default' | 'hub' | 'uncharted' | 'sand' | 'band' | 'bandSand' | 'map';

function resolveTone(tone: Tone, colors: ThemePalette) {
  switch (tone) {
    case 'hub': {
      // Watch / Deals / Holidays: the frame (status bar strip, rail gutter, header) is the page colour, so there's
      // no orange border around a dark page; orange stays as the accent inside the page.
      const dark = colors.bgCanvas !== Colors.bgCanvas;
      const page = dark ? dkTone(HUB_PAGE.dark) : HUB_PAGE.light;
      return { header: page, tint: colors.uncharted, title: dark ? '#F5EEE8' : '#1F1A16', bg: page };
    }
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
      return { header: colors.bgCanvas !== Colors.bgCanvas ? colors.bgWhite : colors.sand, tint: colors.accent, title: colors.inkPrimary, bg: colors.bgCanvas };
  }
}

/** Page colour shared by the Watch, Deals and Holidays screens: warm espresso at night, cream by day. */
export const HUB_PAGE = { dark: '#17120F', light: '#FBF7F2' };

export const TONES: Record<Tone, { header: string; tint: string; title: string; bg: string }> = {
  hub: { header: HUB_PAGE.light, tint: Colors.uncharted, title: '#1F1A16', bg: HUB_PAGE.light },
  default: { header: Colors.sand, tint: Colors.accent, title: Colors.inkPrimary, bg: Colors.bgCanvas },
  uncharted: { header: Colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: Colors.uncharted },
  sand: { header: Colors.sand, tint: Colors.accentDark, title: Colors.inkPrimary, bg: Colors.sand },
  band: { header: Colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: Colors.bgCanvas },
  bandSand: { header: Colors.uncharted, tint: '#FFFFFF', title: '#FFFFFF', bg: Colors.sand },
  map: { header: '#07131A', tint: '#FFFFFF', title: '#FFFFFF', bg: '#07131A' },
};

/** `big`: in place of a page's title (the full Home) */
export function StayOddsWordmark({ big, white }: { big?: boolean; /** over a photo */ white?: boolean } = {}) {
  const { colors } = useThemeColors();
  // a phone or a folded one on Android has four buttons on this line
  const { width } = useWindowDimensions();
  const tight = Platform.OS === 'android' && width < 500;
  return (
    <View style={styles.brandRow}>
      <Image source={require('../assets/images/stayodds-logo-white.png')} style={[styles.brandLogo, big && (tight ? { width: 28, height: 28, borderRadius: 7, marginRight: 6 } : { width: 34, height: 34, borderRadius: 9, marginRight: 9 })]} accessibilityIgnoresInvertColors />
      <Text style={[styles.wordmark, { color: white ? '#FFFFFF' : colors.inkPrimary }, white && { textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 7, textShadowOffset: { width: 0, height: 1 } }, big && { fontSize: tight ? 24 : 30, lineHeight: 40 }]} numberOfLines={1} maxFontSizeMultiplier={1.25}>
        StayOdds<Text style={[styles.wordmarkDot, { color: white ? '#FF7A3D' : colors.coral }, big && { fontSize: tight ? 27 : 34 }]}>.</Text>
      </Text>
    </View>
  );
}

/**
 * The frame every tab page sits in. A page that takes the whole screen for a while (Compare's map on a closed phone) has to
 * hand this back when it stops: options set on a screen stay until others replace them, so unfolding on Compare left the
 * heading under the clock and the page under the rail (28 Dec 2026).
 */
export function useTabFrame({ hideHeader, transparentHeader, tone, scrollEdge, back }: {
  back?: 'sand' | 'night'; scrollEdge?: 'soft' | 'hidden'; hideHeader?: boolean; transparentHeader?: boolean; tone?: Tone;
}) {
  const { colors } = useThemeColors();
  const animationsOff = useAnimationsOff();
  const t = resolveTone(tone ?? 'default', colors);
  const sidePadding = useTabSideInsetStyle();
  const barSpace = useAndroidBarSpace();
  const insets = useSafeAreaInsets();
  const { isSplitScreen } = useAdaptiveLayout();
  const iosTransparent = process.env.EXPO_OS === 'ios' && Boolean(transparentHeader);
  const iosBand = process.env.EXPO_OS === 'ios' && !iosTransparent && (tone === 'band' || tone === 'bandSand');
  const compactChrome = hideHeader || (!iosTransparent && Boolean(transparentHeader)) || (process.env.EXPO_OS !== 'ios' && isSplitScreen);
  const options = {
    headerStyle: { backgroundColor: iosTransparent ? 'transparent' : t.header },
    headerTransparent: iosTransparent,
    headerTintColor: t.tint,
    headerTitleStyle: { fontWeight: '700' as const, color: t.title, fontFamily: Fonts.sansBold },
    headerTitleAlign: 'left' as const,
    headerShadowVisible: false,
    headerShown: iosTransparent ? true : !compactChrome,
    animation: animationsOff ? ('fade' as const) : process.env.EXPO_OS === 'android' ? ('ios_from_right' as const) : ('default' as const),
    ...(iosTransparent ? { scrollEdgeEffects: { top: scrollEdge ?? ('hidden' as const) } } : null),
    contentStyle: {
      // On iPhone Duo (iOS 27), UINavigationBar starts below the ~18pt top bezel safe area.
      // Matching contentStyle.backgroundColor to the orange header fills that top strip
      // seamlessly with zero cream break while the screen's own ScrollView paints the canvas below.
      backgroundColor: back === 'sand' ? colors.sand : back === 'night' ? TONES.map.bg : iosBand ? t.header : t.bg,
      ...(hideHeader || transparentHeader || iosBand ? null : sidePadding),
      ...(compactChrome && !hideHeader && !transparentHeader ? { paddingTop: insets.top } : null),
      ...(process.env.EXPO_OS === 'android' && isSplitScreen && !hideHeader && !transparentHeader ? { paddingBottom: insets.bottom } : null),
      ...(barSpace && !hideHeader && !transparentHeader ? { paddingBottom: barSpace } : null),
    },
  };
  return { options, iosTransparent };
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
  transparentHeader,
  tone,
  scrollEdge,
  back,
  map,
}: {
  /** the map can open in this tab (app/(tabs)/(trip,trips,...)/map.tsx) */
  map?: boolean;
  /** what lies behind the page as it floats in, when that is not the tone's own: Home flashed dark over the map's near-black
   *  (found 27 Dec 2026, filming the tabs) */
  back?: 'sand' | 'night';
  /** iOS 26+: the soft scroll edge under the status bar and header buttons (Home: content no longer runs bare under them) */
  scrollEdge?: 'soft' | 'hidden';
  screen: string;
  title: string;
  wordmark?: boolean;
  hideHeader?: boolean;
  transparentHeader?: boolean;
  tone?: Tone;
}) {
  const { options, iosTransparent } = useTabFrame({ hideHeader, transparentHeader, tone, scrollEdge, back });
  const overMap = useTabFrame({ transparentHeader: true, tone: 'map' });
  return (
    <Stack
      // each tab's page floats in when you open it and whenever you come back to the tab (Oliver 20 Dec)
      // Android's map stays still: Google's map cannot fade or glide with the page, only its boxes slide in
      screenLayout={({ navigation, route, children }) => (route.name === 'hotel-map' && Platform.OS === 'android' ? <>{children}</> : <ScreenEnter navigation={navigation} replayOnFocus>{children}</ScreenEnter>)}
      screenOptions={options}
    >
      <Stack.Screen
        name={screen}
        options={{
          title: iosTransparent ? '' : title,
          headerTitle: iosTransparent ? '' : wordmark ? () => <StayOddsWordmark /> : title,
        }}
      />
      {map ? <Stack.Screen name="map" options={{ ...overMap.options, title: '', headerTitle: '' }} /> : null}
    </Stack>
  );
}

const styles = StyleSheet.create({
  brandLogo: { width: 26, height: 26, borderRadius: 7, marginRight: 7 },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  wordmark: { fontSize: 23, fontFamily: Fonts.serifBold, fontWeight: '800', color: Colors.inkPrimary, letterSpacing: -0.6 },
  wordmarkDot: { color: Colors.coral, fontSize: 27, fontWeight: '900' },
});
