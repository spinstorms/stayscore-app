import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal as RNModal, Platform, StatusBar as RNStatusBar, StyleSheet, useWindowDimensions, View, type ModalProps } from 'react-native';
import { hingeIsShut, useFoldablePosture } from '../lib/layout';
import { noteStep } from '../lib/crashTrail';
import { useFootInPopUp } from '../lib/navButtons';
import { useReduceMotion } from '../lib/reduceMotion';
import { useThemeColors } from '../lib/theme';
import { useOverlayStatusBar } from '../lib/useScreenStatusBar';

/** the open sheets' colours, newest last: a sheet over a sheet gives the first one its colour back when it closes */
const clocks: { style: 'light' | 'dark' }[] = [];
const paint = () => RNStatusBar.setBarStyle(clocks.length ? `${clocks[clocks.length - 1].style}-content` : 'default', true);
function sheetClock(style: 'light' | 'dark'): () => void {
  const mine = { style };
  clocks.push(mine);
  paint();
  return () => {
    clocks.splice(clocks.indexOf(mine), 1);
    paint();
  };
}

/**
 * A sheet over a page: the page dims softly while only the sheet moves. React Native's own slide moves the dimming too, so
 * a hard black edge ran up and down the page (Oliver, 31 Dec 2026: "a weird black sort of shadow covering the back").
 */
function Dimmed({ open, onGone, children }: { open: boolean; onGone: () => void; children: ReactNode }) {
  const { height } = useWindowDimensions();
  const still = useReduceMotion();
  const [at] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) { at.setValue(open ? 1 : 0); if (!open) onGone(); return undefined; }
    const go = Animated.timing(at, { toValue: open ? 1 : 0, duration: open ? 380 : 260, easing: open ? Easing.bezier(0.32, 0.72, 0, 1) : Easing.bezier(0.4, 0, 0.7, 0.2), useNativeDriver: true });
    go.start(({ finished }) => { if (finished && !open) onGone(); });
    return () => go.stop();
  }, [open, still, at, onGone]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'auto' : 'none'}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)', opacity: at }]} />
      <Animated.View style={{ flex: 1, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) }] }}>{children}</Animated.View>
    </View>
  );
}

/**
 * React Native's Modal, for page sheets. On a folded iPhone Duo a page sheet reaches under the clock and Wi-Fi at the
 * side, but iOS still colours them for the page underneath: white on a cream sheet over the map or a flight (Oliver 23
 * Dec). So the sheet sets them while it is open: StayOdds' own look, or `bar` for a sheet that is always dark.
 */
export function Modal({ bar, reachesClock, dims, children, ...props }: ModalProps & { bar?: 'light' | 'dark'; /** a sheet over the page: dims the page behind it (leave the sheet's own backdrop clear) */ dims?: boolean; /** a see-through window whose own sheet reaches under the clock at the side (Save, More) */ reachesClock?: boolean }) {
  const { isDark } = useThemeColors();
  const { hinge } = useFoldablePosture();
  const covers = (props.presentationStyle === 'pageSheet' || Boolean(reachesClock)) && hinge != null && hingeIsShut(hinge);
  // React Native 0.88 also keeps the colour from the moment a sheet opened until its own StatusBar is told a DIFFERENT one
  // (Oliver 25 Dec: the clock was white on the white photo trips sheet again). The page under it has usually said the same
  // one already, which counts as no change, so: say the opposite, open the sheet, then say the right one once it is up.
  const visible = Boolean(props.visible);
  const style = bar ?? (isDark ? 'light' : 'dark');
  const clock = visible && covers && Platform.OS === 'ios';
  useFootInPopUp(visible, style === 'light');
  // for a crash report: that a sheet was open, not which (lib/crashTrail.ts)
  useEffect(() => { if (!visible) return undefined; noteStep('sheet'); return () => noteStep('sheet shut'); }, [visible]);
  const [ready, setReady] = useState(false);
  const [up, setUp] = useState(false);
  /** a dimming sheet stays while it slides away; the phone's own fade is only for one taken off the page without closing */
  const [stays, setStays] = useState(false);
  const gone = useCallback(() => setStays(false), []);
  useEffect(() => {
    if (clock) RNStatusBar.setBarStyle(style === 'dark' ? 'light-content' : 'dark-content');
    setReady(clock);
    if (!visible) setUp(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock, visible]);
  useEffect(() => (clock && up ? sheetClock(style) : undefined), [clock, up, style]);
  // Android: a sheet fills the screen, but over the dark map its clock and Wi-Fi stayed white on the white sheet
  const droid = Platform.OS === 'android' && Boolean(props.visible) && !props.transparent;
  useOverlayStatusBar(droid || (Platform.OS === 'ios' && visible && covers), style);
  return (
    <>
      {droid ? <StatusBar style={style} /> : null}
      <RNModal {...props} {...(dims ? { transparent: true, animationType: visible && stays ? ('fade' as const) : ('none' as const) } : null)} visible={(visible && (!clock || ready || up)) || (Boolean(dims) && stays)} onShow={(e) => { setUp(true); if (dims) setStays(true); props.onShow?.(e); }}>
        {dims ? <Dimmed open={visible} onGone={gone}>{children}</Dimmed> : children}
      </RNModal>
    </>
  );
}
