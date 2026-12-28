/**
 * The bar along the bottom of a hotel page: is it a good time to go (Oliver, 26 Dec 2026: "a bit more useful than just
 * pricing"), with a small price box that opens the prices. No dates yet: the next few weeks against the hotel's usual
 * price. Dates chosen: those dates. In the panel beside the Explore list it is a box of its own.
 * A hotel with no year of prices keeps the plain bar (the caller's `fallback`).
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { t } from '../lib/i18n';
import { bandColors } from '../lib/priceYearColors';
import { addDays, band, busyName, busyThen, extremes, rightNow, stayPrice } from '../lib/priceYearMath';
import { useStayOdds } from '../lib/store';
import { todayIso, useGuideMoney, useHotelYear, weekSpan } from '../lib/priceYear';
import { Text } from '../lib/TText';
import { PressableBounce } from './Motion';

type Dates = { checkin: string; checkout: string; total?: string } | null;

export function VisitNowBar({ hotelId, dates, isDark, ink, sub, orange, onWhy, onPrices, card, fallback }: { hotelId: string; dates: Dates; isDark: boolean; ink: string; sub: string; orange: string; onWhy: () => void; onPrices: () => void; /** a box of its own, where there is no bar around it */ card?: { backgroundColor: string; borderColor: string }; fallback: React.ReactElement }) {
  const y = useHotelYear(hotelId);
  const money = useGuideMoney();
  const { hotels } = useStayOdds();
  const { fontScale, width, height } = useWindowDimensions();
  // an iPad or an open foldable: phone-sized words were lost along the bottom (Oliver, 26 Dec 2026: "really, really small")
  const big = !card && Math.min(width, height) >= 600;
  // the narrow box and large text get two lines; shrinking made the words tiny there
  const wrap = !!card || fontScale > 1.15;
  const stay = y && dates ? stayPrice(y, dates.checkin, dates.checkout) : null;
  const now = y && !dates ? rightNow(y) : null;
  const gbp = dates ? stay : now?.gbp;
  if (!y || !money) return fallback;

  const least = extremes(y, todayIso()).low;
  // no price on file for those weeks (Four Seasons Whistler over New Year, Oliver 26 Dec 2026: the line was just missing):
  // say what is known, whether they are busy dates and when it is cheapest
  const hotel = !gbp && dates ? hotels.find((h) => h.id === hotelId) : undefined;
  const busy = hotel && dates ? busyThen(hotel, dates.checkin, dates.checkout) : undefined;
  const is = gbp ? band(gbp, y.usual) : busy ? 'high' : 'usual';
  const pct = gbp ? Math.round((gbp / y.usual - 1) * 100) : 0;
  const head = !gbp
    ? busy ? t('Busy then: {0}', { 0: t(busyName(busy.name)) }) : dates ? t('No usual price for these dates') : t('Cheapest week')
    : dates
    ? is === 'low' ? t('Good dates for this hotel') : is === 'high' ? t('An expensive time to go') : t('About the usual price')
    : is === 'low' ? t('Good time to visit') : is === 'high' ? t('Expensive right now') : t('Usual prices right now');
  const against = Math.abs(pct) < 3 ? t('Right at the usual price') : pct < 0 ? t('{0}% below usual', { 0: -pct }) : t('{0}% above usual', { 0: pct });
  const line = !gbp
    ? dates ? t('Cheapest: {0}, ~{1}', { 0: weekSpan(least.from, addDays(least.from, 6)), 1: money(least.gbp) }) : `${weekSpan(least.from, addDays(least.from, 6))}, ~${money(least.gbp)}`
    : dates
    ? `${weekSpan(dates.checkin, dates.checkout)} · ${against}`
    : is === 'low' ? against : t('Cheapest: {0}, ~{1}', { 0: weekSpan(least.from, addDays(least.from, 6)), 1: money(least.gbp) });
  const tone = bandColors(isDark);
  const price = dates?.total ? t('{0} total', { 0: dates.total }) : gbp ? t('~{0} a night', { 0: money(gbp) }) : '';
  const row = (
    <>
      <Pressable onPress={onWhy} accessibilityRole="button" accessibilityLabel={`${head}. ${line}`} style={[{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: big ? 16 : 10 }, card && st.cardText]}>
        <Ionicons name={is === 'low' ? 'checkmark-circle' : is === 'high' ? 'trending-up' : 'calendar-outline'} size={big ? 40 : 26} color={is === 'usual' ? sub : tone.text[is]} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: big ? 25 : 17, fontWeight: '800', letterSpacing: big ? -0.5 : -0.2, color: is === 'usual' ? ink : tone.text[is] }} maxFontSizeMultiplier={1.15} numberOfLines={wrap ? 2 : 1} adjustsFontSizeToFit={!wrap} minimumFontScale={0.8}>{head}</Text>
          <Text style={{ fontSize: big ? 18 : 13, fontWeight: '500', color: sub, marginTop: big ? 3 : 1 }} maxFontSizeMultiplier={1.25} numberOfLines={wrap ? 4 : 2}>{line}</Text>
        </View>
      </Pressable>
      <PressableBounce scaleTo={0.94} wrapStyle={card ? st.cardBox : { flexShrink: 0 }} style={[st.box, big && st.boxBig, { backgroundColor: orange }]} onPress={onPrices} accessibilityRole="button" accessibilityLabel={price ? `${price}. ${t('See prices')}` : t('Check Live Prices')}>
        {price ? <Text maxFontSizeMultiplier={1.15} style={[st.price, big && { fontSize: 23 }]}>{price}</Text> : null}
        <Text maxFontSizeMultiplier={1.15} style={price ? [st.see, big && { fontSize: 16.5, marginTop: 2 }] : [st.price, { paddingVertical: big ? 9 : 5 }, big && { fontSize: 20 }]}>{price ? t('See prices') : t('Check Live Prices')}</Text>
      </PressableBounce>
    </>
  );
  return card ? <View style={[st.card, card]}>{row}</View> : row;
}

const st = StyleSheet.create({
  card: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 20, paddingVertical: 10, paddingLeft: 14, paddingRight: 10 },
  // beside the list on a foldable the price box squeezed the words to "expensiv…" (26 Dec 2026): with too little room it
  // goes underneath, the full width of the card
  cardText: { flexGrow: 100, flexShrink: 1, flexBasis: 230 },
  cardBox: { flexGrow: 1, flexShrink: 0 },
  box: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center' },
  boxBig: { borderRadius: 24, paddingHorizontal: 28, paddingVertical: 13 },
  price: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  see: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700', marginTop: 1 },
});
