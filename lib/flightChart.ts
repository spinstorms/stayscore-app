/** a moment the plane was heard: [minutes since 1970, metres, km/h] */
export type Heard = [number, number, number];
export type Column = { x: number; w: number; heard: Heard };

/** longer than this without a word and the picture has a gap (out at sea), never a line somebody made up */
export const GAP_MIN = 25;

/** the way so far as thin slices along a line of time, `width` points wide: straight from one moment heard to the next, nothing
 *  at all in a gap */
export function chartColumns(profile: Heard[], width: number, slice = 2): Column[] {
  if (profile.length < 2 || width <= 0) return [];
  const from = profile[0][0], span = profile[profile.length - 1][0] - from;
  if (span <= 0) return [];
  const out: Column[] = [];
  let i = 0;
  for (let x = 0; x < width; x += slice) {
    const m = from + ((x + slice / 2) / width) * span;
    while (i < profile.length - 2 && profile[i + 1][0] <= m) i++;
    const a = profile[i], b = profile[i + 1], apart = b[0] - a[0];
    if (apart > GAP_MIN) {
      // a gap: only the moments at its two ends
      const near = ((Math.min(m - a[0], b[0] - m)) / span) * width;
      if (near > slice) continue;
    }
    const part = apart > GAP_MIN ? (m - a[0] < b[0] - m ? 0 : 1) : Math.min(1, Math.max(0, (m - a[0]) / Math.max(0.001, apart)));
    const mix = (k: 1 | 2) => a[k] + (b[k] - a[k]) * part;
    out.push({ x, w: slice, heard: [m, mix(1), mix(2)] });
  }
  return out;
}

/** dots across the parts nobody heard, from the last moment heard to the next. The line itself stays only what was heard */
export function gapDots(cols: Column[], level: (h: Heard) => number, step = 9): { x: number; b: number }[] {
  const out: { x: number; b: number }[] = [];
  cols.forEach((c, k) => {
    const a = cols[k - 1];
    if (!a || c.x - a.x <= c.w + 0.5) return;
    const from = a.x + a.w, wide = c.x - from, n = Math.max(1, Math.round(wide / step) - 1);
    for (let i = 1; i <= n; i++) out.push({ x: from + (wide * i) / (n + 1), b: level(a.heard) + ((level(c.heard) - level(a.heard)) * i) / (n + 1) });
  });
  return out;
}

/** the slice nearest to a finger */
export function nearestColumn(cols: Column[], at: number): Column | null {
  let best: Column | null = null;
  for (const c of cols) if (!best || Math.abs(c.x + c.w / 2 - at) < Math.abs(best.x + best.w / 2 - at)) best = c;
  return best;
}

/** the time on this phone's own clock */
export function ltrClock(minutes: number): string {
  const d = new Date(minutes * 60000);
  return `\u2066${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}\u2069`;
}
