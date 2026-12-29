import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import type { TransportLeg, TripPlanMeta } from './tripExport';
import { legPairKey } from './tripExport';
import { planChanged } from './exampleOwn';
import { tidyAllLegSlots } from './legSlots';
import { cacheWidgetPhoto, endAndroidLiveFlightNotification, endTripLiveActivity, liveActivityRunningNow, startAndroidLiveFlightNotification, startTripLiveActivity, updateLiveActivityState } from './widgetSync';
import { regionalPhotoUrl } from './regionalPhotos';

/**
 * The example trip ("Grand Asia & Maldives") gets example flights so the flip clock, boarding passes, landing times
 * and alerts can be seen working. They are marked as demo and never trigger a live flight lookup: live status is only
 * looked up from 8 hours before a real departure, and these are in July 2027.
 */
export const SHOWCASE_ID = 'trip_showcase_asia_maldives';
/** Capella Bangkok's score today, so the demo never says another number than the hotel's own page (it said 94, the page 92) */
let demoScore = 92;
export function setDemoScore(v: number | null | undefined): void {
  if (v) demoScore = v;
}
const DEMO = 'Demo flight: example times';

const leg = (l: Omit<TransportLeg, 'notes'>): TransportLeg => ({ ...l, notes: DEMO });

export const SHOWCASE_DEMO_META: TripPlanMeta = {
  startDate: '2027-07-10',
  order: ['capella-bangkok', 'st-regis-bali', 'the-sira-lombok', 'taaktana-labuan-bajo', 'w-maldives'],
  nightsByHotel: { 'capella-bangkok': 3, 'st-regis-bali': 3, 'the-sira-lombok': 3, 'taaktana-labuan-bajo': 3, 'w-maldives': 4 },
  rateByHotel: {},
  arrivalLeg: leg({ mode: 'flight', carrier: 'TG917', fromCode: 'LHR', toCode: 'BKK', date: '2027-07-09', departTime: '21:35', arriveTime: '15:00', duration: '11h 25m', aircraft: 'B77W' }),
  legsByPair: {
    [legPairKey('capella-bangkok', 'st-regis-bali')]: leg({ mode: 'flight', carrier: 'TG431', fromCode: 'BKK', toCode: 'DPS', date: '2027-07-13', departTime: '09:20', arriveTime: '14:40', duration: '4h 20m', aircraft: 'A333' }),
    [legPairKey('st-regis-bali', 'the-sira-lombok')]: leg({ mode: 'boat', carrier: 'Fast boat', date: '2027-07-16', departTime: '09:00', duration: '2h 30m' }),
    [legPairKey('the-sira-lombok', 'taaktana-labuan-bajo')]: leg({ mode: 'flight', carrier: 'IW 1830', fromCode: 'LOP', toCode: 'LBJ', date: '2027-07-19', departTime: '10:20', arriveTime: '11:45', duration: '1h 25m' }),
    [legPairKey('taaktana-labuan-bajo', 'w-maldives')]: leg({ mode: 'flight', carrier: 'SQ 949', fromCode: 'LBJ', toCode: 'MLE', date: '2027-07-22', departTime: '07:40', arriveTime: '16:10', duration: '11h 30m', aircraft: 'A359' }),
  },
  departureLeg: leg({ mode: 'flight', carrier: 'EK 653', fromCode: 'MLE', toCode: 'LHR', date: '2027-07-26', departTime: '09:00', arriveTime: '18:05', duration: '13h 05m', aircraft: 'B77W' }),
};

/** True for a leg that came from the example trip (so code can skip any network lookup for it). */
export function isDemoLeg(l?: TransportLeg | null): boolean {
  return Boolean(l?.notes && l.notes === DEMO);
}

/** True when somebody made the example trip's plan their own: it is never put away for them (lib/exampleOwn.ts). */
export const examplePlanChanged = (plan?: Partial<TripPlanMeta> | null): boolean => planChanged(plan, SHOWCASE_DEMO_META, DEMO);

/**
 * Adds the example flights to the example trip once, without touching anything the person changed:
 * only when that trip has no transport yet. Returns the updated map, or null when nothing changed.
 */
export function withShowcaseDemo<M extends Record<string, TripPlanMeta>>(map: M): M | null {
  const cur = map[SHOWCASE_ID];
  const hasLegs = cur && (cur.arrivalLeg || cur.departureLeg || Object.keys(cur.legsByPair || {}).length > 0);
  if (hasLegs) return null;
  const merged: TripPlanMeta = cur
    ? {
        ...cur,
        startDate: cur.startDate || SHOWCASE_DEMO_META.startDate,
        order: cur.order?.length ? cur.order : SHOWCASE_DEMO_META.order,
        nightsByHotel: Object.keys(cur.nightsByHotel || {}).length ? cur.nightsByHotel : SHOWCASE_DEMO_META.nightsByHotel,
        legsByPair: SHOWCASE_DEMO_META.legsByPair,
        arrivalLeg: SHOWCASE_DEMO_META.arrivalLeg,
        departureLeg: SHOWCASE_DEMO_META.departureLeg,
      }
    : SHOWCASE_DEMO_META;
  return { ...map, [SHOWCASE_ID]: merged };
}

/**
 * The saved trip plans, read-only, with the example trip's flights filled in when the trip planner has not saved
 * them yet (a new install), so Home shows the same example flight and dates as the planner. Saves nothing.
 */
export function readTripMeta(raw: string | null): Record<string, TripPlanMeta> {
  let m: Record<string, TripPlanMeta> = {};
  try {
    const p = raw ? JSON.parse(raw) : {};
    if (p && typeof p === 'object') m = p;
  } catch {
    m = {};
  }
  // every journey in its right place (a flight home saved as "Getting there"): read-only here, the planner saves it
  return tidyAllLegSlots(withShowcaseDemo(m) ?? m);
}

// ---- Demo Live Activity: played when somebody asks for it; clearly labelled DEMO and easy to end ----

const DEMO_LIVE_KEY = 'stayodds_demo_live_v1';
const DEMO_LIVE_UNTIL_KEY = 'stayodds_demo_live_until_v1';
/** which demo is on the Lock Screen: 'flight' or 'hotel' (check-in at Capella Bangkok) */
const DEMO_LIVE_KIND_KEY = 'stayodds_demo_live_kind_v1';
export type DemoKind = 'flight' | 'hotel';
const DEMO_MINUTES = 90;
/** TG917's own flight time (11h 25m), the length of every demo stage's flight */
const DEMO_FLIGHT_MINUTES = 685;

/**
 * Every launch: a demo card whose demo is over goes (QA 12 Dec 2026: a stale TG917 card stayed on the Lock Screen). The
 * demo flight no longer starts by itself 10 seconds into a new install (Oliver, 26 Dec 2026): only Play starts it.
 */
export function tidyDemoLive(): void {
  void endStaleDemoLive();
}

/** N250: the demo flight's plane, as a real one's push says it: over the Bay of Bengal, an hour and a half from Bangkok */
export function demoPlane(now = Date.now()) {
  return { at: now - 60000, over: 'the Bay of Bengal', altM: 11278, kmh: 903, climbM: 0, left: 1207 };
}
const demoPlaneText = () =>
  JSON.stringify({ flight: 'TG917', ...demoPlane(), lat: 17.9, lng: 90.2, done: 8370, track: 118, aimM: 11278, airKmh: 890, outC: -47, windFrom: 285, windKmh: 38, nose: -37, mach: 0.84, type: 'B77W', source: 'Demo' });

export async function startDemoLive(): Promise<boolean> {
  const target = Date.now() + DEMO_MINUTES * 60000;
  // the trip's own TG917: 21:35 to 15:00, 11 h 25 min, landing when the demo ends. It used to have left 30 minutes ago
  // on a two-hour flight, so the bar, the clocks and the countdown disagreed with the trip (QA 12 Dec 2026)
  const departedAt = target - DEMO_FLIGHT_MINUTES * 60000;
  // never two cards: a demo card left from before (its timer ran out with the app closed) goes first
  await endStaleDemoLive();
  let ok = false;
  // the demo lands in Bangkok, so its card shows Thailand (saved for the Lock Screen first), never the Maldives
  const thaiUrl = regionalPhotoUrl('thailand');
  if (thaiUrl) await cacheWidgetPhoto('r_thailand', thaiUrl);
  const demoImage = thaiUrl ? 'r_thailand' : 'h_capella-bangkok';
  if (Platform.OS === 'ios') {
    ok = await startTripLiveActivity({
      tripName: 'Grand Asia & Maldives · demo',
      title: 'London → Bangkok',
      subtitle: 'Lands 15:00 Bangkok · 09:00 UK',
      flightCode: 'TG917',
      mode: 'flight',
      deepLink: 'stayodds://trips',
      // 1.4.2: the demo shows the weather on the Lock Screen too (a typical Bangkok day)
      ...demoWeather(),
      statusLabel: 'DEMO',
      targetTimestampMs: target,
      // a pretend flight already 30 minutes in, so the plane is on its way along the path
      fromCode: 'LHR',
      toCode: 'BKK',
      fromCity: 'London',
      toCity: 'Bangkok',
      departTime: '21:35',
      arriveTime: '15:00',
      departAtMs: departedAt,
      arriveAtMs: target,
      homeArrive: '09:00 at home',
      imageKey: demoImage,
      regionKey: 'thailand',
      stayOdds: demoScore,
      nights: 3,
      hotelName: 'Capella Bangkok',
      hotelLogoKey: 'logo_capella',
      airlineLogoKey: 'airline_tg',
      aircraftLogoKey: 'aircraft_boeing',
      aircraft: '777-300ER',
      // N84: seat and terminal for the tiles on the new card
      seat: '11A',
      terminal: '2',
      plane: demoPlaneText(),
    });
    await AsyncStorage.setItem(DEMO_STAGE_KEY, '0').catch(() => undefined);
  } else if (Platform.OS === 'android') {
    ok = await startAndroidLiveFlightNotification({
      title: 'DEMO · TG917 London → Bangkok',
      subtitle: 'Lands 15:00 Bangkok · 09:00 UK. End the demo from Home.',
      targetTimestampMs: target,
      deepLink: 'stayodds://trips',
      flightCode: 'TG917',
      fromCode: 'LHR',
      toCode: 'BKK',
      departTime: '21:35',
      arriveTime: '15:00',
      departAtMs: departedAt,
      arriveAtMs: target,
      homeArrive: '09:00 at home',
      imageKey: demoImage,
      tripName: 'Grand Asia & Maldives',
      statusLabel: 'DEMO',
      airlineLogoKey: 'airline_tg',
      aircraftLogoKey: 'aircraft_boeing',
      aircraft: '777-300ER',
      plane: demoPlaneText(),
    });
  }
  await AsyncStorage.setItem(DEMO_LIVE_KEY, '1').catch(() => undefined);
  if (ok) {
    await AsyncStorage.setItem(DEMO_LIVE_UNTIL_KEY, String(target)).catch(() => undefined);
    await AsyncStorage.setItem(DEMO_LIVE_KIND_KEY, 'flight').catch(() => undefined);
    await saveDemoFlightState({ stage: 'air', departAtMs: departedAt, arriveAtMs: target, gate: 'B32' });
  }
  demoListeners.forEach((f) => f());
  return ok;
}

const DEMO_STAGE_KEY = 'stayodds_demo_stage_v1';
/** N84: the demo flight's stages in order (it starts in the air) */
const DEMO_STAGES = ['air', 'landed', 'before', 'boarding', 'delayed'] as const;

/**
 * N84 (iPhone): moves the demo flight's Live Activity to its next stage, so the whole journey can be seen in a minute:
 * in the air, landed (belt 7), three hours before, boarding (gate B32), delayed 45 minutes, then round again.
 */
export async function demoNextStage(): Promise<string | null> {
  const i = (Number((await AsyncStorage.getItem(DEMO_STAGE_KEY)) || '0') + 1) % DEMO_STAGES.length;
  const stage = DEMO_STAGES[i];
  const now = Date.now();
  const min = 60000;
  const p: Record<string, unknown> = { delayMinutes: 0, departNew: '', arriveNew: '', cancelled: false, plane: stage === 'air' ? demoPlaneText() : '' };
  // one flight all the way through (retest 12 Dec: "1h 30m to Bangkok" with 4,639 mi left near Istanbul, gate B32 then
  // TBC): every stage is TG917's own 11 h 25 min, gate B32, and the clocks shown are the trip's 21:35 and 15:00
  const F = DEMO_FLIGHT_MINUTES * min;
  if (stage === 'air') Object.assign(p, { phase: 'air', gate: 'B32', departAtMs: now + DEMO_MINUTES * min - F, arriveAtMs: now + DEMO_MINUTES * min, targetTimestampMs: now + DEMO_MINUTES * min });
  if (stage === 'landed') Object.assign(p, { phase: 'landed', gate: 'B32', departAtMs: now - 8 * min - F, arriveAtMs: now - 8 * min, targetTimestampMs: now - 8 * min, baggage: '7', arriveTerminal: '1' });
  if (stage === 'before') Object.assign(p, { phase: 'before', gate: 'B32', departAtMs: now + 178 * min, arriveAtMs: now + 178 * min + F, targetTimestampMs: now + 178 * min + F });
  if (stage === 'boarding') Object.assign(p, { phase: 'boarding', gate: 'B32', departAtMs: now + 25 * min, arriveAtMs: now + 25 * min + F, targetTimestampMs: now + 25 * min + F });
  if (stage === 'delayed') Object.assign(p, { phase: 'before', gate: 'B32', delayMinutes: 45, departNew: '22:20', arriveNew: '15:45', departAtMs: now + 65 * min, arriveAtMs: now + 65 * min + F, targetTimestampMs: now + 65 * min + F });
  // a delay carries on through take-off and landing (final test 12 Dec: after "Delayed 45m", "In the air" went back
  // to 21:35 and 15:00); a new "3 h before" starts on time again
  if (stage === 'air' || stage === 'landed') {
    const prev = await demoFlightState().catch(() => null);
    if (prev?.delayMinutes && (prev.stage === 'delayed' || prev.stage === 'air')) {
      Object.assign(p, { delayMinutes: prev.delayMinutes, departNew: '22:20', arriveNew: '15:45' });
    }
  }
  // the in-app demo (tent board, flip clock) moves on even when the Lock Screen card can't be updated (card swiped
  // away, Android, simulator), so every stage can be tested in the app (Oliver 11 Dec)
  if (Platform.OS === 'ios') await updateLiveActivityState(p).catch(() => false);
  await AsyncStorage.setItem(DEMO_STAGE_KEY, String(i)).catch(() => undefined);
  await saveDemoFlightState({
    stage,
    departAtMs: p.departAtMs as number,
    arriveAtMs: p.arriveAtMs as number,
    gate: (p.gate as string) || undefined,
    baggage: (p.baggage as string) || undefined,
    delayMinutes: (p.delayMinutes as number) || undefined,
  });
  demoListeners.forEach((f) => f());
  return stage;
}

/**
 * The hotel demo (iPhone): a check-in card for Capella Bangkok, the demo trip's first hotel, checking in at 15:00
 * in about two and a half hours, with its photo, logo and StayOdds score, so people can see the hotel Live Activity
 * and Dynamic Island as well as the flight one. Starting it replaces any running demo.
 */
export async function startDemoHotelLive(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  const target = Date.now() + 150 * 60000;
  // the Capella's own photo saved for the card first, else it showed the Thailand picture (Oliver 20 Dec)
  await cacheWidgetPhoto('h_capella-bangkok', 'https://uncharteditinerary.com/assets/card-photos/capella-bangkok.webp').catch(() => undefined);
  const hh = new Date(target);
  const checkIn = `${String(hh.getHours()).padStart(2, '0')}:${String(hh.getMinutes()).padStart(2, '0')}`;
  const ok = await startTripLiveActivity({
    tripName: 'Grand Asia & Maldives · demo',
    title: 'Capella Bangkok',
    subtitle: 'Bangkok, Thailand',
    mode: 'checkin',
    deepLink: 'stayodds://hotel/capella-bangkok',
      // 1.4.2: the demo shows the weather on the Lock Screen too (a typical Bangkok day)
      ...demoWeather(),
    stayOdds: demoScore,
    statusLabel: 'CHECK-IN',
    targetTimestampMs: target,
    imageKey: 'h_capella-bangkok',
    regionKey: 'thailand',
    nights: 3,
    arrival: 'none',
    arriveTime: checkIn,
    hotelName: 'Capella Bangkok',
    hotelLogoKey: 'logo_capella',
  } as Parameters<typeof startTripLiveActivity>[0]);
  if (ok) {
    await AsyncStorage.setItem(DEMO_LIVE_UNTIL_KEY, String(target)).catch(() => undefined);
    await AsyncStorage.setItem(DEMO_LIVE_KIND_KEY, 'hotel').catch(() => undefined);
  }
  demoListeners.forEach((f) => f());
  return ok;
}

/**
 * The demo flight as the app sees it (Oliver 11 Dec: "the demo flight should act like a real flight and let me check
 * it"): the stage and times last sent to the Lock Screen, so the tent-mode flight board and the rest of the app can
 * follow the demo through Next stage, exactly as they follow a real flight. Null when no demo flight is playing.
 */
export type DemoFlightState = {
  stage: (typeof DEMO_STAGES)[number];
  departAtMs: number;
  arriveAtMs: number;
  gate?: string;
  baggage?: string;
  delayMinutes?: number;
};
const DEMO_FLIGHT_STATE_KEY = 'stayodds_demo_flight_state_v1';
async function saveDemoFlightState(st: DemoFlightState) {
  await AsyncStorage.setItem(DEMO_FLIGHT_STATE_KEY, JSON.stringify(st)).catch(() => undefined);
}
/** the demo flight's current stage, for the Demo card ("live now · Landed") */
export async function demoFlightStageLabel(): Promise<string | null> {
  const st = await demoFlightState();
  if (!st) return null;
  return { air: 'In the air', landed: 'Landed', before: '3 h before', boarding: 'Boarding', delayed: 'Delayed' }[st.stage] ?? null;
}

export async function demoFlightState(): Promise<DemoFlightState | null> {
  if ((await demoLiveKind()) !== 'flight') return null;
  try {
    const raw = await AsyncStorage.getItem(DEMO_FLIGHT_STATE_KEY);
    if (raw) return JSON.parse(raw) as DemoFlightState;
  } catch {}
  // a demo started before this existed: treat it as in the air, landing when the demo ends
  const until = Number((await AsyncStorage.getItem(DEMO_LIVE_UNTIL_KEY).catch(() => null)) || 0);
  return until ? { stage: 'air', departAtMs: until - DEMO_FLIGHT_MINUTES * 60000, arriveAtMs: until } : null;
}

/** Which demo is running, or null. */
export async function demoLiveKind(): Promise<DemoKind | null> {
  if (!(await demoLiveRunning())) return null;
  const k = await AsyncStorage.getItem(DEMO_LIVE_KIND_KEY).catch(() => null);
  return k === 'hotel' ? 'hotel' : 'flight';
}

export async function endDemoLive(): Promise<void> {
  if (Platform.OS === 'ios') await endTripLiveActivity();
  else if (Platform.OS === 'android') await endAndroidLiveFlightNotification();
  await AsyncStorage.removeItem(DEMO_LIVE_UNTIL_KEY).catch(() => undefined);
  demoListeners.forEach((f) => f());
}

export async function demoLiveRunning(): Promise<boolean> {
  const v = await AsyncStorage.getItem(DEMO_LIVE_UNTIL_KEY).catch(() => null);
  const timerSaysLive = Boolean(v && Number(v) > Date.now());
  if (!timerSaysLive) {
    // the demo is over: its card goes too (it stayed on the Lock Screen with times that no longer matched anything)
    if (v) void endStaleDemoLive();
    return false;
  }
  if (Platform.OS !== 'ios') return timerSaysLive;
  // builds with liveActivityRunning ask iOS whether the card is really there (swiped away, reinstalled); older
  // builds (OTA) keep trusting the timer
  const running = liveActivityRunningNow();
  if (running === false) {
    await AsyncStorage.removeItem(DEMO_LIVE_UNTIL_KEY).catch(() => undefined);
    return false;
  }
  return true;
}

/**
 * Ends a demo Live Activity (or Android live notification) whose demo is over: its timer ran out with the app closed,
 * or the card outlived the timer. Real flights' and stays' cards are left alone. Safe to call any time.
 */
export async function endStaleDemoLive(): Promise<void> {
  try {
    const v = await AsyncStorage.getItem(DEMO_LIVE_UNTIL_KEY).catch(() => null);
    if (v && Number(v) > Date.now()) return; // the demo is still playing
    let isDemoCard = Boolean(v);
    if (!isDemoCard && Platform.OS === 'ios') {
      const raw = await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null);
      const cur = raw ? (JSON.parse(raw) as { tripName?: string; statusLabel?: string } | null) : null;
      isDemoCard = Boolean(cur && (/· demo$/.test(cur.tripName || '') || cur.statusLabel === 'DEMO'));
    }
    if (!isDemoCard) return;
    await AsyncStorage.removeItem(DEMO_LIVE_UNTIL_KEY).catch(() => undefined);
    if (Platform.OS === 'ios') await endTripLiveActivity();
    else if (Platform.OS === 'android') await endAndroidLiveFlightNotification();
    demoListeners.forEach((f) => f());
  } catch {
    // nothing to end
  }
}

const demoListeners = new Set<() => void>();
export function onDemoLiveChange(f: () => void): () => void {
  demoListeners.add(f);
  return () => demoListeners.delete(f);
}

/** "TG917|2027-07-09" for every demo flight: live lookups are refused for these, so the demo never uses any. */
const DEMO_FLIGHT_KEYS = new Set(
  [SHOWCASE_DEMO_META.arrivalLeg, SHOWCASE_DEMO_META.departureLeg, ...Object.values(SHOWCASE_DEMO_META.legsByPair)]
    .filter((l): l is TransportLeg => Boolean(l && l.mode === 'flight' && l.carrier && l.date))
    .map((l) => `${String(l.carrier).replace(/\s+/g, '').toUpperCase()}|${l.date}`)
);
export function isDemoFlight(flight?: string | null, date?: string | null): boolean {
  if (!flight || !date) return false;
  return DEMO_FLIGHT_KEYS.has(`${flight.replace(/\s+/g, '').toUpperCase()}|${date}`);
}

// ---- Example day plans for the example trip's journal (Duo book mode, Oliver 12 Dec 2026) ----

/** One thing planned for a day of a trip (a sight, a table for dinner, a tour). Kept on the phone only, never synced. */
export interface DayPlan {
  id: string;
  /** the day, YYYY-MM-DD */
  date: string;
  /** HH:MM, local time; none for "some time that day" */
  time?: string;
  title: string;
  place?: { name: string; lat?: number; lng?: number; address?: string };
  /** an example from the demo trip: shown with an Example tag, never copied into a real trip and never synced */
  demo?: boolean;
}

const dp = (date: string, time: string, title: string, place?: string, lat?: number, lng?: number): DayPlan => ({
  id: `demo_${date}_${time.replace(':', '')}`,
  date,
  time,
  title,
  place: place ? { name: place, lat, lng } : undefined,
  demo: true,
});

/**
 * The example trip's plans, two to four a day, at real places near that night's hotel, so the journal shows how a day
 * fills up. Times are only suggestions; nothing here is a booking and no prices are given.
 */
export const SHOWCASE_DEMO_PLANS: DayPlan[] = [
  // London: the overnight flight out
  dp('2027-07-09', '18:30', 'Check in for TG917', 'Heathrow Terminal 2', 51.4697, -0.4543),
  // Bangkok: Capella Bangkok, on the Chao Phraya
  dp('2027-07-10', '17:00', 'Swim and settle in by the river', 'Capella Bangkok', 13.7206, 100.5137),
  dp('2027-07-10', '19:30', 'Dinner at Côte by Mauro Colagreco', 'Capella Bangkok', 13.7206, 100.5137),
  dp('2027-07-11', '08:30', 'Wat Pho and the Reclining Buddha', 'Wat Pho', 13.7465, 100.4927),
  dp('2027-07-11', '10:30', 'The Grand Palace', 'Grand Palace', 13.75, 100.4913),
  dp('2027-07-11', '15:00', 'Long-tail boat on the Chao Phraya', 'Tha Tien Pier', 13.7462, 100.4904),
  dp('2027-07-11', '18:00', 'Sunset at Wat Arun', 'Wat Arun', 13.7437, 100.4888),
  dp('2027-07-12', '09:30', 'Jim Thompson House', 'Jim Thompson House', 13.7493, 100.5283),
  dp('2027-07-12', '12:30', 'Street food lunch in Chinatown', 'Yaowarat Road', 13.7398, 100.5096),
  dp('2027-07-12', '20:00', 'Dinner at Phra Nakhon', 'Capella Bangkok', 13.7206, 100.5137),
  // Bali: The St. Regis Bali Resort, Nusa Dua
  dp('2027-07-13', '06:30', 'Leave for the airport', 'Suvarnabhumi Airport', 13.69, 100.7501),
  dp('2027-07-13', '17:30', 'Sunset walk on Nusa Dua Beach', 'Nusa Dua Beach', -8.8007, 115.2386),
  dp('2027-07-13', '19:30', 'Dinner at Kayuputi', 'The St. Regis Bali Resort', -8.8007, 115.2386),
  dp('2027-07-14', '08:30', 'Waves at Water Blow', 'Water Blow, Nusa Dua', -8.8003, 115.2349),
  dp('2027-07-14', '11:00', 'Swim at Pandawa Beach', 'Pandawa Beach', -8.8455, 115.187),
  dp('2027-07-14', '17:30', 'Uluwatu Temple and the Kecak fire dance', 'Uluwatu Temple', -8.8291, 115.0849),
  dp('2027-07-15', '07:00', 'Tegallalang Rice Terraces', 'Tegallalang', -8.4337, 115.279),
  dp('2027-07-15', '10:30', 'Sacred Monkey Forest Sanctuary', 'Ubud', -8.5188, 115.2585),
  dp('2027-07-15', '13:00', 'Ubud Palace and the art market', 'Ubud Palace', -8.5069, 115.2625),
  // Lombok: The Sira, on Medana Bay
  dp('2027-07-16', '16:00', 'Swim on Medana Bay', 'The Sira Lombok', -8.361, 116.126),
  dp('2027-07-16', '18:00', 'Sunset over the Gili Islands', 'Medana Bay', -8.361, 116.126),
  dp('2027-07-17', '08:30', 'Boat to Gili Trawangan', 'Gili Trawangan', -8.35, 116.04),
  dp('2027-07-17', '10:30', 'Snorkel with turtles off Gili Meno', 'Gili Meno', -8.35, 116.057),
  dp('2027-07-17', '15:00', 'Cycle round Gili Trawangan', 'Gili Trawangan', -8.35, 116.04),
  dp('2027-07-18', '07:00', 'Tiu Kelep Waterfall', 'Senaru', -8.3026, 116.4069),
  dp('2027-07-18', '09:30', 'Sendang Gile Waterfall', 'Senaru', -8.3058, 116.4064),
  dp('2027-07-18', '12:00', 'Bayan Beleq Mosque', 'Bayan', -8.269, 116.4227),
  // Flores: TA'AKTANA, Labuan Bajo
  dp('2027-07-19', '08:00', 'Leave for the airport', 'Lombok International Airport', -8.7573, 116.2767),
  dp('2027-07-19', '17:30', 'Sunset from Bukit Sylvia', 'Bukit Sylvia, Labuan Bajo', -8.478, 119.877),
  dp('2027-07-20', '06:00', 'Boat to the Padar Island viewpoint', 'Padar Island', -8.6573, 119.5671),
  dp('2027-07-20', '10:00', 'Komodo dragons at Loh Liang', 'Komodo Island', -8.564, 119.5),
  dp('2027-07-20', '13:00', 'Swim at Pink Beach', 'Pink Beach, Komodo', -8.602, 119.521),
  dp('2027-07-20', '15:30', 'Manta rays at Manta Point', 'Makassar Reef', -8.542, 119.6075),
  dp('2027-07-21', '09:00', 'Snorkel at Kelor Island', 'Kelor Island', -8.537, 119.823),
  dp('2027-07-21', '11:30', 'Rangko Cave', 'Rangko Cave', -8.414, 119.951),
  dp('2027-07-21', '18:30', 'Seafood at Kampung Ujung night market', 'Kampung Ujung, Labuan Bajo', -8.496, 119.878),
  // Maldives: W Maldives, Fesdu
  dp('2027-07-22', '05:30', 'Leave for the airport', 'Komodo Airport', -8.4866, 119.889),
  dp('2027-07-22', '19:00', 'Drinks at WET Deck', 'W Maldives', 4.0213, 72.8044),
  dp('2027-07-23', '09:00', 'Snorkel the house reef', 'W Maldives', 4.0213, 72.8044),
  dp('2027-07-23', '13:00', 'Look for whale sharks in South Ari Atoll', 'South Ari Atoll', 3.47, 72.83),
  dp('2027-07-23', '20:00', 'Dinner at FISH', 'W Maldives', 4.0213, 72.8044),
  dp('2027-07-24', '10:00', 'Dive the Fesdu Wreck', 'Fesdu Wreck', 4.02, 72.81),
  dp('2027-07-24', '16:00', 'Picnic on Gaathafushi, the private island', 'Gaathafushi', 4.025, 72.815),
  dp('2027-07-25', '10:00', 'AWAY Spa', 'W Maldives', 4.0213, 72.8044),
  dp('2027-07-25', '17:30', 'Sunset dolphin cruise', 'North Ari Atoll', 4.0213, 72.8044),
  // home
  dp('2027-07-26', '06:30', 'Seaplane to Velana Airport', 'Velana International Airport', 4.1918, 73.529),
];

/** a typical Bangkok day for the demo Lock Screen cards (1.4.2 weather on Live Activities) */
function demoWeather(): { wxTemp: string; wxSymbol: string; wxWords: string } {
  const { usesFahrenheit } = require('./temperature') as typeof import('./temperature');
  return { wxTemp: usesFahrenheit() ? '90°' : '32°', wxSymbol: 'cloud.sun.fill', wxWords: 'Partly cloudy' };
}
