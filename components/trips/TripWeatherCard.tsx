import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { t } from '../../lib/i18n';
import { generate } from '../../lib/onDeviceAI';
import { cityOf, showTemp, stopWeather, type DayWx, type StopWx } from '../../lib/packing';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { stayRange } from './tripFormat';
import type { TripCardColors } from './tripCardColors';

/**
 * The trip's weather on one card in the planner (Oliver 14 Dec: "a weather prediction card"). One row per stop with
 * its dates, a small sky for each day, the usual high and low and how often it rains. Within about 16 days it's the
 * Open-Meteo forecast; further out, the same dates averaged over the last 10 years, and it says which. The line on
 * top is written on the phone by Apple Intelligence or Gemini Nano when the phone has it (free, private), from these
 * figures only; otherwise a plain sentence from the same figures. The AI never predicts weather itself.
 */
export type WeatherStop = { hotel: Hotel; checkIn: string; checkOut: string };

type Row = { key: string; city: string; when: string; wx: StopWx };

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

export function skyIcon(d: Pick<DayWx, 'code' | 'rain' | 'typical'>): keyof typeof Ionicons.glyphMap {
  // an average of past years has no real sky, so draw it from how often it rained on that date
  if (d.typical) return d.rain >= 60 ? 'rainy' : d.rain >= 35 ? 'partly-sunny' : 'sunny';
  const c = d.code;
  if (c >= 95) return 'thunderstorm';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return d.rain >= 50 ? 'rainy' : 'partly-sunny';
  if (c === 3 || c === 45 || c === 48) return 'cloudy';
  if (c === 2) return 'partly-sunny';
  return 'sunny';
}

function skyColour(icon: string, dark: boolean): string {
  if (icon === 'sunny') return '#F59E0B';
  if (icon === 'partly-sunny') return '#F2A33A';
  if (icon === 'thunderstorm') return dark ? '#A5B4FC' : '#4F46E5';
  if (icon === 'rainy') return dark ? '#7DD3FC' : '#0284C7';
  if (icon === 'snow') return dark ? '#E0F2FE' : '#38BDF8';
  return dark ? '#CBD5E1' : '#64748B';
}

function feel(hi: number): string {
  if (hi >= 30) return 'hot';
  if (hi >= 24) return 'warm';
  if (hi >= 16) return 'mild';
  if (hi >= 8) return 'cool';
  return 'cold';
}

function wetness(days: DayWx[]): { text: string; storms: boolean; rainDays: number } {
  const rainDays = Math.round(avg(days.map((d) => d.rain)) / 10);
  const storms = days.filter((d) => d.code >= 95).length >= Math.max(1, Math.ceil(days.length / 3));
  const text = storms ? 'storms most days' : rainDays <= 1 ? 'dry' : rainDays <= 3 ? 'the odd shower' : rainDays <= 6 ? 'rain some days' : 'rain most days';
  return { text, storms, rainDays };
}

/** the plain sentence, used as it is when the phone has no on-device AI and as the AI's facts */
function plainSummary(rows: Row[]): string {
  const parts = rows.map((r) => {
    const hi = avg(r.wx.days.map((d) => d.max));
    return `${r.city} ${feel(hi)} and ${wetness(r.wx.days).text}`;
  });
  const wet = rows.some((r) => wetness(r.wx.days).rainDays >= 4);
  const hot = rows.some((r) => avg(r.wx.days.map((d) => d.max)) >= 30);
  const tip = wet ? 'Pack a light rain jacket.' : hot ? 'Pack for the heat and plenty of sun cream.' : '';
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, then ${parts[parts.length - 1]}.` : `${parts[0]}.`;
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}${tip ? ` ${tip}` : ''}`;
}

export function TripWeatherCard({ stops, c, compact }: { stops: WeatherStop[]; c: TripCardColors; compact?: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [aiLine, setAiLine] = useState<string | null>(null);
  const sig = stops.map((s) => `${s.hotel.id}@${s.checkIn}-${s.checkOut}`).join('|');

  useEffect(() => {
    let live = true;
    setRows(null);
    setAiLine(null);
    const dated = stops.filter((s) => s.hotel.lat != null && s.hotel.lng != null && s.checkIn && s.checkOut);
    if (!dated.length) return;
    Promise.all(
      dated.map(async (s) => {
        const wx = await stopWeather(s.hotel.lat as number, s.hotel.lng as number, s.checkIn, s.checkOut).catch(() => null);
        return wx && wx.days.length ? ({ key: `${s.hotel.id}${s.checkIn}`, city: cityOf(s.hotel), when: stayRange(s.checkIn, s.checkOut), wx } as Row) : null;
      })
    ).then((r) => {
      if (live) setRows(r.filter(Boolean) as Row[]);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const plain = useMemo(() => (rows && rows.length ? plainSummary(rows) : ''), [rows]);

  // the friendlier line from the phone's own AI, from the same figures (never new ones); silent if there's none
  useEffect(() => {
    if (!rows || !rows.length) return;
    let live = true;
    const facts = rows
      .map((r) => {
        const hi = Math.round(avg(r.wx.days.map((d) => d.max)));
        const lo = Math.round(avg(r.wx.days.map((d) => d.min)));
        return `${r.city} (${r.when}): highs ${hi}°C, lows ${lo}°C, ${wetness(r.wx.days).text}, ${r.wx.typical ? 'usual for these dates' : 'forecast'}`;
      })
      .join('\n');
    generate(
      'You write one or two short, friendly sentences about the weather on a holiday, in British English. Use only the facts given: never add a number, place or kind of weather that is not in them. End with one practical packing tip. No dashes, no emoji, no greeting.',
      facts,
      90,
      0.3
    )
      .then((s) => {
        const line = s.replace(/[—–]/g, ',').trim();
        if (live && line && line.length < 260) setAiLine(line);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [rows]);

  if (!rows || !rows.length) return null;
  const typical = rows.every((r) => r.wx.typical);
  const forecast = rows.every((r) => !r.wx.typical && !r.wx.mixed);
  const tag = typical ? t('usual for your dates, 10-year average') : forecast ? t('forecast') : t('forecast, then the usual for your dates');
  const big = compact ? 15 : 17;

  return (
    <View style={{ marginTop: 14, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.rowBg, padding: compact ? 14 : 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons name="partly-sunny" size={22} color="#F2A33A" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.sub, fontSize: 12.5, fontWeight: '900', letterSpacing: 1 }} numberOfLines={1}>
            {t('WEATHER FOR YOUR TRIP')}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
            {tag}
          </Text>
        </View>
      </View>
      <Text style={{ color: c.ink, fontSize: big, fontWeight: '700', lineHeight: big * 1.35 }}>{aiLine || plain}</Text>
      {rows.map((r) => {
        const hi = avg(r.wx.days.map((d) => d.max));
        const lo = avg(r.wx.days.map((d) => d.min));
        const w = wetness(r.wx.days);
        const days = r.wx.days.slice(0, 10);
        return (
          <View key={r.key} style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ flex: 1, color: c.ink, fontSize: big, fontWeight: '900' }} numberOfLines={1}>
                {r.city}
                <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{`  ${r.when}`}</Text>
              </Text>
              <Text style={{ color: c.ink, fontSize: big + 1, fontWeight: '900' }}>{`${showTemp(hi, false)}`}</Text>
              <Text style={{ color: c.sub, fontSize: 14, fontWeight: '800' }}>{`${showTemp(lo, false)}`}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : 8, flexWrap: 'wrap' }}>
              {days.map((d) => {
                const icon = skyIcon(d);
                return (
                  <View key={d.date} style={{ alignItems: 'center', width: compact ? 26 : 30 }} accessibilityLabel={`${d.date}: ${icon}, ${Math.round(d.max)} degrees`}>
                    <Ionicons name={icon} size={compact ? 18 : 20} color={skyColour(icon, c.dark)} />
                    <Text style={{ color: c.sub, fontSize: 11, fontWeight: '800', marginTop: 2 }}>{showTemp(d.max, false)}</Text>
                  </View>
                );
              })}
              {r.wx.days.length > days.length ? <Text style={{ color: c.muted, fontSize: 12, fontWeight: '800' }}>{`+${r.wx.days.length - days.length}`}</Text> : null}
              <Text style={{ marginLeft: 'auto', color: w.storms || w.rainDays >= 4 ? (c.dark ? '#7DD3FC' : '#0369A1') : c.sub, fontSize: 13, fontWeight: '800' }}>
                {w.rainDays <= 1 ? t('dry') : t('rain {n} days in 10', { n: String(w.rainDays) })}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
