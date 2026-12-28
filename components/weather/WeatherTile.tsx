import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { showTemp, type DayWx, type StopWx } from '../../lib/packing';
import { Ionicons } from '../../lib/SystemIcon';
import { useTempUnit } from '../../lib/temperature';
import { HEAVY, STRONG } from '../../lib/theme';
import { Text } from '../../lib/TText';
import { dayShade } from '../../lib/weatherColours';
import { PressableBounce } from '../Motion';
import { dayShort } from '../trips/tripFormat';
import { dayIcon, startWeatherAt } from './dayLook';
import { LiveIcon } from './LiveIcon';

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

/** the kind of day most of them are; the rain is then the stay's own, so the big picture always agrees with the word */
function mainDay(days: DayWx[]): DayWx {
  const n: Record<string, number> = {};
  days.forEach((d) => { n[dayIcon(d)] = (n[dayIcon(d)] ?? 0) + 1; });
  return days.reduce((a, d) => (n[dayIcon(d)] > n[dayIcon(a)] ? d : a), days[0]);
}

/**
 * The weather of one stay, or of where you land, as a card of its own under the hotel or the flight (Oliver, 28 Dec 2026: "that should
 * be a separate card as well that you can click on to make it clear there's weather"). The whole card is the colour of that weather:
 * gold is dry, blue is wet. A tap opens the full page at that stop.
 */
export function WeatherTile({ wx, place, stopKey, onPress }: {
  wx: StopWx | null;
  /** where, when the box above is not that place (a flight's landing) */
  place?: string;
  /** the stop's key on the weather page */
  stopKey?: string;
  onPress?: () => void;
}) {
  const [w, setW] = useState(0);
  useTempUnit();
  const days = wx?.days ?? [];
  if (!wx || !days.length) return null;
  const high = avg(days.map((d) => d.max)), low = avg(days.map((d) => d.min)), rain = avg(days.map((d) => d.rain));
  const sh = dayShade(high, rain);
  const under = [t('{0} at night', { 0: showTemp(low, false) }), `${Math.round(rain)}% ${t('rain')}`].join(' · ');
  // the days on their own line, as many as fit at a size you can read
  const fit = w ? Math.max(1, Math.min(days.length, 10, Math.floor((w - 20) / 50))) : 0;
  const row = days.length > 1 ? days.slice(0, fit) : [];
  const light = sh.ink === '#FFFFFF';
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => { lightImpact(); if (stopKey) startWeatherAt(stopKey); onPress?.(); }}
      accessibilityRole="button"
      accessibilityLabel={[place, `${t('Weather')}: ${showTemp(high, false)}`, t(sh.word), under, t(wx.typical ? 'usual for these dates' : wx.mixed ? 'forecast, then usual' : 'forecast')].filter(Boolean).join(', ')}
      accessibilityHint={t('Opens the full forecast')}
      style={{ borderRadius: 20, overflow: 'hidden', backgroundColor: sh.bg }}
    >
      <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
        {place ? <Text style={{ color: sh.ink, fontSize: 16, lineHeight: 20, fontWeight: STRONG, paddingHorizontal: 14, paddingTop: 11, marginBottom: -4 }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{place}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 }}>
          <LiveIcon name={dayIcon({ ...mainDay(days), rain })} size={42} color={sh.ink} />
          <Text style={{ color: sh.ink, fontSize: 40, lineHeight: 46, fontWeight: HEAVY, letterSpacing: -1.4 }} maxFontSizeMultiplier={1.15}>{showTemp(high, false)}</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: sh.ink, fontSize: 18, lineHeight: 22, fontWeight: STRONG }} numberOfLines={2} maxFontSizeMultiplier={1.25}>
              {t(sh.word)}
              {/* six months ahead this is what those dates are usually like, not a forecast */}
              <Text style={{ fontSize: 14.5, fontWeight: '600' }}>{` · ${t(wx.typical ? 'usually' : 'forecast')}`}</Text>
            </Text>
            <Text style={{ color: sh.ink, fontSize: 14.5, lineHeight: 19, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{under}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={sh.ink} />
        </View>
        {row.length ? (
          <View style={{ flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: light ? 'rgba(255,255,255,0.4)' : 'rgba(15,43,51,0.3)' }}>
            {row.map((d) => (
              <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Text style={{ fontSize: 14, lineHeight: 17, fontWeight: '600', color: sh.ink }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>{dayShort(d.date)}</Text>
                <Ionicons name={dayIcon(d)} size={22} color={sh.ink} />
                <Text style={{ fontSize: 15, lineHeight: 18, fontWeight: HEAVY, color: sh.ink }} maxFontSizeMultiplier={1.1}>{showTemp(d.max, false)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </PressableBounce>
  );
}
