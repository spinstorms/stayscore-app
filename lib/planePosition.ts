import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { BRAND } from './brand';
import { alongGC } from './flightPath';
import { onSale } from './flightPlus';
import { askOpenSky } from './openSky';
import { kmBetween, movedOn, type PlaneSeen } from './planeMath';

/**
 * Where the plane really is, free, from the volunteer network adsb.lol through our own server (plane-position), the same
 * answer the shared flight page shows. When nobody there hears it, the phone asks OpenSky itself (lib/openSky.ts). Out at sea nobody hears the plane: then it is null and the plane goes by its times.
 */
const URL = `${BRAND.supabaseUrl}/functions/v1/plane-position`;
const EVERY = 5 * 60_000;
type P = { lat: number; lng: number };
const seen: Record<string, { asked: number; p: PlaneSeen | null }> = {};
// the map and the card both watch the same plane: only one asks, and both are told (the map was up to 30 seconds behind)
const watchers = new Set<() => void>();

/** where it was last heard, however long ago (only as long as the app stays open); null when never */
export function planeLastHeard(carrier: string | undefined, from: P | null | undefined, to: P | null | undefined): PlaneSeen | null {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const p = from && to ? seen[`${flight}|${from.lat},${from.lng}|${to.lat},${to.lng}`]?.p : null;
  return p && !p.ground ? p : null;
}

export function usePlanePosition(carrier: string | undefined, from: P | null | undefined, to: P | null | undefined, inAir: boolean, now: number, /** how far along it should be by its times, 0 to 1 */ part?: number) {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const id = inAir && from && to && /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flight) ? `${flight}|${from.lat},${from.lng}|${to.lat},${to.lng}` : '';
  const [, redraw] = useState(0);
  const due = useRef(part ?? 0.5);
  useEffect(() => { due.current = part ?? 0.5; }, [part]);
  useEffect(() => {
    if (!id || !from || !to) return;
    const told = () => redraw((n) => n + 1);
    watchers.add(told);
    const ask = () => {
      const had = seen[id];
      if (AppState.currentState !== 'active' || (had && Date.now() - had.asked < EVERY)) return;
      seen[id] = { asked: Date.now(), p: had?.p ?? null };
      const q = `flight=${flight}&ax=${from.lat}&ay=${from.lng}&bx=${to.lat}&by=${to.lng}`;
      fetch(`${URL}?${q}`, { headers: { apikey: BRAND.supabasePublishableKey } })
        .then((r) => (r.ok ? r.json() : null))
        .then(async (p) => {
          if (p?.status === 'live' && !(had?.p && had.p.at > p.at)) seen[id].p = p;
          // nobody hears it now: our server then sends what it last said, however old, so OpenSky is asked for something newer
          if (p?.calls?.length && !(p.status === 'live' && Date.now() - p.at < 8 * 60_000) && !(await onSale())) {
            const o = await askOpenSky(p.calls, alongGC(from, to, due.current));
            // the same number can be flying another leg: it has to be on the way between these two airports
            if (o && !o.ground && kmBetween(from, o) + kmBetween(o, to) < kmBetween(from, to) * 1.25 + 250) seen[id].p = o;
          }
          watchers.forEach((tell) => tell());
        })
        .catch(() => undefined);
    };
    ask();
    const t = setInterval(ask, 30_000);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') ask(); });
    return () => { watchers.delete(told); clearInterval(t); app.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return id && from && to ? movedOn(seen[id]?.p ?? null, from, to, now) : null;
}
