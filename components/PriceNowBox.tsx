import { Text } from '../lib/TText';
import React from 'react';
import { View } from 'react-native';
import { fmtNum } from '../lib/format';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useLocalPriceRange } from '../lib/localPriceRange';
import { nightsBetween } from '../lib/dates';
import { usePriceWatches } from '../lib/priceWatch';
import { Ionicons } from '../lib/SystemIcon';
import { getCurrencySymbol, type TripCurrencyCode } from '../lib/tripExport';
import { usualNight } from '../lib/usualPrice';
import { PressableBounce } from './Motion';

/**
 * The top of Prices when it was opened from a widget (Oliver, 28 Dec 2026: "make it obvious"): says which price the
 * widget shows, today's for a stay whose price is being tracked, else what a night usually costs.
 */
export function PriceNowBox({ hotelId, when, onPress }: { hotelId: string; when?: string; /** goes to the dates */ onPress: () => void }) {
  useLocalPriceRange(); // draws again once the person's own currency is known
  const today = new Date().toISOString().slice(0, 10);
  const mine = usePriceWatches().filter((w) => w.hotelId === hotelId && w.checkIn >= today && w.lastTotal > 0);
  const w = mine.find((x) => `${x.checkIn}_${x.checkOut}` === when) ?? mine[0];
  const usual = usualNight(hotelId);
  if (!w && !usual) return null;
  const nights = w ? nightsBetween(w.checkIn, w.checkOut) : 0;
  return (
    <PressableBounce scaleTo={0.98} accessibilityRole="button" onPress={() => { lightImpact(); onPress(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 18, marginBottom: 14, backgroundColor: '#0F2B33' }}>
      <Ionicons name={w ? 'notifications' : 'pricetag'} size={26} color="#FF8B5E" />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>{w ? t('Price today') : t('Usual price')}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.8 }} maxFontSizeMultiplier={1.4}>
          {w ? `${getCurrencySymbol(w.currency as TripCurrencyCode)}${fmtNum(Math.round(w.lastTotal))}` : usual}
          <Text style={{ fontSize: 17, fontWeight: '700', letterSpacing: 0 }}>{`  ${w ? (nights === 1 ? t('1 night') : t('{n} nights', { n: nights })) : t('a night')}`}</Text>
        </Text>
        <Text style={{ color: '#FFFFFF', fontSize: 15, lineHeight: 20 }}>{w ? t('You are tracking this price.') : t("Not today's price. Pick your dates to see it and track it.")}</Text>
      </View>
      <Ionicons name="chevron-down" size={22} color="#FFFFFF" />
    </PressableBounce>
  );
}
