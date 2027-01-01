import { openFlightLink } from './openFlightLink';
import { airportTown } from './legSlots';
import { widgetName } from './widgetName';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDemoLeg } from './demoTrip';
import { autoLiveEnabled } from './liveSettings';
import { AppState, Platform } from 'react-native';
import { getHomeTimeZone, legTimes } from './homeTime';
import { legFlights, type TransportLeg } from './tripExport';
import { cacheWidgetPhoto, hotelBrief, liveActivityRunningNow, runningRoute, startTripLiveActivity } from './widgetSync';
import type { AndroidFlightCard, LiveActivityPayload } from './widgetSync';
import { airportByCode } from './airports';
import { applyLiveTimes, cachedLiveFlight } from './flightStatus';
import { legEnds } from './flightLeg';
import { cardIsOver, heardFacts } from './flightFacts';
import { regionalKeyNear, regionalPhotoUrl } from './regionalPhotos';
import { aircraftShort, flightLogoKeys } from './aircraft';
import { AIRLINE_LOGO_ASSETS } from './airlineLogoAssets';

const META_KEY = 'stayodds_trip_plan_meta_v2';
const COLLECTIONS_KEYS = ['stayodds_trip_collections_v1', 'stayodds_trip_collections'];

/**
 * Puts the next real flight on the Lock Screen / Dynamic Island (used when the Watch's flight timer is started:
 * stayodds://live-flight). Picks the soonest flight that hasn't landed yet across all trips.
 */
export function startNextFlightLive(opts: { auto?: boolean } = {}): Promise<boolean> {
  if (!opts.auto) return nextFlightLive(opts);
  // one at a time: opening the app and a trip being saved can ask at the same moment, and two askings put up two cards
  const run = autoQueue.then(() => nextFlightLive(opts));
  // the next one never waits for ever behind one that got stuck (a photo that would not load)
  autoQueue = Promise.race([run.catch(() => false), new Promise((r) => setTimeout(r, 12000))]);
  return run;
}
let autoQueue: Promise<unknown> = Promise.resolve();
async function nextFlightLive(opts: { auto?: boolean }): Promise<boolean> {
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
    type Coming = { leg: TransportLeg; tripId: string; dep: number; arr?: number; hotelId?: string };
    const coming: Coming[] = [];
    /** every flight in the trips, to tell a card whose flight has been taken out of them */
    const planned = new Set<string>();
    for (const [tripId, m] of Object.entries(meta)) {
      // a deleted trip's plan can stay behind in storage: never its flights
      if (Object.keys(names).length && !names[tripId]) continue;
      // each leg with the hotel it takes you to (none for the flight home)
      const legs: { leg: TransportLeg; hotelId?: string }[] = [
        // connections too: each flight of a journey, the hotel only on the one that lands there
        ...legFlights(m?.arrivalLeg).map((leg, i, a) => ({ leg, hotelId: i === a.length - 1 ? m.order?.[0] : undefined })),
        ...Object.entries(m?.legsByPair || {}).flatMap(([k, l]) => legFlights(l).map((leg, i, a) => ({ leg, hotelId: i === a.length - 1 ? k.split('__')[1] : undefined }))),
        ...legFlights(m?.departureLeg).map((leg) => ({ leg, hotelId: undefined as string | undefined })),
      ];
      for (const { leg, hotelId } of legs) {
        if (leg.mode !== 'flight' || isDemoLeg(leg)) continue;
        planned.add(`${leg.fromCode || ''}|${leg.date || ''}`);
        const lt = legTimes(leg, home);
        const dep = lt.depart?.getTime();
        if (!dep) continue;
        // a landing time before take-off is a bad saved time (a booking email gave BA803 "10:40"): ignore it, or the
        // Lock Screen says "Landed" before the flight leaves (Oliver 13 Dec at Keflavik)
        const arrRaw = lt.arrive && !lt.estimated ? lt.arrive.getTime() : undefined;
        const arr = arrRaw != null && arrRaw > dep ? arrRaw : undefined;
        // N367: by the landing as it is now. A late flight still in the air counted as landed by its timetable, and its card never came back
        const live = cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)), seen = applyLiveTimes(lt, live);
        const lands = seen.arrive && !seen.estimated && arr != null ? seen.arrive.getTime() : arr;
        if (heardFacts(live, leg.fromCode, leg.toCode, dep, lands, now).landedAt || Math.max(lands ?? dep + 3 * 3600000, arr ?? 0) < now) continue;
        coming.push({ leg, tripId, dep, arr, hotelId });
      }
    }
    coming.sort((a, b) => a.dep - b.dep);
    const best = coming[0] as Coming | undefined;
    const put = async (c: Coming) => startTripLiveActivity(await flightLivePayload(c.leg, names[c.tripId] || 'Your trip', c.hotelId, c.dep, c.arr, home));
    if (opts.auto && Platform.OS === 'ios' && raw) {
      const added = await justAdded(coming, planned);
      if (added) return await put(added).then(async (ok) => { if (ok) await noteStarted(added.leg); return ok; });
    }
    // Android starts cards itself, but it remembers each flight it has shown: one taken out and added again never came back (1 Jan 2027)
    if (opts.auto && Platform.OS === 'android' && raw) {
      const added = await justAdded(coming, planned);
      if (added && (await startAndroidFlight(added, names[added.tripId] || 'Your trip', home, now, false))) {
        await noteStarted(added.leg);
        return true;
      }
    }
    if (opts.auto && Platform.OS === 'ios' && liveActivityRunningNow() === true) {
      // the flight was changed or taken out of the trip before it left: its card stayed up, and kept the card of the
      // flight you are really on away (AM 8 over TG910, 29 Dec 2026). The demo's card and stays' cards are left alone.
      const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null)) || 'null') as LiveActivityPayload | null;
      const lands = cur?.arriveAtMs ?? (cur?.departAtMs ?? 0) + 3 * 3600000;
      if (cur?.mode === 'flight' && cur.statusLabel === 'FLIGHT' && cur.flightDate && cur.fromCode && lands > now && !planned.has(`${cur.fromCode}|${cur.flightDate}`)) {
        const { loadFamilyFlights } = require('./familyFlights') as typeof import('./familyFlights');
        // a friend's flight, put up by hand from the Family tab, is not in a trip either
        if (!(await loadFamilyFlights()).some((l) => l.fromCode === cur.fromCode && l.date === cur.flightDate)) {
          const { endTripLiveActivity } = require('./widgetSync') as typeof import('./widgetSync');
          await endTripLiveActivity().catch(() => false);
          if (!best || best.dep - now > 12 * 3600000) return false;
          const ok = await startNextFlightLive();
          if (ok) await AsyncStorage.setItem(`liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`, String(Date.now())).catch(() => undefined);
          return ok;
        }
      }
    }
    // a new version from the store can take the card down with the old one: that is not the person putting it away (29 Dec 2026)
    let updated = false;
    if (opts.auto && Platform.OS === 'ios') {
      const { atLeastVersion, nativeVersion } = require('./nativeVersion') as typeof import('./nativeVersion');
      const last = await AsyncStorage.getItem('stayodds_card_app_version').catch(() => null);
      // 1.8.6 and before kept no note, so no note on 1.8.7 or later is an update too (seen on the test phone)
      updated = last == null ? atLeastVersion(1, 8, 7) : last !== nativeVersion();
      // remembered only once the card is up again (or there is none to bring back): one failed try used up its only chance
      if (last !== nativeVersion() && (!updated || !best || best.dep - now > 12 * 3600000 || liveActivityRunningNow() === true)) await AsyncStorage.setItem('stayodds_card_app_version', nativeVersion()).catch(() => undefined);
    }
    if (!best) return false;
    if (Platform.OS === 'android') return await startAndroidFlight(best, names[best.tripId] || 'Your trip', home, now, !!opts.auto);
    if (opts.auto) {
      // Oliver 11 Dec, flying BA800 in a few hours with nothing on his Lock Screen: the automatic start only ran on
      // the Trips screen with that trip picked. Now any app open within 12 hours of a real flight starts it, once per
      // flight (only marked done once it really started), and never on top of one already showing.
      if (best.dep - now > 12 * 3600000) return false;
      // a hotel's card that is up (since 31 Dec 2026 it comes up by itself) used to keep every flight's card away: the flight goes
      // first now, unless the person put the hotel's up by hand or it is the sample from Settings
      if (liveActivityRunningNow() === true && !(await hotelCardGivesWay(best.dep, now))) {
        // replace a card that's out of date for this flight: started before its flight number was added, or stuck on
        // "Landed" before take-off (Oliver 13 Dec: Lock Screen said "Landed 10:40" while BA803 was still at the gate)
        const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null)) || 'null') as
          | { mode?: string; flightNumber?: string; fromCode?: string; flightDate?: string; departAtMs?: number; arriveAtMs?: number; schedDepartAtMs?: number; schedArriveAtMs?: number; phase?: string | null }
          | null;
        const sameLeg = cur?.mode === 'flight' && cur.fromCode === best.leg.fromCode && cur.flightDate === best.leg.date;
        // a card Apple started by itself (push-to-start) for this flight: the app has no payload for it (or an old
        // flight's), so nothing fed it the gate. Take it on instead of leaving it (Oliver 19 Dec, LO 492 "Gate –").
        // Only when the app knows of no card that could still be showing: none saved, or one for a flight that ended
        // 6+ hours ago. A card's flight number and airports are fixed when it starts, so taking on the card of a
        // flight that has just landed would mix two flights on one card.
        // a card put up with the live times as its timetable takes the same early or late minutes off twice (Oliver's AM 8, 29 Dec
        // 2026): give it the real timetable, for the server too, and let the news move it once
        const base = cur?.schedArriveAtMs ?? cur?.arriveAtMs, leaves = cur?.schedDepartAtMs ?? cur?.departAtMs;
        if (sameLeg && (cur?.flightNumber || '') === (best.leg.carrier || '') && ((best.arr != null && base != null && Math.abs(base - best.arr) >= 60000) || (leaves != null && Math.abs(leaves - best.dep) >= 60000))) {
          const { adoptRunningFlightLive } = require('./widgetSync') as typeof import('./widgetSync');
          return adoptRunningFlightLive(await flightLivePayload(best.leg, names[best.tripId] || 'Your trip', best.hotelId, best.dep, best.arr, home));
        }
        const curOver = cur?.mode === 'flight' && (cur.arriveAtMs ?? (cur.departAtMs ?? 0) + 3 * 3600000) < now - 6 * 3600000;
        if (!sameLeg && (!cur || curOver) && best.dep - now < 12 * 3600000) {
          const { adoptRunningFlightLive } = require('./widgetSync') as typeof import('./widgetSync');
          return adoptRunningFlightLive(await flightLivePayload(best.leg, names[best.tripId] || 'Your trip', best.hotelId, best.dep, best.arr, home));
        }
        // a connection: the card of the flight that just landed makes way for the next flight's card (gate, departure,
        // countdown), as soon as that flight has landed (Oliver 19 Dec in Warsaw: "we have another leg, it should be
        // showing more information about the other leg")
        const curLanded = cur?.mode === 'flight' && !sameLeg && (cur.phase === 'landed' || (cur.arriveAtMs != null && cur.arriveAtMs <= now));
        // the landed card (Welcome, belt) stays while it's useful: swap once the next flight is within 4 hours, or an
        // hour after landing (a next flight that evening or tomorrow shouldn't wipe the belt at the airport)
        const landedAt = cur?.arriveAtMs ?? now;
        if (curLanded && (best.dep - now <= 4 * 3600000 || now - landedAt >= 3600000)) {
          const { endTripLiveActivity } = require('./widgetSync') as typeof import('./widgetSync');
          await endTripLiveActivity().catch(() => false);
          const ok = await startNextFlightLive();
          if (ok) await AsyncStorage.setItem(`liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`, String(Date.now())).catch(() => undefined);
          return ok;
        }
        // a card the trip page put up before 29 Dec 2026 has no flight date, number or airline logo: swap it for the full one
        const bare = cur?.mode === 'flight' && !cur.flightDate && cur.fromCode === best.leg.fromCode && Math.abs((cur.departAtMs ?? 0) - best.dep) < 6 * 3600000;
        const stale =
          bare ||
          sameLeg &&
          ((cur!.flightNumber || '') !== (best.leg.carrier || '') ||
            (cur!.arriveAtMs != null && cur!.departAtMs != null && cur!.arriveAtMs <= cur!.departAtMs) ||
            (cur!.phase === 'landed' && best.dep + 3600000 > now));
        if (!stale) return false;
        const { endTripLiveActivity } = require('./widgetSync') as typeof import('./widgetSync');
        await endTripLiveActivity().catch(() => false);
        const ok = await startNextFlightLive();
        if (ok) await AsyncStorage.setItem(`liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`, String(Date.now())).catch(() => undefined);
        return ok;
      }
      const key = `liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`;
      // Apple ends a card 8 hours after it starts: one started 12 hours ahead was gone four hours before take-off and never
      // came back (29 Dec 2026). Started less than 7.5 hours ago and not showing = put away by hand, so it stays away.
      const began = Number(await AsyncStorage.getItem(key).catch(() => null)) || 0;
      // taking off is news: a card that is not there gets one new start in the air, whenever the last one was (29 Dec 2026)
      const lifted = now > best.dep && began < best.dep;
      if (!updated && !lifted && (began === 1 || now - began < 7.5 * 3600000)) return false;
      const ok = await startNextFlightLive();
      if (ok) await AsyncStorage.setItem(key, String(Date.now())).catch(() => undefined);
      if (ok && updated) await AsyncStorage.setItem('stayodds_card_app_version', (require('./nativeVersion') as typeof import('./nativeVersion')).nativeVersion()).catch(() => undefined);
      return ok;
    }
    return await put(best);
  } catch {
    return false;
  }
}

const cardKey = (l: TransportLeg) => `liveFlightAuto:${l.carrier || ''}:${l.date || ''}:${l.fromCode || ''}`;
const noteStarted = (l: TransportLeg) => AsyncStorage.setItem(cardKey(l), String(Date.now())).catch(() => undefined);
const SEEN_KEY = 'stayodds_flights_seen_v1';

/**
 * A flight put in a trip since the last look, leaving within a day (or up there now): its card comes up at once, as the button's
 * does (Oliver, 1 Jan 2027: "only until I pressed the lock screen did it come"). Only the card of a flight that lands before this one
 * leaves stays. Flights already there the first time are left to the usual rules.
 */
async function justAdded<T extends { leg: TransportLeg; dep: number }>(coming: T[], planned: Set<string>): Promise<T | null> {
  const id = (l: TransportLeg) => `${(l.carrier || '').replace(/\s/g, '').toUpperCase()}|${l.fromCode || ''}|${l.date || ''}`;
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
  // taken out of its trip: put back later it is a new flight, not one whose card was put away
  const gone = keys.filter((k) => k.startsWith('liveFlightAuto:') && !planned.has(`${k.split(':')[3]}|${k.split(':')[2]}`));
  if (gone.length) await AsyncStorage.multiRemove(gone).catch(() => undefined);
  const had = JSON.parse((await AsyncStorage.getItem(SEEN_KEY).catch(() => null)) || 'null') as string[] | null;
  const now = Date.now();
  const fresh = had ? coming.filter((c) => !had.includes(id(c.leg)) && c.dep - now < 24 * 3600000) : [];
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(coming.map((c) => id(c.leg)))).catch(() => undefined);
  const one = fresh[0];
  if (!one) return null;
  if (Platform.OS === 'android') {
    const { androidFlightOn } = require('./widgetSync') as typeof import('./widgetSync');
    const cur = androidFlightOn();
    if (cur && !cur.hidden) {
      if (cur.fromCode === one.leg.fromCode && cur.flightDate === one.leg.date) return null;
      const lands = cur.arriveAtMs ?? (cur.departAtMs ?? 0) + 3 * 3600000;
      if (lands > now && lands <= one.dep) return null;
    }
    return one;
  }
  if (liveActivityRunningNow() === true) {
    const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null)) || 'null') as LiveActivityPayload | null;
    if (cur?.mode === 'flight') {
      if (cur.fromCode === one.leg.fromCode && cur.flightDate === one.leg.date) return null; // its card is up already, by the button
      const lands = cur.arriveAtMs ?? (cur.departAtMs ?? 0) + 3 * 3600000;
      if (lands > now && lands <= one.dep) return null;
    } else if (!(await hotelCardGivesWay(one.dep, now))) return null;
  }
  return one;
}

/** the card that is up is a hotel's, and a flight may take its place */
async function hotelCardGivesWay(dep: number, now: number): Promise<boolean> {
  const cur = JSON.parse((await AsyncStorage.getItem('stayodds_live_payload_v1').catch(() => null)) || 'null') as (LiveActivityPayload & { byHand?: boolean }) | null;
  if (/· demo$/.test(cur?.tripName || '')) return false;
  const route = runningRoute();
  const hotel = route ? !route.fromCode : cur?.mode === 'checkin';
  return hotel && (!cur?.byHand || dep - now < 4 * 3600000);
}

/** the small line on Android's card: the trip's name, or the city it leaves when the name only repeats the flight
 *  ("London to Mexico City" stood right over "to Mexico City", Oliver's Pixel, 29 Dec 2026) */
export function androidCardTrip(tripName: string, toCity?: string, from?: string): string {
  return toCity && from && tripName.toLowerCase().includes(toCity.toLowerCase()) ? from : tripName;
}

/** the Android card for a flight, from the iPhone's payload */
function androidCard(best: { leg: TransportLeg; dep: number; arr?: number }, p: LiveActivityPayload, tripName: string, now: number): AndroidFlightCard {
  return {
    title: `${best.leg.fromCode || ''} → ${best.leg.toCode || ''}`,
    subtitle: p.subtitle || '',
    targetTimestampMs: best.dep > now ? best.dep : best.arr ?? best.dep,
    deepLink: openFlightLink(best.leg),
    flightCode: (best.leg.carrier || '').toUpperCase() || undefined,
    fromCode: best.leg.fromCode,
    toCode: best.leg.toCode,
    departTime: p.departTime,
    arriveTime: p.arriveTime,
    departAtMs: best.dep,
    arriveAtMs: best.arr,
    homeArrive: p.homeArrive,
    imageKey: p.imageKey,
    tripName: androidCardTrip(tripName, p.toCity, p.fromCity),
    statusLabel: 'FLIGHT',
    airlineLogoKey: p.airlineLogoKey,
    aircraftLogoKey: p.aircraftLogoKey,
    aircraft: p.aircraft,
    planePhoto: (require('./planePhotos') as typeof import('./planePhotos')).planePhotoKey(best.leg.carrier, p.aircraft ?? best.leg.aircraft),
    toCity: p.toCity,
    terminal: p.terminal,
    gate: p.gate,
    seat: p.seat,
    hotelName: p.hotelName ? widgetName(p.hotelName) : undefined,
    flightNumber: best.leg.carrier,
    flightDate: best.leg.date,
    schedDepartAtMs: best.dep,
    schedArriveAtMs: best.arr,
  };
}

/**
 * Android: the next real flight as the live flight notification (the plane on a progress bar, a Live Update chip on
 * Android 16), started by itself within 12 hours of take-off, as the iPhone's Lock Screen card is. Before, Android only
 * showed it after a tap on the Flights page, so LO 1285 was never tracked (Oliver 19 Dec). Once per flight, so a
 * notification swiped away stays away; a connection's next flight gets its own once the one before has landed.
 */
async function startAndroidFlight(best: { leg: TransportLeg; dep: number; arr?: number; hotelId?: string }, tripName: string, home: string, now: number, auto: boolean): Promise<boolean> {
  if (auto && best.dep - now > 12 * 3600000) return false;
  // 1.7.12: the phone starts it by itself, with the app closed too (syncAndroidCards)
  if (auto && (require('./widgetSync') as typeof import('./widgetSync')).androidStartsCards()) return false;
  const key = `liveFlightAuto:${best.leg.carrier || ''}:${best.leg.date || ''}:${best.leg.fromCode || ''}`;
  if (auto && (await AsyncStorage.getItem(key).catch(() => null))) return false;
  const p = await flightLivePayload(best.leg, tripName, best.hotelId, best.dep, best.arr, home);
  const { startAndroidLiveFlightNotification } = require('./widgetSync') as typeof import('./widgetSync');
  const ok = await startAndroidLiveFlightNotification(androidCard(best, p, tripName, now)).catch(() => false);
  if (ok && auto) await AsyncStorage.setItem(key, '1').catch(() => undefined);
  return ok;
}

/** when the phone puts a flight's card up by itself: 12 hours before take-off (null once that time has passed) */
export function cardStartsAt(departMs: number, now: number): Date | null {
  const at = departMs - 12 * 3600000;
  return at > now ? new Date(at) : null;
}

function putUpCards(): void {
  void autoLiveEnabled().then((on) => (on ? startNextFlightLive({ auto: true }) : false)).catch(() => false);
  void autoLiveEnabled().then((on) => (on ? registerFlightPushToStart() : undefined)).catch(() => undefined);
  void autoLiveEnabled().then(syncAndroidCards).catch(() => undefined);
}
let tripsSaved: ReturnType<typeof setTimeout> | undefined;
/** a trip was just saved: a flight added within 12 hours of take-off gets its card at once. It waited until StayOdds was opened
 *  again, so the button was needed (Oliver, 31 Dec 2026) */
export function cardsAfterChange(): void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  clearTimeout(tripsSaved);
  // (iOS only lets a card start while the app is on screen)
  tripsSaved = setTimeout(() => { if (AppState.currentState === 'active') putUpCards(); }, 2500);
}

/** Start the next real flight's Live Activity (iPhone) or live flight notification (Android) by itself when the app
 *  opens or comes back to the front. */
export function watchFlightLive(): () => void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return () => undefined;
  const run = () => {
    const { endFarOffFlightLive, healAndroidFlightCard } = require('./widgetSync') as typeof import('./widgetSync');
    void endFarOffFlightLive();
    void healAndroidFlightCard();
    putUpCards();
  };
  const t = setTimeout(run, 2500);
  const sub = AppState.addEventListener('change', (st) => {
    if (st === 'active') run();
    // a trip changed since: its cards are up to date before the app closes
    if (st === 'background') void autoLiveEnabled().then(syncAndroidCards).catch(() => undefined);
  });
  return () => {
    clearTimeout(t);
    sub.remove();
  };
}

/** The Lock Screen card for one flight (used to start it here, and for N137 to hand to Supabase for push-to-start). */
export async function flightLivePayload(leg: TransportLeg, tripName: string, hotelId: string | undefined, dep: number, arr: number | undefined, home: string): Promise<LiveActivityPayload> {
    const dest = hotelBrief(hotelId);
    const lt = legTimes(leg, home);
    // the destination country's photo behind the card (Bangkok → Thailand), saved for the Live Activity first
    const ap = airportByCode(leg.toCode);
    const rk = ap ? regionalKeyNear(ap.lat, ap.lng) : null;
    const rUrl = regionalPhotoUrl(rk);
    if (rk && rUrl) await cacheWidgetPhoto(`r2_${rk}`, rUrl);
    return {
      imageKey: rk && rUrl ? `r2_${rk}` : undefined,
      // the same destination photo is bundled in 1.3.0+, used if the saved copy isn't there
      regionKey: rk ? rk.replace(/-/g, '_') : undefined,
      destCountry: dest?.country,
      tripName: tripName,
      title: `${lt.departPlace || leg.fromCode || ''} → ${lt.arrivePlace || leg.toCode || ''}`,
      subtitle: lt.arriveLocal ? `Lands ${lt.arriveLocal}${lt.arrivePlace ? ` ${lt.arrivePlace}` : ''}` : leg.carrier || '',
      flightCode: [leg.carrier, leg.aircraft ? aircraftShort(leg.aircraft) : null].filter(Boolean).join(' · ') || undefined,
      mode: 'flight',
      deepLink: openFlightLink(leg),
      statusLabel: 'FLIGHT',
      targetTimestampMs: arr ?? dep,
      fromCode: leg.fromCode,
      toCode: leg.toCode,
      // the city on the card ("Welcome to London"), not the time zone's short name (it said "Welcome to UK", 19 Dec)
      fromCity: airportTown(leg.fromCode) || lt.departPlace,
      toCity: airportTown(leg.toCode) || lt.arrivePlace,
      departTime: leg.departTime,
      // the landing time the app worked out, not the one saved: a booking email gave BA803 (17:50 Reykjavik) "10:40",
      // which the app ignores (it shows 20:40) but the Lock Screen and island said "Lands 10:40" (Oliver 13 Dec)
      arriveTime: lt.arriveLocal?.split(' ')[0] || leg.arriveTime,
      departAtMs: dep,
      arriveAtMs: arr,
      // the timetable's own times too: a card put up when news was already in took the 61 minutes off twice, and the pill said
      // 9h 39m for a landing 10h 40m away (Oliver's AM 8, 29 Dec 2026)
      schedDepartAtMs: lt.depart?.getTime(),
      schedArriveAtMs: lt.arrive && !lt.estimated && lt.depart && lt.arrive > lt.depart ? lt.arrive.getTime() : undefined,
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
      ...(dest ? { hotelName: widgetName(dest.name, dest.city), hotelLogoKey: dest.logoKey, stayOdds: dest.stayOdds ?? undefined } : {}),
    };
}

const LIVE_PUSH_URL = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/live-activity-push';
/** the real flights of the next 7 days in time order, each with its Lock Screen card, and the trips' names */
async function comingFlights() {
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
  const flights: { payload: LiveActivityPayload; departAt: number; arriveAt: number | null; leg: TransportLeg; tripId: string }[] = [];
  for (const [tripId, m] of Object.entries(meta)) {
    if (Object.keys(names).length && !names[tripId]) continue;
    const legs: { leg: TransportLeg; hotelId?: string }[] = [
      // connections too: each flight of a journey, the hotel only on the one that lands there
      ...legFlights(m?.arrivalLeg).map((leg, i, a) => ({ leg, hotelId: i === a.length - 1 ? m.order?.[0] : undefined })),
      ...Object.entries(m?.legsByPair || {}).flatMap(([k, l]) => legFlights(l).map((leg, i, a) => ({ leg, hotelId: i === a.length - 1 ? k.split('__')[1] : undefined }))),
      ...legFlights(m?.departureLeg).map((leg) => ({ leg, hotelId: undefined as string | undefined })),
    ];
    for (const { leg, hotelId } of legs) {
      if (leg.mode !== 'flight' || isDemoLeg(leg)) continue;
      const lt = legTimes(leg, home);
      const dep = lt.depart?.getTime();
      // flights from the last 6 hours go too: the server never starts a card for them (it does that only 30+ minutes
      // ahead), but a connection's card waits until the flight before it lands (Oliver 19 Dec, TOS → WAW → LHR)
      if (!dep || dep < now - 6 * 3600000 || dep > now + 7 * 86400000) continue;
      const arrRaw = lt.arrive && !lt.estimated ? lt.arrive.getTime() : undefined;
      const arr = arrRaw != null && arrRaw > dep ? arrRaw : undefined;
      const payload = await flightLivePayload(leg, names[tripId] || 'Your trip', hotelId, dep, arr, home);
      const { flagForCountry, flagForRegion } = require('./regionFlags') as typeof import('./regionFlags');
      const { liveWeatherFor } = require('./widgetSync') as typeof import('./widgetSync');
      // 1.4.2: the weather where it lands, so a card Apple starts by itself has it too
      flights.push({ payload: { ...payload, ...(liveWeatherFor(payload) ?? {}), destFlag: flagForCountry(payload.destCountry) ?? flagForRegion(payload.regionKey) } as LiveActivityPayload, departAt: dep, arriveAt: arr ?? null, leg, tripId });
    }
  }
  flights.sort((a, b) => a.departAt - b.departAt);
  return { flights, names };
}

/** when the next flights land, so a hotel's card waits for them */
export async function comingLandings(): Promise<number[]> {
  const { flights } = await comingFlights();
  return flights.map((f) => f.arriveAt ?? f.departAt + 3 * 3600000);
}

/**
 * N257 (Oliver 28 Dec 2026): Android starts the flight's and the hotel's cards by itself, with the app closed. The phone gets
 * the list and keeps it; switching the live card off empties it.
 */
export async function syncAndroidCards(on: boolean): Promise<void> {
  if (Platform.OS !== 'android') return;
  const { androidStartsCards, saveAndroidLiveSchedule } = require('./widgetSync') as typeof import('./widgetSync');
  if (!androidStartsCards()) return;
  if (!on) return saveAndroidLiveSchedule([], {}, false);
  const { flights, names } = await comingFlights();
  const now = Date.now();
  let landed: number | null = null;
  const list = [];
  for (const f of flights) {
    // a connection's card waits for the flight before it (Oliver 19 Dec, TOS → WAW → LHR)
    const after: number | null = landed != null && landed < f.departAt && landed > f.departAt - 12 * 3600000 ? landed : null;
    landed = f.arriveAt ?? f.departAt + 3 * 3600000;
    if (landed + 2 * 3600000 < now) continue;
    const key = `liveFlightAuto:${f.leg.carrier || ''}:${f.leg.date || ''}:${f.leg.fromCode || ''}`;
    list.push({
      id: `${f.leg.carrier || ''}:${f.leg.date || ''}:${f.leg.fromCode || ''}`,
      startAtMs: Math.max(f.departAt - 12 * 3600000, after ?? 0),
      done: Boolean(await AsyncStorage.getItem(key).catch(() => null)),
      card: androidCard({ leg: f.leg, dep: f.departAt, arr: f.arriveAt ?? undefined }, f.payload, names[f.tripId] || 'Your trip', f.departAt - 1),
    });
  }
  await saveAndroidLiveSchedule(list, names);
}

/**
 * N137 (Oliver 13 Dec, "like Flighty"): hand Supabase the flights in the next 7 days with this iPhone's push-to-start
 * token, so the flight card appears on the Lock Screen by itself about 12 hours before take-off, even if StayOdds isn't
 * opened that day. Builds before 1.4.0 have no token and do nothing. Sent at most once every 6 hours unless a flight
 * changed.
 */
export async function registerFlightPushToStart(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    const { requireOptionalNativeModule } = require('expo-modules-core') as typeof import('expo-modules-core');
    const bridge = requireOptionalNativeModule('StayOddsWidgetBridge') as
      | { liveActivityPushToStartToken?: () => string | null; setLivePushConfig?: (url: string, key: string) => void }
      | null;
    if (!bridge?.liveActivityPushToStartToken) return;
    const { BRAND } = require('./brand') as typeof import('./brand');
    bridge.setLivePushConfig?.(LIVE_PUSH_URL, BRAND.supabasePublishableKey);
    let token: string | null = null;
    for (let i = 0; i < 10 && !token; i++) {
      token = bridge.liveActivityPushToStartToken() ?? null;
      if (!token) await new Promise((r) => setTimeout(r, 1000));
    }
    if (!token) return;
    const { flights } = await comingFlights();
    const now = Date.now();
    const list = flights.slice(0, 6);
    const sig = JSON.stringify([token, list.map((f) => [f.payload.flightCode, f.departAt, f.arriveAt, f.payload.fromCode, f.payload.toCode])]);
    const last = JSON.parse((await AsyncStorage.getItem('stayodds_push_to_start_sent_v2').catch(() => null)) || 'null') as { sig: string; at: number } | null;
    if (last && last.sig === sig && now - last.at < 6 * 3600000) return;
    const res = await fetch(LIVE_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: BRAND.supabasePublishableKey, Authorization: `Bearer ${BRAND.supabasePublishableKey}` },
      body: JSON.stringify({ action: 'register_start', token, flights: list }),
    });
    if (res.ok) await AsyncStorage.setItem('stayodds_push_to_start_sent_v2', JSON.stringify({ sig, at: now })).catch(() => undefined);
  } catch {
    // no network or an older build: the app still starts the card itself when opened
  }
}

