/**
 * The Home Screen flight board widget (iPhone and Android, 1.3.5): the next or current flight as the tent board shows
 * it. The app works out the flight, its live times, gate, delay and baggage belt and the hotel it takes you to; the
 * widget works out the stage itself from the times (before, boarding, in the air, landed), so it moves on with the
 * app closed. Written into the widget snapshot as `flightBoard` by lib/widgetSync.ts.
 */
import { openFlightLink } from './openFlightLink';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { atLeastVersion } from './nativeVersion';
import Constants from 'expo-constants';
import { flightLogoKeys } from './aircraft';
import { gateWasBefore } from './gateSeen';
import { AIRLINE_LOGO_ASSETS } from './airlineLogoAssets';
import { airportByCode, airportTimeZone, formatInZone } from './airports';
import { demoFlightState, demoPlane, isDemoLeg, readTripMeta, SHOWCASE_DEMO_META } from './demoTrip';
import { flightNow } from './flightNow';
import { applyLiveTimes, cachedLiveFlight, fetchLiveFlight, legEnds, manualSetAt } from './flightStatus';
import { getHomeTimeZone, legTimes, placeLegTimes } from './homeTime';
import { downForWidgets, heardForWidgets } from './planePosition';
import { heardFacts, type HeardFacts } from './flightFacts';
import { regionalKeyNear, regionalPhotoUrl } from './regionalPhotos';
import { loadFamilyFlights } from './familyFlights';
import { legFlights, orderedStopIds, type TransportLeg } from './tripExport';

const airportsAt = (from?: string, to?: string) => {
  const at = (c?: string): [number, number] | undefined => { const a = airportByCode(c); return a ? [a.lat, a.lng] : undefined; };
  return { fromAt: at(from), toAt: at(to) };
};

/**
 * Places whose widget photo changed in 1.7.12 (Singapore was fireworks at night; Oliver, 28 Dec 2026: "light, daytime,
 * beautiful widgets"). The widgets carry their photos inside the store app, so an older version downloads the new one.
 */
const NEW_PLACE_PHOTOS = new Set(['singapore', 'hong_kong', 'austria', 'sri_lanka', 'uruguay', 'botswana', 'brazil', 'caribbean', 'malaysia']);
async function newPlacePhoto(key?: string): Promise<string | undefined> {
  if (!key || !NEW_PLACE_PHOTOS.has(key) || atLeastVersion(1, 7, 12)) return undefined;
  const url = regionalPhotoUrl(key.replace(/_/g, '-'));
  if (!url) return undefined;
  // required here: widgetSync imports this file
  await (require('./widgetSync') as typeof import('./widgetSync')).cacheWidgetPhoto(`r2_${key.replace(/_/g, '-')}`, url);
  return `r2_${key.replace(/_/g, '-')}`;
}

export interface WidgetFlightBoard {
  /** "BA800|2026-12-11" (or "demo") */
  id: string;
  /** flight, seaplane, boat, train or transfer: the board shows your next journey of any kind (1.4.2, Oliver 14 Dec:
   *  the Flight Board and Next Flight or Transfer widgets should show the same thing, each in its own look) */
  mode?: string;
  /** "BA 800" */
  flightCode: string;
  /** bundled airline_<iata> logo */
  airlineLogoKey?: string;
  fromCode: string;
  /** minutes to drive from where the phone is to the departure airport (1.5.4: on the watch faces before take-off) */
  driveMinutes?: number;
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
  /** no arrival time was entered (a boat, a car): the widgets say it is on the way and never count down to a guess */
  arriveUnknown?: boolean;
  /** home's zone and short name ("UK") when the landing is on another clock: the widgets show the landing at home too */
  homeTz?: string;
  homeName?: string;
  terminal?: string;
  gate?: string;
  /** the gate it had before this one, while it is a change (lib/gateSeen.ts) */
  gateWas?: string;
  seat?: string;
  arriveTerminal?: string;
  baggage?: string;
  /** minutes late (5+), else 0 */
  delayMinutes: number;
  /** live data has said how this flight is doing; without it the widgets say "Scheduled", never "On time" (N254) */
  liveKnown?: boolean;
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
  /** N250: where the plane was last heard, its height and speed (lib/planePosition.ts heardForWidgets) */
  plane?: ReturnType<typeof heardForWidgets>;
  /** N361: past its time and still on the ground at this moment (ms) */
  downAt?: number;
  /** N367: what was heard of it and when (lib/flightFacts.ts) */
  leftAt?: number;
  landedAt?: number;
  diverted?: true;
  divertedTo?: string;
  heardAt?: number;
  /** N363: where the two airports are, so the Watch can ask where the plane is by itself */
  fromAt?: [number, number];
  toAt?: [number, number];
}

type HotelBrief = { name: string; logoKey?: string; stayOdds: number | null; city?: string; zone?: string } | null;

const META_KEY = 'stayodds_trip_plan_meta_v2';
const code = (carrier?: string) => (carrier || '').toUpperCase().replace(/\s+/g, '').replace(/^([A-Z0-9]{2})0*(\d)/, '$1 $2');
const clock = (ms: number | undefined, airport?: string) => {
  const tz = airportTimeZone(airport);
  return ms && tz ? formatInZone(new Date(ms), tz) || undefined : undefined;
};
/** "21:35" + 45 min -> "22:20" (a plain clock, wrapping at midnight) */
const addClock = (hhmm?: string, min = 0) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
  if (!m) return undefined;
  const total = (((Number(m[1]) * 60 + Number(m[2]) + min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
export const airportRegionKey = (airport?: string) => region(airport);
const region = (airport?: string) => {
  const ap = airportByCode(airport);
  const rk = ap ? regionalKeyNear(ap.lat, ap.lng) : null;
  return rk ? rk.replace(/-/g, '_') : undefined;
};

/** the installed app's own widgets draw boats, trains and cars from 1.4.2; on 1.4.1 and before (this code reaches
 *  them over the air) a boat would show as a flight with a plane and "Gate TBC", so they keep flights only */
function boardTakesTransfers(): boolean {
  return atLeastVersion(1, 4, 2);
}

/**
 * The flight for the board: the demo flight while the flight demo plays, else the soonest real flight that hasn't
 * been on the ground for 3 hours yet (any trip). `hotel` gives the name, logo and score of a hotel by id;
 * `photoKey` gives the saved photo's key for a hotel the widgets already have a photo of.
 */
export async function buildFlightBoard(
  hotel: (id?: string) => HotelBrief,
  photoKey: (id?: string) => string | undefined,
  /** N149: only this trip's journeys (a widget set to one trip with Edit Widget) */
  onlyTrip?: string,
  /** nothing asked from the internet: the flight and its timetable, for the widgets' first answer */
  quick = false
): Promise<WidgetFlightBoard | null> {
  const demo = await demoFlightState().catch(() => null);
  if (demo && (!onlyTrip || onlyTrip === 'trip_showcase_asia_maldives')) {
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
      // the demo trip's own TG917 clocks (21:35 to 15:00), the same as its Live Activity: the clocks worked out from
      // the replayed times said something else (QA 12 Dec 2026)
      departTime: addClock(leg.departTime, late) ?? clock(dep, 'LHR'),
      departWas: late ? leg.departTime : undefined,
      arriveTime: addClock(leg.arriveTime, late) ?? clock(demo.arriveAtMs, 'BKK'),
      arriveWas: late ? leg.arriveTime : undefined,
      departEpochMs: dep,
      arriveEpochMs: demo.arriveAtMs,
      terminal: '2',
      gate: demo.gate,
      seat: '11A',
      arriveTerminal: demo.stage === 'landed' ? 'T1' : undefined,
      baggage: demo.baggage,
      delayMinutes: late,
      liveKnown: true,
      hotelName: h?.name ?? 'Capella Bangkok',
      hotelLogoKey: h?.logoKey ?? 'logo_capella',
      stayOdds: h?.stayOdds ?? 92,
      imageKey: photoKey('capella-bangkok'),
      regionKey: 'thailand',
      demo: true,
      plane: demo.stage === 'air' ? demoPlane() : undefined,
      deepLink: 'stayodds://trips',
    };
  }

  const meta = readTripMeta(await AsyncStorage.getItem(META_KEY).catch(() => null));
  const home = await getHomeTimeZone();
  const now = Date.now();
  type Pick = { leg: TransportLeg; hotelId?: string; fromId?: string; dep: number; who?: string; at: number; lands: number; heard?: boolean };
  const real: Pick[] = [];
  // the example trip's next flight (TG917 on the demo trip), used only when there's no real flight: the board stayed
  // on "Add a flight to a trip" while that trip and its Live Activity showed TG917 (QA 12 Dec 2026)
  let demoBest: { leg: TransportLeg; hotelId?: string; dep: number } | null = null;
  // trips that still exist (a deleted trip's plan can stay behind in storage: never its flights)
  let liveTrips: Map<string, string[]> | null = null;
  try {
    const arr = JSON.parse((await AsyncStorage.getItem('stayodds_trip_collections_v1').catch(() => null)) || 'null');
    if (Array.isArray(arr)) liveTrips = new Map(arr.map((x: { id: string; hotelIds?: string[] }) => [x.id, x.hotelIds || []]));
  } catch {}
  for (const [tripId, m] of Object.entries(meta)) {
    if (onlyTrip && tripId !== onlyTrip) continue;
    if (liveTrips ? !liveTrips.has(tripId) : tripId === 'trip_showcase_asia_maldives') continue;
    // a trip whose stops were never moved has no order of its own: its hotels are the order (a one-hotel trip lost its
    // hotel, score and photo here, Oliver 28 Dec 2026)
    const order = orderedStopIds(liveTrips?.get(tripId) || [], m?.order);
    const legs: { leg?: TransportLeg; hotelId?: string; fromId?: string }[] = [
      // each flight of a journey (connections too): the hotel on the one that lands there, the stay left on the first
      ...legFlights(m?.arrivalLeg).map((leg, i, a) => ({ leg, hotelId: i === a.length - 1 ? order[0] : undefined })),
      ...Object.entries(m?.legsByPair || {}).flatMap(([k, l]) => legFlights(l).map((leg, i, a) => ({ leg, hotelId: i === a.length - 1 ? k.split('__')[1] : undefined, fromId: i === 0 ? k.split('__')[0] : undefined }))),
      ...legFlights(m?.departureLeg).map((leg, i) => ({ leg, fromId: i === 0 ? order[order.length - 1] : undefined })),
    ];
    for (const { leg, hotelId, fromId } of legs) {
      if (!leg || !leg.date || !leg.departTime) continue;
      // a flight needs its airports; a boat, seaplane, train or car can go by the places it links
      const isFlight = !leg.mode || leg.mode === 'flight';
      if (isFlight && (!leg.fromCode || !leg.toCode)) continue;
      if (!isFlight && !boardTakesTransfers()) continue;
      const lt = placeLegTimes(leg, home, hotel(fromId?.split('~r')[0])?.zone, hotel(hotelId?.split('~r')[0])?.zone);
      const dep = lt.depart?.getTime();
      if (!dep) continue;
      // gone an hour after it leaves when nobody said when it arrives
      if ((lt.arrive ? lt.arrive.getTime() + 3 * 3600000 : dep + (isFlight ? 7 : 1) * 3600000) < now) continue;
      if (isDemoLeg(leg)) {
        if (!demoBest || dep < demoBest.dep) demoBest = { leg, hotelId, dep };
        continue;
      }
      // as late as it is now, or a delayed one counted as down while still flying
      const word = isFlight ? cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)) : null, seen = applyLiveTimes(lt, word);
      const at = seen.depart?.getTime() ?? dep, lands = seen.arrive?.getTime() ?? at + (isFlight ? 4 : 1) * 3600000;
      real.push({ leg, hotelId, fromId, dep, at, lands, heard: !isFlight || !!heardFacts(word, leg.fromCode, leg.toCode, at, lands, now).landedAt });
    }
  }
  // friends' and family's flights (Family tab) show like any other flight, their name where the hotel would be
  // (Oliver 14 Dec: "it just shows up as a flight")
  for (const leg of await loadFamilyFlights().catch(() => [])) {
    if (!leg.date || !leg.departTime) continue;
    const lt = legTimes(leg, home);
    const dep = lt.depart?.getTime();
    if (!dep) continue;
    const arr = lt.arrive?.getTime() ?? dep + 4 * 3600000;
    if (arr + 3 * 3600000 < now) continue;
    real.push({ leg, dep, who: leg.who, at: dep, lands: arr });
  }
  // one with no known landing is kept longer than three hours after it: the soonest of what is left
  // (an hour after a landing somebody heard a flight makes way, half an hour after one nobody did: FlightFacts in StayOddsSnapshot.swift)
  const pick = (list: Pick[]) => flightNow(list.filter((f) => Math.max(f.lands, heardForWidgets(f.leg.carrier, now)?.at ?? 0) + (f.heard ? 60 : 30) * 60000 > now), now);
  // N367: my own first. A friend's earlier flight took the place of the one I was about to fly; theirs shows while none of mine is
  // under way, just landed or within a week
  const mine = pick(real.filter((f) => !f.who));
  const own = (mine && mine.at - now < 7 * 24 * 3600000 ? mine : pick(real)) ?? real.sort((a, b) => a.dep - b.dep)[0] ?? null;
  const isDemo = !own && !!demoBest;
  const best: Omit<Pick, 'at' | 'lands'> | null = own ?? demoBest;
  if (!best) return null;
  const { leg } = best;
  const flight = !leg.mode || leg.mode === 'flight';
  const planned = placeLegTimes(leg, home, hotel(best.fromId?.split('~r')[0])?.zone, hotel(best.hotelId?.split('~r')[0])?.zone);
  // the same cached, windowed lookup the tent board and the Home card use: no extra calls (never for the example trip,
  // never for a boat or train)
  const live = isDemo || !flight ? null : quick ? cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)) : await fetchLiveFlight(leg.carrier, leg.date, planned.depart, planned.estimated ? undefined : planned.arrive, false, legEnds(leg)).catch(() => null);
  const lt = applyLiveTimes(planned, live);
  const dep = lt.depart?.getTime() ?? best.dep;
  const unknown = !lt.arrive && !flight;
  const arr = lt.arrive?.getTime() ?? dep + (flight ? 4 : 1) * 3600000;
  const hid = best.hotelId?.split('~r')[0];
  const h = hotel(hid);
  const homeSees = Boolean(lt.arriveHome && lt.arriveLocal && lt.arriveHome !== lt.arriveLocal);
  // a transfer with no codes is named by the places either end: the stop it leaves and the stop it takes you to
  const fromPlace = lt.departPlace || hotel(best.fromId?.split('~r')[0])?.city;
  const toPlace = lt.arrivePlace || h?.city;
  const label = ({ seaplane: 'Seaplane', boat: 'Boat', train: 'Train', transfer: 'Transfer' } as Record<string, string>)[leg.mode || ''] || 'Flight';
  const heard: HeardFacts = flight && !isDemo ? heardFacts(live, leg.fromCode, leg.toCode, dep, unknown ? undefined : arr, now) : {};
  const gate = live?.depart.gate || (leg as TransportLeg & { gate?: string }).gate || undefined;
  return {
    id: `${(leg.carrier || leg.mode || '').replace(/\s+/g, '')}|${leg.date}|${leg.departTime}`,
    mode: flight ? undefined : leg.mode,
    flightCode: flight ? code(leg.carrier) : (leg.carrier || '').trim() || label,
    airlineLogoKey: flight ? flightLogoKeys(leg.carrier, null, (c) => !!AIRLINE_LOGO_ASSETS[c]).airlineLogoKey : undefined,
    fromCode: (leg.fromCode || fromPlace || 'FROM').toUpperCase(),
    toCode: (leg.toCode || toPlace || 'TO').toUpperCase(),
    fromCity: fromPlace,
    toCity: toPlace,
    departTime: lt.departLocal?.split(' ')[0] || leg.departTime,
    departWas: lt.departWas?.split(' ')[0],
    arriveTime: lt.arriveLocal?.split(' ')[0] || leg.arriveTime,
    arriveWas: lt.arriveWas,
    departEpochMs: dep,
    arriveEpochMs: arr,
    arriveUnknown: unknown || undefined,
    homeTz: homeSees ? home : undefined,
    homeName: homeSees ? lt.homeName : undefined,
    terminal: live?.depart.terminal || leg.terminal || undefined,
    gate,
    // the same key as the Flights page, so both know the same change
    gateWas: flight && !isDemo ? await gateWasBefore(`${(leg.carrier || '').toUpperCase()}:${leg.date}`, gate) : undefined,
    seat: leg.seat || undefined,
    // "ARRIVES 5" read oddly: a bare number is a terminal, so say T5 (Oliver 13 Dec)
    arriveTerminal: live?.arrive.terminal ? (/^\d+[A-Z]?$/i.test(live.arrive.terminal.trim()) ? `T${live.arrive.terminal.trim()}` : live.arrive.terminal) : undefined,
    baggage: live?.arrive.baggage || undefined,
    delayMinutes: lt.delayMin || 0,
    liveKnown: lt.liveKnown || undefined,
    cancelled: lt.cancelled || undefined,
    hotelName: best.who ? `${best.who}'s flight` : h?.name,
    hotelLogoKey: h?.logoKey,
    stayOdds: h?.stayOdds ?? undefined,
    imageKey: photoKey(hid) ?? (quick ? undefined : await newPlacePhoto(region(leg.toCode))),
    regionKey: region(leg.toCode),
    demo: isDemo || undefined,
    plane: flight && !isDemo && dep < now && arr > now ? heardForWidgets(leg.carrier, now) : undefined,
    ...(flight && !isDemo ? airportsAt(leg.fromCode, leg.toCode) : null),
    ...heard,
    // a delay you have just typed in is news too, as in toLegSnapshot
    heardAt: heard.heardAt ? Math.max(heard.heardAt, manualSetAt(leg.carrier, leg.date)) : undefined,
    downAt: (flight && !isDemo && arr > now ? downForWidgets(leg.carrier, dep, now) : undefined) ?? heard.downAt,
    deepLink: openFlightLink(leg),
  };
}
