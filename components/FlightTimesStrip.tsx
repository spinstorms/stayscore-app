import React from 'react';
import { Text, View } from 'react-native';
import type { LegTimes } from '../lib/homeTime';
import { liveFlightLine, useLiveFlight } from '../lib/flightStatus';
import { useThemeColors } from '../lib/theme';
import FlightPassCard from './FlightPassCard';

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
  const { isDark } = useThemeColors();
  // with only the airports known, still show the route and the time difference (times appear once entered)
  if (!lt.departLocal && !lt.arriveLocal && !lt.arrivePlace) return null;
  return (
    <View
      style={{
        marginTop: 6,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.bg,
        paddingVertical: compact ? 9 : 12,
        paddingHorizontal: 12,
      }}
    >
      <FlightPassCard lt={lt} carrier={flight} date={date} fromCode={fromCode} toCode={toCode} isDark={isDark} compact={compact} />
    </View>
  );
}

/** One green "Live: Gate 12 · on time" line for a flight, shown only on the day before take-off. */
export function LiveFlightText({ flight, date, depart, fontSize = 11.5 }: { flight?: string; date?: string; depart?: Date; fontSize?: number }) {
  const live = liveFlightLine(useLiveFlight(flight, date, depart));
  return live ? <Text style={{ color: '#059669', fontSize, fontWeight: '800' }} numberOfLines={2}>🟢 {live}</Text> : null;
}
