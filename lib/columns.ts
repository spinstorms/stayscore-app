/** Which cards go in the right-hand column so both columns end as level as possible. The first card stays on the left.
 *  `now` is kept unless another split is clearly better, so a few pixels never move a card. */
export function bestSplit(keys: string[], heights: Record<string, number>, gap: number, now: string[]): string[] {
  const n = Math.min(keys.length, 10);
  const gapOf = (right: string[]) => {
    const side = [0, 0];
    for (const k of keys) {
      const h = heights[k] ?? 0;
      if (h > 0) side[right.includes(k) ? 1 : 0] += h + gap;
    }
    return Math.abs(side[0] - side[1]);
  };
  let best = now.filter((k) => keys.includes(k) && k !== keys[0]);
  let least = gapOf(best) - 40;
  for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask++) {
    const right = keys.slice(1, n).filter((_, i) => mask & (1 << i));
    const g = gapOf(right);
    if (g < least) {
      best = right;
      least = g;
    }
  }
  return best;
}
