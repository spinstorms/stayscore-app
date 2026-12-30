import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '../lib/SystemIcon';
import { t } from '../lib/i18n';
import { lightImpact } from '../lib/haptics';
import { PICKED, TAP } from '../lib/palette';
import { useThemeColors } from '../lib/theme';
import { PressableBounce } from './Motion';

/**
 * The pen on each hotel's photo on Compare: another hotel in its place. The photo itself opens the hotel (Oliver, 30 Dec 2026: "make
 * the image bigger and put a little pen on it").
 */
export function ComparePen({ name, size = 36, onPress, style }: { name: string; size?: number; onPress: () => void; /** which corner */ style: StyleProp<ViewStyle> }) {
  const { isDark } = useThemeColors();
  return (
    <PressableBounce scaleTo={0.9} hitSlop={8} wrapStyle={[{ position: 'absolute', zIndex: 3 }, style]} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={`${name}. ${t('Change')}`}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? PICKED.dark.bg : PICKED.light.bg }}>
      <Ionicons name="pencil" size={Math.round(size * 0.5)} color={isDark ? TAP.dark : TAP.light} />
    </PressableBounce>
  );
}
