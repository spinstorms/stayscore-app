import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * A smooth dark fade over a photo, with no gradient library: many thin bands (64) whose darkness follows the
 * given stops, so the steps are too small to see. (The old 12-band version showed as stripes across photos.)
 * stops: [position 0..1 from the top, darkness 0..1]
 */
export const SmoothShade = memo(function SmoothShade({
  stops,
  color = '12,10,8',
  bands = 64,
}: {
  stops: [number, number][];
  color?: string;
  bands?: number;
}) {
  const at = (p: number) => {
    for (let i = 1; i < stops.length; i++) {
      const [p0, o0] = stops[i - 1];
      const [p1, o1] = stops[i];
      if (p <= p1) {
        const t = p1 === p0 ? 1 : (p - p0) / (p1 - p0);
        const e = t * t * (3 - 2 * t); // smoothstep: no visible kinks between stops
        return o0 + (o1 - o0) * e;
      }
    }
    return stops[stops.length - 1][1];
  };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: bands }, (_, i) => {
        const o = at((i + 0.5) / bands);
        return <View key={i} style={{ flex: 1, backgroundColor: o > 0.004 ? `rgba(${color},${o.toFixed(3)})` : 'transparent' }} />;
      })}
    </View>
  );
});
