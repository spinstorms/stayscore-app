import { addDaysIso, allTripLegs, baseHotelId, type TripPlanMeta } from '../../lib/tripExport';
import { airportByCode } from '../../lib/airports';
import { airportTown, kmBetween } from '../../lib/legSlots';
import { Ionicons } from '../../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { generate } from '../../lib/onDeviceAI';
import { cityOf, showTemp, stopWeather, type DayWx, type StopWx } from '../../lib/packing';
import { Text } from '../../lib/TText';
import { useTempUnit } from '../../lib/temperature';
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

/** the town, as the planner names it: "Chao Phraya River, Bangkok, Thailand" is Bangkok, not the river */
export function townOf(h: Hotel): string {
  const country = (h.country || '').trim().toLowerCase();
  // drop the country, then the town is the last part ("Chao Phraya River, Bangkok" is Bangkok)
  const parts = String(h.location || '').split(',').map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== country);
  return parts[parts.length - 1] || cityOf(h);
}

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

export function skyColour(icon: string, dark: boolean): string {
  if (icon === 'sunny') return '#F59E0B';
  if (icon === 'partly-sunny') return '#F2A33A';
  if (icon === 'thunderstorm') return dark ? '#A5B4FC' : '#4F46E5';
  if (icon === 'rainy') return dark ? '#7DD3FC' : '#0284C7';
  if (icon === 'snow') return dark ? '#E0F2FE' : '#38BDF8';
  return dark ? '#CBD5E1' : '#64748B';
}

function skyWords(d: DayWx): string {
  const icon = skyIcon(d);
  if (icon === 'thunderstorm') return 'Thunderstorms';
  if (icon === 'snow') return 'Snow';
  if (icon === 'rainy') return d.rain >= 70 ? 'Rain' : 'Showers';
  if (icon === 'cloudy') return 'Cloudy';
  if (icon === 'partly-sunny') return d.rain >= 35 ? 'Sun and showers' : 'Sunny spells';
  return 'Sunny';
}

function uvWords(uv: number): string {
  if (uv >= 11) return 'extreme';
  if (uv >= 8) return 'very high';
  if (uv >= 6) return 'high';
  if (uv >= 3) return 'moderate';
  return 'low';
}

/** the phone's own weather app for more (Apple Weather on iPhone; Google's weather on Android, or if it won't open) */
function openWeatherApp(city: string) {
  lightImpact();
  const web = `https://www.google.com/search?q=${encodeURIComponent(`weather ${city}`)}`;
  if (Platform.OS === 'ios') Linking.openURL('weather://').catch(() => Linking.openURL(web).catch(() => undefined));
  else Linking.openURL(web).catch(() => undefined);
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
  // a stop opens into its days (Oliver 14 Dec: tap the place for the detail behind the overview)
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [aiLine, setAiLine] = useState<string | null>(null);
  // re-render (and re-ask the AI line) when °C/°F changes in Settings
  const unit = useTempUnit();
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
        return wx && wx.days.length ? ({ key: `${s.hotel.id}${s.checkIn}`, city: townOf(s.hotel), when: stayRange(s.checkIn, s.checkOut), wx } as Row) : null;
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
        // in the unit the person reads (Oliver 14 Dec: the AI line said °C on a Fahrenheit phone)
        const hi = showTemp(avg(r.wx.days.map((d) => d.max)));
        const lo = showTemp(avg(r.wx.days.map((d) => d.min)));
        return `${r.city} (${r.when}): highs ${hi}, lows ${lo}, ${wetness(r.wx.days).text}, ${r.wx.typical ? 'usual for these dates' : 'forecast'}`;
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
  }, [rows, unit]);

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
            <Pressable
              onPress={() => {
                lightImpact();
                setOpenKey((k) => (k === r.key ? null : r.key));
              }}
              accessibilityRole="button"
              accessibilityState={{ expanded: openKey === r.key }}
              accessibilityHint={t('Shows each day')}
              style={({ pressed }) => [{ gap: 8 }, pressed && { opacity: 0.7 }]}
            >
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ flex: 1, color: c.ink, fontSize: big, fontWeight: '900' }} numberOfLines={1}>
                {r.city}
                <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{`  ${r.when}`}</Text>
              </Text>
              <Text style={{ color: c.ink, fontSize: big + 1, fontWeight: '900' }}>{showTemp(hi)}</Text>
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
              <Ionicons name={openKey === r.key ? 'chevron-up' : 'chevron-down'} size={16} color={c.sub} />
            </View>
            </Pressable>
            {openKey === r.key ? (
              <View style={{ gap: 2, marginTop: 4 }}>
                {r.wx.days.map((d) => {
                  const icon = skyIcon(d);
                  const day = new Date(`${d.date}T12:00:00Z`);
                  const label = day.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
                  const wet = Math.max(0, Math.min(100, Math.round(d.rain)));
                  return (
                    <View key={d.date} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line }}>
                      <View style={{ width: compact ? 78 : 92 }}>
                        <Text style={{ color: c.ink, fontSize: 14, fontWeight: '800' }} numberOfLines={1}>{label}</Text>
                        <Text style={{ color: c.muted, fontSize: 11.5, fontWeight: '700' }} numberOfLines={1}>{d.typical ? t('usually') : t('forecast')}</Text>
                      </View>
                      <Ionicons name={icon} size={24} color={skyColour(icon, c.dark)} />
                      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                        <Text style={{ color: c.ink, fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
                          {t(skyWords(d))}
                          <Text style={{ color: c.sub, fontWeight: '700' }}>{`  ·  UV ${Math.round(d.uv)} ${t(uvWords(d.uv))}`}</Text>
                        </Text>
                        {/* chance of rain as a bar, so a wet day stands out at a glance */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.line, overflow: 'hidden' }}>
                            <View style={{ width: `${wet}%`, height: 6, borderRadius: 3, backgroundColor: c.dark ? '#7DD3FC' : '#0284C7' }} />
                          </View>
                          <Text style={{ color: c.sub, fontSize: 12, fontWeight: '800', width: 70, textAlign: 'right' }} numberOfLines={1}>{t('{n}% rain', { n: String(wet) })}</Text>
                        </View>
                      </View>
                      <Text style={{ color: c.ink, fontSize: 16, fontWeight: '900', width: 34, textAlign: 'right' }}>{showTemp(d.max, false)}</Text>
                      <Text style={{ color: c.sub, fontSize: 14, fontWeight: '800', width: 30, textAlign: 'right' }}>{showTemp(d.min, false)}</Text>
                    </View>
                  );
                })}
                <Pressable
                  onPress={() => openWeatherApp(r.city)}
                  accessibilityRole="link"
                  style={({ pressed }) => [{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }, pressed && { opacity: 0.7 }]}
                >
                  <Ionicons name="open-outline" size={15} color={c.ink} />
                  <Text style={{ color: c.ink, fontSize: 13.5, fontWeight: '800' }}>
                    {Platform.OS === 'ios' ? t('More in Weather') : t('More weather for {city}', { city: r.city })}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** the planner's stops as the full weather page wants them */
export function weatherInputs(stops: WeatherStop[]): import('../../lib/weatherDetail').WxStopInput[] {
  return stops
    .filter((s) => s.hotel.lat != null && s.hotel.lng != null && s.checkIn && s.checkOut)
    .map((s) => ({ key: `${s.hotel.id}@${s.checkIn}`, name: townOf(s.hotel), lat: s.hotel.lat as number, lng: s.hotel.lng as number, checkIn: s.checkIn, checkOut: s.checkOut, hotel: s.hotel.name, hotelId: baseHotelId(s.hotel.id), brand: s.hotel.brand }));
}

/**
 * The places a trip's flights take you that aren't stays: a connection (Warsaw on TOS to WAW to LHR) and where the
 * flight home lands (London). Oliver 19 Dec, Tromsø: "seeing as we're flying to Warsaw, I expect to see the weather in
 * Warsaw". For every trip: each flight from today on whose airport is not by one of the stays. A connection covers the
 * day until the next flight leaves; anywhere else, the day you land.
 */
export function journeyWeatherStops(meta: TripPlanMeta | null | undefined, stays: WeatherStop[], today: string): import('../../lib/weatherDetail').WxStopInput[] {
  if (!meta) return [];
  const pts = stays.filter((s) => s.hotel.lat != null && s.hotel.lng != null).map((s) => ({ lat: s.hotel.lat as number, lng: s.hotel.lng as number }));
  const flights = allTripLegs(meta)
    .filter((l) => (l.mode === 'flight' || l.mode === 'seaplane') && l.date && /^\d{4}-\d{2}-\d{2}$/.test(l.date) && l.toCode)
    .sort((a, b) => `${a.date} ${a.departTime || ''}`.localeCompare(`${b.date} ${b.departTime || ''}`));
  const out: import('../../lib/weatherDetail').WxStopInput[] = [];
  const seen = new Set<string>();
  flights.forEach((f, i) => {
    const ap = airportByCode(f.toCode);
    if (!ap) return;
    // over by now: the next flight out of there has gone too
    const next = flights.slice(i + 1).find((n) => (n.fromCode || '').toUpperCase() === ap.code);
    const checkIn = f.date as string;
    const checkOut = next?.date && next.date > checkIn ? next.date : addDaysIso(checkIn, 1);
    if (checkOut <= today) return;
    // a stay there already has its weather
    if (pts.some((q) => kmBetween(ap, q) < 80)) return;
    const k = `${ap.code}@${checkIn}`;
    if (seen.has(k)) return;
    seen.add(k);
    const carrier = (f.carrier || '').toUpperCase();
    const lands = f.arriveTime ? t('lands {time}', { time: f.arriveTime }) : t('lands');
    out.push({ key: `fly-${k}`, name: airportTown(ap.code), lat: ap.lat, lng: ap.lng, checkIn, checkOut, flight: [carrier, lands].filter(Boolean).join(' ') });
  });
  return out;
}
