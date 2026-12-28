/**
 * "Weather through the year" on the hotel page, under the year of prices (Oliver, 26 Dec 2026, from the mock-up): the
 * usual afternoon high, sea and rain for each month, with the months that are good for price and weather marked. Averages of
 * past years; the real forecast shows on Home close to the trip.
 */
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { bestTime, goodMonths, heat, runs, seaHeat } from '../lib/climateMath';
import { useHotelClimate } from '../lib/climateYear';
import { keepLtr, t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { monthLetter, monthLong, num1, useGuideMoney, useHotelYear } from '../lib/priceYear';
import { bandColors } from '../lib/priceYearColors';
import { monthRatios } from '../lib/priceYearMath';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp, useTempUnit } from '../lib/temperature';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import type { SectionColors } from './HotelSections';

const BARS = 84;

/** "May and June", "April to June, October" */
export function monthNames(months: number[]): string {
  const parts = runs(months, true).map(([a, b]) => {
    const n = ((b - a + 12) % 12) + 1;
    return n === 1 ? monthLong(a) : t(n === 2 ? '{0} and {1}' : '{0} to {1}', { 0: monthLong(a), 1: monthLong(b) });
  });
  return parts.length === 2 && months.length === 2 ? t('{0} and {1}', { 0: parts[0], 1: parts[1] }) : parts.join(', ');
}

export function WeatherYearCard({ hotel, c: base }: { hotel: Hotel; c: SectionColors }) {
  const c = useMemo(() => (base.isDark ? base : { ...base, card: '#FFFFFF' }), [base]);
  const w = useHotelClimate(hotel.id);
  const y = useHotelYear(hotel.id);
  const money = useGuideMoney();
  const unit = useTempUnit();
  const [wide, setWide] = useState(0);
  const tone = bandColors(c.isDark);
  const best = useMemo(() => (w ? bestTime(goodMonths(getBestMonths(hotel).months, w), y ? monthRatios(y) : null) : null), [w, y, hotel]);
  if (!w) return null;

  const gap = wide >= 560 ? 6 : 3;
  const col = (wide - gap * 11) / 12;
  const big = wide >= 560;
  const max = Math.max(...w.rain, 1);
  const inches = unit === 'F';
  const rainText = (mm: number) => (inches ? num1(mm / 25.4) : String(mm));
  const soft = c.isDark ? '#12332D' : '#E2F1ED';
  const marked = new Set(best?.months);
  const more = y && best ? Math.abs(best.diff) * y.usual : 0;
  const off = more ? money?.(more >= 20 ? Math.round(more / 5) * 5 : more) : null; // "about £70", not £72
  const same = !best || Math.abs(best.diff) < 0.04;
  const why =
    !best || best.kind === 'weather'
      ? null
      : same
        ? t('Good weather, at about the usual price.')
        : off
          ? t(best.kind === 'both' ? 'Good weather, and about {0} a night less than usual.' : 'Good weather costs more here: about {0} a night above usual.', { 0: off })
          : null;
  const head = best ? t(best.kind === 'both' ? 'Best for price and weather' : best.kind === 'least' ? 'Cheapest months with good weather' : 'Best months for weather') : '';
  const snowy = Math.min(...w.high) <= 3;
  // outlined row by row, so the outline never runs through a label
  const bands = runs([...marked].sort((a, b) => a - b)).map(([a, b]) => (
    <View key={`b${a}`} style={[st.band, { backgroundColor: soft, borderColor: tone.bar.low, left: a * (col + gap) - 3, width: (b - a + 1) * (col + gap) - gap + 6 }]} />
  ));
  const row = { flexDirection: 'row' as const, gap };

  return (
    <View style={[st.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[st.h, { color: c.ink }]} accessibilityRole="header">{t('Weather through the year')}</Text>
      {best ? (
        <View style={[st.best, { backgroundColor: soft }]} accessible>
          <Ionicons name="star" size={24} color={tone.bar.low} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, color: c.ink }}>{head}</Text>
            <Text style={{ fontSize: 19, lineHeight: 24, fontWeight: '800', color: tone.text.low }}>{monthNames(best.months)}</Text>
          </View>
        </View>
      ) : null}
      {why ? <Text style={[st.sub, { color: c.sub, marginTop: 10 }]}>{why}</Text> : null}
      <View style={{ marginTop: 6 }} onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
        {wide > 0 ? (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={w.high.map((h, m) => `${monthLong(m)}: ${showTemp(h)}, ${w.sea ? `${t('Sea')} ${showTemp(w.sea[m])}, ` : ''}${rainText(w.rain[m])} ${inches ? t('inches of rain') : t('mm of rain')}`).join('. ')}
          >
            <View style={st.lab}>
              <Text style={[st.name, { color: c.ink }]}>{t('Afternoon high')}</Text>
              <Text style={[st.unit, { color: c.sub }]}>{keepLtr(`°${unit}`)}</Text>
            </View>
            <View style={row}>
              {bands}
              {w.high.map((h, m) => (
                <View key={m} style={{ width: col, borderRadius: 7, paddingVertical: big ? 11 : 8, alignItems: 'center', backgroundColor: heat(h) }}>
                  <Text style={{ fontSize: big ? 16 : 13, fontWeight: '700', letterSpacing: -0.4, color: '#1B1A17' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{showTemp(h, false)}</Text>
                </View>
              ))}
            </View>
            {w.sea ? (
              <>
                <View style={[st.lab, { marginTop: 17 }]}>
                  <Text style={[st.name, { color: c.ink }]}>{t('Sea')}</Text>
                  <Text style={[st.unit, { color: c.sub }]}>{keepLtr(`°${unit}`)}</Text>
                </View>
                <View style={row}>
                  {bands}
                  {w.sea.map((x, m) => (
                    <View key={m} style={{ width: col, borderRadius: 7, paddingVertical: big ? 11 : 8, alignItems: 'center', backgroundColor: seaHeat(x) }}>
                      <Text style={{ fontSize: big ? 16 : 13, fontWeight: '700', letterSpacing: -0.4, color: '#1B1A17' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{showTemp(x, false)}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
            <View style={[st.lab, { marginTop: 17 }]}>
              <Text style={[st.name, { color: c.ink }]}>{t(snowy ? 'Rain and snow' : 'Rain')}</Text>
              <Text style={[st.unit, { color: c.sub }]}>{t(inches ? 'inches in the month' : 'mm in the month')}</Text>
            </View>
            <View>
            {bands}
            <View style={[row, { alignItems: 'flex-end', borderBottomWidth: 1, borderBottomColor: c.border }]}>
              {w.rain.map((mm, m) => (
                <View key={m} style={{ width: col, alignItems: 'center' }}>
                  <Text style={{ fontSize: big ? 14.5 : 12, fontWeight: '600', letterSpacing: -0.3, marginBottom: 3, color: c.ink }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{rainText(mm)}</Text>
                  <View style={{ width: '100%', height: Math.max(3, (mm / max) * BARS), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: c.isDark ? '#5BA3CB' : '#4F93B8' }} />
                </View>
              ))}
            </View>
            <View style={[row, { marginTop: 5, marginBottom: 2 }]}>
              {w.rain.map((_, m) => (
                <Text key={m} style={{ width: col, textAlign: 'center', fontSize: big ? 14.5 : 13, fontWeight: marked.has(m) ? '800' : '400', color: marked.has(m) ? tone.text.low : c.sub }} numberOfLines={1} maxFontSizeMultiplier={1.15}>{monthLetter(m)}</Text>
              ))}
            </View>
            </View>
          </View>
        ) : null}
      </View>
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: c.muted, marginTop: 10 }}>{t('Typical weather from past years. Check the forecast before you travel.')}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18, marginBottom: 12 },
  h: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  sub: { fontSize: 15, lineHeight: 21 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14, marginTop: 12 },
  band: { position: 'absolute', top: -5, bottom: -5, borderWidth: 2, borderRadius: 11 },
  lab: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8, marginBottom: 9 },
  name: { fontSize: 15, fontWeight: '700' },
  unit: { fontSize: 14.5 },
});
