/** Which cards go in the right-hand column so both columns end as level as possible. The first card stays on the left.
 *  `beside` always goes on the right (it belongs next to the first card). `now` is kept unless another split is clearly better, so a few pixels never move a card. */
export function bestSplit(keys: string[], heights: Record<string, number>, gap: number, now: string[], beside?: string): string[] {
  const n = Math.min(keys.length, 10);
  const gapOf = (right: string[]) => {
    const side = [0, 0];
    for (const k of keys) {
      const h = heights[k] ?? 0;
      if (h > 0) side[right.includes(k) ? 1 : 0] += h + gap;
    }
    return Math.abs(side[0] - side[1]);
  };
  const pinned = !!beside && beside !== keys[0] && keys.slice(1, n).includes(beside);
  let best = now.filter((k) => keys.includes(k) && k !== keys[0]);
  let least = pinned && !best.includes(beside) ? Infinity : gapOf(best) - 40;
  for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask++) {
    const right = keys.slice(1, n).filter((_, i) => mask & (1 << i));
    if (pinned && !right.includes(beside)) continue;
    const g = gapOf(right);
    if (g < least) {
      best = right;
      least = g;
    }
  }
  return best;
}

/** How long a hinge change waits before the screens hear of it: not at all after a quiet spell, else until it has held
 *  still for 400 ms (each new change starts the wait again). */
export const hingeWait = (sinceLast: number): number => (sinceLast > 1500 ? 0 : 400);

/** Two hotels picked for comparing are never the same one: picking the hotel on the other side swaps the two. */
export function pickSlot(now: { a: string; b: string; c: string | null }, slot: 'A' | 'B' | 'C', id: string): { a: string; b: string; c: string | null } {
  const next = { ...now };
  const key = slot.toLowerCase() as 'a' | 'b' | 'c';
  const from = (['a', 'b', 'c'] as const).find((k) => k !== key && now[k] === id);
  if (from) {
    // no third hotel to swap with: nothing to change
    if (now[key] == null) return now;
    next[from] = now[key] as string;
  }
  next[key] = id;
  return next;
}

/** Is a new hinge angle worth a redraw? The sensor reports many times a second, also when the phone is held still. */
export const angleMoved = (shown: number | null, now: number | null): boolean =>
  shown == null || now == null ? shown !== now : Math.abs(now - shown) >= 1;
