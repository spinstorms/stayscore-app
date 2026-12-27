import { FullPageBar } from './SimplePageBar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, RoutePlane } from '../lib/SystemIcon';
import { Image as ExpoImage, useImage } from 'expo-image';
import { router, Stack } from 'expo-router';
import { DelayChips } from './trips/NextUpBlock';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, BackHandler, Easing, Image, Keyboard, Linking, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text as RawText, TextInput, useWindowDimensions, View } from 'react-native';
import { Modal } from './SheetModal';
import { addFamilyFlight, changeFamilyFlight, loadFamilyFlights, parseFlightDate, removeFamilyFlight } from '../lib/familyFlights';
import { addFlightToTrip, lookupMyFlight, matchTrip, removeFlightFromTrips, type TripMatch } from '../lib/flightTrips';
import { parseBoardingPass, type PassLeg } from '../lib/boardingPass';
import { canReadBoardingPass, canScanBoardingPass, pickBoardingPassCodes, scanBoardingPass } from '../lib/bookingImportNative';
import { airportTown } from '../lib/legSlots';
import { readTripMeta as readMetaForAdd } from '../lib/demoTrip';
import type { TripCollection } from '../lib/store';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import * as Clipboard from 'expo-clipboard';
import ViewShot from 'react-native-view-shot';
import { useFoldablePosture, useRailInsets } from '../lib/layout';
import { shareImageFile } from '../lib/shareImage';
import { useThemeColors } from '../lib/theme';
import { aircraftName } from '../lib/aircraft';
import { airlineProgrammeForCode } from '../lib/airlineStatus';
import { airportByCode, airportCountry, airportTimeZone, estimateFlightMinutes, formatInZone, localTimeToDate, searchAirports, type Airport, flightTimeChange } from '../lib/airports';
import { isDemoLeg, readTripMeta } from '../lib/demoTrip';
import { setFlightBoardOpen } from '../lib/flightBoard';
import { FLIGHT_COLORS, flightStatusColor } from '../lib/flightColors';
import { applyLiveTimes, cachedLiveFlight, flightPlusKey, heldOnGroundByData, holdLine, fetchRouteFlights, routeMissText, useLiveFlight, type LiveFlight, type RouteFlight } from '../lib/flightStatus';
import { awayFromHome, legTimes, useHomeTimeZone, type LegTimes } from '../lib/homeTime';
import { readFlightLink, type FlightLink } from '../lib/flightLink';
import { calendarDaysUntil } from '../lib/countdown';
import { lightImpact } from '../lib/haptics';
import { buildPointsMapLayout } from '../lib/staticRouteMap';
import { Text } from '../lib/TText';
import { FLAG_IMAGES } from '../lib/flagImages';
import { countryName, flagEmoji } from '../lib/regionFlags';
import { useReduceMotion } from '../lib/reduceMotion';
import { allTripLegs, baseHotelId, chainLegs, flightLegKey, type TransportLeg, type TripPlanMeta } from '../lib/tripExport';
import { AirlineBadge } from './AirlineBadge';
import { AirportInside } from './flights/AirportSheet';
import { DelayRights } from './flights/DelayRights';
import { sharedFlightFree } from '../lib/flightPlus';
import { FlightPlusCard } from './flights/FlightPlusCard';
import { NumberFound, leftOn, useFlightNumber } from './flights/NumberFound';
import { RouteNumbers } from './flights/RouteNumbers';
import { OnBoardCard } from './flights/OnBoardCard';
import { ShareLiveSheet } from './flights/ShareLiveSheet';
import { openTravelBoards } from './TravelBoardsButton';
import { WindowSeat } from './flights/WindowSeat';
import { PassportCountries, homeIso } from './flights/CountrySheet';
import { PassportExpiry } from './flights/PassportExpiry';
import { PhotoTripsRow } from './flights/PhotoTrips';
import { placeCountries, usePastPlaces } from '../lib/pastPlaces';
import { FlightHistorySheet } from './flights/FlightHistorySheet';
import { addPastFlights, changePastFlight, loadPastFlights, onPastFlights, removePastFlight } from '../lib/pastFlights';
import PassportGlobe from './PassportGlobe';
import FlightCardMap from './FlightCardMap';
import { placeName as placeUnder, planeOver } from '../lib/planeOver';
import PlaneFacts from './flights/PlaneFacts';
import { planeLastHeard, usePlanePosition } from '../lib/planePosition';
import type { PlaneNow } from '../lib/planeMath';
import { usesMiles } from '../lib/units';
import { openTripWeather, type WxStopInput } from '../lib/weatherDetail';
import { journeyWeatherStops, weatherInputs } from './trips/TripWeatherCard';
import { tripStartDate, tripStopDates } from '../lib/packing';
import { useStayOdds } from '../lib/store';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from 'expo-router';
import { mapLeadingInsetSupported, setMapBottomInset, setMapLeadingInset } from '../lib/widgetSync';
import { tripCardColors } from './trips/tripCardColors';
import type { Hotel } from '../lib/types';
import { StayWeatherLine, useStayWeather, weatherLine } from './StayWeather';
import { TripWeatherTeaser } from './weather/TripWeatherScreen';
import { PressableBounce, Rise } from './Motion';
import { HotelPassport } from './flights/HotelPassport';
import { PassportBook } from './flights/PassportBook';
import { LongestFlights } from './flights/LongestFlights';
import { FlightWalletButton, PassportWalletButton } from './WalletPassButton';
import { addFlightToWallet, flightCanBePass, type WalletPassport } from '../lib/walletPass';
import { t, getLanguage } from '../lib/i18n';
import { prepareSatelliteForRoute } from '../lib/satelliteCorridor';

/**
 * Flights (Oliver 13 Dec: "I want a flights tab ... look as much like Flighty as possible without looking like I'm
 * stealing from Flighty", free on Android and iPhone). Every flight in your trips in one place: the next one as a big
 * dark card (real map with the route, airline, status in the one flight colour, flip-style countdown, terminal, gate,
 * seat, belt), then the rest coming up and the ones you've flown, with your year in the air. Each flight leads to the
 * flight board, the Lock Screen card and Wallet. Pure JS: ships over the air.
 */

const META_KEY = 'stayodds_trip_plan_meta_v2';
const COLLECTIONS_KEYS = ['stayodds_trip_collections_v1', 'stayodds_trip_collections'];
/** follows the app: cream and white in light mode like every other screen, warm dark at night (Oliver 13 Dec:
 * "Why is the flight card in dark mode when the rest of the app is in light mode?") */
const IOS = process.env.EXPO_OS === 'ios';
const WEB = process.env.EXPO_OS === 'web';
const PAD = Platform.OS === 'ios' && Platform.isPad;

type Pal = { BG: string; CARD: string; LINE: string; INK: string; SUB: string; SAND: string; TILE: string; CORAL: string; DOT: string; dark: boolean };
const LIGHT: Pal = { BG: '#FFFFFF', CARD: '#FFFFFF', LINE: '#ECE0D3', INK: '#1B1A17', SUB: '#6B6157', SAND: '#C2410C', TILE: '#F6EFE6', CORAL: '#E8501A', DOT: 'rgba(27,26,23,0.22)', dark: false };
const DARK: Pal = { BG: '#14110F', CARD: '#1F1A17', LINE: 'rgba(255,255,255,0.08)', INK: '#FFFFFF', SUB: '#A9A097', SAND: '#E9D9C4', TILE: 'rgba(255,255,255,0.06)', CORAL: '#FF8B5E', DOT: 'rgba(255,255,255,0.28)', dark: true };
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
const MIN = 60000;

export interface FlightItem {
  key: string;
  leg: TransportLeg;
  tripId: string;
  tripName: string;
  demo: boolean;
  lt: LegTimes;
  dep: number;
  arr: number;
  /** a friend's or family member's flight (Family tab): their name */
  who?: string;
  familyId?: string;
  /** from a history file or an old boarding pass, not a trip (lib/pastFlights.ts) */
  logId?: string;
  /** that history's own minutes late at the gate */
  lateMin?: number;
  /** no times known: noon stands in for sorting and is never shown */
  noTimes?: boolean;
}

function haversineMi(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8;
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function flightMiles(leg: TransportLeg): number | null {
  const a = airportByCode(leg.fromCode);
  const b = airportByCode(leg.toCode);
  return a && b ? Math.round(haversineMi(a, b)) : null;
}

let logMemo: { list: unknown; zone: string; items: FlightItem[] } | null = null;
/** the history from another app and old boarding passes, worked out once per change (a few hundred flights) */
async function logFlightItems(homeZone: string): Promise<FlightItem[]> {
  const list = await loadPastFlights();
  if (logMemo && logMemo.list === list && logMemo.zone === homeZone) return logMemo.items;
  const items: FlightItem[] = [];
  for (const leg of list) {
    const lt = legTimes(leg, homeZone);
    const noon = localTimeToDate(leg.date || '', '12:00', airportTimeZone(leg.fromCode) || homeZone);
    const dep = lt.depart?.getTime() ?? noon?.getTime();
    if (!dep) continue;
    const arrRaw = lt.arrive?.getTime();
    const arr = arrRaw && arrRaw > dep ? arrRaw : dep + (estimateFlightMinutes(leg.fromCode, leg.toCode) ?? 180) * MIN;
    items.push({ key: leg.id, leg, tripId: '', tripName: '', demo: false, lt, dep, arr, logId: leg.id, lateMin: leg.lateMin, noTimes: !lt.depart });
  }
  logMemo = { list, zone: homeZone, items };
  return items;
}

/** every flight in every trip (the example trip's only when you have none of your own) */
export async function loadAllFlights(homeZone: string): Promise<FlightItem[]> {
  const raw = await AsyncStorage.getItem(META_KEY).catch(() => null);
  const meta: Record<string, TripPlanMeta> = readTripMeta(raw);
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
  const out: FlightItem[] = [];
  const seen = new Set<string>();
  let haveNames = false;
  for (const k of COLLECTIONS_KEYS) if (await AsyncStorage.getItem(k).catch(() => null)) haveNames = true;
  for (const [tripId, m] of Object.entries(meta)) {
    // a deleted trip's plan can stay behind in storage: its flights are gone with the trip (17 Dec: a deleted trip's
    // BA 612 still showed in Flights)
    // the example trip's only while that trip is shown (it is off until somebody asks for it, 26 Dec 2026)
    if ((haveNames || tripId === 'trip_showcase_asia_maldives') && !names[tripId]) continue;
    const legs: TransportLeg[] = [
      ...allTripLegs(m),
    ];
    for (const leg of legs) {
      if (!leg || leg.mode !== 'flight' || !leg.fromCode || !leg.toCode) continue;
      const lt = applyLiveTimes(legTimes(leg, homeZone), cachedLiveFlight(leg.carrier, leg.date));
      const dep = lt.depart?.getTime();
      if (!dep) continue;
      const arrRaw = lt.arrive?.getTime();
      const arr = arrRaw && arrRaw > dep ? arrRaw : dep + 3 * 60 * MIN;
      const key = flightLegKey(leg);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, leg, tripId, tripName: names[tripId] || (isDemoLeg(leg) ? 'Example trip' : 'Your trip'), demo: isDemoLeg(leg), lt, dep, arr });
    }
  }
  for (const f of await logFlightItems(homeZone)) if (!seen.has(f.key)) out.push(f);
  const own = out.filter((f) => !f.demo);
  return (own.length ? own : out).sort((a, b) => a.dep - b.dep);
}

/** friends' and family's flights (Family tab, lib/familyFlights.ts) */
export async function loadFamilyFlightItems(homeZone: string): Promise<FlightItem[]> {
  const out: FlightItem[] = [];
  for (const leg of await loadFamilyFlights()) {
    const lt = applyLiveTimes(legTimes(leg, homeZone), cachedLiveFlight(leg.carrier, leg.date));
    const dep = lt.depart?.getTime();
    if (!dep) continue;
    const arrRaw = lt.arrive?.getTime();
    const arr = arrRaw && arrRaw > dep ? arrRaw : dep + 3 * 60 * MIN;
    out.push({ key: `fam-${leg.id}`, leg, tripId: '', tripName: `${leg.who}'s flight`, demo: false, lt, dep, arr, who: leg.who, familyId: leg.id });
  }
  return out.sort((a, b) => a.dep - b.dep);
}

type Stage = 'upcoming' | 'boarding' | 'air' | 'landed' | 'past';
function stageOf(f: FlightItem, now: number, live: LiveFlight | null): Stage {
  if (live?.flightStatus === 'landed' || now >= f.arr) return now - f.arr > 6 * 60 * MIN ? 'past' : 'landed';
  // past the departure time but the flight data hasn't seen a take-off: still on the ground (BA612 18 Dec, runway closed)
  if (now >= f.dep) return heldOnGroundByData(live, f.dep, now) && now < f.dep + 3 * 60 * MIN ? 'boarding' : 'air';
  if (f.dep - now < 45 * MIN) return 'boarding';
  return 'upcoming';
}

function delayOf(live: LiveFlight | null): number {
  return Math.round(live?.depart.delay ?? 0);
}

function statusLabel(stage: Stage, delay: number, cancelled: boolean): string {
  if (cancelled) return 'Cancelled';
  if (stage === 'air') return 'In the air';
  if (stage === 'landed' || stage === 'past') return 'Landed';
  if (stage === 'boarding') return delay >= 5 ? `Boarding · ${delay}m late` : 'Boarding';
  return delay >= 5 ? `Delayed ${delay}m` : 'On time';
}

/** after landing: how late it was, so "Landed" isn't said twice (Oliver's phone, 14 Dec) */
function landedNote(live: { arrive: { delay: number | null } } | null, delay: number, f?: FlightItem): string {
  // a flight from another app's history: only what that app knew, never a guessed "On time"
  if (f?.logId && !live) return f.lateMin == null ? t('Flown') : f.lateMin >= 5 ? t('{n} late', { n: span(f.lateMin * MIN) }) : t('On time');
  const late = live?.arrive.delay != null ? Math.round(live.arrive.delay) : delay;
  return late >= 5 ? `${late >= 60 ? `${Math.floor(late / 60)}h ${String(late % 60).padStart(2, '0')}m` : `${late}m`} late` : 'On time';
}

/** minutes each end is off the timetable, from the flight data's own clocks (real or estimated), else the delay known */
function endDiffs(live: LiveFlight | null, delay: number, known?: number): { depDiff: number; arrDiff: number } {
  const isoMin = (v?: string | null) => (v && v.length >= 16 ? Date.UTC(+v.slice(0, 4), +v.slice(5, 7) - 1, +v.slice(8, 10), +v.slice(11, 13), +v.slice(14, 16)) / MIN : null);
  const between = (a?: number | null, b?: number | null) => (a != null && b != null ? Math.round(a - b) : null);
  const depDiff = between(isoMin(live?.depart.actual) ?? isoMin(live?.depart.estimated), isoMin(live?.depart.scheduled)) ?? delay;
  let arrDiff = between(isoMin(live?.arrive.estimated), isoMin(live?.arrive.scheduled)) ?? Math.round(live?.arrive.delay ?? known ?? 0);
  // the same rule as the times shown (applyLiveTimes): once a flight has taken off late it can make up about 20
  // minutes in the air, not more, so a stale "early" estimate can't win (Oliver 19 Dec, LO 1285: off 39 min late,
  // the page said "LHR 21:37 · 23m Early")
  // Before take-off too, once it leaves 15+ min late (same as applyLiveTimes and the server, one arrival time everywhere)
  if (live?.flightStatus !== 'landed' && depDiff >= 15) arrDiff = Math.max(arrDiff, depDiff - 20, 0);
  return { depDiff, arrDiff };
}

/** "2h 37m", "58m" */
function span(ms: number): string {
  const m = Math.max(0, Math.round(ms / MIN));
  // whole days from a week away, days and hours inside that, so it matches the Departs in banner (Oliver 20 Dec: "in 629h 07m" read badly)
  if (m >= 7 * 1440) return t('{n} days', { n: Math.floor(m / 1440) });
  if (m >= 1440) return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}

/** "16m early", "15m late" or "On time" (within 5 minutes) */
function offsetNote(diff: number): string {
  if (diff <= -5) return t('{n} early', { n: span(-diff * MIN) });
  if (diff >= 5) return t('{n} late', { n: span(diff * MIN) });
  return t('On time');
}

function countdown(ms: number): string {
  const m = Math.max(0, Math.round(ms / MIN));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d > 0) return `${d}d ${String(h).padStart(2, '0')}h`;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function dayParts(f: FlightItem): { mon: string; day: string; wk: string } {
  const zone = airportTimeZone(f.leg.fromCode) || undefined;
  const d = new Date(f.dep);
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: zone }).format(d);
  return { mon: fmt({ month: 'short' }).toUpperCase(), day: fmt({ day: 'numeric' }), wk: fmt({ weekday: 'short' }).toUpperCase() };
}

function clock(at: number, code?: string): string {
  const z = airportTimeZone(code);
  return z ? formatInZone(new Date(at), z).split(' ')[0] : new Date(at).toTimeString().slice(0, 5);
}

/** split-flap style digits: each character on its own dark tile */
function Flaps({ text, size = 30, color }: { text: string; size?: number; color?: string }) {
  const { s, p } = useFS();
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {text.split('').map((ch, i) =>
        ch === ' ' ? (
          <View key={i} style={{ width: size * 0.28 }} />
        ) : /[0-9]/.test(ch) ? (
          <View key={i} style={[s.flap, { width: size * 0.78, height: size * 1.2, borderRadius: size * 0.16 }]}>
            <View style={[s.flapSeam, { top: size * 0.6 }]} />
            <Text style={{ color: color ?? (p.dark ? p.SAND : p.INK), fontFamily: MONO, fontWeight: '800', fontSize: size }}>{ch}</Text>
          </View>
        ) : (
          <Text key={i} style={{ color: p.SUB, fontFamily: MONO, fontWeight: '800', fontSize: size * 0.7, alignSelf: 'center' }}>
            {ch}
          </Text>
        )
      )}
    </View>
  );
}

/** the route as a drawn arc between the two airports, the plane on it where the flight is now (no map tiles) */
function RouteArc({ width, progress, color, from, to, duration }: { width: number; progress: number | null; color: string; from: string; to: string; duration: string }) {
  const { s, p } = useFS();
  const h = 92;
  const pa = { x: 14, y: h - 18 };
  const pb = { x: width - 14, y: h - 18 };
  const c = { x: width / 2, y: -h * 0.55 };
  const at = (t: number) => ({ x: (1 - t) ** 2 * pa.x + 2 * (1 - t) * t * c.x + t * t * pb.x, y: (1 - t) ** 2 * pa.y + 2 * (1 - t) * t * c.y + t * t * pb.y });
  const n = Math.max(16, Math.floor(width / 12));
  const dots = Array.from({ length: n - 1 }, (_, i) => ({ t: (i + 1) / n, ...at((i + 1) / n) }));
  const t = progress ?? 0;
  const plane = at(Math.max(0.03, Math.min(0.97, t)));
  const ahead = at(Math.min(1, Math.max(0.03, t) + 0.01));
  const angle = (Math.atan2(ahead.y - plane.y, ahead.x - plane.x) * 180) / Math.PI;
  return (
    <View style={{ width, height: h + 8, marginTop: 14 }}>
      {dots.map((d, i) => (
        <View key={i} style={{ position: 'absolute', left: d.x - 2.5, top: d.y - 2.5, width: 5, height: 5, borderRadius: 2.5, backgroundColor: progress != null && d.t <= t ? color : p.DOT }} />
      ))}
      {[pa, pb].map((pt, i) => (
        <View key={i} style={{ position: 'absolute', left: pt.x - 7, top: pt.y - 7, width: 14, height: 14, borderRadius: 7, backgroundColor: i === 0 || (progress ?? 0) >= 1 ? color : p.BG, borderWidth: 3, borderColor: color }} />
      ))}
      <View style={{ position: 'absolute', left: plane.x - 17, top: plane.y - 17, width: 34, height: 34, borderRadius: 17, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <RoutePlane size={18} color="#FFFFFF" turn={angle} />
      </View>
      <Text style={[s.arcCode, { left: 0 }]}>{from}</Text>
      <Text style={[s.arcCode, { right: 0, textAlign: 'right' }]}>{to}</Text>
      <Text style={[s.small, { position: 'absolute', left: 0, right: 0, top: h * 0.42, textAlign: 'center' }]}>{duration}</Text>
    </View>
  );
}

/** a city for the title: the leg's place unless it is only a country code like "UK", else the airport's name */
function placeName(place?: string | null, airport?: string | null, code?: string | null): string {
  if (place && place.length > 3) return place;
  // airport names start with the city ("London Heathrow", "Bangkok Suvarnabhumi")
  const first = (airport || '').split(/\s+/)[0];
  return (first && first.length > 2 ? first : airport) || place || code || '';
}

/** one end of the flight, Flighty-like: airport, the time big in the flight's colour, the gate on a badge */
function LegRow({ code, place, time, was, note, color, badge, sub, last, onPlace }: { code: string; place: string; time: string; was?: string | null; note: string; color: string; badge: { k: string; v: string } | null; sub?: string | null; last?: boolean; onPlace?: () => void }) {
  const { s, p } = useFS();
  return (
    <View style={[s.leg, last && { borderBottomWidth: 0 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* the city opens the trip planner at this trip (Oliver 14 Dec: flights open Flights from the planner, and the
            cities here open the planner) */}
        <Pressable
          onPress={onPlace ? () => { lightImpact(); onPlace(); } : undefined}
          disabled={!onPlace}
          accessibilityRole={onPlace ? 'button' : undefined}
          accessibilityHint={onPlace ? t('Opens this trip in the trip planner') : undefined}
          hitSlop={6}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: '100%' }, pressed && { opacity: 0.6 }]}
        >
          <Text style={[s.legPlace, { flexShrink: 1 }]} numberOfLines={1}>
            <Text style={{ color: p.INK, fontWeight: '900' }}>{code}</Text>
            {place ? `  ${place}` : ''}
          </Text>
          {onPlace ? <Ionicons name="chevron-forward" size={13} color={p.SUB} /> : null}
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={[s.legTime, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {time}
          </Text>
          {was ? <Text style={s.was}>{was}</Text> : null}
        </View>
        <Text style={s.small} numberOfLines={2}>
          {[note, sub].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {badge ? (
        <View style={s.badge}>
          <Text style={s.badgeK}>{badge.k}</Text>
          <Text style={s.badgeV} numberOfLines={1} adjustsFontSizeToFit>
            {badge.v}
          </Text>
        </View>
      ) : (
        <View style={[s.badge, { backgroundColor: p.TILE }]}>
          <Text style={[s.badgeK, { color: p.SUB }]}>GATE</Text>
          <Text style={[s.badgeV, { color: p.SUB, fontSize: 16 }]}>TBC</Text>
        </View>
      )}
    </View>
  );
}

function Tile({ label, value, accent, copy, empty, onAdd }: { label: string; value?: string | null; accent?: string; copy?: boolean; /** kept as a space when unknown (Oliver 14 Dec): this line shows instead, and a tap opens the flight to fill it in */ empty?: string; onAdd?: () => void }) {
  const { s, p } = useFS();
  const [done, setDone] = useState(false);
  if (!value) {
    if (!empty) return null;
    const inner = (
      <>
        <Text style={s.tileLabel}>{label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
          {onAdd ? <Ionicons name="add-circle" size={16} color={p.CORAL} /> : null}
          <Text style={[s.tileEmpty, { color: onAdd ? p.CORAL : p.SUB }]} numberOfLines={1}>{empty}</Text>
        </View>
      </>
    );
    return onAdd ? (
      <Pressable style={({ pressed }) => [s.tile, { opacity: pressed ? 0.7 : 1 }]} accessibilityRole="button" accessibilityLabel={empty} onPress={() => { lightImpact(); onAdd(); }}>
        {inner}
      </Pressable>
    ) : (
      <View style={s.tile}>{inner}</View>
    );
  }
  const body = (
    <>
      <View style={s.rowBetween}>
        <Text style={s.tileLabel}>{label}</Text>
        {copy ? <Text style={[s.tileLabel, { color: p.CORAL }]}>{done ? 'COPIED' : 'COPY'}</Text> : null}
      </View>
      <Text style={[s.tileValue, accent ? { color: accent } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </>
  );
  return copy ? (
    <Pressable
      style={s.tile}
      accessibilityRole="button"
      accessibilityLabel={`Copy ${label.toLowerCase()} ${value}`}
      onPress={() => {
        lightImpact();
        void Clipboard.setStringAsync(value).catch(() => undefined);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {body}
    </Pressable>
  ) : (
    <View style={s.tile}>{body}</View>
  );
}

/** the flight's three actions, shared by the card and the Duo's side rail */
function useFlightActions(f: FlightItem, now: number) {
  const live = useLiveFlight(f.leg.carrier, f.leg.date, f.lt.depart, f.lt.arrive);
  const lt = applyLiveTimes(f.lt, live);
  const dep = lt.depart?.getTime() ?? f.dep;
  const arrRaw = lt.arrive?.getTime();
  const arr = arrRaw && arrRaw > dep ? arrRaw : f.arr;
  const stage = stageOf({ ...f, dep, arr }, now, live);
  const gate = live?.depart.gate || (f.leg as TransportLeg & { gate?: string }).gate;
  const terminal = live?.depart.terminal || f.leg.terminal;
  const flightNo = (f.leg.carrier || '').toUpperCase();
  const openBoard = () => {
    lightImpact();
    setFlightBoardOpen(true);
  };
  const lockScreen = async () => {
    lightImpact();
    if (Platform.OS === 'ios') {
      // Apple takes a Lock Screen card down after some hours, and a far-off flight's read "in 548:41:45" (Oliver 24 Dec 2026)
      if (dep - Date.now() > 24 * 3600000) {
        const days = Math.round((new Date(dep).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
        Alert.alert(
          days > 1 ? t('Your flight is in {n} days', { n: days }) : t('Your flight is tomorrow'),
          t('Its Lock Screen card starts when you open StayOdds in the 12 hours before take-off. Until then, the Next flight widget counts the days.'),
        );
        return;
      }
      const { flightLivePayload } = require('../lib/liveFlight') as typeof import('../lib/liveFlight');
      const { startTripLiveActivity, endTripLiveActivity, liveActivityRunningNow } = require('../lib/widgetSync') as typeof import('../lib/widgetSync');
      const { getHomeTimeZone } = require('../lib/homeTime') as typeof import('../lib/homeTime');
      if (liveActivityRunningNow() === true) await endTripLiveActivity().catch(() => false);
      const ok = await startTripLiveActivity(await flightLivePayload(f.leg, f.tripName, undefined, dep, arrRaw && arrRaw > dep ? arrRaw : undefined, await getHomeTimeZone()));
      Alert.alert(ok ? t('On your Lock Screen') : t('Live Activities are off'), ok ? t('{flight} {from} → {to} is on your Lock Screen and in the Dynamic Island.', { flight: flightNo || t('Your flight'), from: f.leg.fromCode ?? '', to: f.leg.toCode ?? '' }) : t('Turn on Live Activities for StayOdds in Settings.'));
    } else {
      const { startAndroidLiveFlightNotification } = require('../lib/widgetSync') as typeof import('../lib/widgetSync');
      const ok = await startAndroidLiveFlightNotification({
        title: `${f.leg.fromCode} → ${f.leg.toCode}`,
        subtitle: lt.arriveLocal ? `Lands ${lt.arriveLocal}` : flightNo,
        targetTimestampMs: stage === 'air' ? arr : dep,
        flightCode: flightNo || undefined,
        fromCode: f.leg.fromCode,
        toCode: f.leg.toCode,
        departTime: lt.departLocal,
        arriveTime: lt.arriveLocal?.split(' ')[0],
        departAtMs: dep,
        arriveAtMs: arr,
        toCity: lt.arrivePlace,
        terminal: terminal || undefined,
        gate: gate || undefined,
        seat: f.leg.seat,
        tripName: f.tripName,
        statusLabel: 'FLIGHT',
        flightNumber: f.leg.carrier,
        flightDate: f.leg.date,
        schedDepartAtMs: f.lt.depart?.getTime(),
        schedArriveAtMs: f.lt.arrive?.getTime(),
      }).catch(() => false);
      Alert.alert(ok ? t('Live flight notification on') : t('Not available'), ok ? t('Your flight is in your notifications with a live countdown.') : t('Allow notifications for StayOdds to see your flight there.'));
    }
  };
  const wallet = async () => {
    lightImpact();
    const w = require('../lib/walletPass') as typeof import('../lib/walletPass');
    const r = await w.addFlightToWallet(f.leg).catch(() => 'failed' as const);
    if (r === 'error' || r === 'failed' || r === 'offline' || r === 'busy') Alert.alert(t('Wallet'), t('The pass could not be made just now. Try again in a minute.'));
  };
  // Apple Wallet on iPhone, Google Wallet on Android
  const canWallet = !f.who && Platform.OS !== 'web' && (require('../lib/walletPass') as typeof import('../lib/walletPass')).flightCanBePass(f.leg);

  return { openBoard, lockScreen, wallet, canWallet };
}

/** a small map over the top of the card with just the flight's line (Oliver 13 Dec: "a map above the card, even if
 * it's just to show the flight lines"). Light map in light mode. Tap opens the trip in the planner. */
function RouteMap({ f, width, height, progress, color, duration }: { f: FlightItem; width: number; height: number; progress: number | null; color: string; duration: string }) {
  const { s, p: pal } = useFS();
  const a = airportByCode(f.leg.fromCode);
  const b = airportByCode(f.leg.toCode);
  const layout = useMemo(
    () => (a && b ? buildPointsMapLayout([{ id: 'a', lat: a.lat, lng: a.lng }, { id: 'b', lat: b.lat, lng: b.lng }], width, height, pal.dark ? 'dark' : 'voyager', 0.64) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [f.key, width, height, pal.dark]
  );
  const open = () => {
    lightImpact();
    router.push({ pathname: '/my-trips', params: { trip: f.tripId } } as never);
  };
  const bg = pal.dark ? '#15181C' : '#EEE7DD';
  if (!layout || layout.points.length < 2) return null;
  const [p, q] = layout.points;
  const mx = (p.x + q.x) / 2;
  const my = (p.y + q.y) / 2;
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const nx = -(q.y - p.y) / (len || 1);
  const ny = (q.x - p.x) / (len || 1);
  const bow = Math.min(50, len * 0.22) * (ny > 0 ? -1 : 1);
  const cx = mx + nx * bow;
  const cy = my + ny * bow;
  const at = (t: number) => ({ x: (1 - t) ** 2 * p.x + 2 * (1 - t) * t * cx + t * t * q.x, y: (1 - t) ** 2 * p.y + 2 * (1 - t) * t * cy + t * t * q.y });
  const n = Math.max(12, Math.floor(len / 7));
  const dots = Array.from({ length: n - 1 }, (_, i) => ({ t: (i + 1) / n, ...at((i + 1) / n) }));
  const plane = at(progress != null ? Math.max(0.03, Math.min(0.97, progress)) : 0.03);
  const ahead = at(Math.min(1, (progress ?? 0.03) + 0.01));
  const angle = (Math.atan2(ahead.y - plane.y, ahead.x - plane.x) * 180) / Math.PI;
  const foot = (
      <View style={s.mapFoot}>
        {duration ? (
          <View style={s.mapChip}>
            <Ionicons name="time-outline" size={13} color={pal.INK} />
            <Text style={s.mapChipText}>{duration}</Text>
          </View>
        ) : <View />}
        <View style={s.mapChip}>
          <Ionicons name="map-outline" size={13} color={pal.INK} />
          <Text style={s.mapChipText}>Open in trip planner</Text>
        </View>
      </View>
  );
  // on the live map only the chips are buttons: the map itself can be dragged and zoomed (Oliver 14 Dec)
  const liveFoot = (
      <View style={s.mapFoot} pointerEvents="box-none">
        {duration ? (
          <View style={s.mapChip}>
            <Ionicons name="time-outline" size={13} color={pal.INK} />
            <Text style={s.mapChipText}>{duration}</Text>
          </View>
        ) : <View />}
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${f.tripName} in the trip planner`} hitSlop={8} style={({ pressed }) => [s.mapChip, pressed && { opacity: 0.7 }]}>
          <Ionicons name="map-outline" size={13} color={pal.INK} />
          <Text style={s.mapChipText}>Open in trip planner</Text>
          <Ionicons name="chevron-forward" size={12} color={pal.INK} />
        </Pressable>
      </View>
  );
  // phones: the live satellite map, like the Passport globe (Oliver 14 Dec); codes sit on the chips in a corner
  if (!WEB && a && b) {
    return (
      <View style={{ width, height, overflow: 'hidden', backgroundColor: '#0B0F14' }}>
        <FlightCardMap from={a} to={b} width={width} height={height} progress={progress} color={color} codes={[f.leg.fromCode || '', f.leg.toCode || '']} dark={!!pal.dark} />
        <View style={{ position: 'absolute', top: 14, left: 14 }} pointerEvents="none">
          <View style={s.mapPill}>
            <Text style={s.mapPillText}>{f.leg.fromCode} → {f.leg.toCode}</Text>
          </View>
        </View>
        {liveFoot}
      </View>
    );
  }
  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${f.tripName} in the trip planner`} style={{ width, height, overflow: 'hidden', backgroundColor: bg }}>
      {layout.tiles.map((tl) => (
        <Image key={tl.key} source={{ uri: tl.url }} style={{ position: 'absolute', left: tl.left, top: tl.top, width: tl.size, height: tl.size }} />
      ))}
      {dots.map((d, i) => (
        <View key={i} style={{ position: 'absolute', left: d.x - 2.5, top: d.y - 2.5, width: 5, height: 5, borderRadius: 2.5, backgroundColor: progress != null && d.t <= progress ? color : pal.dark ? 'rgba(255,255,255,0.85)' : '#1B1A17' }} />
      ))}
      {[
        { pt: p, code: f.leg.fromCode },
        { pt: q, code: f.leg.toCode },
      ].map(({ pt, code }) => (
        <View key={code} style={{ position: 'absolute', left: pt.x - 28, top: pt.y - 32, width: 56, alignItems: 'center' }}>
          <View style={s.mapPill}>
            <Text style={s.mapPillText}>{code}</Text>
          </View>
          <View style={[s.mapDot, { borderColor: color }]} />
        </View>
      ))}
      <View style={{ position: 'absolute', left: plane.x - 15, top: plane.y - 15, width: 30, height: 30, borderRadius: 15, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' }}>
        <RoutePlane size={15} color="#FFFFFF" turn={angle} />
      </View>
      <View style={s.mapFoot}>
        {duration ? (
          <View style={s.mapChip}>
            <Ionicons name="time-outline" size={13} color={pal.INK} />
            <Text style={s.mapChipText}>{duration}</Text>
          </View>
        ) : <View />}
        <View style={s.mapChip}>
          <Ionicons name="map-outline" size={13} color={pal.INK} />
          <Text style={s.mapChipText}>Open in trip planner</Text>
        </View>
      </View>
    </Pressable>
  );
}

function HeroCard({ f, width, mapH, now, noActions, noMap, flat, onClose, closeGap = 0, onRemoved, onShare }: { /** where the card has no Share of its own floating over it */ onShare?: () => void; f: FlightItem; /** a flight was removed, or changed (then its new key) */ onRemoved?: (key?: string) => void; /** room kept at the top right for an X drawn outside the card */ closeGap?: number; width: number; mapH?: number; now: number; noActions?: boolean; /** the card's own close button (Oliver 14 Dec: the X belongs to the card, not the globe) */ onClose?: () => void; /** the map is drawn behind the card, across the screen */ noMap?: boolean; /** inside a panel that already has the corners and edge */ flat?: boolean }) {
  const { s, p } = useFS();
  const live = useLiveFlight(f.leg.carrier, f.leg.date, f.lt.depart, f.lt.arrive);
  const lt = applyLiveTimes(f.lt, live);
  const dep = lt.depart?.getTime() ?? f.dep;
  const arrRaw = lt.arrive?.getTime();
  const arr = arrRaw && arrRaw > dep ? arrRaw : f.arr;
  const item = { ...f, dep, arr };
  const stage = stageOf(item, now, live);
  // flown long ago, from another app's history: its own lateness, no live data
  const old = !!f.logId && !live && stage === 'past';
  const delay = old ? Math.max(0, f.lateMin ?? 0) : delayOf(live);
  const cancelled = live?.flightStatus === 'cancelled';
  const color = flightStatusColor(delay, cancelled);
  const from = airportByCode(f.leg.fromCode);
  const to = airportByCode(f.leg.toCode);
  // where the plane really is, when the free network hears it; else its place goes by the times
  const pos = usePlanePosition(f.leg.carrier, from, to, stage === 'air' && !f.demo, now, (now - dep) / Math.max(1, arr - dep));
  const progress = stage === 'air' ? pos?.part ?? Math.min(1, (now - dep) / (arr - dep)) : stage === 'landed' || stage === 'past' ? 1 : null;
  // save the satellite strip along the route on Wi-Fi in the two days before take-off, for the offline flight map
  // and in the air too, on plane Wi-Fi
  const soon = (stage === 'upcoming' || stage === 'boarding' || stage === 'air') && dep - now < 48 * 3600000;
  useEffect(() => {
    if (soon && !f.demo) void prepareSatelliteForRoute(from, to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soon, f.leg.fromCode, f.leg.toCode]);
  const miles = flightMiles(f.leg);
  const d = dayParts(item);
  const gate = live?.depart.gate || (f.leg as TransportLeg & { gate?: string }).gate;
  const terminal = live?.depart.terminal || f.leg.terminal;
  const belt = live?.arrive.baggage;
  const goal = stage === 'air' ? arr : dep;
  const flightNo = (f.leg.carrier || '').toUpperCase();
  // opens this flight in the trip planner's flight editor (seat, plane, booking code); not for the example trip
  const editLeg = f.demo || !f.tripId ? undefined : () => router.push({ pathname: '/my-trips', params: { trip: f.tripId, edit: flightLegKey(f.leg) } } as never);

  const [changing, setChanging] = useState(false);
  // a flight inside a trip is changed there; any other one right here
  const change = editLeg ?? (f.familyId || f.logId ? () => setChanging(true) : undefined);

  const { openBoard, lockScreen, canWallet } = useFlightActions(f, now);
  // Flighty-style ends (Oliver 19 Dec, LO 492: "15:29 16m Early · 2h 37m ago", "19:05 15m Late · Arrives in 58m"):
  // each end in its own status colour, the timetable time struck through when the real or estimated one differs
  const { depDiff, arrDiff } = old ? { depDiff: 0, arrDiff: f.lateMin ?? 0 } : endDiffs(live, delay, lt.delayMin);
  const depColor = cancelled ? FLIGHT_COLORS.veryLate : flightStatusColor(Math.max(0, depDiff));
  const arrColor = cancelled ? FLIGHT_COLORS.veryLate : flightStatusColor(Math.max(0, arrDiff));
  // your home clock is always on show (Oliver 19 Dec: "the local time where you are from showing at all times ... during
  // the flight and everywhere"): beside each end's time, and now, in the status line
  const homeZone = useHomeTimeZone();
  // the clock at home whenever any part of this flight is on another clock (it was only when landing abroad, so WAW to
  // LHR showed no home time while you sat in Warsaw; Oliver 20 Dec: home time at all times)
  const homeNow = homeZone && awayFromHome(f.leg.fromCode, f.leg.toCode, homeZone) ? `${lt.homeName} ${formatInZone(new Date(now), homeZone).split(' ')[0]}` : null;
  const depNote = old ? t('{n} ago', { n: span(now - dep) }) : [offsetNote(depDiff), stage === 'upcoming' || stage === 'boarding' ? t('in {n}', { n: span(dep - now) }) : t('{n} ago', { n: span(now - dep) })].join(' · ');
  const arrNote = old ? (f.lateMin == null ? '' : offsetNote(f.lateMin)) : [offsetNote(arrDiff), stage === 'landed' || stage === 'past' ? t('Arrived {n} ago', { n: span(now - arr) }) : t('Arrives in {n}', { n: span(arr - now) })].join(' · ');
  // the weather where you land, that day: forecast when it's close, else what that date is usually like (Oliver 14 Dec)
  const arrDay = new Date(arr);
  const arrIso = `${arrDay.getFullYear()}-${String(arrDay.getMonth() + 1).padStart(2, '0')}-${String(arrDay.getDate()).padStart(2, '0')}`;
  const nextIso = (() => {
    const n = new Date(arrDay.getFullYear(), arrDay.getMonth(), arrDay.getDate() + 1);
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  })();
  const arrWx = useStayWeather(to?.lat, to?.lng, stage === 'past' ? undefined : arrIso, nextIso);
  const arrLine = arrWx ? weatherLine(arrWx) : null;
  // the landing as a weather stop: the day you land and the next few, labelled with the flight ("TG 917 lands 16:00")
  const landStop = useMemo<WxStopInput | null>(() => {
    if (stage === 'past' || !to) return null;
    const out = new Date(arr + 4 * 24 * 3600 * 1000);
    const outIso = `${out.getFullYear()}-${String(out.getMonth() + 1).padStart(2, '0')}-${String(out.getDate()).padStart(2, '0')}`;
    const lands = lt.arriveLocal || clock(arr, f.leg.toCode);
    return { key: `land-${to.code}-${arrIso}`, name: placeName(f.lt.arrivePlace, to.name, to.code), lat: to.lat, lng: to.lng, checkIn: arrIso, checkOut: outIso, flight: t('{flight} lands {time}', { flight: flightNo || t('Flight'), time: lands }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage === 'past', to?.code, arrIso, flightNo, lt.arriveLocal]);

  return (
    <View style={[s.hero, { width }, flat && { borderWidth: 0, borderRadius: 0 }]}>
      {noMap ? null : <RouteMap f={f} width={width} height={Math.round(Math.min(WEB ? 240 : 340, Math.max(190, width * (WEB ? 0.36 : 0.46))))} progress={progress} color={color} duration={lt.durationLabel || ''} />}
      <View style={s.heroBody}>
        {/* who and when */}
        {/* like Flighty: the airline and date on one line, the route underneath on one line of its own (Oliver 14 Dec:
            "look at how Flighty did it") */}
        <View style={[s.rowBetween, { alignItems: 'center', gap: 10, paddingRight: closeGap }]}>
          <Text style={[s.small, { flexShrink: 1 }]} numberOfLines={1}>
            {[f.who, flightNo || 'Flight', `${d.wk} ${d.day} ${d.mon}${stage === 'past' && new Date(dep).getFullYear() !== new Date(now).getFullYear() ? ` ${new Date(dep).getFullYear()}` : ''}`].filter(Boolean).join(' · ')}
          </Text>
          {change && !noActions ? (
            <Pressable onPress={() => { lightImpact(); change(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Change this flight')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32, paddingHorizontal: 11, borderRadius: 16, backgroundColor: p.TILE, marginRight: 'auto', opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="pencil" size={13} color={p.INK} />
              <Text style={{ fontSize: 14, fontWeight: '800', color: p.INK }} maxFontSizeMultiplier={1.2}>{t('Edit')}</Text>
            </Pressable>
          ) : null}
          {changing ? <EditFlightSheet f={f} onClose={() => setChanging(false)} onSaved={(k) => { setChanging(false); onRemoved?.(k); }} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <AirlineBadge carrier={f.leg.carrier} height={26} />
            {onClose ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Close the flight')} hitSlop={10} onPress={() => { lightImpact(); onClose(); }} style={({ pressed }) => [s.cardClose, { opacity: pressed ? 0.7 : 1 }]}>
                <Ionicons name="close" size={20} color={p.INK} />
              </Pressable>
            ) : null}
          </View>
        </View>
        {/* Share beside the flight's name, at the top like Flighty, on every device (Oliver, 26 Dec 2026) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: onShare ? 8 : 0 }}>
          <Text style={[s.heroTitle, { marginTop: 4, flex: 1, minWidth: 0 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {placeName(lt.departPlace, from?.name, f.leg.fromCode) + ' to ' + placeName(lt.arrivePlace, to?.name, f.leg.toCode)}
          </Text>
          {onShare ? <ShareFlightButton small onPress={onShare} /> : null}
        </View>

        {/* the one line that matters now, in the flight's colour (inspired by Flighty's status strip, our flip clock) */}
        <View style={[s.banner, { backgroundColor: `${color}1F`, borderColor: `${color}55` }]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={[s.bannerTitle, { color }]}>
              {stage === 'air' ? 'Lands in' : stage === 'landed' || stage === 'past' ? 'Landed' : cancelled ? 'Cancelled' : now >= dep ? t('Waiting to take off') : 'Departs in'}
            </Text>
            <Text style={s.bannerSub} numberOfLines={1}>
              {stage === 'landed' || stage === 'past' ? landedNote(live, delay, f) : statusLabel(stage, delay, cancelled)}
              {homeNow && !old ? ` · ${t('now {time}', { time: homeNow })}` : ''}
              {stage === 'landed' && belt ? ` · bags on belt ${belt}` : ''}
            </Text>
          </View>
          {stage !== 'past' && stage !== 'landed' && !cancelled && !(stage === 'boarding' && now >= dep) ? <Flaps text={countdown(goal - now)} size={24} color={color} /> : <Text style={[s.bannerBig, { color }]}>{f.noTimes ? '' : clock(arr, f.leg.toCode)}</Text>}
        </View>

        {/* "We're delayed" here too (Oliver 18 Dec): from 3 h before the timetable departure until take-off, your own
            delay while the flight data still says on time */}
        {!f.who && !f.demo && !cancelled && f.leg.carrier && f.leg.date && stage !== 'landed' && stage !== 'past' && now > f.dep - 3 * 3600000 && (stage === 'air' || now < f.dep + 3 * 3600000) ? (
          <DelayChips carrier={f.leg.carrier} date={f.leg.date} liveDelay={delay} light={!p.dark} inAir={stage === 'air'} arriveMs={arr} schedArriveMs={arr - Math.round(live?.arrive.delay ?? 0) * 60000} arriveClock={lt.arriveLocal?.split(' ')[0]} />
        ) : null}

        {/* Apple's own Add to Apple Wallet button, with the planner's note: flight details for the Lock Screen, never a
            boarding pass. Right under the status so it's seen without scrolling (Oliver 14 Dec: "higher up") */}
        {/* Wallet is on the card, with its name; its place on the rail went to Share (Oliver 26 Dec 2026) */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          {noActions || old || !canWallet ? null : <FlightWalletButton leg={f.leg} style={{ marginTop: 12, marginBottom: 2, flex: 1 }} />}
        </View>

        {/* the route as a line, the plane along it in the air (no extra map: the trip planner has one) */}
        {pos ? <PlaneNowLine pos={pos} now={now} color={color} worked={live?.arrive.by === 'plane'} /> : stage === 'air' && !f.demo && now < arr ? <PlaneQuiet f={f} from={from} to={to} /> : null}
        {!old && !f.demo && !cancelled && f.leg.carrier && dep - now < 24 * 3600000 && now - arr < 6 * 3600000 ? <OtherTrackers carrier={f.leg.carrier} /> : null}

        <LegRow
          code={f.leg.fromCode || ''}
          onPlace={!f.tripId ? undefined : () => router.push({ pathname: '/my-trips', params: { trip: f.tripId } } as never)}
          place={from?.name || lt.departPlace || ''}
          time={f.noTimes ? '' : lt.departLocal || clock(dep, f.leg.fromCode)}
          was={Math.abs(depDiff) >= 5 && f.leg.departTime ? f.leg.departTime : null}
          note={depNote}
          sub={[lt.departHome ? t('{time} at home', { time: lt.departHome.split(' ')[0] }) : null, gate && terminal ? `${t('Terminal')} ${terminal}` : null, live?.depart.desks && stage !== 'air' && stage !== 'landed' && stage !== 'past' ? t('Check-in desks {n}', { n: live.depart.desks }) : null].filter(Boolean).join(' · ') || null}
          color={depColor}
          badge={gate ? { k: 'GATE', v: gate } : terminal ? { k: 'TERMINAL', v: terminal } : null}
        />
        {old ? null : <AirportInside code={f.leg.fromCode} terminal={terminal} />}
        {lt.durationLabel || miles ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 2 }}>
            <Ionicons name="time-outline" size={15} color={p.SUB} />
            <Text style={s.small}>{[lt.durationLabel, miles ? `${miles.toLocaleString('en-GB')} mi` : null].filter(Boolean).join(' · ')}</Text>
            <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: p.LINE, marginLeft: 6 }} />
          </View>
        ) : null}
        <LegRow
          code={f.leg.toCode || ''}
          onPlace={!f.tripId ? undefined : () => router.push({ pathname: '/my-trips', params: { trip: f.tripId } } as never)}
          place={to?.name || lt.arrivePlace || ''}
          time={f.noTimes ? '' : lt.arriveLocal || clock(arr, f.leg.toCode)}
          was={Math.abs(arrDiff) >= 5 && f.leg.arriveTime ? f.leg.arriveTime : null}
          note={arrNote}
          sub={[lt.arriveHome && lt.diffLabel !== 'same time' ? t('{time} at home', { time: lt.arriveHome }) : null, live?.arrive.terminal ? `${t('Terminal')} ${live.arrive.terminal}` : null, belt && live?.arrive.gate ? `${t('Gate')} ${live.arrive.gate}` : null].filter(Boolean).join(' · ') || null}
          color={arrColor}
          badge={belt ? { k: 'BELT', v: belt } : live?.arrive.gate ? { k: 'GATE', v: live.arrive.gate } : null}
          last
        />
        {old ? null : <AirportInside code={f.leg.toCode} terminal={live?.arrive.terminal} />}
        {old || stage === 'past' ? null : <AirportNews live={live} />}
        {f.demo || old || stage === 'past' ? null : <FlightPlusCard p={p} flightKey={flightPlusKey(f.leg.carrier, f.leg.date)} />}
        {/* your own flight, from the day before until it lands */}
        {!f.who && !old && !cancelled && (stage === 'boarding' || stage === 'air' || (stage === 'upcoming' && dep - now < 24 * 3600000)) ? <OnBoardCard p={p} inAir={stage === 'air'} tripId={f.tripId} onMap={openTravelBoards} /> : null}
        {f.who || f.demo ? null : <DelayRights f={f} lateMin={arrDiff} cancelled={cancelled} />}
        {old || stage === 'past' || stage === 'landed' ? null : <WindowSeat f={f} />}
        {/* the weather where you land, as the trip planner shows it: sky, icon, big temperature; tap for the full page
            (Oliver 20 Dec: "why not have the little preview and you can click on it to get more") */}
        {landStop ? <TripWeatherTeaser title={placeName(f.lt.arrivePlace, to?.name, f.leg.toCode)} stops={[landStop]} heading={t('WEATHER WHEN YOU LAND')} /> : null}
        <View style={s.tiles}>
          {/* seat, plane and booking code always have a space, filled in from the flight's editor in the trip
              (Oliver 14 Dec: "there should be a space for it") */}
          {f.who ? null : <Tile label="SEAT" value={f.leg.seat} empty="Add your seat" onAdd={editLeg} />}
          <Tile label="PLANE" value={live?.aircraft || f.leg.aircraft ? aircraftName(live?.aircraft || f.leg.aircraft) : null} empty={editLeg ? 'Add the plane' : 'Shown when known'} onAdd={editLeg} />
          {f.who ? null : <Tile label="BOOKING CODE" value={f.leg.bookingRef} copy empty="Add the code" onAdd={editLeg} />}
          {landStop ? null : <Tile label={arrLine ? `WEATHER ON LANDING · ${arrLine.tag.toUpperCase()}` : 'WEATHER'} value={arrLine?.text} />}
          <Tile label="TIME CHANGE" value={flightTimeChange(f.leg.fromCode, f.leg.toCode, f.leg.date)} />
        </View>

        {noActions || old ? null : <View style={s.actions}>
          <Action icon="tv-outline" label="Flight board" sub="Full screen" onPress={openBoard} />
          <Action icon={Platform.OS === 'ios' ? 'phone-portrait-outline' : 'notifications-outline'} label={Platform.OS === 'ios' ? 'Lock Screen' : 'Live alert'} sub="Live countdown" onPress={() => void lockScreen()} />
        </View>}
        {f.familyId && !noActions ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert(t('Stop following {name}?', { name: f.who ?? '' }), t('{flight} comes off your Family flights and the widget.', { flight: flightNo || t('This flight') }), [
                { text: t('Cancel'), style: 'cancel' },
                { text: t('Remove'), style: 'destructive', onPress: () => void removeFamilyFlight(f.familyId!).then(() => onRemoved?.()) },
              ])
            }
            style={({ pressed }) => [{ marginTop: 14, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14 }, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="trash-outline" size={16} color={p.SUB} />
            <Text style={[s.small, { fontWeight: '800' }]}>Stop following this flight</Text>
          </Pressable>
        ) : null}
        {f.demo ? <Text style={[s.small, { marginTop: 10 }]}>Example flight from the example trip. Add your own flights in Trips.</Text> : null}
      </View>
    </View>
  );
}

/** delays at a whole American airport, from the FAA, and whose boards the gate and belt come from (27 Dec 2026) */
function AirportNews({ live }: { live: LiveFlight | null | undefined }) {
  const { s, p } = useFS();
  const holds = (live?.holds ?? []).map((h) => ({ line: holdLine(h), why: h.why })).filter((h) => h.line);
  const from = live?.airports ?? [];
  if (!holds.length && !from.length) return null;
  return (
    <View style={{ gap: 8, marginTop: 6 }}>
      {holds.length ? (
        <View accessible style={{ borderRadius: 16, padding: 13, gap: 2, backgroundColor: p.TILE }}>
          {holds.map((h) => (
            <View key={h.line} style={{ flexDirection: 'row', gap: 9 }}>
              <Ionicons name="time" size={19} color="#D97706" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: p.INK }}>{h.line}</Text>
                {h.why ? <Text style={s.small}>{t('Reason: {why}', { why: t(h.why) })}</Text> : null}
              </View>
            </View>
          ))}
          <Text style={[s.small, { marginStart: 28 }]}>{t('From the FAA, about the whole airport and not only this flight.')}</Text>
        </View>
      ) : null}
      {from.map((x) => (
        <Pressable key={x.by} accessibilityRole="link" hitSlop={8} onPress={() => void Linking.openURL(x.url)}>
          <Text style={[s.small, { textDecorationLine: 'underline' }]}>{t('Gate, desks, belt and airport times from {source}.', { source: x.by })}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** the plane's real place in one line, with where it comes from (its network asks to be named) */
/** "Turkmenistan", "the Black Sea": what the plane is over, from where it was really heard */
const overName = (at: { lat: number; lng: number }) => placeUnder(at, t, countryName);
/** in the air with no receiver near enough to hear the plane: say so, and where it was heard last */
function PlaneQuiet({ f, from, to }: { f: FlightItem; from: { lat: number; lng: number } | null | undefined; to: { lat: number; lng: number } | null | undefined }) {
  const { s, p } = useFS();
  const last = planeLastHeard(f.leg.carrier, from, to);
  const home = useHomeTimeZone();
  return (
    <View style={{ marginTop: 14, gap: 3 }} accessible>
      {last ? <Text style={{ fontSize: 17, fontWeight: '900', color: p.INK }}>{t('Last heard over {place} at {time}', { place: overName(last), time: formatInZone(new Date(last.at), home || 'Europe/London').split(' ')[0] })}</Text> : null}
      <Text style={s.small}>{t('No receiver can hear the plane just now, so the map shows where its times put it.')}</Text>
    </View>
  );
}
function PlaneNowLine({ pos, worked, now, color }: { pos: PlaneNow; now: number; /** on time, late or very late, the same as the line on the map */ color: string; /** the landing time comes from the plane's place too */ worked?: boolean }) {
  const { s, p } = useFS();
  const [w, setW] = useState(0);
  const over = planeOver(pos.lat, pos.lng);
  const mi = usesMiles();
  const far = (km: number) => `${Math.round(mi ? km / 1.609344 : km).toLocaleString('en-GB')} ${mi ? 'mi' : 'km'}`;
  return (
    <View style={{ marginTop: 14 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Text style={{ fontSize: 22, fontWeight: '900', letterSpacing: -0.4, color: p.INK, marginBottom: 9 }}>{'iso' in over ? `${flagEmoji(over.iso)} ` : '🌊 '}{t('Over {place} now', { place: overName(pos) })}</Text>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: p.LINE, overflow: 'hidden' }}>
        <View style={{ width: `${pos.part * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      <View style={[s.rowBetween, { marginTop: 8, gap: 12 }]}>
        <Text style={{ fontSize: 16, fontWeight: '800', color: p.INK }}>{t('{n} flown', { n: far(pos.done) })}</Text>
        <Text style={{ fontSize: 16, fontWeight: '800', color: p.INK }}>{t('{n} to go', { n: far(pos.left) })}</Text>
      </View>
      {worked ? <Text style={[s.small, { marginTop: 3 }]}>{t('Landing time worked out from where the plane is.')}</Text> : null}
      <PlaneFacts pos={pos} p={p} width={w} now={now} />
    </View>
  );
}
/** the same flight on the two big trackers: their own pages, opened by you, never read by the app */
function OtherTrackers({ carrier }: { carrier: string }) {
  const { s, p } = useFS();
  const f = carrier.toUpperCase().replace(/\s+/g, '').replace(/^([A-Z0-9]{2})0+(?=\d)/, '$1');
  if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(f)) return null;
  const link = (name: string, url: string) => (
    <Text accessibilityRole="link" onPress={() => { lightImpact(); void Linking.openURL(url).catch(() => undefined); }} style={{ fontWeight: '800', color: p.INK, textDecorationLine: 'underline' }}>{name}</Text>
  );
  return (
    <Text style={[s.small, { marginTop: 10, lineHeight: 22 }]}>
      {t('See this flight on')} {link('Flightradar24', `https://www.flightradar24.com/data/flights/${f.toLowerCase()}`)} · {link('FlightAware', `https://www.flightaware.com/live/flight/${f}`)}
    </Text>
  );
}

/** a plain tile like Flighty's Booking Code and Seat: small dark icon, the name, one line of what it does */
/** the trip's weather stops, from the trip's own flights (you land in Bangkok on the 17th and fly on to Trat on the
 *  20th), so the weather page shows the same stops as the planner */
function flightWeatherStops(flights: FlightItem[], tripId: string): WxStopInput[] {
  const iso = (ms: number) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const fs = flights.filter((f) => f.tripId === tripId).sort((a, b) => a.dep - b.dep);
  const out: WxStopInput[] = [];
  fs.forEach((f, i) => {
    const next = fs[i + 1];
    if (!next && fs.length > 1) return; // the last flight takes you home
    const ap = airportByCode(f.leg.toCode);
    if (!ap) return;
    const checkIn = iso(f.arr);
    const checkOut = next ? next.leg.date || iso(next.dep) : iso(f.arr + 4 * 24 * 3600 * 1000);
    if (checkOut <= checkIn) return;
    out.push({ key: `ap-${ap.code}-${checkIn}`, name: placeName(f.lt.arrivePlace, ap.name, ap.code), lat: ap.lat, lng: ap.lng, checkIn, checkOut });
  });
  // only stays still to come or under way: a finished one has no weather ahead
  const today = iso(Date.now());
  return out.filter((st) => st.checkOut > today);
}

/** the folded Duo's side buttons as one group, like the system's own side bar (Oliver, 26 Dec 2026: "they should be in one
 *  group I think to look better") */
function RailGroup({ children }: { children: React.ReactNode }) {
  const { p } = useFS();
  return (
    <View
      style={{
        width: 54, borderRadius: 27, paddingVertical: 4, alignItems: 'center',
        backgroundColor: p.dark ? '#2B2724' : p.CARD, borderWidth: StyleSheet.hairlineWidth, borderColor: p.dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.14)',
        shadowColor: '#000', shadowOpacity: p.dark ? 0 : 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
      }}
    >
      {children}
    </View>
  );
}

/** one button of that group, inside the sheet's right margin (Oliver 20 Dec, from Flighty: the buttons sit
 *  in the card's own area and ride up and down with it) */
const RAIL_ROW = 48;
function RailRound({ icon, color, label, onPress, children }: { icon?: keyof typeof Ionicons.glyphMap; color?: string; label: string; onPress: () => void; children?: React.ReactNode }) {
  const { p } = useFS();
  return (
    <Pressable
      onPress={() => { lightImpact(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => ({
        width: 46, height: RAIL_ROW, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? (p.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)') : 'transparent',
      })}
    >
      {children ?? <Ionicons name={icon!} size={22} color={color ?? p.INK} />}
    </Pressable>
  );
}

/** a round control in the Flights rail */
/** Share, with its word, right by the flight (Oliver, 26 Dec 2026: "it's not clear that you can share the actual flight tracking") */
function ShareFlightButton({ onPress, style, small }: { onPress: () => void; style?: object; small?: boolean }) {
  return (
    <PressableBounce
      scaleTo={0.95}
      wrapStyle={style as never}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('Share this flight with friends and family')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 7 : 9, height: small ? 40 : 54, borderRadius: 27, paddingHorizontal: small ? 15 : 22, backgroundColor: '#E8501A', ...(small ? null : { shadowColor: '#000', shadowOpacity: 0.24, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 6 }) }}
    >
      <Ionicons name={Platform.OS === 'ios' ? 'share-outline' : 'share-social'} size={small ? 19 : 23} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: small ? 16 : 18, fontWeight: '800' }}>{t('Share')}</Text>
    </PressableBounce>
  );
}

/** the trip planner's Android map button: a 46 point round dark pill with a coloured icon (TripsBuilderScreen top row) */
// text: a short word beside the icon (Oliver 22 Dec: the round Trip, Weather and Wallet buttons were unclear on Android)
function Pill({ icon, color, label, text, onPress, disabled }: { icon: keyof typeof Ionicons.glyphMap; color: string; label: string; text?: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        minWidth: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7, paddingHorizontal: text ? 16 : 0,
        backgroundColor: 'rgba(26, 24, 22, 0.84)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.22)',
        shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
        opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
      })}
    >
      <Ionicons name={icon} size={19} color={color} />
      {text ? <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>{t(text)}</Text> : null}
    </Pressable>
  );
}

function Action({ icon, label, sub, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; sub: string; onPress: () => void }) {
  const { s, p } = useFS();
  return (
    <PressableBounce wrapStyle={{ flex: 1 }} scaleTo={0.95} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.action, { flex: undefined }, pressed && { opacity: 0.85 }]}>
      <View style={s.rowBetween}>
        <Ionicons name={icon} size={22} color={p.INK} />
        <Ionicons name="chevron-forward" size={16} color={p.SUB} />
      </View>
      <Text style={s.actionText} numberOfLines={1}>
        {label}
      </Text>
      <Text style={s.small} numberOfLines={1}>
        {sub}
      </Text>
    </PressableBounce>
  );
}

/** how far off a flight is, as Flighty's list shows it: a big number and its unit */
function until(f: FlightItem, now: number, stage: Stage): { n: string; unit: string } {
  if (stage === 'air') return { n: '✈', unit: 'IN AIR' };
  if (stage === 'landed') return { n: '✓', unit: 'LANDED' };
  if (stage === 'past') {
    const d = Math.round((now - f.arr) / 86400000);
    if (d >= 730) return { n: String(Math.floor(d / 365.25)), unit: 'YEARS AGO' };
    if (d >= 90) return { n: String(Math.floor(d / 30.44)), unit: 'MONTHS AGO' };
    return d < 1 ? { n: '✓', unit: 'TODAY' } : { n: String(d), unit: d === 1 ? 'DAY AGO' : 'DAYS AGO' };
  }
  const m = Math.max(0, Math.round((f.dep - now) / MIN));
  if (m < 60) return { n: String(m), unit: 'MIN' };
  if (m < 48 * 60) return { n: String(Math.floor(m / 60)), unit: Math.floor(m / 60) === 1 ? 'HOUR' : 'HOURS' };
  // calendar days, like the trip card and Home (25 Dec: a flight on the 28th said 2 days here and 3 there)
  return { n: String(calendarDaysUntil(f.leg.date) ?? Math.floor(m / 1440)), unit: 'DAYS' };
}

export function FlightRow({ f, now, selected, onPress }: { f: FlightItem; now: number; selected: boolean; onPress: () => void }) {
  const { s, p } = useFS();
  const live = cachedLiveFlight(f.leg.carrier, f.leg.date);
  // the same live times as the card, so the list and the card never disagree (Oliver's phone, 14 Dec)
  const rlt = applyLiveTimes(f.lt, live);
  const stage = stageOf(f, now, live);
  const delay = delayOf(live);
  const cancelled = live?.flightStatus === 'cancelled';
  const color = stage === 'past' ? p.SUB : flightStatusColor(delay, cancelled);
  // each end in its own colour, as on the card (left early green, landing late amber)
  const ends = endDiffs(live, delay, rlt.delayMin);
  const depC = stage === 'past' || cancelled ? color : flightStatusColor(Math.max(0, ends.depDiff));
  const arrC = stage === 'past' || cancelled ? color : flightStatusColor(Math.max(0, ends.arrDiff));
  const d = dayParts(f);
  const u = until(f, now, stage);
  const from = airportByCode(f.leg.fromCode);
  const to = airportByCode(f.leg.toCode);
  const towns = [placeName(f.lt.departPlace, from?.name, f.leg.fromCode), placeName(f.lt.arrivePlace, to?.name, f.leg.toCode)];
  const title = getLanguage() === 'en' ? `${towns[0]} to ${towns[1]}` : t('from {0} to {1}', { 0: towns[0], 1: towns[1] });
  const iso = (ms: number) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const rowWx = useStayWeather(to?.lat, to?.lng, stage === 'past' ? undefined : iso(f.arr), iso(f.arr + 24 * 3600 * 1000));
  // the weather line comes in after the row is drawn; on the live Android build the row kept its old height and cut the
  // line in half (23 Dec, Pixel Fold), so ask for the room it needs outright
  const { fontScale } = useWindowDimensions();
  const rowMin = Math.round(38 + 78 * Math.max(1, Math.min(fontScale, 1.6)));
  return (
    <PressableBounce scaleTo={0.975} onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, rowWx ? { minHeight: rowMin } : null, selected && { backgroundColor: p.TILE, borderRadius: 14, borderBottomColor: 'transparent' }, pressed && { opacity: 0.75 }, stage === 'past' && { opacity: 0.75 }]}>
      <View style={s.until}>
        <Text style={[s.untilN, (stage === 'air' || stage === 'landed') && { color }]} numberOfLines={1} adjustsFontSizeToFit>
          {u.n}
        </Text>
        <Text style={s.untilU}>{u.unit}</Text>
      </View>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <View style={s.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <AirlineBadge carrier={f.leg.carrier} height={18} />
            {/* Android shrinks to a speck with large text on (it ignores the smallest size), so there it takes a second line */}
            <Text style={[s.small, { flexShrink: 1 }]} numberOfLines={IOS ? 1 : 3} adjustsFontSizeToFit={IOS} minimumFontScale={0.75} maxFontSizeMultiplier={IOS ? undefined : 1.15}>
              {/* no weekday on a past flight there: next to a wide airline logo the month was cut ("WED 23 SE…") */}
              {[(f.leg.carrier || 'Flight').toUpperCase(), `${!IOS && stage === 'past' ? '' : `${d.wk.slice(0, 3)} `}${d.day}${!IOS && stage === 'past' ? '\u00A0' : ' '}${d.mon}${stage === 'past' && new Date(f.dep).getFullYear() !== new Date(now).getFullYear() ? ` ${new Date(f.dep).getFullYear()}` : ''}`].join(' · ')}
            </Text>
          </View>
          <Text style={[s.rowStatus, { color, flexShrink: 0, marginLeft: 8 }]} numberOfLines={1}>
            {stage === 'landed' || stage === 'past' ? landedNote(live, delay, f) : statusLabel(stage, delay, cancelled)}
          </Text>
        </View>
        <Text style={s.rowTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {/* whose flight it is, first and in the Family colour (Family tab) */}
          {f.who ? <Text style={{ color: '#0F766E' }}>{`${f.who}  `}</Text> : null}
          {title}
        </Text>
        {/* when the two times wrap (narrow Android), the gap between the lines isn't counted in the row's height and the
            weather line was cut off (Oliver 20 Dec, Pixel): the space between wrapped lines comes from padding instead */}
        <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 14, rowGap: 0, flexWrap: 'wrap' }}>
          <View style={s.timeChip}>
            <Ionicons name="arrow-up-circle" size={15} color={depC} />
            <Text style={s.chipCode}>{f.leg.fromCode}</Text>
            <Text style={[s.chipTime, { color: depC }]}>{f.noTimes ? '' : rlt.departLocal || clock(f.dep, f.leg.fromCode)}</Text>
          </View>
          <View style={s.timeChip}>
            <Ionicons name="arrow-down-circle" size={15} color={arrC} />
            <Text style={s.chipCode}>{f.leg.toCode}</Text>
            <Text style={[s.chipTime, { color: arrC }]}>{f.noTimes ? '' : rlt.arriveLocal || clock(f.arr, f.leg.toCode)}</Text>
          </View>
        </View>
        {/* the weather where it lands, like the stays in the trip planner (Oliver 20 Dec) */}
        {stage === 'past' ? null : <StayWeatherLine wx={rowWx} ink={p.INK} sub={p.SUB} size={12.5} />}
      </View>
    </PressableBounce>
  );
}

/** time on the ground between two flights that meet at one airport (Flighty's connection line, made simple) */
function Connection({ a, b }: { a: FlightItem; b: FlightItem }) {
  const { s, p } = useFS();
  const gap = b.dep - a.arr;
  if (a.leg.toCode !== b.leg.fromCode || gap <= 0 || gap > 24 * 60 * MIN) return null;
  const mins = Math.round(gap / MIN);
  const tight = mins < 60;
  const long = mins > 6 * 60;
  const label = tight ? 'Tight connection' : long ? 'Long connection' : 'Connection';
  return (
    <View style={s.conn}>
      <View style={[s.connLine, { backgroundColor: p.LINE }]} />
      <Ionicons name="time-outline" size={14} color={tight ? '#DC2626' : p.SUB} />
      <Text style={[s.small, { color: tight ? '#DC2626' : p.SUB }]}>
        {t('{0} at {1}', { 0: hm(gap), 1: a.leg.toCode ?? '' })} · {t(label)}
      </Text>
    </View>
  );
}

/** a card with one smooth gradient, light in the top right corner to deep in the bottom left (Oliver 23 Dec: no visible
 * rings). React Native draws it itself, on iPhone and Android. */
export function GlowCard({ light, base, deep, children, style }: { light: string; base: string; deep: string; children: React.ReactNode; style?: object }) {
  const { s } = useFS();
  const css = `linear-gradient(to bottom left, ${light} 0%, ${base} 45%, ${deep} 100%)`;
  return <View style={[s.glowCard, { backgroundColor: base, backgroundImage: css, experimental_backgroundImage: css } as never, style]}>{children}</View>;
}

/** one 0 to 1 run when a card appears; already at 1 when the phone asks for less motion */
function useArrive(ms: number): Animated.Value {
  const still = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) {
      v.setValue(1);
      return;
    }
    const run = Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [still, v, ms]);
  return v;
}

const FLAP_COLS = 24;
/** one empty row on top and one empty column each side, clear of the card's round corners, then up to four flights */
const FLAP_ROWS = 5;
const FLAP_H = 20;
const FLAP_GAP = 2;
const FLAP_ROLL = 'ABCDEFGHIJKLMNOPRSTUVWY0123456789';
/** an airport departure board across the top of the flight log, spelling out your own flights: time, city, flight number.
 * The letters roll and settle from left to right as the card appears; below it empty tiles fade out behind the numbers
 * (Oliver 23 Dec, from Flighty's Passport page: "looked cool"). Only decoration: screen readers skip it. */
const DepartureBoard = React.memo(function DepartureBoard({ lines }: { lines: string[] }) {
  const still = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [tick, setTick] = useState(0);
  const last = FLAP_COLS + FLAP_ROWS * 3 + 6;
  useEffect(() => {
    if (still || !width) return;
    const id = setInterval(() => setTick((n) => { if (n >= last) clearInterval(id); return n + 1; }), 45);
    return () => clearInterval(id);
  }, [still, width, last]);
  const w = (width - FLAP_GAP * (FLAP_COLS - 1)) / FLAP_COLS;
  const letter = (x: number, y: number): string => {
    const ch = lines[y - 1]?.[x - 1] ?? ' ';
    if (still || ch === ' ') return ch;
    const settles = x + y * 3 + 6;
    if (tick >= settles) return ch;
    return tick < settles - 9 ? ' ' : FLAP_ROLL[(tick * 7 + x * 5 + y * 11) % FLAP_ROLL.length];
  };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {width
        ? Array.from({ length: lines.length + 7 }, (_, y) => (
            <View key={y} style={{ flexDirection: 'row', gap: FLAP_GAP, marginBottom: FLAP_GAP, opacity: y <= lines.length ? 1 : 0.62 - (y - lines.length - 1) * 0.1 }}>
              {Array.from({ length: FLAP_COLS }, (_c, x) => (
                <View key={x} style={{ width: w, height: FLAP_H, borderRadius: 3.5, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(60,12,0,0.3)' }}>
                  {y <= lines.length ? <RawText allowFontScaling={false} style={{ color: '#FFE3CF', fontFamily: MONO, fontSize: Math.min(15, w * 0.95), lineHeight: FLAP_H, fontWeight: '700', includeFontPadding: false }}>{letter(x, y)}</RawText> : null}
                  {y <= lines.length ? <View style={{ position: 'absolute', left: 0, right: 0, top: FLAP_H / 2 - 0.5, height: 1, backgroundColor: 'rgba(90,24,4,0.55)' }} /> : null}
                </View>
              ))}
            </View>
          ))
        : null}
    </View>
  );
});

/** the countries you flew to and from, as round flags */
function FlagRow({ isos, onPick }: { isos: string[]; onPick?: (iso: string) => void }) {
  const { s } = useFS();
  // every country's flag, on as many lines as it takes (Oliver 25 Dec: they stopped at five, then "+31")
  return (
    <View style={[s.flagRow, isos.length > 6 ? { flexDirection: 'column', alignItems: 'stretch', gap: 12 } : { gap: 12 }]}>
      <View accessible={!onPick} accessibilityLabel={onPick ? undefined : isos.map(countryName).join(', ')} style={{ flex: isos.length > 6 ? undefined : 1, flexDirection: 'row', flexWrap: 'wrap', gap: 7, rowGap: 9 }}>
        {isos.map((iso) => (
          <Pressable key={iso} disabled={!onPick} onPress={() => { lightImpact(); onPick?.(iso); }} accessibilityRole={onPick ? 'button' : undefined} accessibilityLabel={t(countryName(iso))} hitSlop={4} style={s.flagRing}>
            {FLAG_IMAGES[iso] ? <Image source={{ uri: FLAG_IMAGES[iso] }} style={{ width: 26, height: 26, borderRadius: 13 }} /> : <RawText allowFontScaling={false} style={{ fontSize: 18 }}>{flagEmoji(iso)}</RawText>}
          </Pressable>
        ))}
      </View>
      <Text style={[s.flagBrand, { alignSelf: isos.length > 6 ? 'flex-end' : 'center' }]}>StayOdds</Text>
    </View>
  );
}

const EARTH_MI = 24901;
function airlineOf(leg: TransportLeg): string {
  return ((leg.carrier || '').toUpperCase().match(/^[A-Z0-9]{2}(?=\s?\d)/)?.[0] ?? (leg.carrier || '').toUpperCase().slice(0, 2)) || '';
}
function hm(ms: number): string {
  const m = Math.round(ms / MIN);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d}d ${h}h` : `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

/** your year in the air: flown and booked flights, distance, time aloft, airports and airlines */
/** the same totals as the log card, for the Wallet card */
function walletPassport(list: FlightItem[], year: number | 'all', extra: string[]): WalletPassport {
  const sel = list.filter((f) => year === 'all' || new Date(f.dep).getFullYear() === year);
  const isos = [...new Set([...sel.flatMap((f) => [airportCountry(f.leg.fromCode), airportCountry(f.leg.toCode)]).filter((c): c is string => !!c), ...extra])];
  const miles = sel.reduce((n, f) => n + (flightMiles(f.leg) ?? 0), 0);
  return {
    period: year === 'all' ? t('All time') : String(year),
    title: t('Flight Passport'),
    stats: [
      { label: t('Flights'), value: String(sel.length) },
      { label: t('Distance'), value: `${miles.toLocaleString('en-GB')} mi` },
      { label: t('Countries'), value: String(isos.length) },
      { label: t('Flight time'), value: hm(sel.reduce((n, f) => n + (f.arr - f.dep), 0)) },
      { label: t('Airports'), value: String(new Set(sel.flatMap((f) => [f.leg.fromCode, f.leg.toCode]).filter(Boolean)).size) },
      { label: t('Airlines'), value: String(new Set(sel.map((f) => airlineOf(f.leg)).filter(Boolean)).size) },
    ],
    countries: isos,
    countriesLabel: t('Countries'),
    countryNames: isos.map((c) => t(countryName(c))).sort((a, b) => a.localeCompare(b)).join(', '),
    about: t('Your flights, counted by StayOdds. Not a travel document.'),
  };
}

/** everything that brings trips into the Passport, behind one button (Oliver, 27 Dec 2026) */
function AddPastTrips({ open, onPress }: { open: boolean; onPress: () => void }) {
  const { p } = useFS();
  return (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 22, borderWidth: 1.5, borderColor: p.LINE, backgroundColor: p.CARD, paddingHorizontal: 16 }}>
      <Ionicons name={open ? 'chevron-up' : 'add'} size={21} color={p.INK} />
      <Text style={{ color: p.INK, fontSize: 18, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{t('Add past trips')}</Text>
    </PressableBounce>
  );
}

function LogCard({ list, year, now, onCountry }: { list: FlightItem[]; year: number | 'all'; now: number; onCountry?: (iso: string) => void }) {
  const { s, p } = useFS();
  const sel = list.filter((f) => year === 'all' || new Date(f.dep).getFullYear() === year);
  const flown = sel.filter((f) => f.dep <= now).length;
  const miles = sel.reduce((s, f) => s + (flightMiles(f.leg) ?? 0), 0);
  const time = sel.reduce((s, f) => s + (f.arr - f.dep), 0);
  const long = sel.filter((f) => f.arr - f.dep >= 6 * 60 * MIN).length;
  const airports = new Set(sel.flatMap((f) => [f.leg.fromCode, f.leg.toCode]).filter(Boolean)).size;
  const airlines = new Set(sel.map((f) => airlineOf(f.leg)).filter(Boolean)).size;
  const laps = miles / EARTH_MI;
  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const places = usePastPlaces();
  const countries = [...new Set([...sel.flatMap((f) => [airportCountry(f.leg.fromCode), airportCountry(f.leg.toCode)]).filter((c): c is string => !!c), ...placeCountries(places, year)])];
  // the board's lines, in columns: 10:40 TROMSO    BA612. The next flights, or the last ones once they are all flown
  const nextUp = sel.findIndex((f) => f.dep > now);
  const first = Math.max(0, Math.min(nextUp < 0 ? sel.length : nextUp, sel.length - (FLAP_ROWS - 1)));
  const board = sel.slice(first, first + FLAP_ROWS - 1).map((f) => {
    const code = (f.leg.toCode || '').toUpperCase();
    const town = placeName(airportTown(code), airportByCode(code)?.name, code).toUpperCase();
    return `${clock(f.dep, f.leg.fromCode || undefined)} ${(town.length > 9 ? code : town).padEnd(9)} ${(f.leg.carrier || '').toUpperCase().replace(/\s+/g, '').slice(0, 6)}`;
  });
  if (!board.length) board.push('NO FLIGHTS YET');
  const share = async () => {
    lightImpact();
    try {
      const uri = await shot.current?.capture?.();
      if (uri) await shareImageFile(uri, { title: 'My flight log', mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      // nothing to share
    }
  };
  return (
    <ViewShot ref={shot} options={{ format: 'png', quality: 1 }}>
    <GlowCard light="#D9662E" base="#B2420F" deep="#64190A">
      <DepartureBoard key={`${year}`} lines={board} />
      <View style={{ height: Math.min(FLAP_ROWS, board.length + 1) * (FLAP_H + FLAP_GAP) - 6 }} />
      <View style={s.rowBetween}>
        <Text style={s.logTitle}>{year === 'all' ? 'ALL-TIME' : year} FLIGHT LOG</Text>
        <Pressable onPress={share} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Share your flight log')}>
          <Ionicons name="share-outline" size={22} color="#FFFFFF" />
        </Pressable>
      </View>
      <Text style={s.logSub}>
        {flown ? `${flown} FLOWN` : 'NOTHING FLOWN YET'} · {sel.length - flown} BOOKED
      </Text>
      <View style={s.logGrid}>
        <View style={{ width: '42%' }}>
          <Text style={s.logLabel}>FLIGHTS</Text>
          <Text style={s.logBig}>{sel.length}</Text>
          <Text style={s.logNote}>{long ? `${long} long haul` : 'all short haul'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.logLabel}>DISTANCE</Text>
          <Text style={s.logBig} numberOfLines={1} adjustsFontSizeToFit>
            {miles.toLocaleString('en-GB')} mi
          </Text>
          <Text style={s.logNote}>{laps >= 0.1 ? `${laps.toFixed(1)}x around the world` : 'a short hop'}</Text>
        </View>
      </View>
      <View style={[s.logGrid, { marginTop: 14 }]}>
        <View style={{ width: '42%' }}>
          <Text style={s.logLabel}>FLIGHT TIME</Text>
          <Text style={s.logMid}>{hm(time)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.logLabel}>AIRPORTS</Text>
          <Text style={s.logMid}>{airports}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.logLabel}>AIRLINES</Text>
          <Text style={s.logMid}>{airlines}</Text>
        </View>
      </View>
      <FlagRow isos={countries} onPick={onCountry} />
    </GlowCard>
    </ViewShot>
  );
}

/** foldables only: the tent-mode flight board we already have, told the way Flighty tells it */
/** every flight feature in one place, so people find them (Oliver 13 Dec: "We want people to know about all the
 * features"). Opened from the button beside the title. The foldable one leads on a Duo or foldable. */
const FEATURES: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; tint: string; fold?: boolean; ios?: boolean; android?: boolean }[] = [
  { icon: 'tablet-landscape-outline', title: 'In-flight mode', body: 'Stand your phone half-open on the tray table and it becomes a live flight board: the plane on the map, the countdown and your hotel.', tint: '#0F766E', fold: true },
  { icon: 'phone-portrait-outline', title: 'Lock Screen and Dynamic Island', body: 'A live countdown to take-off and landing, with your gate and the plane along its route.', tint: '#3B6CF0', ios: true },
  { icon: 'grid-outline', title: 'Widgets', body: 'Your next flight and trip on the Home Screen and the Lock Screen.', tint: '#7C3AED' },
  { icon: 'wallet-outline', title: 'Wallet pass', body: 'Put the flight in Apple Wallet. It shows up at the airport by itself.', tint: '#16A34A', ios: true },
  { icon: 'wallet-outline', title: 'Google Wallet', body: 'Add the flight to Google Wallet, ready to open at the airport.', tint: '#16A34A', android: true },
  // Oliver 22 Dec: say what works on the plane's free messaging Wi-Fi (N168 Live Activity push, N169 Android push, the flight timer reader)
  { icon: 'wifi-outline', title: "On the plane's Wi-Fi", body: "On free messaging Wi-Fi, delays, the gate and new landing times still reach you. Copy the flight timer from the Wi-Fi page and the countdown follows the plane.", tint: '#0284C7' },
  { icon: 'share-social-outline', title: 'Share live tracking', body: "Send a free link. Friends and family can see your flight live on a map and when you land, in their own time. They don't need the app.", tint: '#0369A1' },
  { icon: 'cloud-offline-outline', title: 'With no internet', body: 'The map of your route is saved on this phone before you fly. Higher or Lower, hotel scores, comparisons and your trip work too.', tint: '#0F766E' },
  { icon: 'tv-outline', title: 'Flight board', body: 'A full-screen departures board for your flight, with the flip clock.', tint: '#E8501A' },
  { icon: 'mail-outline', title: 'Add from email, screenshot or calendar', body: 'Import a booking and the flight lands in your trip and here, with times in local and home time.', tint: '#C2410C' },
  { icon: 'swap-vertical-outline', title: 'Connections', body: 'Time on the ground between flights, marked when it is tight or long.', tint: '#DC2626' },
  { icon: 'globe-outline', title: 'Passport', body: 'A passport to leaf through: a map of the world, and a page for each country with your hotels, flights and stamps. By year or for life, and any page can be shared.', tint: '#B9400F' },
];

function FeaturesButton({ round }: { round?: boolean } = {}) {
  const { s, p } = useFS();
  const [open, setOpen] = useState(false);
  const { hinge } = useFoldablePosture();
  const insets = useSafeAreaInsets();
  const { isDark: darkTheme } = useThemeColors();
  const list = FEATURES.filter((x) => !(x.ios && Platform.OS !== 'ios') && !(x.android && Platform.OS !== 'android')).sort((a, b) => (hinge ? Number(!!b.fold) - Number(!!a.fold) : Number(!!a.fold) - Number(!!b.fold)));
  return (
    <>
      {open && Platform.OS === 'android' ? <StatusBar style={darkTheme ? 'light' : 'dark'} /> : null}
      {round ? (
        <RailRound icon="sparkles" color={p.CORAL} label={t('What Flights can do')} onPress={() => setOpen(true)} />
      ) : (
        <Pressable onPress={() => { lightImpact(); setOpen(true); }} accessibilityRole="button" accessibilityLabel={t('What Flights can do')} style={({ pressed }) => [s.featBtn, pressed && { opacity: 0.7 }]}>
          <Ionicons name="sparkles" size={15} color={p.CORAL} />
          <Text style={s.featBtnText} numberOfLines={1} maxFontSizeMultiplier={1.15}>What it can do</Text>
        </Pressable>
      )}
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: p.BG }}>
          {/* Android's page sheet is full screen: the title sat under the clock on the Pixel (Oliver 22 Dec) */}
          <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ padding: 20, paddingTop: 20 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 40 + (Platform.OS === 'android' ? insets.bottom : 0) }}>
            <View style={s.rowBetween}>
              <Text style={[s.title, { fontSize: 24 }]}>What Flights can do</Text>
              <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.back}>
                <Ionicons name="close" size={22} color={p.INK} />
              </Pressable>
            </View>
            <View style={s.featGrid}>
              {list.map((x) => (
                <View key={x.title} style={s.featTile}>
                  <View style={s.rowBetween}>
                    <View style={[s.featIcon, { backgroundColor: `${x.tint}1A` }]}>
                      <Ionicons name={x.icon} size={22} color={x.tint} />
                    </View>
                    {x.fold ? (
                      <View style={[s.tagPill, { borderColor: x.tint }]}>
                        <Text style={[s.tagText, { color: x.tint }]}>{hinge ? 'ON THIS PHONE' : 'FOLDABLES'}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={s.featTitle}>{x.title}</Text>
                  <Text style={s.featBody}>{x.body}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function AddFlightBar({ onPress }: { onPress: () => void }) {
  const { s, p } = useFS();
  return (
    <PressableBounce scaleTo={0.97}
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={t('Add a flight')}
      style={({ pressed }) => [s.addBar, pressed && { opacity: 0.8 }]}
    >
      <View style={s.addPlus}>
        <Ionicons name="add" size={20} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.addTitle}>Add a flight</Text>
        <Text style={s.small} numberOfLines={1}>
          Flight number and date, or a booking email
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.SUB} />
    </PressableBounce>
  );
}

/** the Family tab's add button, the same as Add a flight */
function AddFamilyBar({ onPress }: { onPress: () => void }) {
  const { s, p } = useFS();
  return (
    <PressableBounce scaleTo={0.97} onPress={onPress} accessibilityRole="button" accessibilityLabel={t("Follow a friend's or family member's flight")} style={({ pressed }) => [s.addBar, pressed && { opacity: 0.8 }]}>
      <View style={[s.addPlus, { backgroundColor: '#0F766E' }]}>
        <Ionicons name="person-add" size={18} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.addTitle}>Follow someone's flight</Text>
        <Text style={s.small} numberOfLines={1}>
          Type their flight number
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.SUB} />
    </PressableBounce>
  );
}

/** name, flight number and date; the route and times are looked up from the number (lib/familyFlights.ts) */
function AddFamilySheet({ visible, shared, onClose, onAdded }: { visible: boolean; /** opened from a flight someone shared: only the name is left to fill in */ shared?: FlightLink | null; onClose: () => void; onAdded: (id: string) => void }) {
  const { s, p } = useFS();
  const [who, setWho] = useState('');
  const [flight, setFlight] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [needTime, setNeedTime] = useState(false);
  const [famCal, setFamCal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [keys, setKeys] = useState(0);
  const whoRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const number = useFlightNumber(flight, visible && !shared);
  const filled = useRef('');
  // the plane is up there now: the day it left is filled in (it may have been yesterday), and can still be changed
  useEffect(() => {
    if (!number.info) return;
    const d = leftOn(number.info) ?? '';
    // a day filled in for the number typed before goes with it; one you chose stays
    setDate((had) => (!had || had === filled.current ? d : had));
    filled.current = d;
  }, [number.info]);
  useEffect(() => {
    if (!visible) return;
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKeys(e.endCoordinates.height));
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); setKeys(0); };
  }, [visible]);
  const timeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (!visible) return;
    setWho(''); setFlight(''); setDate(''); setTime(''); setNeedTime(false); setErr(null); setBusy(false); setFamCal(false);
  }, [visible]);
  const zA = shared ? airportTimeZone(shared.from) : null;
  const zB = shared ? airportTimeZone(shared.to) : null;
  const known = shared && zA && zB ? { from: shared.from, to: shared.to, departTime: formatInZone(new Date(shared.dep), zA), arriveTime: formatInZone(new Date(shared.arr), zB) } : undefined;
  const sharedDate = shared && zA ? new Intl.DateTimeFormat('en-CA', { timeZone: zA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(shared.dep) : '';
  const submit = async () => {
    if (busy) return;
    lightImpact();
    setBusy(true);
    setErr(null);
    const r = await addFamilyFlight(shared ? { who, flight: shared.flight, date: sharedDate, known } : { who, flight, date, time }).catch(() => ({ ok: false as const, reason: 'Something went wrong. Try again.' }));
    setBusy(false);
    if (r.ok) onAdded(r.flight.id);
    else {
      setErr(r.reason);
      if (/time it leaves/.test(r.reason)) {
        setNeedTime(true);
        setTimeout(() => timeRef.current?.focus(), 100);
      }
    }
  };
  const input = [s.famInput, { color: p.INK, borderColor: p.LINE, backgroundColor: p.TILE }];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      {/* pinned near the top so the keyboard never covers it or moves it about */}
      {/* Duo: clear of the status rail down the right edge (Oliver 19 Dec, close and By flight number under it) */}
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingTop: Math.max(insets.top + 12, Math.round(winH * 0.06)) }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[s.famSheet, { backgroundColor: p.CARD, borderColor: p.LINE, maxHeight: winH - Math.max(insets.top + 12, Math.round(winH * 0.06)) - (keys ? keys + 8 : insets.bottom + 20) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[s.addPlus, { backgroundColor: '#0F766E' }]}>
              <Ionicons name="people" size={18} color="#FFFFFF" />
            </View>
            <Text style={[s.emptyTitle, { flex: 1 }]}>Follow someone's flight</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.cardClose}>
              <Ionicons name="close" size={20} color={p.INK} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
          {shared ? (
            <View style={{ marginTop: 14, borderRadius: 18, padding: 14, backgroundColor: p.TILE, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <AirlineBadge carrier={shared.flight} />
                <RawText style={{ color: p.INK, fontSize: 15, fontWeight: '800' }}>{shared.flight.replace(/^(..)/, '$1 ')}</RawText>
              </View>
              <Text style={{ color: p.INK, fontSize: 20, fontWeight: '900' }}>{airportTown(shared.from)} {t('to')} {airportTown(shared.to)}</Text>
              <Text style={s.small}>{niceDate(sharedDate)}{known ? ` · ${known.departTime} ${t('to')} ${known.arriveTime}` : ''}</Text>
            </View>
          ) : flight.trim() ? null : (
            <Text style={[s.small, { marginTop: 8 }]}>Type the flight number and it shows here. It goes in Family and on the Flight board widget.</Text>
          )}
          {shared ? null : (
            <>
              <Text style={s.famLabel}>FLIGHT NUMBER</Text>
              <TextInput value={flight} onChangeText={setFlight} placeholder="BA 117" placeholderTextColor={p.SUB} autoCapitalize="characters" autoCorrect={false} autoFocus returnKeyType="done" style={[...input, { fontSize: 20, fontWeight: '800' }]} />
              <NumberFound info={number.info} looking={number.looking} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} />
              <DayPick value={date} onChange={setDate} open={famCal} onOpen={setFamCal} />
              <DateCalendar value={date} onChange={setDate} open={famCal} onOpen={setFamCal} />
            </>
          )}
          {needTime ? (
            <>
              <Text style={s.famLabel}>LEAVES AT (LOCAL TIME)</Text>
              <TextInput ref={timeRef} value={time} onChangeText={setTime} returnKeyType="go" onSubmitEditing={() => void submit()} placeholder="14:05" placeholderTextColor={p.SUB} keyboardType="numbers-and-punctuation" style={input} />
            </>
          ) : null}
          <Text style={s.famLabel}>WHO</Text>
          <TextInput ref={whoRef} value={who} onChangeText={setWho} placeholder="Mum, Sam, the in-laws" placeholderTextColor={p.SUB} autoCapitalize="words" autoFocus={!!shared} returnKeyType="go" onSubmitEditing={() => void submit()} style={input} />
          {err ? <Text style={[s.small, { color: '#DC2626', marginTop: 10 }]}>{err}</Text> : null}
          </ScrollView>
          <Pressable onPress={() => void submit()} accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.famGo, (pressed || busy) && { opacity: 0.75 }]}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.famGoText}>Follow this flight</Text>}
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

/**
 * Another day, number or name for a flight already added (Oliver, 27 Dec 2026: "I also can't edit flights once entered.
 * Maybe I just want to change the date for example"). A flight inside a trip opens the trip's own editor instead.
 */
function EditFlightSheet({ f, onClose, onSaved }: { f: FlightItem; onClose: () => void; onSaved: (key: string) => void }) {
  const { s, p } = useFS();
  const insets = useSafeAreaInsets();
  const { height: winH, width: winW } = useWindowDimensions();
  const [flight, setFlight] = useState(f.leg.carrier || '');
  const [date, setDate] = useState(f.leg.date || '');
  const [who, setWho] = useState(f.who || '');
  const [leaves, setLeaves] = useState('');
  const [lands, setLands] = useState('');
  const [times, setTimes] = useState(false);
  const [cal, setCal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => { setKeys(e.endCoordinates.height); setCal(false); /* room for the box being typed in */ });
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  const bare = (x?: string) => (x || '').replace(/\s/g, '').toUpperCase();
  const sameNo = bare(flight) === bare(f.leg.carrier);
  const save = async () => {
    if (busy) return;
    lightImpact();
    setErr(null);
    const iso = parseFlightDate(date);
    if (!iso) return setErr(t('Add the date you fly, like 20 Dec.'));
    if (f.familyId && !who.trim()) return setErr(t('Add their name, like Mum or Sam.'));
    setBusy(true);
    try {
      let leg: TransportLeg;
      if (sameNo && iso === f.leg.date) leg = f.leg;
      else {
        // the same number on another day flies the same way; its times come from that day's own timetable, never the old day's
        const part = sameNo && f.leg.fromCode && f.leg.toCode ? { from: f.leg.fromCode, to: f.leg.toCode } : undefined;
        const r = await lookupMyFlight({ flight, date: iso, ...(times ? { leaves, lands } : {}), part });
        if (r.ok) leg = r.leg;
        else if (r.needTimes && f.logId && part && times && !leaves && !lands && iso < isoOf(new Date())) {
          // a flight long gone is kept without its times rather than with made-up ones
          leg = { mode: 'flight', carrier: f.leg.carrier, date: iso, fromCode: part.from, toCode: part.to };
        } else {
          if (r.needTimes && !times) {
            setTimes(true);
            setCal(false);
            if (sameNo) { setLeaves(f.leg.departTime || ''); setLands(f.leg.arriveTime || ''); }
          }
          return setErr(r.needTimes && sameNo ? t('We could not find the times for that day. Check them against your booking, then save.') : t(r.reason));
        }
        // your seat and booking code stay with the flight
        if (sameNo) leg = { ...leg, seat: f.leg.seat, bookingRef: f.leg.bookingRef, aircraft: leg.aircraft };
      }
      if (f.familyId) {
        await changeFamilyFlight(f.familyId, { ...leg, who: who.trim() });
        onSaved(f.key);
      } else onSaved(await changePastFlight(f.logId as string, leg));
    } catch {
      setErr(t('Something went wrong. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  const input = [s.famInput, { color: p.INK, borderColor: p.LINE, backgroundColor: p.TILE }];
  const top = Math.max(insets.top + 12, Math.round(winH * 0.06));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingTop: top }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[s.famSheet, { backgroundColor: p.CARD, borderColor: p.LINE, maxHeight: winH - top - (keys ? keys + 8 : insets.bottom + 20) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[s.addPlus, { backgroundColor: '#E8501C' }]}>
              <Ionicons name="pencil" size={17} color="#FFFFFF" />
            </View>
            <Text style={[s.emptyTitle, { flex: 1 }]}>{t('Change this flight')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.cardClose}>
              <Ionicons name="close" size={20} color={p.INK} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
            <DayPick value={date} onChange={(d) => { setDate(d); setErr(null); }} open={cal} onOpen={setCal} />
            <DateCalendar value={date} onChange={(d) => { setDate(d); setErr(null); }} open={cal} onOpen={setCal} />
            {times ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.famLabel}>{t('Leaves (local time)')}</Text>
                  <TextInput value={leaves} onChangeText={setLeaves} placeholder="14:05" placeholderTextColor={p.SUB} keyboardType="numbers-and-punctuation" style={input} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.famLabel}>{t('Lands (local time)')}</Text>
                  <TextInput value={lands} onChangeText={setLands} placeholder="18:30" placeholderTextColor={p.SUB} keyboardType="numbers-and-punctuation" style={input} />
                </View>
              </View>
            ) : null}
            {/* side by side where there is room, so both stay above the keyboard */}
            <View style={winW >= 600 ? { flexDirection: 'row', gap: 10 } : undefined}>
              <View style={winW >= 600 ? { flex: 1 } : undefined}>
                <Text style={s.famLabel}>{t('Flight number')}</Text>
                <TextInput value={flight} onChangeText={setFlight} placeholder="BA 117" placeholderTextColor={p.SUB} autoCapitalize="characters" autoCorrect={false} returnKeyType="done" style={input} />
              </View>
              {f.familyId ? (
                <View style={winW >= 600 ? { flex: 1 } : undefined}>
                  <Text style={s.famLabel}>{t('Who')}</Text>
                  <TextInput value={who} onChangeText={setWho} placeholder="Mum, Sam, the in-laws" placeholderTextColor={p.SUB} autoCapitalize="words" returnKeyType="done" style={input} />
                </View>
              ) : null}
            </View>
            {err ? <Text style={[s.small, { color: p.dark ? '#FF8A80' : '#DC2626', marginTop: 10 }]}>{err}</Text> : null}
          </ScrollView>
          <Pressable onPress={() => void save()} accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.famGo, { backgroundColor: '#C2410C' }, (pressed || busy) && { opacity: 0.75 }]}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.famGoText}>{t('Save')}</Text>}
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

/** web has no Alert buttons: the browser's own confirm */
function askDelete(title: string, body: string, yes: string, onYes: () => void) {
  if (WEB) {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${body}`)) onYes();
    return;
  }
  Alert.alert(title, body, [
    { text: t('Cancel'), style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}

/** swipe a flight left for Delete (Oliver 17 Dec); a long swipe asks straight away */
function SwipeToDelete({ children, onDelete, label }: { children: React.ReactNode; onDelete: () => void; label: string }) {
  const W = 96;
  const x = useRef(new Animated.Value(0)).current;
  const open = useRef(false);
  const del = useRef(onDelete);
  del.current = onDelete;
  const snap = useCallback(
    (to: number) => {
      open.current = to !== 0;
      Animated.spring(x, { toValue: to, useNativeDriver: !WEB, bounciness: 0, speed: 22 }).start();
    },
    [x],
  );
  const pan = useMemo(() => {
    const wants = (_: unknown, g: { dx: number; dy: number }) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6 && (g.dx < 0 || open.current);
    return PanResponder.create({
      onMoveShouldSetPanResponder: wants,
      onMoveShouldSetPanResponderCapture: wants,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, Math.max(-W * 2, (open.current ? -W : 0) + g.dx))),
      onPanResponderRelease: (_, g) => {
        const pos = (open.current ? -W : 0) + g.dx;
        if (pos < -W * 1.6) {
          snap(0);
          del.current();
        } else snap(pos < -W / 2 ? -W : 0);
      },
      onPanResponderTerminate: () => snap(open.current ? -W : 0),
    });
  }, [x, snap]);
  const shown = x.interpolate({ inputRange: [-24, -4], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <View>
      <Animated.View style={[StyleSheet.absoluteFill, { flexDirection: 'row', justifyContent: 'flex-end', opacity: shown }]}>
        <Pressable
          onPress={() => {
            lightImpact();
            snap(0);
            del.current();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${label}`}
          style={({ pressed }) => ({ width: W - 8, borderRadius: 20, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', gap: 4, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="trash" size={22} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>Delete</Text>
        </Pressable>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

/** a From / To box: type a code, an airport or a city and pick from the matches (Oliver 17 Dec: "London Heathrow ... Tromsø ... Gatwick") */

/** A date as a tile; tapping it opens a month calendar right under it (Oliver 17 Dec 2026: "put an actual date
 *  selector in there"). Value is YYYY-MM-DD (or ''), which parseFlightDate reads as it is. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function niceDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}
function DateField({ label, value, open, onOpen }: { label: string; value: string; open: boolean; onOpen: (o: boolean) => void }) {
  const { s, p } = useFS();
  const iso = parseFlightDate(value);
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.famLabel}>{label}</Text>
      <Pressable
        onPress={() => { Keyboard.dismiss(); onOpen(!open); }}
        accessibilityRole="button"
        accessibilityLabel={iso ? `${t('Date')}, ${niceDate(iso)}` : t('Pick a date')}
        style={[s.famInput, { borderColor: open ? '#E8501C' : p.LINE, backgroundColor: p.TILE, flexDirection: 'row', alignItems: 'center', gap: 8 }]}
      >
        <Ionicons name="calendar-outline" size={18} color={iso ? '#E8501C' : p.SUB} />
        <Text style={{ fontSize: 16, fontWeight: '700', color: iso ? p.INK : p.SUB, flex: 1 }} numberOfLines={1}>{iso ? niceDate(iso) : 'Pick a date'}</Text>
      </Pressable>
    </View>
  );
}
/** Today, tomorrow or any other day in one tap, after the flight has been found from its number */
function DayPick({ value, onChange, open, onOpen }: { value: string; onChange: (iso: string) => void; open: boolean; onOpen: (o: boolean) => void }) {
  const { s, p } = useFS();
  const iso = parseFlightDate(value);
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const other = iso && iso !== day(0) && iso !== day(1) ? niceDate(iso) : null;
  const chip = (label: string, on: boolean, go: () => void, icon?: boolean) => (
    <Pressable
      key={label}
      onPress={() => { lightImpact(); Keyboard.dismiss(); go(); }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => ({ flexGrow: 1, minHeight: 48, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: on ? '#E8501C' : p.LINE, backgroundColor: on ? '#E8501C' : p.TILE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: pressed ? 0.75 : 1 })}
    >
      {icon ? <Ionicons name="calendar-outline" size={18} color={on ? '#FFFFFF' : p.INK} /> : null}
      <Text style={{ fontSize: 16, fontWeight: '800', color: on ? '#FFFFFF' : p.INK }}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <Text style={s.famLabel}>{t('Which day does it leave?')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {chip(t('Today'), iso === day(0), () => { onOpen(false); onChange(day(0)); })}
        {chip(t('Tomorrow'), iso === day(1), () => { onOpen(false); onChange(day(1)); })}
        {chip(other ?? t('Another day'), !!other, () => onOpen(!open), true)}
      </View>
    </View>
  );
}
/** The month calendar for DateField, shown full width under the row that holds the date tile. */
function DateCalendar({ value, onChange, open, onOpen }: { value: string; onChange: (iso: string) => void; open: boolean; onOpen: (o: boolean) => void }) {
  const { p } = useFS();
  const iso = parseFlightDate(value);
  const start = iso ? new Date(`${iso}T12:00:00`) : new Date();
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  useEffect(() => { if (open) setMonth(new Date(start.getFullYear(), start.getMonth(), 1)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  // flights already flown can be added too (Oliver 19 Dec: "how did I magically get to Norway? I can't add a flight in the
  // past"): two years back, for the trip and the Passport
  const canBack = month > new Date(today.getFullYear() - 2, today.getMonth(), 1);
  return (
    <View style={{ marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: p.LINE, backgroundColor: p.TILE, padding: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <Pressable disabled={!canBack} onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} hitSlop={10} accessibilityLabel={t('Previous month')} style={{ padding: 6, opacity: canBack ? 1 : 0.25 }}>
          <Ionicons name="chevron-back" size={20} color={p.INK} />
        </Pressable>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800', color: p.INK }}>{MONTHS[month.getMonth()]} {month.getFullYear()}</Text>
        <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} hitSlop={10} accessibilityLabel={t('Next month')} style={{ padding: 6 }}>
          <Ionicons name="chevron-forward" size={20} color={p.INK} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEK.map((w, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '800', color: p.SUB }}>{w}</Text>)}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, height: 40 }} />;
            const k = isoOf(d);
            const sel = k === iso;
            const past = d < new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());
            const isToday = d.getTime() === today.getTime();
            return (
              <Pressable key={i} disabled={past} onPress={() => { lightImpact(); onChange(k); onOpen(false); }} accessibilityRole="button" accessibilityLabel={niceDate(k)} style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? '#E8501C' : 'transparent', borderWidth: isToday && !sel ? 1.5 : 0, borderColor: '#E8501C' }}>
                  <Text style={{ fontSize: 15, fontWeight: sel || isToday ? '800' : '600', color: sel ? '#fff' : p.INK, opacity: past ? 0.3 : 1 }}>{d.getDate()}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function AirportBox({ label, value, onPick, placeholder, editing, onEdit }: { label: string; value: Airport | null; onPick: (a: Airport) => void; placeholder: string; editing: boolean; onEdit: () => void }) {
  const { s, p } = useFS();
  const [text, setText] = useState('');
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (!editing) return;
    setText('');
    const tm = setTimeout(() => ref.current?.focus(), 350);
    return () => clearTimeout(tm);
  }, [editing]);
  const hits = useMemo(() => (editing && text.trim().length >= 2 ? searchAirports(text, 4) : []), [text, editing]);
  const pick = (a: Airport) => {
    lightImpact();
    setText('');
    onPick(a);
  };
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={s.famLabel}>{label}</Text>
      {value && !editing ? (
        <Pressable
          onPress={() => {
            lightImpact();
            onEdit();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${label} ${value.name}. Change`}
          style={({ pressed }) => [s.famInput, { borderColor: p.CORAL, backgroundColor: p.TILE, paddingVertical: 7, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={{ color: p.INK, fontSize: 19, fontWeight: '900', fontFamily: MONO }}>{value.code}</Text>
          <Text style={[s.small, { fontSize: 12 }]} numberOfLines={1}>{value.name}</Text>
        </Pressable>
      ) : (
        <TextInput
          ref={ref}
          value={text}
          onFocus={onEdit}
          onChangeText={setText}
          onSubmitEditing={() => {
            const best = searchAirports(text, 1)[0];
            if (best) pick(best);
          }}
          placeholder={placeholder}
          placeholderTextColor={p.SUB}
          autoCorrect={false}
          returnKeyType="next"
          submitBehavior="submit"
          style={[s.famInput, { color: p.INK, borderColor: p.LINE, backgroundColor: p.TILE }]}
        />
      )}
      {hits.length ? (
        <View style={{ marginTop: 6, gap: 4 }}>
          {hits.map((a) => (
            <Pressable
              key={a.code}
              onPress={() => pick(a)}
              accessibilityRole="button"
              style={({ pressed }) => ({ paddingVertical: 7, paddingHorizontal: 10, borderRadius: 12, backgroundColor: pressed ? p.LINE : p.TILE })}
            >
              <Text style={{ color: p.CORAL, fontWeight: '900', fontSize: 14, fontFamily: MONO }}>{a.code}</Text>
              <Text style={{ color: p.INK, fontWeight: '700', fontSize: 13 }} numberOfLines={2}>{a.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : editing && text.trim().length >= 3 ? (
        <Text style={[s.small, { marginTop: 6 }]}>{t('No airport found for "{q}". Try the city name or its 3-letter code.', { q: text.trim() })}</Text>
      ) : null}
    </View>
  );
}

/**
 * Add a flight (Oliver 17 Dec): where from, where to and the day, then every flight on that route that day with that
 * day's own times (BA and anyone else); tap yours. Or type the flight number. Either way it goes into the trip on
 * those dates (lib/flightTrips.ts). No times are ever guessed.
 */
export type FlightSheetTarget = {
  /** e.g. "Iceland · Getting there", shown under the title */
  label: string;
  fromCode?: string;
  toCode?: string;
  /** yyyy-mm-dd the trip says this flight is */
  date?: string;
};

/**
 * The trip planner's Add a flight opens this same sheet (Oliver 17 Dec: one way to add a flight, not two). With
 * `forTrip` the airports and date start filled in from the trip, and the flight goes straight into that trip's
 * slot through `onPickLeg`; `onOther` opens the old editor for a train, car or ferry.
 */
/** the seat and booking code from the pass, when it is for this very flight */
const withPass = (leg: TransportLeg, l: PassLeg | null): TransportLeg =>
  l && (leg.carrier || '').replace(/\s/g, '').toUpperCase() === l.carrier.replace(/\s/g, '').toUpperCase() && leg.date === l.date ? { ...leg, seat: l.seat || leg.seat, bookingRef: l.bookingRef || leg.bookingRef } : leg;

export function AddMyFlightSheet({
  visible,
  onClose,
  onAdded,
  trips = [],
  nameOf = (id: string) => id,
  placeOf,
  forTrip,
  onPickLeg,
  onOther,
}: {
  visible: boolean;
  onClose: () => void;
  onAdded?: (key: string) => void;
  trips?: TripCollection[];
  nameOf?: (stopId: string) => string;
  /** where each stay is: a flight out of the trip's own airport goes in as the flight home */
  placeOf?: (stopId: string) => { lat: number; lng: number } | null | undefined;
  forTrip?: FlightSheetTarget | null;
  onPickLeg?: (leg: TransportLeg) => void;
  onOther?: () => void;
}) {
  const { s, p } = useFS();
  const [mode, setMode] = useState<'route' | 'number'>('route');
  /** which airport box is being typed in (the first one opens ready to type) */
  const [editing, setEditing] = useState<'from' | 'to' | null>('from');
  const [from, setFrom] = useState<Airport | null>(null);
  const [to, setTo] = useState<Airport | null>(null);
  const [found, setFound] = useState<RouteFlight[] | null>(null);
  const [flight, setFlight] = useState('');
  const [date, setDate] = useState('');
  const [leaves, setLeaves] = useState('');
  const [lands, setLands] = useState('');
  const [needTimes, setNeedTimes] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** no trip on those dates: pick one; the flight waiting to go in */
  const [choose, setChoose] = useState<TransportLeg | null>(null);
  /** what the scanned boarding pass said that a timetable doesn't: seat and booking code, for this flight only */
  const [pass, setPass] = useState<PassLeg | null>(null);
  const [camera, setCamera] = useState(false);
  useEffect(() => {
    if (visible && canReadBoardingPass()) void canScanBoardingPass().then(setCamera);
  }, [visible]);
  /** this flight starts a trip of its own instead of joining one (Oliver 19 Dec: "maybe that should be an option") */
  const [asNewTrip, setAsNewTrip] = useState(false);
  const { createTripCollection } = useStayOdds();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const dateRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  // the sheet ends above the keyboard, or with large text the times being typed were underneath it
  const [keys, setKeys] = useState(0);
  const addScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (!visible || WEB) return;
    const a = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeys(e.endCoordinates.height);
      if (leavesRef.current?.isFocused() || landsRef.current?.isFocused()) setTimeout(() => addScroll.current?.scrollTo({ y: timesY.current, animated: true }), 80);
    });
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); setKeys(0); };
  }, [visible]);
  const timesY = useRef(0);
  const leavesRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const landsRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const own = trips.filter((t) => t.id !== 'trip_showcase_asia_maldives');
  useEffect(() => {
    if (!visible) return;
    const a = airportByCode(forTrip?.fromCode);
    const b = airportByCode(forTrip?.toCode);
    const today = isoOf(new Date());
    // the slot's own date, past ones too (the flight there for a trip that has started)
    const d = forTrip?.date && /^\d{4}-\d{2}-\d{2}$/.test(forTrip.date) ? forTrip.date : '';
    setMode(a || b ? 'route' : 'number'); setFrom(a); setTo(b); setFound(null); setEditing(a ? (b ? null : 'to') : 'from');
    setFlight(''); setDate(d); setLeaves(''); setLands(''); setNeedTimes(false); setErr(null); setBusy(false); setChoose(null); setAsNewTrip(false); setPass(null);
    setCalOpen(!!a && !!b && !d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // chosen from the list between two airports: that part of the flight is the one shown (BA15 also goes on to Sydney)
  const [picked, setPicked] = useState<{ flight: string; from: string; to: string } | null>(null);
  const found0 = useFlightNumber(flight, visible && mode === 'number');
  const mine = picked && flight.replace(/\s/g, '').toUpperCase() === picked.flight ? picked : null;
  const number = mine && !(found0.info?.from === mine.from && found0.info?.to === mine.to) ? { info: mine, looking: false } : found0;
  const iso = parseFlightDate(date);
  /** a trip of its own, named from the airports ("Warsaw to London"), with this flight as its way there */
  const startNewTrip = async (leg: TransportLeg) => {
    const name = `${airportTown(leg.fromCode)} ${t('to')} ${airportTown(leg.toCode)}`;
    const created = createTripCollection(name);
    if (!created) {
      setErr(t("Couldn't start a new trip. Try again."));
      return;
    }
    await addFlightToTrip({ tripId: created.id, tripName: created.name, slot: { kind: 'arrival' }, where: 'your flight there' }, leg, 'replace');
    onAdded?.(flightLegKey(leg));
  };
  const place = async (m: TripMatch, leg: TransportLeg) => {
    const go = (how: 'add' | 'replace') => void addFlightToTrip(m, leg, how).then(() => onAdded?.(flightLegKey(leg)));
    const old = m.existing;
    // a connection (lands where the other leaves, same or next day) just joins its journey
    if (m.joins || !old || old.mode !== 'flight' || !old.carrier || flightLegKey(old) === flightLegKey(leg)) {
      go(m.joins ? 'add' : 'replace');
      return;
    }
    // any other flight already there: keep both by default (Oliver 19 Dec: "as many flights on a day as possible")
    const msg = `${m.tripName} already has ${old.carrier.toUpperCase()} as ${m.where}. Add ${leg.carrier} as another flight, or put it in its place?`;
    if (WEB) {
      if (typeof window !== 'undefined' && window.confirm(`${msg}\n\nOK adds it as another flight.`)) go('add');
      return;
    }
    Alert.alert(t('Add {flight}?', { flight: String(leg.carrier || '').toUpperCase() }), msg, [
      { text: t('Add as another flight'), onPress: () => go('add') },
      { text: t('Start a new trip'), onPress: () => void startNewTrip(leg) },
      { text: t('Replace {flight}', { flight: old.carrier.toUpperCase() }), style: 'destructive', onPress: () => go('replace') },
      { text: t('Cancel'), style: 'cancel' },
    ]);
  };
  /** into the trip on that date, or ask which trip */
  const addLeg = async (leg: TransportLeg, pickTrip?: TripCollection) => {
    // from the trip planner: straight into the slot it was opened for
    if (onPickLeg) {
      onPickLeg(leg);
      return;
    }
    if (asNewTrip && !pickTrip) {
      await startNewTrip(leg);
      return;
    }
    const meta = readMetaForAdd(await AsyncStorage.getItem(META_KEY).catch(() => null));
    const day = leg.date || '';
    const opts = { leg, placeOf };
    const m = pickTrip ? matchTrip(day, [pickTrip], meta, nameOf, true, opts) : matchTrip(day, own, meta, nameOf, false, opts);
    if (!m && pickTrip) {
      // never silent: a picked trip that still can't take it says so (Oliver 19 Dec, tapping Norway did nothing)
      setErr(`Couldn't place it in ${pickTrip.name}. Open the trip and add it from its flight home or flight there.`);
      return;
    }
    // a boarding pass from a flight already flown, with no trip for it, goes in your past flights
    if (!m && pass && day < isoOf(new Date())) {
      await addPastFlights([leg], 'pass');
      onAdded?.(flightLegKey(leg));
      return;
    }
    if (!m) {
      if (!own.length) {
        setErr('Make a trip first, then add its flights here.');
        return;
      }
      setChoose(leg);
      setErr(`None of your trips is on ${day.split('-').reverse().slice(0, 2).join('/')}. Which trip is it for?`);
      return;
    }
    await place(m, leg);
  };
  const findFlights = async () => {
    Keyboard.dismiss(); setCalOpen(false);
    if (busy) return;
    lightImpact();
    setErr(null);
    setChoose(null);
    setFound(null);
    if (!from || !to) return setErr('Pick where you fly from and to.');
    if (!iso) return setErr('Add the date you fly, like 20 Dec.');
    setBusy(true);
    const ans = await fetchRouteFlights(from.code, to.code, iso).catch(() => null);
    setBusy(false);
    if (ans?.flights) setFound([...ans.flights].sort((a, b) => a.departTime.localeCompare(b.departTime)));
    else setErr(routeMissText(ans && !ans.flights ? ans.reason : 'offline'));
  };
  const pickFound = (x: RouteFlight) => {
    lightImpact();
    void addLeg({
      mode: 'flight',
      carrier: `${x.flight.slice(0, 2)} ${x.flight.slice(2)}`,
      date: iso!,
      fromCode: from!.code,
      toCode: to!.code,
      // that date's own timetable
      departTime: x.departTime,
      arriveTime: x.arriveTime,
      aircraft: x.aircraft ? aircraftName(x.aircraft) : undefined,
    });
  };
  const submitNumber = async () => {
    Keyboard.dismiss(); setCalOpen(false);
    if (busy) return;
    lightImpact();
    setBusy(true);
    setErr(null);
    setChoose(null);
    const r = await lookupMyFlight({ flight, date, leaves, lands, part: mine }).catch(() => ({ ok: false as const, reason: 'Something went wrong. Try again.', needTimes: false }));
    setBusy(false);
    if (!r.ok) {
      setErr(r.reason);
      if (r.needTimes) {
        setNeedTimes(true);
        setTimeout(() => leavesRef.current?.focus(), 100);
      }
      return;
    }
    await addLeg(withPass(r.leg, pass));
  };
  /** the camera on a boarding pass, or a screenshot of one: flight, date, seat and booking code in one go */
  const readPass = async (how: 'camera' | 'photo') => {
    Keyboard.dismiss(); setCalOpen(false);
    if (busy) return;
    lightImpact();
    setErr(null); setChoose(null);
    let codes: string[] | null;
    if (how === 'camera') {
      const r = await scanBoardingPass(t('Point at the barcode on your boarding pass'));
      if (r.status === 'cancelled') return;
      if (r.status !== 'ok') {
        setErr(r.status === 'denied' ? t('Allow the camera for StayOdds in Settings, or use a screenshot of your pass.') : t("The camera couldn't open. Use a screenshot of your pass instead."));
        return;
      }
      codes = [r.text];
    } else codes = await pickBoardingPassCodes();
    if (!codes) return;
    const legs = codes.map((c) => parseBoardingPass(c, new Date())).find((l) => l?.length) || null;
    if (!legs) {
      setErr(t("That isn't a boarding pass we can read. Make sure the whole barcode is showing."));
      return;
    }
    setBusy(true);
    const found: TransportLeg[] = [];
    for (const l of legs) {
      const r = await lookupMyFlight({ flight: l.carrier, date: l.date }).catch(() => null);
      // the timetable has to agree with the pass on where it goes, or its times are for another flight
      if (r?.ok && r.leg.fromCode === l.fromCode && r.leg.toCode === l.toCode) {
        found.push(withPass(r.leg, l));
        continue;
      }
      // the flights before this one are kept, and this one is named so it can be added by hand
      if (found.length) {
        Alert.alert(l.carrier, t('We read your pass: {from} to {to}. Add the times from your booking.', { from: l.fromCode, to: l.toCode }));
        break;
      }
      // no times for that day: everything else is filled in, only the times are left to type
      setBusy(false);
      setPass(l); setMode('number'); setFlight(l.carrier); setDate(l.date); setNeedTimes(true);
      setTimeout(() => leavesRef.current?.focus(), 100);
      return;
    }
    setBusy(false);
    setPass(legs[0]);
    // the state above isn't in this closure yet, so an old flight with no trip is put away here
    const leg = found.length > 1 ? chainLegs(found) : found[0];
    if (!onPickLeg && (leg.date || '') < isoOf(new Date()) && !matchTrip(leg.date || '', own, readMetaForAdd(await AsyncStorage.getItem(META_KEY).catch(() => null)), nameOf, false, { leg, placeOf })) {
      await addPastFlights(found, 'pass');
      onAdded?.(flightLegKey(found[0]));
      return;
    }
    await addLeg(leg);
  };
  const input = [s.famInput, { color: p.INK, borderColor: p.LINE, backgroundColor: p.TILE }];
  const calendar = <DateCalendar value={date} open={calOpen} onOpen={setCalOpen} onChange={(d) => { setDate(d); setChoose(null); setFound(null); setErr(null); }} />;
  const dateBox = (
    <DateField
      label="DATE"
      value={date}
      open={calOpen}
      onOpen={(o) => { setCalOpen(o); if (o) setEditing(null); }}
    />
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      {/* Duo: clear of the status rail down the right edge (Oliver 19 Dec, close and By flight number under it) */}
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingTop: Math.max(insets.top + 12, Math.round(winH * 0.06)) }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[s.famSheet, { backgroundColor: p.CARD, borderColor: p.LINE, maxHeight: winH - Math.max(insets.top + 12, Math.round(winH * 0.06)) - (keys ? keys + 8 : insets.bottom + 20) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={s.addPlus}>
              <Ionicons name="airplane" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.emptyTitle}>Add a flight</Text>
              {forTrip?.label ? <Text style={[s.small, { marginTop: 1 }]} numberOfLines={1}>{forTrip.label}</Text> : null}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.cardClose}>
              <Ionicons name="close" size={20} color={p.INK} />
            </Pressable>
          </View>
          {/* while a number is being typed the flight itself needs the room above the keyboard */}
          {canReadBoardingPass() && !(pass && needTimes) && !(mode === 'number' && flight.trim()) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {([camera ? (['camera', t('Scan boarding pass'), 'scan-outline'] as const) : null, ['photo', camera ? t('From a screenshot') : t('Read a boarding pass screenshot'), 'image-outline'] as const]).map((b) =>
                b ? (
                  <Pressable key={b[0]} disabled={busy} onPress={() => void readPass(b[0])} accessibilityRole="button" style={({ pressed }) => ({ flexGrow: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: b[0] === 'camera' ? p.CORAL : p.TILE, opacity: pressed || busy ? 0.6 : 1 })}>
                    <Ionicons name={b[2]} size={20} color={b[0] === 'camera' ? '#FFFFFF' : p.INK} />
                    <Text style={{ color: b[0] === 'camera' ? '#FFFFFF' : p.INK, fontSize: 15.5, fontWeight: '800' }}>{b[1]}</Text>
                  </Pressable>
                ) : null,
              )}
            </View>
          ) : null}
          <View style={[s.seg, { marginTop: 12 }]}>
            {([['number', 'By flight number', 'keypad-outline'], ['route', 'By airports', 'swap-horizontal']] as const).map(([k, label, icon]) => (
              <Pressable key={k} onPress={() => { lightImpact(); setMode(k); setErr(null); setChoose(null); }} accessibilityRole="tab" accessibilityState={{ selected: mode === k }} style={[s.segBtn, mode === k && s.segOn]}>
                <Ionicons name={icon} size={16} color={mode === k ? p.INK : p.SUB} />
                <Text style={[s.segText, mode === k && { color: p.INK }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView ref={addScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
            {mode === 'route' ? (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <AirportBox label="FROM" value={from} editing={editing === 'from'} onEdit={() => { setEditing('from'); setFrom(null); setFound(null); }} onPick={(a) => { setFrom(a); setFound(null); setEditing(to ? null : 'to'); if (to) Keyboard.dismiss(); }} placeholder={t('City or code')} />
                  <AirportBox label="TO" value={to} editing={editing === 'to'} onEdit={() => { setEditing('to'); setTo(null); setFound(null); }} onPick={(a) => { setTo(a); setFound(null); setEditing(null); Keyboard.dismiss(); }} placeholder={t('City or code')} />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>{dateBox}</View>
                {calendar}
                {from && to && from.code !== to.code && !found && !choose && !calOpen ? (
                  <RouteNumbers from={from.code} to={to.code} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} label={s.famLabel} onPick={(n, via) => { lightImpact(); setErr(null); setPicked({ flight: n, from: from.code, to: via ? via.split(', ')[0] : to.code }); setMode('number'); setFlight(`${n.slice(0, 2)} ${n.slice(2)}`); addScroll.current?.scrollTo({ y: 0, animated: false }); }} />
                ) : null}
              </>
            ) : (
              <>
                {pass && needTimes ? (
                  <Text style={[s.small, { marginTop: 10, color: p.INK, fontWeight: '800' }]}>{t('We read your pass: {from} to {to}. Add the times from your booking.', { from: pass.fromCode, to: pass.toCode })}</Text>
                ) : flight.trim() ? null : (
                  <Text style={[s.small, { marginTop: 10 }]}>Type the flight number and it shows here. Then pick the day, and it joins the trip on those dates.</Text>
                )}
                <Text style={s.famLabel}>FLIGHT NUMBER</Text>
                <TextInput value={flight} onChangeText={setFlight} placeholder="BA 612" placeholderTextColor={p.SUB} autoCapitalize="characters" autoCorrect={false} autoFocus returnKeyType="done" style={[...input, { fontSize: 20, fontWeight: '800' }]} />
                <NumberFound info={number.info} looking={number.looking} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} />
                <DayPick value={date} open={calOpen} onOpen={setCalOpen} onChange={(d) => { setDate(d); setChoose(null); setErr(null); }} />
                {calendar}
                {needTimes ? (
                  <View onLayout={(e) => { timesY.current = e.nativeEvent.layout.y; }} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.famLabel}>LEAVES (LOCAL)</Text>
                      <TextInput ref={leavesRef} value={leaves} onChangeText={setLeaves} placeholder="hh:mm" placeholderTextColor={p.SUB} keyboardType="numbers-and-punctuation" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => landsRef.current?.focus()} style={input} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.famLabel}>LANDS (LOCAL)</Text>
                      <TextInput ref={landsRef} value={lands} onChangeText={setLands} placeholder="hh:mm" placeholderTextColor={p.SUB} keyboardType="numbers-and-punctuation" returnKeyType="go" onSubmitEditing={() => void submitNumber()} style={input} />
                    </View>
                  </View>
                ) : null}
              </>
            )}
            {!onPickLeg && own.length ? (
              <Pressable
                onPress={() => { lightImpact(); setAsNewTrip((v) => !v); setChoose(null); setErr(null); }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: asNewTrip }}
                accessibilityHint={t('Off: the flight joins the trip on those dates, or its journey home')}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, opacity: pressed ? 0.7 : 1 })}
              >
                <Ionicons name={asNewTrip ? 'checkbox' : 'square-outline'} size={22} color={asNewTrip ? p.CORAL : p.SUB} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: p.INK, fontSize: 15, fontWeight: '800' }}>{t('Start a new trip with this flight')}</Text>
                  <Text style={[s.small, { marginTop: 1 }]}>{asNewTrip ? t('It becomes a trip of its own, named after the airports') : t('Otherwise it joins your trip on those dates, or its journey home')}</Text>
                </View>
              </Pressable>
            ) : null}
            {err ? <Text style={[s.small, { color: choose ? p.INK : '#DC2626', marginTop: 10, fontWeight: choose ? '800' : undefined }]}>{err}</Text> : null}
            {mode === 'route' && err && !found && !choose && !busy && iso ? (
              <Pressable
                onPress={() => { lightImpact(); setMode('number'); setErr(null); setNeedTimes(true); }}
                accessibilityRole="button"
                style={({ pressed }) => ({ marginTop: 10, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons name="keypad-outline" size={16} color={p.CORAL} />
                <Text style={[s.small, { color: p.CORAL, fontWeight: '800' }]}>{t('Add it by flight number and your booking’s times')}</Text>
              </Pressable>
            ) : null}
            {mode === 'route' && found ? (
              <View style={{ gap: 8, marginTop: 14 }}>
                <Text style={s.famLabel}>{`FLIGHTS ON ${iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase() : ''}`}</Text>
                {found.map((x) => (
                  <Pressable
                    key={x.flight}
                    onPress={() => pickFound(x)}
                    accessibilityRole="button"
                    accessibilityLabel={`${x.airline || ''} ${x.flight}, ${x.departTime} to ${x.arriveTime}`}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: p.LINE, backgroundColor: pressed ? p.LINE : p.TILE })}
                  >
                    <View style={{ width: 118, alignItems: 'flex-start', overflow: 'hidden' }}>
                      <AirlineBadge carrier={x.flight} height={20} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: p.INK, fontSize: 17, fontWeight: '900', fontFamily: MONO }} numberOfLines={1}>
                        {x.departTime} → {x.arriveTime}
                        {x.days > 0 ? <Text style={{ color: p.CORAL, fontSize: 12 }}>{` +${x.days}`}</Text> : null}
                      </Text>
                      <Text style={s.small} numberOfLines={1}>
                        {[`${x.flight.slice(0, 2)} ${x.flight.slice(2)}`, airlineProgrammeForCode(x.flight.slice(0, 2))?.airlineName ?? x.airline, x.aircraft ? aircraftName(x.aircraft) : null].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Ionicons name="add-circle" size={24} color={p.CORAL} />
                  </Pressable>
                ))}
                <Text style={[s.small, { fontSize: 11.5 }]}>That day's times, local at each airport. Tap yours to add it to your trip.</Text>
              </View>
            ) : null}
            {choose ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {own.map((t) => (
                  <Pressable key={t.id} onPress={() => { lightImpact(); void addLeg(choose, t); }} accessibilityRole="button" style={({ pressed }) => [s.chip, s.chipOn, { opacity: pressed ? 0.7 : 1 }]}>
                    <Text style={[s.chipText, { color: p.INK }]} numberOfLines={1}>{t.name}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => { lightImpact(); void startNewTrip(choose); }} accessibilityRole="button" style={({ pressed }) => [s.chip, { borderColor: p.CORAL, opacity: pressed ? 0.7 : 1, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                  <Ionicons name="add" size={15} color={p.CORAL} />
                  <Text style={[s.chipText, { color: p.CORAL }]} numberOfLines={1}>{t('New trip')}</Text>
                </Pressable>
              </View>
            ) : mode === 'route' && found ? null : (
              <Pressable onPress={() => void (mode === 'route' ? findFlights() : submitNumber())} accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.famGo, { backgroundColor: p.CORAL }, (pressed || busy) && { opacity: 0.75 }]}>
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.famGoText}>{mode === 'route' ? 'Find flights' : 'Add to my trip'}</Text>}
              </Pressable>
            )}
            {onOther ? (
              <Pressable
                onPress={() => { lightImpact(); onOther(); }}
                accessibilityRole="button"
                hitSlop={6}
                style={({ pressed }) => ({ marginTop: 14, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}
              >
                <Text style={[s.small, { color: p.CORAL, fontWeight: '800' }]}>Going by train, car or ferry instead?</Text>
              </Pressable>
            ) : null}
            {onOther ? null : <Pressable
              onPress={() => {
                lightImpact();
                onClose();
                router.push({ pathname: '/my-trips', params: { add: 'flight' } } as never);
              }}
              accessibilityRole="button"
              hitSlop={6}
              style={({ pressed }) => ({ marginTop: 14, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={[s.small, { color: p.CORAL, fontWeight: '800' }]}>Import a booking email, screenshot or calendar</Text>
            </Pressable>}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function YearChips({ years, year, onPick }: { years: number[]; year: number | 'all'; onPick: (y: number | 'all') => void }) {
  const { s, p } = useFS();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {(['all', ...years] as (number | 'all')[]).map((y) => {
        const on = y === year;
        return (
          <Pressable key={String(y)} onPress={() => onPick(y)} accessibilityRole="button" style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipText, on && { color: p.INK }]}>{y === 'all' ? 'All time' : y}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export default function FlightsScreen({ openAdd, openHotels, openCarrier, openDate, openTab, openHistory, openShared }: { /** from the simple page: the Add a flight sheet first */ openAdd?: boolean; /** the hotel passport's own button was tapped */ openHotels?: boolean; /** a flight someone shared (stayodds.com/flight/) */ openShared?: { f?: string; a?: string; b?: string; t?: string; u?: string }; /** a flight history file opened with StayOdds */ openHistory?: string; openCarrier?: string; openDate?: string; /** from the Passport widget / complication: stayodds://flights?tab=passport */ openTab?: 'family' | 'passport' } = {}) {
  const { hotels: allHotels, tripCollections } = useStayOdds();
  const places = usePastPlaces();
  // the globe and space behind the status bar are always dark: white clock, signal and Wi-Fi, in light mode too
  // (Oliver 14 Dec, folded Duo: only the green battery ring showed)
  useScreenStatusBar('light');
  // Android: a mounted <StatusBar> is what lasts. Setting the style once lost to the Trips tab under this page, whose own
  // <StatusBar> goes as this one opens and handed the clock back to black on the dark map (23 Dec, Pixel Fold)
  const [pageFocused, setPageFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setPageFocused(true);
      return () => setPageFocused(false);
    }, [])
  );
  const { s, p } = useFS();
  const insets = useSafeAreaInsets();
  const rail = useRailInsets({ rail: false });
  const top = insets.top;
  // iPhone Duo: the status bar runs down one side. Like Flighty's map, the flight card runs right up to that edge
  // and starts just under the clock and signal, instead of leaving an empty strip (Oliver 13 Dec)
  const sideBar = insets.right > 40 ? insets.right : 0;
  // the same column whichever edge it is on, for the choices that only ask whether there is one
  const sideCol = Math.max(insets.left, insets.right) > 40 ? Math.max(insets.left, insets.right) : 0;
  const { width: winW, height: winH } = useWindowDimensions();
  const home = useHomeTimeZone();
  const [country, setCountry] = useState<string | null>(null);
  const [flights, setFlights] = useState<FlightItem[] | null>(null);
  const [family, setFamily] = useState<FlightItem[] | null>(null);
  const [addingFamily, setAddingFamily] = useState(false);
  const [sharedFlight, setSharedFlight] = useState<FlightLink | null>(null);
  const [addingMine, setAddingMine] = useState(!!openAdd);
  const [now, setNow] = useState(Date.now());
  const [pick, setPick] = useState<string | null>(null);
  // wide screens: the card only shows once you tap a flight, then slides away again (Oliver 14 Dec)
  const [cardOpen, setCardOpen] = useState(false);
  // Oliver 14 Dec: no zooming flight along the route when a flight opens (on any platform); the map shows the whole route
  const fly = 0;
  const slide = useRef(new Animated.Value(0)).current; // 0 hidden, 1 open
  const drag = useRef(new Animated.Value(0)).current;
  const cardAtTop = useRef(true);
  const showCard = useCallback(
    (on: boolean) => {
      setCardOpen(on);
      wideY.setValue(wideMax.current);
      Animated.timing(slide, { toValue: on ? 1 : 0, duration: on ? 420 : 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      if (!on) drag.setValue(0);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slide, drag]
  );
  const pickFlight = useCallback(
    (k: string) => {
      lightImpact();
      // tapping the open flight again puts the card away
      if (k === pick && cardOpen) return showCard(false);
      setPick(k);
      showCard(true);
      if (peekRef.current) snapSheet(true);
    },
    [pick, cardOpen, showCard]
  );
  // pull the card down to put it away
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => cardAtTop.current && g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 90 || g.vy > 0.8) {
            Animated.timing(drag, { toValue: 600, duration: 220, useNativeDriver: false }).start(() => showCard(false));
          } else Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
        },
      }),
    [drag, showCard]
  );
  // narrow screens: both panels rest at one of two heights, low (the globe and the route show above) or up; drag the
  // handle or the card between them (Oliver 14 Dec: "drag the cards down so we can see the Earth")
  const walletImg = useImage(require('../assets/rail/wallet-rail.png'));
  const sheetY = useRef(new Animated.Value(0)).current; // 0 up, peekRef.current low
  const peekRef = useRef(0);
  const sheetAt = useRef(0);
  const sheetBase = useRef(0);
  // folded Duo rail: the bottom buttons stop taking taps once the sheet has pushed them away (they fade out)
  const duoPushRef = useRef(1e6);
  const [railHidden, setRailHidden] = useState(false);
  useEffect(() => {
    const id = sheetY.addListener(({ value }) => {
      sheetAt.current = value;
      const hide = value > duoPushRef.current + 25;
      setRailHidden((h) => (h === hide ? h : hide));
    });
    return () => sheetY.removeListener(id);
  }, [sheetY]);
  const snapSheet = useCallback((low: boolean) => {
    Animated.spring(sheetY, { toValue: low ? peekRef.current : 0, useNativeDriver: false, bounciness: 3 }).start();
  }, [sheetY]);
  const sheetPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5 && ((g.dy > 0 && cardAtTop.current) || (g.dy < 0 && sheetAt.current > 4)),
        onPanResponderGrant: () => {
          sheetY.stopAnimation();
          sheetBase.current = sheetAt.current;
        },
        onPanResponderMove: (_e, g) => sheetY.setValue(Math.max(0, Math.min(peekRef.current + 40, sheetBase.current + g.dy))),
        onPanResponderRelease: (_e, g) => {
          const at = sheetBase.current + g.dy;
          snapSheet(g.vy > 0.5 ? true : g.vy < -0.5 ? false : at > peekRef.current / 2);
        },
      }),
    [sheetY, snapSheet]
  );
  // the list has its own scroll, so there the box follows it: scroll up from low and the box comes up too, pull down past
  // the top and it goes low again (Oliver 25 Dec, folded Duo: the box opens small). Once per drag.
  const listDrag = useRef(false);
  const onListScroll = useCallback((e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const y = e.nativeEvent.contentOffset.y;
    if (!listDrag.current || !peekRef.current) return;
    if (y > 10 && sheetAt.current > 4) {
      listDrag.current = false;
      snapSheet(false);
    } else if (y < -45 && sheetAt.current < 4) {
      listDrag.current = false;
      snapSheet(true);
    }
  }, [snapSheet]);
  // open screens: the card rests halfway down and drags up from anywhere on it to the list's top, then scrolls; pull it
  // down from its resting place to put it away (Oliver 20 Dec, open Duo: "I can't drag the whole card up")
  const wideY = useRef(new Animated.Value(0)).current; // 0 up, wideMax.current resting
  const wideMax = useRef(0);
  const wideAt = useRef(0);
  const wideBase = useRef(0);
  const [wideUp, setWideUp] = useState(false);
  useEffect(() => {
    const id = wideY.addListener(({ value }) => {
      wideAt.current = value;
      const up = value < 4;
      setWideUp((u) => (u === up ? u : up));
    });
    return () => wideY.removeListener(id);
  }, [wideY]);
  const snapWide = useCallback((up: boolean) => {
    Animated.spring(wideY, { toValue: up ? 0 : wideMax.current, useNativeDriver: false, bounciness: 4 }).start();
  }, [wideY]);
  const widePan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5 && ((g.dy > 0 && cardAtTop.current) || (g.dy < 0 && wideAt.current > 4)),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          wideY.stopAnimation();
          wideBase.current = wideAt.current;
        },
        onPanResponderMove: (_e, g) => {
          const v = wideBase.current + g.dy;
          wideY.setValue(Math.max(0, Math.min(wideMax.current, v)));
          drag.setValue(Math.max(0, v - wideMax.current));
        },
        onPanResponderRelease: (_e, g) => {
          const v = wideBase.current + g.dy;
          if (v - wideMax.current > 90 || (v >= wideMax.current && g.vy > 0.8)) {
            Animated.timing(drag, { toValue: 600, duration: 220, useNativeDriver: false }).start(() => showCard(false));
            return;
          }
          Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
          snapWide(g.vy < -0.5 ? true : g.vy > 0.5 ? false : v < wideMax.current / 2);
        },
        onPanResponderTerminate: () => {
          Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
          snapWide(wideAt.current < wideMax.current / 2);
        },
      }),
    [wideY, drag, showCard, snapWide]
  );
  const [yearPick, setYearPick] = useState<number | 'all' | null>(null);
  // two views, like Flighty's My Flights and Passport tabs (Oliver 13 Dec: the list sat confusingly below the log)
  // a third view for friends' and family's flights (Oliver 14 Dec)
  const [tab, setTab] = useState<'flights' | 'family' | 'passport'>(openTab ?? 'flights');
  useEffect(() => {
    if (openTab) setTab(openTab);
  }, [openTab]);

  const [history, setHistory] = useState(false);
  const [moving, setMoving] = useState(false);
  const [sharing, setSharing] = useState(false);
  // forget the file once it is dealt with, so opening the same one again works
  const closeHistory = () => {
    setHistory(false);
    if (openHistory) router.setParams({ history: undefined } as never);
  };
  const [allPast, setAllPast] = useState(false);
  useEffect(() => {
    if (openHistory) setHistory(true);
  }, [openHistory]);
  const load = useCallback(() => {
    void loadAllFlights(home).then(setFlights).catch(() => setFlights([]));
    void loadFamilyFlightItems(home).then(setFamily).catch(() => setFamily([]));
  }, [home]);
  useEffect(() => {
    load();
    const id = setInterval(() => setNow(Date.now()), 30000);
    // flights that arrive from your other devices show straight away
    const off = onPastFlights(load);
    return () => { clearInterval(id); off(); };
  }, [load]);

  // opened from the trip planner for one flight: show that flight's card (Oliver 14 Dec: the planner plans, Flights
  // follows the flight, so the planner's flight buttons lead here)
  const opened = useRef(''); // the link already opened, so the next widget tap opens its own flight
  useEffect(() => {
    const link = `${openCarrier}|${openDate ?? ''}`;
    if (!openCarrier || !flights || !family || opened.current === link) return;
    const norm = (v?: string) => (v || '').replace(/\s+/g, '').toUpperCase();
    const match = (f: FlightItem) => norm(f.leg.carrier) === norm(openCarrier) && (!openDate || f.leg.date === openDate);
    // a family flight from the widget opens on the Family tab
    const famHit = flights.find(match) ? null : family.find(match);
    const hit = flights.find(match) ?? famHit;
    if (!hit) return;
    opened.current = link;
    if (famHit) setTab('family');
    setPick(hit.key);
    showCard(true);
    // folded: start low, after the first layout has worked out how low that is
    setTimeout(() => peekRef.current && snapSheet(true), 50);
  }, [flights, family, openCarrier, openDate, showCard, snapSheet]);

  const avail = winW - rail.left - rail.right;
  // a flight someone shared: open it when it's already here (yours or one you follow), else offer to follow it
  const sharedKey = openShared ? `${openShared.f}|${openShared.t}` : '';
  useEffect(() => {
    if (!sharedKey || !flights || !family || opened.current === `shared ${sharedKey}`) return;
    opened.current = `shared ${sharedKey}`;
    const x = readFlightLink(openShared!);
    if (!x) {
      Alert.alert(t('This link is missing part of the flight.'), t('Ask for it to be sent again.'));
      return;
    }
    const zone = airportTimeZone(x.from);
    void sharedFlightFree(flightPlusKey(x.flight, zone ? new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(x.dep) : undefined));
    const norm = (v?: string) => (v || '').replace(/\s+/g, '').toUpperCase();
    const same = (f: FlightItem) => norm(f.leg.carrier) === x.flight && Math.abs(f.dep - x.dep) < 18 * 3600_000;
    const own = flights.find(same);
    const hit = own ?? family.find(same);
    if (!own) setTab('family');
    if (hit) {
      setPick(hit.key);
      showCard(true);
      setTimeout(() => peekRef.current && snapSheet(true), 50);
    } else if (x.arr < Date.now() - 24 * 3600_000) Alert.alert(t('This flight has already landed.'));
    else {
      setSharedFlight(x);
      setAddingFamily(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedKey, flights, family, showCard, snapSheet]);

  // wide screens (the open Duo, iPad, Fold, landscape): two columns that use the whole width (Oliver 13 Dec: "a huge
  // amount of black space at the side ... a waste of space")
  const wide = avail >= 820;
  const cardTop = Math.round(winH * 0.5);
  const listTop = wide ? top + 10 + (IOS && !sideCol ? 48 : 0) : Math.round(winH * 0.4);
  // where the cards rest: open screens push the flight card down to cardTop; narrow ones can go low, about two thirds down
  const wideRest = wide ? Math.max(0, cardTop - listTop) : 0;
  // folded, the box rests high enough to show your next flight whole (Oliver 26 Dec 2026)
  const lowRest = wide ? 0 : Math.max(0, Math.round(winH * 0.5 - listTop));
  // a folded phone's outer screen is short: the box opens low there, so the globe has the room; drag it up for the rest
  // (Oliver 25 Dec: "The box should be opened smaller on the folded screen")
  const { hinge } = useFoldablePosture();
  const folded = !WEB && !wide && ((IOS && !!sideCol) || hinge != null);
  // folding or unfolding puts the card back at its opening height: it came out of a fold full height, over the route
  // (Oliver 23 Dec, Duo and Android folds)
  const wasWide = useRef<string | null>(null);
  const cardScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useLayoutEffect(() => {
    const now = `${wide}|${folded}`;
    const turned = wasWide.current !== now;
    const moved = wideMax.current !== wideRest;
    wasWide.current = now;
    wideMax.current = wideRest;
    peekRef.current = lowRest;
    if (turned) {
      wideY.stopAnimation();
      sheetY.stopAnimation();
      wideY.setValue(wideRest);
      sheetY.setValue(cardOpen || folded ? lowRest : 0);
      sheetAt.current = cardOpen || folded ? lowRest : 0; // set before the listener below exists, on the first draw
      drag.setValue(0);
      cardScroll.current?.scrollTo({ y: 0, animated: false });
      cardAtTop.current = true;
    } else if (moved && !wideUp) wideY.setValue(wideRest);
  }, [wide, folded, wideRest, lowRest, cardOpen, wideUp, wideY, sheetY, drag]);
  // folded iPhone Duo: our own rail inside the sheet's right margin, riding with it, instead of the system's header Back
  // and bottom toolbar, which stayed put while the sheet moved (Oliver 20 Dec, from Flighty)
  const duoRail = IOS && !WEB && !!sideCol && !wide;
  const pad = 16;
  const leftW = wide ? Math.round(Math.min(500, Math.max(360, avail * 0.42))) : avail - pad * 2;
  const rightW = wide ? avail - leftW - pad * 3 + sideBar : avail - pad * 2;

  const mine = flights ?? [];
  const list = tab === 'family' ? family ?? [] : mine;
  const live = list.filter((f) => stageOf(f, now, cachedLiveFlight(f.leg.carrier, f.leg.date)) !== 'past');
  const past = list.filter((f) => !live.includes(f)).reverse();
  const hero = list.find((f) => f.key === pick) ?? live[0] ?? past[0] ?? null;
  const thisYear = new Date().getFullYear();
  const flownYears = new Set(list.map((f) => new Date(f.dep).getFullYear()));
  // this year is always there, flights or not (Oliver 13 Dec: someone using the app now expects 2026)
  const years = [...new Set([...flownYears, thisYear])].sort((a, b) => b - a);
  const year = yearPick ?? (flownYears.has(thisYear) || !hero ? thisYear : new Date(hero.dep).getFullYear());

  const header = (
    <View style={s.header}>
      {IOS && !WEB ? null : (
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} style={s.back}>
          <Ionicons name="chevron-back" size={22} color={p.INK} />
        </Pressable>
      )}
      <Text style={[s.title, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15}>My Flights</Text>
      {/* the plus sits by the title once there is a flight, so the list starts with your flight, not with "Add a flight"
          (Oliver 26 Dec 2026, folded Duo: "it looks like there's no flight") */}
      {tab !== 'passport' && list.length ? (
        <PressableBounce scaleTo={0.9}
          onPress={() => { lightImpact(); if (tab === 'family') setAddingFamily(true); else setAddingMine(true); }}
          accessibilityRole="button"
          accessibilityLabel={tab === 'family' ? t("Follow a friend's or family member's flight") : t('Add a flight')}
          hitSlop={8}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === 'family' ? '#0F766E' : '#E8501A' }}
        >
          <Ionicons name={tab === 'family' ? 'person-add' : 'add'} size={tab === 'family' ? 19 : 25} color="#FFFFFF" />
        </PressableBounce>
      ) : null}
      <View style={{ flex: 1 }} />
      {duoRail ? null : <FeaturesButton />}
    </View>
  );

  const empty =
    tab === 'family' ? (
      family && !list.length ? (
        <View style={[s.empty, { marginTop: 14 }]}>
          <Ionicons name="people-outline" size={36} color={p.CORAL} />
          <Text style={s.emptyTitle}>Follow someone's flight</Text>
          <Text style={[s.small, { textAlign: 'center' }]}>Add a friend or family member's flight number and date. You'll see it here and on the Flight board widget with live status, gate and landing time.</Text>
        </View>
      ) : null
    ) : flights && !list.length ? (
      <View style={s.empty}>
        <Ionicons name="airplane-outline" size={36} color={p.CORAL} />
        <Text style={s.emptyTitle}>No flights yet</Text>
        <Text style={[s.small, { textAlign: 'center' }]}>Add a flight to a trip, or import a booking email, and it shows here with live status, gate and the flight board.</Text>
      </View>
    ) : null;

  // swipe left to delete: your own flight comes off its trip too; a family flight stops being followed (the example
  // trip's flights stay, they come back with the example)
  const deleteFlight = (f: FlightItem) => {
    const no = (f.leg.carrier || 'this flight').toUpperCase();
    const done = () => {
      if (pick === f.key) setPick(null);
      load();
    };
    if (f.familyId) {
      askDelete(`Stop following ${f.who}?`, `${no} comes off your Family flights and the widget.`, 'Remove', () => void removeFamilyFlight(f.familyId!).then(done));
      return;
    }
    if (f.logId) {
      askDelete(`Delete ${no}?`, t('It comes off your flights and your Passport.'), 'Delete', () => void removePastFlight(f.logId!).then(done));
      return;
    }
    askDelete(`Delete ${no}?`, `It comes off ${f.tripName} too.`, 'Delete', () => void removeFlightFromTrips(f.key).then(done));
  };
  const flightChanged = (key?: string) => {
    load();
    if (key) setPick(key);
  };
  const swipeRow = (f: FlightItem, row: React.ReactElement) =>
    f.demo ? row : (
      <SwipeToDelete label={(f.leg.carrier || 'flight').toUpperCase()} onDelete={() => deleteFlight(f)}>
        {row}
      </SwipeToDelete>
    );
  const nameOf = (stopId: string) => {
    const h = allHotels.find((x) => x.id === baseHotelId(stopId));
    return h?.location?.split(',')[0]?.trim() || h?.name || 'the next stay';
  };

  const [adding, setAdding] = useState(false);
  const historyBar = (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); setMoving(false); setHistory(true); }} accessibilityRole="button" accessibilityLabel={t('Bring your flights from Flighty or another app')} style={({ pressed }) => [s.addBar, { marginTop: 16, borderBottomWidth: 0 }, pressed && { opacity: 0.8 }]}>
      <View style={[s.addPlus, { backgroundColor: '#3B6CF0' }]}>
        <Ionicons name="cloud-download-outline" size={18} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.addTitle, { color: p.INK }]}>{t('Bring your past flights')}</Text>
        <Text style={s.small} numberOfLines={2}>{t('From Flighty, myFlightradar24 or OpenFlights')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.SUB} />
    </PressableBounce>
  );

  // the Passport on another phone: iCloud does it between Apple devices, this does it between any two (Oliver 26 Dec)
  const moveBar = (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); setMoving(true); setHistory(true); }} accessibilityRole="button" accessibilityLabel={t('Copy your Passport')} style={({ pressed }) => [s.addBar, { marginTop: 4, borderBottomWidth: 0 }, pressed && { opacity: 0.8 }]}>
      <View style={[s.addPlus, { backgroundColor: '#0F766E' }]}>
        <Ionicons name="phone-portrait-outline" size={18} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.addTitle, { color: p.INK }]}>{t('Copy your Passport')}</Text>
        <Text style={s.small} numberOfLines={2}>{t('To another phone, iPhone or Android')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.SUB} />
    </PressableBounce>
  );

  const lists = (
    <>
      {live.length ? (
        <View style={{ marginTop: 6, gap: 2 }}>
          <Text style={[s.section, { marginBottom: 4 }]}>{t('Coming up')}</Text>
          {live.map((f, i) => (
            <React.Fragment key={f.key}>
              {i > 0 ? <Connection a={live[i - 1]} b={f} /> : null}
              <Rise i={i}>{swipeRow(f, <FlightRow f={f} now={now} selected={hero?.key === f.key} onPress={() => (!WEB ? pickFlight(f.key) : setPick(f.key))} />)}</Rise>
            </React.Fragment>
          ))}
        </View>
      ) : null}
      {past.length ? (
        <View style={{ marginTop: live.length ? 20 : 6, gap: 2 }}>
          <Text style={[s.section, { marginBottom: 4 }]}>{t('Flown')}</Text>
          {(allPast ? past : past.slice(0, 12)).map((f, i) => (
            <Rise key={f.key} i={live.length + i}>{swipeRow(f, <FlightRow f={f} now={now} selected={hero?.key === f.key} onPress={() => (!WEB ? pickFlight(f.key) : setPick(f.key))} />)}</Rise>
          ))}
          {past.length > 12 && !allPast ? (
            <Pressable onPress={() => { lightImpact(); setAllPast(true); }} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.TILE, marginTop: 12, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[s.famGoText, { color: p.INK }]}>{t('Show all {n} flown flights', { n: past.length })}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {tab === 'flights' && !WEB ? historyBar : null}
    </>
  );

  const log = list.length ? (
    <View style={{ gap: 12, marginTop: 4 }}>
      <YearChips years={years} year={year} onPick={setYearPick} />
      {WEB ? null : <PassportBook list={list} year={year} now={now} home={homeIso(list, home)} onOpen={(k) => { setPick(k); setTab('flights'); showCard(true); }} />}
      <HotelPassport year={year} openNow={openHotels} />
      {!WEB && tab === 'passport' ? (
        <>
          <AddPastTrips open={adding} onPress={() => setAdding((v) => !v)} />
          {adding ? <View>{historyBar}<PhotoTripsRow home={homeIso(list, home)} />{moveBar}</View> : null}
        </>
      ) : null}
      <LogCard list={list} year={year} now={now} onCountry={setCountry} />
      {WEB ? null : <PassportWalletButton make={() => walletPassport(list, year, placeCountries(places, year))} />}
      <PassportCountries open={country} setOpen={setCountry} list={list} year={year} now={now} homeZone={home} onOpen={(k) => { setPick(k); setTab('flights'); if (!WEB) showCard(true); }} />
      {!WEB && tab === 'passport' ? <PassportExpiry list={list} home={homeIso(list, home)} now={now} /> : null}
      <LongestFlights list={list} year={year} onOpen={(k) => { setPick(k); setTab('flights'); if (!WEB) { showCard(true); } }} />
    </View>
  ) : !WEB && tab === 'passport' ? (
    <View style={{ gap: 12, marginTop: 4 }}>
      {historyBar}
      {moveBar}
      <PhotoTripsRow home={null} />
      <PassportBook list={list} year="all" now={now} home={null} onOpen={() => undefined} />
      <HotelPassport year="all" openNow={openHotels} />
      <PassportCountries open={country} setOpen={setCountry} list={list} year="all" now={now} homeZone={home} onOpen={() => undefined} />
      <PassportExpiry list={list} home={null} now={now} />
    </View>
  ) : null;

  const yearList = year === 'all' ? list : list.filter((f) => new Date(f.dep).getFullYear() === year);

  const tabs = (
    <>
    <FullPageBar page="flights" noWatch style={{ marginBottom: 10 }} />
    <View style={s.seg}>
      {([['flights', 'Flights', 'airplane'], ['family', 'Family', 'people'], ['passport', 'Passport', 'globe-outline']] as const).map(([k, label, icon]) => (
        <Pressable key={k} onPress={() => { lightImpact(); setTab(k); }} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={[s.segBtn, tab === k && s.segOn]}>
          <Ionicons name={icon} size={17} color={tab === k ? p.INK : p.SUB} />
          <Text style={[s.segText, tab === k && { color: p.INK }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{label}</Text>
        </Pressable>
      ))}
    </View>
    </>
  );


  // the wide row only while there is nothing yet; after that the plus by the title does it
  const addBar = list.length ? null : tab === 'family' ? <AddFamilyBar onPress={() => { lightImpact(); setAddingFamily(true); }} /> : <AddFlightBar onPress={() => setAddingMine(true)} />;
  const familySheet = (
    <>
      {sharing && hero ? <ShareLiveSheet f={hero} onClose={() => setSharing(false)} /> : null}
      <FlightHistorySheet
        visible={history}
        move={moving && !openHistory}
        flown={flights}
        uri={openHistory}
        onClose={closeHistory}
        onAdded={() => {
          closeHistory();
          load();
          setYearPick('all');
          showCard(false);
          setTab('passport');
        }}
      />
      <AddFamilySheet visible={addingFamily} shared={sharedFlight} onClose={() => { setAddingFamily(false); setSharedFlight(null); }} onAdded={(id) => { setAddingFamily(false); setSharedFlight(null); load(); setPick(`fam-${id}`); if (!WEB) { showCard(true); } }} />
      <AddMyFlightSheet
        visible={addingMine}
        trips={tripCollections}
        nameOf={nameOf}
        placeOf={(stopId) => {
          const h = allHotels.find((x) => x.id === baseHotelId(stopId));
          return h && Number.isFinite(h.lat) && Number.isFinite(h.lng) ? { lat: h.lat, lng: h.lng } : null;
        }}
        onClose={() => setAddingMine(false)}
        onAdded={(key) => {
          setAddingMine(false);
          setTab('flights');
          load();
          setPick(key);
          if (!WEB) showCard(true);
        }}
      />
    </>
  );

  // the map behind everything, edge to edge (Oliver 14 Dec: "the maps could go straight across the entire screen ...
  // the map should be on top and the card should be drawn over the top", like the trip planner)
  const heroA = hero ? airportByCode(hero.leg.fromCode) : null;
  const heroB = hero ? airportByCode(hero.leg.toCode) : null;
  const heroLive = hero ? cachedLiveFlight(hero.leg.carrier, hero.leg.date) : null;
  const heroStage = hero ? stageOf(hero, now, heroLive) : 'upcoming';
  const [globeNear, setGlobeNear] = useState(false);
  const heroPos = usePlanePosition(hero?.leg.carrier, heroA, heroB, heroStage === 'air' && !hero?.demo, now, hero ? (now - hero.dep) / Math.max(1, hero.arr - hero.dep) : undefined);
  const heroProgress = hero && heroStage === 'air' ? heroPos?.part ?? Math.min(1, (now - hero.dep) / (hero.arr - hero.dep)) : heroStage === 'landed' || heroStage === 'past' ? 1 : null;
  const heroColor = flightStatusColor(delayOf(heroLive), heroLive?.flightStatus === 'cancelled');
  const panelX = rail.left + pad;
  const rightX = panelX + leftW + pad;
  // the panels run nearly to the bottom edge, like the trip planner's card (Oliver 14 Dec: space left below them)
  // Android draws under the taskbar, so the panels stop above it with a gap and show their bottom corners, floating
  // like the trip planner's card (Oliver 22 Dec, open Pixel: they looked fixed to the bottom of the screen)
  const panelBottom = Platform.OS === 'android' ? insets.bottom + 16 : Math.max(16, Math.round(insets.bottom * 0.35));
  // zoomed in by hand the map is flat, and one slid aside for the globe ended in a black strip (Oliver's open Duo, 27 Dec
  // 2026): it fills the screen then, and the map itself is told what the list covers, so the same spot stays in the middle
  const listCovers = panelX + leftW - 2;
  const filled = IOS && wide && globeNear && !(cardOpen && tab !== 'passport') && mapLeadingInsetSupported();
  // what the trip planner's card covered is not covered here: left set, the globe came out too big for its space
  useFocusEffect(useCallback(() => { if (IOS) setMapBottomInset(0); }, []));
  useFocusEffect(
    useCallback(() => {
      if (!IOS) return;
      setMapLeadingInset(filled ? listCovers : 0);
      return () => setMapLeadingInset(0);
    }, [filled, listCovers])
  );
  const covered = IOS || wide ? 0 : winH - listTop - (folded ? lowRest : 0);
  const backMap = (box: { x: number; y: number; w: number; h: number }, mapH = winH, north = 0, flyLift = 0, bleed?: { x: number; y: number }) =>
    tab === 'passport' ? (
      <PassportGlobe flights={yearList} dark={p.dark} edge covered={covered} beside={!IOS && wide ? rightX : 0} onNear={setGlobeNear} />
    ) : hero && heroA && heroB && !WEB ? (
      <FlightCardMap onNear={setGlobeNear} from={heroA} to={heroB} codes={hero ? [hero.leg.fromCode || '', hero.leg.toCode || ''] : undefined} dark={!!p.dark} width={winW} height={mapH} progress={heroProgress} plane={heroPos ? { lat: heroPos.lat, lng: heroPos.lng, trail: heroPos.trail, name: t('Over {place}', { place: overName(heroPos) }) } : null} color={heroColor} box={box} open={wide ? (IOS ? cardOpen : true) : false} fly={fly} north={north} flyLift={wide ? 0 : flyLift} flyZoomMin={wide ? 0 : 3.6} bleed={bleed} />
    ) : !hero && !WEB && flights ? (
      // no flight to show yet (an empty Family tab, or nobody's flights at all on a new phone): your own globe, never a
      // black screen
      <PassportGlobe flights={mine} dark={p.dark} edge covered={covered} beside={!IOS && wide ? rightX : 0} onNear={setGlobeNear} />
    ) : null;

  if (!WEB) {
    // one layout for every phone and fold (Oliver 14 Dec, folded Duo: "the map should be full screen"): the map fills
    // the screen behind everything. Open screens keep the list on the left and the card on the right; narrow screens
    // put the list in a panel over the lower half and the card slides up over it, with a rail of controls down the side
    // narrow (Oliver 14 Dec, folded Duo): a slim floating panel like the trip planner's card, with the map all round
    // it and the rail in its own column on the right ("I wanted the card to be thin, like on the trip planner")
    // the trip planner's card, folded (Oliver 14 Dec: "copy the exact design of the trip planner"): about 700 of the
    // 905 points wide, from 40% of the way down to about 65 points above the bottom, the rail in the column beside it
    // Android on its side: the navigation buttons or the camera take one edge, so each side keeps its own space there (the
    // Duo's card runs under its clock column on purpose, see sideBar)
    const edgeL = IOS ? 0 : insets.left;
    const edgeR = IOS ? 0 : insets.right;
    const listX = wide ? panelX : 11 + edgeL;
    // narrow, like Flighty folded: the panel runs nearly edge to edge and the rail's buttons sit in a gutter inside its
    // right side, which the text stays out of, so nothing overlaps until the card is dragged (Oliver 14 Dec)
    const panelW = wide ? leftW : winW - 22 - edgeL - edgeR;
    // iPhone: only the Duo (status bar down one side) puts the toolbar's buttons in a column on the right; every other
    // iPhone has them along the bottom, so a gutter there left an empty strip down the list and card (15 Dec, iPhone 17 Pro)
    // Android's buttons sit in a row along the top, so no strip there either: it cut the card's text short ("On time ·
    // now U...", "TG917 · FRI ...") on Oliver's phone (20 Dec)
    const gutter = wide ? 0 : IOS ? (sideCol ? 58 : 0) : 0;
    const cardX = wide ? rightX : 11 + edgeL;
    // open Duo: the card stops short of the clock and button column on the right, so dragged right up it never runs
    // under them (Oliver 20 Dec)
    const cardW = wide ? winW - rightX - (sideBar && IOS ? sideBar + 6 : pad + insets.right) : panelW;
    // open screens: the card's box starts at the list's top and rests pushed down to cardTop
    // Android's round buttons sit along the top right, so on open screens the card starts below them, not under them
    // (Oliver 22 Dec: they covered the airline logo and the X)
    const cardY = !IOS && wide ? Math.max(listTop, insets.top + 12 + 52 + 12) : listTop;
    // the open part of the screen the route or globe should sit in
    const openX = wide ? rightX : 0;
    const openW = wide ? winW - rightX : winW;
    const openH = wide ? (tab === 'passport' ? winH : cardTop) : listTop + (folded && !cardOpen ? lowRest : 0);
    // (Apple's globe is always drawn in the middle of its map, so on iPhone the map slides to centre it in the open space;
    // Google's flat map fits the route itself, and sliding it left a black strip, Oliver's Pixel Fold 14 Dec)
    const globeOnly = tab === 'passport' || !hero;
    // Oliver's iPad 14 Dec (again): a short route (London to Reykjavik) is drawn on a flat map, which ends in a hard
    // black edge once the map is moved; only a long route needs the globe moved (Apple always draws a zoomed-out globe
    // in the middle of its map). A short one keeps a full-screen map that never moves, and the camera puts the route
    // in the open space; the globe-only views (Passport, an empty Family tab) never slide up either.
    const span = heroA && heroB ? Math.max(Math.abs(heroA.lat - heroB.lat), Math.min(Math.abs(heroA.lng - heroB.lng), 360 - Math.abs(heroA.lng - heroB.lng))) : 0;
    const flatRoute = IOS && wide && !globeOnly && span > 0 && span < 40;
    const mapLeft = IOS && !flatRoute ? Math.round(openX + openW / 2 - winW / 2) : 0;
    // narrow: always centred in the space above the panel (and under the clock); wide: rises with the card
    // narrow: the map is only as tall as the space above the panel (Apple's zoomed-out globe is never smaller than
    // about half its map's height, so a full-height map drew a globe too big for the space: Europe cut off at the top)
    // the globe fills the whole screen and the card sits over its lower half, with the route turned up into the part
    // you can see (Oliver 14 Dec, from Flighty's folded screen)
    const mapH = winH;
    // the map no longer slides up when a card opens (Oliver's Duo 14 Dec, 20:15: the globe was cut where the moved map
    // ended): it stays full height and the camera lifts the route into the space above the card
    // the globe-only views on a phone: Apple draws the globe in the middle of its map, so the map moves up until that is the
    // middle of the space above the box, or as high as it goes without losing the top of the globe (Oliver 25 Dec, folded
    // Duo: "the map on the world passport is not centered"). Stars fill what it leaves; the box covers most of that.
    const clearH = listTop + (folded ? lowRest : 0);
    const globeUp = IOS && !wide && globeOnly;
    const mapTop = globeUp ? Math.min(0, Math.round(Math.max(clearH / 2, top + 10 + winH * 0.275) - winH / 2)) : 0;
    // open iPhone screens, globe only: the map starts at the list's right edge, so Apple's logo stands beside the
    // list. From the screen's own edge it hid behind the list with only the tip of the apple showing (a small white blob).
    const logoLeft = Math.max(0, listX + panelW - 2);
    // Apple sizes the globe by the map's height, so on an upright iPad it was wider than its space and lost both sides:
    // there the map is only as tall as lets the whole globe fit, in the middle, with the stars above and below it
    const globeFits = globeOnly && mapLeft > 0;
    // flown in to one country the map is flat and needs no such room: it fills the screen, never cut at the top and bottom
    const globeH = globeFits && !globeNear ? Math.min(mapH, Math.round(openW * 1.55)) : mapH;
    // Android, open screens: the route fits the map you can see, right of the list, left of the rail and above the card
    const droidBox = { x: rightX + 24, y: top + 24, w: Math.max(200, winW - rightX - 24 - 96), h: Math.max(160, (cardOpen ? cardTop : winH) - top - 64) };
    const box = (!IOS && wide) || flatRoute ? droidBox : IOS && wide && !globeOnly ? { x: droidBox.x - mapLeft - 30, y: droidBox.y - 40, w: Math.max(200, droidBox.w - 100), h: Math.max(140, droidBox.h - 40) } : wide
      // the open screen's route fits the map you can see: right of the list, above the card and left of the rail
      // (Oliver 14 Dec: Bangkok's tag was under the rail)
      ? { x: winW / 2 - 60 - 380, y: winH / 2 - Math.round((openH - top - 40) * 0.75), w: 760, h: Math.max(200, Math.round((openH - top - 40) * 1.5)) }
      : { x: 24, y: top + 12, w: winW - 88, h: Math.max(160, listTop - top - 40) };
    const sheet = null;
    // Android folded too: clear of the navigation bar, so the card floats there as well (Oliver 22 Dec, closed Pixel)
    const sheetBottom = wide || !IOS ? panelBottom : 34;
    // folded Duo: the sheet offset at which the whole group of buttons no longer fits; below it only the first two stay
    const duoButtons = 2 + (hero && tab !== 'passport' ? (hero.tripId ? 1 : 0) + 1 + (cardOpen ? 0 : 1) : 0);
    const duoPushAt = winH - sheetBottom - 18 - (duoButtons * RAIL_ROW + 8) - (listTop + 16) - 25;
    duoPushRef.current = duoPushAt;
    // light mode: pale glass with black icons, dark mode: white icons (Oliver 14 Dec, from Flighty in daylight)
    const railBtn = { tintColor: wide || p.dark ? '#FFFFFF' : '#1B1714' };
    const openPlanner = () => {
      if (!hero) return;
      lightImpact();
      router.push({ pathname: '/my-trips', params: { trip: hero.tripId } } as never);
    };
    // the weather is a full page like Apple Weather (Oliver 14 Dec: the panel over the globe was boring)
    const openWeather = () => {
      if (!hero) return;
      lightImpact();
      // the trip's own stops, as the planner shows them (Oliver 14 Dec: from Flights it showed only Bangkok); worked
      // out from the flights only when the trip has no hotels with dates
      const fromFlights = flightWeatherStops(!hero.tripId ? [hero] : flights || [], hero.tripId);
      if (!hero.tripId) return openTripWeather(hero.tripName, fromFlights);
      const trip = tripCollections.find((c) => c.id === hero.tripId);
      void AsyncStorage.getItem(META_KEY)
        .catch(() => null)
        .then((raw) => {
          const m = readTripMeta(raw)[hero.tripId];
          const stays = trip && m ? tripStopDates(trip, m, allHotels, tripStartDate(m)) : [];
          const today = new Date().toISOString().slice(0, 10);
          const ahead = stays.filter((st) => st.checkOut > today).map((st) => ({ hotel: st.hotel, checkIn: st.checkIn, checkOut: st.checkOut }));
          // the stays, plus where the flights take you in between and at the end (Warsaw on TOS to WAW to LHR)
          const fromTrip = [...weatherInputs(ahead), ...journeyWeatherStops(m, stays.map((st) => ({ hotel: st.hotel, checkIn: st.checkIn, checkOut: st.checkOut })), today)]
            .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || (a.flight ? 1 : 0) - (b.flight ? 1 : 0));
          if (fromTrip.length) return fromTrip;
          for (const st of fromFlights) {
            const near = stays.filter((h) => h.hotel.lat != null && h.hotel.lng != null && Math.abs((h.hotel.lat as number) - st.lat) + Math.abs((h.hotel.lng as number) - st.lng) < 3);
            const stay = near.find((h) => h.checkIn <= st.checkIn && h.checkOut > st.checkIn) || near.find((h) => h.checkIn >= st.checkIn && h.checkIn < st.checkOut);
            if (stay) {
              st.hotel = stay.hotel.name;
              st.hotelId = baseHotelId(stay.hotel.id);
              st.brand = stay.hotel.brand;
            }
          }
          return fromFlights;
        })
        .catch(() => fromFlights)
        .then((stops) => openTripWeather(hero.tripName, stops));
    };
    const shareFlight = () => {
      lightImpact();
      setSharing(true);
    };
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {pageFocused && Platform.OS === 'android' ? <StatusBar style="light" /> : null}
        {familySheet}
        {/* a zoomed-out globe is always drawn in the middle of its map, so the map itself is moved: same size as the
            screen, its middle in the middle of the open space, so the globe is never under the list (Oliver 14 Dec) */}
        {/* the passport map (Passport tab, or an empty Family tab) is widened instead of slid, so a short route's flat
            map still reaches the left edge with its middle in the open space (Oliver's iPad 14 Dec: a black strip down
            the left of London to Reykjavik) */}
        {/* Oliver's iPad 14 Dec (again): a long route's map is moved so its globe sits in the open space, which left a
            plain black strip down the left and along the bottom. Stars now fill whatever the moved map uncovers, so it
            reads as the same space the globe floats in (a wider or taller map would make Apple draw the globe bigger) */}
        {globeUp || (IOS && wide && !flatRoute) ? <StarField w={winW} h={winH} /> : null}
        <Animated.View style={{ position: 'absolute', left: filled ? 0 : globeFits ? logoLeft : mapLeft, top: (globeFits ? Math.round((winH - globeH) / 2) : mapTop) as never, width: globeFits && !filled ? winW + 2 * mapLeft - 2 * logoLeft : winW, height: globeH, backgroundColor: globeUp || (IOS && wide && !flatRoute) ? 'transparent' : '#000' }}>
          {/* Oliver's Duo 14 Dec, 20:15 ("the globe still has a crop on the side"): zoomed in, the globe is bigger than
              the moved map and was cut where it ends; with a card open the map now runs past every edge of the screen */}
          {backMap(box, mapH, wide ? 0 : folded && !cardOpen ? -6 /* lifts the far end of the route clear of the box */ : 14, Math.round(mapH / 2 - (listTop + lowRest) / 2), IOS && wide && !flatRoute && !globeOnly && !filled ? { x: Math.abs(mapLeft), y: 0 } : undefined)}
        </Animated.View>
        {/* the list floats over the map, like the trip planner's card */}
        <Animated.View pointerEvents={cardOpen && !wide ? 'none' : 'auto'} style={[s.panel, sheet, wide ? { position: 'absolute', left: listX, top: listTop, maxHeight: winH - listTop - sheetBottom, width: panelW } : { position: 'absolute', left: listX, top: Animated.add(sheetY, listTop) as never /* its bottom stays put, so low it still floats with all four corners */, bottom: sheetBottom, width: panelW }, wide ? null : { opacity: slide.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }) }]}>
          {wide ? null : (
            <View {...sheetPan.panHandlers} style={{ paddingTop: 8, paddingBottom: 4, alignItems: 'center' }}>
              <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: p.LINE }} />
            </View>
          )}
          {/* open screens: the panel is only as tall as its flights (Oliver 14 Dec: one flight left a huge empty panel) */}
          <ScrollView keyboardDismissMode="on-drag" {...(wide ? null : { onScrollBeginDrag: () => { listDrag.current = true; }, onScroll: onListScroll, scrollEventThrottle: 16 })} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={wide ? { flexGrow: 0, flexShrink: 1 } /* shrink to the panel's maxHeight, or it ran off the screen and never scrolled (Oliver 17 Dec, open Pixel) */ : null} contentContainerStyle={{ padding: 14, paddingRight: 14 + gutter, paddingBottom: wide ? 14 : 30 }} showsVerticalScrollIndicator={false}>
            {header}
            {tabs}
            {tab !== 'passport' ? (
              <>
                {addBar}
                {empty}
                {lists}
              </>
            ) : (
              log
            )}
          </ScrollView>
        </Animated.View>
        {/* the flight card slides up over the lower part; above it the map stays free to drag */}
        {tab === 'passport' || !hero ? null : (
          // a floating panel matching the list: same margins, corners and bottom edge, scrolling inside itself
          <Animated.View
            pointerEvents={cardOpen ? 'auto' : 'none'}
            style={[
              s.panel,
              sheet,
              {
                // resting low, the card's top moves down and its bottom stays put, so it floats with all four corners showing
                // instead of running off the bottom, open or folded (Oliver 22 Dec: "I expect that to be floating too")
                position: 'absolute', left: cardX, top: Animated.add(wide ? wideY : sheetY, cardY) as never, bottom: sheetBottom, width: cardW, backgroundColor: p.CARD,
                opacity: slide,
                transform: [{ translateY: Animated.add(Animated.add(slide.interpolate({ inputRange: [0, 1], outputRange: [winH - cardY, 0] }), drag), 0) }],
              },
            ]}
          >
            {/* the handle: pull down to put the card away, or tap the cross */}
            <View {...(wide ? widePan : sheetPan).panHandlers} style={{ paddingTop: 8, paddingBottom: 2, alignItems: 'center' }}>
              <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: p.LINE }} />
            </View>
            {/* the X sits in the card's own top row, beside the airline logo, so no empty strip above it (Oliver 22 Dec: "a lot
                of space ... a blank space which could be used"); the folded Duo keeps its X in the rail */}
            <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets ref={cardScroll} scrollEnabled={!wide || wideUp} showsVerticalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => (cardAtTop.current = e.nativeEvent.contentOffset.y <= 2)}>
              <View {...(wide ? widePan : sheetPan).panHandlers}>
                <HeroCard key={hero.key} f={hero} onRemoved={flightChanged} width={cardW - gutter} now={now} noMap flat onShare={shareFlight} onClose={duoRail ? undefined : () => showCard(false)} closeGap={0} />
                <View style={{ height: 16 }} />
              </View>
            </ScrollView>
          </Animated.View>
        )}
        {/* the same rail as the trip planner (Oliver 14 Dec: "make it look the same as the trip planner"): the
            system's own glass buttons on iPhone, Back first; a matching rail on Android */}
        {duoRail ? (
          <>
            {/* no system header or toolbar here: their Back and buttons stayed put while the sheet moved */}
            <Stack.Screen options={{ headerShown: false }} />
            {/* one group at the sheet's top corner, moving with it: Back (or X with a flight open), what it can do, the trip
                and its weather. Share is on the open card itself, so it is only here while no card is open */}
            <Animated.View pointerEvents="box-none" style={{ position: 'absolute', zIndex: 20, left: winW - Math.round(sideCol / 2) - 30, top: listTop + 16, transform: [{ translateY: sheetY }] }}>
              <RailGroup>
                {cardOpen ? (
                  <RailRound icon="close" label={t('Close the flight')} onPress={() => showCard(false)} />
                ) : (
                  <RailRound icon="chevron-back" label={t('Back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
                )}
                <FeaturesButton round />
                {hero && tab !== 'passport' && !railHidden ? (
                  <>
                    {!hero.tripId ? null : <RailRound icon="briefcase-outline" label={t('Open this trip in the trip planner')} onPress={openPlanner} />}
                    <RailRound icon="partly-sunny-outline" label={t('Weather for this trip')} onPress={openWeather} />
                    {cardOpen ? null : <RailRound icon="share-outline" label={t('Share this flight with friends and family')} onPress={shareFlight} />}
                  </>
                ) : null}
              </RailGroup>
            </Animated.View>
          </>
          // the Passport is every flight, not one: no trip, weather or flight pass there (Oliver 25 Dec)
        ) : !hero || tab === 'passport' ? null : IOS ? (
          <Stack.Toolbar placement={wide ? "left" : "bottom"} tintColor="#FFFFFF">
            {/* the bottom toolbar keeps the system's own Back above it; the left one replaces it, so Back goes first. Left to a
                swipe from the edge until 27 Dec 2026 (Oliver: "no way out of the flights here"). The X is on the card itself */}
            {wide ? <Stack.Toolbar.Button {...railBtn} iconRenderingMode="template" icon="chevron.backward" accessibilityLabel={t('Back')} onPress={() => { lightImpact(); if (router.canGoBack()) router.back(); else router.replace('/'); }} /> : null}
            {!hero?.tripId ? null : <Stack.Toolbar.Button {...railBtn} iconRenderingMode="template" icon="suitcase" accessibilityLabel={t('Open this trip in the trip planner')} onPress={openPlanner} />}
            <Stack.Toolbar.Button {...railBtn} iconRenderingMode="template" icon="cloud.sun" accessibilityLabel={t('Weather for this trip')} onPress={openWeather} />
            {/* with the flight's card open, Share is on the card */}
            {cardOpen ? null : <Stack.Toolbar.Button {...railBtn} iconRenderingMode="template" icon="square.and.arrow.up" accessibilityLabel={t('Share this flight with friends and family')} onPress={shareFlight} />}
          </Stack.Toolbar>
        ) : (
          // Android: the same buttons as the iPhone's rail, folded or open (Oliver 14 Dec: parity)
          // Android: Material 3 floating action buttons in the phone's Material You colours, like the app's own tab
          // rail; no Back here (the system back and the header arrow do that). Oliver 14 Dec: the iPhone-style pill
          // didn't fit with Android
          // the trip planner's own Android buttons: round dark pills in a row along the top, coloured icons (Oliver 14 Dec:
          // "they should look the same"); no Back here, the system back and the header arrow do that
          <View style={{ position: 'absolute', flexDirection: 'row', gap: 8, alignItems: 'center', top: insets.top + 12, right: 12 + insets.right }}>
            {!hero?.tripId ? null : <Pill icon="briefcase" color="#FF8B5E" label="Open this trip in the trip planner" text="Trip" disabled={!hero} onPress={openPlanner} />}
            <Pill icon="partly-sunny" color="#F2A33A" label="Weather for this trip" text="Weather" disabled={!hero} onPress={openWeather} />
            {cardOpen ? null : <Pill icon="share-social" color="#FFFFFF" label="Share this flight with friends and family" text="Share" onPress={shareFlight} />}
          </View>
        )}
      </View>
    );
  }

  if (wide) {
    return (
      <View style={{ flex: 1, backgroundColor: p.BG, flexDirection: 'row', paddingLeft: rail.left + pad, gap: pad }}>
        {pageFocused && Platform.OS === 'android' ? <StatusBar style="light" /> : null}
        {familySheet}
        {tab === 'passport' ? (
          // the globe fills the whole right half, up to the edge and under the status bar, like Flighty's Passport
          <View style={{ position: 'absolute', top: 0, bottom: 0, right: 0, left: rail.left + pad + leftW + pad }}>
            <PassportGlobe flights={yearList} dark={p.dark} edge />
          </View>
        ) : null}
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={{ width: leftW, flexGrow: 0 }} contentContainerStyle={{ paddingTop: top + 8, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
          {header}
          {tabs}
          {tab !== 'passport' ? (
            <>
              {addBar}
              {empty}
              {lists}
            </>
          ) : (
            log
          )}
        </ScrollView>
        {/* not drawn on Passport: an empty column here sat over the globe and took every touch (Oliver 14 Dec) */}
        {tab === 'passport' ? null : (
        <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets style={{ width: rightW, flexGrow: 0 }} contentContainerStyle={{ paddingTop: sideBar ? 150 : top + 12, paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
          {hero ? <HeroCard key={hero.key} f={hero} onRemoved={flightChanged} onShare={() => { lightImpact(); setSharing(true); }} width={rightW} mapH={Math.max(260, Math.round(winH * 0.46))} now={now} /> : null}
        </ScrollView>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: p.BG }}>
      {familySheet}
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingTop: top + 8, paddingBottom: insets.bottom + 40, paddingLeft: rail.left + pad, paddingRight: rail.right + pad }}>
        {header}
        {tabs}
        {tab !== 'passport' ? (
          <>
            {addBar}
            {empty}
            {hero ? (
              WEB || !heroA || !heroB ? (
                <View style={{ marginTop: 16 }}>
                  <HeroCard key={hero.key} f={hero} onRemoved={flightChanged} onShare={() => { lightImpact(); setSharing(true); }} width={rightW} mapH={Math.round(rightW * 0.55)} now={now} />
                </View>
              ) : (
                // phones: the map runs edge to edge across the screen and the card is drawn over its lower edge
                <View style={{ marginTop: 16, marginHorizontal: -(rail.left + pad) }}>
                  <View style={{ height: Math.round(winW * 0.78), overflow: 'hidden' }}>
                    <FlightCardMap from={heroA} to={heroB} codes={hero ? [hero.leg.fromCode || '', hero.leg.toCode || ''] : undefined} width={winW} height={Math.round(winW * 0.78)} progress={heroProgress} plane={heroPos ? { lat: heroPos.lat, lng: heroPos.lng, trail: heroPos.trail, name: t('Over {place}', { place: overName(heroPos) }) } : null} color={heroColor} box={{ x: 20, y: 16, w: winW - 40, h: Math.round(winW * 0.78) - 70 }} />
                  </View>
                  <View style={{ marginTop: -44, paddingHorizontal: rail.left + pad }}>
                    <HeroCard key={hero.key} f={hero} onRemoved={flightChanged} onShare={() => { lightImpact(); setSharing(true); }} width={rightW} now={now} noMap />
                  </View>
                </View>
              )
            ) : null}
            {lists}
          </>
        ) : (
          <>
            <View style={{ marginTop: 4 }}>
              <PassportGlobe flights={yearList} dark={p.dark} height={Math.round(Math.min(420, rightW * 0.9))} />
            </View>
            {log}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function mk(p: Pal) {
  return StyleSheet.create({
  featBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: p.CARD, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: p.LINE },
  featBtnText: { color: p.INK, fontSize: 13.5, fontWeight: '800' },
  featGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 18 },
  featTile: { flexGrow: 1, flexBasis: 280, backgroundColor: p.CARD, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: p.LINE, gap: 6 },
  featIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  featTitle: { color: p.INK, fontSize: 16, fontWeight: '700', marginTop: 6 },
  featBody: { color: p.SUB, fontSize: 14, fontWeight: '600', lineHeight: 21 },
  seg: { flexDirection: 'row', backgroundColor: p.TILE, borderRadius: 14, padding: 4, marginBottom: 14 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 10, borderRadius: 11 },
  segOn: { backgroundColor: p.CARD, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  segText: { color: p.SUB, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  flagRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  flagRing: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  flagBrand: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '800' },
  longCode: { position: 'absolute', bottom: 0, color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  tagPill: { alignSelf: 'flex-start', borderWidth: 1.5, borderColor: '#FCD34D', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { color: '#FCD34D', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  until: { width: 58, alignItems: 'center', justifyContent: 'center' },
  untilN: { color: p.INK, fontSize: 24, fontWeight: '600', letterSpacing: -0.5 },
  untilU: { color: p.SUB, fontSize: 10, fontWeight: '600', letterSpacing: 0.6, textAlign: 'center' },
  rowTitle: { color: p.INK, fontSize: 15.5, fontWeight: '600', letterSpacing: -0.2 },
  timeChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 },
  chipCode: { color: p.SUB, fontSize: 13, fontWeight: '500' },
  chipTime: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  conn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 26, marginVertical: -2 },
  connLine: { position: 'absolute', left: 42, top: -10, bottom: -10, width: 2 },
  heroTitle: { color: p.INK, fontSize: 22, fontWeight: '700', letterSpacing: -0.4, marginTop: 2 },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 16, borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
  bannerTitle: { fontSize: 16, fontWeight: '700' },
  bannerSub: { color: p.INK, fontSize: 13, fontWeight: '700', marginTop: 2, opacity: 0.85 },
  bannerBig: { fontSize: 22, fontWeight: '900' },
  arcCode: { position: 'absolute', bottom: -4, color: p.SUB, fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: p.LINE },
  legPlace: { color: p.SUB, fontSize: 13.5, fontWeight: '700' },
  legTime: { fontSize: 30, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  badge: { minWidth: 76, alignItems: 'center', backgroundColor: '#E8501A', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  badgeK: { color: 'rgba(255,255,255,0.85)', fontSize: 10.5, fontWeight: '900', letterSpacing: 1 },
  badgeV: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  glowCard: { borderRadius: 26, padding: 20, overflow: 'hidden' },
  glow: { position: 'absolute', width: 340, height: 340, borderRadius: 170, opacity: 0.7 },
  logTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', letterSpacing: 1.2 },
  logSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, fontWeight: '800', letterSpacing: 1, marginTop: 4 },
  logGrid: { flexDirection: 'row', gap: 12, marginTop: 18 },
  logLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  logBig: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', letterSpacing: -1 },
  logMid: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.5, marginTop: 2 },
  logNote: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700' },
  logBigger: { color: '#FFFFFF', fontSize: 38, fontWeight: '900', letterSpacing: -1.5 },
  longTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', marginTop: -2 },
  longNote: { color: 'rgba(214,226,255,0.85)', fontSize: 14, fontWeight: '700', marginTop: 4 },
  longBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  longBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  addBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.LINE },
  addPlus: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  addTitle: { color: p.CORAL, fontSize: 15, fontWeight: '600' },
  famSheet: { width: '100%', maxWidth: 460, borderRadius: 26, padding: 20, borderWidth: 1 },
  famLabel: { color: p.SUB, fontSize: 11.5, fontWeight: '900', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 },
  famInput: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, fontWeight: '700' },
  famGo: { marginTop: 18, backgroundColor: '#0F766E', borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
  famGoText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  chipOn: { backgroundColor: p.CARD, borderWidth: 1, borderColor: p.LINE },
  chipText: { color: p.SUB, fontSize: 14.5, fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: p.TILE, alignItems: 'center', justifyContent: 'center' },
  title: { color: p.INK, fontSize: 25, fontWeight: '700', letterSpacing: -0.4 },
  hero: { backgroundColor: p.CARD, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: p.LINE },
  panel: { backgroundColor: p.BG, borderRadius: 30, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  rail: { position: "absolute", width: 46, paddingVertical: 6, gap: 4, borderRadius: 23, backgroundColor: "rgba(28,24,22,0.82)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.18)", alignItems: "center", shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  heroBody: { padding: 18 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flightNo: { color: p.INK, fontSize: 17, fontWeight: '900', letterSpacing: -0.3 },
  small: { color: p.SUB, fontSize: 12.5, fontWeight: '400' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13, fontWeight: '800' },
  code: { color: p.INK, fontSize: 32, fontWeight: '900', letterSpacing: -1.5 },
  city: { color: p.SUB, fontSize: 13.5, fontWeight: '700', marginTop: -2 },
  time: { color: p.INK, fontSize: 18, fontWeight: '800', marginTop: 6, fontVariant: ['tabular-nums'] },
  was: { color: p.SUB, fontSize: 14, fontWeight: '700', textDecorationLine: 'line-through' },
  bar: { height: 4, borderRadius: 2, backgroundColor: p.LINE, marginTop: 16, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: p.LINE },
  countLabel: { color: p.SUB, fontSize: 13, fontWeight: '800', letterSpacing: 1.2 },
  flap: { backgroundColor: p.dark ? '#24201D' : '#FFFFFF', borderWidth: p.dark ? 0 : 1, borderColor: p.LINE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  flapSeam: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: p.dark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.08)' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  cardClose: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: p.TILE },
  tile: { backgroundColor: p.TILE, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minWidth: '30%', flexGrow: 1 },
  tileLabel: { color: p.SUB, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  tileEmpty: { fontSize: 15, fontWeight: '800' },
  tileValue: { color: p.INK, fontSize: 17, fontWeight: '700', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  action: { flex: 1, gap: 2, backgroundColor: p.CARD, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11, borderWidth: 1, borderColor: p.LINE },
  actionText: { color: p.INK, fontSize: 14.5, fontWeight: '800', marginTop: 8 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: p.CARD, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 10, borderWidth: 1, borderColor: p.LINE },
  statValue: { color: p.CORAL, fontSize: 20, fontWeight: '900' },
  statLabel: { color: p.SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, marginTop: 2 },
  section: { color: p.INK, fontSize: 18, fontWeight: '700', letterSpacing: -0.2, marginLeft: 4 },
  row: { flexDirection: 'row', gap: 14, backgroundColor: p.BG, paddingVertical: 12, paddingLeft: 6, paddingRight: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.LINE },
  date: { width: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(232,80,26,0.16)', borderRadius: 14, paddingVertical: 8 },
  dateMon: { color: p.CORAL, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  dateDay: { color: p.INK, fontSize: 20, fontWeight: '900', lineHeight: 28 },
  dateWk: { color: p.SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  rowFlight: { color: p.INK, fontSize: 14, fontWeight: '900' },
  rowStatus: { fontSize: 12.5, fontWeight: '600' },
  rowRoute: { color: p.INK, fontSize: 18, fontWeight: '900', letterSpacing: -0.5 },
  rowTimes: { color: p.SAND, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  mapPill: { backgroundColor: p.CARD, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1, borderColor: p.LINE },
  mapPillText: { color: p.INK, fontSize: 12.5, fontWeight: '900', letterSpacing: 0.5 },
  mapDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 3, marginTop: 4 },
  mapFoot: { position: 'absolute', left: 12, right: 12, bottom: 10, flexDirection: 'row', justifyContent: 'space-between' },
  mapChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: p.CARD, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: p.LINE },
  mapChipText: { color: p.INK, fontSize: 12.5, fontWeight: '800' },
  mapFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 40, backgroundColor: 'rgba(23,21,19,0.35)' },
  empty: { alignItems: 'center', gap: 10, backgroundColor: p.CARD, borderRadius: 24, padding: 26, borderWidth: 1, borderColor: p.LINE },
  emptyTitle: { color: p.INK, fontSize: 17, fontWeight: '700' },
  emptyBtn: { marginTop: 6, backgroundColor: p.CORAL, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
  emptyBtnText: { color: '#1B0F08', fontWeight: '900', fontSize: 13.5 },
});
}

const STY = { light: mk(LIGHT), dark: mk(DARK) };
export function useFS() {
  const { isDark } = useThemeColors();
  return isDark ? { s: STY.dark, p: DARK } : { s: STY.light, p: LIGHT };
}

/** a still field of small stars, like the space round Apple's globe, behind a map that has been moved (iPad, Duo) */
const StarField = React.memo(function StarField({ w, h }: { w: number; h: number }) {
  const stars = React.useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: Math.round((w * h) / 5200) }, (_, i) => ({ i, x: rnd() * w, y: rnd() * h, r: rnd() < 0.85 ? 1 : 1.6, o: 0.35 + rnd() * 0.55 }));
  }, [w, h]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, backgroundColor: '#000' }}>
      {stars.map((st) => (
        <View key={st.i} style={{ position: 'absolute', left: st.x, top: st.y, width: st.r, height: st.r, borderRadius: st.r, backgroundColor: '#fff', opacity: st.o }} />
      ))}
    </View>
  );
});
