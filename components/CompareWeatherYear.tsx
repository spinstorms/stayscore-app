/**
 * Weather and price by month, hotel against hotel, on Compare (Oliver, 26 Dec 2026: "useful to match pricing and
 * weather"). The same figures and best months as "Weather through the year" on each hotel's page.
 */
import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { bestTime, goodMonths, heat, hotelClimate, runs, sameWeather, seaHeat, sharedMonths, type HotelClimate } from '../lib/climateMath';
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
const TWELVE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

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
        return { h, lat: h.lat, lng: h.lng, w, ratios, good, best: w ? bestTime(good, ratios) : null };
      }),
    [hotels, climate, file, today],
  );
  const have = rows.filter((r): r is (typeof rows)[number] & { w: HotelClimate } => Boolean(r.w));
  if (!have.length) return null;

  const shared = have.length === rows.length ? sharedMonths(rows) : null;
  const groups = sameWeather(rows);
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

  const head = ({ h, best }: (typeof rows)[number]) => (
    <>
      <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '700', color: sc.ink }}>{h.name}</Text>
      {best ? (
        <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub }}>
          {t(best.kind === 'both' ? 'Best for price and weather' : best.kind === 'least' ? 'Cheapest months with good weather' : 'Best months for weather')}:{' '}
          <Text style={{ fontWeight: '700', color: tone.text.low }}>{monthNames(best.months)}</Text>
        </Text>
      ) : null}
    </>
  );
  const noPrices = ({ w, ratios }: (typeof rows)[number]) =>
    w && !ratios && priced ? <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub }}>{t('We do not have a year of prices for this hotel yet.')}</Text> : null;
  // twelve columns: the weather, the prices, or both, over the months, with the best months outlined
  const strips = (name: string, months: number[], w: HotelClimate | null, ratios: (number | null)[] | null) => {
    const marked = new Set(months);
    const says = (m: number) => [w ? `${showTemp(w.high[m])}, ${w.sea ? `${t('Sea')} ${showTemp(w.sea[m])}, ` : ''}${rainText(w.rain[m])} ${inches ? t('inches of rain') : t('mm of rain')}` : '', ratios?.[m] != null ? t({ low: 'Below usual', usual: 'Usual', high: 'Above usual' }[band(ratios[m] as number, 1)]) : ''].filter(Boolean).join(', ');
    return (
      <View style={{ marginTop: 13, marginBottom: 6 }} accessible accessibilityRole="image" accessibilityLabel={`${name}. ${TWELVE.map((m) => `${monthLong(m)}: ${says(m)}`).join('. ')}`}>
        {runs([...months].sort((a, b) => a - b)).map(([a, b]) => (
          <View key={a} style={[st.band, { backgroundColor: soft, borderColor: tone.bar.low, start: a * (col + gap) - 3, width: (b - a + 1) * (col + gap) - gap + 6 }]} />
        ))}
        {w ? (
          <>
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
            {w.sea ? (
              <>
                <Text style={{ fontSize: 14, fontWeight: '700', color: sc.ink, marginTop: 9, marginBottom: 4 }}>{t('Sea')}</Text>
                <View style={row}>
                  {w.sea.map((x, m) => (
                    <View key={m} style={{ width: col, borderRadius: 7, paddingVertical: big ? 9 : 7, alignItems: 'center', backgroundColor: seaHeat(x) }}>
                      <Text style={{ fontSize: big ? 15.5 : 13, fontWeight: '700', letterSpacing: -0.4, color: '#1B1A17' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{showTemp(x, false)}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </>
        ) : null}
        {ratios ? (
          <View style={[row, { marginTop: w ? 5 : 0 }]}>
            {ratios.map((r, m) => (
              <View key={m} style={{ width: col, height: w ? 12 : 16, borderRadius: w ? 4 : 5, backgroundColor: r == null ? 'transparent' : tone.bar[band(r, 1)] }} />
            ))}
          </View>
        ) : null}
        <View style={[row, { marginTop: 4 }]}>
          {TWELVE.map((m) => (
            <Text key={m} style={{ width: col, textAlign: 'center', fontSize: big ? 14.5 : 13, fontWeight: marked.has(m) ? '800' : '400', color: marked.has(m) ? tone.text.low : sc.sub }} numberOfLines={1} maxFontSizeMultiplier={1.15}>{monthLetter(m)}</Text>
          ))}
        </View>
      </View>
    );
  };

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
      <View onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
        {groups.map((g, i) => {
          const one = g.rows.length === 1 ? g.rows[0] : null;
          // hotels in one place: their weather once, marked with the months that suit them all, then each one's prices
          const all = one ? one.best : sharedMonths(g.rows);
          return (
            <View key={g.rows[0].h.id} style={{ marginTop: i ? 24 : 10 }}>
              {one ? null : groups.length > 1 ? <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '700', color: sc.ink }}>{g.rows.map((r) => r.h.name).join(', ')}</Text> : null}
              {!one || i === groups.findIndex((x) => x.rows.length === 1) ? (
                <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub, marginBottom: one ? 10 : 0 }}>
                  {t(!one ? (g.rows.length > 2 ? 'Much the same weather at all three, so here it is once: afternoon high (°{0}) and rain ({1}).' : 'Much the same weather at both, so here it is once: afternoon high (°{0}) and rain ({1}).') : priced ? 'From the top: afternoon high (°{0}), rain ({1}) and price.' : 'From the top: afternoon high (°{0}) and rain ({1}).', { 0: unit, 1: t(inches ? 'inches' : 'mm') })}
                </Text>
              ) : null}
              {one ? head(one) : null}
              {!g.w ? (
                <Text style={{ fontSize: 14, lineHeight: 20, color: sc.sub, marginTop: 4 }}>{t('We do not have the weather by month for this hotel yet.')}</Text>
              ) : wide > 0 ? (
                strips(g.rows.map((r) => r.h.name).join(', '), all?.months ?? [], g.w, one?.ratios ?? null)
              ) : null}
              {one ? noPrices(one) : g.rows.map((r) => (
                <View key={r.h.id} style={{ marginTop: 14 }}>
                  {head(r)}
                  {r.ratios && wide > 0 ? strips(r.h.name, r.best?.months ?? [], null, r.ratios) : null}
                  {noPrices(r)}
                </View>
              ))}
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
