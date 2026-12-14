import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { boundsOf } from '../lib/roadTrip';
import type { RoadTripMapProps } from './RoadTripMap.types';

export type { RoadTripMapProps } from './RoadTripMap.types';

/**
 * Web: no native map here, so the route is drawn as a simple line of dots on a soft sea-glass card with the same
 * Start, night and Finish pins. The phone apps use RoadTripMap.native.tsx.
 */
export default function RoadTripMap({ line, start, finish, nights, isDark, onPressNight }: RoadTripMapProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const project = useMemo(() => {
    const pts = line.length ? line : ([start, finish].filter(Boolean) as { lat: number; lng: number }[]);
    if (!pts.length || !size.w) return null;
    const b = boundsOf(pts);
    const kx = Math.cos((((b.minLat + b.maxLat) / 2) * Math.PI) / 180);
    const spanX = Math.max(0.01, (b.maxLng - b.minLng) * kx);
    const spanY = Math.max(0.01, b.maxLat - b.minLat);
    const pad = 40;
    const s = Math.min((size.w - pad * 2) / spanX, (size.h - pad * 2) / spanY);
    const ox = (size.w - spanX * s) / 2;
    const oy = (size.h - spanY * s) / 2;
    return (p: { lat: number; lng: number }) => ({ x: ox + (p.lng - b.minLng) * kx * s, y: oy + (b.maxLat - p.lat) * s });
  }, [line, start, finish, size]);
  const dots = useMemo(() => {
    if (!project) return [];
    const step = Math.max(1, Math.floor(line.length / 160));
    return line.filter((_, i) => i % step === 0).map(project);
  }, [line, project]);

  const pin = (key: string, p: { lat: number; lng: number }, text: string, bg: string, onPress?: () => void) => {
    if (!project) return null;
    const { x, y } = project(p);
    return (
      <Pressable key={key} onPress={onPress} style={[styles.pin, { left: x, top: y, backgroundColor: bg }]}>
        <Text style={styles.pinText}>{text}</Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#16312F' : '#E6F2F2' }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {dots.map((d, i) => (
        <View key={i} style={[styles.dot, { left: d.x - 2, top: d.y - 2 }]} />
      ))}
      {start ? pin('start', start, 'Start', '#0B7A7A') : null}
      {nights.map((n) => pin(`n${n.n}`, n.at, n.label, '#E8501A', () => onPressNight?.(n.n)))}
      {finish ? pin('finish', finish, 'Finish', '#0B7A7A') : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: '#E8501A' },
  pin: { position: 'absolute', transform: [{ translateX: -18 }, { translateY: -13 }], borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pinText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
});
