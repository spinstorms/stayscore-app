import { PICKED, SUBJECT } from '../../lib/palette';
import { router } from 'expo-router';
import { AIRLINES } from '../../lib/airlineRoutes';
import { cityPhoto } from '../../lib/countryPhotos';
import { showTemp } from '../../lib/temperature';
import { SmoothShade } from '../SmoothShade';
import { NumberBlock, PhotoTile } from './Blocks';
import { flightYear } from '../../lib/flightYear';
import { Image as ExpoImage } from 'expo-image';
import { photoBox } from '../../lib/floatBox';
import React from 'react';
import { I18nManager, Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { airlineCode } from '../../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../../lib/airlineLogoAssets';
import { airportByCode, airportCountry, airportTimeZone } from '../../lib/airports';
import { calendarDaysUntil, inTime, timeAgo, timeLength } from '../../lib/countdown';
import { homeLanding } from '../../lib/homeTime';
import { applyLiveTimes, cachedLiveFlight, legEnds } from '../../lib/flightStatus';
import { lightImpact } from '../../lib/haptics';
import { getLanguage, t } from '../../lib/i18n';
import { Ionicons, RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { AirlineBadge } from '../AirlineBadge';
import { clock, delayOf, landedNote, placeName, stageOf, statusLabel, useFS, type FlightItem } from '../FlightsScreen';
import { PressableBounce } from '../Motion';
import { StayWeatherLine, useStayWeather } from '../StayWeather';
import { useFlightPhoto } from './FlightCard';

/** the Flights page's quiet parts (Oliver, 27 Dec 2026, from the drawing he approved: "Next flight big, the rest as a list") */

const iso = (ms: number) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const useLandingWeather = (f: FlightItem, on: boolean) => {
  const to = airportByCode(f.leg.toCode);
  return useStayWeather(to?.lat, to?.lng, on ? iso(f.arr) : undefined, iso(f.arr + 24 * 3600 * 1000));
};
const towns = (f: FlightItem): [string, string] => [
  placeName(f.lt.departPlace, airportByCode(f.leg.fromCode)?.name, f.leg.fromCode),
  placeName(f.lt.arrivePlace, airportByCode(f.leg.toCode)?.name, f.leg.toCode),
];
/** "13 Jul", in the phone's language and the airport's own day; a flown one says its year too */
const dayOf = (f: FlightItem, o: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { day: 'numeric', month: 'short', timeZone: airportTimeZone(f.leg.fromCode) || undefined, ...o }).format(new Date(f.dep)).replace(',', '');
/** "in 6 months" after the city's name */
const soonWords = (f: FlightItem) => {
  const s = inTime(Math.max(0, calendarDaysUntil(f.leg.date) ?? 0));
  return s.charAt(0).toLocaleLowerCase() + s.slice(1);
};

/** words on the teal: a late flight stays amber or red there, pale enough to read */
export const onTeal = (delay: number, cancelled?: boolean) => (cancelled || delay >= 45 ? '#FFC2B5' : delay >= 15 ? '#FFD27A' : '#FFFFFF');

function BigTime({ place, code, time, home, color, end }: { place: string; code?: string; time: string; /** the clock at home then */ home?: string | null; color: string; end?: boolean }) {
  // "15:00 +1d": the day beside the time, small
  const m = time.match(/^(.*?)\s*\+(\d)d?$/);
  return (
    <View style={{ flexShrink: 1, alignItems: end ? 'flex-end' : 'flex-start' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', direction: 'ltr' }}>
        <Text style={{ color, fontSize: 30, lineHeight: 36, fontWeight: '900', letterSpacing: -0.9, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.25}>{m ? m[1] : time}</Text>
        {m ? <Text style={{ color, fontSize: 14, lineHeight: 26, fontWeight: '800', marginStart: 2 }} maxFontSizeMultiplier={1.2}>{`+${m[2]}`}</Text> : null}
      </View>
      {home ? <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 20, fontWeight: '800', textAlign: end ? 'right' : 'left' }} maxFontSizeMultiplier={1.3}>{t('{time} at home', { time: home })}</Text> : null}
      <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20, fontWeight: '700', textAlign: end ? 'right' : 'left' }} maxFontSizeMultiplier={1.4}>{place === code ? code : `${place} ${code ?? ''}`}</Text>
    </View>
  );
}

/** The next flight while it is still a day or more away: where you are going, the days left in huge numbers, and both times on teal (Oliver chose it
 *  on 2 Jan 2027). From the day before, the whole live card takes its place. */
export function NextFlightCard({ f, now, width, onPress }: { f: FlightItem; now: number; width: number; onPress: () => void }) {
  const live = cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg));
  const lt = applyLiveTimes(f.lt, live);
  const cancelled = live?.flightStatus === 'cancelled';
  const delay = delayOf(live);
  const status = statusLabel(stageOf(f, now, live), delay, cancelled, !!live, f.leg.usualTimes);
  const photo = useFlightPhoto(f.leg.carrier, live?.aircraft || f.leg.aircraft, airportCountry(f.leg.toCode), f.leg.toCode);
  const [from, to] = towns(f);
  const leaves = f.noTimes ? '' : lt.departLocal || clock(f.dep, f.leg.fromCode);
  const lands = f.noTimes ? '' : lt.arriveLocal || clock(f.arr, f.leg.toCode);
  const flightNo = (f.leg.carrier || '').toUpperCase() || t('Flight');
  const days = Math.max(0, calendarDaysUntil(f.leg.date) ?? 0), big = days < 2 ? inTime(days) : timeLength(days), ink = onTeal(delay, cancelled);
  // enough width: the photo beside the words, so neither is stretched
  const side = width >= 560;
  const words = (
    <View style={{ gap: 1 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={{ color: '#FFFFFF', fontSize: 62, lineHeight: 68, fontWeight: '900', letterSpacing: -2.4 }} maxFontSizeMultiplier={1.1}>{big}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: '#FFFFFF', fontSize: 23, lineHeight: 28, fontWeight: '800' }} maxFontSizeMultiplier={1.25}>{t('to {place}', { place: to })}</Text>
      <Text numberOfLines={2} style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{[f.who, dayOf(f, { weekday: 'short' }), t(status)].filter(Boolean).join(' · ')}</Text>
    </View>
  );
  const times = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <BigTime place={from} code={f.leg.fromCode} time={leaves} color={ink} />
      <View style={{ flex: 1, minWidth: 34, alignItems: 'center', gap: 4 }}>
        {lt.durationLabel && !f.noTimes ? <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }} maxFontSizeMultiplier={1.2}>{lt.durationLabel}</Text> : null}
        <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.45)' }} />
          <View style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}><RoutePlane size={18} color="#FFFFFF" turn={0} /></View>
          <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.45)' }} />
        </View>
      </View>
      <BigTime place={to} code={f.leg.toCode} time={lands} home={f.noTimes ? null : homeLanding(lt)} color={ink} end />
    </View>
  );
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => { lightImpact(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={[f.who, `${to} ${soonWords(f)}`, `${from} ${leaves}, ${to} ${lands}`, flightNo, dayOf(f), t(status)].filter(Boolean).join('. ')}
      style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: SUBJECT.travel.bg, ...photoBox }}
    >
      <View style={{ height: side ? 250 : Math.round(Math.max(236, Math.min(290, width * 0.68))), backgroundColor: '#6FA0D2', justifyContent: 'space-between' }}>
        {photo.shown ? (
          <ExpoImage key={photo.shown.key} source={photo.shown.source} onError={photo.onError} cachePolicy="disk" transition={220} contentFit="cover" contentPosition={photo.shown.plane ? { top: '40%', left: '50%' } : 'center'} accessible={false} style={StyleSheet.absoluteFill} />
        ) : null}
        <SmoothShade stops={[[0, 0], [0.3, 0], [0.8, 0.7], [1, 0.78]]} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 }}>
          <AirlineBadge carrier={f.leg.carrier} height={34} />
          <View style={{ minHeight: 34, borderRadius: 17, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: 'rgba(12,20,26,0.72)' }}><Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.25}>{flightNo}</Text></View>
        </View>
        <View style={{ paddingHorizontal: 18, paddingBottom: 13 }}>{words}</View>
      </View>
      {f.noTimes ? null : <View style={{ paddingHorizontal: 18, paddingVertical: 13 }}>{times}</View>}
    </PressableBounce>
  );
}

const WORLD = require('../../assets/plane-photos-native/EK-airbus-a380.webp') as number;
/** Under the next flight, four ways on, each in its own colour: the weather where you land, the airlines, the live boards and your Passport */
export function FlightTiles({ f, flown, onWeather, onPassport }: { f?: FlightItem | null; flown: number; onWeather?: () => void; onPassport: () => void }) {
  const wx = useLandingWeather(f ?? NOBODY, !!f), day = f && wx?.days.length ? wx.days[0] : null, high = 104, pair = { flexDirection: 'row', gap: 10 } as const;
  const airlines = <PhotoTile photo={WORLD} name={t('Airlines')} sub={t('{n} on a globe', { n: AIRLINES.length })} height={high} onPress={() => router.push('/airports' as never)} />;
  const boards = <PhotoTile photo={cityPhoto('AMS')} name={t('Airports')} sub={t('Live boards')} height={high} onPress={() => router.push('/airport-board' as never)} />;
  const pass = <NumberBlock tone="flights" n={flown ? String(flown) : t('Passport')} word={flown ? (flown === 1 ? t('flight in your Passport') : t('flights in your Passport')) : t('Your flights so far')} onPress={onPassport} style={{ minHeight: high }} />;
  return f && day ? (
    <View style={{ gap: 10 }}>
      <View style={pair}><NumberBlock tone="sun" big n={showTemp(day.max)} word={t(wx!.typical ? 'usually in {place}' : 'in {place}', { place: towns(f)[1] })} onPress={onWeather} style={{ minHeight: high }} />{airlines}</View>
      <View style={pair}>{boards}{pass}</View>
    </View>
  ) : <View style={{ gap: 10 }}><View style={pair}>{airlines}{boards}</View><View style={pair}>{pass}</View></View>;
}
const NOBODY = { leg: {}, arr: 0, dep: 0 } as unknown as FlightItem;

/** One quiet line for a later flight, or one already flown. */
export function FlightLine({ f, now, past, selected, onPress }: { f: FlightItem; now: number; past?: boolean; selected?: boolean; onPress: () => void }) {
  const { p } = useFS();
  const wx = useLandingWeather(f, !past);
  const { fontScale } = useWindowDimensions();
  const [from, to] = towns(f);
  const title = getLanguage() === 'en' ? `${from} to ${to}` : t('from {0} to {1}', { 0: from, 1: to });
  const days = Math.max(0, calendarDaysUntil(f.leg.date) ?? 0);
  // "6 months" in the phone's language: the number over its word
  const far = days < 2 ? inTime(days) : timeLength(days);
  const cut = days < 2 ? null : /^(\d+)\s*(\D+)$/.exec(far);
  const live = past ? cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg)) : null;
  const logo = AIRLINE_LOGO_ASSETS[airlineCode(f.leg.carrier)];
  const oldYear = past && flightYear(f) !== new Date(now).getFullYear();
  const sub = [
    (f.leg.carrier || '').toUpperCase() || t('Flight'),
    dayOf(f, oldYear ? { year: 'numeric' } : {}),
    past ? timeAgo(-(calendarDaysUntil(f.arr) ?? 0)) : f.noTimes ? '' : f.lt.departLocal || clock(f.dep, f.leg.fromCode),
  ].filter(Boolean).join(' · ');
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => { lightImpact(); onPress(); }}
      accessibilityRole="button"
      accessibilityState={selected != null ? { selected } : undefined}
      accessibilityLabel={[f.who, title, sub, past ? null : far].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: selected ? PICKED[p.dark ? 'dark' : 'light'].bg : 'transparent', boxShadow: selected ? `inset 5px 0 0 ${PICKED[p.dark ? 'dark' : 'light'].edge}` : undefined, minHeight: Math.round((wx ? 82 : 62) * Math.max(1, Math.min(fontScale, 1.6))) }}
    >
      {/* the airline's own logo, not one more plane */}
      <View style={{ width: 62, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: logo ? '#FFFFFF' : p.dark ? '#2B2521' : '#F7F0E3', borderWidth: logo ? 1 : 0, borderColor: p.LINE }}>
        {logo ? <Image source={logo.src} style={{ width: Math.min(50, 24 * logo.ratio), height: Math.min(24, 50 / logo.ratio) }} resizeMode="contain" /> : <Ionicons name="airplane-outline" size={20} color={p.INK} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={{ color: p.INK, fontSize: 17, lineHeight: 22, fontWeight: '700' }}>
          {f.who ? <Text style={{ color: p.dark ? '#5EC4C0' : '#0F766E' }}>{`${f.who}  `}</Text> : null}
          {title}
        </Text>
        <Text style={{ color: p.SUB, fontSize: 14.5, lineHeight: 19 }}>{sub}</Text>
        {past ? null : <StayWeatherLine wx={wx} ink={p.INK} sub={p.SUB} size={14} />}
      </View>
      {past ? (
        <Text style={{ maxWidth: '30%', color: p.SUB, fontSize: 14, fontWeight: '700', textAlign: 'right' }} maxFontSizeMultiplier={1.4}>{landedNote(live, delayOf(live), f)}</Text>
      ) : cut ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: p.INK, fontSize: 19, lineHeight: 23, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{cut[1]}</Text>
          <Text style={{ color: p.SUB, fontSize: 14, lineHeight: 18 }} maxFontSizeMultiplier={1.4}>{cut[2]}</Text>
        </View>
      ) : (
        <Text style={{ maxWidth: '34%', color: p.INK, fontSize: 15, fontWeight: '800', textAlign: 'right' }} maxFontSizeMultiplier={1.4}>{far}</Text>
      )}
    </PressableBounce>
  );
}

/** Under the Map tab's globe on a phone: every route, or one of them. */
export function RouteStrip({ flights, now, value, count, year, onAll, onPick, edge }: { flights: FlightItem[]; now: number; /** the flight on the map; null: all of them */ value: string | null; count: number; /** the Passport's year, when it sent you here */ year?: number; onAll: () => void; onPick: (k: string) => void; edge: number }) {
  const { p } = useFS();
  const chip = (key: string, on: boolean, big: React.ReactNode, small: string, onPress: () => void, label: string) => (
    <PressableBounce key={key} scaleTo={0.95} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} style={{ minHeight: 54, justifyContent: 'center', paddingHorizontal: 15, paddingVertical: 7, borderRadius: 18, backgroundColor: p.CARD, borderWidth: 2, borderColor: on ? '#E8501A' : p.LINE }}>
      {big}
      <Text style={{ color: p.SUB, fontSize: 13.5 }} maxFontSizeMultiplier={1.3}>{small}</Text>
    </PressableBounce>
  );
  const ink = { color: p.INK, fontSize: 16, fontWeight: '800' } as const;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: edge }}>
      {chip('all', value == null, <Text style={ink} maxFontSizeMultiplier={1.3}>{year ? String(year) : t('All flights')}</Text>, count === 1 ? t('1 flight') : t('{n} flights', { n: count }), onAll, year ? String(year) : t('All flights'))}
      {flights.map((f) =>
        chip(
          f.key,
          value === f.key,
          // left to right in Arabic and Farsi too, so the arrow points where it flies
          <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: 5 }}>
            <Text style={ink} maxFontSizeMultiplier={1.3}>{f.leg.fromCode}</Text>
            <Ionicons name="airplane" size={13} color="#E8501A" />
            <Text style={ink} maxFontSizeMultiplier={1.3}>{f.leg.toCode}</Text>
          </View>,
          dayOf(f, f.dep < now ? { year: 'numeric' } : {}),
          () => onPick(f.key),
          `${towns(f).join(', ')}, ${dayOf(f)}`,
        ),
      )}
    </ScrollView>
  );
}
