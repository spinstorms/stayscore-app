/**
 * The Home Screen flight board widget (iPhone and Android, 1.3.5): the next or current flight as the tent board shows
 * it. The app works out the flight, its live times, gate, delay and baggage belt and the hotel it takes you to; the
 * widget works out the stage itself from the times (before, boarding, in the air, landed), so it moves on with the
 * app closed. Written into the widget snapshot as `flightBoard` by lib/widgetSync.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { flightLogoKeys } from './aircraft';
import { AIRLINE_LOGO_ASSETS } from './airlineLogoAssets';
import { airportByCode, airportTimeZone, formatInZone } from './airports';
import { demoFlightState, isDemoLeg, readTripMeta, SHOWCASE_DEMO_META } from './demoTrip';
import { applyLiveTimes, fetchLiveFlight } from './flightStatus';
import { getHomeTimeZone, legTimes } from './homeTime';
import { regionalKeyNear } from './regionalPhotos';
import type { TransportLeg } from './tripExport';

export interface WidgetFlightBoard {
  /** "BA800|2026-12-11" (or "demo") */
  id: string;
  /** "BA 800" */
  flightCode: string;
  /** bundled airline_<iata> logo */
  airlineLogoKey?: string;
  fromCode: string;
  toCode: string;
  fromCity?: string;
  toCity?: string;
  /** local clocks at each airport, live-adjusted ("07:43"); the timetable time when it moved ("07:25") */
  departTime?: string;
  departWas?: string;
  arriveTime?: string;
  arriveWas?: string;
  /** the real moments (live-adjusted); the widget's stage and progress come from these */
  departEpochMs: number;
  arriveEpochMs: number;
  terminal?: string;
  gate?: string;
  seat?: string;
  arriveTerminal?: string;
  baggage?: string;
  /** minutes late (5+), else 0 */
  delayMinutes: number;
  cancelled?: boolean;
  /** the hotel this flight takes you to */
  hotelName?: string;
  hotelLogoKey?: string;
  stayOdds?: number;
  /** the hotel's saved photo (h_<id>) when the widgets have it, and the destination's bundled photo */
  imageKey?: string;
  regionKey?: string;
  demo?: boolean;
  deepLink: string;
}

type HotelBrief = { name: string; logoKey?: string; stayOdds: number | null } | null;

const META_KEY = 'stayodds_trip_plan_meta_v2';
const code = (carrier?: string) => (carrier || '').toUpperCase().replace(/\s+/g, '').replace(/^([A-Z0-9]{2})0*(\d)/, '$1 $2');
const clock = (ms: number | undefined, airport?: string) => {
  const tz = airportTimeZone(airport);
  return ms && tz ? formatInZone(new Date(ms), tz) || undefined : undefined;
};
const region = (airport?: string) => {
  const ap = airportByCode(airport);
  const rk = ap ? regionalKeyNear(ap.lat, ap.lng) : null;
  return rk ? rk.replace(/-/g, '_') : undefined;
};

/**
 * The flight for the board: the demo flight while the flight demo plays, else the soonest real flight that hasn't
 * been on the ground for 3 hours yet (any trip). `hotel` gives the name, logo and score of a hotel by id;
 * `photoKey` gives the saved photo's key for a hotel the widgets already have a photo of.
 */
export async function buildFlightBoard(hotel: (id?: string) => HotelBrief, photoKey: (id?: string) => string | undefined): Promise<WidgetFlightBoard | null> {
  const demo = await demoFlightState().catch(() => null);
  if (demo) {
    const leg = SHOWCASE_DEMO_META.arrivalLeg!;
    const h = hotel('capella-bangkok');
    const dep = demo.departAtMs;
    const late = demo.delayMinutes || 0;
    return {
      id: 'demo',
      flightCode: code(leg.carrier),
      airlineLogoKey: 'airline_tg',
      fromCode: 'LHR',
      toCode: 'BKK',
      fromCity: 'London',
      toCity: 'Bangkok',
      departTime: clock(dep, 'LHR'),
      departWas: late ? clock(dep - late * 60000, 'LHR') : undefined,
      arriveTime: clock(demo.arriveAtMs, 'BKK'),
      departEpochMs: dep,
      arriveEpochMs: demo.arriveAtMs,
      terminal: '2',
      gate: demo.gate,
      seat: '11A',
      arriveTerminal: demo.stage === 'landed' ? '1' : undefined,
      baggage: demo.baggage,
      delayMinutes: late,
      hotelName: h?.name ?? 'Capella Bangkok',
      hotelLogoKey: h?.logoKey ?? 'logo_capella',
      stayOdds: h?.stayOdds ?? 94,
      imageKey: photoKey('capella-bangkok'),
      regionKey: 'thailand',
      demo: true,
      deepLink: 'stayodds://trips',
    };
  }

  const meta = readTripMeta(await AsyncStorage.getItem(META_KEY).catch(() => null));
  const home = await getHomeTimeZone();
  const now = Date.now();
  let best: { leg: TransportLeg; hotelId?: string; dep: number } | null = null;
  for (const m of Object.values(meta)) {
    const legs: { leg?: TransportLeg; hotelId?: string }[] = [
      { leg: m?.arrivalLeg, hotelId: m?.order?.[0] },
      ...Object.entries(m?.legsByPair || {}).map(([k, leg]) => ({ leg, hotelId: k.split('__')[1] })),
      { leg: m?.departureLeg },
    ];
    for (const { leg, hotelId } of legs) {
      if (!leg || leg.mode !== 'flight' || !leg.date || !leg.departTime || !leg.fromCode || !leg.toCode || isDemoLeg(leg)) continue;
      const lt = legTimes(leg, home);
      const dep = lt.depart?.getTime();
      if (!dep) continue;
      const arr = lt.arrive?.getTime() ?? dep + 4 * 3600000;
      if (arr + 3 * 3600000 < now) continue;
      if (!best || dep < best.dep) best = { leg, hotelId, dep };
    }
  }
  if (!best) return null;
  const { leg } = best;
  const planned = legTimes(leg, home);
  // the same cached, windowed lookup the tent board and the Home card use: no extra calls
  const live = await fetchLiveFlight(leg.carrier, leg.date, planned.depart, planned.estimated ? undefined : planned.arrive).catch(() => null);
  const lt = applyLiveTimes(planned, live);
  const dep = lt.depart?.getTime() ?? best.dep;
  const arr = lt.arrive?.getTime() ?? dep + 4 * 3600000;
  const h = hotel(best.hotelId);
  const hid = best.hotelId?.split('~r')[0];
  return {
    id: `${(leg.carrier || '').replace(/\s+/g, '')}|${leg.date}`,
    flightCode: code(leg.carrier),
    airlineLogoKey: flightLogoKeys(leg.carrier, null, (c) => !!AIRLINE_LOGO_ASSETS[c]).airlineLogoKey,
    fromCode: leg.fromCode!.toUpperCase(),
    toCode: leg.toCode!.toUpperCase(),
    fromCity: lt.departPlace,
    toCity: lt.arrivePlace,
    departTime: lt.departLocal?.split(' ')[0] || leg.departTime,
    departWas: lt.departWas?.split(' ')[0],
    arriveTime: lt.arriveLocal?.split(' ')[0] || leg.arriveTime,
    arriveWas: lt.arriveWas,
    departEpochMs: dep,
    arriveEpochMs: arr,
    terminal: live?.depart.terminal || leg.terminal || undefined,
    gate: live?.depart.gate || (leg as TransportLeg & { gate?: string }).gate || undefined,
    seat: leg.seat || undefined,
    arriveTerminal: live?.arrive.terminal || undefined,
    baggage: live?.arrive.baggage || undefined,
    delayMinutes: lt.delayMin || 0,
    cancelled: lt.cancelled || undefined,
    hotelName: h?.name,
    hotelLogoKey: h?.logoKey,
    stayOdds: h?.stayOdds ?? undefined,
    imageKey: photoKey(hid),
    regionKey: region(leg.toCode),
    deepLink: 'stayodds://my-trips',
  };
}
