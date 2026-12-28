import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * A soft pool of shade behind words on a photo: put it first inside the box that holds the words, and it takes that box's own size,
 * fading out all round it. The rest of the photo keeps its light (Oliver, 28 Dec 2026: "it's a bit hard to read the white text when
 * you have a white picture behind it"). Nothing around it may clip it, except the photo's own edge.
 */
export function WordShade({ dark = 0.5, spread = 80 }: { /** 0 to 1, in the middle */ dark?: number; /** how far past the words it fades, in points */ spread?: number }) {
  const c = (k: number) => `rgba(8,34,48,${(dark * k).toFixed(3)})`;
  const css = `radial-gradient(ellipse closest-side at 50% 50%, ${c(1)} 0%, ${c(0.94)} 40%, ${c(0.68)} 62%, ${c(0.26)} 82%, ${c(0)} 100%)`;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: -spread, bottom: -spread, left: -spread, right: -spread, backgroundImage: css, experimental_backgroundImage: css } as object]} />;
}
