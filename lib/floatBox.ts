import { Platform } from 'react-native';

/**
 * Open screens: the map or photo that takes half the screen is a rounded box with a gap all round, never a straight edge
 * against the page (Oliver, 28 Dec 2026: "it feels like it's half finished"). One size everywhere: Trips, Explore, Flights.
 */
export const FLOAT_GAP = 12;
/** the open Duo's own screen corners are 55 round, so a box 12 inside them is 43: the two curves run side by side (Oliver, 29 Dec
 * 2026: "the corners of the map are like not matching the radius of the duo"). No other iPhone opens wide enough for this box. */
const DUO_CORNER = 55;
export const FLOAT_RADIUS = Platform.OS === 'ios' && !Platform.isPad ? DUO_CORNER - FLOAT_GAP : 28;
export const floatBox = { borderRadius: FLOAT_RADIUS, borderCurve: 'continuous', overflow: 'hidden' } as const;

/** the box's top and bottom: clear of Android's status and gesture bars, and of an iPad's clock */
export function floatRoom(insets: { top: number; bottom: number; left: number; right: number }): { top: number; bottom: number } {
  if (Platform.OS !== 'ios') return { top: insets.top + 6, bottom: Math.max(FLOAT_GAP, insets.bottom + 4) };
  // the open Duo's clock stands in the side rail, over the box
  const duo = insets.left > 40 || insets.right > 40;
  return { top: duo ? FLOAT_GAP : Math.max(FLOAT_GAP, insets.top + 4), bottom: FLOAT_GAP };
}
