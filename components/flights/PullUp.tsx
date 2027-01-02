/* eslint-disable react-hooks/refs -- the finger reads and moves the card between drawings, so its place lives in refs */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, type NativeScrollEvent, type NativeSyntheticEvent, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';

/**
 * A card over the globe that pulls up (Oliver, 2 Jan 2027, on Johannesburg: "I want to be able to drag up the card to see the
 * information, but it only let me scroll up the screen in the box"). Down, it takes `low` at most and a pull anywhere on it lifts it;
 * up, it reaches `high` and its own list scrolls. A pull down from the top of the list, the grip or a tap on it brings it back.
 * The globe keeps its size all the while: only the resting height is told (`foot`).
 */
export function usePullUp({ on, low, high, page }: { on: boolean; low: number; high: number; /** another page in the card opens down again */ page: string }) {
  const still = useReducedMotion();
  const [up, setUp] = useState(false), [long, setLong] = useState(false), [foot, setFoot] = useState(0);
  const max = useRef(new Animated.Value(low)).current;
  const at = useRef(low), from = useRef(low), moving = useRef(false), last = useRef(0), top = useRef(true), isUp = useRef(false);
  const rest = () => { const h = Math.min(Math.round(last.current), low); if (h) { setFoot(h); setLong(h >= low - 2); } };
  const go = (next: boolean) => {
    isUp.current = next;
    setUp(next);
    top.current = true;
    moving.current = true;
    const to = next ? high : low, end = () => { at.current = to; moving.current = false; if (!next) rest(); };
    if (still) { max.setValue(to); requestAnimationFrame(end); } else Animated.spring(max, { toValue: to, damping: 26, stiffness: 240, mass: 1, overshootClamping: true, useNativeDriver: false }).start(({ finished }) => { if (finished) end(); });
  };
  const live = useRef({ go, low, high, long, on });
  live.current = { go, low, high, long, on };
  // another page, another size of screen: at rest again, with nothing to see moving
  useEffect(() => {
    max.stopAnimation();
    max.setValue(low);
    at.current = low;
    moving.current = false;
    isUp.current = false;
    top.current = true;
    setUp(false);
    requestAnimationFrame(rest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, low, high, on]);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => live.current.on && live.current.long && Math.abs(g.dy) > 7 && Math.abs(g.dy) > Math.abs(g.dx) * 1.3 && (isUp.current ? g.dy > 0 && top.current : g.dy < 0),
    onPanResponderGrant: () => { max.stopAnimation((v) => { at.current = v; }); moving.current = true; from.current = isUp.current ? live.current.high : live.current.low; },
    onPanResponderMove: (_e, g) => max.setValue(Math.max(live.current.low, Math.min(live.current.high, from.current - g.dy))),
    onPanResponderRelease: (_e, g) => { const { low: l, high: h } = live.current, y = from.current - g.dy; live.current.go(g.vy < -0.4 ? true : g.vy > 0.4 ? false : y > l + (h - l) * (isUp.current ? 0.7 : 0.3)); },
    onPanResponderTerminate: () => live.current.go(isUp.current),
    onPanResponderTerminationRequest: () => false,
  }), [max]);
  const pulls = on && long;
  return {
    up,
    foot,
    maxHeight: on ? max : undefined,
    handlers: on ? pan.panHandlers : undefined,
    onLayout: (h: number) => { last.current = h; if (!moving.current && !isUp.current) rest(); },
    /** for every list in the card that scrolls up and down */
    scroll: !on ? undefined : {
      scrollEnabled: !pulls || up,
      scrollEventThrottle: 32,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { const y = e.nativeEvent.contentOffset.y; top.current = y <= 2; if (isUp.current && y < -46) go(false); },
    },
    grip: pulls ? (
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center', zIndex: 9 }]}>
        <Pressable onPress={() => { selectionTick(); go(!up); }} accessibilityRole="button" accessibilityLabel={up ? t('Make smaller') : t('Show more')} accessibilityState={{ expanded: up }} style={{ width: 130, height: 30, alignItems: 'center', paddingTop: 8 }}>
          <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.35)' }} />
        </Pressable>
      </View>
    ) : null,
  };
}
