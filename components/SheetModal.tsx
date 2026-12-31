import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Modal as RNModal, Platform, StatusBar as RNStatusBar, type ModalProps } from 'react-native';
import { hingeIsShut, useFoldablePosture } from '../lib/layout';
import { noteStep } from '../lib/crashTrail';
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
 * React Native's Modal, for page sheets. On a folded iPhone Duo a page sheet reaches under the clock and Wi-Fi at the
 * side, but iOS still colours them for the page underneath: white on a cream sheet over the map or a flight (Oliver 23
 * Dec). So the sheet sets them while it is open: StayOdds' own look, or `bar` for a sheet that is always dark.
 */
export function Modal({ bar, reachesClock, ...props }: ModalProps & { bar?: 'light' | 'dark'; /** a see-through window whose own sheet reaches under the clock at the side (Save, More) */ reachesClock?: boolean }) {
  const { isDark } = useThemeColors();
  const { hinge } = useFoldablePosture();
  const covers = (props.presentationStyle === 'pageSheet' || Boolean(reachesClock)) && hinge != null && hingeIsShut(hinge);
  // React Native 0.88 also keeps the colour from the moment a sheet opened until its own StatusBar is told a DIFFERENT one
  // (Oliver 25 Dec: the clock was white on the white photo trips sheet again). The page under it has usually said the same
  // one already, which counts as no change, so: say the opposite, open the sheet, then say the right one once it is up.
  const visible = Boolean(props.visible);
  const style = bar ?? (isDark ? 'light' : 'dark');
  const clock = visible && covers && Platform.OS === 'ios';
  // for a crash report: that a sheet was open, not which (lib/crashTrail.ts)
  useEffect(() => { if (!visible) return undefined; noteStep('sheet'); return () => noteStep('sheet shut'); }, [visible]);
  const [ready, setReady] = useState(false);
  const [up, setUp] = useState(false);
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
      <RNModal {...props} visible={visible && (!clock || ready || up)} onShow={(e) => { setUp(true); props.onShow?.(e); }} />
    </>
  );
}
