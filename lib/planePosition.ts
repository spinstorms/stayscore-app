import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { BRAND } from './brand';
import { alongGC } from './flightPath';
import { onSale } from './flightPlus';
import { askOpenSky } from './openSky';
import { isSaving } from './dataSaving';
import { askLive, heardSince, liveOn, liveWait, looksLow, thisFlightOnly } from './planeLive';
import { kmBetween, movedOn, type PlaneSeen } from './planeMath';

/**
 * Where the plane really is, free, from the volunteer network adsb.lol through our own server (plane-position), the same
 * answer the shared flight page shows. When nobody there hears it, the phone asks OpenSky itself (lib/openSky.ts). Out at sea nobody hears the plane: then it is null and the plane goes by its times.
 */
const URL = `${BRAND.supabaseUrl}/functions/v1/plane-position`;
const EVERY = 5 * 60_000;
/** coming in to land it turns every minute or two, and moving it straight on for five would be a guess */
const NEAR_EVERY = 60_000;
const NEAR_KM = 150;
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

/**
 * N250: on a plane's messaging Wi-Fi the app has no internet, but the flight card's pushes get through, and each one carries
 * where the plane is, its height, speed and the way it has flown. Take what the card was last told. Nothing on builds before 1.7.11.
 */
/** the newer place with whatever only the older one knows (wind, the way it points, which plane it is), when both are of the same quarter of an hour */
const withMore = (newer: PlaneSeen, older: PlaneSeen | null | undefined): PlaneSeen =>
  older && Math.abs(newer.at - older.at) < 15 * 60_000 ? { ...older, ...(Object.fromEntries(Object.entries(newer).filter(([, v]) => v != null)) as unknown as PlaneSeen) } : newer;
/** what our server just said, with a newer look the phone already had. The way flown is always the server's: the Lock Screen card's
 *  own copy is a rough one, and hid the real line (30 Dec 2026) */
const joined = (now: PlaneSeen | null | undefined, said: PlaneSeen): PlaneSeen => {
  const profile = heardSince(said.profile, now?.profile);
  return now && now.at > said.at ? { ...withMore(now, said), trail: said.trail?.length ? said.trail : now.trail, profile } : { ...said, profile };
};
export type CardPlane = PlaneSeen & { flight?: string; over?: string; iso?: string; left?: number };
export function cardPlane(): CardPlane | null {
  try {
    const b = (require('./widgetSync') as typeof import('./widgetSync')).getNativeBridgeForFlights?.() as { liveActivityState?: () => string | null; liveFlightState?: () => string | null } | null;
    const raw = b?.liveActivityState?.() ?? b?.liveFlightState?.();
    const text = raw ? (JSON.parse(raw) as { plane?: string }).plane : null;
    const p = text ? (JSON.parse(text) as CardPlane) : null;
    return p && typeof p.at === 'number' && typeof p.lat === 'number' && typeof p.lng === 'number' ? { ...p, altM: p.altM ?? null, kmh: p.kmh ?? null, track: p.track ?? null, ground: false } : null;
  } catch {
    return null;
  }
}
/** for the widgets and watches: what was last heard of this flight, from the app's own look or the card's pushes, whichever is newer */
export function heardForWidgets(carrier: string | undefined, now = Date.now()): { at: number; over?: string; iso?: string; altM?: number; kmh?: number; climbM?: number; left?: number } | undefined {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const card = cardPlane();
  const own = Object.entries(seen).filter(([k, v]) => k.startsWith(`${flight}|`) && v.p && !v.p.ground).map(([k, v]) => ({ k, p: v.p as PlaneSeen })).sort((a, b) => b.p.at - a.p.at)[0];
  const said = card?.flight === flight ? card : null;
  if (!flight || (!own && !said)) return undefined;
  const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : undefined);
  if (said && (!own || said.at >= own.p.at)) return now - said.at > 3 * 3_600_000 ? undefined : { at: said.at, over: said.over, iso: said.iso, altM: n(said.altM), kmh: n(said.kmh), climbM: n(said.climbM), left: n(said.left) };
  const p = (own as { p: PlaneSeen }).p;
  if (now - p.at > 3 * 3_600_000) return undefined;
  const { planeOver, placeName } = require('./planeOver') as typeof import('./planeOver');
  const { countryName } = require('./regionFlags') as typeof import('./regionFlags');
  const o = planeOver(p.lat, p.lng);
  const [lat, lng] = (own as { k: string }).k.split('|')[2].split(',').map(Number);
  return { at: p.at, over: placeName(p, (x) => x, countryName), iso: 'iso' in o ? o.iso : undefined, altM: n(p.altM), kmh: n(p.kmh), climbM: n(p.climbM), left: n(kmBetween(p, { lat, lng })) };
}

/**
 * The card's own pushes carry the plane, but the first can be minutes away: a flight added while it was up had a card with no
 * place on it (BA 11 over Hungary, 29 Dec 2026). The app has just heard it, so it says so. iPhone; one flight's card, only with
 * something newer.
 */
async function tellCard(flight: string, p: PlaneSeen): Promise<void> {
  if (Platform.OS !== 'ios' || p.ground) return;
  const w = require('./widgetSync') as typeof import('./widgetSync');
  if (w.liveActivityRunningNow() !== true) return;
  const card = cardPlane();
  if (card && card.flight === flight && card.at >= p.at - 60_000) return;
  const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null)) || 'null') as { mode?: string; flightNumber?: string } | null;
  if (cur?.mode !== 'flight' || (cur.flightNumber || '').toUpperCase().replace(/\s+/g, '') !== flight) return;
  const said = heardForWidgets(flight);
  if (said) await w.updateLiveActivityState({ plane: JSON.stringify({ ...said, flight, lat: p.lat, lng: p.lng, track: p.track ?? undefined }) });
}

/** the flight's own times, for our server to find a plane that flies under another name (KL 1013 is KLM77C on the radio, 1 Jan 2027) */
export type FlightTimes = { dep: number; arr: number };
const withTimes = (t?: FlightTimes) => (t && t.arr > t.dep && t.dep > 1e12 ? `&dep=${Math.round(t.dep)}&arr=${Math.round(t.arr)}` : '');
/** what the plane itself says past its departure time: still on the ground where it leaves from, or up. Null when nobody has heard it */
export function planeSays(carrier: string | undefined, dep: number, now = Date.now()): 'ground' | 'up' | null {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  if (!flight) return null;
  for (const [k, v] of Object.entries(seen)) {
    const p = v.p;
    if (!p || !k.startsWith(`${flight}|`) || p.at < dep - 20 * 60_000) continue;
    if (!p.ground) return 'up';
    const [lat, lng] = k.split('|')[1].split(',').map(Number);
    if (now - p.at < 8 * 60_000 && kmBetween(p, { lat, lng }) < 15) return 'ground';
  }
  return null;
}

/**
 * A flight of a trip, past its time with no news at all (onlyDue, lib/flightFacts.ts): the trip pages then say "Due to land 20:40" as the
 * Lock Screen card and the widgets do, never "In the air" by the clock alone. Never for the example trip's own flights.
 */
export function legOnlyDue(live: import('./flightStatus').LiveFlight | null | undefined, leg: { carrier?: string; date?: string; fromCode?: string; toCode?: string } | null | undefined, dep: number | null | undefined, arr: number | null | undefined, now = Date.now()): boolean {
  if (!leg || dep == null) return false;
  if ((require('./demoTrip') as typeof import('./demoTrip')).isDemoFlight(leg.carrier, leg.date)) return false;
  return (require('./flightFacts') as typeof import('./flightFacts')).onlyDue(live, leg.fromCode, leg.toCode, dep, arr ?? undefined, now, planeSays(leg.carrier, dep, now));
}

/** heard in the air in the last few minutes: then it has not landed, whatever the estimate said */
export function planeStillUp(carrier: string | undefined, now = Date.now()): boolean {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  return !!flight && Object.entries(seen).some(([k, v]) => k.startsWith(`${flight}|`) && !!v.p && !v.p.ground && now - v.p.at < 3 * 60_000);
}
/** heard on the ground where it was going: every clock in the app hears it has landed */
function noteLanding(flight: string, p: PlaneSeen, from: P, to: P): void {
  if (!p.ground || Date.now() - p.at > 60 * 60_000 || kmBetween(p, to) > 12 || kmBetween(from, to) < 40) return;
  void (require('./flightStatus') as typeof import('./flightStatus')).planeIsDown(flight, p.at);
}

/** past its time and heard still on the ground: that moment, for the watch's "Waiting to take off" */
export function downForWidgets(carrier: string | undefined, dep: number, now = Date.now()): number | undefined {
  return now > dep && planeSays(carrier, dep, now) === 'ground' ? now : undefined;
}

/** the app opened with a flight's card up: ask where the plane is for the card, on whatever page (free; at most every 5 minutes) */
export async function hearForCard(carrier: string | undefined, fromCode: string | undefined, toCode: string | undefined, times?: FlightTimes): Promise<void> {
  const { airportByCode } = require('./airports') as typeof import('./airports');
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, ''), from = airportByCode(fromCode), to = airportByCode(toCode);
  if (!from || !to || !/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flight)) return;
  const id = `${flight}|${from.lat},${from.lng}|${to.lat},${to.lng}`, had = seen[id];
  if (had && Date.now() - had.asked < EVERY) {
    if (had.p) await tellCard(flight, had.p);
    return;
  }
  seen[id] = { asked: Date.now(), p: had?.p ?? null };
  try {
    const r = await fetch(`${URL}?flight=${flight}&ax=${from.lat}&ay=${from.lng}&bx=${to.lat}&by=${to.lng}${withTimes(times)}`, { headers: { apikey: BRAND.supabasePublishableKey } });
    const got = r.ok ? await r.json() : null, p = got?.status === 'live' ? { ...got, ...thisFlightOnly(got, from) } : got;
    if (p?.status !== 'live') {
      // nobody hears it: the flight's own page may still ask OpenSky straight away
      seen[id].asked = had?.asked ?? 0;
      return;
    }
    const now = seen[id].p;
    seen[id].p = joined(now, p);
    watchers.forEach((tell) => tell());
    noteLanding(flight, seen[id].p as PlaneSeen, from, to);
    await tellCard(flight, seen[id].p as PlaneSeen);
  } catch {
    seen[id].asked = had?.asked ?? 0;
  }
}

const following: Record<string, { n: number; stop: () => void }> = {};
function follow(id: string, from: P, to: P) {
  let timer: ReturnType<typeof setTimeout> | undefined, gone = false, looks = 0, opened = 0;
  const look = async () => {
    const had = seen[id]?.p;
    let wait = 15_000;
    if (AppState.currentState !== 'active') opened = 0; // back in front later: quick again at first
    // only a plane our server has found, heard in the last few minutes, and only with the app in front
    if (had?.callsign && !had.ground && Date.now() - had.at < 12 * 60_000 && AppState.currentState === 'active') {
      // the free looks run low: OpenSky takes over (free too, a look a minute), and one look in ten still asks how many are left
      const spare = looksLow() && ++looks % 10 !== 0 && !(await onSale()) ? await askOpenSky([had.callsign], had, 2) : null;
      const p = spare ?? (await askLive(had.callsign)), now = seen[id]?.p, on = p && now ? liveOn(now, p) : null;
      // OpenSky sends no wind or outside temperature: what was said a little earlier stays
      const next = on && spare && now ? withMore(on, now) : on;
      if (next && !gone) {
        seen[id].p = next;
        watchers.forEach((tell) => tell());
        noteLanding(id.split('|')[0], next, from, to);
      }
      wait = spare ? 60_000 : liveWait(next ?? had, kmBetween(next ?? had, to), isSaving('data'), undefined, ++opened <= 4);
    }
    if (!gone) timer = setTimeout(() => void look(), wait);
  };
  timer = setTimeout(() => void look(), 1500);
  return () => { gone = true; clearTimeout(timer); };
}
/** follow the plane live while `on`: its own page is in front of you (lib/planeLive.ts). Every map, card and board that shows this
 *  plane is told at once */
export function useLivePlane(carrier: string | undefined, from: P | null | undefined, to: P | null | undefined, on: boolean) {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const id = on && from && to ? `${flight}|${from.lat},${from.lng}|${to.lat},${to.lng}` : '';
  useEffect(() => {
    if (!id || !from || !to) return undefined;
    // the card, the map and the board can all follow one plane: it is asked after once
    if (following[id]) following[id].n++;
    else following[id] = { n: 1, stop: follow(id, from, to) };
    return () => {
      if (--following[id].n > 0) return;
      following[id].stop();
      delete following[id];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
}

/** The widgets and the watch hear where the plane is the moment the app does, then every ten minutes: they waited for the next change
 *  to anything else (KL 1013 climbed away from Amsterdam and the watch knew nothing of it, 1 Jan 2027). */
const toldWidgets: Record<string, number> = {};
function tellWidgets(flight: string, p: PlaneSeen): void {
  const key = `${flight}|${p.ground ? 'ground' : 'up'}`; // leaving the ground is news at once
  if (Date.now() - p.at > 12 * 60_000 || Date.now() - (toldWidgets[key] ?? 0) < 10 * 60_000) return;
  toldWidgets[key] = Date.now();
  (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
}

export function usePlanePosition(carrier: string | undefined, from: P | null | undefined, to: P | null | undefined, inAir: boolean, now: number, /** how far along it should be by its times, 0 to 1 */ part?: number, times?: FlightTimes) {
  const flight = (carrier || '').toUpperCase().replace(/\s+/g, '');
  const id = inAir && from && to && /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flight) ? `${flight}|${from.lat},${from.lng}|${to.lat},${to.lng}` : '';
  const [, redraw] = useState(0);
  const due = useRef(part ?? 0.5), when = useRef(times);
  useEffect(() => { due.current = part ?? 0.5; }, [part]);
  useEffect(() => { when.current = times; });
  useEffect(() => {
    if (!id || !from || !to) return;
    const told = () => redraw((n) => n + 1);
    watchers.add(told);
    const ask = () => {
      const card = AppState.currentState === 'active' ? cardPlane() : null;
      if (card?.flight === flight && !(seen[id]?.p && (seen[id].p as PlaneSeen).at >= card.at)) {
        // the line it flew as the app knows it is finer than the push's
        seen[id] = { asked: seen[id]?.asked ?? 0, p: { ...withMore(card, seen[id]?.p), trail: (seen[id]?.p?.trail?.length ?? 0) > (card.trail?.length ?? 0) ? seen[id]?.p?.trail : card.trail } };
        watchers.forEach((tell) => tell());
      }
      const had = seen[id];
      if (AppState.currentState !== 'active' || (had && Date.now() - had.asked < (had.p && (had.p.ground || kmBetween(had.p, to) < NEAR_KM || /* the way it flew has not come yet */ !had.p.profile?.length) ? NEAR_EVERY : !had.p && when.current && Date.now() - when.current.dep < 45 * 60_000 ? 2 * NEAR_EVERY : EVERY))) return;
      seen[id] = { asked: Date.now(), p: had?.p ?? null };
      const q = `flight=${flight}&ax=${from.lat}&ay=${from.lng}&bx=${to.lat}&by=${to.lng}${withTimes(when.current)}`;
      fetch(`${URL}?${q}`, { headers: { apikey: BRAND.supabasePublishableKey } })
        .then((r) => (r.ok ? r.json() : null))
        .then(async (p) => {
          if (p?.status === 'live') {
            // (followed live, the phone may have heard something newer while the server answered)
            const mine = thisFlightOnly(p, from), now = seen[id].p;
            seen[id].p = joined(now, mine);
          }
          // nobody hears it now: our server then sends what it last said, however old, so OpenSky is asked for something newer
          if (p?.calls?.length && !(p.status === 'live' && Date.now() - p.at < 8 * 60_000) && !(await onSale())) {
            const o = await askOpenSky(p.calls, alongGC(from, to, due.current));
            // the same number can be flying another leg: it has to be on the way between these two airports
            if (o && !o.ground && kmBetween(from, o) + kmBetween(o, to) < kmBetween(from, to) * 1.25 + 250) seen[id].p = o;
          }
          watchers.forEach((tell) => tell());
          const heard = seen[id]?.p;
          if (heard) { noteLanding(flight, heard, from, to); tellWidgets(flight, heard); await tellCard(flight, heard); }
        })
        // no internet, or only a plane's messaging Wi-Fi: try again within the minute, so it goes live as soon as there is some
        .catch(() => { if (seen[id]) seen[id].asked = Math.min(seen[id].asked, Date.now() - EVERY + 45_000); });
    };
    ask();
    const t = setInterval(ask, 30_000);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') ask(); });
    return () => { watchers.delete(told); clearInterval(t); app.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return id && from && to ? movedOn(seen[id]?.p ?? null, from, to, now) : null;
}
