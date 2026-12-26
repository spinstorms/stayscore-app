/**
 * Weather and price by month, hotel against hotel, on Compare (Oliver, 26 Dec 2026: "useful to match pricing and
 * weather"). The same figures and best months as "Weather through the year" on each hotel's page.
 */
import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { bestTime, goodMonths, heat, hotelClimate, runs, sharedMonths, type HotelClimate } from '../lib/climateMath';
import { useClimateFile } from '../lib/climateYear';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { monthLetter, monthLong, num1, todayIso, usePriceYearFile } from '../lib/priceYear';
import { bandColors } from '../lib/priceYearColors';
import { band, hotelYear, monthRatios } from '../lib/priceYearMath';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp, useTempUnit } from '../lib/temperature';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { PriceKey } from './PriceBars';
import { monthNames } from './WeatherYearCard';

interface Tones { bg: string; border: string; ink: string; sub: string; muted: string }
const BARS = 40;

export function CompareWeatherYear({ hotels, sc, isDark, style }: { hotels: Hotel[]; sc: Tones; isDark: boolean; style?: StyleProp<ViewStyle> }) {
  const climate = useClimateFile();
  const { file } = usePriceYearFile();
  const unit = useTempUnit();
  const today = todayIso();
  const [wide, setWide] = useState(0);
  const tone = bandColors(isDark);
  const rows = useMemo(
    () =>
      hotels.map((h) => {
        const w = hotelClimate(climate, h.id);
        const y = hotelYear(file, h.id, today);
        const ratios = y ? monthRatios(y) : null;
        const good = w ? goodMonths(getBestMonths(h).months, w) : [];
        return { h, w, ratios, good, best: w ? bestTime(good, ratios) : null };
      }),
    [hotels, climate, file, today],
  );
  const have = rows.filter((r): r is (typeof rows)[number] & { w: HotelClimate } => Boolean(r.w));
  if (!have.length) return null;

  const shared = have.length === rows.length ? sharedMonths(rows) : null;
  const max = Math.max(...have.flatMap((r) => r.w.rain), 1); // one scale, so a taller bar is always a wetter month
  const inches = unit === 'F';
  const rainText = (mm: number) => (inches ? num1(mm / 25.4) : String(mm));
  const big = wide >= 560;
  const gap = big ? 6 : 3;
  const col = (wide - gap * 11) / 12;
  const soft = isDark ? '#12332D' : '#E2F1ED';
  const row = { flexDirection: 'row' as const, gap };
  const priced = have.some((r) => r.ratios);
  const three = rows.length > 2;

  return (
    <View style={[st.card, { backgroundColor: sc.bg, borderColor: sc.border }, style]}>
      <Text style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, color: sc.ink }} accessibilityRole="header">{t('Weather and price by month')}</Text>
      {shared ? (
        <View style={[st.best, { backgroundColor: soft }]} accessible>
          <Ionicons name="star" size={24} color={tone.bar.low} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, color: sc.ink }}>
              {t(shared.kind === 'both' ? (three ? 'Good for price and weather at all three' : 'Good for price and weather at both') : three ? 'Good weather at all three' : 'Good weather at both')}
            </Text>
            <Text style={{ fontSize: 19, lineHeight: 24, fontWeight: '800', color: tone.text.low }}>{monthNames(shared.months)}</Text>
          </View>
        </View>
      ) : null}
      <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub, marginTop: 10 }}>
        {t(priced ? 'From the top: afternoon high (°{0}), rain ({1}) and price.' : 'From the top: afternoon high (°{0}) and rain ({1}).', { 0: unit, 1: t(inches ? 'inches' : 'mm') })}
      </Text>
      <View onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
        {rows.map(({ h, w, ratios, best }) => {
          const marked = new Set(best?.months);
          return (
            <View key={h.id} style={{ marginTop: 18 }}>
              <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '700', color: sc.ink }}>{h.name}</Text>
              {w && best ? (
                <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub }}>
                  {t(best.kind === 'both' ? 'Best for price and weather' : best.kind === 'least' ? 'Cheapest months with good weather' : 'Best months for weather')}:{' '}
                  <Text style={{ fontWeight: '700', color: tone.text.low }}>{monthNames(best.months)}</Text>
                </Text>
              ) : null}
              {!w ? (
                <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub, marginTop: 4 }}>{t('We do not have the weather by month for this hotel yet.')}</Text>
              ) : wide > 0 ? (
                <View
                  style={{ marginTop: 13, marginBottom: 6 }}
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={`${h.name}. ${w.high.map((x, m) => `${monthLong(m)}: ${showTemp(x)}, ${rainText(w.rain[m])} ${inches ? t('inches of rain') : t('mm of rain')}${ratios?.[m] != null ? `, ${t({ low: 'Below usual', usual: 'Usual', high: 'Above usual' }[band(ratios[m] as number, 1)])}` : ''}`).join('. ')}`}
                >
                  {runs([...marked].sort((a, b) => a - b)).map(([a, b]) => (
                    <View key={a} style={[st.band, { backgroundColor: soft, borderColor: tone.bar.low, start: a * (col + gap) - 3, width: (b - a + 1) * (col + gap) - gap + 6 }]} />
                  ))}
                  <View style={row}>
                    {w.high.map((x, m) => (
                      <View key={m} style={{ width: col, borderRadius: 7, paddingVertical: big ? 9 : 7, alignItems: 'center', backgroundColor: heat(x) }}>
                        <Text style={{ fontSize: big ? 15.5 : 13, fontWeight: '700', letterSpacing: -0.4, color: '#1B1A17' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{showTemp(x, false)}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={[row, { alignItems: 'flex-end', marginTop: 6 }]}>
                    {w.rain.map((mm, m) => (
                      <View key={m} style={{ width: col, alignItems: 'center' }}>
                        <Text style={{ fontSize: big ? 14 : 12, fontWeight: '600', letterSpacing: -0.3, marginBottom: 2, color: sc.ink }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{rainText(mm)}</Text>
                        <View style={{ width: '100%', height: Math.max(3, (mm / max) * BARS), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: isDark ? '#5BA3CB' : '#4F93B8' }} />
                      </View>
                    ))}
                  </View>
                  {ratios ? (
                    <View style={[row, { marginTop: 5 }]}>
                      {ratios.map((r, m) => (
                        <View key={m} style={{ width: col, height: 12, borderRadius: 4, backgroundColor: r == null ? 'transparent' : tone.bar[band(r, 1)] }} />
                      ))}
                    </View>
                  ) : null}
                  <View style={[row, { marginTop: 4 }]}>
                    {w.rain.map((_, m) => (
                      <Text key={m} style={{ width: col, textAlign: 'center', fontSize: big ? 14.5 : 13, fontWeight: marked.has(m) ? '800' : '400', color: marked.has(m) ? tone.text.low : sc.sub }} numberOfLines={1} maxFontSizeMultiplier={1.15}>{monthLetter(m)}</Text>
                    ))}
                  </View>
                </View>
              ) : null}
              {w && !ratios && priced ? <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub }}>{t('We do not have a year of prices for this hotel yet.')}</Text> : null}
            </View>
          );
        })}
      </View>
      {priced ? <View style={{ marginTop: 14 }}><PriceKey isDark={isDark} color={sc.sub} /></View> : null}
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: sc.muted, marginTop: 10 }}>
        {t('Typical weather from past years. Check the forecast before you travel.')}
        {priced ? ` ${t('Price colours are against each hotel’s own usual price.')}` : ''}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 14, marginTop: 12 },
  band: { position: 'absolute', top: -5, bottom: -5, borderWidth: 2, borderRadius: 11 },
});
