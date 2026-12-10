import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDemoLeg } from './demoTrip';
import { getHomeTimeZone, legTimes } from './homeTime';
import type { TransportLeg } from './tripExport';
import { cacheWidgetPhoto, hotelBrief, startTripLiveActivity } from './widgetSync';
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
export async function startNextFlightLive(): Promise<boolean> {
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
        const arr = lt.arrive && !lt.estimated ? lt.arrive.getTime() : undefined;
        if ((arr ?? dep + 3 * 3600000) < now) continue;
        if (!best || dep < best.dep) best = { leg, tripId, dep, arr, hotelId };
      }
    }
    if (!best) return false;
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
      arriveTime: leg.arriveTime,
      departAtMs: best.dep,
      arriveAtMs: best.arr,
      homeArrive: lt.arriveHome ? `${lt.arriveHome.replace(/\s*[+-]\d+d$/, '')} at home` : undefined,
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
