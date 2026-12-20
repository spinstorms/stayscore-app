import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useReduceMotion } from '../lib/reduceMotion';

/**
 * The app's shared motion (Oliver 20 Dec: "nice animations and bounce everywhere, every page, iOS and Android").
 * Bounce: a card or row dips a little when you press it and springs back when you let go, like Apple's own lists.
 * Rise: cards float up into place one after another when a page opens.
 * Both stay still when the phone's Reduce Motion (iOS) or Remove animations (Android) setting is on.
 */

const PRESS = { damping: 16, stiffness: 420, mass: 0.6 };
const RELEASE = { damping: 11, stiffness: 260, mass: 0.7 };

export function PressableBounce({ scaleTo = 0.965, wrapStyle, onPressIn, onPressOut, ...rest }: PressableProps & {
  /** how far it dips while pressed (0.965 cards, 0.94 small buttons) */
  scaleTo?: number;
  /** layout for the moving wrapper (flex, margins), when the card sits in a row */
  wrapStyle?: StyleProp<ViewStyle>;
}) {
  const still = useReduceMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={[wrapStyle, anim]}>
      <Pressable
        {...rest}
        onPressIn={(e) => {
          if (!still) s.value = withSpring(scaleTo, PRESS);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          s.value = withSpring(1, RELEASE);
          onPressOut?.(e);
        }}
      />
    </Animated.View>
  );
}

/** the entrance for the i-th card on a page: a short rise with a soft spring, staggered; only the first few animate */
export function riseIn(i: number) {
  return FadeInDown.springify()
    .damping(18)
    .stiffness(170)
    .mass(0.8)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 18 }] })
    .delay(Math.min(i, 7) * 45)
    .reduceMotion(ReduceMotion.System);
}

/** wraps a card so it rises into place when the page opens; items past the first eight just appear (long lists) */
export function Rise({ i = 0, style, children }: { i?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  if (i > 7) return <Animated.View style={style}>{children}</Animated.View>;
  return (
    <Animated.View entering={riseIn(i)} style={style}>
      {children}
    </Animated.View>
  );
}
