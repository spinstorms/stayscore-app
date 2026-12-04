import React, { memo, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';

/**
 * A smooth dark fade over a photo, with no gradient library: many thin bands whose darkness follows the given
 * stops. Every band edge sits exactly on a screen pixel (measured height, PixelRatio), so neighbouring bands
 * never overlap or leave a gap: that overlap/gap at fractional pixels is what drew faint lines across photos.
 * stops: [position 0..1 from the top, darkness 0..1]
 */
export const SmoothShade = memo(function SmoothShade({
  stops,
  color = '12,10,8',
  bands = 48,
}: {
  stops: [number, number][];
  color?: string;
  bands?: number;
}) {
  const [h, setH] = useState(0);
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
  const scale = PixelRatio.get() || 1;
  const px = Math.round(h * scale);
  const n = Math.max(1, Math.min(bands, Math.floor(px / 2)));
  const edges = Array.from({ length: n + 1 }, (_, i) => Math.round((px * i) / n));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {px > 0
        ? edges.slice(0, -1).map((top, i) => {
            const o = at((i + 0.5) / n);
            if (o <= 0.004) return null;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: top / scale,
                  height: (edges[i + 1] - top) / scale,
                  backgroundColor: `rgba(${color},${o.toFixed(3)})`,
                }}
              />
            );
          })
        : null}
    </View>
  );
});
