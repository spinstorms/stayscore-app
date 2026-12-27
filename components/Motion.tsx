import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, type Insets, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '../lib/reduceMotion';

/**
 * The app's shared motion (Oliver 20 Dec: "nice animations and bounce everywhere, every page, iOS and Android").
 * Bounce: a card or row dips a little when you press it and springs back when you let go, like Apple's own lists.
 * Rise: cards float up into place one after another when a page opens.
 * Both stay still when the phone's Reduce Motion (iOS) or Remove animations (Android) setting is on.
 */

// a firm dip, then a springy overshoot on release (Oliver 20 Dec: "more like an animation")
const PRESS = { damping: 18, stiffness: 500, mass: 0.6 };
const RELEASE = { damping: 7, stiffness: 220, mass: 0.7 };

export function PressableBounce({ scaleTo = 0.95, wrapStyle, onPressIn, onPressOut, ...rest }: PressableProps & {
  /** how far it dips while pressed (0.965 cards, 0.94 small buttons) */
  scaleTo?: number;
  /** layout for the moving wrapper (flex, margins), when the card sits in a row */
  wrapStyle?: StyleProp<ViewStyle>;
}) {
  const still = useReduceMotion();
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  // Android: every button answers a touch at least 48 x 48 dp (Google's core quality Touch_Target_Size and Material 3),
  // however small it is drawn; the extra is invisible (Material 3 audit 21 Dec: chips and icon buttons were 25 to 36 dp)
  const [slop, setSlop] = useState<Insets | undefined>(undefined);
  const autoSlop = Platform.OS === 'android' && rest.hitSlop == null;
  return (
    <Animated.View style={[wrapStyle, anim]}>
      <Pressable
        {...rest}
        hitSlop={autoSlop ? slop : rest.hitSlop}
        onLayout={(e) => {
          rest.onLayout?.(e);
          if (!autoSlop) return;
          const { width, height } = e.nativeEvent.layout;
          const v = Math.max(0, Math.ceil((48 - height) / 2));
          const h = Math.max(0, Math.ceil((48 - width) / 2));
          if (v || h) setSlop((o) => (o && o.top === v && o.left === h ? o : { top: v, bottom: v, left: h, right: h }));
        }}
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
// Android (Oliver 21 Dec: "some are not exactly that smooth"): a bouncy spring on eight cards at once, while the list is
// still being built, dropped frames there. Android gets a calm eased glide instead, a shorter rise and tighter stagger.
const ANDROID = Platform.OS === 'android';
const SETTLE = Easing.bezier(0.16, 1, 0.3, 1);

export function riseIn(i: number) {
  if (ANDROID) {
    // Oliver 21 Dec (2): the calm 24 dp glide read as "just popping up". A longer, clearly visible rise with a soft
    // ease-out (fast start, long settle), still timing rather than a spring so it stays smooth while the list builds
    return FadeInDown.duration(520)
      .easing(Easing.bezier(0.16, 1, 0.3, 1))
      .withInitialValues({ opacity: 0, transform: [{ translateY: 56 }] })
      .delay(70 + Math.min(i, 6) * 75)
      .reduceMotion(ReduceMotion.System);
  }
  return FadeInDown.springify()
    .damping(13)
    .stiffness(120)
    .mass(0.9)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 44 }] })
    .delay(80 + Math.min(i, 7) * 70)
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

/**
 * Every page: its content floats up and settles with a soft spring as it opens, and again each time you come back to a
 * tab (Oliver 20 Dec: "every page has a nice animation", Android looked still). Used as the navigators' screenLayout,
 * so new pages get it too.
 */
export function ScreenEnter({ navigation, replayOnFocus = false, children }: { navigation?: { isFocused?: () => boolean; addListener: (e: 'focus', cb: () => void) => () => void }; replayOnFocus?: boolean; children: React.ReactNode }) {
  const still = useReduceMotion();
  const y = useSharedValue(still ? 0 : ANDROID ? 48 : 34);
  const o = useSharedValue(still ? 1 : ANDROID ? 0 : 0.35);
  const sc = useSharedValue(still || ANDROID ? 1 : 0.97);
  // a tab made in the background has not been seen yet, so its first opening plays too (Oliver, 27 Dec 2026: "I'm not
  // really sure there's much animations": the entrance had played while the tab was hidden)
  const first = useRef(navigation?.isFocused?.() ?? true);
  const stillRef = useRef(still);
  stillRef.current = still;
  const play = () => {
    if (stillRef.current) {
      y.value = 0;
      o.value = 1;
      sc.value = 1;
      return;
    }
    if (ANDROID) {
      // no whole-page scale on Android: scaling a page with a map and photos redraws all of it every frame (choppy);
      // a short eased glide and fade, started a frame late so it doesn't fight the page being built
      y.value = 48;
      o.value = 0;
      sc.value = 1;
      y.value = withDelay(32, withTiming(0, { duration: 480, easing: Easing.bezier(0.16, 1, 0.3, 1) }));
      o.value = withDelay(32, withTiming(1, { duration: 300, easing: Easing.out(Easing.quad) }));
      return;
    }
    y.value = 34;
    o.value = 0.35;
    sc.value = 0.97;
    y.value = withSpring(0, { damping: 15, stiffness: 140, mass: 0.9 });
    sc.value = withSpring(1, { damping: 15, stiffness: 140, mass: 0.9 });
    o.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
  };
  useEffect(() => {
    play();
    if (!replayOnFocus || !navigation) return;
    return navigation.addListener('focus', () => {
      if (first.current) {
        first.current = false;
        return;
      }
      play();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const anim = useAnimatedStyle(() => (ANDROID ? { flex: 1, opacity: o.value, transform: [{ translateY: y.value }] } : { flex: 1, opacity: o.value, transform: [{ translateY: y.value }, { scale: sc.value }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

// which card of the page this is: cards that open together follow one another, a moment's pause starts again from the first
let turnAt = 0;
let turnNo = 0;
const nextTurn = () => {
  const now = Date.now();
  turnNo = now - turnAt > 120 ? 0 : turnNo + 1;
  turnAt = now;
  return Math.min(turnNo, 6);
};

/**
 * A photo card's opening: the card floats up into place, one after another, while its photo settles from slightly closer.
 * It waits until the page is on the screen, so a tab made in the background still opens with it. `card` goes on the card,
 * `photo` on a layer round the picture.
 */
export function useCardOpening(seen: boolean, calm = false) {
  const still = useReduceMotion();
  const p = useSharedValue(calm ? 1 : 0);
  const zoom = useSharedValue(calm ? 1 : 0);
  const done = useRef(calm);
  useEffect(() => {
    if (!seen || done.current) return;
    done.current = true;
    if (still) {
      p.set(withTiming(1, { duration: 150, reduceMotion: ReduceMotion.Never }));
      zoom.set(1);
      return;
    }
    const wait = 40 + nextTurn() * 65;
    p.set(withDelay(wait, ANDROID ? withTiming(1, { duration: 480, easing: SETTLE }) : withSpring(1, { damping: 15, stiffness: 130, mass: 0.9 })));
    zoom.set(withDelay(wait, withTiming(1, { duration: 1100, easing: SETTLE })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);
  const card = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.get() * 1.6),
    transform: [{ translateY: still ? 0 : (1 - p.get()) * 46 }],
  }));
  const photo = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1.12 - 0.12 * zoom.get() }] }));
  return { card, photo };
}

/** the coloured part of a bar, which grows out to its length when it appears */
export function GrowFill({ style, i = 0, from = 'left' }: { style?: StyleProp<ViewStyle>; i?: number; from?: 'left' | 'right' | 'bottom' }) {
  const still = useReduceMotion();
  const g = useSharedValue(0);
  useEffect(() => {
    g.set(still ? 1 : withDelay(120 + Math.min(i, 8) * 45, withTiming(1, { duration: 620, easing: SETTLE })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const anim = useAnimatedStyle(() => ({ transform: from === 'bottom' ? [{ scaleY: g.get() }] : [{ scaleX: g.get() }] }));
  return <Animated.View style={[style, { transformOrigin: from }, anim]} />;
}
