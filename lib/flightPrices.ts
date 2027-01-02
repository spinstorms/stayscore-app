import { useEffect, useMemo, useState } from 'react';
import { LIVE_BASE_URL } from './api';
import { readBig, writeBig } from './bigStore';
import { cityOf, faresIn, hasFares, isFareFile, type FareFile, type Fares } from './flightPriceMath';

/** The lowest return fares people found lately, by month (Oliver, 2 Jan 2027). One small file a day for the home city, the same for everyone; only the
 *  last city's is kept on the phone. Nothing about the person is sent. */
const KEY = 'stayodds_flight_prices_v1', FRESH = 12 * 3600000;
const files = new Map<string, FareFile>(), asked = new Map<string, Promise<void>>();

function load(city: string): Promise<void> {
  let p = asked.get(city);
  if (!p) asked.set(city, (p = (async () => {
    let at = 0;
    try {
      const s = JSON.parse((await readBig(KEY)) || 'null') as { city: string; at: number; f: unknown } | null;
      if (s?.city === city && isFareFile(s.f)) { at = s.at; files.set(city, s.f); }
    } catch {}
    if (Date.now() - at < FRESH) return;
    try {
      const r = await fetch(`${LIVE_BASE_URL}/data/flight-prices/${city}.json?d=${Math.floor(Date.now() / FRESH)}`, { headers: { Accept: 'application/json' } });
      const j = r.ok ? await r.json() : null;
      if (!isFareFile(j)) throw new Error('no file');
      files.set(city, j);
      await writeBig(KEY, JSON.stringify({ city, at: Date.now(), f: j }));
    } catch { asked.delete(city); /* offline: the kept copy, and the next page asks again */ }
  })()));
  return p;
}

/** the prices of a route from a home city; null while there are none to show */
export function useFares(from?: string | null, to?: string | null): Fares | null {
  const city = from && to && hasFares(from) && cityOf(from) !== cityOf(to) ? cityOf(from) : null, [, bump] = useState(0);
  useEffect(() => {
    if (!city) return undefined;
    let on = true;
    void load(city).then(() => { if (on) bump((n) => n + 1); });
    return () => { on = false; };
  }, [city]);
  const file = city ? files.get(city) ?? null : null;
  return useMemo(() => (city && to ? faresIn(file, city, to) : null), [city, file, to]);
}

/** a route from its first town; only when that town's file is read and has no price for it, from the other end. One file at a time, as the phone keeps
 *  just the last: asking for both pushed the home town's out */
export function useRouteFares(a?: string | null, b?: string | null): { fares: Fares | null; /** the prices are from the far end */ turned: boolean } {
  const there = useFares(a, b), [done, setDone] = useState<string | null>(null), way = a && b ? `${a}-${b}` : null;
  useEffect(() => {
    if (!way || !a) return undefined;
    let on = true;
    void (hasFares(a) ? load(cityOf(a)) : Promise.resolve()).then(() => { if (on) setDone(way); });
    return () => { on = false; };
  }, [way, a]);
  const back = useFares(there || done !== way ? null : b, a);
  return { fares: there ?? back, turned: !there && Boolean(back) };
}
