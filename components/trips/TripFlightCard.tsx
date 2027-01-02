/**
 * One flight as a dark card with the airline's logo, its route and a status line in the flight colour (green on time,
 * amber 15+ min late, red 45+ or cancelled). Tap for the flight's details in Flights. Used for every flight in the trip
 * area and in Your bags (Oliver 19 Dec in Warsaw: "I really like this design for the flight information in the baggage
 * area... we should have that as the design for showing all flights").
 */
import { landsLateBy } from '../../lib/lateColour';
import { Ionicons } from '../../lib/SystemIcon';
import { router } from 'expo-router';
import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { PressableBounce } from '../Motion';
import { airlineCode } from '../../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../../lib/airlineLogoAssets';
import { flightStatusColor } from '../../lib/flightColors';
import { applyLiveTimes, useLiveFlight, legEnds } from '../../lib/flightStatus';
import { lightImpact } from '../../lib/haptics';
import { legOnlyDue } from '../../lib/planePosition';
import { t } from '../../lib/i18n';
import { homeLanding, legTimes } from '../../lib/homeTime';
import { Text } from '../../lib/TText';
import type { TransportLeg } from '../../lib/tripExport';
import type { TripCardColors } from './tripCardColors';

export function TripFlightCard({
  leg,
  c,
  homeZone,
  now = Date.now(),
  right,
  style,
}: {
  leg: TransportLeg;
  c: TripCardColors;
  homeZone: string;
  now?: number;
  /** an extra icon before the chevron (the bag reminder bell) */
  right?: React.ReactNode;
  style?: object;
}) {
  const planned = legTimes(leg, homeZone);
  const live = useLiveFlight(leg.carrier, leg.date, planned.depart, planned.arrive, legEnds(leg));
  const lt = applyLiveTimes(planned, live);
  const dep = lt.depart?.getTime();
  const arr = lt.arrive?.getTime();
  const delay = Math.round(Math.max(live?.depart.delay ?? 0, lt.delayMin ?? 0));
  const cancelled = live?.flightStatus === 'cancelled' || !!lt.cancelled;
  const airline = AIRLINE_LOGO_ASSETS[airlineCode(leg.carrier)];
  const route = leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : leg.fromCode || leg.toCode || '';
  const label = [leg.carrier?.trim(), route].filter(Boolean).join(' · ');
  const landsAt = lt.arriveHHMM || (lt.arriveLocal || '').split(' ')[0];
  const atHome = homeLanding(lt) ? ` · ${t('{time} at home', { time: homeLanding(lt)! })}` : '';
  const departsAt = (lt.departLocal || leg.departTime || '').split(' ')[0];
  const gate = live?.depart.gate || leg.gate;
  const landed = live?.flightStatus === 'landed' || (arr != null && now >= arr);
  const inAir = !landed && dep != null && now >= dep;
  const color = flightStatusColor(landed || inAir ? landsLateBy(lt) : delay, cancelled);
  const status = cancelled
    ? t('Cancelled')
    : landed
      ? landsAt ? t('Landed {time} local time', { time: landsAt }) + atHome : t('Landed')
      : inAir
        // no news since it was due to leave: the card's and the widgets' words, not "In the air" by the clock alone
        ? legOnlyDue(live, leg, dep, arr, now) ? (landsAt ? t('Due to land {time}', { time: landsAt }) + atHome : t('Scheduled'))
        : landsAt ? `${t('In the air')} · ${t('lands {time}', { time: landsAt })}${atHome}` : t('In the air')
        : [
            departsAt ? (delay >= 5 ? t('Departs {time} · {n} min late', { time: departsAt, n: delay }) : t('Departs {time}', { time: departsAt })) : leg.date || '',
            gate ? `${t('Gate')} ${gate}` : null,
            landsAt ? t('lands {time}', { time: landsAt }) + atHome : null,
          ].filter(Boolean).join(' · ');
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={style}
      onPress={() => {
        lightImpact();
        router.push({ pathname: '/flights', params: { carrier: leg.carrier || '', date: leg.date || '' } } as never);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${status}`}
      accessibilityHint={t('Opens the flight details')}
      style={({ pressed }) => [{ backgroundColor: c.nextBg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 9, height: 34, minWidth: 34, paddingHorizontal: airline ? 8 : 0, alignItems: 'center', justifyContent: 'center' }}>
        {airline ? (
          <Image source={airline.src} style={{ height: 20, width: Math.min(20 * airline.ratio, 84) }} resizeMode="contain" />
        ) : (
          <Ionicons name="airplane" size={18} color={c.nextBg} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: c.nextInk, fontSize: 16, fontWeight: '800' }} numberOfLines={2}>
          {label}
        </Text>
        {status ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
            <Text style={{ flex: 1, color: c.nextSub, fontSize: 13, fontWeight: '600' }} numberOfLines={2}>
              {status}
            </Text>
          </View>
        ) : null}
      </View>
      {right}
      <Ionicons name="chevron-forward" size={16} color={c.nextSub} />
    </PressableBounce>
  );
}
