import React, { useMemo, useRef } from 'react';
import { PanResponder, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { lightImpact } from '../lib/haptics';
import { useReduceMotion } from '../lib/reduceMotion';

const OUT = Easing.bezier(0.23, 1, 0.32, 1);

/**
 * Push something off the screen with a finger to close it (Oliver, 27 Dec 2026: "rather than a clear button maybe they
 * could be swipable away"): sideways for the search, down for a sheet. A short flick is enough; let go early and it
 * springs back. There is always a button for the same thing too, for people who cannot swipe.
 */
export function useSwipeAway(onGone: () => void, axis: 'x' | 'y' = 'x') {
  const { width, height } = useWindowDimensions();
  const still = useReduceMotion();
  const at = useSharedValue(0);
  const size = axis === 'x' ? width : height;
  const now = useRef({ onGone, size, still });
  now.current = { onGone, size, still };
  const handlers = useMemo(() => {
    const along = (g: { dx: number; dy: number }) => (axis === 'x' ? g.dx : g.dy);
    const across = (g: { dx: number; dy: number }) => (axis === 'x' ? g.dy : g.dx);
    const back = () => at.set(withSpring(0, { duration: 400, dampingRatio: 0.8 }));
    const meant = (g: { dx: number; dy: number }) => Math.abs(along(g)) > 14 && Math.abs(along(g)) > Math.abs(across(g)) * 1.8 && (axis === 'x' || g.dy > 0);
    // the finger is clearly swiping, so the page under it may not take over for a scroll any more
    let held = false;
    return PanResponder.create({
      // a finger that lands between the buttons (on the photo or the words) counts too: with nothing under it that takes
      // a touch, the phone never asks again once it moves
      onStartShouldSetPanResponder: () => {
        held = false;
        return true;
      },
      onMoveShouldSetPanResponder: (_e, g) => (held = meant(g)),
      onPanResponderTerminationRequest: () => !held,
      onPanResponderMove: (_e, g) => {
        if (!held) held = meant(g);
        if (held) at.set(axis === 'x' ? g.dx : Math.max(0, g.dy));
      },
      onPanResponderRelease: (_e, g) => {
        if (!held) return;
        held = false;
        const d = along(g);
        const v = axis === 'x' ? g.vx : g.vy;
        const far = Math.abs(d) > Math.min(140, now.current.size * 0.28);
        const flick = Math.abs(v) > 0.5 && Math.abs(d) > 24 && v * d > 0;
        if (!(far || flick) || (axis === 'y' && d < 0)) {
          back();
          return;
        }
        lightImpact();
        if (now.current.still) {
          now.current.onGone();
          at.set(0);
          return;
        }
        at.set(withTiming(Math.sign(d) * now.current.size, { duration: 260, easing: OUT }));
        setTimeout(() => {
          now.current.onGone();
          // still there afterwards (a sheet that is only hidden): back in its place for the next time
          setTimeout(() => at.set(0), 80);
        }, 200);
      },
      onPanResponderTerminate: () => {
        held = false;
        back();
      },
    }).panHandlers;
  }, [at, axis]);
  const style = useAnimatedStyle(() =>
    axis === 'x'
      ? { opacity: 1 - Math.min(1, Math.abs(at.get()) / Math.max(1, size)) * 0.8, transform: [{ translateX: at.get() }] }
      : { opacity: 1, transform: [{ translateY: at.get() }] }
  );
  return { handlers, style };
}

export function SwipeAway({ onGone, style, children }: { onGone: () => void; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const swipe = useSwipeAway(onGone);
  return (
    <Animated.View {...swipe.handlers} style={[style, swipe.style]}>
      {children}
    </Animated.View>
  );
}
