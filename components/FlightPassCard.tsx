import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { LegTimes } from '../lib/homeTime';
import { liveFlightLine, useLiveFlight } from '../lib/flightStatus';

/**
 * A flight at a glance, boarding-pass style: big departure and landing times with the airports under them,
 * the flight drawn between them (with the plane moving along it while in the air), then the date, the
 * landing time at home and the time difference as small chips. Used in the "Next flight" card on the trip map.
 */
export default function FlightPassCard({
  lt,
  carrier,
  date,
  fromCode,
  toCode,
  progress,
  isDark,
  onPress,
  compact,
  hideHeader,
}: {
  lt: LegTimes;
  carrier?: string;
  date?: string;
  fromCode?: string;
  toCode?: string;
  progress?: number;
  isDark: boolean;
  onPress?: () => void;
  compact?: boolean;
  /** the flight number and date are already shown above (the map's "Next flight" card) */
  hideHeader?: boolean;
}) {
  const live = liveFlightLine(useLiveFlight(carrier, date, lt.depart));
  const ink = isDark ? '#FFFFFF' : '#14110F';
  const sub = isDark ? '#B9AFA4' : '#5B544C';
  const sky = isDark ? '#38BDF8' : '#0284C7';
  const chipBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(2,132,199,0.08)';
  const est = lt.estimated ? '≈' : '';
  const [arrTime, arrDay] = (lt.arriveLocal || '').split(' ');
  const when = date
    ? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    : null;
  const homeLand = lt.arriveHome && lt.arriveHome !== lt.arriveLocal ? `${est}${lt.arriveHome}` : null;
  const diff =
    lt.diffLabel && lt.arrivePlace && lt.arrivePlace !== lt.homeName
      ? lt.diffLabel === 'same time'
        ? `Same time as ${lt.homeName}`
        : `${lt.arrivePlace} ${lt.diffLabel}`
      : null;
  const big = compact ? 22 : 26;
  const p = typeof progress === 'number' ? Math.min(Math.max(progress, 0), 1) : null;

  const chip = (icon: keyof typeof Ionicons.glyphMap, text: string, color = sub) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: chipBg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Ionicons name={icon} size={11} color={color} />
      <Text style={{ color, fontSize: 11, fontWeight: '800' }} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        `Flight ${carrier || ''} ${fromCode || ''} to ${toCode || ''}`,
        when,
        lt.departLocal ? `departs ${lt.departLocal}` : 'no departure time yet',
        lt.arriveLocal ? `lands ${lt.arriveLocal} local` : '',
        homeLand ? `${homeLand} ${lt.homeName}` : '',
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6, display: hideHeader ? 'none' : 'flex' }}>
        <Text style={{ color: sub, fontSize: 11, fontWeight: '900', letterSpacing: 0.6 }} numberOfLines={1}>
          {[carrier?.toUpperCase(), when?.toUpperCase()].filter(Boolean).join('  ·  ')}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ minWidth: 64 }}>
          <Text style={{ color: ink, fontSize: big, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{lt.departLocal || '--:--'}</Text>
          <Text style={{ color: sky, fontSize: 13, fontWeight: '900', letterSpacing: 1 }}>{fromCode || '???'}</Text>
        </View>

        <View style={{ flex: 1, paddingHorizontal: 8, paddingBottom: 10 }}>
          <Text style={{ color: sub, fontSize: 11, fontWeight: '800', textAlign: 'center', marginBottom: 4 }} numberOfLines={1}>
            {lt.durationLabel || ' '}
          </Text>
          <View style={{ height: 14, justifyContent: 'center' }}>
            <View style={{ height: 2, borderRadius: 1, backgroundColor: sky, opacity: 0.25 }} />
            {p != null ? (
              <View style={{ position: 'absolute', left: 0, width: `${p * 100}%` as `${number}%`, height: 2, borderRadius: 1, backgroundColor: sky }} />
            ) : null}
            <View style={{ position: 'absolute', left: 0, width: 6, height: 6, borderRadius: 3, backgroundColor: sky }} />
            <View style={{ position: 'absolute', right: 0, width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: sky }} />
            <View style={{ position: 'absolute', left: (p != null ? `${p * 100}%` : '50%') as `${number}%`, marginLeft: -8 }}>
              <Ionicons name="airplane" size={16} color={sky} />
            </View>
          </View>
        </View>

        <View style={{ minWidth: 64, alignItems: 'flex-end' }}>
          <Text style={{ color: ink, fontSize: big, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {arrTime ? `${est}${arrTime}` : '--:--'}
            {arrDay ? <Text style={{ color: sky, fontSize: 12, fontWeight: '900' }}> {arrDay}</Text> : null}
          </Text>
          <Text style={{ color: sky, fontSize: 13, fontWeight: '900', letterSpacing: 1 }}>{toCode || '???'}</Text>
        </View>
      </View>

      {lt.departLocal ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: compact ? 6 : 8 }}>
          {homeLand ? chip('home', `Lands ${homeLand} ${lt.homeName}`, ink) : null}
          {diff ? chip('time-outline', diff) : null}
          {p != null ? chip('airplane', `${Math.round(p * 100)}% there`, sky) : null}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', marginTop: 8 }}>{chip('add-circle', 'Tap to add the departure time', sky)}</View>
      )}
      {live ? (
        <Text style={{ color: '#10B981', fontSize: 11.5, fontWeight: '800', marginTop: 6 }} numberOfLines={2}>
          {live}
        </Text>
      ) : null}
    </Pressable>
  );
}
