import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { boundsOf } from '../lib/roadTrip';
import type { DirectionsMapProps } from './DirectionsMap.types';

export type { DirectionsMapProps } from './DirectionsMap.types';

/**
 * Web: no native map, so the route is a line of dots on a soft sea-glass card with You and the destination.
 * The phone apps use DirectionsMap.native.tsx.
 */
export default function DirectionsMap({ from, to, line, destName, isDark }: DirectionsMapProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const project = useMemo(() => {
    const pts = line.length ? line : [from, to].filter(Boolean) as { lat: number; lng: number }[];
    if (!pts.length || !size.w) return null;
    const b = boundsOf(pts);
    const kx = Math.cos((((b.minLat + b.maxLat) / 2) * Math.PI) / 180);
    const spanX = Math.max(0.002, (b.maxLng - b.minLng) * kx);
    const spanY = Math.max(0.002, b.maxLat - b.minLat);
    const pad = 44;
    const s = Math.min((size.w - pad * 2) / spanX, (size.h - pad * 2) / spanY);
    const ox = (size.w - spanX * s) / 2;
    const oy = (size.h - spanY * s) / 2;
    return (p: { lat: number; lng: number }) => ({ x: ox + (p.lng - b.minLng) * kx * s, y: oy + (b.maxLat - p.lat) * s });
  }, [line, from, to, size]);
  const dots = useMemo(() => {
    if (!project) return [];
    const step = Math.max(1, Math.floor(line.length / 140));
    return line.filter((_, i) => i % step === 0).map(project);
  }, [line, project]);
  const a = project && from ? project(from) : null;
  const b = project ? project(to) : null;
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#12333B' : '#E6F2F2' }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {dots.map((d, i) => (
        <View key={i} style={{ position: 'absolute', left: d.x - 2.5, top: d.y - 2.5, width: 5, height: 5, borderRadius: 3, backgroundColor: '#E8501A' }} />
      ))}
      {a ? <View style={[styles.you, { left: a.x - 9, top: a.y - 9 }]} /> : null}
      {b ? (
        <View style={[styles.dest, { left: b.x - 60, top: b.y - 34 }]}>
          <Text numberOfLines={1} style={styles.destText}>{destName}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  you: { position: 'absolute', width: 18, height: 18, borderRadius: 9, backgroundColor: '#0A84FF', borderWidth: 3, borderColor: '#FFFFFF' },
  dest: { position: 'absolute', width: 120, alignItems: 'center' },
  destText: { backgroundColor: '#FFFFFF', color: '#1B1A17', fontWeight: '900', fontSize: 13, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, overflow: 'hidden' },
});
