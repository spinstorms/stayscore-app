import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { boundsOf } from '../lib/roadTrip';
import { Text } from '../lib/TText';
import type { CompareMapProps } from './CompareMap.types';

/** Web: no native map, so the hotels and places sit on a plain card in their real positions. */
export default function CompareMap({ hotels, places, fit, isDark }: CompareMapProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const b = boundsOf(fit);
  const k = Math.cos((((b.minLat + b.maxLat) / 2) * Math.PI) / 180);
  const s = Math.min((size.w - 140) / Math.max(0.002, (b.maxLng - b.minLng) * k), (size.h - 90) / Math.max(0.002, b.maxLat - b.minLat));
  const at = (p: { lat: number; lng: number }) => ({ left: 70 + (p.lng - b.minLng) * k * s, top: 45 + (b.maxLat - p.lat) * s });
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#12333B' : '#E6F2F2' }]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w ? [...places.map((p) => ({ ...p, color: p.bg })), ...hotels.map((h) => ({ ...h, ink: '#FFFFFF' }))].map((p) => (
        <Text key={p.id} numberOfLines={1} style={[styles.tag, at(p), { backgroundColor: p.color, color: p.ink }]}>{p.name}</Text>
      )) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { position: 'absolute', maxWidth: 140, color: '#FFFFFF', fontWeight: '800', fontSize: 12, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9, overflow: 'hidden' },
});
