/** Your flying so far, for the full Home of somebody who came for the flights: only flights that have landed count. Pure, so it can be tested. */
export interface Flown { dep: number; arr: number; from?: string; to?: string; miles: number | null }
export function flyingNumbers(list: Flown[], now: number): { flights: number; miles: number; air: string; airports: number } {
  const done = list.filter((f) => f.arr <= now);
  const min = Math.round(done.reduce((n, f) => n + Math.max(0, f.arr - f.dep), 0) / 60000);
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60);
  return {
    flights: done.length,
    miles: done.reduce((n, f) => n + (f.miles ?? 0), 0),
    air: d > 0 ? `${d}d ${h}h` : `${h}h ${String(min % 60).padStart(2, '0')}m`,
    airports: new Set(done.flatMap((f) => [f.from, f.to]).filter(Boolean)).size,
  };
}
