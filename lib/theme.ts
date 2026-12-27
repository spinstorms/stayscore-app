import { Platform, useColorScheme } from 'react-native';
import { toneFor, useAppearanceMode, type DarkVariant } from './appearance';

// Android: Newsreader serif for hotel names and scores, Plus Jakarta Sans for the rest (lib/fonts.ts). iPhone: Apple's font.
const ANDROID_FONTS = false; // Roboto on Android (Oliver 21 Dec), Apple's font on iPhone
/**
 * Panels, bars and round buttons that float over a map or a page in light mode: plain white on Android, like its pages, and a
 * warm white on iPhone (Oliver, 27 Dec 2026: "it looks like some of it has that apricot color back"). Use `floatLight(0.97)`
 * and never write the colour out again, or one screen drifts from the rest.
 */
export const floatLight = (alpha: number) => `rgba(${Platform.OS === 'android' ? '255, 255, 255' : '255, 250, 245'}, ${alpha})`;

/**
 * Big scores, prices and hotel names. Apple's font grows wider with its weight, so its boldest looked stretched on iPhone
 * (Oliver, 28 Dec 2026); Google's doesn't. Use these instead of writing '900' or '800' for large words.
 */
export const HEAVY = Platform.OS === 'ios' ? ('700' as const) : ('900' as const);
export const STRONG = Platform.OS === 'ios' ? ('700' as const) : ('800' as const);

export const Fonts = {
  serif: ANDROID_FONTS ? 'Newsreader_600SemiBold' : undefined,
  serifBold: ANDROID_FONTS ? 'Newsreader_600SemiBold' : undefined,
  sans: ANDROID_FONTS ? 'PlusJakartaSans_500Medium' : undefined,
  sansRegular: ANDROID_FONTS ? 'PlusJakartaSans_400Regular' : undefined,
  sansSemi: ANDROID_FONTS ? 'PlusJakartaSans_600SemiBold' : undefined,
  sansBold: ANDROID_FONTS ? 'PlusJakartaSans_700Bold' : undefined,
  sansExtra: ANDROID_FONTS ? 'PlusJakartaSans_800ExtraBold' : undefined,
} as const;

export const LightColors = {
  // Lagoon: white and soft sea-glass surfaces, deep sea-ink text, lagoon-teal actions,
  // with the logo's coral kept for the brand mark
  accent: '#0B7A7A',
  accentDark: '#075E5E',
  accentInk: '#FFFFFF',
  accentSoft: '#E6F2F2',
  accentBorder: '#BFDCDC',

  navy: '#0F2B33',
  navyDeep: '#0A1F25',
  navyCard: '#1A3A43',
  charcoal: '#12333B',
  charcoalCard: '#1A3A43',

  coral: '#EE6A4C',

  // Colour zones, matching stayodds.com:
  // - The Uncharted Itinerary (videos, deals, our own stays): the channel's orange
  uncharted: '#E8501A',
  unchartedDark: '#C2410C',
  unchartedTint: '#FFF5EE',
  unchartedBorder: '#FFD4C2',
  // - Comparing and choosing (Compare): warm sand
  // Android light pages read better a shade lighter (Oliver, 21 Dec 2026); iPhone keeps the warm sand
  sand: Platform.OS === 'android' ? '#FCFAF6' : '#F7F0E3',
  sandCard: '#FFFBF4',
  sandBorder: '#E7DCC8',

  bgWhite: '#FFFFFF',
  bgCanvas: '#F3F8F8',
  bgWarm: '#F7FBFB',
  border: '#DCE8E8',
  borderSoft: '#E8F1F1',

  inkPrimary: '#0F2B33',
  inkSecondary: '#3E5A63',
  inkMuted: '#557078',

  teal: '#0D9488',
  tealSoft: '#CCFBF1',
  tealBorder: '#99F6E4',

  amber: '#B45309',
  amberRing: '#F59E0B',
  amberSoft: '#FEF3C7',
  amberBorder: '#FDE68A',

  slate: '#334155',
  slateSoft: '#E2E8F0',
  slateBorder: '#CBD5E1',

  bookingBlue: '#1D4ED8',
  bookingSoft: '#EFF6FF',
  googleGreen: '#0D9488',
  googleSoft: '#F0FDFA',
  emerald: '#0D9488',
  emeraldSoft: '#CCFBF1',
};

export const DarkColors: typeof LightColors = {
  // Warm-charcoal luxury Dark Mode (#141312 base, #1E1C1A elevated cards)
  accent: '#14B8A6',
  accentDark: '#2DD4BF',
  accentInk: '#0D1110',
  accentSoft: '#16312F',
  accentBorder: '#1F4B47',

  navy: '#141312',
  navyDeep: '#0D0C0B',
  navyCard: '#1E1C1A',
  charcoal: '#1E1C1A',
  charcoalCard: '#262320',

  coral: '#F47A5E',

  uncharted: '#E8501A',
  unchartedDark: '#FF7A47',
  unchartedTint: '#2A1A14',
  unchartedBorder: '#5A2D1C',

  sand: '#141312',
  sandCard: '#1E1C1A',
  sandBorder: '#302C28',

  bgWhite: '#1E1C1A',
  bgCanvas: '#141312',
  bgWarm: '#24211E',
  border: '#302C28',
  borderSoft: '#262320',

  inkPrimary: '#F5F2EC',
  inkSecondary: '#C2B9AD',
  inkMuted: '#948B80',

  teal: '#2DD4BF',
  tealSoft: '#133533',
  tealBorder: '#1E524E',

  amber: '#FBBF24',
  amberRing: '#F59E0B',
  amberSoft: '#332510',
  amberBorder: '#573F1A',

  slate: '#CBD5E1',
  slateSoft: '#262320',
  slateBorder: '#3B3631',

  bookingBlue: '#60A5FA',
  bookingSoft: '#17253B',
  googleGreen: '#2DD4BF',
  googleSoft: '#133533',
  emerald: '#2DD4BF',
  emeraldSoft: '#133533',
};

/** Default static light palette kept for backwards compatibility with existing StyleSheet.create definitions. */
export const Colors = LightColors;

export type ThemePalette = typeof LightColors;

const tonePalette = (v: DarkVariant, over: Partial<ThemePalette>): ThemePalette => {
  const out = { ...DarkColors };
  (Object.keys(out) as (keyof ThemePalette)[]).forEach((k) => {
    out[k] = toneFor(v, out[k]);
  });
  return { ...out, ...over };
};

/** Midnight: true black for OLED screens at night (like X's "Lights out"); same teal actions. */
export const MidnightColors: ThemePalette = tonePalette('midnight', {
  navy: '#000000',
  sand: '#000000',
  bgCanvas: '#000000',
  navyDeep: '#000000',
});

/** Sunset: deep warm brown with amber actions, like a hotel bar after dark. */
export const SunsetColors: ThemePalette = tonePalette('sunset', {
  accent: '#F59E0B',
  accentDark: '#FBBF24',
  accentInk: '#1A0F08',
  accentSoft: '#3A2410',
  accentBorder: '#6B4416',
  teal: '#FBBF24',
  tealSoft: '#3A2410',
  tealBorder: '#6B4416',
});

/** Live adaptive theme hook: the phone's Light / Dark, or the app's own choice (Automatic, Light, Dark, Midnight,
 *  Sunset) from the Appearance button. Midnight and Sunset are dark looks (isDark is true). */
export function useThemeColors(): { isDark: boolean; colors: ThemePalette; fonts: typeof Fonts } {
  const scheme = useColorScheme();
  const mode = useAppearanceMode();
  const isDark = scheme === 'dark';
  return {
    isDark,
    colors: !isDark ? LightColors : mode === 'midnight' ? MidnightColors : mode === 'sunset' ? SunsetColors : DarkColors,
    fonts: Fonts,
  };
}
