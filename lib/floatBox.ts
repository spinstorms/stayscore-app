import { Platform } from 'react-native';

/**
 * Open screens: the map or photo that takes half the screen is a rounded box with a gap all round, never a straight edge
 * against the page (Oliver, 28 Dec 2026: "it feels like it's half finished"). One size everywhere: Trips, Explore, Flights.
 */
export const FLOAT_GAP = 12;
export const FLOAT_RADIUS = 28;
export const floatBox = { borderRadius: FLOAT_RADIUS, borderCurve: 'continuous', overflow: 'hidden' } as const;

/** the box's top and bottom: clear of Android's status and gesture bars, and of an iPad's clock */
export function floatRoom(insets: { top: number; bottom: number; left: number; right: number }): { top: number; bottom: number } {
  if (Platform.OS !== 'ios') return { top: insets.top + 6, bottom: Math.max(FLOAT_GAP, insets.bottom + 4) };
  // the open Duo's clock stands in the side rail, over the box
  const duo = insets.left > 40 || insets.right > 40;
  return { top: duo ? FLOAT_GAP : Math.max(FLOAT_GAP, insets.top + 4), bottom: FLOAT_GAP };
}
