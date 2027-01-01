/**
 * Two numbers that change on every frame of an animation, told once: in whole points, when they have stayed the same for a
 * moment. A page sliding in moves by thousandths of a point at its end, and redrawing for each of those closed the app
 * (components/map/MapKitSafeProbe.tsx, 1 Jan 2027).
 */
export const REST_MS = 120;
export function settle(tell: (a: number, b: number) => void, wait = REST_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = '';
  return {
    next(a: number, b: number): void {
      const x = Math.round(a), y = Math.round(b);
      const key = `${x},${y}`;
      if (key === last) return; // the same whole points: the wait goes on
      last = key;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; tell(x, y); }, wait);
    },
    stop(): void {
      if (timer) clearTimeout(timer);
      timer = null;
      last = '';
    },
  };
}
