import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import type { LegTimes } from '../lib/homeTime';
import { liveFlightLine, useLiveFlight } from '../lib/flightStatus';

const CORAL = '#E8501A';
const APRICOT = '#FF8B5E';
const PEACH = '#FFB38F';
const SAND = '#C9BFB3';
const CARD = '#171310';

/** Dotted arc (drawn with dots, no SVG) from departure to landing, flown part in coral, the plane on it. */
function FlightArc({ progress, height = 36 }: { progress: number | null; height?: number }) {
  const [w, setW] = useState(0);
  const p = progress ?? 0.5;
  const N = Math.max(12, Math.round(w / 9));
  const pt = (t: number) => {
    const sx = 4, sy = height - 4, ex = w - 4, ey = height - 4, cx = w / 2, cy = -height * 0.45;
    return {
      x: (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex,
      y: (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey,
    };
  };
  const here = pt(p);
  const ahead = pt(Math.min(1, p + 0.02));
  const behind = pt(Math.max(0, p - 0.02));
  const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none">
      {w > 0
        ? Array.from({ length: N + 1 }, (_, i) => {
            const t = i / N;
            const { x, y } = pt(t);
            const flown = progress != null && t <= p;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: x - (flown ? 2 : 1.5),
                  top: y - (flown ? 2 : 1.5),
                  width: flown ? 4 : 3,
                  height: flown ? 4 : 3,
                  borderRadius: 2,
                  backgroundColor: flown ? CORAL : 'rgba(255,255,255,0.32)',
                }}
              />
            );
          })
        : null}
      {w > 0 ? (
        <>
          <View style={{ position: 'absolute', left: 0, top: height - 8, width: 8, height: 8, borderRadius: 4, backgroundColor: APRICOT }} />
          <View style={{ position: 'absolute', right: 0, top: height - 8, width: 8, height: 8, borderRadius: 4, borderWidth: 2, borderColor: '#FFFFFF' }} />
          <View
            style={{
              position: 'absolute',
              left: here.x - 12,
              top: here.y - 12,
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: CORAL,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: CORAL,
              shadowOpacity: 0.7,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 0 },
              elevation: 4,
            }}
          >
            {/* the airplane icon points right; tilt it along the arc */}
            <Ionicons name="airplane" size={13} color="#FFFFFF" style={{ transform: [{ rotate: `${angle}deg` }] }} />
          </View>
        </>
      ) : null}
    </View>
  );
}

/**
 * A flight at a glance, in the same style as the Lock Screen Live Activity: big airport codes with their times
 * and cities, a dotted arc with the plane on it (moving while in the air), the flight length, then the landing
 * time at home and the time difference. Used in the trip planner and the "Next flight" card on the trip map.
 */
export default function FlightPassCard({
  lt,
  carrier,
  date,
  fromCode,
  toCode,
  progress,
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
  isDark?: boolean;
  onPress?: () => void;
  compact?: boolean;
  /** the flight number and date are already shown above (the map's "Next flight" card) */
  hideHeader?: boolean;
}) {
  const live = liveFlightLine(useLiveFlight(carrier, date, lt.depart));
  const est = lt.estimated ? '≈' : '';
  const [arrTime, arrDay] = (lt.arriveLocal || '').split(' ');
  const when = date
    ? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    : null;
  const homeLand = lt.arriveHome && lt.arriveHome !== lt.arriveLocal ? `${est}${lt.arriveHome.replace(/\s*[+-]\d+d$/, '')}` : null;
  const diff =
    lt.diffLabel && lt.arrivePlace && lt.arrivePlace !== lt.homeName
      ? lt.diffLabel === 'same time'
        ? `Same time as ${lt.homeName}`
        : `${lt.arrivePlace} ${lt.diffLabel}`
      : null;
  const p = typeof progress === 'number' ? Math.min(Math.max(progress, 0), 1) : null;
  const status = p != null ? (p >= 1 ? 'Landed' : 'In the air') : lt.depart && lt.depart.getTime() < Date.now() ? 'Flown' : 'Scheduled';
  const statusColor = p != null && p < 1 ? '#10B981' : CORAL;
  const code = compact ? 26 : 30;

  const chip = (icon: keyof typeof Ionicons.glyphMap, text: string, color = SAND) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
      <Ionicons name={icon} size={11} color={color} />
      <Text style={{ color, fontSize: 11.5, fontWeight: '800' }} numberOfLines={1}>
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
      style={{ backgroundColor: CARD, borderRadius: Platform.OS === 'android' ? 24 : 20, padding: compact ? 12 : 14 }}
    >
      {hideHeader ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <Ionicons name="airplane" size={12} color={APRICOT} />
          <Text style={{ color: APRICOT, fontSize: 11, fontWeight: '900', letterSpacing: 0.8, flex: 1 }} numberOfLines={1}>
            {[carrier?.toUpperCase(), when?.toUpperCase()].filter(Boolean).join('  ·  ')}
          </Text>
          <View style={{ backgroundColor: statusColor, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 }}>{status.toUpperCase()}</Text>
          </View>
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ minWidth: 70 }}>
          <Text style={{ color: '#FFFFFF', fontSize: code, fontWeight: '900', letterSpacing: 0.5 }}>{fromCode || '???'}</Text>
          <Text style={{ color: PEACH, fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{lt.departLocal || '--:--'}</Text>
          {lt.departPlace ? (
            <Text style={{ color: SAND, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
              {lt.departPlace}
            </Text>
          ) : null}
        </View>

        <View style={{ flex: 1 }}>
          <Text style={{ color: SAND, fontSize: 11, fontWeight: '800', textAlign: 'center', marginBottom: 2 }} numberOfLines={1}>
            {lt.durationLabel || ' '}
          </Text>
          <FlightArc progress={p} height={compact ? 30 : 36} />
        </View>

        <View style={{ minWidth: 70, alignItems: 'flex-end' }}>
          <Text style={{ color: '#FFFFFF', fontSize: code, fontWeight: '900', letterSpacing: 0.5 }}>{toCode || '???'}</Text>
          <Text style={{ color: PEACH, fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
            {arrTime ? `${est}${arrTime}` : '--:--'}
            {arrDay ? <Text style={{ color: '#7CC4FF', fontSize: 11, fontWeight: '900' }}> {arrDay === '+1d' ? 'next day' : arrDay}</Text> : null}
          </Text>
          {lt.arrivePlace ? (
            <Text style={{ color: SAND, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
              {lt.arrivePlace}
            </Text>
          ) : null}
        </View>
      </View>

      {lt.departLocal ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: compact ? 8 : 10 }}>
          {homeLand ? chip('home', `Lands ${homeLand} ${lt.homeName}`, '#FFFFFF') : null}
          {diff ? chip('time-outline', diff) : null}
          {p != null ? chip('airplane', `${Math.round(p * 100)}% there`, APRICOT) : null}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', marginTop: 8 }}>{chip('add-circle', 'Tap to add the departure time', APRICOT)}</View>
      )}
      {live ? (
        <Text style={{ color: '#34D399', fontSize: 11.5, fontWeight: '800', marginTop: 6 }} numberOfLines={2}>
          {live}
        </Text>
      ) : null}
    </Pressable>
  );
}
