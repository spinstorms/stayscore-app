import { useIsFocused, useNavigation, useNavigationContainerRef } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, type Insets, type PressableProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '../lib/reduceMotion';
import { useSplashVisible } from '../lib/splashState';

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
// Android (Oliver, 27 Dec 2026: "the animations on android are a bit fast"): this curve does nearly all its moving in the
// first third, so a longer time alone still looked quick. Android has a gentler start and more time.
// iPhone (Oliver, 28 Dec 2026: "the animations are really fast on the iPhone now ... almost just popping up"): it had stayed at the
// quicker speeds of the 27th. Its springs are softer now, so both phones take the same time.
const SETTLE = Easing.bezier(0.25, 0.75, 0.3, 1);
// how far a card rises: on Android it can be seen from the start, so never further than the gap to the next box
const RISE = Platform.OS === 'android' ? 12 : 46;

export function riseIn(i: number) {
  if (ANDROID) {
    // Oliver 21 Dec (2): the calm 24 dp glide read as "just popping up". A longer, clearly visible rise with a soft
    // ease-out (fast start, long settle), still timing rather than a spring so it stays smooth while the list builds
    return FadeInDown.duration(680)
      .easing(SETTLE)
      .withInitialValues({ opacity: 0, transform: [{ translateY: 56 }] })
      .delay(70 + Math.min(i, 6) * 95)
      .reduceMotion(ReduceMotion.System);
  }
  return FadeInDown.springify()
    .damping(14)
    .stiffness(62)
    .mass(1)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 56 }] })
    .delay(70 + Math.min(i, 7) * 90)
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
export function ScreenEnter({ navigation, replayOnFocus = false, children }: { navigation?: { isFocused?: () => boolean; addListener: (e: 'focus' | 'blur', cb: () => void) => () => void }; replayOnFocus?: boolean; children: React.ReactNode }) {
  const still = useReduceMotion();
  // Android changes tab at once, so a tab page that started from nothing left an empty screen for a moment, cream on most pages
  // and black over the map (Oliver's Pixel, 30 Dec 2026): there the page is always drawn, and only rises
  const solid = ANDROID && replayOnFocus;
  const y = useSharedValue(still ? 0 : ANDROID ? (solid ? 28 : 48) : 52);
  const o = useSharedValue(still || solid ? 1 : 0);
  const sc = useSharedValue(still || ANDROID ? 1 : 0.97);
  // a tab made in the background has not been seen yet, so its first opening plays too (Oliver, 27 Dec 2026: "I'm not
  // really sure there's much animations": the entrance had played while the tab was hidden)
  const first = useRef(navigation?.isFocused?.() ?? true);
  const root = useNavigationContainerRef();
  const stillRef = useRef(still);
  stillRef.current = still;
  // coming back is quicker than the first opening: polish, never a wait (Oliver, 27 Dec 2026)
  const play = (again = false) => {
    if (stillRef.current) {
      y.value = 0;
      o.value = 1;
      sc.value = 1;
      return;
    }
    if (ANDROID) {
      // no whole-page scale on Android: scaling a page with a map and photos redraws all of it every frame (choppy);
      // a short eased glide and fade, started a frame late so it doesn't fight the page being built
      y.value = again || solid ? 28 : 48;
      o.value = solid ? 1 : 0;
      sc.value = 1;
      y.value = withDelay(32, withTiming(0, { duration: again ? 420 : 640, easing: SETTLE }));
      if (!solid) o.value = withDelay(32, withTiming(1, { duration: again ? 260 : 420, easing: Easing.out(Easing.quad) }));
      return;
    }
    const spring = again ? { damping: 17, stiffness: 95, mass: 1 } : { damping: 14, stiffness: 62, mass: 1 };
    y.value = again ? 34 : 52;
    o.value = 0;
    sc.value = again ? 0.985 : 0.97;
    y.value = withSpring(0, spring);
    sc.value = withSpring(1, spring);
    o.value = withTiming(1, { duration: again ? 320 : 460, easing: Easing.out(Easing.cubic) });
  };
  useEffect(() => {
    play();
    if (!replayOnFocus || !navigation) return;
    // coming back from a page on top, this one was in view already as that slid away: fading it in again made it blink
    let under = false;
    let hidden = false;
    let ready: ReturnType<typeof setTimeout> | undefined;
    const offBlur = navigation.addListener('blur', () => {
      under = pageOnTop(root as never) || pageInside(navigation);
      // Android: lowered while out of sight, so the next visit only rises. Lowering it on arrival showed as a small drop first
      if (solid && !under && !stillRef.current) ready = setTimeout(() => { y.value = 28; }, 260);
      // iPhone and iPad: hidden once out of sight. It used to show whole for a moment, vanish and then float in, so half the
      // time the page seemed to just pop up (Oliver's film, 31 Dec 2026)
      if (!ANDROID && !under && !stillRef.current) ready = setTimeout(() => { hidden = true; o.value = 0; y.value = 34; sc.value = 0.985; }, 260);
    });
    const offFocus = navigation.addListener('focus', () => {
      clearTimeout(ready);
      if (first.current) {
        first.current = false;
        return;
      }
      // back before it was hidden: it is in sight already, so it stays
      if (!under && (ANDROID || hidden)) play(true);
      under = false;
      hidden = false;
    });
    return () => {
      clearTimeout(ready);
      offBlur();
      offFocus();
    };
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

/** did this page open another one on top of itself, in its own tab? */
const pageInside = (navigation: unknown): boolean => {
  const st = (navigation as { getState?: () => { type?: string; index?: number } | undefined } | undefined)?.getState?.();
  return st?.type === 'stack' && (st.index ?? 0) > 0;
};

/** is another page lying over the tabs? (then the tab under it is seen again while you swipe back) */
function pageOnTop(root: { getRootState?: () => unknown } | null): boolean {
  type S = { index?: number; routes?: { name: string; state?: S }[] };
  let st = root?.getRootState?.() as S | undefined;
  for (let i = 0; i < 4 && st?.routes; i += 1) {
    const r = st.routes[st.index ?? st.routes.length - 1];
    if (r?.name === '(tabs)') return false;
    if (r?.name !== '__root') return true;
    st = r.state;
  }
  return false;
}

/**
 * A photo card's opening: the card floats up into place, one after another, while its photo settles from slightly closer.
 * It waits until the page is on the screen, so a tab made in the background still opens with it. `card` goes on the card,
 * `photo` on a layer round the picture.
 *
 * It plays every time you come back (Oliver, 27 Dec 2026: "you only get the animations once ... once I go out and go back
 * in, it just pops up immediately"): the whole opening on a tab you return to; a soft ripple when the cards were in view
 * already, coming back from a page on top or from another app, where starting from nothing would make them blink.
 */
export function useCardOpening(seen: boolean, calm = false, /** a plain box, not a photo: on Android it fades a little too */ box = false) {
  const still = useReduceMotion();
  const root = useNavigationContainerRef();
  const navigation = useNavigation();
  const p = useSharedValue(calm ? 1 : 0);
  const zoom = useSharedValue(calm ? 1 : 0);
  const dip = useSharedValue(0);
  const opened = useRef(calm);
  const ripple = () => {
    const wait = 10 + nextTurn() * 45;
    dip.set(withDelay(wait, withSequence(withTiming(1, { duration: 160, easing: SETTLE }), ANDROID ? withTiming(0, { duration: 380, easing: SETTLE }) : withSpring(0, { damping: 13, stiffness: 120, mass: 0.8 }))));
  };
  // quicker on a return than the first time, all in place within about half a second
  const open = (again = false) => {
    const wait = again ? 10 + nextTurn() * 45 : 30 + nextTurn() * 70;
    p.set(withDelay(wait, ANDROID ? withTiming(1, { duration: again ? 420 : 640, easing: SETTLE }) : withSpring(1, again ? { damping: 17, stiffness: 95, mass: 1 } : { damping: 14, stiffness: 62, mass: 1 })));
    zoom.set(withDelay(wait, withTiming(1, { duration: (again ? 700 : 1215), easing: SETTLE })));
  };
  useEffect(() => {
    if (!seen || opened.current) return;
    opened.current = true;
    if (still) {
      p.set(withTiming(1, { duration: 150, reduceMotion: ReduceMotion.Never }));
      zoom.set(1);
    } else open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);
  // the later visits go by the page's own signals: a hidden tab is frozen (app/_layout.tsx), so it is never drawn as unseen
  useEffect(() => {
    if (calm) return undefined;
    if (still) {
      // switched off while this tab was waiting to open again: its cards must not stay hidden
      if (opened.current) {
        p.set(1);
        zoom.set(1);
      }
      return undefined;
    }
    let left: 'tab' | 'under' | null = null;
    let away = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const subs = [
      navigation.addListener('blur' as never, () => {
        if (!opened.current) return;
        left = pageOnTop(root as never) || pageInside(navigation) ? 'under' : 'tab';
        if (left === 'under') return;
        // ready for the next visit once this tab is out of sight
        timer = setTimeout(() => {
          p.set(0);
          zoom.set(0);
        }, 260);
      }),
      navigation.addListener('focus' as never, () => {
        clearTimeout(timer);
        const was = left;
        left = null;
        if (was === 'under') ripple();
        else if (was === 'tab') {
          p.set(0);
          zoom.set(0);
          open(true);
        }
      }),
    ];
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        if (opened.current && navigation.isFocused()) ripple();
      }
    });
    return () => {
      clearTimeout(timer);
      subs.forEach((off) => off());
      app.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm, still, navigation]);
  const card = useAnimatedStyle(() => ({
    // Android changes tab at once, so cards that start invisible left an empty cream page for a moment: there they only rise
    opacity: Platform.OS === 'android' ? (box ? Math.min(1, 0.3 + p.get() * 0.9) : 1) : Math.min(1, p.get() * 1.6),
    transform: [{ translateY: still ? 0 : (1 - p.get()) * (box && Platform.OS === 'android' ? 30 : RISE) + dip.get() * 9 }, { scale: 1 - dip.get() * 0.035 }],
  }));
  const photo = useAnimatedStyle(() => ({ transform: [{ scale: still ? 1 : 1.12 - 0.12 * zoom.get() + dip.get() * 0.05 }] }));
  return { card, photo, p };
}

/** any piece of a page that floats into place with the photo cards, each time the page is opened or come back to */
export function FloatIn({ style, onLayout, children }: { style?: StyleProp<ViewStyle>; onLayout?: ViewProps['onLayout']; children: React.ReactNode }) {
  const splashUp = useSplashVisible();
  const { card } = useCardOpening(useIsFocused() && !splashUp);
  return <Animated.View style={[style, card]} onLayout={onLayout}>{children}</Animated.View>;
}

/**
 * A box on a full page: every white card, group of buttons and stop floats into place after the one above it, when the page
 * opens, when you change its tab and when you come back (Oliver, 31 Dec 2026: "I really like the animations. Can we try and
 * make them consistent? And the same with Android too"). The shared boxes in components/FullPage.tsx are made of it, so a new
 * page has it by itself. Not for maps or glass.
 */
export function BoxIn({ children, ...rest }: ViewProps & { children?: React.ReactNode }) {
  const splashUp = useSplashVisible();
  const { card } = useCardOpening(useIsFocused() && !splashUp, false, true);
  return <Animated.View {...rest} style={[rest.style, card]}>{children}</Animated.View>;
}

/** a panel over a map, which slides in from its own edge as the map opens. It never fades: Apple's glass goes missing at
 *  no opacity, and the map behind it is there already */
export function SlideIn({ from, style, onLayout, pointerEvents, children }: { from: 'top' | 'bottom' | 'left'; style?: StyleProp<ViewStyle>; onLayout?: ViewProps['onLayout']; pointerEvents?: ViewProps['pointerEvents']; children: React.ReactNode }) {
  const splashUp = useSplashVisible();
  const { p } = useCardOpening(useIsFocused() && !splashUp);
  const slide = useAnimatedStyle(() => ({ transform: from === 'left' ? [{ translateX: (p.get() - 1) * 420 }] : [{ translateY: (1 - p.get()) * (from === 'top' ? -190 : 330) }] }));
  return <Animated.View style={[style, slide]} onLayout={onLayout} pointerEvents={pointerEvents}>{children}</Animated.View>;
}

/** the coloured part of a bar, which grows out to its length when it appears */
export function GrowFill({ style, i = 0, from = 'left' }: { style?: StyleProp<ViewStyle>; i?: number; from?: 'left' | 'right' | 'bottom' }) {
  const still = useReduceMotion();
  const g = useSharedValue(0);
  useEffect(() => {
    g.set(still ? 1 : withDelay(120 + Math.min(i, 8) * 45, withTiming(1, { duration: 840, easing: SETTLE })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const anim = useAnimatedStyle(() => ({ transform: from === 'bottom' ? [{ scaleY: g.get() }] : [{ scaleX: g.get() }] }));
  return <Animated.View style={[style, { transformOrigin: from }, anim]} />;
}
