import React from 'react';
import { Text, View } from 'react-native';
import type { LegTimes } from '../lib/homeTime';
import { liveFlightLine, useLiveFlight } from '../lib/flightStatus';

type Colors = { ink: string; sub: string; accent: string; bg: string; border: string };

function aheadText(diff: string | undefined, place: string | undefined, home: string): string | null {
  if (!diff || !place || place === home) return null;
  if (diff === 'same time') return `${place} is the same time as ${home}`;
  const ahead = diff.startsWith('+');
  return `${place} is ${diff.replace(/^[+−-]/, '')} ${ahead ? 'ahead of' : 'behind'} ${home}`;
}

/**
 * The flight at a glance: departure and landing in each airport's own time, the flight length in the middle,
 * then the same moments in home time and the time difference, so nobody has to work it out.
 */
export default function FlightTimesStrip({
  lt,
  fromCode,
  toCode,
  colors,
  compact,
  flight,
  date,
}: {
  lt: LegTimes;
  fromCode?: string;
  toCode?: string;
  colors: Colors;
  compact?: boolean;
  /** flight number + departure date: on the day, adds gate, terminal and delay from the free live check */
  flight?: string;
  date?: string;
}) {
  const live = liveFlightLine(useLiveFlight(flight, date, lt.depart));
  // with only the airports known, still show the route and the time difference (times appear once entered)
  if (!lt.departLocal && !lt.arriveLocal && !lt.arrivePlace) return null;
  const big = compact ? 17 : 22;
  const homeDep = lt.departHome ?? (lt.departDiffLabel === 'same time' ? lt.departLocal : undefined);
  const homeArr = lt.arriveHome ?? (lt.diffLabel === 'same time' ? lt.arriveLocal : undefined);
  const [arrTime, arrDay] = (lt.arriveLocal || '').split(' ');
  const showHome =
    (homeDep && homeDep !== lt.departLocal) || (homeArr && homeArr !== lt.arriveLocal) || lt.diffLabel !== 'same time';
  const diffLine = aheadText(lt.diffLabel, lt.arrivePlace, lt.homeName);
  const end = (code: string | undefined, place: string | undefined) =>
    [code, place && place !== code ? place : null].filter(Boolean).join(' · ');
  return (
    <View
      style={{
        marginTop: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.bg,
        paddingVertical: compact ? 7 : 10,
        paddingHorizontal: 10,
        gap: 6,
      }}
      accessible
      accessibilityLabel={[
        lt.departLocal ? `Departs ${lt.departLocal} ${lt.departPlace || ''}` : '',
        lt.durationLabel ? `flight ${lt.durationLabel}` : '',
        lt.arriveLocal ? `lands ${lt.arriveLocal} ${lt.arrivePlace || ''} local time` : '',
        homeArr ? `${homeArr} in ${lt.homeName}` : '',
        diffLine || '',
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ minWidth: 70 }}>
          <Text style={{ color: colors.ink, fontSize: big, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {lt.departLocal || '--:--'}
          </Text>
          <Text style={{ color: colors.sub, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
            {end(fromCode, lt.departPlace) || 'Departs'}
          </Text>
        </View>
        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 6 }}>
          <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '900' }}>
            ✈ {lt.durationLabel || 'add duration'}
          </Text>
          <View style={{ height: 2, alignSelf: 'stretch', backgroundColor: colors.accent, opacity: 0.35, borderRadius: 1, marginTop: 3 }} />
          <Text style={{ color: colors.sub, fontSize: 10, marginTop: 2 }}>local times</Text>
        </View>
        <View style={{ minWidth: 70, alignItems: 'flex-end' }}>
          <Text style={{ color: colors.ink, fontSize: big, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {arrTime ? `${lt.estimated ? '≈' : ''}${arrTime}` : '--:--'}
            {arrDay ? <Text style={{ fontSize: 11, color: colors.accent }}> {arrDay}</Text> : null}
          </Text>
          <Text style={{ color: colors.sub, fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
            {end(toCode, lt.arrivePlace) || 'Lands'}
          </Text>
        </View>
      </View>
      {showHome && (homeDep || homeArr || diffLine) ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 5, gap: 2 }}>
          {homeDep || homeArr ? (
            <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '700' }}>
              🏠 In {lt.homeName}: {[homeDep ? `leaves ${homeDep}` : null, homeArr ? `lands ${lt.estimated ? '≈' : ''}${homeArr}` : null].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
          {diffLine ? <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '800' }}>🕒 {diffLine}</Text> : null}
        </View>
      ) : diffLine ? (
        <Text style={{ color: colors.sub, fontSize: 11.5, fontWeight: '700' }}>🕒 {diffLine}</Text>
      ) : null}
      {live ? <Text style={{ color: '#059669', fontSize: 12, fontWeight: '800' }}>🟢 {live}</Text> : null}
    </View>
  );
}

/** One green "Live: Gate 12 · on time" line for a flight, shown only on the day before take-off. */
export function LiveFlightText({ flight, date, depart, fontSize = 11.5 }: { flight?: string; date?: string; depart?: Date; fontSize?: number }) {
  const live = liveFlightLine(useLiveFlight(flight, date, depart));
  return live ? <Text style={{ color: '#059669', fontSize, fontWeight: '800' }} numberOfLines={2}>🟢 {live}</Text> : null;
}
