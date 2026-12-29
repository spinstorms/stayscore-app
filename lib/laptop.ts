import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions, type View } from 'react-native';
import { FLOAT_GAP } from './floatBox';
import { useAdaptiveLayout, useFoldablePosture, useRailInsets } from './layout';
import { useSafeAreaInsets } from './safeArea';

/** room kept clear on each side of the hinge */
export const HINGE_CLEAR = 14;

/**
 * Half folded like a laptop (Oliver, 28 Dec 2026: "we want to have a laptop design for every page to make it look nice"):
 * the page's photo stands up in the top half, and the page itself scrolls in the half that lies flat. Give `body` to the
 * page's own scroll view and put <LaptopTop lap={lap}> after it (components/LaptopTop.tsx). The scroll view stays where it
 * is in the tree, so its place, typed words and the chosen tab are still there when the phone is opened again.
 */
export function useLaptop(opts?: { /** the page has nothing for the top half just now */ off?: boolean; /** a page over the whole screen, with no side menu */ rail?: boolean }) {
  const { width, height } = useWindowDimensions();
  const { isTabletop } = useFoldablePosture();
  const insets = useSafeAreaInsets();
  const side = useRailInsets({ rail: opts?.rail });
  const { horizontalPadding } = useAdaptiveLayout();
  const focused = useIsFocused();
  const on = isTabletop && Math.min(width, height) >= 560 && !opts?.off;
  // where the page starts on the screen: under a header, or at the very top
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const measure = useCallback(() => {
    ref.current?.measureInWindow((x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      setAt((was) => (Math.abs(was.x - x) < 1 && Math.abs(was.y - y) < 1 ? was : { x: Math.round(x), y: Math.round(y) }));
    });
  }, []);
  const probe = useCallback((v: React.ComponentRef<typeof View> | null) => {
    ref.current = v;
  }, []);
  useLayoutEffect(() => {
    if (on) measure();
  }, [on, width, height, measure]);
  useEffect(() => {
    // again when the page has finished floating in
    if (!on || !focused) return undefined;
    const ids = [80, 700].map((ms) => setTimeout(measure, ms));
    return () => ids.forEach(clearTimeout);
  }, [on, focused, width, height, measure]);
  // the keyboard takes the whole lower half: while it is up, the page moves up onto the standing half, so what you type
  // stays in sight
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!on || !focused) return undefined;
    const ios = Platform.OS === 'ios';
    const up = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setTyping(e.endCoordinates.height > 160));
    const down = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setTyping(false));
    return () => {
      up.remove();
      down.remove();
      setTyping(false);
    };
  }, [on, focused]);
  const top = Math.max(insets.top, at.y) + 4 - at.y;
  const left = side.left ? side.left + 4 : FLOAT_GAP;
  const half = height / 2;
  /** where the lower half begins, inside the page */
  const fold = Math.round(half + HINGE_CLEAR - at.y);
  return {
    on,
    /** the keyboard has the lower half, and the page the upper one */
    typing: on && typing,
    probe,
    measure,
    top,
    left: left - at.x,
    width: width - left - side.right - FLOAT_GAP,
    height: Math.max(180, half - HINGE_CLEAR - at.y - top),
    fold,
    /** the lower half, down to the edge of the screen */
    room: height - half - HINGE_CLEAR,
    /** side room that puts the lower half on the same edges as the picture over it */
    edges: on ? { paddingLeft: side.left ? 4 : FLOAT_GAP, paddingRight: FLOAT_GAP } : null,
    body: on ? { marginTop: typing ? top : fold } : null,
    pad: horizontalPadding,
  };
}

export type Laptop = ReturnType<typeof useLaptop>;
