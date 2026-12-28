/**
 * One colour and one word for each month or day, everywhere the weather is shown (Oliver, 28 Dec 2026: "there's too much red. Are
 * there any other ways you could show this data?"). Colouring by heat turned every hotel in the tropics red all year; what changes
 * there is the rain. So the colour answers "is it good weather?" and the word says why, which is why no key is needed:
 *  - gold: warm and dry, paler with a few showers
 *  - blue: wet, darker when it rains a lot
 *  - pale yellow, green, lilac: mild, cool, cold
 *  - red: only when it is 36 degrees or more
 * The steps are the same for every hotel in the world. "Dry" is about rain only: we don't claim sunshine we have no figure for.
 */
export interface Shade { bg: string; ink: string; word: string }
const W = '#FFFFFF';
const D = '#0F2B33';

/** wet: 0 dry, 1 a few showers, 2 rainy, 3 very rainy */
function verdict(high: number, wet: 0 | 1 | 2 | 3): Shade {
  if (wet === 3) return { bg: '#0C3F69', ink: W, word: high < 12 ? 'Cold, very rainy' : 'Very rainy' };
  if (wet === 2) return high < 12 ? { bg: '#8FA6CF', ink: D, word: 'Cold and rainy' } : { bg: '#74B4D8', ink: D, word: 'Rainy' };
  if (high >= 36) return { bg: '#C92F3C', ink: W, word: 'Very hot' };
  if (high >= 24) return wet ? { bg: '#FBDD8A', ink: D, word: 'Mostly dry' } : { bg: '#F9C74F', ink: D, word: 'Dry' };
  if (high >= 18) return { bg: '#FCEDB5', ink: D, word: wet ? 'Mild' : 'Mild and dry' };
  if (high >= 12) return { bg: '#BFDDB0', ink: D, word: wet ? 'Cool' : 'Cool and dry' };
  if (high >= 5) return { bg: '#CFCDEE', ink: D, word: wet ? 'Cold' : 'Cold and dry' };
  return { bg: '#6A68B8', ink: W, word: 'Very cold' };
}
/** a usual month: its average high and its rain in mm */
export const monthShade = (high: number, mm: number) => verdict(high, mm >= 150 ? 3 : mm >= 80 ? 2 : mm >= 30 ? 1 : 0);
/** a day: its high and its chance of rain, % */
export const dayShade = (high: number, chance: number) => verdict(high, chance >= 75 ? 3 : chance >= 50 ? 2 : chance >= 20 ? 1 : 0);
