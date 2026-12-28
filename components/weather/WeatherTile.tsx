import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { aroundPhoto } from '../../lib/arrivalPhotos';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { showTemp, type DayWx, type StopWx } from '../../lib/packing';
import { Ionicons } from '../../lib/SystemIcon';
import { useTempUnit } from '../../lib/temperature';
import { HEAVY, STRONG } from '../../lib/theme';
import { Text } from '../../lib/TText';
import { dayShade } from '../../lib/weatherColours';
import { useStayOdds } from '../../lib/store';
import { PressableBounce } from '../Motion';
import { dayShort } from '../trips/tripFormat';
import { dayIcon, startWeatherAt } from './dayLook';

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

const ON = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 } as const;
// light at the top so the place stays bright, darker only behind the days
const VEIL = 'linear-gradient(to bottom, rgba(8,34,48,0.30) 0%, rgba(8,34,48,0.26) 45%, rgba(8,34,48,0.66) 100%)';

/**
 * The weather of one stay, or of where you land, under the hotel or the flight: a small version of the weather page it opens
 * (Oliver, 28 Dec 2026, on the yellow slab it was: "it looks a bit meh... it's not consistent when you click on it"; picked from
 * three drawings). The place's photo, one big number, and each day as a part of the coloured line: gold is dry, blue is wet.
 */
export function WeatherTile({ wx, place, stopKey, onPress, at }: {
  wx: StopWx | null;
  /** where it is */
  place?: string;
  /** the stop's key on the weather page */
  stopKey?: string;
  onPress?: () => void;
  /** for the photo of the place; `hotelId` is the stay, whose own photo is on the card above */
  at?: { lat?: number | null; lng?: number | null; country?: string | null; hotelId?: string };
}) {
  const [w, setW] = useState(0);
  const { hotels } = useStayOdds();
  useTempUnit();
  const photo = useMemo(() => (at ? aroundPhoto(hotels, at) : undefined), [hotels, at?.lat, at?.lng, at?.country, at?.hotelId]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = wx?.days ?? [];
  if (!wx || !days.length) return null;
  const high = avg(days.map((d) => d.max)), low = avg(days.map((d) => d.min)), rain = avg(days.map((d) => d.rain));
  const sh = dayShade(high, rain);
  // without a photo the card keeps the colour of its weather
  const on = photo ? ON : { color: sh.ink };
  const row = w ? days.slice(0, Math.max(1, Math.min(10, Math.floor((w - 28) / 38)))) : [];
  const seg = (w - 28) / Math.max(1, row.length);
  const roomy = seg >= 66;
  const facts = [{ v: showTemp(low, false), l: t('at night') }, { v: `${Math.round(rain)}%`, l: t('rain') }];
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => { lightImpact(); if (stopKey) startWeatherAt(stopKey); onPress?.(); }}
      accessibilityRole="button"
      accessibilityLabel={[place, `${t('Weather')}: ${showTemp(high, false)}`, t(sh.word), `${t('{0} at night', { 0: showTemp(low, false) })}`, `${Math.round(rain)}% ${t('rain')}`, t(wx.typical ? 'usual for these dates' : wx.mixed ? 'forecast, then usual' : 'forecast')].filter(Boolean).join(', ')}
      accessibilityHint={t('Opens the full forecast')}
      style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: photo ? '#1F3A43' : sh.bg }}
    >
      {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={160} /> : null}
      {photo ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: VEIL, experimental_backgroundImage: VEIL } as object]} /> : null}
      <View style={{ paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11 }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[on, { flex: 1, fontSize: 18, lineHeight: 22, fontWeight: STRONG }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{place ?? t('Weather')}</Text>
          <Ionicons name="chevron-forward" size={18} color={on.color} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 16 }}>
          <Text style={[on, { flex: 1, fontSize: 68, lineHeight: 74, fontWeight: HEAVY, letterSpacing: -2.6 }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{showTemp(high, false)}</Text>
          {facts.map((x) => (
            <View key={x.l} style={{ alignItems: 'flex-end', paddingBottom: 9 }}>
              <Text style={[on, { fontSize: 22, lineHeight: 26, fontWeight: HEAVY }]} maxFontSizeMultiplier={1.2}>{x.v}</Text>
              <Text style={[on, { fontSize: 14, lineHeight: 18, fontWeight: STRONG }]} maxFontSizeMultiplier={1.2}>{x.l}</Text>
            </View>
          ))}
        </View>
        <Text style={[on, { fontSize: 19, lineHeight: 24, fontWeight: HEAVY, marginBottom: 9 }]} numberOfLines={2} maxFontSizeMultiplier={1.25}>
          {t(sh.word)}
          {/* six months ahead this is what those dates are usually like, not a forecast */}
          <Text style={[on, { fontSize: 15, fontWeight: STRONG }]}>{` · ${t(wx.typical ? 'usually' : 'forecast')}`}</Text>
        </Text>
        {row.length ? (
          <>
            <View style={{ flexDirection: 'row', height: 36, borderRadius: 18, overflow: 'hidden', borderWidth: photo ? 0 : 1, borderColor: 'rgba(15,43,51,0.3)' }}>
              {row.map((d, i) => {
                const c = dayShade(d.max, d.rain);
                return (
                  <View key={d.date} style={{ flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, borderStartWidth: i ? 1 : 0, borderStartColor: 'rgba(255,255,255,0.55)' }}>
                    <Ionicons name={dayIcon(d)} size={20} color={c.ink} />
                    {roomy ? <Text style={{ color: c.ink, fontSize: 16, fontWeight: HEAVY }} maxFontSizeMultiplier={1.1}>{showTemp(d.max, false)}</Text> : null}
                  </View>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', marginTop: 5 }}>
              {row.map((d) => (
                <View key={d.date} style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={[on, { fontSize: 14, lineHeight: 17, fontWeight: STRONG }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>{dayShort(d.date)}</Text>
                  {roomy ? null : <Text style={[on, { fontSize: 15, lineHeight: 19, fontWeight: HEAVY }]} maxFontSizeMultiplier={1.1}>{showTemp(d.max, false)}</Text>}
                </View>
              ))}
            </View>
          </>
        ) : null}
      </View>
    </PressableBounce>
  );
}
