import { Platform, StyleSheet, type TextStyle } from 'react-native';

/**
 * Android type (Oliver 21 Dec 2026, from the font mock-up): Newsreader, an editorial serif, for hotel names and big
 * scores; Plus Jakarta Sans for everything else. iPhone keeps Apple's own font (custom fonts there were dropped on
 * 30 Nov). Both ship inside the app, so they load instantly and work offline.
 */
export const CUSTOM_FONTS = false; // Oliver 21 Dec: Newsreader + Jakarta felt fussy; Android keeps Roboto (bold, confident, easy to read)

export const FONT_FILES: Record<string, number> = CUSTOM_FONTS
  ? {
      /* eslint-disable @typescript-eslint/no-require-imports */
      Newsreader_500Medium: require('@expo-google-fonts/newsreader/500Medium/Newsreader_500Medium.ttf'),
      Newsreader_600SemiBold: require('@expo-google-fonts/newsreader/600SemiBold/Newsreader_600SemiBold.ttf'),
      PlusJakartaSans_400Regular: require('@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf'),
      PlusJakartaSans_500Medium: require('@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf'),
      PlusJakartaSans_600SemiBold: require('@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf'),
      PlusJakartaSans_700Bold: require('@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf'),
      PlusJakartaSans_800ExtraBold: require('@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf'),
      /* eslint-enable @typescript-eslint/no-require-imports */
    }
  : {};

let ready = false;
export function markFontsReady() {
  ready = true;
}

const SANS: Record<string, string> = {
  '100': 'PlusJakartaSans_400Regular',
  '200': 'PlusJakartaSans_400Regular',
  '300': 'PlusJakartaSans_400Regular',
  '400': 'PlusJakartaSans_400Regular',
  normal: 'PlusJakartaSans_400Regular',
  '500': 'PlusJakartaSans_500Medium',
  '600': 'PlusJakartaSans_600SemiBold',
  '700': 'PlusJakartaSans_700Bold',
  bold: 'PlusJakartaSans_700Bold',
  '800': 'PlusJakartaSans_800ExtraBold',
  '900': 'PlusJakartaSans_800ExtraBold',
};

/**
 * iPhone and iPad: Apple's font grows wider with its weight, so large words in its two boldest weights looked stretched
 * (Oliver, 28 Dec 2026). From 17 pt up they use normal bold; small print keeps the extra weight, which helps it read.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function calmWeight(style: any): any {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const w = Number(flat?.fontWeight);
  if (!(w >= 800)) return style;
  const size = flat?.fontSize;
  return (size == null ? w === 900 : size >= 16.5) ? [style, { fontWeight: '700' as const }] : style;
}

/**
 * Android only: picks the font file that matches the text's weight (Android can't make a custom font bolder itself,
 * it fakes it), so every Text in the app gets Plus Jakarta Sans, and anything asking for the serif gets Newsreader.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withAppFont(style: any): any {
  if (Platform.OS === 'ios') return calmWeight(style);
  if (!CUSTOM_FONTS || !ready) return style;
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const fam = flat.fontFamily;
  const w = String(flat.fontWeight ?? '400');
  if (!fam) return [style, { fontFamily: SANS[w] ?? SANS['400'], fontWeight: 'normal' as const }];
  if (fam.startsWith('PlusJakartaSans') && flat.fontWeight != null) {
    return [style, { fontFamily: SANS[w] ?? fam, fontWeight: 'normal' as const }];
  }
  if (fam.startsWith('Newsreader')) {
    const n = Number(w) || (w === 'bold' ? 700 : 400);
    return [style, { fontFamily: n >= 600 ? 'Newsreader_600SemiBold' : 'Newsreader_500Medium', fontWeight: 'normal' as const }];
  }
  return style;
}
