import { useFoldablePosture, usePageInsets } from '../../lib/layout';
import { floatBox, FLOAT_GAP, FLOAT_RADIUS, floatRoom } from '../../lib/floatBox';
import { Ionicons } from '../../lib/SystemIcon';
import { useReduceMotion } from '../../lib/reduceMotion';
import { SymbolView } from 'expo-symbols';
import { router, Stack } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useStayOdds } from '../../lib/store';
import { FloatIn, PressableBounce } from '../Motion';
import { WordShade } from '../WordShade';
import { InsightBox } from '../InsightBox';
import { lightImpact } from '../../lib/haptics';
import { dateLocale, keepLtr, t } from '../../lib/i18n';
import { generate, useOnDeviceAI } from '../../lib/onDeviceAI';
import { showTemp, todayIso, type DayWx } from '../../lib/packing';
import { Text } from '../../lib/TText';
import { HEAVY, STRONG } from '../../lib/theme';
import { usesFahrenheit, useTempUnit } from '../../lib/temperature';
import { brandLogoSource } from '../../lib/widgetSync';
import { BrandPlate } from '../BrandPlate';
import { useDarkFoot } from '../../lib/navButtons';
import { useScreenStatusBar } from '../../lib/useScreenStatusBar';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { widePhotoUri } from '../../lib/widePhotos';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TRIP_WEATHER_LAST_KEY } from '../../lib/widgetSync';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { regionalPhotoForHotel } from '../../lib/regionalPhotos';
import { arrivalPhoto, nearHotelPhoto } from '../../lib/arrivalPhotos';
import { dayShade } from '../../lib/weatherColours';
import { dayIcon, weatherStart } from './dayLook';
import { LiveIcon } from './LiveIcon';
import { RibbonScene, sayRibbon } from './WeatherRibbon';
import {
  clock, compassPoint, localNow, usesMiles, minutesOf, moonPhase, openTripWeather, showDistance, showSnow, showSpeed, stopDetail, tripWeatherArgs,
  type DayDetail, type HourWx, type StopDetail, type WxStopInput,
} from '../../lib/weatherDetail';

/**
 * The trip's weather as a page of its own, laid out like Apple Weather (Oliver 14 Dec: "the weather card is very
 * boring... make something that looks like Apple Weather; sunrise and sunset help with planning; make it clear we use
 * AI"). One page per stop: a sky that matches the weather there (stars at night), the big temperature, a line written
 * by the phone's own AI (labelled as such), each hour, each day of the stay with its temperature bar, then tiles for
 * sunrise and sunset, UV, wind, feels like, rain, humidity, visibility and the moon. On a wide screen the stops sit in a
 * list on the left, as Apple's do; on a phone you swipe between them.
 */

const WHITE = '#FFFFFF';
const SOFT = 'rgba(255,255,255,0.72)';
const FAINT = 'rgba(255,240,226,0.62)';
/** StayOdds orange, for the little icons on each card: ours, not Apple's grey (Oliver 14 Dec: "it looks like Apple") */
const ACCENT = '#FFB37E';
const LINE = 'rgba(255,255,255,0.16)';
const CARD = 'rgba(16,22,44,0.40)';
const CARD_BORDER = 'rgba(255,214,176,0.16)';
const grad = (css: string) => ({ backgroundImage: css, experimental_backgroundImage: css }) as never;

// ---------------------------------------------------------------- the sky and its icons

type Sky = { top: string; bottom: string; stars: number; clouds: number };

/** an average of past years has no real sky, so its look comes from how often it rained on that date */
function codeOf(d: Pick<DayWx, 'code' | 'rain' | 'typical'> & { mm?: number }): number {
  if (!d.typical) {
    // a drizzle code with no rain to speak of reads as "Drizzle" over a dry day: show the sky instead
    const wetCode = (d.code >= 51 && d.code <= 67) || (d.code >= 80 && d.code <= 82);
    if (wetCode && d.rain < 40 && (d.mm ?? 0) < 1) return 2;
    return d.code;
  }
  if (d.code >= 95 && d.rain >= 50) return 95;
  return d.rain >= 60 ? 61 : d.rain >= 35 ? 80 : d.rain >= 20 ? 2 : 1;
}

function skyFor(code: number, isDay: boolean): Sky {
  const storm = code >= 95;
  const rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const grey = code === 3 || code === 45 || code === 48;
  if (!isDay) {
    if (storm || rain) return { top: '#141826', bottom: '#2E3448', stars: 0, clouds: 3 };
    if (grey) return { top: '#161B2E', bottom: '#353D58', stars: 0.25, clouds: 3 };
    return { top: '#0C1230', bottom: '#33406E', stars: 1, clouds: code === 2 ? 2 : 1 };
  }
  if (storm) return { top: '#252A3C', bottom: '#525A73', stars: 0, clouds: 3 };
  if (rain) return { top: '#3D4A5D', bottom: '#738296', stars: 0, clouds: 3 };
  if (snow) return { top: '#7F95AD', bottom: '#C9D4E0', stars: 0, clouds: 3 };
  if (grey) return { top: '#5F6F84', bottom: '#A2AFBE', stars: 0, clouds: 3 };
  if (code === 2) return { top: '#3E7CC4', bottom: '#93BEE8', stars: 0, clouds: 2 };
  return { top: '#2A78D6', bottom: '#86C0F2', stars: 0, clouds: 1 };
}

function words(code: number, isDay = true): string {
  if (code >= 95) return 'Thunderstorms';
  if (code === 85 || code === 86 || (code >= 71 && code <= 77)) return 'Snow';
  if (code === 65 || code === 82) return 'Heavy rain';
  if (code >= 80 && code <= 81) return 'Showers';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code === 45 || code === 48) return 'Fog';
  if (code === 3) return 'Cloudy';
  if (code === 2) return 'Partly cloudy';
  if (code === 1) return isDay ? 'Mostly sunny' : 'Mostly clear';
  return isDay ? 'Sunny' : 'Clear';
}

function symbolFor(code: number, isDay: boolean): { sf: string; ion: keyof typeof Ionicons.glyphMap; color: string } {
  if (code >= 95) return { sf: 'cloud.bolt.rain.fill', ion: 'thunderstorm', color: '#C7D2FE' };
  if (code === 85 || code === 86 || (code >= 71 && code <= 77)) return { sf: 'cloud.snow.fill', ion: 'snow', color: '#E0F2FE' };
  if (code === 65 || code === 82) return { sf: 'cloud.heavyrain.fill', ion: 'rainy', color: '#7DD3FC' };
  if (code >= 80 && code <= 81) return { sf: isDay ? 'cloud.sun.rain.fill' : 'cloud.moon.rain.fill', ion: 'rainy', color: '#7DD3FC' };
  if ((code >= 51 && code <= 67)) return { sf: code <= 57 ? 'cloud.drizzle.fill' : 'cloud.rain.fill', ion: 'rainy', color: '#7DD3FC' };
  if (code === 45 || code === 48) return { sf: 'cloud.fog.fill', ion: 'cloudy', color: '#E2E8F0' };
  if (code === 3) return { sf: 'cloud.fill', ion: 'cloudy', color: '#E2E8F0' };
  if (code === 2) return { sf: isDay ? 'cloud.sun.fill' : 'cloud.moon.fill', ion: isDay ? 'partly-sunny' : 'cloudy-night', color: isDay ? '#FCD34D' : '#E2E8F0' };
  return { sf: isDay ? 'sun.max.fill' : 'moon.stars.fill', ion: isDay ? 'sunny' : 'moon', color: isDay ? '#FACC15' : '#F1F5F9' };
}

function WxIcon({ code, isDay = true, size = 26 }: { code: number; isDay?: boolean; size?: number }) {
  const s = symbolFor(code, isDay);
  const fb = <Ionicons name={s.ion} size={size} color={s.color} />;
  if (Platform.OS !== 'ios') return fb;
  return <SymbolView name={s.sf as never} type="multicolor" size={size} style={{ width: size + 6, height: size }} fallback={fb} />;
}

function Glyph({ sf, ion, size = 15, color = ACCENT }: { sf: string; ion: keyof typeof Ionicons.glyphMap; size?: number; color?: string }) {
  const fb = <Ionicons name={ion} size={size} color={color} />;
  if (Platform.OS !== 'ios') return fb;
  return <SymbolView name={sf as never} size={size} tintColor={color} style={{ width: size + 3, height: size }} fallback={fb} />;
}

/** temperature colours for the day bars, cool blue to hot orange */
function heat(c: number): string {
  if (c < 0) return '#93C5FD';
  if (c < 8) return '#67E8F9';
  if (c < 15) return '#5EEAD4';
  if (c < 20) return '#A3E635';
  if (c < 25) return '#FACC15';
  if (c < 30) return '#FB923C';
  return '#F97316';
}

const STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return { x: r(1) * 100, y: r(2) * 70, s: r(3) > 0.85 ? 2.4 : r(3) > 0.5 ? 1.6 : 1.1, o: 0.35 + r(4) * 0.6 };
});

function SkyBackdrop({ sky, under }: { sky: Sky; /** drawn over the sky's colour but under its clouds and stars (the hotel photo) */ under?: React.ReactNode }) {
  const drift = useRef(new Animated.Value(0)).current;
  const still = useReduceMotion();
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 26000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 26000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [drift, still]);
  const tx = drift.interpolate({ inputRange: [0, 1], outputRange: [-36, 36] });
  const cloud = (top: string, left: string, w: number, h: number, o: number, key: string) => (
    <Animated.View
      key={key}
      pointerEvents="none"
      style={[{ position: 'absolute', top: top as never, left: left as never, width: w, height: h, opacity: o, transform: [{ translateX: tx }] }, grad('radial-gradient(ellipse at center, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.18) 40%, rgba(255,255,255,0) 70%)')]}
    />
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: sky.top }, grad(`linear-gradient(to bottom, ${sky.top} 0%, ${sky.bottom} 100%)`)]}>
      {under}
      {sky.stars > 0
        ? STARS.map((st, i) => (
            <View key={i} style={{ position: 'absolute', left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, borderRadius: st.s, backgroundColor: WHITE, opacity: st.o * sky.stars }} />
          ))
        : null}
      {sky.clouds >= 1 ? cloud('6%', '-10%', 420, 160, 0.5, 'a') : null}
      {sky.clouds >= 2 ? cloud('16%', '45%', 480, 180, 0.45, 'b') : null}
      {sky.clouds >= 3 ? cloud('-2%', '25%', 560, 220, 0.6, 'c') : null}
      {sky.clouds >= 3 ? cloud('30%', '-20%', 520, 200, 0.4, 'd') : null}
    </View>
  );
}

// ---------------------------------------------------------------- what each stop shows

type Hero = { temp: number; code: number; isDay: boolean; hi: number; lo: number; line: string };

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

function stayLabel(s: WxStopInput): string {
  // built from parts so it always reads "Sat 16 to Tue 19 Jan", never "Tue, Jan 19" (Oliver 14 Dec)
  const fmt = (iso: string, withMonth: boolean) => {
    const d = new Date(`${iso}T12:00:00Z`);
    const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(undefined, { ...o, timeZone: 'UTC' });
    return [part({ weekday: 'short' }).replace(/[.,]/g, ''), String(d.getUTCDate()), withMonth ? part({ month: 'short' }).replace('.', '') : ''].filter(Boolean).join(' ');
  };
  // a place on the way (a connection, or where the flight home lands): the day and the flight, not a stay
  if (s.flight) return `${fmt(s.checkIn, true)} · ${s.flight}`;
  return `${fmt(s.checkIn, s.checkIn.slice(0, 7) !== s.checkOut.slice(0, 7))} ${t('to')} ${fmt(s.checkOut, true)}`;
}

function heroOf(d: StopDetail): Hero {
  const days = d.days;
  const first = days[0];
  if (d.underway && d.now) {
    return { temp: d.now.temp, code: d.now.code, isDay: d.now.isDay, hi: first.max, lo: first.min, line: `${t('Now')} · ${clock(localNow(d.offsetSec))} ${t('local time')}` };
  }
  const kinds: Record<number, number> = {};
  for (const x of days) kinds[codeOf(x)] = (kinds[codeOf(x)] || 0) + 1;
  const code = Number(Object.entries(kinds).sort((a, b) => b[1] - a[1])[0][0]);
  return {
    temp: avg(days.map((x) => x.max)),
    code,
    isDay: true,
    hi: Math.max(...days.map((x) => x.max)),
    lo: Math.min(...days.map((x) => x.min)),
    line: d.wx.typical ? t('Usual daytime high for your dates') : d.wx.mixed ? t('Daytime high, forecast then usual') : t('Forecast daytime high'),
  };
}

function wetness(days: DayWx[]): string {
  const n = Math.round(avg(days.map((x) => x.rain)) / 10);
  if (days.some((x) => !x.typical && x.code >= 95)) return 'storms on some days';
  return n <= 1 ? 'dry' : n <= 3 ? 'the odd shower' : n <= 6 ? 'rain on some days' : 'rain most days';
}

function feel(c: number): string {
  if (c >= 30) return 'Hot';
  if (c >= 24) return 'Warm';
  if (c >= 16) return 'Mild';
  if (c >= 8) return 'Cool';
  return 'Cold';
}

function plainSummary(d: StopDetail): string {
  const hi = avg(d.days.map((x) => x.max));
  const lo = avg(d.days.map((x) => x.min));
  const first = d.days[0];
  const sun = first.polar === 'night'
    ? ' It is polar night: the sun stays below the horizon all day.'
    : first.polar === 'day'
      ? ' It is the midnight sun: the sun stays up all night.'
      : first.sunrise && first.sunset ? ` The sun rises at ${clock(first.sunrise)} and sets at ${clock(first.sunset)}.` : '';
  const wet = wetness(d.days);
  const start = wet === 'dry' ? `${feel(hi)} and dry` : `${feel(hi)}, with ${wet}`;
  return `${start}: highs around ${showTemp(hi, false)}, lows of ${showTemp(lo, false)}.${sun}`;
}

function factsFor(d: StopDetail): string {
  const hi = avg(d.days.map((x) => x.max));
  const lo = avg(d.days.map((x) => x.min));
  const first = d.days[0];
  const lines = [
    `Place: ${d.input.name}${d.input.hotel ? ` (staying at ${d.input.hotel})` : ''}`,
    `Dates: ${stayLabel(d.input)}`,
    `Kind of figures: ${d.wx.typical ? 'usual for these dates, a 10-year average' : d.wx.mixed ? 'forecast for the first days, then the usual' : 'forecast'}`,
    `Daytime highs about ${showTemp(hi)}, night lows about ${showTemp(lo)}`,
    `Rain: ${wetness(d.days)}`,
    `UV at midday: up to ${Math.round(Math.max(...d.days.map((x) => x.uv)))}`,
  ];
  if (first.polar === 'night') lines.push('Polar night: the sun does not rise at all');
  else if (first.polar === 'day') lines.push('Midnight sun: the sun does not set at all');
  else if (first.sunrise && first.sunset) lines.push(`Sunrise ${clock(first.sunrise)}, sunset ${clock(first.sunset)}`);
  if (d.snow) {
    if (d.snow.depthCm >= 1) lines.push(`Snow on the ground: about ${showSnow(d.snow.depthCm)}${d.snow.usual ? ' (last year on these dates)' : ''}`);
    if (d.snow.freshCm) lines.push(`Fresh snow expected: ${showSnow(d.snow.freshCm)}`);
  }
  const windy = d.days.filter((x) => (x.wind || 0) >= 30).length;
  if (windy) lines.push(`Windy on ${windy} day${windy > 1 ? 's' : ''}`);
  const wettest = [...d.days].sort((a, b) => b.rain - a.rain)[0];
  const driest = [...d.days].sort((a, b) => a.rain - b.rain)[0];
  if (d.days.length > 1 && wettest.rain - driest.rain >= 25) {
    const name = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(dateLocale(), { weekday: 'long', timeZone: 'UTC' });
    lines.push(`Driest day: ${name(driest.date)}; wettest day: ${name(wettest.date)}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- the page

export default function TripWeatherScreen() {
  // opened from a widget there is no trip handed over: then the trip the widget shows (Oliver 14 Dec)
  const [args, setArgs] = useState(() => tripWeatherArgs());
  useEffect(() => {
    if (args) return;
    AsyncStorage.getItem(TRIP_WEATHER_LAST_KEY)
      .then((raw) => {
        const v = raw ? (JSON.parse(raw) as { title: string; stops: WxStopInput[] }) : null;
        if (v?.stops?.length) setArgs(v);
      })
      .catch(() => undefined);
  }, [args]);
  const stops = useMemo(() => args?.stops ?? [], [args]);
  const { width } = useWindowDimensions();
  const insets = usePageInsets();
  useTempUnit();
  const [details, setDetails] = useState<Record<string, StopDetail | null>>({});
  // opened from one stop's card in Trips: that stop first
  const [active, setActive] = useState(() => weatherStart((tripWeatherArgs()?.stops ?? []).map((s) => s.key)));
  const [firstStop] = useState(active);
  const listRef = useRef<FlatList<WxStopInput>>(null);
  const [day, setDay] = useState<string | null>(null);
  // every stay's days in one line; a date shared by two stays belongs to the one you wake up in
  const line = useMemo(() => {
    const seen = new Set<string>();
    return stops.flatMap((s, i): LineDay[] => (s.flight ? [] : (details[s.key]?.days ?? []).map((d) => ({ stop: i, date: d.date, d })))).filter((x) => !seen.has(x.date) && seen.add(x.date));
  }, [stops, details]);
  // the sky is dark enough everywhere for white status bar text
  useScreenStatusBar('light');
  useDarkFoot(true);

  useEffect(() => {
    let live = true;
    stops.forEach((s) =>
      stopDetail(s)
        .then((d) => live && setDetails((m) => ({ ...m, [s.key]: d })))
        .catch(() => live && setDetails((m) => ({ ...m, [s.key]: null })))
    );
    return () => {
      live = false;
    };
  }, [stops]);

  const close = () => {
    lightImpact();
    if (router.canGoBack()) router.back();
    else router.replace('/' as never);
  };

  // half folded like a laptop: the photo stands up on top and the rest scrolls below the fold, as on Explore and Trips
  const { isTabletop } = useFoldablePosture();
  const { height } = useWindowDimensions();
  const laptop = isTabletop && Math.min(width, height) >= 560;
  const wide = width >= 760 && stops.length > 1 && !laptop;
  const onDay = (stop: number, date: string) => {
    setDay(date);
    if (stop === active) return;
    setActive(stop);
    if (!wide) listRef.current?.scrollToIndex({ index: stop, animated: true });
  };
  // the Android rail lies over the list's left edge, so the list is that much wider
  const railRoom = Platform.OS === 'android' ? insets.left : 0;
  const sideW = wide ? Math.min(360, Math.round(width * 0.32)) + railRoom : 0;
  const pageW = width - sideW;

  // iPhone Duo: the status bar runs down one side; the X sits in that column under the clock and signal, where
  // Flights keeps its buttons (Oliver 14 Dec: "the X should be on the rail side")
  const sideBar = Math.max(insets.left, insets.right) > 40;
  const closePos = laptop ? { top: floatRoom(insets).top + 12, right: insets.right + FLOAT_GAP + 12 } : { top: insets.top + 10, right: (insets.right || 0) + 16 };
  // folded Duo: Back sits in the system's own side rail (a native toolbar button), the same spot Trips' menu uses, so a
  // taller island just moves it with the rail (Oliver 15 Dec: "put the back button on the iOS rail ... don't add buttons
  // in other places when there is a space for it built into system")
  const railBack = sideBar && Platform.OS === 'ios';
  const screenOpts = railBack
    ? { headerShown: true, headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, headerTitle: '', headerBackVisible: false, headerShadowVisible: false }
    : { headerShown: false };
  const railToolbar = railBack ? (
    <Stack.Toolbar placement="left" tintColor={WHITE}>
      <Stack.Toolbar.Button icon="chevron.backward" iconRenderingMode="template" tintColor={WHITE} accessibilityLabel={t('Back')} onPress={close} />
    </Stack.Toolbar>
  ) : null;
  const closeBtn = railBack ? railToolbar : (
    <Pressable
      onPress={close}
      accessibilityRole="button"
      accessibilityLabel={t('Close')}
      hitSlop={10}
      style={({ pressed }) => ({
        position: 'absolute', ...closePos, zIndex: 20,
        width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'rgba(20,24,40,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="close" size={22} color={WHITE} />
    </Pressable>
  );

  if (!stops.length) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0C1230', alignItems: 'center', justifyContent: 'center', padding: 30 }}>
        <Stack.Screen options={{ ...screenOpts, contentStyle: { backgroundColor: '#0C1230' } }} />
        {closeBtn}
        <Text style={{ color: WHITE, fontSize: 20, fontWeight: '700', textAlign: 'center' }}>{t('Add a hotel or a flight with dates to see the weather for your trip.')}</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#0C1230', flexDirection: 'row' }}>
      <Stack.Screen options={{ ...screenOpts, animation: 'fade', ...(Platform.OS === 'ios' ? { statusBarStyle: 'light' as const } : null), contentStyle: { backgroundColor: '#0C1230' } }} />
      <StatusBar style="light" />
      {wide ? (
        <View style={{ width: sideW, overflow: 'hidden', borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.12)' }}>
          {/* the list sits on the chosen place's own sky, dimmed, as Apple's does (Oliver 14 Dec: plain black was dull) */}
          <SideSky />
          <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 20, paddingLeft: (insets.left || 0) + 14, paddingRight: 14, gap: 12 }}>
            <Text style={{ color: WHITE, fontSize: 26, fontWeight: '800', marginBottom: 4, marginLeft: 4, marginRight: 4 }} numberOfLines={2}>
              {args?.title || t('Weather')}
            </Text>
            {stops.map((s, i) => (
              <StopCard key={s.key} stop={s} detail={details[s.key]} selected={i === active} onPress={() => { lightImpact(); setActive(i); }} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        {wide ? (
          <StopPage key={stops[active].key} index={active} line={line} date={day} onDay={onDay} stop={stops[active]} detail={details[stops[active].key]} width={pageW} wideLayout title={args?.title} />
        ) : (
          <FlatList
            ref={listRef}
            data={stops}
            initialScrollIndex={firstStop < stops.length ? firstStop : 0}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(s) => s.key}
            onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, pageW)))}
            getItemLayout={(_, i) => ({ length: pageW, offset: pageW * i, index: i })}
            renderItem={({ item, index }) => <StopPage index={index} line={line} date={day} onDay={onDay} stop={item} detail={details[item.key]} width={pageW} title={args?.title} laptop={laptop} />}
            extraData={laptop}
          />
        )}
        {!wide && stops.length > 1 ? (
          // under the page, not over it: they stood on the words (29 Dec 2026)
          <View pointerEvents="none" style={{ paddingTop: 10, paddingBottom: insets.bottom + 8, alignItems: 'center', backgroundColor: PAGE }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {stops.map((s, i) => (
                <View key={s.key} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === active ? WHITE : 'rgba(255,255,255,0.35)' }} />
              ))}
            </View>
          </View>
        ) : null}
        {closeBtn}
      </View>
    </View>
  );
}

function SideSky() {
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: PAGE }]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, grad('linear-gradient(to bottom, rgba(6,10,26,0.42) 0%, rgba(6,10,26,0.30) 50%, rgba(6,10,26,0.48) 100%)')]} />
    </>
  );
}

/** the hotel's own photo, the best one we have (the big official one first) */
function stayPhoto(stop: WxStopInput, thumb?: string | null) {
  if (!stop.hotelId) return arrivalPhoto(stop.lat, stop.lng)?.photo.source as { uri: string } | number | undefined;
  try {
    const sharp = widePhotoUri(stop.hotelId.split('#')[0]);
    if (sharp) return { uri: sharp };
    const own = resolveHotelPhotoSource(stop.hotelId.split('#')[0], thumb);
    // the country's stock photo is not this hotel: then the sky alone is better than someone else's boats
    // no photo of the hotel itself: a real photo of the place (Oliver 14 Dec, Duo: "no updated weather design with the
    // image of the hotel, just the old plain design" for stays without one)
    return own ?? regionalPhotoForHotel(stop.hotelId) ?? undefined;
  } catch {
    return undefined;
  }
}

/** the page behind the photo and the blocks: one calm dark colour, so the weather colours are the only ones talking */
const PAGE = '#13252C';

/** with the hotel's own card photo when that is all we have, before any photo of the area */
function useStayPhoto(stop: WxStopInput) {
  const { hotels } = useStayOdds();
  return useMemo(() => {
    // where you land without a photo of the place: the best hotel near it, by its own photo
    if (!stop.hotelId) return stayPhoto(stop) ?? nearHotelPhoto(hotels, stop);
    return stayPhoto(stop, hotels.find((h) => h.id === stop.hotelId?.split('#')[0])?.thumbnail);
  }, [stop, hotels]);
}

/** a day somewhere on the trip's line */
type LineDay = { stop: number; date: string; d: StopDetail['days'][number] };
const shortDay = (iso: string, long?: boolean) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return `${d.toLocaleDateString(undefined, { weekday: long ? 'long' : 'short', timeZone: 'UTC' }).replace('.', '')} ${d.getUTCDate()}`;
};

/** the top of each page: the place's own photo with one big day on it, and the whole trip as a line to slide along; another stop's
 *  day takes you to that stop (Oliver, 28 Dec 2026) */
function StopScene({ stop, index, detail, line, date, onDay, photoH, pad, radius = 0 }: { /** in a rounded box, half folded */ radius?: number; stop: WxStopInput; index: number; detail: StopDetail | null | undefined; line: LineDay[]; date: string | null; onDay: (stop: number, date: string) => void; photoH: number; pad: { left: number; right: number; top: number } }) {
  const [w, setW] = useState(0);
  const src = useStayPhoto(stop);
  // a landing has its own day, outside the line of stays
  const own: LineDay[] = (detail?.days ?? []).slice(0, 14).map((d) => ({ stop: index, date: d.date, d }));
  const days = !stop.flight && line.some((x) => x.stop === index) ? line : own;
  const at = Math.max(0, days.findIndex((x) => x.stop === index && x.date === date) >= 0 ? days.findIndex((x) => x.stop === index && x.date === date) : days.findIndex((x) => x.stop === index));
  const d = days[at]?.d;
  const now = detail?.underway ? detail.now : undefined;
  const shade = d ? dayShade(d.max, d.rain) : null;
  const seg = days.length ? (w - pad.left - pad.right) / days.length : 0;
  const from = detail ? (detail.wx.typical ? t('What these dates are usually like') : detail.wx.mixed ? t('Forecast, then what is usual') : t('Forecast for these days')) : detail === null ? t('This stay is over or the weather is not available right now.') : t('Loading the weather…');
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginBottom: radius ? 0 : 14 }}>
      <RibbonScene
        photo={src ? { source: src } : null}
        height={photoH}
        small={!(stop.hotelId && widePhotoUri(stop.hotelId.split('#')[0]))}
        radius={radius}
        pad={pad}
        badge={stop.hotel && hasLogo(stop) ? <BrandPlate brand={stop.brand} hotelId={stop.hotelId} height={26} maxWidth={140} /> : null}
        kicker={stop.flight ? t('Landing in') : stop.hotel}
        title={d ? `${stop.name}, ${shortDay(d.date)}` : stop.name}
        big={d ? showTemp(d.max, false) : ''}
        word={shade ? t(shade.word) : undefined}
        facts={d ? [{ v: showTemp(d.min, false), l: t('at night') }, { v: `${Math.round(d.rain)}%`, l: t('rain') }, ...(detail?.sea ? [{ v: showTemp(detail.sea.temp, false), l: t('sea') }] : [])] : []}
        note={now && detail ? `${t('Now')} ${showTemp(now.temp, false)}, ${t(words(now.code, now.isDay))} · ${clock(localNow(detail.offsetSec))} ${t('local time')}` : from}
        items={days.map((x) => {
          const sh = dayShade(x.d.max, x.d.rain);
          return { key: `${x.stop}-${x.date}`, label: seg >= 58 ? shortDay(x.date) : String(Number(x.date.slice(8))), shade: sh, icon: dayIcon(x.d), dim: x.stop !== index, say: sayRibbon(shortDay(x.date, true), [t(sh.word), showTemp(x.d.max), t('{0} at night', { 0: showTemp(x.d.min) }), `${Math.round(x.d.rain)}% ${t('chance of rain')}`]) };
        })}
        at={at}
        onAt={(i) => onDay(days[i].stop, days[i].date)}
      />
    </View>
  );
}

/** "Capella Bangkok" with a bed, under a place's name (Oliver 14 Dec: say where you're staying) */
function hasLogo(s: WxStopInput): boolean {
  return !!(s.hotelId || s.brand) && !!brandLogoSource(s.brand, s.hotelId, true);
}

function StayingAt({ stop, size = 14, center, lines = 2 }: { stop: WxStopInput; size?: number; center?: boolean; lines?: number }) {
  const name = stop.hotel;
  if (!name) return null;
  if (hasLogo(stop)) {
    return (
      <View style={{ marginTop: 5, gap: 4, alignSelf: center ? 'center' : 'flex-start', maxWidth: '100%' }}>
        <BrandPlate brand={stop.brand} hotelId={stop.hotelId} height={size} maxWidth={size * 6} />
        <Text style={{ color: WHITE, fontSize: size, fontWeight: '700' }} numberOfLines={lines}>{name}</Text>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 3, alignSelf: center ? 'center' : 'flex-start', maxWidth: '100%' }}>
      <Glyph sf="bed.double.fill" ion="bed" size={size - 1} color={WHITE} />
      <Text style={{ color: WHITE, fontSize: size, fontWeight: '700', flexShrink: 1 }} numberOfLines={lines}>{name}</Text>
    </View>
  );
}

function StopCard({ stop, detail, selected, onPress }: { stop: WxStopInput; detail: StopDetail | null | undefined; selected: boolean; onPress: () => void }) {
  const h = detail ? heroOf(detail) : null;
  const sky = skyFor(h?.code ?? 1, h?.isDay ?? true);
  const pic = useStayPhoto(stop);
  return (
    <PressableBounce scaleTo={0.97}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({ borderRadius: 22, overflow: 'hidden', borderWidth: selected ? 2 : 1, borderColor: selected ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.08)', opacity: pressed ? 0.8 : 1 })}
    >
      <SkyBackdrop sky={sky} />
      {pic ? (
        <>
          <Image source={pic as never} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, grad('linear-gradient(100deg, rgba(8,34,48,0.66) 0%, rgba(8,34,48,0.34) 50%, rgba(8,34,48,0.12) 100%)')]} />
        </>
      ) : null}
      <View style={{ padding: 16, minHeight: 118, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: WHITE, fontSize: 22, fontWeight: '800' }} numberOfLines={1}>{stop.name}</Text>
            <StayingAt stop={stop} />
            <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '600', marginTop: 2 }} numberOfLines={2}>{stayLabel(stop)}</Text>
          </View>
          <Text style={{ color: WHITE, fontSize: 44, fontWeight: '300', lineHeight: 50 }}>{h ? showTemp(h.temp, false) : '–'}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
          <Text style={{ flex: 1, color: SOFT, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>{h ? t(words(h.code, h.isDay)) : detail === null ? t('No weather for these dates') : ''}</Text>
          {h ? <Text style={{ color: WHITE, fontSize: 14, fontWeight: '700' }}>{`H:${showTemp(h.hi, false)}  L:${showTemp(h.lo, false)}`}</Text> : null}
        </View>
      </View>
    </PressableBounce>
  );
}

function StopPage({ stop, index, line, date, onDay, detail, width, wideLayout, title, laptop }: { /** half folded: the photo above the fold, the rest below it */ laptop?: boolean; index: number; line: LineDay[]; date: string | null; onDay: (stop: number, date: string) => void; stop: WxStopInput; detail: StopDetail | null | undefined; width: number; wideLayout?: boolean; title?: string }) {
  // with the room of Android's floating menu: it lay over the big number and the words (Oliver, Pixel Fold, 28 Dec 2026)
  const insets = usePageInsets();
  const { height: pageH } = useWindowDimensions();
  const scrollY = useRef(new Animated.Value(0)).current;
  const { hotels } = useStayOdds();
  // a fact about this place, or its country (never about somewhere else: this page is about where you are going)
  const about = useMemo(() => ({ location: stop.name, country: hotels.find((h) => h.id === stop.hotelId?.split('#')[0])?.country }), [hotels, stop]);
  const hero = detail ? heroOf(detail) : null;
  // keep the words clear of the Duo's status column on the right; the sky still runs under it
  // (Android on its side has the camera or the navigation buttons on one edge, so each side is its own; with the list of
  // places on the left, that column already keeps clear of the left edge)
  const railR = insets.right;
  const railL = wideLayout ? 0 : insets.left;
  const contentW = Math.min(width - 32 - railL - railR, 760);
  const photoH = Math.round(Math.max(430, Math.min(860, pageH * (wideLayout || width >= 640 ? 0.84 : 0.7))));
  const compactIn = scrollY.interpolate({ inputRange: [photoH - 150, photoH - 80], outputRange: [0, 1], extrapolate: 'clamp' });
  // one place on the open screen: two columns, so nothing is stretched across the whole width (Oliver 14 Dec)
  const twoCol = !wideLayout && width - railL - railR >= 640;
  const colGap = 18;
  const leftW = twoCol ? Math.round((width - railL - railR - 48 - colGap) * 0.44) : 0;
  const rightW = twoCol ? width - railL - railR - 48 - colGap - leftW : 0;


  // the fold runs across the middle: 14 clear of it on both sides
  const box = floatRoom(insets);
  const boxL = railL ? railL + 4 : FLOAT_GAP;
  const boxH = Math.max(200, Math.round(pageH / 2) - 14 - box.top);

  return (
    <View style={{ width, flex: 1, overflow: 'hidden' }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: PAGE }]} />
      {laptop ? (
        <View style={{ marginTop: box.top, marginLeft: boxL, marginRight: railR + FLOAT_GAP, marginBottom: 28, height: boxH, ...floatBox }}>
          <StopScene radius={FLOAT_RADIUS} stop={stop} index={index} line={line} date={date} onDay={onDay} detail={detail} photoH={boxH} pad={{ left: 22, right: 22, top: 18 }} />
        </View>
      ) : null}
      {/* the short line that takes the hero's place as you scroll, as Apple's does, over a band of sky so the cards
          slide under it */}
      {laptop ? null : <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 84, zIndex: 4, opacity: compactIn }, grad(`linear-gradient(to bottom, ${PAGE} 0%, ${PAGE} 70%, ${PAGE}00 100%)`)]} />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 8, left: 70 + railL, right: 70 + railR, zIndex: 5, alignItems: 'center', opacity: compactIn }}>
        <Text style={{ color: WHITE, fontSize: 26, fontWeight: '600' }} numberOfLines={1}>{stop.name}</Text>
        {hero ? <Text style={{ color: SOFT, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>{`${showTemp(hero.temp, false)}  |  ${t(words(hero.code, hero.isDay))}`}</Text> : null}
      </Animated.View>
      </>}
      <Animated.ScrollView
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        contentContainerStyle={{ paddingBottom: insets.bottom + 70 }}
        showsVerticalScrollIndicator={false}
      >
        {laptop ? null : <StopScene stop={stop} index={index} line={line} date={date} onDay={onDay} detail={detail} photoH={photoH} pad={{ left: railL + 20, right: railR + 20, top: insets.top + (wideLayout || twoCol ? 22 : 60) }} />}
        <View style={twoCol ? { paddingLeft: railL + 24, paddingRight: railR + 24, flexDirection: 'row', alignItems: 'flex-start', gap: colGap } : { paddingLeft: railL, paddingRight: railR, alignItems: 'center' }}>
        {twoCol ? (
          <>
            <View style={{ width: leftW, gap: 14 }}>
              {detail ? <SummaryCard detail={detail} /> : null}
              {detail ? <HighlightsCard detail={detail} /> : null}
              {detail ? <DaysCard detail={detail} /> : null}
            </View>
            {detail ? (
              <View style={{ width: rightW, gap: 14 }}>
                <HourlyCard detail={detail} />
                <Tiles detail={detail} width={rightW} />
                <InsightBox onSky nearOnly page="weather" hotel={about} />
                <Footer detail={detail} />
              </View>
            ) : null}
          </>
        ) : (
        <>
        {detail ? (
          <View style={{ width: contentW, gap: 14 }}>
            <SummaryCard detail={detail} />
            <HighlightsCard detail={detail} />
            <HourlyCard detail={detail} />
            <DaysCard detail={detail} />
            <Tiles detail={detail} width={contentW} />
            <InsightBox onSky nearOnly page="weather" hotel={about} />
            <Footer detail={detail} />
          </View>
        ) : null}
        </>
        )}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------- cards

function Card({ children, title, sf, ion, right }: { children: React.ReactNode; title?: string; sf?: string; ion?: keyof typeof Ionicons.glyphMap; right?: React.ReactNode }) {
  return (
    <FloatIn style={{ borderRadius: 22, backgroundColor: CARD, borderWidth: 1, borderColor: CARD_BORDER, padding: 16, overflow: 'hidden' }}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 }}>
          {sf && ion ? <Glyph sf={sf} ion={ion} /> : null}
          <Text style={{ flex: 1, color: FAINT, fontSize: 13, fontWeight: '800', letterSpacing: 0.8 }} numberOfLines={1}>{title.toUpperCase()}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </FloatIn>
  );
}

/** the line at the top: the phone's own AI when it has one, clearly marked; otherwise a plain line from the figures */
function SummaryCard({ detail }: { detail: StopDetail }) {
  const ai = useOnDeviceAI();
  const unit = useTempUnit();
  const plain = useMemo(() => plainSummary(detail), [detail, unit]); // eslint-disable-line react-hooks/exhaustive-deps
  const [aiLine, setAiLine] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (!ai.available) return;
    let live = true;
    setWriting(true);
    generate(
      'You help someone plan their days on holiday from a weather summary. Write two short sentences in British English. Use only the facts given: never add a number, time, place or kind of weather that is not in them. Say what the days will feel like and give one practical tip for planning the day (for example when to be outside or what to pack). No dashes, no emoji, no greeting.',
      factsFor(detail),
      110,
      0.3
    )
      .then((s) => {
        const line = s.replace(/[—–]/g, ',').trim();
        if (live && line && line.length < 320) setAiLine(line);
      })
      .catch(() => undefined)
      .finally(() => live && setWriting(false));
    return () => {
      live = false;
    };
  }, [ai.available, detail, unit]);
  const engine = ai.engine === 'apple-intelligence' ? 'Apple Intelligence' : ai.engine === 'gemini-nano' ? 'Gemini Nano' : '';
  const isAi = !!aiLine;
  return (
    <View style={[{ borderRadius: 22, padding: 16, borderWidth: 1, borderColor: isAi ? 'rgba(196,181,253,0.45)' : CARD_BORDER, backgroundColor: CARD, overflow: 'hidden' }]}>
      {isAi ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.35 }, grad('linear-gradient(120deg, rgba(244,114,182,0.45) 0%, rgba(129,140,248,0.35) 50%, rgba(56,189,248,0.35) 100%)')]} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 }}>
        {isAi || writing ? <Glyph sf="apple.intelligence" ion="sparkles" color="#E9D5FF" /> : <Glyph sf="text.alignleft" ion="reader-outline" />}
        <Text style={{ flex: 1, color: isAi || writing ? '#F3E8FF' : FAINT, fontSize: 13, fontWeight: '800', letterSpacing: 0.8 }} numberOfLines={1}>
          {isAi ? t('AI SUMMARY') : writing ? t('AI IS WRITING A SUMMARY…') : t('AT A GLANCE')}
        </Text>
        {isAi && engine ? (
          <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)' }}>
            <Text style={{ color: WHITE, fontSize: 11.5, fontWeight: '800' }}>{engine}</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ color: WHITE, fontSize: 17, fontWeight: '600', lineHeight: 24 }}>{aiLine || plain}</Text>
      {isAi ? (
        <Text style={{ color: SOFT, fontSize: 12.5, fontWeight: '600', marginTop: 10, lineHeight: 17 }}>
          {t('Written by AI on your phone, privately and for free, from the figures on this page. It does not forecast anything itself.')}
        </Text>
      ) : null}
    </View>
  );
}

type HourItem = { key: string; label: string; temp?: string; code?: number; isDay?: boolean; rain?: number; sun?: 'rise' | 'set'; bold?: boolean };

function hourItems(d: StopDetail): { items: HourItem[]; caption: string } {
  if (!d.hours.length) return { items: [], caption: '' };
  let start: number;
  let caption: string;
  if (d.underway) {
    const nowH = localNow(d.offsetSec).slice(0, 13);
    start = Math.max(0, d.hours.findIndex((h) => h.time.slice(0, 13) >= nowH));
    caption = t('Next 24 hours');
  } else {
    start = Math.max(0, d.hours.findIndex((h) => h.time.slice(11, 13) === '06'));
    const day = new Date(`${d.hours[start].time.slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
    caption = t('{day}, the day you arrive', { day });
  }
  const hrs: HourWx[] = d.hours.slice(start, start + 25);
  const events = d.days.flatMap((x) => [
    x.sunrise ? { at: x.sunrise, kind: 'rise' as const } : null,
    x.sunset ? { at: x.sunset, kind: 'set' as const } : null,
  ]).filter(Boolean) as { at: string; kind: 'rise' | 'set' }[];
  const items: HourItem[] = [];
  hrs.forEach((h, i) => {
    items.push({ key: h.time, label: i === 0 && d.underway ? t('Now') : clock(h.time, true), temp: showTemp(h.temp, false), code: codeOf({ code: h.code, rain: h.rain, mm: h.rain >= 30 ? 1 : 0 }), isDay: h.isDay, rain: h.rain, bold: i === 0 && d.underway });
    const hour = h.time.slice(0, 13);
    for (const ev of events) if (ev.at.slice(0, 13) === hour && (i > 0 || !d.underway || ev.at >= localNow(d.offsetSec))) items.push({ key: `${ev.kind}${ev.at}`, label: clock(ev.at), sun: ev.kind, temp: ev.kind === 'rise' ? t('Sunrise') : t('Sunset') });
  });
  return { items, caption };
}

function HourlyCard({ detail }: { detail: StopDetail }) {
  const unit = useTempUnit();
  const [view, setView] = useState<'temp' | 'rain' | 'wind'>('temp');
  const { items, caption } = useMemo(() => hourItems(detail), [detail, unit]); // eslint-disable-line react-hooks/exhaustive-deps
  const byTime = useMemo(() => new Map(detail.hours.map((h) => [h.time, h])), [detail]);
  if (!items.length) return null;
  const hourOf = (it: HourItem) => (it.sun ? undefined : byTime.get(it.key));
  const shown = items.map(hourOf).filter(Boolean) as HourWx[];
  const maxMm = Math.max(0.5, ...shown.map((h) => h.mm));
  const views: { key: typeof view; label: string }[] = [
    { key: 'temp', label: t('Temperature') },
    { key: 'rain', label: t('Rain') },
    { key: 'wind', label: t('Wind') },
  ];
  const totalMm = shown.reduce((a, h) => a + h.mm, 0);
  const windy = shown.reduce((a, h) => (h.wind > a.wind ? h : a), shown[0] || ({ wind: 0, time: '' } as HourWx));
  const sub =
    view === 'rain'
      ? totalMm >= 0.2 ? t('{n} mm over these hours', { n: totalMm >= 10 ? String(Math.round(totalMm)) : totalMm.toFixed(1) }) : t('No rain expected over these hours')
      : view === 'wind' && windy?.time
        ? t('Windiest around {time}, {n} {unit}', { time: clock(windy.time), ...showSpeed(windy.wind) })
        : caption;
  return (
    <Card title={t('Hourly forecast')} sf="clock" ion="time-outline">
      <View style={{ flexDirection: 'row', gap: 6, marginTop: -2, marginBottom: 10 }}>
        {views.map((v) => (
          <PressableBounce scaleTo={0.94}
            key={v.key}
            onPress={() => {
              lightImpact();
              setView(v.key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === v.key }}
            style={{ paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999, backgroundColor: view === v.key ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.12)' }}
          >
            <Text style={{ color: view === v.key ? '#1C2442' : WHITE, fontSize: 13.5, fontWeight: '800' }}>{v.label}</Text>
          </PressableBounce>
        ))}
      </View>
      <Text style={{ color: SOFT, fontSize: 14, fontWeight: '600', marginBottom: 6 }} numberOfLines={1}>{sub}</Text>
      <View style={{ height: 1, backgroundColor: LINE, marginBottom: 10 }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
        {items.map((it) => {
          const h = hourOf(it);
          return (
            <View key={it.key} style={{ width: it.sun ? 74 : 56, alignItems: 'center', gap: 8 }}>
              <Text style={{ color: WHITE, fontSize: 15, fontWeight: it.bold || it.sun ? '800' : '600' }} numberOfLines={1}>{it.label}</Text>
              {it.sun ? (
                <>
                  <View style={{ height: 32, justifyContent: 'center' }}>
                    {Platform.OS === 'ios' ? (
                      <SymbolView name={(it.sun === 'rise' ? 'sunrise.fill' : 'sunset.fill') as never} type="multicolor" size={26} style={{ width: 32, height: 26 }} />
                    ) : (
                      <Ionicons name={it.sun === 'rise' ? 'sunny' : 'moon'} size={24} color="#FDBA74" />
                    )}
                  </View>
                  <Text style={{ color: 'transparent', fontSize: 12, marginTop: -8 }}>.</Text>
                  <Text style={{ color: WHITE, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{it.temp}</Text>
                </>
              ) : view === 'rain' && h ? (
                <>
                  <View style={{ height: 44, width: 14, justifyContent: 'flex-end', borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' }}>
                    <View style={{ height: `${Math.max(h.mm > 0 ? 8 : 0, (h.mm / maxMm) * 100)}%`, backgroundColor: '#7DD3FC', borderRadius: 4 }} />
                  </View>
                  <Text style={{ color: h.rain >= 20 ? '#7DD3FC' : SOFT, fontSize: 15, fontWeight: '800' }}>{`${Math.round(h.rain / 10) * 10}%`}</Text>
                  <Text style={{ color: SOFT, fontSize: 11.5, fontWeight: '700', marginTop: -6 }}>{h.mm >= 0.1 ? `${h.mm.toFixed(1)} mm` : ' '}</Text>
                </>
              ) : view === 'wind' && h ? (
                <>
                  <View style={{ height: 32, justifyContent: 'center', transform: [{ rotate: `${h.windDir + 180}deg` }] }}>
                    <Ionicons name="navigate" size={20} color={WHITE} style={{ transform: [{ rotate: '-45deg' }] }} />
                  </View>
                  <Text style={{ color: WHITE, fontSize: 18, fontWeight: '700' }}>{showSpeed(h.wind).n}</Text>
                  <Text style={{ color: SOFT, fontSize: 11.5, fontWeight: '700', marginTop: -8 }}>{showSpeed(h.wind).unit}</Text>
                </>
              ) : (
                <>
                  <View style={{ height: 32, justifyContent: 'center' }}>
                    <WxIcon code={it.code ?? 1} isDay={it.isDay} size={26} />
                  </View>
                  <Text style={{ color: (it.rain || 0) >= 20 ? '#7DD3FC' : 'transparent', fontSize: 12, fontWeight: '800', marginTop: -8 }}>{`${Math.round((it.rain || 0) / 10) * 10}%`}</Text>
                  <Text style={{ color: WHITE, fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{it.temp}</Text>
                </>
              )}
            </View>
          );
        })}
      </ScrollView>
    </Card>
  );
}

/** a difference in degrees, in the phone's unit */
function degDiff(c: number): string {
  const n = Math.round(Math.abs(usesFahrenheit() ? c * 1.8 : c));
  return keepLtr(`${n}°`);
}
const dayName = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', timeZone: 'UTC' });
function airWord(a: { aqi: number; scale: 'eu' | 'us' }): { word: string; colour: string; frac: number } {
  const steps = a.scale === 'eu' ? [20, 40, 60, 80, 100] : [50, 100, 150, 200, 300];
  const words = ['Good', 'Fair', 'Moderate', 'Poor', 'Very poor', 'Hazardous'];
  const colours = ['#4ADE80', '#A3E635', '#FACC15', '#FB923C', '#EF4444', '#C026D3'];
  let i = steps.findIndex((x) => a.aqi <= x);
  if (i < 0) i = 5;
  return { word: words[i], colour: colours[i], frac: Math.min(1, a.aqi / steps[4]) };
}

/** the few things worth knowing first, picked from everything below (Oliver 14 Dec: "give even more information") */
function HighlightsCard({ detail }: { detail: StopDetail }) {
  const unit = useTempUnit();
  const lines = useMemo(() => {
    const out: { key: string; sf: string; ion: keyof typeof Ionicons.glyphMap; text: string }[] = [];
    const seaLine = () => {
      if (!detail.sea) return;
      const sea = detail.sea;
      const word = sea.temp >= 26 ? t('warm for swimming') : sea.temp >= 21 ? t('fine for swimming') : sea.temp >= 17 ? t('fresh, a wetsuit helps') : t('cold for swimming');
      const waves = sea.waves != null ? (sea.waves >= 2 ? t(', with big waves') : sea.waves < 0.8 ? t(', and calm') : '') : '';
      out.push({ key: 'sea', sf: 'water.waves', ion: 'boat-outline', text: `${sea.usual ? t('The sea is usually {temp} then', { temp: showTemp(sea.temp, false) }) : t('The sea is {temp}', { temp: showTemp(sea.temp, false) })}: ${word}${waves}.` });
    };
    // by the sea, the sea comes first (Oliver 14 Dec)
    seaLine();
    // snow on the ground matters as much as the forecast in the far north and the mountains (Oliver 17 Dec: Tromsø
    // showed rain and nothing said there was already snow there)
    if (detail.snow) {
      const sn = detail.snow;
      const fresh = sn.freshCm ? t('{n} of fresh snow expected.', { n: showSnow(sn.freshCm) }) : '';
      const lying = sn.depthCm >= 1
        ? sn.usual
          ? t('Expect snow on the ground: there was about {n} on these dates last year.', { n: showSnow(sn.depthCm) })
          : t('About {n} of snow on the ground.', { n: showSnow(sn.depthCm) })
        : '';
      out.push({ key: 'snow', sf: 'snowflake', ion: 'snow-outline', text: [lying, fresh].filter(Boolean).join(' ') });
    }
    // rain in the next two hours, during the stay
    if (detail.soon?.length) {
      const nowT = localNow(detail.offsetSec);
      const ahead = detail.soon.filter((x) => x.time >= nowT.slice(0, 14) + String(Math.floor(Number(nowT.slice(14, 16)) / 15) * 15).padStart(2, '0'));
      const wetNow = (ahead[0]?.mm ?? 0) >= 0.1;
      const firstWet = ahead.find((x) => x.mm >= 0.1);
      const firstDry = ahead.find((x) => x.mm < 0.1);
      out.push({
        key: 'soon',
        sf: 'cloud.rain.fill',
        ion: 'rainy-outline',
        text: wetNow
          ? firstDry ? t('Raining now, easing off around {time}.', { time: clock(firstDry.time) }) : t('Rain for the next two hours.')
          : firstWet ? t('Rain likely from around {time}.', { time: clock(firstWet.time) }) : t('No rain for the next two hours.'),
      });
    }
    // warmer or cooler than usual
    if (detail.normalMax != null) {
      const fc = detail.days.filter((d) => !d.typical);
      if (fc.length) {
        const diff = avg(fc.map((d) => d.max)) - detail.normalMax;
        out.push({
          key: 'norm',
          sf: 'thermometer.medium',
          ion: 'thermometer-outline',
          text: Math.abs(diff) < 1.5 ? t('About as warm as usual for these dates.') : diff > 0 ? t('{n} warmer than usual for these dates.', { n: degDiff(diff) }) : t('{n} cooler than usual for these dates.', { n: degDiff(diff) }),
        });
      }
    }
    // the best day to be outside: least rain, then warmest (for a stay of a few days)
    if (detail.days.length >= 2) {
      const best = [...detail.days].sort((a, b) => a.rain - b.rain || (a.mm ?? 0) - (b.mm ?? 0) || b.max - a.max)[0];
      const worst = [...detail.days].sort((a, b) => b.rain - a.rain)[0];
      if (worst.rain - best.rain >= 20)
        out.push({ key: 'best', sf: 'sun.max.fill', ion: 'sunny-outline', text: t('{day} looks the best day to be outside, {temp} and the least rain.', { day: dayName(best.date), temp: showTemp(best.max, false) }) });
      else if (best.rain < 30) out.push({ key: 'best', sf: 'sun.max.fill', ion: 'sunny-outline', text: t('Dry days all through your stay.') });
    }
    // the air, only when it's worth a mention
    if (detail.air) {
      const a = airWord(detail.air);
      if (a.word !== 'Good' && a.word !== 'Fair') out.push({ key: 'air', sf: 'aqi.medium', ion: 'leaf-outline', text: t('Air quality is {w}. Take it easy outdoors on the worst days.', { w: t(a.word).toLowerCase() }) });
      if (detail.air.pollen && (detail.air.pollen.level === 'High' || detail.air.pollen.level === 'Very high'))
        out.push({ key: 'pollen', sf: 'allergens', ion: 'flower-outline', text: t('{level} {kind} pollen. Pack hay fever tablets.', { level: t(detail.air.pollen.level), kind: t(detail.air.pollen.kind) }) });
    }
    return out.slice(0, 4);
  }, [detail, unit]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lines.length) return null;
  return (
    <Card title={t('Highlights')} sf="star.fill" ion="star-outline">
      {lines.map((l, i) => (
        <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: LINE }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <Glyph sf={l.sf} ion={l.ion} color={WHITE} />
          </View>
          <Text style={{ flex: 1, color: WHITE, fontSize: 16, fontWeight: '600', lineHeight: 21 }}>{l.text}</Text>
        </View>
      ))}
    </Card>
  );
}

function DaysCard({ detail }: { detail: StopDetail }) {
  const unit = useTempUnit(); // eslint-disable-line @typescript-eslint/no-unused-vars
  const days = detail.days;
  const lo = Math.min(...days.map((d) => d.min));
  const hi = Math.max(...days.map((d) => d.max));
  const span = Math.max(1, hi - lo);
  const today = todayIso();
  // half of an open Duo held upright is too narrow for the bar: the highs ran into the edge of the card (29 Dec 2026)
  const [room, setRoom] = useState(0);
  const slim = room > 0 && room < 290;
  const title = days.length === 1 ? t('Your day') : t('Your {n} days', { n: String(days.length) });
  return (
    <Card title={title} sf="calendar" ion="calendar-outline" /* narrow: the note cut the title off, and every such day says "usually" itself */ right={slim && (detail.wx.typical || detail.wx.mixed) ? null : <Text style={{ color: FAINT, fontSize: 12.5, fontWeight: '700' }}>{detail.wx.typical ? t('usual for these dates') : detail.wx.mixed ? t('forecast, then usual') : t('forecast')}</Text>}>
      {days.map((d, i) => {
        const left = ((d.min - lo) / span) * 100;
        const w = Math.max(6, ((d.max - d.min) / span) * 100);
        const label = d.date === today && detail.underway ? t('Today') : new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
        const nowDot = d.date === today && detail.now ? ((detail.now.temp - lo) / span) * 100 : null;
        return (
          <View key={d.date} onLayout={i ? undefined : (e) => setRoom(Math.round(e.nativeEvent.layout.width))} style={{ flexDirection: 'row', alignItems: 'center', gap: slim ? 4 : 10, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: LINE }}>
            <View style={slim ? { flex: 1, minWidth: 0 } : { width: 74 }}>
              <Text style={{ color: WHITE, fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{label}</Text>
              {d.typical ? <Text style={{ color: FAINT, fontSize: 11, fontWeight: '700' }}>{t('usually')}</Text> : null}
            </View>
            <View style={{ width: 44, alignItems: 'center' }}>
              <WxIcon code={codeOf(d)} size={24} />
              {d.rain >= 20 ? <Text style={{ color: '#7DD3FC', fontSize: 11.5, fontWeight: '800' }}>{`${Math.round(d.rain / 10) * 10}%`}</Text> : null}
            </View>
            <Text style={{ color: FAINT, fontSize: 18, fontWeight: '700', width: 44, textAlign: 'right' }}>{showTemp(d.min, false)}</Text>
            {slim ? null : <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.25)', overflow: 'visible' }}>
              <View style={[{ position: 'absolute', left: `${left}%`, width: `${Math.min(w, 100 - left)}%`, height: 6, borderRadius: 3, backgroundColor: heat(d.max) }, grad(`linear-gradient(to right, ${heat(d.min)}, ${heat(d.max)})`)]} />
              {nowDot != null ? <View style={{ position: 'absolute', left: `${Math.max(0, Math.min(100, nowDot))}%`, top: -3, marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: WHITE, borderWidth: 2, borderColor: 'rgba(0,0,0,0.35)' }} /> : null}
            </View>}
            <Text style={{ color: WHITE, fontSize: 18, fontWeight: '700', width: 44, textAlign: 'right' }}>{showTemp(d.max, false)}</Text>
          </View>
        );
      })}
    </Card>
  );
}

// ---------------------------------------------------------------- tiles

function Tile({ w, title, sf, ion, children, foot, big }: { w: number; title: string; sf: string; ion: keyof typeof Ionicons.glyphMap; children: React.ReactNode; foot?: string; /** a square tile, for the ones with a picture; the rest take only the room they need (Oliver 14 Dec: lots of empty space) */ big?: boolean }) {
  return (
    <FloatIn style={{ width: w, minHeight: big ? Math.max(170, w * 0.92) : 0, borderRadius: 22, backgroundColor: CARD, borderWidth: 1, borderColor: CARD_BORDER, padding: 15, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <Glyph sf={sf} ion={ion} size={14} />
        <Text style={{ flex: 1, color: FAINT, fontSize: title.length > 18 ? 11.5 : 12.5, fontWeight: '800', letterSpacing: title.length > 18 ? 0 : 0.4 }} numberOfLines={2}>{title.toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
      {foot ? <Text style={{ color: WHITE, fontSize: 14, fontWeight: '600', lineHeight: 19, marginTop: 8 }}>{foot}</Text> : null}
    </FloatIn>
  );
}

const Big = ({ children }: { children: React.ReactNode }) => <Text style={{ color: WHITE, fontSize: 34, fontWeight: '500' }} numberOfLines={1}>{children}</Text>;

function Tiles({ detail, width }: { detail: StopDetail; width: number }) {
  const unit = useTempUnit(); // eslint-disable-line @typescript-eslint/no-unused-vars
  const cols = width >= 560 ? 3 : 2;
  const gap = 12;
  const w = Math.floor((width - gap * (cols - 1)) / cols);
  const day: DayDetail = detail.days[0];
  const nowStr = localNow(detail.offsetSec);
  // the hour the tiles describe: now during the stay, else midday on the first day
  const refHour = detail.hours.find((h) => h.time.slice(0, 13) === (detail.underway ? nowStr.slice(0, 13) : `${day.date}T12`));
  const dayHours = detail.hours.filter((h) => h.time.slice(0, 10) === day.date);
  const tiles: React.ReactNode[] = [];

  // the sea first: by the coast (an island in the Maldives, say) it matters more than anything (Oliver 14 Dec)
  if (detail.sea) {
    const sea = detail.sea;
    const wv = sea.waves;
    const wvStr = wv == null ? '' : usesMiles() ? `${Math.round(wv * 3.28)} ft` : `${wv.toFixed(1)} m`;
    const tide = sea.tide;
    let tideFoot = '';
    if (tide) {
      const turns: { time: string; high: boolean }[] = [];
      for (let k = 1; k < tide.length - 1; k++) {
        if (tide[k].h > tide[k - 1].h && tide[k].h >= tide[k + 1].h) turns.push({ time: tide[k].time, high: true });
        if (tide[k].h < tide[k - 1].h && tide[k].h <= tide[k + 1].h) turns.push({ time: tide[k].time, high: false });
      }
      const hi = turns.filter((x) => x.high).map((x) => clock(x.time));
      const lo = turns.filter((x) => !x.high).map((x) => clock(x.time));
      tideFoot = [hi.length ? t('High tide {t}', { t: hi.join(', ') }) : '', lo.length ? t('low {t}', { t: lo.join(', ') }) : ''].filter(Boolean).join(', ');
      if (sea.tideGuide && tideFoot) tideFoot = t("Today's tides here, as a guide: {t}. Your own days' tides show a week before you arrive", { t: tideFoot.charAt(0).toLowerCase() + tideFoot.slice(1) });
    }
    const waveLine = wv != null ? (wv >= 2 ? t('Waves up to {h}: rough for swimming.', { h: wvStr }) : wv < 0.8 ? t('Waves under {h}: calm water.', { h: wvStr }) : t('Waves up to {h}.', { h: wvStr })) : '';
    tiles.push(
      <Tile key="sea" big={!!tide} w={w} title={t('Sea')} sf="water.waves" ion="boat-outline" foot={[tideFoot ? `${tideFoot}.` : '', waveLine].filter(Boolean).join('\n') || undefined}>
        <Big>{showTemp(sea.temp, false)}</Big>
        <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{sea.usual ? t('usual sea temperature then') : t('sea temperature')}</Text>
        {tide ? <TideCurve w={w - 30} pts={tide} now={detail.underway && !sea.tideGuide ? localNow(detail.offsetSec) : null} /> : null}
      </Tile>
    );
  }

  // snow on the ground, near the top in snowy places (Oliver 17 Dec)
  if (detail.snow) {
    const sn = detail.snow;
    tiles.push(
      <Tile key="snow" w={w} title={t('Snow')} sf="snowflake" ion="snow-outline" foot={sn.freshCm && sn.depthCm >= 1 ? t('{n} of fresh snow expected.', { n: showSnow(sn.freshCm) }) : sn.usual ? t('Last year on these dates.') : sn.depthCm >= 30 ? t('Deep snow. Pack snow boots.') : t('Pack boots with good grip.')}>
        <Big>{showSnow(sn.depthCm >= 1 ? sn.depthCm : sn.freshCm ?? 0)}</Big>
        <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{sn.depthCm >= 1 ? t('on the ground') : t('fresh snow expected')}</Text>
      </Tile>
    );
  }

  // polar night or the midnight sun: no sunrise or sunset to show (Oliver 17 Dec, Tromsø)
  if (day.polar) {
    const night = day.polar === 'night';
    tiles.push(
      <Tile key="polar" w={w} title={night ? t('Polar night') : t('Midnight sun')} sf={night ? 'moon.stars.fill' : 'sun.max.fill'} ion={night ? 'moon-outline' : 'sunny-outline'} foot={night ? t('Twilight around midday, dark the rest of the day. Good for seeing the northern lights.') : t('Daylight all through the night.')}>
        <Text style={{ color: WHITE, fontSize: 26, fontWeight: '600' }}>{night ? t('No sunrise') : t('No sunset')}</Text>
      </Tile>
    );
  }
  // sunrise and sunset
  else if (day.sunrise && day.sunset) {
    const rise = minutesOf(day.sunrise) ?? 360;
    const set = minutesOf(day.sunset) ?? 1080;
    const nowMin = detail.underway ? minutesOf(nowStr) : null;
    const nextIsSet = nowMin != null && nowMin >= rise && nowMin < set;
    const length = day.daylight ? Math.round(day.daylight / 60) : set - rise;
    tiles.push(
      <Tile key="sun" big w={w} title={nextIsSet ? t('Sunset') : t('Sunrise')} sf={nextIsSet ? 'sunset.fill' : 'sunrise.fill'} ion="sunny-outline" foot={`${nextIsSet ? t('Sunrise') : t('Sunset')}: ${clock(nextIsSet ? day.sunrise : day.sunset)}\n${t('{h} h {m} min of daylight', { h: String(Math.floor(length / 60)), m: String(length % 60) })}`}>
        <Big>{clock(nextIsSet ? day.sunset : day.sunrise)}</Big>
        <SunCurve w={w - 30} rise={rise} set={set} now={nowMin} />
      </Tile>
    );
  }

  // UV
  {
    const uv = Math.round(detail.underway && refHour ? refHour.uv : day.uv);
    const word = uv >= 11 ? 'Extreme' : uv >= 8 ? 'Very high' : uv >= 6 ? 'High' : uv >= 3 ? 'Moderate' : 'Low';
    const strong = dayHours.filter((h) => h.uv >= 3);
    const foot = strong.length
      ? t('Use sun protection {a} to {b}.', { a: clock(strong[0].time), b: clock(`${strong[strong.length - 1].time.slice(0, 11)}${String(Number(strong[strong.length - 1].time.slice(11, 13)) + 1).padStart(2, '0')}:00`) })
      : day.typical
        ? t('Usually {w} at midday at this time of year.', { w: t(word.toLowerCase()) })
        : day.uv >= 3 ? t('Use sun protection in the middle of the day.') : t('Low all day.');
    tiles.push(
      <Tile key="uv" w={w} title={t('UV index')} sf="sun.max.fill" ion="sunny-outline" foot={foot}>
        <Big>{String(uv)}</Big>
        <Text style={{ color: WHITE, fontSize: 20, fontWeight: '700', marginTop: -2 }}>{t(word)}</Text>
        <View style={[{ height: 6, borderRadius: 3, marginTop: 14 }, grad('linear-gradient(to right, #4ADE80, #FACC15, #FB923C, #EF4444, #C026D3)')]}>
          <View style={{ position: 'absolute', left: `${Math.min(100, (uv / 11) * 100)}%`, top: -3, marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: WHITE, borderWidth: 2, borderColor: 'rgba(0,0,0,0.3)' }} />
        </View>
      </Tile>
    );
  }

  // wind
  const wind = detail.underway && detail.now ? detail.now.wind : day.wind;
  if (wind != null) {
    const dir = detail.underway && detail.now ? detail.now.windDir : day.windDir ?? 0;
    const gusts = detail.underway && detail.now ? detail.now.gusts : day.gusts ?? 0;
    const sp = showSpeed(wind);
    const g = showSpeed(gusts);
    tiles.push(
      <Tile key="wind" big w={w} title={detail.underway ? t('Wind') : t('Strongest wind')} sf="wind" ion="flag-outline" foot={t('Gusts {n} {unit} from the {dir}', { n: g.n, unit: g.unit, dir: compassPoint(dir) })}>
        <Compass size={Math.min(w - 50, 140)} dir={dir} n={sp.n} unit={sp.unit} />
      </Tile>
    );
  }

  // feels like
  const feels = detail.underway && detail.now ? detail.now.feels : day.feelsMax;
  if (feels != null) {
    const actual = detail.underway && detail.now ? detail.now.temp : day.max;
    const diff = feels - actual;
    tiles.push(
      <Tile key="feels" w={w} title={t('Feels like')} sf="thermometer.medium" ion="thermometer-outline" foot={diff >= 2 ? t('Humidity makes it feel warmer than it is.') : diff <= -2 ? t('The wind makes it feel cooler than it is.') : t('Similar to the actual temperature.')}>
        <Big>{showTemp(feels, false)}</Big>
        {!detail.underway ? <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{t('at the hottest part of the day')}</Text> : null}
      </Tile>
    );
  }

  // rain over the stay
  {
    const wet = detail.days.filter((d) => d.rain >= 50).length;
    const mm = detail.days.reduce((a, d) => a + (d.mm || 0), 0);
    const hasMm = detail.days.some((d) => d.mm != null);
    tiles.push(
      <Tile
        key="rain"
        w={w}
        title={t('Rain')}
        sf="drop.fill"
        ion="water-outline"
        foot={wet ? t('Likely on {n} of your {m} days.', { n: String(wet), m: String(detail.days.length) }) : t('Rain is unlikely while you are there.')}
      >
        <Big>{hasMm ? `${Math.round(mm)} mm` : `${Math.round(avg(detail.days.map((d) => d.rain)) / 10)} in 10`}</Big>
        <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{hasMm ? t('expected over the forecast days') : t('days usually see rain')}</Text>
        {detail.days.length > 1 ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 38, marginTop: 10 }}>
            {detail.days.slice(0, 14).map((d) => (
              <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                <View style={{ width: '70%', height: Math.max(3, (d.rain / 100) * 26), borderRadius: 3, backgroundColor: d.rain >= 50 ? '#7DD3FC' : 'rgba(125,211,252,0.45)' }} />
                <Text style={{ color: FAINT, fontSize: 10, fontWeight: '800' }}>{new Date(`${d.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' })}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Tile>
    );
  }

  // humidity and visibility, from the hour the page describes
  if (refHour) {
    const hum = Math.round(detail.underway && detail.now ? detail.now.humidity : refHour.humidity);
    tiles.push(
      <Tile key="hum" w={w} title={t('Humidity')} sf="humidity" ion="water" foot={hum >= 75 && refHour.temp >= 24 ? t('Sticky. Light, loose clothes help.') : hum <= 35 ? t('Dry air. Drink plenty of water.') : t('Comfortable.')}>
        <Big>{`${hum}%`}</Big>
        {(() => {
          // dew point from the temperature and humidity (Magnus formula), as Google Weather shows under humidity
          const tc = detail.underway && detail.now ? detail.now.temp : refHour.temp;
          const g = Math.log(Math.max(1, hum) / 100) + (17.62 * tc) / (243.12 + tc);
          const dew = (243.12 * g) / (17.62 - g);
          return Number.isFinite(dew) ? (
            <Text style={{ color: WHITE, fontSize: 15, fontWeight: '700', marginTop: 4, opacity: 0.85 }}>{t('Dew point {t}', { t: showTemp(dew) })}</Text>
          ) : null;
        })()}
      </Tile>
    );
    if (refHour.visibility > 0) {
      const km = refHour.visibility / 1000;
      tiles.push(
        <Tile key="vis" w={w} title={t('Visibility')} sf="eye.fill" ion="eye-outline" foot={km >= 10 ? t('Clear views.') : km >= 4 ? t('A little hazy.') : t('Poor visibility, perhaps fog.')}>
          <Big>{showDistance(refHour.visibility)}</Big>
        </Tile>
      );
    }
  }

  // the air and pollen
  if (detail.air) {
    const a = airWord(detail.air);
    const p = detail.air.pollen;
    tiles.push(
      <Tile key="air" w={w} title={t('Air quality')} sf="aqi.medium" ion="leaf-outline" foot={p ? t('{level} {kind} pollen.', { level: t(p.level), kind: t(p.kind) }) : a.word === 'Good' || a.word === 'Fair' ? t('Fine for being outside.') : t('Sensitive groups should take it easy.')}>
        <Big>{String(detail.air.aqi)}</Big>
        <Text style={{ color: WHITE, fontSize: 20, fontWeight: '700', marginTop: -2 }}>{t(a.word)}</Text>
        <View style={[{ height: 6, borderRadius: 3, marginTop: 14 }, grad('linear-gradient(to right, #4ADE80, #FACC15, #FB923C, #EF4444, #C026D3)')]}>
          <View style={{ position: 'absolute', left: `${a.frac * 100}%`, top: -3, marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: WHITE, borderWidth: 2, borderColor: 'rgba(0,0,0,0.3)' }} />
        </View>
      </Tile>
    );
  }

  // pollen as three rings, grass, tree and weed (Oliver 17 Dec, from Google Weather on the Pixel)
  if (detail.air?.pollenGroups) {
    const pg = detail.air.pollenGroups;
    const words = ['None', 'Low', 'Moderate', 'High', 'Very high'];
    const top = Math.max(pg.grass, pg.tree, pg.weed);
    const ring = (n: number) => (n >= 4 ? '#C026D3' : n === 3 ? '#EF4444' : n === 2 ? '#FB923C' : n === 1 ? '#4ADE80' : 'rgba(255,255,255,0.25)');
    const rows: [string, keyof typeof Ionicons.glyphMap, number][] = [
      [t('Grass'), 'leaf-outline', pg.grass],
      [t('Tree'), 'git-network-outline', pg.tree],
      [t('Weed'), 'flower-outline', pg.weed],
    ];
    tiles.push(
      <Tile key="pollen" w={w} title={t('Pollen')} sf="allergens" ion="flower-outline" foot={top >= 3 ? t('Bring hay fever tablets if you need them.') : top >= 1 ? t('Low pollen. Most people won\'t notice it.') : t('No pollen to speak of.')}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {rows.map(([name, icon, n]) => (
            <View key={name} style={{ alignItems: 'center', gap: 4, flex: 1 }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 4, borderColor: ring(n), alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={icon} size={16} color={WHITE} />
              </View>
              <Text style={{ color: WHITE, fontSize: 12, fontWeight: '800' }} numberOfLines={1}>{name}</Text>
              <Text style={{ color: WHITE, fontSize: 11, fontWeight: '600', opacity: 0.8 }} numberOfLines={1}>{t(words[n])}</Text>
            </View>
          ))}
        </View>
      </Tile>
    );
  }

  // sunshine
  {
    // in polar night there's no sun to measure: the Polar night tile says so (it read "Mostly cloudy skies")
    const sunny = detail.days.filter((d) => d.sunshine != null && d.polar !== 'night');
    if (sunny.length) {
      const hrs = avg(sunny.map((d) => (d.sunshine as number) / 3600));
      const ofDay = avg(sunny.map((d) => (d.daylight ? (d.sunshine as number) / d.daylight : 0)));
      tiles.push(
        <Tile key="sunshine" w={w} title={t('Sunshine')} sf="sun.max.fill" ion="sunny" foot={ofDay >= 0.7 ? t('Sunny for most of the day.') : ofDay >= 0.4 ? t('Sunny spells between the clouds.') : t('Mostly cloudy skies.')}>
          <Big>{`${hrs.toFixed(hrs >= 10 ? 0 : 1)} h`}</Big>
          <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{sunny.length > 1 ? t('of sun a day') : t('of sun')}</Text>
          <View style={{ height: 6, borderRadius: 3, marginTop: 14, backgroundColor: 'rgba(0,0,0,0.25)' }}>
            <View style={{ width: `${Math.min(100, ofDay * 100)}%`, height: 6, borderRadius: 3, backgroundColor: '#FDE68A' }} />
          </View>
        </Tile>
      );
    }
  }

  // golden hour: the soft light before sunset and after sunrise, for photos (none in polar night or the midnight sun)
  if (day.sunrise && day.sunset && !day.polar) {
    const rise = minutesOf(day.sunrise) ?? 360;
    const set = minutesOf(day.sunset) ?? 1080;
    // nearer the equator the sun drops faster, so the golden light is shorter
    const len = Math.round(Math.max(25, Math.min(70, 25 + Math.abs(detail.input.lat) * 0.9)));
    const hm = (m: number) => clock(`${day.date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    tiles.push(
      <Tile key="golden" w={w} title={t('Golden hour')} sf="camera.fill" ion="camera-outline" foot={t('Morning: {a} to {b}', { a: hm(rise), b: hm(rise + len) })}>
        <Big>{hm(set - len)}</Big>
        <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{t('to {time}, the best light for photos', { time: hm(set) })}</Text>
      </Tile>
    );
  }

  // the moon
  {
    const m = moonPhase(day.date);
    const toFull = Math.round((((0.5 - m.frac) % 1) + 1) % 1 * 29.53);
    const toNew = Math.round(((1 - m.frac) % 1) * 29.53);
    const foot = m.name === 'Full moon' ? t('Bright, moonlit nights.') : m.name === 'New moon' ? t('Dark skies, best for stars.') : toFull <= toNew ? t('Full moon in {n} days.', { n: String(toFull) }) : t('New moon in {n} days, good for stars.', { n: String(toNew) });
    tiles.push(
      <Tile key="moon" big w={w} title={t(m.name)} sf="moon.fill" ion="moon-outline" foot={foot}>
        <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1, paddingVertical: 4 }}>
          <Moon size={Math.min(w - 70, 96)} frac={m.frac} lit={m.lit} />
        </View>
      </Tile>
    );
  }

  // the usual for these dates, when the stay is too far off for a forecast
  if (detail.wx.typical) {
    tiles.push(
      <Tile key="avg" w={w} title={t('Usual for these dates')} sf="chart.line.uptrend.xyaxis" ion="stats-chart-outline" foot={t('Average of the last {n} years at this spot.', { n: String(detail.wx.years || 10) })}>
        <Big>{showTemp(avg(detail.days.map((d) => d.max)), false)}</Big>
        <Text style={{ color: SOFT, fontSize: 13.5, fontWeight: '700' }}>{t('highs, with lows of {lo}', { lo: showTemp(avg(detail.days.map((d) => d.min)), false) })}</Text>
      </Tile>
    );
  }

  // the square tiles with pictures together, then the small ones in pairs, so no tile sits half empty
  const order = ['sea', 'sun', 'wind', 'moon', 'snow', 'polar', 'uv', 'air', 'rain', 'sunshine', 'golden', 'feels', 'hum', 'vis', 'avg'];
  const rank = (n: React.ReactNode) => {
    const k = String((n as React.ReactElement)?.key ?? '');
    const i = order.indexOf(k);
    return i < 0 ? 99 : i;
  };
  tiles.sort((a, b) => rank(a) - rank(b));
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{tiles}</View>;
}

/** the tide through one day: a filled wave, the water rising to high tide and falling to low */
function TideCurve({ w, pts, now }: { w: number; pts: { time: string; h: number }[]; now: string | null }) {
  const h = 46;
  const lo = Math.min(...pts.map((p) => p.h));
  const hi = Math.max(...pts.map((p) => p.h));
  const span = Math.max(0.05, hi - lo);
  const step = w / Math.max(1, pts.length - 1);
  const nowIdx = now ? pts.findIndex((p) => p.time.slice(0, 13) === now.slice(0, 13)) : -1;
  return (
    <View style={{ width: w, height: h, marginTop: 10, flexDirection: 'row', alignItems: 'flex-end' }}>
      {pts.map((p, i) => (
        <View key={p.time} style={{ width: step, height: 6 + ((p.h - lo) / span) * (h - 8), backgroundColor: i === nowIdx ? '#FFFFFF' : 'rgba(125,211,252,0.55)', borderTopLeftRadius: 3, borderTopRightRadius: 3, marginRight: i < pts.length - 1 ? 0 : 0 }} />
      ))}
    </View>
  );
}

/** the sun's path through the day as Apple draws it: a wave of dots, bright above the horizon, with the sun on it now */
function SunCurve({ w, rise, set, now }: { w: number; rise: number; set: number; now: number | null }) {
  const h = 56;
  const mid = h * 0.58;
  const noon = (rise + set) / 2;
  const dayHalf = (set - rise) / 2;
  const y = (min: number) => {
    // height above the horizon: 0 at sunrise and sunset, highest at noon, a gentle dip at night
    const v = Math.cos(((min - noon) / 1440) * 2 * Math.PI) - Math.cos((dayHalf / 1440) * 2 * Math.PI);
    return mid - v * (h * 0.62);
  };
  const N = 44;
  return (
    <View style={{ width: w, height: h, marginVertical: 8 }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: mid, height: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />
      {Array.from({ length: N + 1 }, (_, i) => {
        const min = (i / N) * 1440;
        const yy = y(min);
        const up = min > rise && min < set;
        return <View key={i} style={{ position: 'absolute', left: (i / N) * w - 1.5, top: yy - 1.5, width: 3, height: 3, borderRadius: 2, backgroundColor: up ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.25)' }} />;
      })}
      {now != null ? <View style={{ position: 'absolute', left: (now / 1440) * w - 7, top: y(now) - 7, width: 14, height: 14, borderRadius: 7, backgroundColor: now > rise && now < set ? '#FDE68A' : 'rgba(255,255,255,0.4)', borderWidth: 2, borderColor: WHITE }} /> : null}
    </View>
  );
}

function Compass({ size, dir, n, unit }: { size: number; dir: number; n: string; unit: string }) {
  const r = size / 2;
  const ticks = 60;
  const letter = (l: string, deg: number) => {
    const a = (deg * Math.PI) / 180;
    const rr = r - 18;
    return <Text key={l} style={{ position: 'absolute', left: r + Math.sin(a) * rr - 6, top: r - Math.cos(a) * rr - 9, width: 12, textAlign: 'center', color: SOFT, fontSize: 12, fontWeight: '800' }}>{l}</Text>;
  };
  return (
    <View style={{ alignSelf: 'center', width: size, height: size, marginTop: 2 }}>
      {Array.from({ length: ticks }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: r - 0.75, top: 0, width: 1.5, height: size, transform: [{ rotate: `${(i * 360) / ticks}deg` }] }}>
          <View style={{ width: 1.5, height: i % 15 === 0 ? 9 : 6, backgroundColor: i % 15 === 0 ? WHITE : 'rgba(255,255,255,0.35)' }} />
        </View>
      ))}
      {letter('N', 0)}
      {letter('E', 90)}
      {letter('S', 180)}
      {letter('W', 270)}
      {/* the arrow points where the wind blows to; Open-Meteo gives where it comes from */}
      <View style={{ position: 'absolute', left: r - 8, top: 0, width: 16, height: size, alignItems: 'center', transform: [{ rotate: `${dir + 180}deg` }] }}>
        <Ionicons name="caret-up" size={16} color={WHITE} style={{ marginTop: 10 }} />
        <View style={{ width: 2.5, flex: 1, backgroundColor: WHITE, marginTop: -4 }} />
        <View style={{ width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: WHITE, marginBottom: 10 }} />
      </View>
      <View style={{ position: 'absolute', left: r - 30, top: r - 26, width: 60, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C2442' }}>
        <Text style={{ color: WHITE, fontSize: 22, fontWeight: '800', lineHeight: 24 }}>{n}</Text>
        <Text style={{ color: SOFT, fontSize: 11.5, fontWeight: '700' }}>{unit}</Text>
      </View>
    </View>
  );
}

/** the moon's shape: a lit disc with the shadow slid across it, from the right while waxing and from the left after */
function Moon({ size, frac, lit }: { size: number; frac: number; lit: number }) {
  const waxing = frac < 0.5;
  const shift = Math.min(1.1, lit * 1.1) * size;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#2A3047' }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#E5E7EB' }, grad('radial-gradient(circle at 40% 35%, #F8FAFC 0%, #D1D5DB 60%, #9CA3AF 100%)')]} />
      <View style={{ position: 'absolute', top: 0, width: size, height: size, borderRadius: size / 2, backgroundColor: '#1E2335', left: waxing ? -shift : shift, opacity: 0.94 }} />
    </View>
  );
}

function Footer({ detail }: { detail: StopDetail }) {
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <Text style={{ color: FAINT, fontSize: 12.5, fontWeight: '600', textAlign: 'center', lineHeight: 18 }}>
        {detail.wx.typical || detail.wx.mixed
          ? t('Weather from Open-Meteo. Within 16 days it is the forecast; further off, the average of the last {n} years for these dates.', { n: String(detail.wx.years || 10) })
          : t('Weather from Open-Meteo.')}
      </Text>
      <PressableBounce scaleTo={0.94}
        onPress={() => {
          lightImpact();
          const web = `https://www.google.com/search?q=${encodeURIComponent(`weather ${detail.input.name}`)}`;
          if (Platform.OS === 'ios') Linking.openURL('weather://').catch(() => Linking.openURL(web).catch(() => undefined));
          else Linking.openURL(web).catch(() => undefined);
        }}
        accessibilityRole="link"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', opacity: pressed ? 0.7 : 1 })}
      >
        <Ionicons name="open-outline" size={15} color={WHITE} />
        <Text style={{ color: WHITE, fontSize: 14, fontWeight: '700' }}>{Platform.OS === 'ios' ? t('More in Weather') : t('More weather for {city}', { city: detail.input.name })}</Text>
      </PressableBounce>
    </View>
  );
}

const ON_PHOTO = { color: WHITE, textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;
/** the same scene, small: the place's photo with the colour of that weather along the bottom, or all in that colour without a photo */
function PhotoAndSky({ stop, bg, strip }: { stop: WxStopInput; bg: string; strip: number }) {
  const src = useStayPhoto(stop);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: bg }]}>
      {src ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: strip, overflow: 'hidden', backgroundColor: '#1F3A43' }}>
          <Image source={src as never} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        </View>
      ) : null}
    </View>
  );
}

/** the trip's weather in the planner: a small sky with each stop, which opens the full page (Oliver 14 Dec) */
export function TripWeatherTeaser({ title, stops, heading, marginTop = 14, card }: { /** a square-ish card for one stop, beside another (the flight card) */ card?: boolean; title: string; stops: WxStopInput[]; /** the small caps line at the top (Flights: WEATHER WHEN YOU LAND) */ heading?: string; marginTop?: number }) {
  const [details, setDetails] = useState<Record<string, StopDetail | null>>({});
  useTempUnit();
  const sig = stops.map((s) => `${s.key}@${s.checkIn}-${s.checkOut}`).join('|');
  useEffect(() => {
    let live = true;
    stops.forEach((s) => stopDetail(s).then((d) => live && setDetails((m) => ({ ...m, [s.key]: d }))).catch(() => undefined));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const shown = stops.filter((s) => details[s.key]);
  if (!shown.length) return null;
  const firstHero = heroOf(details[shown[0].key] as StopDetail);
  const firstShade = dayShade(firstHero.temp, details[shown[0].key]?.days[0]?.rain ?? 30);
  if (card) return <LandingCard title={title} stop={shown[0]} hero={firstHero} shade={firstShade} />;
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={{ marginTop }}
      onPress={() => {
        lightImpact();
        openTripWeather(title, shown);
      }}
      accessibilityRole="button"
      accessibilityLabel={t('Weather for your trip')}
      accessibilityHint={t('Opens the full forecast')}
      style={({ pressed }) => ({ borderRadius: 22, overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}
    >
      <SkyBackdrop sky={skyFor(firstHero.code, firstHero.isDay)} />
      <View style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Glyph sf="cloud.sun.fill" ion="partly-sunny" color={SOFT} />
          <Text style={{ flex: 1, color: SOFT, fontSize: 13, fontWeight: '800', letterSpacing: 0.8 }} numberOfLines={1}>{heading ?? t('WEATHER FOR YOUR TRIP')}</Text>
          <Ionicons name="chevron-forward" size={18} color={WHITE} />
        </View>
        {shown.map((s) => {
          const h = heroOf(details[s.key] as StopDetail);
          return (
            <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: WHITE, fontSize: 19, fontWeight: '800' }} numberOfLines={1}>{s.name}</Text>
                <StayingAt stop={s} size={13} />
                <Text style={{ color: SOFT, fontSize: 13, fontWeight: '600' }} numberOfLines={2}>{`${stayLabel(s)} · ${t(words(h.code, h.isDay))}`}</Text>
              </View>
              <WxIcon code={h.code} isDay={h.isDay} size={26} />
              <Text style={{ color: WHITE, fontSize: 30, fontWeight: '300', width: 62, textAlign: 'right' }}>{showTemp(h.temp, false)}</Text>
            </View>
          );
        })}
        <Text style={{ color: SOFT, fontSize: 12.5, fontWeight: '700' }}>{t('Tap for each hour, sunrise and sunset, wind, UV and an AI summary')}</Text>
      </View>
    </PressableBounce>
  );
}

/** "When you land" beside the flight: the place's own photo over the colour of its weather, one big number and a big picture */
function LandingCard({ title, stop, hero, shade }: { title: string; stop: WxStopInput; hero: Hero; shade: ReturnType<typeof dayShade> }) {
  const photo = !!useStayPhoto(stop);
  // beside the map on an open phone the card is narrow: the picture gives way, never the number ("26°" became "2…", 28 Dec 2026)
  const [wide, setWide] = useState(0);
  const top = photo ? ON_PHOTO : { color: shade.ink };
  return (
    <PressableBounce
      scaleTo={0.97} wrapStyle={{ flex: 1 }}
      onPress={() => { lightImpact(); openTripWeather(title, [stop]); }}
      accessibilityRole="button" accessibilityLabel={`${stop.name}: ${t('When you land')}, ${t(words(hero.code, hero.isDay))}, ${showTemp(hero.temp, false)}`} accessibilityHint={t('Opens the full forecast')}
      style={({ pressed }) => ({ flexGrow: 1, minHeight: 190, borderRadius: 22, overflow: 'hidden', opacity: pressed ? 0.85 : 1 })}
    >
      <PhotoAndSky stop={stop} bg={shade.bg} strip={78} />
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, minHeight: 112, padding: 14 }}>
          <View style={{ alignSelf: 'stretch' }}>
            {photo ? <WordShade dark={0.52} spread={36} /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={[top, { flex: 1, fontSize: 21, fontWeight: STRONG }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3}>{stop.name}</Text>
              <Ionicons name="chevron-forward" size={17} color={photo ? WHITE : shade.ink} />
            </View>
            <Text style={[top, { fontSize: 14.5, fontWeight: '600' }]} maxFontSizeMultiplier={1.3}>{t('When you land')}</Text>
          </View>
        </View>
        <View onLayout={(e) => setWide(Math.round(e.nativeEvent.layout.width))} style={{ height: 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: shade.ink, fontSize: 38, lineHeight: 41, fontWeight: HEAVY, letterSpacing: -1.4 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.05}>{showTemp(hero.temp, false)}</Text>
            <Text style={{ color: shade.ink, fontSize: 14.5, lineHeight: 18, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.1}>{t(words(hero.code, hero.isDay))}</Text>
          </View>
          <LiveIcon drift name={symbolFor(hero.code, hero.isDay).ion} size={wide && wide < 160 ? 36 : 52} color={shade.ink} />
        </View>
      </View>
    </PressableBounce>
  );
}
