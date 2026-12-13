import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDemoLeg } from './demoTrip';
import { autoLiveEnabled } from './liveSettings';
import { AppState, Platform } from 'react-native';
import { getHomeTimeZone, legTimes } from './homeTime';
import type { TransportLeg } from './tripExport';
import { cacheWidgetPhoto, hotelBrief, liveActivityRunningNow, startTripLiveActivity } from './widgetSync';
import { airportByCode } from './airports';
import { regionalKeyNear, regionalPhotoUrl } from './regionalPhotos';
import { aircraftShort, flightLogoKeys } from './aircraft';
import { AIRLINE_LOGO_ASSETS } from './airlineLogoAssets';

const META_KEY = 'stayodds_trip_plan_meta_v2';
const COLLECTIONS_KEYS = ['stayodds_trip_collections_v1', 'stayodds_trip_collections'];

/**
 * Puts the next real flight on the Lock Screen / Dynamic Island (used when the Watch's flight timer is started:
 * stayodds://live-flight). Picks the soonest flight that hasn't landed yet across all trips.
 */
export async function startNextFlightLive(opts: { auto?: boolean } = {}): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    const meta: Record<string, { arrivalLeg?: TransportLeg; departureLeg?: TransportLeg; legsByPair?: Record<string, TransportLeg>; order?: string[] }> = raw ? JSON.parse(raw) : {};
    let names: Record<string, string> = {};
    for (const k of COLLECTIONS_KEYS) {
      const c = await AsyncStorage.getItem(k).catch(() => null);
      if (!c) continue;
      try {
        const arr = JSON.parse(c) as { id: string; name: string }[];
        if (Array.isArray(arr)) names = Object.fromEntries(arr.map((x) => [x.id, x.name]));
        break;
      } catch {
        // ignore
      }
    }
    const home = await getHomeTimeZone();
    const now = Date.now();
    let best: { leg: TransportLeg; tripId: string; dep: number; arr?: number; hotelId?: string } | null = null;
    for (const [tripId, m] of Object.entries(meta)) {
      // each leg with the hotel it takes you to (none for the flight home)
      const legs: { leg: TransportLeg; hotelId?: string }[] = [
        ...(m?.arrivalLeg ? [{ leg: m.arrivalLeg, hotelId: m.order?.[0] }] : []),
        ...Object.entries(m?.legsByPair || {}).map(([k, leg]) => ({ leg, hotelId: k.split('__')[1] })),
        ...(m?.departureLeg ? [{ leg: m.departureLeg }] : []),
      ];
      for (const { leg, hotelId } of legs) {
        if (leg.mode !== 'flight' || isDemoLeg(leg)) continue;
        const lt = legTimes(leg, home);
        const dep = lt.depart?.getTime();
        if (!dep) continue;
        // a landing time before take-off is a bad saved time (a booking email gave BA803 "10:40"): ignore it, or the
        // Lock Screen says "Landed" before the flight leaves (Oliver 13 Dec at Keflavik)
        const arrRaw = lt.arrive && !lt.estimated ? lt.arrive.getTime() : undefined;
        const arr = arrRaw != null && arrRaw > dep ? arrRaw : undefined;
        if ((arr ?? dep + 3 * 3600000) < now) continue;
        if (!best || dep < best.dep) best = { leg, tripId, dep, arr, hotelId };
      }
    }
    if (!best) return false;
    if (opts.auto) {
      // Oliver 11 Dec, flying BA800 in a few hours with nothing on his Lock Screen: the automatic start only ran on
      // the Trips screen with that trip picked. Now any app open within 12 hours of a real flight starts it, once per
      // flight (only marked done once it really started), and never on top of one already showing.
      if (best.dep - now > 12 * 3600000) return false;
      if (liveActivityRunningNow() === true) {
        // replace a card that's out of date for this flight: started before its flight number was added, or stuck on
        // "Landed" before take-off (Oliver 13 Dec: Lock Screen said "Landed 10:40" while BA803 was still at the gate)
        const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null)) || 'null') as
          | { mode?: string; flightNumber?: string; fromCode?: string; flightDate?: string; departAtMs?: number; arriveAtMs?: number; phase?: string | null }
          | null;
        const sameLeg = cur?.mode === 'flight' && cur.fromCode === best.leg.fromCode && cur.flightDate === best.leg.date;
        const stale =
          sameLeg &&
          ((cur!.flightNumber || '') !== (best.leg.carrier || '') ||
            (cur!.arriveAtMs != null && cur!.departAtMs != null && cur!.arriveAtMs <= cur!.departAtMs) ||
            (cur!.phase === 'landed' && best.dep + 3600000 > now));
        if (!stale) return false;
        const { endTripLiveActivity } = require('./widgetSync') as typeof import('./widgetSync');
        await endTripLiveActivity().catch(() => false);
        const ok = await startNextFlightLive();
        if (ok) await AsyncStorage.setItem(`liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`, '1').catch(() => undefined);
        return ok;
      }
      const key = `liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`;
      if (await AsyncStorage.getItem(key).catch(() => null)) return false;
      const ok = await startNextFlightLive();
      if (ok) await AsyncStorage.setItem(key, '1').catch(() => undefined);
      return ok;
    }
    const { leg } = best;
    const dest = hotelBrief(best.hotelId);
    const lt = legTimes(leg, home);
    // the destination country's photo behind the card (Bangkok → Thailand), saved for the Live Activity first
    const ap = airportByCode(leg.toCode);
    const rk = ap ? regionalKeyNear(ap.lat, ap.lng) : null;
    const rUrl = regionalPhotoUrl(rk);
    if (rk && rUrl) await cacheWidgetPhoto(`r_${rk}`, rUrl);
    return await startTripLiveActivity({
      imageKey: rk && rUrl ? `r_${rk}` : undefined,
      // the same destination photo is bundled in 1.3.0+, used if the saved copy isn't there
      regionKey: rk ? rk.replace(/-/g, '_') : undefined,
      destCountry: dest?.country,
      tripName: names[best.tripId] || 'Your trip',
      title: `${lt.departPlace || leg.fromCode || ''} → ${lt.arrivePlace || leg.toCode || ''}`,
      subtitle: lt.arriveLocal ? `Lands ${lt.arriveLocal}${lt.arrivePlace ? ` ${lt.arrivePlace}` : ''}` : leg.carrier || '',
      flightCode: [leg.carrier, leg.aircraft ? aircraftShort(leg.aircraft) : null].filter(Boolean).join(' · ') || undefined,
      mode: 'flight',
      deepLink: 'stayodds://my-trips',
      statusLabel: 'FLIGHT',
      targetTimestampMs: best.arr ?? best.dep,
      fromCode: leg.fromCode,
      toCode: leg.toCode,
      fromCity: lt.departPlace,
      toCity: lt.arrivePlace,
      departTime: leg.departTime,
      // the landing time the app worked out, not the one saved: a booking email gave BA803 (17:50 Reykjavik) "10:40",
      // which the app ignores (it shows 20:40) but the Lock Screen and island said "Lands 10:40" (Oliver 13 Dec)
      arriveTime: lt.arriveLocal?.split(' ')[0] || leg.arriveTime,
      departAtMs: best.dep,
      arriveAtMs: best.arr,
      // no 'At home' tile when home and the destination share a clock (Reykjavik = UK in winter; Oliver 11 Dec)
      homeArrive: lt.arriveHome && lt.diffLabel !== 'same time' ? `${lt.arriveHome.replace(/\s*[+-]\d+d$/, '')} at home` : undefined,
      seat: leg.seat,
      terminal: leg.terminal,
      gate: (leg as TransportLeg & { gate?: string }).gate,
      arrival: 'flight',
      // N84: so the Live Activity can be fed the live gate, delay and baggage belt (lib/widgetSync refreshLiveActivity)
      flightNumber: leg.carrier,
      flightDate: leg.date,
      ...flightLogoKeys(leg.carrier, leg.aircraft, (c) => !!AIRLINE_LOGO_ASSETS[c]),
      ...(dest ? { hotelName: dest.name, hotelLogoKey: dest.logoKey, stayOdds: dest.stayOdds ?? undefined } : {}),
    });
  } catch {
    return false;
  }
}

/** iPhone: start the next real flight's Live Activity by itself when the app opens or comes back to the front. */
export function watchFlightLive(): () => void {
  if (Platform.OS !== 'ios') return () => undefined;
  const run = () => {
    void autoLiveEnabled().then((on) => (on ? startNextFlightLive({ auto: true }) : false)).catch(() => false);
  };
  const t = setTimeout(run, 2500);
  const sub = AppState.addEventListener('change', (st) => {
    if (st === 'active') run();
  });
  return () => {
    clearTimeout(t);
    sub.remove();
  };
}
