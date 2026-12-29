import { Ionicons } from '../../lib/SystemIcon';
import { photoBox } from '../../lib/floatBox';
import { router } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { airlineCode } from '../../lib/aircraft';
import { airlineTint } from '../../lib/airlineColours';
import { AIRLINE_LOGO_ASSETS } from '../../lib/airlineLogoAssets';
import { calendarDaysUntil, flightCountdown, flightInHours } from '../../lib/countdown';
import { flightStatusColor } from '../../lib/flightColors';
import { applyLiveTimes, useLiveFlight, legEnds } from '../../lib/flightStatus';
import { lightImpact } from '../../lib/haptics';
import { planePhotos } from '../../lib/planePhotos';
import { awayFromHome, legTimes, useHomeNow } from '../../lib/homeTime';
import { t } from '../../lib/i18n';
import { Text } from '../../lib/TText';
import { Colors } from '../../lib/theme';
import type { TransportLeg } from '../../lib/tripExport';
import type { WxStopInput } from '../../lib/weatherDetail';
import { PressableBounce } from '../Motion';
import { useStayWeather } from '../StayWeather';
import { WeatherTile } from '../weather/WeatherTile';
import { dayMonth } from './tripFormat';
import type { TripCardColors } from './tripCardColors';

/** With no photo of the plane, a flight wears a soft tint of its airline's own colour instead (lilac for Thai, pale blue for KLM), so it
 *  never passes for a stay; sky blue when we don't know the airline (Oliver, 27 and 28 Dec 2026). */
const flightBoxColors = (c: TripCardColors, carrier?: string | null): TripCardColors => {
  const own = airlineTint(carrier, c.dark);
  if (own) return { ...c, rowBg: own.bg, line: own.line, ink: own.ink, sub: own.sub, deep: own.accent };
  return {
    ...c,
    ...(c.dark
      ? { rowBg: '#174A68', line: 'rgba(255,255,255,0.2)', ink: '#FFFFFF', sub: '#D3E5F0', deep: '#FFB693' }
      : { rowBg: '#DCEEF9', line: '#B4D4E8', ink: '#0B2A3B', sub: '#33566A', deep: '#B0360A' }),
  };
};

/**
 * One flight in the same box as the stays (Oliver, 27 Dec 2026, design B: "Just put the flights in boxes as well"): airline,
 * route, day and number, then when it leaves, when it lands and the gate, each in its own cell, and how long is left. A tap
 * opens it in Flights; the two small buttons add a connection or change it.
 */
export function FlightBox({ leg, c: card, homeZone, slotName, landing, onWeather, onConnection, onChange }: {
  leg: TransportLeg;
  c: TripCardColors;
  homeZone: string;
  /** "Getting there" or "Going home" */
  slotName?: string | null;
  /** where it lands, when that is not one of the trip's stays (home, a connection): its weather goes in a card under this box */
  landing?: WxStopInput;
  onWeather?: () => void;
  onConnection?: () => void;
  onChange?: () => void;
}) {
  const planned = legTimes(leg, homeZone);
  const live = useLiveFlight(leg.carrier, leg.date, planned.depart, planned.arrive, legEnds(leg));
  const lt = applyLiveTimes(planned, live);
  const homeNow = useHomeNow(homeZone, awayFromHome(leg.fromCode, leg.toCode, homeZone));
  const wx = useStayWeather(landing?.lat, landing?.lng, landing?.checkIn, landing?.checkOut);
  const now = Date.now();
  const dep = lt.depart?.getTime(), arr = lt.arrive?.getTime();
  const delay = Math.round(Math.max(live?.depart.delay ?? 0, lt.delayMin ?? 0));
  const cancelled = live?.flightStatus === 'cancelled' || !!lt.cancelled;
  const landed = live?.flightStatus === 'landed' || (arr != null && now >= arr);
  const inAir = !landed && dep != null && now >= dep;
  const airline = AIRLINE_LOGO_ASSETS[airlineCode(leg.carrier)];
  const terminal = live?.depart.terminal || leg.terminal, gate = live?.depart.gate || leg.gate, belt = live?.arrive.baggage;
  const hours = dep != null ? (dep - now) / 3_600_000 : NaN;
  const left = cancelled ? t('Cancelled') : landed ? t('Landed') : inAir ? t('In the air') : Number.isFinite(hours) && hours < 24 ? flightInHours(hours) : flightCountdown(calendarDaysUntil(leg.date || lt.depart || null));
  const status = [delay >= 5 && !cancelled && !landed ? t('Late {n} min', { n: delay }) : null, left, homeNow ? t('now {time}', { time: `${planned.homeName} ${homeNow}` }) : null].filter(Boolean).join(' · ');
  const leaves = (lt.departLocal || leg.departTime || '').split(' ')[0];
  const lands = lt.arriveHHMM || (lt.arriveLocal || '').split(' ')[0];
  // the day it lands, when that is not the day it leaves
  const landsDay = (lt.arriveLocal || '').split(' ').slice(1).join(' ');
  const route = leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : leg.fromCode || leg.toCode || '';
  const under = [slotName, leg.date ? dayMonth(leg.date) : null, leg.carrier?.trim()].filter(Boolean).join(' · ');
  // once it has taken off only the belt matters: "Gate: Not yet" was wrong by then
  const last = belt && (landed || inAir) ? { k: t('Belt'), v: belt } : landed || (inAir && !gate) ? null : { k: t('Gate'), v: gate || t('Not yet') };
  const cells = [
    { k: t('Leaves'), v: leaves || '?', s: terminal ? `${t('Terminal')} ${terminal}` : null },
    { k: t('Lands'), v: lands || '?', s: [landsDay, live?.arrive.terminal ? `${t('Terminal')} ${live.arrive.terminal}` : null].filter(Boolean).join(' · ') || null },
    ...(last ? [{ ...last, s: null as string | null }] : []),
  ];
  // the plane you fly on, as on the card in Flights: nose to tail, never cropped or stretched. Across the top on a phone, beside the
  // times on a wide box (Oliver, 28 Dec 2026: "Just consider the size and perspective of it")
  const [boxW, setBoxW] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const plane = planePhotos(leg.carrier, live?.aircraft ?? leg.aircraft).find((x) => !failed.includes(x.uri));
  // white like the stays under the photo: the plane says it is a flight (Oliver, 28 Dec 2026)
  const c = plane ? card : flightBoxColors(card, leg.carrier);
  const beside = boxW >= 560;
  const planeView = plane && boxW ? (
    <View style={beside ? { width: 290, alignSelf: 'stretch' } : { width: '100%', height: Math.round(boxW / 2.05) }}>
      <ExpoImage source={{ uri: plane.uri }} onError={() => setFailed((m) => [...m, plane.uri])} contentFit="cover" cachePolicy="disk" transition={220} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
    </View>
  ) : null;
  const page = c.dark ? '#141210' : Colors.sand;
  const line = { borderTopWidth: 1, borderTopColor: c.line } as const;
  const small = (icon: string, label: string, onTap: () => void, first: boolean) => (
    <Pressable
      key={label}
      onPress={() => { lightImpact(); onTap(); }}
      accessibilityRole="button"
      style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 6, borderStartWidth: first ? 0 : 1, borderStartColor: c.line, opacity: pressed ? 0.6 : 1 })}
    >
      <Ionicons name={icon as never} size={17} color={c.deep} />
      <Text style={{ flexShrink: 1, color: c.deep, fontSize: 15, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
    <View onLayout={(e) => setBoxW(e.nativeEvent.layout.width)} style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: c.rowBg, ...photoBox }}>
      <PressableBounce
        scaleTo={0.98}
        onPress={() => {
          lightImpact();
          if (!leg.carrier) return onChange?.();
          router.push({ pathname: '/flights', params: { carrier: leg.carrier || '', date: leg.date || '' } } as never);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${route}. ${under}. ${cells.map((x) => `${x.k} ${x.v}`).join(', ')}. ${status}`}
        accessibilityHint={t('Opens this flight in Flights')}
      >
        <View style={beside ? { flexDirection: 'row' } : undefined}>
        {planeView}
        <View style={beside ? { flex: 1, minWidth: 0 } : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
          {/* white in the dark too: airlines draw their logos for white */}
          <View style={{ width: 84, height: 46, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
            {airline ? <Image source={airline.src} style={{ width: Math.min(70, 26 * airline.ratio), height: Math.min(26, 70 / airline.ratio) }} resizeMode="contain" /> : <Ionicons name="airplane" size={24} color="#14202B" />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: c.ink, fontSize: 20, lineHeight: 24, fontWeight: '900', letterSpacing: -0.2 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3}>{route}</Text>
            <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{under}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.sub} />
        </View>
        {/* torn like a boarding pass, so a flight is never taken for a hotel */}
        <View pointerEvents="none" style={{ height: 22, marginVertical: -4, justifyContent: 'center' }}>
          <View style={{ marginHorizontal: 18, height: 2, overflow: 'hidden' }}><View style={{ height: 4, borderWidth: 2, borderStyle: 'dashed', borderColor: c.line }} /></View>
          <View style={{ position: 'absolute', left: -12, width: 22, height: 22, borderRadius: 11, backgroundColor: page, borderWidth: 1, borderColor: c.line }} />
          <View style={{ position: 'absolute', right: -12, width: 22, height: 22, borderRadius: 11, backgroundColor: page, borderWidth: 1, borderColor: c.line }} />
        </View>
        <View style={{ flexDirection: 'row' }}>
          {cells.map((x, i) => (
            <View key={x.k} style={{ flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 9, borderStartWidth: i ? 1 : 0, borderStartColor: c.line }}>
              <Text style={{ color: c.sub, fontSize: 15, lineHeight: 19, fontWeight: '600' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{x.k}</Text>
              <Text style={{ color: c.ink, fontSize: 20, lineHeight: 25, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2}>{x.v}</Text>
              {x.s ? <Text style={{ color: c.sub, fontSize: 15, lineHeight: 19, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{x.s}</Text> : null}
            </View>
          ))}
        </View>
        </View>
        </View>
        {status ? (
          <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9 }, line]}>
            <View style={{ width: 13, height: 13, borderRadius: 6.5, backgroundColor: flightStatusColor(delay, cancelled), borderWidth: 1.5, borderColor: '#FFFFFF' }} />
            <Text style={{ flex: 1, color: c.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{status}</Text>
          </View>
        ) : null}
      </PressableBounce>
      {onConnection || onChange ? (
        <View style={[{ flexDirection: 'row' }, line]}>
          {onConnection ? small('add', t('Connection'), onConnection, true) : null}
          {onChange ? small('create-outline', t('Change'), onChange, !onConnection) : null}
        </View>
      ) : null}
    </View>
    {wx && landing ? <WeatherTile wx={wx} place={landing.name} at={{ lat: landing.lat, lng: landing.lng }} stopKey={landing.key} onPress={onWeather} /> : null}
    </View>
  );
}
