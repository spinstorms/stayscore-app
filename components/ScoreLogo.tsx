import React from 'react';
import { Image, View } from 'react-native';
import type { LogoTier } from '../lib/scoreLogo';

/** Our logo beside a StayOdds score. Which colour it wears, and why: lib/scoreLogo.ts */
const ART = {
  plain: require('../assets/images/stayodds-logo-white.png'),
  gold: require('../assets/images/stayodds-logo-gold.png'),
  ours: require('../assets/images/stayodds-logo-ours.png'),
  goldOurs: require('../assets/images/stayodds-logo-gold.png'),
};

export function ScoreLogo({ tier, size, specialOnly }: { tier: LogoTier; size: number; /** on a small card: only when it says something */ specialOnly?: boolean }) {
  if (specialOnly && tier === 'plain') return null;
  const ring = tier === 'goldOurs' ? Math.max(2, Math.round(size * 0.09)) : 0;
  const inner = size - ring * 2;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.25, borderWidth: ring, borderColor: '#E8501A', overflow: 'hidden' }} accessible={false}>
      <Image source={ART[tier]} style={{ width: inner, height: inner }} resizeMode="cover" accessible={false} />
    </View>
  );
}
