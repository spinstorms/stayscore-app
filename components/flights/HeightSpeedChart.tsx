import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../lib/TText';
import { t } from '../../lib/i18n';
import { ltrClock, chartColumns, nearestColumn, type Heard } from '../../lib/flightChart';
import { planeFast, planeHigh } from '../../lib/planeWords';

type Pal = { INK: string; SUB: string; LINE: string; TILE: string };

/**
 * The plane's height and speed all the way so far (Oliver, 29 Dec 2026, with Flightradar24's chart: "Can we do that for those
 * flights which have ADS-B?"). Two pictures on one line of time, never two scales on one picture. Slide a finger along to read
 * any moment. Where nobody heard the plane (out at sea) there is a gap, never a made-up line.
 */
export default function HeightSpeedChart({ profile, p, tall }: { profile: Heard[]; p: Pal; tall?: boolean }) {
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const cols = useMemo(() => chartColumns(profile, width), [profile, width]);
  if (profile.length < 8) return null;
  const last = profile[profile.length - 1];
  const picked = at == null ? null : nearestColumn(cols, at);
  const shown = picked ? picked.heard : last;
  const topH = Math.max(1, ...profile.map((x) => x[1])), topS = Math.max(1, ...profile.map((x) => x[2]));
  const high = tall ? 92 : 64;
  // light words mean a dark card
  const dark = parseInt(p.INK.replace('#', '').slice(0, 2), 16) > 128;
  const color = dark ? '#4FB3B8' : '#0B6E73';
  const small = { fontSize: 13, fontWeight: '600' as const, color: p.SUB };
  const touch = (e: { nativeEvent: { locationX: number } }) => setAt(e.nativeEvent.locationX);

  const picture = (label: string, value: string, top: number, i: 1 | 2) => (
    <View style={{ marginTop: i === 1 ? 0 : 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
        <Text style={{ flexShrink: 1, fontSize: 14, fontWeight: '700', color: p.SUB }}>{label}{i === 1 && !picked ? <Text style={small}>{`   ${t('Highest {h}', { h: planeHigh(topH) })}`}</Text> : null}</Text>
        <Text style={{ fontSize: 20, fontWeight: '900', letterSpacing: -0.4, color: p.INK }}>{value}</Text>
      </View>
      <View pointerEvents="none" style={{ height: high, marginTop: 6, borderBottomWidth: 1, borderBottomColor: p.LINE, direction: 'ltr' }}>
        {cols.map((c, k) => {
          const y = (v: number) => Math.max(2, (v / top) * (high - 3));
          const h = y(c.heard[i]), before = cols[k - 1];
          // steep parts get a longer piece of line, so it never breaks into dots
          const step = before && c.x - before.x <= c.w + 0.5 ? Math.abs(h - y(before.heard[i])) : 0;
          return <View key={c.x} style={{ position: 'absolute', left: c.x, width: c.w, bottom: 0, height: h, backgroundColor: `${color}33`, borderTopWidth: Math.min(h, 3 + step), borderTopColor: color }} />;
        })}
        {picked ? <View style={{ position: 'absolute', left: picked.x + picked.w / 2 - 1, width: 2, top: 0, bottom: 0, backgroundColor: p.INK }} /> : null}
      </View>
    </View>
  );

  return (
    <View
      accessible
      accessibilityLabel={`${t('Height')} ${planeHigh(last[1])}, ${t('Speed')} ${planeFast(last[2])}. ${t('Highest {h}', { h: planeHigh(topH) })}`}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      // the page can still scroll: only a finger moving sideways is kept
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => true}
      onResponderGrant={touch}
      onResponderMove={touch}
      onResponderRelease={() => setAt(null)}
      onResponderTerminate={() => setAt(null)}
    >
      {picture(t('Height'), planeHigh(shown[1]), topH, 1)}
      {picture(t('Speed'), shown[2] ? planeFast(shown[2]) : '', topS, 2)}
      <View style={{ flexDirection: 'row', direction: 'ltr', justifyContent: 'space-between', marginTop: 4 }}>
        <Text style={small}>{ltrClock(profile[0][0])}</Text>
        {picked ? <Text style={[small, { color: p.INK, fontWeight: '800' }]}>{ltrClock(shown[0])}</Text> : null}
        <Text style={small}>{ltrClock(last[0])}</Text>
      </View>
    </View>
  );
}
