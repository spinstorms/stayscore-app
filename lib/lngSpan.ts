/** The narrowest stretch of the globe that holds every longitude: Los Angeles and Tokyo meet across the Pacific, not by way
 *  of Europe. `min` can be below -180 when the stretch crosses the date line. */
export function lngSpan(lngs: number[]): { min: number; max: number } {
  const s = [...lngs].sort((a, b) => a - b);
  const min = s[0], max = s[s.length - 1];
  if (!(max - min > 180)) return { min, max };
  let gap = 360 - (max - min), from = min, to = max;
  for (let i = 1; i < s.length; i++) {
    if (s[i] - s[i - 1] > gap) { gap = s[i] - s[i - 1]; from = s[i] - 360; to = s[i - 1]; }
  }
  return { min: from, max: to };
}
