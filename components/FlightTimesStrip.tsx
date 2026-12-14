import type { Hotel } from '../lib/types';
import React from 'react';
import { View } from 'react-native';
import { Text } from '../lib/TText';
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
  stayHotel,
  fromHotel,
  onPress,
}: {
  lt: LegTimes;
  fromCode?: string;
  toCode?: string;
  colors: Colors;
  compact?: boolean;
  /** flight number + departure date: on the day, adds gate, terminal and delay from the free live check */
  flight?: string;
  date?: string;
  /** the hotel this flight takes you to (share card photo) */
  stayHotel?: Hotel | null;
  /** the hotel this flight takes you away from (trip share card on the flight home) */
  fromHotel?: Hotel | null;
  /** the whole card opens the leg's editor (it used to take the tap and do nothing: only the › worked, QA 12 Dec) */
  onPress?: () => void;
}) {
  const { isDark } = useThemeColors();
  // with only the airports known, still show the route and the time difference (times appear once entered)
  if (!lt.departLocal && !lt.arriveLocal && !lt.arrivePlace) return null;
  // the card is its own dark Live-Activity-style panel now, so no extra frame around it
  return (
    <View style={{ marginTop: 8 }}>
      <FlightPassCard lt={lt} carrier={flight} date={date} fromCode={fromCode} toCode={toCode} isDark={isDark} compact={compact} stayHotel={stayHotel} fromHotel={fromHotel} onPress={onPress} />
    </View>
  );
}

/** One green "Live: Gate 12 · on time" line for a flight, shown only on the day before take-off. */
export function LiveFlightText({ flight, date, depart, fontSize = 11.5 }: { flight?: string; date?: string; depart?: Date; fontSize?: number }) {
  const live = liveFlightLine(useLiveFlight(flight, date, depart));
  return live ? <Text style={{ color: '#059669', fontSize, fontWeight: '800' }} numberOfLines={2}>🟢 {live}</Text> : null;
}
