import { useColorScheme } from 'react-native';

export const Fonts = {
  serif: 'Fraunces_600SemiBold',
  serifBold: 'Fraunces_700Bold',
  sans: 'PlusJakartaSans_500Medium',
  sansRegular: 'PlusJakartaSans_400Regular',
  sansSemi: 'PlusJakartaSans_600SemiBold',
  sansBold: 'PlusJakartaSans_700Bold',
  sansExtra: 'PlusJakartaSans_800ExtraBold',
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
  uncharted: '#FF5D22',
  unchartedDark: '#C2410C',
  unchartedTint: '#FFF5EE',
  unchartedBorder: '#FFD4C2',
  // - Comparing and choosing (Compare): warm sand
  sand: '#F7F0E3',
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

  uncharted: '#FF5D22',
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

/** Live adaptive theme hook responding automatically to iOS/Android light & dark appearance. */
export function useThemeColors(): { isDark: boolean; colors: ThemePalette; fonts: typeof Fonts } {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return {
    isDark,
    colors: isDark ? DarkColors : LightColors,
    fonts: Fonts,
  };
}
