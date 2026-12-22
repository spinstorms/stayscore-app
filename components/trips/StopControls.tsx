import { Ionicons } from '../../lib/SystemIcon';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import type { TripCardColors } from './tripCardColors';

/**
 * A stop's own controls, opened from its chevron on the trip card: the price (tap to set or check it), what you paid,
 * the nights stepper, stay here again later, move up / down, remove (with Undo) and the Wallet pass. Everything the
 * old big stop card had, kept out of the way until it's wanted.
 */
export function StopControls({
  c,
  price,
  priceLive,
  onPrice,
  season,
  nights,
  onNights,
  onStayAgain,
  onUp,
  onDown,
  onRemove,
  paid,
  wallet,
}: {
  c: TripCardColors;
  price: string;
  priceLive: boolean;
  onPrice: () => void;
  /** "✓ Best season" / "⚠ Off-peak" / "Best: Nov to Apr" */
  season: { text: string; tone: 'ok' | 'warn' | 'plain' };
  nights: number;
  onNights: (delta: number) => void;
  onStayAgain: () => void;
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
  paid?: React.ReactNode;
  wallet?: React.ReactNode;
}) {
  const btn = { width: 32, height: 32, borderRadius: 10, borderWidth: 1, borderColor: c.btnBorder, backgroundColor: c.btnBg, alignItems: 'center' as const, justifyContent: 'center' as const };
  const tap = (fn?: () => void) => () => {
    if (!fn) return;
    lightImpact();
    fn();
  };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
        <Pressable
          onPress={tap(onPrice)}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: priceLive ? c.okBg : 'transparent', borderRadius: 999, paddingHorizontal: priceLive ? 9 : 0, paddingVertical: 3, flexShrink: 1 }}
        >
          <Text style={{ color: priceLive ? c.okText : c.deep, fontSize: 12.5, fontWeight: '800', flexShrink: 1 }}>{price}</Text>
          <Ionicons name="create-outline" size={12} color={priceLive ? c.okText : c.deep} />
        </Pressable>
        <View style={{ backgroundColor: season.tone === 'ok' ? c.okBg : season.tone === 'warn' ? c.warnBg : 'transparent', borderRadius: 999, paddingHorizontal: season.tone === 'plain' ? 0 : 8, paddingVertical: 2 }}>
          <Text style={{ color: season.tone === 'ok' ? c.okText : season.tone === 'warn' ? c.warnText : c.sub, fontSize: 11.5, fontWeight: '800' }}>{season.text}</Text>
        </View>
      </View>
      {paid}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: c.btnBorder, backgroundColor: c.btnBg, paddingHorizontal: 4, paddingVertical: 3 }}>
          <Pressable onPress={tap(() => onNights(-1))} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('One night fewer')} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="remove" size={20} color={c.ink} />
          </Pressable>
          {/* bigger, so changing the nights is easy to find and tap (Oliver 19 Dec: "how do I edit the length of my trip") */}
          <Text style={{ color: c.ink, fontSize: 15, fontWeight: '800', minWidth: 74, textAlign: 'center' }}>
            {nights === 1 ? t('1 night') : t('{n} nights', { n: nights })}
          </Text>
          <Pressable onPress={tap(() => onNights(1))} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('One night more')} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={20} color={c.ink} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Pressable onPress={tap(onStayAgain)} accessibilityRole="button" accessibilityLabel={t('Stay here again later in the trip')} style={btn}>
            <Ionicons name="repeat" size={15} color={c.ink} />
          </Pressable>
          <Pressable onPress={tap(onUp)} disabled={!onUp} accessibilityRole="button" accessibilityLabel={t('Move stop up')} style={[btn, { opacity: onUp ? 1 : 0.35 }]}>
            <Ionicons name="chevron-up" size={15} color={c.ink} />
          </Pressable>
          <Pressable onPress={tap(onDown)} disabled={!onDown} accessibilityRole="button" accessibilityLabel={t('Move stop down')} style={[btn, { opacity: onDown ? 1 : 0.35 }]}>
            <Ionicons name="chevron-down" size={15} color={c.ink} />
          </Pressable>
          <Pressable onPress={tap(onRemove)} accessibilityRole="button" accessibilityLabel={t('Remove this stop from the trip')} style={btn}>
            <Ionicons name="close" size={15} color={c.muted} />
          </Pressable>
        </View>
      </View>
      {wallet}
    </View>
  );
}
