import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import type { TransportLeg, TripPlanMeta } from './tripExport';
import { legPairKey } from './tripExport';
import { cacheWidgetPhoto, endAndroidLiveFlightNotification, endTripLiveActivity, liveActivityRunningNow, startAndroidLiveFlightNotification, startTripLiveActivity, updateLiveActivityState } from './widgetSync';
import { regionalPhotoUrl } from './regionalPhotos';

/**
 * The example trip ("Grand Asia & Maldives") gets example flights so the flip clock, boarding passes, landing times
 * and alerts can be seen working. They are marked as demo and never trigger a live flight lookup: live status is only
 * looked up from 8 hours before a real departure, and these are in July 2027.
 */
export const SHOWCASE_ID = 'trip_showcase_asia_maldives';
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
  return withShowcaseDemo(m) ?? m;
}

// ---- Demo Live Activity: shown once, so people can see it working; clearly labelled DEMO and easy to end ----

const DEMO_LIVE_KEY = 'stayodds_demo_live_v1';
const DEMO_LIVE_UNTIL_KEY = 'stayodds_demo_live_until_v1';
/** which demo is on the Lock Screen: 'flight' or 'hotel' (check-in at Capella Bangkok) */
const DEMO_LIVE_KIND_KEY = 'stayodds_demo_live_kind_v1';
export type DemoKind = 'flight' | 'hotel';
const DEMO_MINUTES = 90;
/** TG917's own flight time (11h 25m), the length of every demo stage's flight */
const DEMO_FLIGHT_MINUTES = 685;

/** Start the demo once per install, ~10 seconds into the first session, so it is waiting at the top when the app closes. */
export function scheduleDemoLiveOnce(): void {
  // every launch: a demo card whose demo is over goes (QA 12 Dec 2026: a stale TG917 card stayed on the Lock Screen)
  void endStaleDemoLive();
  AsyncStorage.getItem(DEMO_LIVE_KEY)
    .then((done) => {
      if (done) return;
      setTimeout(() => {
        if (AppState.currentState !== 'active') return; // Apple only allows starting one while the app is open
        void startDemoLive();
      }, 10000);
    })
    .catch(() => undefined);
}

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
      stayOdds: 94,
      nights: 3,
      hotelName: 'Capella Bangkok',
      hotelLogoKey: 'logo_capella',
      airlineLogoKey: 'airline_tg',
      aircraftLogoKey: 'aircraft_boeing',
      aircraft: '777-300ER',
      // N84: seat and terminal for the tiles on the new card
      seat: '11A',
      terminal: '2',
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
  const p: Record<string, unknown> = { delayMinutes: 0, departNew: '', arriveNew: '', cancelled: false };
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
  const hh = new Date(target);
  const checkIn = `${String(hh.getHours()).padStart(2, '0')}:${String(hh.getMinutes()).padStart(2, '0')}`;
  const ok = await startTripLiveActivity({
    tripName: 'Grand Asia & Maldives · demo',
    title: 'Capella Bangkok',
    subtitle: 'Bangkok, Thailand',
    mode: 'checkin',
    deepLink: 'stayodds://hotel/capella-bangkok',
    stayOdds: 94,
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
