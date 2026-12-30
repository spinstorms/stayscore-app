import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';
import { TAP } from '../lib/palette';
import { useThemeColors } from '../lib/theme';
import { PressableBounce } from './Motion';

export interface CompareAction { icon: keyof typeof Ionicons.glyphMap; name: string; label: string; run: () => void }

/** Swap, Add a third, Link and Share as four equal buttons (Oliver, 30 Dec 2026: "into buttons as well, as opposed to just being text") */
export function CompareActions({ actions, inBox, low }: { actions: CompareAction[]; /** on a white box, not on the page */ inBox?: boolean; /** a short screen, a shut Duo */ low?: boolean }) {
  const { isDark } = useThemeColors();
  const tap = isDark ? TAP.dark : TAP.light;
  return (
    <View style={{ flexDirection: 'row', gap: inBox ? 6 : 8 }}>
      {actions.map((a) => (
        <PressableBounce key={a.name} scaleTo={0.94} wrapStyle={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }} onPress={a.run} accessibilityRole="button" accessibilityLabel={a.label}
          style={{ minHeight: low ? 44 : 54, borderRadius: low ? 14 : 16, paddingHorizontal: 4, paddingVertical: low ? 4 : 7, alignItems: 'center', justifyContent: 'center', gap: low ? 1 : 3, borderWidth: 1, borderColor: isDark ? '#4A3F36' : '#E6D6C5', backgroundColor: isDark ? (inBox ? '#1B1714' : '#26211D') : '#FFFFFF' }}>
          <Ionicons name={a.icon} size={low ? 17 : 19} color={tap} />
          <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '700', color: tap, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>{a.name}</Text>
        </PressableBounce>
      ))}
    </View>
  );
}
