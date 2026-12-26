/**
 * A year of prices, hotel against hotel (Oliver, 25 Dec 2026: "I did the comparison and they had none of these pricing
 * details"). Same weeks and same scale for every hotel, so a taller bar is always a dearer night.
 */
import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { t } from '../lib/i18n';
import { monthLetter, todayIso, useGuideMoney, usePriceYearFile, weekSpan } from '../lib/priceYear';
import { addDays, extremes, hotelYear, perksYear, roundPrice, type HotelYear } from '../lib/priceYearMath';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { PriceBars, PriceKey, VipMonths } from './PriceBars';

interface Tones { bg: string; border: string; ink: string; sub: string; muted: string }

export function ComparePriceYear({ hotels, sc, isDark, style }: { hotels: Hotel[]; sc: Tones; isDark: boolean; style?: StyleProp<ViewStyle> }) {
  const { file } = usePriceYearFile();
  const money = useGuideMoney();
  const today = todayIso();
  const rows = useMemo(() => hotels.map((h) => ({ h, y: hotelYear(file, h.id, today), p: perksYear(file, h.id, today) })), [hotels, file, today]);
  const have = rows.filter((r): r is (typeof rows)[number] & { y: HotelYear } => Boolean(r.y));
  if (!money || !have.length) return null;

  const max = Math.max(...have.flatMap((r) => r.y.weeks.map((w) => w.gbp ?? 0)));
  // week by week, only where every hotel with prices has one
  const shared = have.length > 1 ? have[0].y.weeks.map((_, i) => have.map((r) => r.y.weeks[i]?.gbp ?? null)).filter((v): v is number[] => v.every((x) => x != null)) : [];
  const order = [...have].sort((a, b) => a.y.usual - b.y.usual);
  const gap = order.length > 1 ? roundPrice(order[1].y.usual) - roundPrice(order[0].y.usual) : 0;
  const at = have.indexOf(order[0]);
  const wins = shared.filter((v) => v[at] === Math.min(...v)).length;
  // a gap that small, or one the shared weeks don't bear out, is no gap worth claiming
  const close = order.length > 1 && (gap < order[0].y.usual * 0.05 || wins * order.length < shared.length);
  const months: { m: number; n: number }[] = [];
  have[0].y.weeks.forEach((w) => {
    const m = Number(addDays(w.from, 3).slice(5, 7)) - 1;
    const last = months[months.length - 1];
    if (last?.m === m) last.n++;
    else months.push({ m, n: 1 });
  });

  return (
    <View style={[st.card, { backgroundColor: sc.bg, borderColor: sc.border }, style]}>
      <Text style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, color: sc.ink }} accessibilityRole="header">{t('A year of prices')}</Text>
      {order.length > 1 ? (
        <Text style={{ fontSize: 15, lineHeight: 21, marginTop: 3, color: sc.sub }}>
          {close && order.length > 2 && order[2].y.usual > order[1].y.usual * 1.05
            ? t('{0} and {1} usually cost about the same, and less than {2}.', { 0: order[0].h.name, 1: order[1].h.name, 2: order[2].h.name })
            : close ? t('They usually cost about the same.') : order.length > 2 ? t('{0} is usually the cheapest, at about {1} a night.', { 0: order[0].h.name, 1: money(order[0].y.usual) }) : t('{0} is usually cheaper, by about {1} a night.', { 0: order[0].h.name, 1: money(gap) })}
          {!close && shared.length >= 20 ? ` ${t('It is the cheapest in {0} of {1} weeks.', { 0: wins, 1: shared.length })}` : ''}
        </Text>
      ) : null}
      {rows.map(({ h, y, p }) => {
        const low = y ? extremes(y, today).low : null;
        const perks = p ? p.filter((m) => m.win === 'perks').length : 0;
        return (
          <View key={h.id} style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
              <Text style={{ flex: 1, minWidth: 0, fontSize: 16, lineHeight: 21, fontWeight: '700', color: sc.ink }}>{h.name}</Text>
              {y ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: sc.ink }}>{money(y.usual)}</Text>
                  <Text style={{ fontSize: 13, color: sc.sub }}>{t('usual night')}</Text>
                </View>
              ) : null}
            </View>
            {y && low ? (
              <>
                <View style={{ marginTop: 8 }} accessible accessibilityRole="image" accessibilityLabel={`${h.name}. ${t('Cheapest week')}: ${weekSpan(low.from, addDays(low.from, 6))}, ${money(low.gbp)}`}>
                  <PriceBars values={y.weeks.map((w) => w.gbp)} usual={y.usual} height={Math.max(12, (76 * Math.max(...y.weeks.map((w) => w.gbp ?? 0))) / max)} isDark={isDark} />
                  <VipMonths weeks={y.weeks} perks={p} isDark={isDark} />
                </View>
                <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub, marginTop: 6 }}>
                  {t('Cheapest week')}: <Text style={{ fontWeight: '700', color: sc.ink }}>{money(low.gbp)}</Text>, {weekSpan(low.from, addDays(low.from, 6))}
                </Text>
                {p && perks ? (
                  <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '700', color: sc.ink }}>{t('The VIP perks rate was cheaper in {0} of {1} months.', { 0: perks, 1: p.length })}</Text>
                ) : null}
              </>
            ) : (
              <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub, marginTop: 4 }}>{t('We do not have a year of prices for this hotel yet.')}</Text>
            )}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', marginTop: 10, marginBottom: 10 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {months.map((x, i) => (
          <Text key={i} maxFontSizeMultiplier={1.2} style={{ flex: x.n, textAlign: 'center', fontSize: 12.5, color: sc.muted }}>{x.n > 1 ? monthLetter(x.m) : ''}</Text>
        ))}
      </View>
      <PriceKey isDark={isDark} color={sc.sub} vip={rows.some((r) => r.y && r.p?.some((m) => m.win === 'perks'))} />
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: sc.muted, marginTop: 10 }}>{t('Typical prices a night for two, checked every week. Each hotel is coloured against its own usual price.')}{have.some((r) => r.y.weeks.some((w) => w.gbp == null)) ? ` ${t('A gap means no price was found.')}` : ''}</Text>
    </View>
  );
}

const st = StyleSheet.create({ card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18 } });
