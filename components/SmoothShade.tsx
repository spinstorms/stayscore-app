import React, { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FADE_TOP = require('../assets/images/shade/fade-top.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FADE_BOTTOM = require('../assets/images/shade/fade-bottom.png');

/**
 * A soft dark fade behind text on a photo. Drawn from two tiny gradient images stretched by the GPU, so it is
 * perfectly smooth: no bands, no lines (the earlier band-built version left faint lines on Android).
 * Kept light (80% of the requested darkness) so photos look as they are.
 * stops: [position 0..1 from the top, darkness 0..1]; read as a fade from the top and a fade into the bottom.
 */
export const SmoothShade = memo(function SmoothShade({ stops }: { stops: [number, number][]; color?: string; bands?: number }) {
  const K = 0.8;
  const vals = stops.map((s) => s[1]);
  const min = Math.min(...vals);
  const minIdx = vals.indexOf(min);
  const lastMinIdx = vals.lastIndexOf(min);
  const topDark = (vals[0] - min) * K;
  const bottomDark = (vals[vals.length - 1] - min) * K;
  const topEnd = stops[minIdx][0];
  const bottomStart = stops[lastMinIdx][0];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {min > 0.01 ? <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(12,10,8,${(min * K).toFixed(3)})` }]} /> : null}
      {topDark > 0.01 && topEnd > 0 ? (
        <Image source={FADE_TOP} resizeMode="stretch" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: `${topEnd * 100}%`, width: '100%', opacity: topDark }} />
      ) : null}
      {bottomDark > 0.01 && bottomStart < 1 ? (
        <Image
          source={FADE_BOTTOM}
          resizeMode="stretch"
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(1 - bottomStart) * 100}%`, width: '100%', opacity: bottomDark }}
        />
      ) : null}
    </View>
  );
});
