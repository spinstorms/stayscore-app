import React, { useEffect } from 'react';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '../../lib/reduceMotion';
import { Ionicons } from '../../lib/SystemIcon';
import type { SkyName } from './dayLook';

/** a big weather picture that pops in, then (`drift`) moves very slightly: a sun turns, a cloud sways. Still with reduced motion. */
export function LiveIcon({ name, size, color, drift }: { name: SkyName; size: number; color: string; drift?: boolean }) {
  const calm = useReduceMotion();
  const pop = useSharedValue(calm ? 1 : 0.6);
  const go = useSharedValue(0);
  const sun = name === 'sunny';
  useEffect(() => {
    if (calm) { pop.set(1); go.set(0); return; }
    pop.set(withSpring(1, { duration: 520, dampingRatio: 0.55 }));
    if (!drift) return;
    go.set(0);
    go.set(sun ? withRepeat(withTiming(1, { duration: 24000, easing: Easing.linear }), -1) : withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [calm, drift, sun, pop, go]);
  const move = useAnimatedStyle(() => ({ transform: sun ? [{ scale: pop.get() }, { rotate: `${go.get() * 360}deg` }] : [{ scale: pop.get() }, { translateX: (go.get() - 0.5) * (drift ? 5 : 0) }] }));
  return <Animated.View style={move}><Ionicons name={name} size={size} color={color} /></Animated.View>;
}
