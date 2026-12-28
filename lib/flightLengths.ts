/**
 * Every route you have flown, by how long it takes (Oliver 25 Dec: "click it through so it shows all of your longest
 * and shortest flights"). The same two airports, either way, are one row with how often you flew it. Pure, tested.
 */
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { runOn } from './dateLimits.ts';

export interface LengthLeg {
  key: string;
  from: string;
  to: string;
  dep: number;
  arr: number;
}
export interface LengthRow {
  /** the longest (or, in the shortest list, the shortest) time this route took */
  key: string;
  from: string;
  to: string;
  ms: number;
  dep: number;
  times: number;
}
const OK = (l: LengthLeg) => !!l.from && !!l.to && l.from !== l.to && l.arr - l.dep >= 15 * 60000 && l.arr - l.dep <= 24 * 3600000;

export function flightLengths(legs: LengthLeg[], shortest = false): LengthRow[] {
  const by = new Map<string, LengthRow>();
  for (const l of legs) {
    if (!OK(l)) continue;
    const id = [l.from, l.to].sort().join('-');
    const ms = l.arr - l.dep;
    const was = by.get(id);
    if (!was) by.set(id, { key: l.key, from: l.from, to: l.to, ms, dep: l.dep, times: 1 });
    else {
      was.times += 1;
      if (shortest ? ms < was.ms : ms > was.ms) Object.assign(was, { key: l.key, from: l.from, to: l.to, ms, dep: l.dep });
    }
  }
  return [...by.values()].sort((a, b) => (shortest ? a.ms - b.ms : b.ms - a.ms) || b.dep - a.dep);
}

/** 12h 05m, on tiles */
export function hoursText(ms: number): string {
  const m = Math.round(ms / 60000);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/**
 * Where a route sits on a flat world map: the part of the map to show, in degrees, and the route in pixels. A route
 * over the date line runs on past the edge (the map is drawn again beside itself).
 */
export function routeWindow(route: { lat: number; lng: number }[], width: number, height: number, pad = 26, closest = 50) {
  const xs: number[] = [];
  for (const [i, q] of route.entries()) {
    xs.push(runOn(q.lng, i ? xs[i - 1] : undefined));
  }
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...route.map((q) => q.lat));
  const y1 = Math.max(...route.map((q) => q.lat));
  // points per degree: the whole route fits, never closer than a `closest` degree wide view, never wider than the world
  const k = Math.max(width / 360, Math.min(width / closest, (width - pad * 2) / Math.max(1, x1 - x0), (height - pad * 2) / Math.max(1, y1 - y0)));
  const left = (x0 + x1) / 2 - width / k / 2;
  const top = (y0 + y1) / 2 + height / k / 2;
  return { k, left, top, points: route.map((q, i) => ({ x: (xs[i] - left) * k, y: (top - q.lat) * k })) };
}
