import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { showTemp, stopWeather, summarise, type StopWx } from '../lib/packing';
import { Text } from '../lib/TText';

/** The weather for a stay: forecast when it's close, else what those dates are usually like (10-year average). */
export function useStayWeather(lat?: number, lng?: number, checkIn?: string, checkOut?: string): StopWx | null {
  const [wx, setWx] = useState<StopWx | null>(null);
  useEffect(() => {
    let live = true;
    setWx(null);
    if (lat == null || lng == null || !checkIn || !checkOut) return;
    stopWeather(lat, lng, checkIn, checkOut).then((w) => live && setWx(w)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [lat, lng, checkIn, checkOut]);
  return wx;
}

/** "31° / 24° · rain 3 days in 10 · usually" with the sky's icon (Oliver 14 Dec: predict the weather for hotel stays) */
export function weatherLine(wx: StopWx): { icon: string; text: string; tag: string; short: string } | null {
  const sum = summarise(wx, [wx]);
  if (!sum || !wx.days.length) return null;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const hi = avg(wx.days.map((d) => d.max));
  const lo = avg(wx.days.map((d) => d.min));
  const rain = Math.round(avg(wx.days.map((d) => d.rain)) / 10);
  const rainText = rain <= 1 ? 'dry' : `rain ${rain} in 10`;
  const tag = wx.typical ? 'usual for these dates' : wx.mixed ? 'forecast, then usual' : 'forecast';
  const short = wx.typical ? 'usually' : 'forecast';
  return { icon: sum.icon, text: `${showTemp(hi, false)}/${showTemp(lo, false)} · ${rainText}`, tag, short };
}

export function StayWeatherLine({ wx, ink, sub, size = 13 }: { wx: StopWx | null; ink: string; sub: string; size?: number }) {
  // Android ignores the smallest size and shrinks large text to a speck: there it wraps instead
  const big = useWindowDimensions().fontScale > 1.3 && process.env.EXPO_OS === 'android';
  const line = wx ? weatherLine(wx) : null;
  if (!line) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }} accessibilityLabel={`Weather: ${line.text}, ${line.tag}`}>
      <Ionicons name={`${line.icon}${line.icon === 'sunny' || line.icon === 'snow' ? '' : '-outline'}` as never} size={size + 1} color="#F2A23A" />
      <Text style={{ color: sub, fontSize: size - 0.5, fontWeight: '700' }}>{line.short}</Text>
      <Text style={{ color: ink, fontSize: size, fontWeight: '700', flexShrink: 1 }} numberOfLines={big ? 3 : 1} adjustsFontSizeToFit={!big} minimumFontScale={0.78}>
        {line.text}
      </Text>
    </View>
  );
}
