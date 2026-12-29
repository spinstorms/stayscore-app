import { Platform } from 'react-native';

/**
 * Open screens: the map or photo that takes half the screen is a rounded box with a gap all round, never a straight edge
 * against the page (Oliver, 28 Dec 2026: "it feels like it's half finished"). One size everywhere: Trips, Explore, Flights.
 */
export const FLOAT_GAP = 12;
export const FLOAT_RADIUS = 28;
export const floatBox = { borderRadius: FLOAT_RADIUS, borderCurve: 'continuous', overflow: 'hidden' } as const;

/**
 * A box whose photo or map reaches its edge has no line round it: the line shows as a pale rim on the photo and breaks up at the
 * corners (Oliver, 29 Dec 2026). A soft shadow lifts it off the page instead. Spread it last, after any borderWidth.
 */
export const photoBox = { borderWidth: 0, boxShadow: '0 1px 5px rgba(60, 35, 15, 0.16)' } as const;

/** the open Duo's own screen corners are 55 round. No other iPhone opens wide enough for a box beside another. */
const SCREEN_CORNER = Platform.OS === 'ios' && !Platform.isPad ? 55 : 0;
export type Corner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
/**
 * A box that sits in a corner of the open Duo's screen follows that corner, so the gap stays even all the way round it
 * (Oliver, 29 Dec 2026). Only that corner: the box's others stay like every other box's. Bottom corners only where the page
 * does not scroll. Half folded like a laptop the boxes start under the clock, clear of the corners, so they have none. `gap`: how far the box stands from the edge of the screen.
 */
export function screenCorners(...at: (Corner | false | undefined)[]) {
  return cornersInset(FLOAT_GAP, ...at);
}
export function cornersInset(gap: number, ...at: (Corner | false | undefined)[]) {
  const r = SCREEN_CORNER - gap;
  if (r <= 0) return null;
  const on = (c: Corner) => at.includes(c);
  return {
    ...(on('topLeft') ? { borderTopLeftRadius: r } : null),
    ...(on('topRight') ? { borderTopRightRadius: r } : null),
    ...(on('bottomLeft') ? { borderBottomLeftRadius: r } : null),
    ...(on('bottomRight') ? { borderBottomRightRadius: r } : null),
  };
}

/** the box's top and bottom: clear of Android's status and gesture bars, and of an iPad's clock */
export function floatRoom(insets: { top: number; bottom: number; left: number; right: number }): { top: number; bottom: number } {
  if (Platform.OS !== 'ios') return { top: insets.top + 6, bottom: Math.max(FLOAT_GAP, insets.bottom + 4) };
  // the open Duo's clock stands in the side rail, over the box
  const duo = insets.left > 40 || insets.right > 40;
  return { top: duo ? FLOAT_GAP : Math.max(FLOAT_GAP, insets.top + 4), bottom: FLOAT_GAP };
}
