import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';

/**
 * Android phones with three buttons at the foot (back, home, recent). Android draws them grey for a light page, and over our
 * maps they all but vanished (Oliver's Pixel, 30 Dec 2026). While a page with a dark foot shows, they are white, the way
 * Android offers; every other page keeps them as they were. Never a box or a bar behind them: Oliver said no.
 * A phone with an older StayOdds from the store has no switch for it, and nothing changes there. iPhones have no such buttons.
 */
type Bridge = { navButtonsWhite?: (white: boolean) => void; navButtonsWhiteOnTop?: () => void; navButtonsOnTop?: (white: boolean) => void };
let bridge: Bridge | null | undefined;
function native(): Bridge | null {
  if (bridge !== undefined) return bridge;
  bridge = null;
  if (process.env.EXPO_OS === 'android') {
    try {
      bridge = require('expo-modules-core').requireOptionalNativeModule('StayOddsWidgetBridge') as Bridge | null;
    } catch {}
  }
  return bridge;
}

let night = false;
/** pages (and the flight board) with a dark foot that show now */
let dark = 0;
const say = () => {
  try {
    native()?.navButtonsWhite?.(night || dark > 0);
  } catch {}
};
function darkFoot(): () => void {
  dark += 1;
  say();
  // Android goes back to its own colour when the phone turns or folds as the page opens
  const again = setTimeout(say, 600);
  return () => {
    clearTimeout(again);
    dark -= 1;
    say();
  };
}

/** Root layout: the day or night look every page starts from. */
export function useNavButtonsLook(isDark: boolean) {
  useEffect(() => {
    night = isDark;
    say();
    const again = setTimeout(say, 600);
    return () => clearTimeout(again);
  }, [isDark]);
}

/** This page has a map or a dark picture behind the buttons while it is on screen. */
export function useDarkFoot(on: boolean, /** its size: a fold or a turn sets the colour again */ size = 0) {
  useFocusEffect(useCallback(() => (on ? darkFoot() : undefined), [on, size])); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The same for something drawn over whichever page is open, such as the flight board. */
export function useDarkFootOver(on = true) {
  useEffect(() => (on ? darkFoot() : undefined), [on]);
}

/** Inside a full-screen pop-up, which has a window (and buttons) of its own. */
export function useDarkFootInPopUp(on = true, size = 0) {
  useEffect(() => {
    if (!on) return undefined;
    const now = () => {
      try {
        native()?.navButtonsWhiteOnTop?.();
      } catch {}
    };
    // the window comes up a moment after what is in it
    const later = [0, 120, 500].map((ms) => setTimeout(now, ms));
    return () => later.forEach(clearTimeout);
  }, [on, size]);
}

/**
 * A sheet or a small pop-up: its buttons follow StayOdds' own look. Android colours them by the phone's dark mode, so with
 * the phone on dark and StayOdds on Day they were white on a cream sheet (Oliver's Pixel, 31 Dec 2026). 1.8.17 and later.
 */
export function useFootInPopUp(open: boolean, /** a sheet that is always dark or always light */ white?: boolean) {
  useEffect(() => {
    if (!open) return undefined;
    const now = () => {
      try {
        native()?.navButtonsOnTop?.(white ?? night);
      } catch {}
    };
    const later = [0, 120, 500].map((ms) => setTimeout(now, ms));
    return () => later.forEach(clearTimeout);
  }, [open, white]);
}
