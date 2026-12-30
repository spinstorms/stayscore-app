/**
 * Weather and price by month, hotel against hotel, on Compare (Oliver, 26 Dec 2026: "useful to match pricing and weather";
 * 28 Dec: "reworked to be another slidey line like we're using in the weather"). Each hotel is its own photo with the month's
 * figures in big numbers and its whole year as a coloured line; sliding any line moves the month at every hotel.
 */
import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { bestTime, goodMonths, hotelClimate, sharedMonths } from '../lib/climateMath';
import { useClimateFile } from '../lib/climateYear';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { facePhoto } from '../lib/photoSharp';
import { monthLetter, monthLong, monthShort, num1, todayIso, useGuideMoney, usePriceYearFile } from '../lib/priceYear';
import { hotelYear, monthRatios } from '../lib/priceYearMath';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp, useTempUnit } from '../lib/temperature';
import { Text } from '../lib/TText';
import { HEAVY, STRONG } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { monthShade } from '../lib/weatherColours';
import { Pic } from './HotelPhotoWall';
import { SmoothShade } from './SmoothShade';
import { Ribbon, sayRibbon } from './weather/WeatherRibbon';
import { monthNames } from './WeatherYearCard';

interface Tones { bg: string; border: string; ink: string; sub: string; muted: string }
const PAD = 18;
const on = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 7 } as const;

export function CompareWeatherYear({ hotels, sc, style }: { hotels: Hotel[]; sc: Tones; isDark: boolean; style?: StyleProp<ViewStyle> }) {
  const climate = useClimateFile();
  const { file } = usePriceYearFile();
  const unit = useTempUnit();
  const money = useGuideMoney();
  const today = todayIso();
  const [wide, setWide] = useState(0);
  const [m, setM] = useState(() => new Date().getMonth());
  const rows = useMemo(
    () =>
      hotels.map((h) => {
        const w = hotelClimate(climate, h.id);
        const y = hotelYear(file, h.id, today);
        const ratios = y ? monthRatios(y) : null;
        const good = w ? goodMonths(getBestMonths(h).months, w) : [];
        return { h, w, y, ratios, good, best: w ? bestTime(good, ratios) : null };
      }),
    [hotels, climate, file, today],
  );
  const have = rows.filter((r) => r.w);
  if (!have.length) return null;
  const shared = have.length === rows.length ? sharedMonths(rows) : null;
  const three = rows.length > 2;
  const inches = unit === 'F';
  const rain = (mm: number) => `${inches ? num1(mm / 25.4) : mm} ${inches ? 'in' : 'mm'}`;
  // side by side where each has room for its line, one under the other on a phone
  const across = wide / rows.length >= 330;
  const w = across ? Math.floor((wide - 12 * (rows.length - 1)) / rows.length) : wide;
  const cost = (r: (typeof rows)[number], k: number) => (r.y && r.ratios?.[k] != null && money ? money(r.ratios[k] * r.y.usual) : null);
  const priced = rows.some((r) => r.ratios);

  return (
    <View style={[{ gap: 12 }, style]} onLayout={(e) => setWide(Math.round(e.nativeEvent.layout.width))}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4 }}>
        <Text style={{ flexShrink: 1, fontSize: 22, lineHeight: 27, fontWeight: STRONG, letterSpacing: -0.4, color: sc.ink }} accessibilityRole="header">{t('Weather and price')}</Text>
        <Text style={{ fontSize: 22, lineHeight: 27, fontWeight: HEAVY, letterSpacing: -0.4, color: '#E8501A' }} numberOfLines={1}>{monthLong(m)}</Text>
      </View>
      {wide ? (
        <View style={{ flexDirection: across ? 'row' : 'column', gap: 12 }}>
          {rows.map((r) => {
            const face = facePhoto(r.h);
            const c = r.w;
            const marked = new Set(r.best?.months);
            const items = c ? c.high.map((x, k) => {
              const shade = monthShade(x, c.rain[k]);
              return { key: String(k), label: w >= 560 ? monthShort(k) : monthLetter(k), shade, star: marked.has(k), say: sayRibbon(`${r.h.name}, ${monthLong(k)}`, [t(shade.word), showTemp(x), `${rain(c.rain[k])} ${t('of rain')}`, c.sea ? `${t('Sea')} ${showTemp(c.sea[k])}` : undefined, cost(r, k) ? `~${cost(r, k)} ${t('a night')}` : undefined]) };
            }) : [];
            const facts = c ? [...(cost(r, m) ? [{ v: `~${cost(r, m)}`, l: t('a night') }] : []), ...(c.sea ? [{ v: showTemp(c.sea[m], false), l: t('sea') }] : []), { v: rain(c.rain[m]), l: t('rain') }] : [];
            return (
              <View key={r.h.id} style={{ width: w, minHeight: across ? 330 : 262, borderRadius: 26, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#1F3A43' }}>
                <Pic photo={{ source: face.source as { uri: string }, placeholder: face.placeholder as number }} shade={false} />
                <SmoothShade stops={[[0, 0.1], [0.25, 0.05], [0.55, 0.4], [1, 0.85]]} />
                <View style={{ paddingHorizontal: PAD, paddingBottom: 12, paddingTop: 16 }}>
                  <Text style={[on, { fontSize: 19, lineHeight: 24, fontWeight: STRONG }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{r.h.name}</Text>
                  {c ? (
                    <>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 10, rowGap: 4, marginBottom: 8 }}>
                        <View style={{ flexShrink: 0 }}>
                          <Text style={[on, { fontSize: 62, lineHeight: 68, fontWeight: HEAVY, letterSpacing: -3 }]} maxFontSizeMultiplier={1}>{showTemp(c.high[m], false)}</Text>
                          <Text style={[on, { fontSize: 18, lineHeight: 23, fontWeight: STRONG }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15}>{items[m].star ? '★ ' : ''}{t(items[m].shade.word)}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 16, paddingBottom: 2 }}>
                          {facts.map((f) => (
                            <View key={f.l} style={{ alignItems: 'flex-end' }}>
                              <Text style={[on, { fontSize: 21, lineHeight: 26, fontWeight: HEAVY, letterSpacing: -0.5 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{f.v}</Text>
                              <Text style={[on, { fontSize: 14, lineHeight: 18, fontWeight: '600' }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>{f.l}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                      <Ribbon slim="last" items={items} at={m} onAt={setM} w={w - PAD * 2} />
                    </>
                  ) : <Text style={[on, { fontSize: 15, lineHeight: 20, fontWeight: '600', marginTop: 4 }]}>{t('We do not have the weather by month for this hotel yet.')}</Text>}
                  {c && priced && !r.ratios ? <Text style={[on, { fontSize: 14, lineHeight: 18, fontWeight: '600', marginTop: 4 }]}>{t('We do not have a year of prices for this hotel yet.')}</Text> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {shared ? (
        <View style={[st.best, { backgroundColor: sc.bg, borderColor: sc.border }]} accessible>
          <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F9C74F' }}><Ionicons name="star" size={24} color="#0F2B33" /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 21, lineHeight: 26, fontWeight: STRONG, color: sc.ink }}>{monthNames(shared.months)}</Text>
            <Text style={{ fontSize: 15, lineHeight: 20, color: sc.sub }}>
              {t(shared.kind === 'both' ? (three ? 'Good for price and weather at all three' : 'Good for price and weather at both') : three ? 'Good weather at all three' : 'Good weather at both')}
            </Text>
          </View>
        </View>
      ) : null}
      <Text style={{ fontSize: 13.5, lineHeight: 19, color: sc.muted, paddingHorizontal: 4 }}>{t(priced ? 'Typical weather and prices. Check both before you travel.' : 'Typical weather from past years. Check the forecast before you travel.')}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  best: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 16 },
});
