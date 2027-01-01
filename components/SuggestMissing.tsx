import React from 'react';
import { View } from 'react-native';
import { t } from '../lib/i18n';
import { lightImpact } from '../lib/haptics';
import { Ionicons } from '../lib/SystemIcon';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { PressableBounce } from './Motion';
import { openSuggestHotel } from './SupportModals';

/**
 * A search that finds nothing ends in a way forward, not a dead end (Oliver, 1 Jan 2027, from Reddit feedback: someone who looks
 * up a cheap hotel they loved and doesn't find it can tell us about it). The name they typed is in the form already.
 */
export function SuggestMissing({ name, close }: { name: string; /** shuts the window this stands in: iOS shows one at a time */ close?: () => void }) {
  const { isDark, colors } = useThemeColors();
  const { hotels } = useStayOdds();
  const typed = name.trim();
  const go = () => {
    lightImpact();
    close?.();
    setTimeout(() => openSuggestHotel(typed), close ? 500 : 0);
  };
  if (!hotels.length) return null; // the list is still on its way: nothing is missing yet
  return (
    <View style={{ borderRadius: 24, padding: 20, gap: 14, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }}>
      <View style={{ gap: 4 }}>
        <Text style={{ fontSize: 22, lineHeight: 27, fontWeight: '800', letterSpacing: -0.4, color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t("We don't have that one yet")}</Text>
        <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '500', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3}>{t('Loved it? Tell us, whatever it costs.')}</Text>
      </View>
      <PressableBounce scaleTo={0.97} accessibilityRole="button" accessibilityLabel={t('Suggest a hotel')} onPress={go} style={{ minHeight: 52, borderRadius: 26, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: '#C2410C' }}>
        <Ionicons name="add" size={21} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{t('Suggest a hotel')}</Text>
      </PressableBounce>
    </View>
  );
}
