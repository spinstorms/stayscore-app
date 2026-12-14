/**
 * How far apart two or more scores are, said plainly (Oliver 9 Dec 2026: "if 10 points is a big difference, it
 * should be clear 10 points is a big difference"). Every score is first put on 0–100 (4.6/5 = 92, 9.2/10 = 92).
 * The gap is the highest minus the lowest, in points.
 *
 *   0–3 points  agree   about the size of rounding (Google's 4.6 can be anything from 4.55 to 4.65, ±1 point)
 *   4–6         close   noticeable, same verdict
 *   7–9         differ  a real difference
 *   10+         big     most luxury hotels sit between about 85 and 98, so 10 points is most of that range
 *
 * The website uses the same bands (assets/stayodds-engine.js in uncharted-itinerary-live).
 */
export type GapBand = 'agree' | 'close' | 'differ' | 'big';

export function gapBand(points: number): GapBand {
  const p = Math.abs(Math.round(points));
  if (p <= 3) return 'agree';
  if (p <= 6) return 'close';
  if (p <= 9) return 'differ';
  return 'big';
}

export const GAP_COLORS: Record<GapBand, string> = { agree: '#0F7A5C', close: '#8A6A12', differ: '#B45309', big: '#C2410C' };
