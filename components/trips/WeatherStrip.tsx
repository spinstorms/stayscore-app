import { Ionicons } from '../../lib/SystemIcon';
import React, { useState } from 'react';
import { View } from 'react-native';
import { t } from '../../lib/i18n';
import { showTemp, summarise, type StopWx } from '../../lib/packing';
import { useTempUnit } from '../../lib/temperature';
import { Text } from '../../lib/TText';
import { PressableBounce } from '../Motion';
import { weatherLine } from '../StayWeather';
import { dayShort } from './tripFormat';
import type { TripCardColors } from './tripCardColors';
import { skyColour, skyIcon } from './TripWeatherCard';

/**
 * The weather of one stay inside its own box (Oliver, 27 Dec 2026: "if you can show the weather too, that would be good rather
 * than just saying click on it here"): the usual high and low with the rain, then a small sky for every day that fits. A tap
 * still opens the full page with each hour, sunrise, wind and UV.
 */
export function WeatherStrip({ wx, c, onPress }: { wx: StopWx | null; c: TripCardColors; onPress?: () => void }) {
  const [w, setW] = useState(0);
  useTempUnit();
  const line = wx ? weatherLine(wx) : null;
  if (!wx || !line || !summarise(wx, [wx])) return null;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const rain = line.text.split(' · ')[1];
  const cell = 46;
  const fit = w ? Math.max(1, Math.min(7, Math.floor((w - 128) / cell))) : 0;
  const days = wx.days.slice(0, fit);
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('Weather')}: ${line.text}, ${t(line.tag)}`}
      accessibilityHint={t('Opens the full forecast')}
      style={{ paddingHorizontal: 14, paddingVertical: 10 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 20, lineHeight: 24, fontWeight: '900', color: c.ink }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3}>
            {showTemp(avg(wx.days.map((d) => d.max)), false)}
            <Text style={{ color: c.sub, fontWeight: '700' }}>{` / ${showTemp(avg(wx.days.map((d) => d.min)), false)}`}</Text>
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 19, fontWeight: '600', color: c.sub }} numberOfLines={2} maxFontSizeMultiplier={1.3}>
            {[t(line.short), rain].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {days.map((d) => {
          const icon = skyIcon(d);
          return (
            <View key={d.date} style={{ width: cell, alignItems: 'center', gap: 2 }}>
              <Text style={{ fontSize: 15, lineHeight: 18, fontWeight: '600', color: c.sub }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>{dayShort(d.date)}</Text>
              <Ionicons name={icon as never} size={22} color={skyColour(icon, c.dark)} />
              <Text style={{ fontSize: 15, lineHeight: 18, fontWeight: '800', color: c.ink }} maxFontSizeMultiplier={1.1}>{showTemp(d.max, false)}</Text>
            </View>
          );
        })}
      </View>
    </PressableBounce>
  );
}
