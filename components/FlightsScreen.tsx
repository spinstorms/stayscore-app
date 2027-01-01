import { PICKED } from '../lib/palette';
import { FitRow } from './FitRow';
import { FoldRow, FullTop, Group, LineRow, PageTabs, type PageTab } from './FullPage';
import { LoyaltyRow, useLoyaltySheets } from './Loyalty';
import { fmtNum } from '../lib/format';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, RoutePlane } from '../lib/SystemIcon';
import { Image as ExpoImage } from 'expo-image';
import { router, Stack, useIsFocused, useSegments } from 'expo-router';
import { DelayChips } from './trips/NextUpBlock';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, BackHandler, Easing, I18nManager, Image, Keyboard, Linking, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text as RawText, TextInput, useWindowDimensions, View } from 'react-native';
import { Modal } from './SheetModal';
import { addFamilyFlight, changeFamilyFlight, loadFamilyFlights, parseFlightDate } from '../lib/familyFlights';
import { townName } from '../lib/townName';
import { addFlightToTrip, lookupMyFlight, type FlightLookup } from '../lib/flightTrips';
import { parseBoardingPass, type PassLeg } from '../lib/boardingPass';
import { canReadBoardingPass, canScanBoardingPass, pickBoardingPassCodes, scanBoardingPass } from '../lib/bookingImportNative';
import { airportTown } from '../lib/legSlots';
import { readTripMeta as readMetaForAdd } from '../lib/demoTrip';
import type { TripCollection } from '../lib/store';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import ViewShot from 'react-native-view-shot';
import { FLOAT_GAP, floatBox, floatRoom, screenCorners, photoBox } from '../lib/floatBox';
import { useFoldablePosture, useRailInsets } from '../lib/layout';
import { RailShortcuts } from './RailShortcuts';
import { useLaptop } from '../lib/laptop';
import { LaptopTop } from './LaptopTop';
import { shareImageFile } from '../lib/shareImage';
import { useThemeColors } from '../lib/theme';
import { aircraftName } from '../lib/aircraft';
import { airlineProgrammeForCode } from '../lib/airlineStatus';
import { airportByCode, airportCountry, airportTimeZone, estimateFlightMinutes, formatInZone, localTimeToDate, searchAirports, type Airport, flightTimeChange } from '../lib/airports';
import { isDemoLeg, readTripMeta } from '../lib/demoTrip';
import { setBoardFlight, setFlightBoardOpen } from '../lib/flightBoard';
import { BoardByTap } from './FoldHelp';
import { FlightWalk } from './HomeWalk';
import { PageCovered } from './SimplePageBar';
import { clearLine, SKY_NAMES, skyLine, useAirportWeather, type SkyKind } from '../lib/airportWeather';
import { FLIGHT_COLORS, flightStatusColor } from '../lib/flightColors';
import { applyLiveTimes, cachedLiveFlight, flightPlusKey, heldOnGroundByData, holdLine, fetchRouteTimes, routeMissText, useLiveFlight, type LiveFlight, type RouteFlight, legEnds } from '../lib/flightStatus';
import { awayFromHome, legTimes, useHomeTimeZone, type LegTimes } from '../lib/homeTime';
import { readFlightLink, type FlightLink } from '../lib/flightLink';
import { calendarDaysUntil, farOff, flightCountdown, timeAgo, timeLength } from '../lib/countdown';
import { lightImpact } from '../lib/haptics';
import { buildPointsMapLayout } from '../lib/staticRouteMap';
import { Text } from '../lib/TText';
import { FLAG_IMAGES } from '../lib/flagImages';
import { countryName, flagEmoji } from '../lib/regionFlags';
import { useReduceMotion } from '../lib/reduceMotion';
import { allTripLegs, baseHotelId, chainLegs, flightLegKey, legFlights, type TransportLeg, type TripPlanMeta } from '../lib/tripExport';
import { AirlineBadge } from './AirlineBadge';
import { BoardLink } from './flights/AirportBoardScreen';
import { AirportMapButton } from './flights/AirportMapButton';
import { AirportInside } from './flights/AirportSheet';
import { DelayRights } from './flights/DelayRights';
import { sharedFlightFree } from '../lib/flightPlus';
import { FlightPlusCard } from './flights/FlightPlusCard';
import { flightFromText } from '../lib/flightText';
import { NumberFound, leftOn, useFlightNumber, onDay, withPart } from './flights/NumberFound';
import { RouteNumbers } from './flights/RouteNumbers';
import { OnBoardCard } from './flights/OnBoardCard';
import { ShareLiveSheet } from './flights/ShareLiveSheet';
import { openTravelBoards } from './TravelBoardsButton';
import { WindowSeat } from './flights/WindowSeat';
import { useGateWas } from '../lib/gateSeen';
import { FactRow, FlightHeader, RouteSides, flightInk, useFlightPhoto } from './flights/FlightCard';
import { PassportCountries, homeIso } from './flights/CountrySheet';
import { PassportExpiry } from './flights/PassportExpiry';
import { PhotoTripsRow } from './flights/PhotoTrips';
import { placeCountries, usePastPlaces } from '../lib/pastPlaces';
import { TripChip, WeatherChip } from './flights/MapChips';
import { FullMap, MapSizeButton } from './map/FullMap';
import MapPlanePanel from './flights/MapPlanePanel';
import { LiveDot, LivePill, isLive } from './flights/LivePanel';
import LateBefore from './flights/LateBefore';
import PlaneBefore from './flights/PlaneBefore';
import type { MapSpots } from '../lib/mapCorner';
import { FlightLine, NextFlightCard, RouteStrip } from './flights/ComingUp';
import { FlightHistorySheet } from './flights/FlightHistorySheet';
import { addPastFlights, changePastFlight, loadPastFlights, onPastFlights } from '../lib/pastFlights';
import PassportGlobe from './PassportGlobe';
import FlightCardMap from './FlightCardMap';
import { placeName as placeUnder, planeOver } from '../lib/planeOver';
import PlaneFacts from './flights/PlaneFacts';
import { planeSays, planeLastHeard, planeStillUp, useLivePlane, usePlanePosition } from '../lib/planePosition';
import type { PlaneNow } from '../lib/planeMath';
import { usesMiles } from '../lib/units';
import { openTripWeather, type WxStopInput } from '../lib/weatherDetail';
import { journeyWeatherStops, weatherInputs } from './trips/TripWeatherCard';
import { tripStartDate, tripStopDates } from '../lib/packing';
import { flightYear } from '../lib/flightYear';
import { askDelete, useDeleteFlight } from './FlightHold';
import { FlightSwipe } from './FlightSwipe';
import { MoveFlightSheet } from './MoveFlight';
import { archivedFlights, archiveFlight, onHomeFlights } from '../lib/homeArchive';
import { useStayOdds } from '../lib/store';
import { useDarkFoot } from '../lib/navButtons';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from 'expo-router';
import { setMapBottomInset, setMapLeadingInset } from '../lib/widgetSync';
import { tripCardColors } from './trips/tripCardColors';
import type { Hotel } from '../lib/types';
import { StayWeatherLine, useStayWeather, weatherLine } from './StayWeather';
import { TripWeatherTeaser } from './weather/TripWeatherScreen';
import { BoxIn, PressableBounce, Rise } from './Motion';
import { HotelPassport } from './flights/HotelPassport';
import { PassportBook } from './flights/PassportBook';
import { SmoothShade } from './SmoothShade';
import { LongestFlights } from './flights/LongestFlights';
import { FlightWalletButton, PassportWalletButton } from './WalletPassButton';
import { addFlightToWallet, flightCanBePass, type WalletPassport } from '../lib/walletPass';
import { t, getLanguage } from '../lib/i18n';
import { prepareSatelliteForRoute } from '../lib/satelliteCorridor';
import { closeUnlessTyping } from '../lib/tapAway';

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
  /** a flight on its own: no page calls it a trip (Oliver, 1 Jan 2027) */
  solo?: boolean;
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
  const alone = new Set<string>();
  for (const k of COLLECTIONS_KEYS) {
    const c = await AsyncStorage.getItem(k).catch(() => null);
    if (!c) continue;
    try {
      const arr = JSON.parse(c) as { id: string; name: string; flightOnly?: boolean }[];
      if (Array.isArray(arr)) for (const x of arr) if (x.flightOnly) alone.add(x.id);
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
      const lt = applyLiveTimes(legTimes(leg, homeZone), cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)));
      const dep = lt.depart?.getTime();
      if (!dep) continue;
      const arrRaw = lt.arrive?.getTime();
      const arr = arrRaw && arrRaw > dep ? arrRaw : dep + 3 * 60 * MIN;
      const key = flightLegKey(leg);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, leg, tripId, tripName: names[tripId] || (isDemoLeg(leg) ? 'Example trip' : 'Your trip'), ...(alone.has(tripId) ? { solo: true } : {}), demo: isDemoLeg(leg), lt, dep, arr });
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
    const lt = applyLiveTimes(legTimes(leg, homeZone), cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)));
    const dep = lt.depart?.getTime();
    if (!dep) continue;
    const arrRaw = lt.arrive?.getTime();
    const arr = arrRaw && arrRaw > dep ? arrRaw : dep + 3 * 60 * MIN;
    out.push({ key: `fam-${leg.id}`, leg, tripId: '', tripName: `${leg.who}'s flight`, demo: false, lt, dep, arr, who: leg.who, familyId: leg.id });
  }
  return out.sort((a, b) => a.dep - b.dep);
}

type Stage = 'upcoming' | 'boarding' | 'air' | 'landed' | 'past';
/** the flight with what is known now in place of its timetable. A late flight past its timetable landing is still in the air: the
 *  map said "landed" and lost the plane while the card counted down to it (30 Dec 2026) */
export function withLive(f: FlightItem, live: LiveFlight | null): FlightItem {
  if (!live || !f.lt) return f;
  const lt = applyLiveTimes(f.lt, live), dep = lt.depart?.getTime() ?? f.dep, arr = lt.arrive?.getTime();
  return { ...f, dep, arr: arr && arr > dep ? arr : f.arr };
}
export function stageOf(item: FlightItem, now: number, live: LiveFlight | null): Stage {
  const f = withLive(item, live);
  // still heard in the air past its landing time: not down yet
  const up = now >= f.arr && now < f.arr + 60 * MIN && live?.flightStatus !== 'landed' && !f.demo && planeStillUp(f.leg.carrier, now);
  if (live?.flightStatus === 'landed' || (now >= f.arr && !up)) return now - f.arr > 6 * 60 * MIN ? 'past' : 'landed';
  // past the departure time but the flight data hasn't seen a take-off: still on the ground (BA612 18 Dec, runway closed)
  if (now >= f.dep) {
    // what the plane itself says comes before both the data and the timetable
    const said = f.demo ? null : planeSays(f.leg.carrier, f.dep, now);
    return said === 'up' ? 'air' : (said === 'ground' || heldOnGroundByData(live, f.dep, now)) && now < f.dep + 3 * 60 * MIN ? 'boarding' : 'air';
  }
  if (f.dep - now < 45 * MIN) return 'boarding';
  return 'upcoming';
}

export function delayOf(live: LiveFlight | null): number {
  return Math.round(live?.depart.delay ?? 0);
}

export function statusLabel(stage: Stage, delay: number, cancelled: boolean, known: boolean, usual = false): string {
  if (cancelled) return 'Cancelled';
  if (stage === 'air') return 'In the air';
  if (stage === 'landed' || stage === 'past') return 'Landed';
  if (stage === 'boarding') return delay >= 5 ? `Boarding · ${delay}m late` : 'Boarding';
  // "On time" only once live data has said so; before that it is just what the timetable says (Oliver: no guesses ever)
  return delay >= 5 ? `Delayed ${delay}m` : known ? 'On time' : usual ? t('Usual times') : t('Scheduled');
}

/** after landing: how late it was, so "Landed" isn't said twice (Oliver's phone, 14 Dec) */
export function landedNote(live: LiveFlight | null, delay: number, f?: FlightItem): string {
  // a flight from another app's history: only what that app knew, never a guessed "On time"
  if (f?.logId && !live) return f.lateMin == null ? t('Flown') : f.lateMin >= 5 ? t('{n} late', { n: span(f.lateMin * MIN) }) : t('On time');
  // nothing ever said how it landed: no guessed "On time" either
  if (live?.arrive.delay == null && live?.depart.delay == null) return t('Flown');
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

/** how late the part that matters now is: the take-off until it has gone, then the landing. "Landed 16:28", its line and
 *  its route stood in the late colour over "7m early" because it had left 19 minutes late (AY 145, 30 Dec 2026) */
function lateNow(live: LiveFlight | null, stage: ReturnType<typeof stageOf>, delay: number, known?: number): number {
  return live && (stage === 'air' || stage === 'landed' || stage === 'past') ? Math.max(0, endDiffs(live, delay, known).arrDiff) : delay;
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

export function clock(at: number, code?: string): string {
  const z = airportTimeZone(code);
  return z ? formatInZone(new Date(at), z).split(' ')[0] : new Date(at).toTimeString().slice(0, 5);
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
export function placeName(place?: string | null, airport?: string | null, code?: string | null): string {
  if (place && place.length > 3) return place;
  const first = airport ? townName(airport) : '';
  return (first && first.length > 2 ? first : airport) || place || code || '';
}

/** one end of the flight, Flighty-like: airport, the time big in the flight's colour, the gate on a badge */

/** the flight's three actions, shared by the card and the Duo's side rail */
function useFlightActions(f: FlightItem, now: number, live: LiveFlight | null) {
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
    setBoardFlight(f.key);
    setFlightBoardOpen(true);
  };
  const lockScreen = async (): Promise<boolean> => {
    lightImpact();
    if (Platform.OS === 'ios') {
      // Apple takes a Lock Screen card down after some hours, and a far-off flight's read "in 548:41:45" (Oliver 24 Dec 2026)
      if (dep - Date.now() > 24 * 3600000) {
        const days = Math.round((new Date(dep).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
        Alert.alert(
          days > 1 ? flightCountdown(days)! : t('Your flight is tomorrow'),
          t('Its Lock Screen card starts by itself 12 hours before take-off. Until then, the Next flight widget counts the days.'),
        );
        return false;
      }
      const { flightLivePayload } = require('../lib/liveFlight') as typeof import('../lib/liveFlight');
      const { startTripLiveActivity, endTripLiveActivity, liveActivityRunningNow } = require('../lib/widgetSync') as typeof import('../lib/widgetSync');
      const { getHomeTimeZone } = require('../lib/homeTime') as typeof import('../lib/homeTime');
      if (liveActivityRunningNow() === true) await endTripLiveActivity().catch(() => false);
      const ok = await startTripLiveActivity(await flightLivePayload(f.leg, f.tripName, undefined, dep, arrRaw && arrRaw > dep ? arrRaw : undefined, await getHomeTimeZone()));
      Alert.alert(ok ? t('On your Lock Screen') : t('Live Activities are off'), ok ? t('{flight} {from} → {to} is on your Lock Screen and in the Dynamic Island.', { flight: flightNo || t('Your flight'), from: f.leg.fromCode ?? '', to: f.leg.toCode ?? '' }) : t('Turn on Live Activities for StayOdds in Settings.'));
      return ok;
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
      return ok;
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
    router.push({ pathname: '/my-trips', params: { trip: f.tripId, from: 'flights' } } as never);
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
        {!f.tripId || f.solo ? null : <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${f.tripName} in the trip planner`} hitSlop={8} style={({ pressed }) => [s.mapChip, pressed && { opacity: 0.7 }]}>
          <Ionicons name="map-outline" size={13} color={pal.INK} />
          <Text style={s.mapChipText}>Open in trip planner</Text>
          <Ionicons name="chevron-forward" size={12} color={pal.INK} />
        </Pressable>}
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

/** Asks for one flight's live data for the whole page, so a flight drawn in two places (the list, and its card over the map)
 *  is still looked up once. Draws nothing. */
function LiveLook({ f, onLive }: { f: FlightItem; onLive: (v: { key: string; live: LiveFlight | null }) => void }) {
  const live = useLiveFlight(f.leg.carrier, f.leg.date, f.lt.depart, f.lt.arrive, legEnds(f.leg));
  useEffect(() => onLive({ key: f.key, live }), [f.key, live, onLive]);
  return null;
}

type HeroCardProps = { /** bring the live figures, further down, into view */ onLive?: (at: React.ComponentRef<typeof View>) => void; /** what LiveLook heard */ live: LiveFlight | null; /** another flight's card is open over this one: this one's plane is not asked after */ still?: boolean; /** the photo runs on under the Duo's buttons, wider than the text */ photoW?: number; /** where the card has no Share of its own floating over it */ onShare?: () => void; f: FlightItem; /** a flight was removed, or changed (then its new key) */ onRemoved?: (key?: string) => void; width: number; mapH?: number; now: number; noActions?: boolean; /** the card's own close button (Oliver 14 Dec: the X belongs to the card, not the globe) */ onClose?: () => void; /** the map is drawn behind the card, across the screen */ noMap?: boolean; /** inside a panel that already has the corners and edge */ flat?: boolean };

/** the whole flight slides left for Delete, like the lines under it (Oliver, 1 Jan 2027: a flight in the air, and the page it
 *  opens on, had Delete only behind Edit) */
function HeroCard(x: HeroCardProps) {
  const remove = useDeleteFlight();
  if (WEB || x.noActions || x.f.demo || !x.onRemoved) return <HeroCardInside {...x} />;
  return (
    <FlightSwipe label={(x.f.leg.carrier || '').toUpperCase()} round={26} onDelete={() => void remove(x.f, () => x.onRemoved?.())}>
      <HeroCardInside {...x} />
    </FlightSwipe>
  );
}

function HeroCardInside({ onLive, f, live, still, width, mapH, now, noActions, noMap, flat, onClose, photoW, onRemoved, onShare }: HeroCardProps) {
  const { s, p } = useFS();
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
  const color = flightStatusColor(lateNow(live, stage, delay, lt.delayMin), cancelled);
  const from = airportByCode(f.leg.fromCode);
  const to = airportByCode(f.leg.toCode);
  // where the plane really is, when the free network hears it; else its place goes by the times
  const pos = usePlanePosition(f.leg.carrier, from, to, (stage === 'air' || (stage === 'boarding' && now >= dep)) && !f.demo && !still, now, (now - dep) / Math.max(1, arr - dep), { dep, arr });
  // followed live while this page is the one in front
  const inFront = useIsFocused();
  const liveAt = useRef<React.ComponentRef<typeof View>>(null);
  /** the plane itself has been heard before take-off: what it says is newer than its first airport's list */
  const [planeHeard, setPlaneHeard] = useState<string | null>(null);
  useLivePlane(f.leg.carrier, from, to, !!pos && inFront && !still);
  const progress = stage === 'air' ? pos?.part ?? Math.min(1, (now - dep) / (arr - dep)) : stage === 'landed' || stage === 'past' ? 1 : null;
  // save the satellite strip along the route on Wi-Fi in the two days before take-off, for the offline flight map
  // and in the air too, on plane Wi-Fi
  const soon = (stage === 'upcoming' || stage === 'boarding' || stage === 'air') && dep - now < 48 * 3600000;
  useEffect(() => {
    if (soon && !f.demo) void prepareSatelliteForRoute(from, to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soon, f.leg.fromCode, f.leg.toCode]);
  const miles = flightMiles(f.leg);
  const gate = live?.depart.gate || (f.leg as TransportLeg & { gate?: string }).gate;
  const terminal = live?.depart.terminal || f.leg.terminal;
  const belt = live?.arrive.baggage;
  const goal = stage === 'air' ? arr : dep;
  // green means "on time", so nothing is green until live data has said so
  const known = !!live || f.logId != null;
  const planeName = live?.aircraft || f.leg.aircraft ? aircraftName(live?.aircraft || f.leg.aircraft) : null;
  const photo = useFlightPhoto(f.leg.carrier, live?.aircraft || f.leg.aircraft, airportCountry(f.leg.toCode));
  // "Fri 9 Jul", in the phone's language and the airport's own day
  const day = new Intl.DateTimeFormat(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: airportTimeZone(f.leg.fromCode) || undefined }).format(new Date(dep)).replace(',', '');
  const timeChange = flightTimeChange(f.leg.fromCode, f.leg.toCode, f.leg.date);
  // far away it counts months and years, never "194d 06h" (Oliver, 27 Dec 2026)
  const dayCount = calendarDaysUntil(f.leg.date);
  const farDays = stage === 'upcoming' && dayCount != null && farOff(dayCount).unit !== 'days' ? dayCount : null;
  const flightNo = (f.leg.carrier || '').toUpperCase();
  // opens this flight in the trip planner's flight editor (seat, plane, booking code); not for the example trip
  const openLeg = (more?: string) => router.push({ pathname: '/my-trips', params: { trip: f.tripId, from: 'flights', at: String(Date.now()), edit: flightLegKey(f.leg), ...(more ? { more } : {}) } } as never);
  const editLeg = f.demo || !f.tripId ? undefined : () => openLeg('1');

  const [changing, setChanging] = useState(false);
  // a flight inside a trip is changed there; any other one right here
  const change = editLeg ? () => openLeg() : (f.familyId || f.logId ? () => setChanging(true) : undefined);

  const { openBoard, lockScreen, canWallet } = useFlightActions(f, now, live);
  // Flighty-style ends (Oliver 19 Dec, LO 492: "15:29 16m Early · 2h 37m ago", "19:05 15m Late · Arrives in 58m"):
  // each end in its own status colour, the timetable time struck through when the real or estimated one differs
  const { depDiff, arrDiff } = old ? { depDiff: 0, arrDiff: f.lateMin ?? 0 } : endDiffs(live, delay, lt.delayMin);
  const depColor = cancelled ? FLIGHT_COLORS.veryLate : flightStatusColor(Math.max(0, depDiff));
  const arrColor = cancelled ? FLIGHT_COLORS.veryLate : flightStatusColor(Math.max(0, arrDiff));
  const ink = known ? flightInk(color, !!p.dark) : p.INK;
  // your home clock is always on show (Oliver 19 Dec: "the local time where you are from showing at all times ... during
  // the flight and everywhere"): beside each end's time, and now, in the status line
  const homeZone = useHomeTimeZone();
  // the clock at home whenever any part of this flight is on another clock (it was only when landing abroad, so WAW to
  // LHR showed no home time while you sat in Warsaw; Oliver 20 Dec: home time at all times)
  const homeNow = homeZone && awayFromHome(f.leg.fromCode, f.leg.toCode, homeZone) ? `${lt.homeName} ${formatInZone(new Date(now), homeZone).split(' ')[0]}` : null;
  const ago = (ms: number) => (ms >= 7 * 86400000 ? timeAgo(Math.floor(ms / 86400000)) : t('{n} ago', { n: span(ms) }));
  // the gate as an airport sign from the day of the flight until take-off, the belt as one once it has landed
  const gateWas = useGateWas(`${flightNo}:${f.leg.date}`, f.demo ? null : gate);
  const signGate = gate && !cancelled && (stage === 'upcoming' || stage === 'boarding') && dep - now < 86400000 ? gate : null;
  const signBelt = belt && stage === 'landed' ? belt : null;
  const bigWord = stage === 'air' ? t('Lands in') : stage === 'landed' || stage === 'past' ? t('Landed') : cancelled ? t('Cancelled') : now >= dep ? t('Waiting to take off') : t('Departs in');
  const bigNow = stage === 'past' || stage === 'landed' ? (f.noTimes ? '' : clock(arr, f.leg.toCode)) : cancelled || (stage !== 'air' && now >= dep) ? '' : farDays ? timeLength(farDays) : span(Math.max(stage === 'air' ? MIN : 0, goal - now));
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
    // the stop already says which day, so no "+1d"
    const lands = (lt.arriveLocal || clock(arr, f.leg.toCode)).replace(/\s*\+\d+d?$/, '');
    return { key: `land-${to.code}-${arrIso}`, name: placeName(f.lt.arrivePlace, to.name, to.code), lat: to.lat, lng: to.lng, checkIn: arrIso, checkOut: outIso, flight: t('{flight} lands {time}', { flight: flightNo || t('Flight'), time: lands }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage === 'past', to?.code, arrIso, flightNo, lt.arriveLocal]);

  return (
    <View style={[s.hero, { width }, flat && { boxShadow: undefined, borderRadius: 0, overflow: 'visible' }]}>
      {noMap ? null : <RouteMap f={f} width={width} height={Math.round(Math.min(WEB ? 240 : 340, Math.max(190, width * (WEB ? 0.36 : 0.46))))} progress={progress} color={color} duration={lt.durationLabel || ''} />}
      {/* design A (Oliver, 27 Dec 2026): your plane on top with the route on it, then what matters now, both airports side by
          side, one slim row of facts, and the window and weather as two pictures */}
      <FlightHeader
        photo={photo} width={photoW ?? width} wide={width > 560} gapEnd={photoW ? photoW - width : 0} carrier={f.leg.carrier}
        title={t('{from} to {to}', { from: placeName(lt.departPlace, from?.name, f.leg.fromCode), to: placeName(lt.arrivePlace, to?.name, f.leg.toCode) })}
        sub={[f.who, flightNo || t('Flight'), `${day}${stage === 'past' && flightYear({ dep, leg: f.leg }) !== new Date(now).getFullYear() ? ` ${flightYear({ dep, leg: f.leg })}` : ''}`, planeName].filter(Boolean).join(' · ')}
        onShare={onShare ? <ShareFlightButton small onPress={onShare} /> : null}
        onEdit={change && !noActions ? change : undefined} onClose={onClose} onAddPlane={!planeName && editLeg && !f.who ? editLeg : undefined}
      />
      {changing ? <EditFlightSheet f={f} onClose={() => setChanging(false)} onSaved={(k) => { setChanging(false); onRemoved?.(k); }} onDeleted={() => { setChanging(false); onRemoved?.(); }} /> : null}
      <View style={s.heroBody}>
        {/* one big thing first (the countdown, the gate, the belt), then the flight and its times, then everything else (Oliver
            chose it on 30 Dec 2026). No gate or belt: the countdown, or the landing time, stays the big thing */}
        {signGate ? <AirportSign word={t('Gate')} big={signGate} care={!!gateWas} /> : signBelt ? <AirportSign word={t('Bags on belt')} big={signBelt} /> : null}
        <View accessible style={{ alignItems: 'center' }}>
          {signGate || signBelt ? (
            <Text style={{ color: ink, fontSize: 21, lineHeight: 27, fontWeight: '900', textAlign: 'center' }}>{signBelt ? t('Landed {time}', { time: clock(arr, f.leg.toCode) }) : `${bigWord} ${bigNow}`}</Text>
          ) : (
            <>
              <Text style={[s.bannerTitle, { color: ink, textAlign: 'center' }]}>{bigWord}</Text>
              {bigNow ? <Text style={{ alignSelf: 'stretch', textAlign: 'center', color: ink, fontSize: 56, lineHeight: 64, fontWeight: '900', letterSpacing: -1.2, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1.2}>{bigNow}</Text> : null}
            </>
          )}
          <Text style={[s.bannerSub, { textAlign: 'center' }]} numberOfLines={3}>
            {stage === 'landed' && live ? offsetNote(arrDiff) : stage === 'landed' || stage === 'past' ? landedNote(live, delay, f) : f.leg.usualTimes && !live && !cancelled && stage === 'upcoming' ? t('Usual times. We check them again nearer the day.') : stage === 'boarding' && now >= dep && !cancelled ? (planeSays(f.leg.carrier, dep, now) === 'ground' ? t('Still on the ground') : t('No take-off seen yet')) : statusLabel(stage, delay, cancelled, !!live)}
            {gateWas && signGate ? ` · ${t('was {n}', { n: gateWas })}` : ''}
            {homeNow && !old && !(f.leg.usualTimes && !live) ? ` · ${t('now {time}', { time: homeNow })}` : ''}
          </Text>
        </View>
        {pos && onLive && isLive(pos.at, now) ? <LivePill pos={pos} onPress={() => { lightImpact(); if (liveAt.current) onLive(liveAt.current); }} /> : null}
        {stage === 'air' ? <WayFlown part={progress ?? 0} pos={pos} color={color} /> : null}

        {f.who || f.demo || old || noActions || cancelled || stage !== 'upcoming' ? null : <CardStarts dep={dep} now={now} onNow={lockScreen} flight={f.leg} />}

        <RouteSides
          onPlace={!f.tripId || f.solo ? undefined : () => router.push({ pathname: '/my-trips', params: { trip: f.tripId, from: 'flights' } } as never)}
          length={lt.durationLabel} miles={miles ? (usesMiles() ? `${fmtNum(miles)} mi` : `${fmtNum(Math.round(miles * 1.609344))} km`) : null} progress={progress} noLine={stage === 'air'}
          from={{
            code: f.leg.fromCode || '', place: from?.name || lt.departPlace || '', color: known ? flightInk(depColor, !!p.dark) : p.INK,
            time: f.noTimes ? '' : lt.departLocal || clock(dep, f.leg.fromCode), was: Math.abs(depDiff) >= 5 && f.leg.departTime ? f.leg.departTime : null,
            note: [Math.abs(depDiff) >= 5 ? offsetNote(depDiff) : null, stage === 'upcoming' || stage === 'boarding' ? null : ago(now - dep)].filter(Boolean).join('\n') || null,
            badge: gate && !signGate ? { k: 'Gate', v: gate } : terminal ? { k: 'Terminal', v: terminal } : null, wait: stage === 'upcoming' || stage === 'boarding',
            more: [gate && !signGate && terminal ? `${t('Terminal')} ${terminal}` : null, lt.departHome ? t('{time} at home', { time: lt.departHome.split(' ')[0] }) : null, live?.depart.desks && stage !== 'air' && stage !== 'landed' && stage !== 'past' ? t('Check-in desks {n}', { n: live.depart.desks }) : null].filter((x): x is string => !!x),
          }}
          to={{
            code: f.leg.toCode || '', place: to?.name || lt.arrivePlace || '', color: known ? flightInk(arrColor, !!p.dark) : p.INK,
            time: f.noTimes ? '' : lt.arriveLocal || clock(arr, f.leg.toCode), was: Math.abs(arrDiff) >= 5 && f.leg.arriveTime ? f.leg.arriveTime : null,
            note: [Math.abs(arrDiff) >= 5 ? offsetNote(arrDiff) : null, stage === 'landed' || (stage === 'past' && !old) ? ago(now - arr) : null].filter(Boolean).join('\n') || null,
            badge: belt && !signBelt ? { k: 'Belt', v: belt } : live?.arrive.gate ? { k: 'Gate', v: live.arrive.gate } : live?.arrive.terminal ? { k: 'Terminal', v: live.arrive.terminal } : null, wait: false, home: lt.diffLabel !== 'same time' ? lt.arriveHome : null,
            more: [live?.arrive.terminal && ((belt && !signBelt) || live.arrive.gate) ? `${t('Terminal')} ${live.arrive.terminal}` : null, belt && live?.arrive.gate ? `${t('Gate')} ${live.arrive.gate}` : null].filter((x): x is string => !!x),
          }}
        />
        {old ? null : (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 6 }}>
            <View style={{ flex: 1, alignItems: 'flex-start' }}><AirportInside link code={f.leg.fromCode} terminal={terminal} />{noActions ? null : <BoardLink code={f.leg.fromCode} mine={f.leg.carrier} color={p.CORAL} />}<AirportMapButton code={f.leg.fromCode} gate={gate} terminal={terminal} color={p.CORAL} /></View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}><AirportInside link code={f.leg.toCode} terminal={live?.arrive.terminal} />{noActions ? null : <BoardLink code={f.leg.toCode} mine={f.leg.carrier} color={p.CORAL} />}<AirportMapButton code={f.leg.toCode} gate={live?.arrive.gate} terminal={live?.arrive.terminal} color={p.CORAL} /></View>
          </View>
        )}
        {/* "We're delayed" here too (Oliver 18 Dec): from 3 h before the timetable departure until take-off, your own
            delay while the flight data still says on time */}
        {!f.who && !f.demo && !noActions && !cancelled && f.leg.carrier && f.leg.date && stage !== 'landed' && stage !== 'past' && now > f.dep - 3 * 3600000 && (stage === 'air' || now < f.dep + 3 * 3600000) ? (
          <DelayChips carrier={f.leg.carrier} date={f.leg.date} liveDelay={delay} light={!p.dark} inAir={stage === 'air'} arriveMs={arr} schedArriveMs={arr - Math.round(live?.arrive.delay ?? 0) * 60000} arriveClock={lt.arriveLocal?.split(' ')[0]} />
        ) : null}
        {/* where the plane is and all it says, under the flight itself */}
        {pos ? <View ref={liveAt} collapsable={false}><PlaneNowLine pos={pos} now={now} lands={arr} worked={live?.arrive.by === 'plane'} /></View> : stage === 'air' && !f.demo && !still && now < arr ? <PlaneQuiet f={f} from={from} to={to} /> : null}
        {/* before you leave: the very plane you will fly on */}
        {!still && !f.demo && !cancelled && live?.reg && from && (stage === 'upcoming' || stage === 'boarding') && dep - now < 9 * 3600000 ? <PlaneBefore reg={live.reg} from={from} code={f.leg.fromCode || ''} over={overName} p={p} dep={dep} type={live.aircraft} span={span} onHeard={setPlaneHeard} /> : null}
        {/* it stops on the way to you, and left its first airport late */}
        {!still && !f.demo && !old && !cancelled && !f.noTimes && f.leg.carrier && f.leg.fromCode && from && !(live?.reg && planeHeard === live.reg) && (stage === 'upcoming' || stage === 'boarding') && dep - now < 14 * 3600000 ? <LateBefore flight={f.leg.carrier.replace(/\s/g, '').toUpperCase()} from={f.leg.fromCode} to={f.leg.toCode} at={from} place={airportByCode} due={f.dep} dep={dep} type={live?.aircraft} span={span} p={p} /> : null}
        {/* side by side: which side to sit on, and the weather where you land (tap for the full page) */}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {old || stage === 'past' || stage === 'landed' ? null : <WindowSeat f={f} card />}
          {landStop ? <TripWeatherTeaser card title={placeName(f.lt.arrivePlace, to?.name, f.leg.toCode)} stops={[landStop]} /> : null}
        </View>
        {old || stage === 'past' ? null : <AirportNews live={live} />}
        {old || stage === 'past' || stage === 'landed' || cancelled || f.demo || f.noTimes ? null : <AirportSkies from={f.leg.fromCode} to={f.leg.toCode} dep={dep} arr={arr} off={stage === 'air'} now={now} />}
        {f.demo || noActions || old || stage === 'past' ? null : <FlightPlusCard p={p} flightKey={flightPlusKey(f.leg.carrier, f.leg.date)} />}
        {f.who || f.demo || noActions ? null : <DelayRights f={f} lateMin={arrDiff} cancelled={cancelled} />}
        {/* your own flight, from the day before until it lands */}
        {!f.who && !noActions && !old && !cancelled && (stage === 'boarding' || stage === 'air' || (stage === 'upcoming' && dep - now < 24 * 3600000)) ? <OnBoardCard p={p} inAir={stage === 'air'} tripId={f.tripId} onMap={openTravelBoards} /> : null}
        {noActions || old ? null : (
          <>
            {canWallet ? (
              // the official button, with what the pass is beside it
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
                <FlightWalletButton leg={f.leg} plain style={{ marginTop: 0 }} />
                <Text style={[s.small, { flex: 1 }]}>{t('Flight details for your Lock Screen on the day. Not a boarding pass.')}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: canWallet ? 10 : 14 }}>
              <CardButton icon="tv-outline" label={t('Flight board')} onPress={openBoard} />
              <CardButton icon={Platform.OS === 'ios' ? 'phone-portrait-outline' : 'notifications-outline'} label={Platform.OS === 'ios' ? t('Lock Screen') : t('Live alert')} onPress={() => void lockScreen()} />
            </View>
          </>
        )}
        {/* seat and booking code always have a space, filled in from the flight's editor in the trip (Oliver 14 Dec); at the bottom, as they are often empty (30 Dec) */}
        <FactRow
          facts={[
            ...(f.who || noActions ? [] : [
              { k: 'seat', label: t('Seat'), value: f.leg.seat, onAdd: editLeg },
              { k: 'ref', label: t('Booking code'), value: f.leg.bookingRef, copy: true, onAdd: editLeg },
            ]),
            ...(timeChange ? [{ k: 'tz', label: t('Time change'), value: timeChange }] : []),
            ...(!landStop && arrLine ? [{ k: 'wx', label: t('Weather'), value: arrLine.text }] : []),
          ]}
        />
        {f.solo && !noActions ? <TripFromFlight f={f} onMoved={() => onRemoved?.(f.key)} /> : null}
        {/* the last thing on the page: our own answer comes first (Oliver, 29 Dec 2026: "not so in your face as it seems like we lack confidence") */}
        {!old && !f.demo && !cancelled && f.leg.carrier && dep - now < 24 * 3600000 && now - arr < 6 * 3600000 ? <OtherTrackers carrier={f.leg.carrier} /> : null}
        {f.demo || noActions || f.familyId ? null : <BackOnHomeButton k={flightLegKey(f.leg)} />}
        {f.demo || noActions || f.familyId || f.logId || !f.tripId || f.solo ? null : <MoveFlightButton f={f} onMoved={() => onRemoved?.(f.key)} />}
        {f.demo || noActions || (!f.familyId && !f.logId && !f.tripId) ? null : <DeleteFlightButton f={f} onDeleted={() => onRemoved?.()} />}
        {f.demo ? <Text style={[s.small, { marginTop: 10 }]}>Example flight from the example trip. Add your own flights in Trips.</Text> : null}
      </View>
    </View>
  );
}

/**
 * A flight number typed in the box on Home: that flight's own live card, right there under the box (Oliver, 30 Dec 2026: "if you typed
 * in the flight number and that would bring up the information in that box too"). Nothing is saved until Add is tapped.
 */
export function FlightPeek({ text, width, scroll, under }: { /** the bar over the top of that page */ under: number; text: string; width: number; /** the page it stands on, for the Live data button */ scroll: React.RefObject<React.ComponentRef<typeof ScrollView> | null> }) {
  const { s, p } = useFS();
  const home = useHomeTimeZone();
  const flight = flightFromText(text);
  const [picked, setPicked] = useState<{ flight: string; from: string; to: string } | null>(null);
  const found = useFlightNumber(text, true);
  const number = withPart(found, picked?.flight === flight ? picked : null);
  const info = number.info;
  // two flights with one number: the one heard in the air is the one meant, else you choose
  const which = !!info?.parts && picked?.flight !== flight && !info.now;
  const [got, setGot] = useState<{ key: string; item: FlightItem | null } | null>(null);
  const [live, setLive] = useState<{ key: string; live: LiveFlight | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id); }, []);
  const from = which ? undefined : info?.from, to = info?.to, left = info ? leftOn(info) : null;
  const want = flight && from && to ? `${flight}|${from}|${to}|${left ?? ''}` : '';
  useEffect(() => {
    if (!want || !flight || !from || !to) return undefined;
    let on = true;
    // up there now: the day it left. Otherwise today's flight, by the clock where it leaves from
    const date = left ?? new Intl.DateTimeFormat('en-CA', { timeZone: airportTimeZone(from) || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    void lookupMyFlight({ flight, date, part: { from, to } }).catch(() => null).then((r) => {
      if (!on) return;
      const lt = r?.ok ? legTimes(r.leg, home) : null, dep = lt?.depart?.getTime(), arr = lt?.arrive?.getTime();
      setGot({ key: want, item: r?.ok && lt && dep ? { key: flightLegKey(r.leg), leg: r.leg, tripId: '', tripName: '', demo: false, lt, dep, arr: arr && arr > dep ? arr : dep + 3 * 60 * MIN } : null });
    });
    return () => { on = false; };
  }, [want, flight, from, to, left, home]);
  const item = got?.key === want ? got.item : null;
  const add = () => { lightImpact(); router.push({ pathname: '/flights', params: { add: '1', f: flight ?? '' } } as never); };
  const loading = number.looking || (!!want && got?.key !== want);
  const said = item ? (live?.key === item.key ? live.live : cachedLiveFlight(item.leg.carrier, item.leg.date, legEnds(item.leg))) : null;
  const upTo = item ? withLive(item, said) : null, stage = upTo ? stageOf(upTo, now, said) : null;
  const byTimes = upTo ? (now - upTo.dep) / Math.max(1, upTo.arr - upTo.dep) : 0;
  const a = airportByCode(from), b = airportByCode(to);
  const pos = usePlanePosition(flight ?? undefined, a, b, stage === 'air' || (stage === 'boarding' && byTimes >= 0), now, byTimes, upTo ? { dep: upTo.dep, arr: upTo.arr } : undefined);
  const progress = stage === 'air' ? pos?.part ?? Math.min(1, byTimes) : stage === 'landed' || stage === 'past' ? 1 : null;
  // the flight and its map side by side where there is room, so no half is left empty
  const wide = width >= 640, cardW = wide ? Math.round((width - 14) * 0.5) : width, mapW = wide ? width - 14 - cardW : width;
  const button = info && !which && !loading ? (
    <Pressable onPress={add} accessibilityRole="button" style={({ pressed }) => [s.famGo, { marginTop: 0 }, pressed && { opacity: 0.8 }]}>
      <Text style={s.famGoText}>{t('Add to my flights')}</Text>
    </Pressable>
  ) : null;
  const map = upTo ? <View style={{ width: mapW, borderRadius: 26, overflow: 'hidden' }}><RouteMap f={upTo} width={mapW} height={wide ? 460 : Math.round(width * 0.8)} progress={progress} color={flightStatusColor(lateNow(said, stage ?? 'upcoming', delayOf(said)), said?.flightStatus === 'cancelled')} duration="" /></View> : null;
  return (
    <View style={{ gap: 12 }}>
      {item ? (
        <>
          <LiveLook f={item} onLive={setLive} />
          {wide ? null : button}
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, alignItems: 'flex-start' }}>
            <HeroCard key={item.key} f={item} live={said} width={cardW} now={now} noActions noMap onLive={(at) => toLive(scroll, at, under)} />
            <View style={{ width: mapW, gap: 14 }}>{map}{wide ? button : null}</View>
          </View>
        </>
      ) : number.unknown ? (
        <Text style={{ color: p.INK, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{t('We could not find that flight. Check the number.')}</Text>
      ) : (
        <NumberFound info={info} looking={loading} ink={p.INK} sub={p.SUB} tile={p.CARD} line={p.LINE} unpicked={which} onPart={which ? (x) => setPicked({ flight: flight ?? '', ...x }) : undefined} />
      )}
      {item ? null : button}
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
          <Text style={[s.small, { textDecorationLine: 'underline' }]}>{t('Airport information from {source}.', { source: x.by })}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** fog, storms, snow or strong wind at either airport around take-off and landing, from their own forecasts (Oliver, 27 Dec 2026) */
const SKY_ICONS: Record<Exclude<SkyKind, 'clear'>, React.ComponentProps<typeof Ionicons>['name']> = {
  storms: 'thunderstorm', ice: 'snow-outline', snow: 'snow', fog: 'cloudy', wind: 'flag', dust: 'partly-sunny', rain: 'rainy',
};
function AirportSkies({ from, to, dep, arr, off, now }: { from?: string; to?: string; dep: number; arr: number; off: boolean; now: number }) {
  const { s, p } = useFS();
  const skies = useAirportWeather(from, to, dep, arr, off, true, now);
  const clear = clearLine(skies);
  const bad = skies.flatMap((x) => (x.kind === 'clear' ? [] : [{ ...x, kind: x.kind }]));
  if (!bad.length && !clear) return null;
  return (
    <View accessible style={{ borderRadius: 16, padding: 13, gap: 8, marginTop: 8, backgroundColor: p.TILE }}>
      {bad.map((x) => (
        <View key={`${x.at}${x.kind}`} style={{ flexDirection: 'row', gap: 9 }}>
          <Ionicons name={SKY_ICONS[x.kind]} size={19} color="#D97706" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: p.INK }}>{t(SKY_NAMES[x.kind])}</Text>
            <Text style={s.small}>{skyLine(x)}</Text>
          </View>
        </View>
      ))}
      {clear ? (
        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Ionicons name="checkmark-circle" size={19} color="#1E9E58" />
          <Text style={[s.small, { flex: 1, color: p.INK }]}>{clear}</Text>
        </View>
      ) : null}
      <Text style={[s.small, { marginStart: 28 }]}>
        {bad.length ? `${t('Bad weather can mean delays.')} ` : ''}{t('From official airport weather reports, by way of the US National Weather Service.')}
      </Text>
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
/** an airport sign: a small word over one large answer. Travel's teal, the care colours when the gate has changed */
function AirportSign({ word, big, care }: { word: string; big: string; care?: boolean }) {
  const ink = care ? '#5A2E05' : '#FFFFFF';
  return (
    <View accessible style={{ alignItems: 'center', backgroundColor: care ? '#FFE3B8' : '#0B6E73', borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 8, marginBottom: 12 }}>
      <Text style={{ color: ink, fontSize: 19, fontWeight: '900', letterSpacing: 0.5 }}>{word}</Text>
      <Text style={{ alignSelf: 'stretch', textAlign: 'center', color: ink, fontSize: 84, lineHeight: 90, fontWeight: '900', letterSpacing: -2 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} maxFontSizeMultiplier={1.1}>{big}</Text>
    </View>
  );
}
/** scroll to the live figures: once more after the card has finished rising, as its height changes on the way */
function toLive(scroll: React.RefObject<React.ComponentRef<typeof ScrollView> | null>, at: React.ComponentRef<typeof View>, /** a bar lying over the top of the page */ under = 0) {
  const go = () => {
    const inside = scroll.current?.getInnerViewRef?.() as unknown as React.ComponentRef<typeof View> | null;
    if (inside) at.measureLayout(inside, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - under), animated: true }), () => undefined);
  };
  go();
  setTimeout(go, 420);
}
/** the way flown: the plane on its line under the big number, with the miles behind it and ahead when it is heard */
function WayFlown({ part, pos, color }: { part: number; pos: PlaneNow | null | undefined; /** on time, late or very late, the same as the line on the map */ color: string }) {
  const { s, p } = useFS();
  const mi = usesMiles();
  const far = (km: number) => `${fmtNum(Math.round(mi ? km / 1.609344 : km))} ${mi ? 'mi' : 'km'}`;
  const left = Math.min(1, Math.max(0, part));
  const line = { flexBasis: 0, height: 6, borderRadius: 3 } as const;
  return (
    <View style={{ marginTop: 8 }}>
      <View style={{ height: 30, flexDirection: 'row', alignItems: 'center' }}>
        <View style={[line, { flexGrow: left, backgroundColor: color }]} />
        <View style={{ marginHorizontal: 4, transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}><RoutePlane size={26} color={color} turn={0} /></View>
        <View style={[line, { flexGrow: 1 - left, backgroundColor: p.LINE }]} />
      </View>
      {pos ? (
        <View style={[s.rowBetween, { marginTop: 2, gap: 12 }]}>
          <Text style={{ fontSize: 15.5, fontWeight: '800', color: p.INK }}>{t('{n} flown', { n: far(pos.done) })}</Text>
          <Text style={{ fontSize: 15.5, fontWeight: '800', color: p.INK }}>{t('{n} to go', { n: far(pos.left) })}</Text>
        </View>
      ) : null}
    </View>
  );
}
function PlaneNowLine({ pos, worked, now, lands }: { /** due down, in ms */ lands: number; pos: PlaneNow; now: number; /** the landing time comes from the plane's place too */ worked?: boolean }) {
  const { s, p } = useFS();
  const [w, setW] = useState(0);
  const over = planeOver(pos.lat, pos.lng);
  return (
    <View style={{ marginTop: 24 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 9 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 22, fontWeight: '900', letterSpacing: -0.4, color: p.INK, flex: 1 }}>{'iso' in over ? `${flagEmoji(over.iso)} ` : '🌊 '}{t('Over {place} now', { place: overName(pos) })}</Text>
        {isLive(pos.at, now) ? (
          <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <LiveDot color={p.dark ? '#4FB3B8' : '#0B6E73'} />
            <Text style={{ fontSize: 15, fontWeight: '900', color: p.dark ? '#4FB3B8' : '#0B6E73' }}>{t('Live')}</Text>
          </View>
        ) : null}
      </View>
      {worked ? <Text style={[s.small, { marginTop: -4, marginBottom: 10 }]}>{t('Landing time worked out from where the plane is.')}</Text> : null}
      {w ? <PlaneFacts pos={pos} p={p} width={w} now={now} lands={lands} /> : null}
    </View>
  );
}
/** the same flight on the two big trackers: their own pages, opened by you, never read by the app */
function OtherTrackers({ carrier }: { carrier: string }) {
  const { s, p } = useFS();
  const f = carrier.toUpperCase().replace(/\s+/g, '').replace(/^([A-Z0-9]{2})0+(?=\d)/, '$1');
  if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(f)) return null;
  const link = (name: string, url: string) => (
    <Text accessibilityRole="link" onPress={() => { lightImpact(); void Linking.openURL(url).catch(() => undefined); }} style={{ textDecorationLine: 'underline' }}>{name}</Text>
  );
  return (
    <Text style={[s.small, { marginTop: 16, lineHeight: 22 }]}>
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
/** says when the Lock Screen card comes up by itself (Oliver, 29 Dec 2026, 20 hours before AM 8: "surely it should be saying something now?") */
function CardStarts({ dep, now, onNow, flight }: { dep: number; now: number; onNow: () => Promise<boolean>; flight: TransportLeg }) {
  const { s, p } = useFS();
  const [on, setOn] = useState(true);
  useEffect(() => {
    const { autoLiveEnabled } = require('../lib/liveSettings') as typeof import('../lib/liveSettings');
    void autoLiveEnabled().then(setOn);
  }, []);
  // already up: put there by hand, and still showing
  const [up, setUp] = useState(false);
  useEffect(() => {
    const { liveActivityRunningNow } = require('../lib/widgetSync') as typeof import('../lib/widgetSync');
    if (liveActivityRunningNow() !== true) return setUp(false);
    void AsyncStorage.getItem('stayodds_live_payload_v1').then((v) => {
      const c = JSON.parse(v || 'null') as { flightNumber?: string; flightDate?: string } | null;
      setUp(!!c && c.flightNumber === flight.carrier && c.flightDate === flight.date);
    }).catch(() => undefined);
  }, [flight.carrier, flight.date]);
  const { cardStartsAt } = require('../lib/liveFlight') as typeof import('../lib/liveFlight');
  const at = Platform.OS !== 'web' && dep - now < 48 * 3600000 ? cardStartsAt(dep, now) : null;
  if (!at || (!on && !up)) return null;
  const lang = getLanguage() === 'en' ? 'en-GB' : getLanguage();
  const today = at.toDateString() === new Date(now).toDateString();
  const time = at.toLocaleString(lang, { hour: '2-digit', minute: '2-digit', hour12: false, ...(today ? {} : { weekday: 'short' }) }).replace(',', '');
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, marginTop: 6 }}>
      <Text style={s.small}>{up ? t('On your Lock Screen') : t('On your Lock Screen from {time}', { time })}</Text>
      {!up && dep - now < 24 * 3600000 ? (
        <Pressable onPress={() => void onNow().then((ok) => ok && setUp(true))} hitSlop={12} accessibilityRole="button" style={{ paddingVertical: 4 }}>
          <Text style={[s.small, { color: p.SAND, fontWeight: '800' }]}>{t('Show it now')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function CardButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { p } = useFS();
  return (
    <PressableBounce wrapStyle={{ flexGrow: 1, flexBasis: 130 }} scaleTo={0.95} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [{ minHeight: 46, borderRadius: 15, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: p.TILE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, pressed && { opacity: 0.85 }]}>
      <Ionicons name={icon} size={18} color={p.INK} />
      <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800', flexShrink: 1, textAlign: 'center' }}>{label}</Text>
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
  const far = farOff(calendarDaysUntil(f.leg.date) ?? Math.floor(m / 1440));
  return { n: String(far.n), unit: far.unit.toUpperCase() };
}

export function FlightRow({ f, now, selected, bare, onPress }: { /** inside a card that has its own ground and dividers */ bare?: boolean; f: FlightItem; now: number; selected: boolean; onPress: () => void }) {
  const { s, p } = useFS();
  const live = cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg));
  // the same live times as the card, so the list and the card never disagree (Oliver's phone, 14 Dec)
  const rlt = applyLiveTimes(f.lt, live);
  const stage = stageOf(f, now, live);
  const delay = delayOf(live);
  const cancelled = live?.flightStatus === 'cancelled';
  // the readable green and amber of the big card, not the map's bright ones
  const color = stage === 'past' || !live ? p.SUB : flightInk(flightStatusColor(delay, cancelled), !!p.dark);
  // each end in its own colour, as on the card (left early green, landing late amber)
  const ends = endDiffs(live, delay, rlt.delayMin);
  const depC = stage === 'past' || cancelled || !live ? color : flightInk(flightStatusColor(Math.max(0, ends.depDiff)), !!p.dark);
  const arrC = stage === 'past' || cancelled || !live ? color : flightInk(flightStatusColor(Math.max(0, ends.arrDiff)), !!p.dark);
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
    <PressableBounce scaleTo={0.975} onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, bare && { backgroundColor: 'transparent', borderBottomWidth: 0 }, rowWx ? { minHeight: rowMin } : null, selected && { backgroundColor: bare ? 'transparent' : PICKED[p.dark ? 'dark' : 'light'].bg, borderRadius: bare ? 0 : 14, borderBottomColor: 'transparent' }, pressed && { opacity: 0.75 }, stage === 'past' && { opacity: 0.75 }]}>
      <View style={s.until}>
        <Text style={[s.untilN, (stage === 'air' || stage === 'landed') && { color }]} numberOfLines={1} adjustsFontSizeToFit>
          {u.n}
        </Text>
        <Text style={s.untilU}>{u.unit}</Text>
      </View>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <View style={s.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8, flexWrap: IOS ? 'nowrap' : 'wrap', flexShrink: 1 }}>
            <AirlineBadge carrier={f.leg.carrier} height={18} />
            {/* Android shrinks to a speck with large text on (it ignores the smallest size), so there it takes a second line */}
            <Text style={[s.small, { flexShrink: 1 }]} numberOfLines={IOS ? 1 : 3} adjustsFontSizeToFit={IOS} minimumFontScale={0.75} maxFontSizeMultiplier={IOS ? undefined : 1.15}>
              {/* no weekday on a past flight there: next to a wide airline logo the month was cut ("WED 23 SE…") */}
              {[(f.leg.carrier || 'Flight').toUpperCase(), `${!IOS && stage === 'past' ? '' : `${d.wk.slice(0, 3)} `}${d.day}${!IOS && stage === 'past' ? '\u00A0' : ' '}${d.mon}${stage === 'past' && flightYear(f) !== new Date(now).getFullYear() ? ` ${flightYear(f)}` : ''}`].join(' · ')}
            </Text>
          </View>
          <Text style={[s.rowStatus, { color, flexShrink: 0, marginLeft: 8 }]} numberOfLines={1}>
            {stage === 'landed' || stage === 'past' ? landedNote(live, delay, f) : /* "IN AIR" is on the left already */ stage === 'air' && !cancelled && delay < 5 ? '' : statusLabel(stage, delay, cancelled, !!live, f.leg.usualTimes)}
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
function Connection({ a, b, bare }: { a: FlightItem; b: FlightItem; /** inside a card: no line drawn through it */ bare?: boolean }) {
  const { s, p } = useFS();
  const gap = b.dep - a.arr;
  if (a.leg.toCode !== b.leg.fromCode || gap <= 0 || gap > 24 * 60 * MIN) return null;
  const mins = Math.round(gap / MIN);
  const tight = mins < 60;
  const long = mins > 6 * 60;
  const label = tight ? 'Tight connection' : long ? 'Long connection' : 'Connection';
  return (
    <View style={bare ? [s.conn, { paddingLeft: 24, marginVertical: 0, paddingTop: 11 }] : s.conn}>
      {bare ? null : <View style={[s.connLine, { backgroundColor: p.LINE }]} />}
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
  const sel = list.filter((f) => year === 'all' || flightYear(f) === year);
  const isos = [...new Set([...sel.flatMap((f) => [airportCountry(f.leg.fromCode), airportCountry(f.leg.toCode)]).filter((c): c is string => !!c), ...extra])];
  const miles = sel.reduce((n, f) => n + (flightMiles(f.leg) ?? 0), 0);
  return {
    period: year === 'all' ? t('All time') : String(year),
    title: t('Flight Passport'),
    stats: [
      { label: t('Flights'), value: String(sel.length) },
      { label: t('Distance'), value: `${fmtNum(miles)} mi` },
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
  const sel = list.filter((f) => year === 'all' || flightYear(f) === year);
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
            {fmtNum(miles)} mi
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
  { icon: 'tablet-landscape-outline', title: 'In-flight mode', body: 'Stand your phone like a tent on the tray table and it becomes a live flight board: the plane on the map, the countdown and your hotel.', tint: '#0F766E', fold: true },
  { icon: 'phone-portrait-outline', title: 'Lock Screen and Dynamic Island', body: 'A live countdown to take-off and landing, with your gate and the plane along its route.', tint: '#3B6CF0', ios: true },
  { icon: 'grid-outline', title: 'Widgets', body: 'Your next flight and trip on the Home Screen and the Lock Screen.', tint: '#7C3AED' },
  { icon: 'wallet-outline', title: 'Wallet pass', body: 'Put the flight in Apple Wallet. It shows up at the airport by itself.', tint: '#16A34A', ios: true },
  { icon: 'wallet-outline', title: 'Google Wallet', body: 'Add the flight to Google Wallet, ready to open at the airport.', tint: '#16A34A', android: true },
  // Oliver 22 Dec: say what works on the plane's free messaging Wi-Fi (N168 Live Activity push, N169 Android push, the flight timer reader)
  { icon: 'wifi-outline', title: "On the plane's Wi-Fi", body: "On free messaging Wi-Fi, delays, the gate and new landing times still reach you. Copy the flight timer from the Wi-Fi page and the countdown follows the plane.", tint: '#0284C7' },
  { icon: 'share-social-outline', title: 'Share live tracking', body: "Send a free link. Friends and family can see your flight live on a map and when you land, in their own time. They don't need the app.", tint: '#0369A1' },
  { icon: 'cloud-offline-outline', title: 'With no internet', body: 'The map of your route is saved on this phone before you fly. Higher or Lower, hotel scores, comparisons and your trip work too.', tint: '#0F766E' },
  { icon: 'tv-outline', title: 'Flight board', body: 'A full-screen departures board for your flight, with the flip clock.', tint: '#E8501A' },
  { icon: 'list-outline', title: 'Airport boards', body: 'Every flight leaving and landing, with gates and delays, at airports in Norway, Sweden, Finland, Taiwan and more.', tint: '#0B6E73' },
  { icon: 'mail-outline', title: 'Add from email, screenshot or calendar', body: 'Import a booking and the flight lands in your trip and here, with times in local and home time.', tint: '#C2410C' },
  { icon: 'swap-vertical-outline', title: 'Connections', body: 'Time on the ground between flights, marked when it is tight or long.', tint: '#DC2626' },
  { icon: 'globe-outline', title: 'Passport', body: 'A passport to leaf through: a map of the world, and a page for each country with your hotels, flights and stamps. By year or for life, and any page can be shared.', tint: '#B9400F' },
];

function FeaturesButton({ round }: { /** in the folded Duo's own group of buttons; otherwise a line in a card */ round?: boolean } = {}) {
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
        <LineRow icon="sparkles" iconColor={p.CORAL} title={t('What Flights can do')} onPress={() => { lightImpact(); setOpen(true); }} />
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

/** Nothing here yet: a picture with the one thing to do, never an empty box (28 Dec 2026) */
function PictureStart({ photo, title, sub, onPress }: { photo: number; title: string; sub: string; onPress: () => void }) {
  return (
    <PressableBounce scaleTo={0.98} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} style={{ height: 230, borderRadius: 26, overflow: 'hidden', justifyContent: 'flex-end', padding: 18, backgroundColor: '#10284A' }}>
      {/* lifted a little, so the words sit under the plane and not on it */}
      <ExpoImage source={photo} style={{ position: 'absolute', left: 0, right: 0, top: -52, bottom: 0 }} contentFit="cover" />
      <SmoothShade stops={[[0, 0], [0.35, 0], [0.86, 0.94], [1, 0.94]]} />
      <Text style={{ color: '#FFFFFF', fontSize: 25, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 }}>{title}</Text>
      <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 21, marginTop: 3 }}>{sub}</Text>
    </PressableBounce>
  );
}

/** the Family tab's add button, the same as Add a flight */
function AddFamilyBar({ onPress }: { onPress: () => void }) {
  const { s, p } = useFS();
  return (
    <PressableBounce scaleTo={0.97} onPress={onPress} accessibilityRole="button" accessibilityLabel={t("Follow a friend's or family member's flight")} style={({ pressed }) => [s.addBar, pressed && { opacity: 0.8 }]}>
      <View style={s.addPlus}>
        <Ionicons name="add" size={22} color="#FFFFFF" />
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
export function AddFamilySheet({ visible, shared, start, onClose, onAdded }: { visible: boolean; /** typed already in Add a flight */ start?: { flight: string; date: string } | null; /** opened from a flight someone shared: only the name is left to fill in */ shared?: FlightLink | null; onClose: () => void; onAdded: (id: string) => void }) {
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
  const found0 = useFlightNumber(flight, visible && !shared);
  const [picked, setPicked] = useState<{ flight: string; from: string; to: string } | null>(null);
  /** "Not your route?" was tapped for this number */
  const [otherWay, setOtherWay] = useState<string | null>(null);
  const mine = picked && flightFromText(flight) === picked.flight ? picked : null;
  const number = onDay(withPart(found0, mine), parseFlightDate(date));
  const part = mine ?? (number.info?.parts ? { from: number.info.from, to: number.info.to } : null);
  const filled = useRef('');
  // the plane is up there now: the day it left is filled in (it may have been yesterday), and can still be changed
  useEffect(() => {
    if (!found0.info) return;
    const d = leftOn(found0.info) ?? isoOf(new Date());
    // a day filled in for the number typed before goes with it; one you chose stays
    setDate((had) => (!had || had === filled.current ? d : had));
    filled.current = d;
  }, [found0.info]);
  useEffect(() => {
    if (!visible) return;
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKeys(e.endCoordinates.height));
    const b = Keyboard.addListener('keyboardDidHide', () => setKeys(0));
    return () => { a.remove(); b.remove(); setKeys(0); };
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    setWho(''); setFlight(start?.flight ?? ''); setDate(start?.date ?? ''); setTime(''); setNeedTime(false); setErr(null); setBusy(false); setFamCal(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    const r = await addFamilyFlight(shared ? { who, flight: shared.flight, date: sharedDate, known } : { who, flight, date, time, part }).catch(() => ({ ok: false as const, reason: 'Something went wrong. Try again.' }));
    setBusy(false);
    if (r.ok) onAdded(r.flight.id);
    else {
      setErr(r.reason);
      if (/time it leaves/.test(r.reason)) {
        setNeedTime(true);
      }
    }
  };
  const input = [s.famInput, { color: p.INK, borderColor: p.LINE, backgroundColor: p.TILE }];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      {/* pinned near the top so the keyboard never covers it or moves it about */}
      {/* Duo: clear of the status rail down the right edge (Oliver 19 Dec, close and By flight number under it) */}
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingRight: Math.max(20, insets.right + 8), paddingLeft: Math.max(20, insets.left + 8), paddingTop: Math.max(insets.top + 12, Math.round(winH * 0.06)) }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.famSheet, { backgroundColor: p.CARD, borderColor: p.LINE, maxHeight: winH - Math.max(insets.top + 12, Math.round(winH * 0.06)) - (keys ? keys + 8 : insets.bottom + 20) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[s.addPlus, { backgroundColor: '#0B6E73' }]}>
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
              <TextInput value={flight} onChangeText={setFlight} placeholder="BA 117" placeholderTextColor={p.SUB} autoCapitalize="characters" autoCorrect={false} returnKeyType="done" style={[...input, { fontSize: 20, fontWeight: '800' }]} />
              <DayPick value={date} onChange={setDate} open={famCal} onOpen={setFamCal} />
              <DateCalendar value={date} onChange={setDate} open={famCal} onOpen={setFamCal} />
              <NumberFound info={number.info} looking={number.looking} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} onPart={(x) => setPicked({ flight: flightFromText(flight) ?? '', ...x })} onOther={() => setOtherWay(flightFromText(flight))} />
              {number.unknown || (otherWay && otherWay === flightFromText(flight)) ? <WhereItFlies key={flightFromText(flight)} onRoute={(x) => { setOtherWay(null); setPicked({ flight: flightFromText(flight) ?? '', ...x }); }} /> : null}
            </>
          )}
          {needTime ? (
            <>
              <Text style={s.famLabel}>LEAVES AT (LOCAL TIME)</Text>
              <TextInput value={time} onChangeText={setTime} returnKeyType="go" onSubmitEditing={() => void submit()} placeholder="14:05" placeholderTextColor={p.SUB} keyboardType="numbers-and-punctuation" style={input} />
            </>
          ) : null}
          <Text style={s.famLabel}>WHO</Text>
          <TextInput ref={whoRef} value={who} onChangeText={setWho} placeholder="Mum, Sam, the in-laws" placeholderTextColor={p.SUB} autoCapitalize="words" returnKeyType="go" onSubmitEditing={() => void submit()} style={input} />
          {err ? <Text style={[s.small, { color: '#DC2626', marginTop: 10 }]}>{err}</Text> : null}
          </ScrollView>
          <Pressable onPress={() => void submit()} accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.famGo, (pressed || busy) && { opacity: 0.75 }]}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.famGoText}>Follow this flight</Text>}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Another day, number or name for a flight already added (Oliver, 27 Dec 2026: "I also can't edit flights once entered.
 * Maybe I just want to change the date for example"). A flight inside a trip opens the trip's own editor instead.
 */
function EditFlightSheet({ f, onClose, onSaved, onDeleted }: { f: FlightItem; onClose: () => void; onSaved: (key: string) => void; onDeleted: () => void }) {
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
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingRight: Math.max(20, insets.right + 8), paddingLeft: Math.max(20, insets.left + 8), paddingTop: top }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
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
            <DeleteFlightButton f={f} onDeleted={onDeleted} />
        </View>
      </View>
    </Modal>
  );
}

/** a flight archived from Home (press and hold there) comes back from its own page */
function BackOnHomeButton({ k }: { k: string }) {
  const { p } = useFS();
  const [away, setAway] = useState(false);
  useEffect(() => {
    let on = true;
    const read = () => void archivedFlights().then((a) => on && setAway(!!a[k]));
    read();
    const off = onHomeFlights(read);
    return () => { on = false; off(); };
  }, [k]);
  if (!away) return null;
  return (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); void archiveFlight(k, false); }} accessibilityRole="button" style={{ marginTop: 14, minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.TILE }}>
      <Ionicons name="home-outline" size={19} color={p.INK} />
      <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: p.INK }} maxFontSizeMultiplier={1.3}>{t('Show on Home again')}</Text>
    </PressableBounce>
  );
}

/** a flight is only a flight until you say so (Oliver, 1 Jan 2027: "flights first, and then option to add a trip, make it into a trip") */
function TripFromFlight({ f, onMoved }: { f: FlightItem; onMoved: () => void }) {
  const { p } = useFS();
  const { makeTripOf, tripCollections } = useStayOdds();
  const [open, setOpen] = useState(false);
  const has = tripCollections.some((c) => c.id !== 'trip_showcase_asia_maldives');
  const button = (main: boolean, icon: React.ComponentProps<typeof Ionicons>['name'], label: string, go: () => void) => (
    <PressableBounce scaleTo={0.97} wrapStyle={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }} onPress={() => { lightImpact(); go(); }} accessibilityRole="button" accessibilityLabel={label} style={{ minHeight: 52, borderRadius: 26, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: main ? p.CORAL : p.TILE }}>
      <Ionicons name={icon} size={20} color={main ? '#FFFFFF' : p.INK} />
      <Text style={{ flexShrink: 1, fontSize: 16, lineHeight: 20, fontWeight: '800', color: main ? '#FFFFFF' : p.INK, textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{label}</Text>
    </PressableBounce>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
      {button(true, 'briefcase-outline', t('Make a trip'), () => { makeTripOf(f.tripId); router.push({ pathname: '/my-trips', params: { trip: f.tripId, from: 'flights', at: String(Date.now()) } } as never); })}
      {has ? button(false, 'add', t('Add to a trip'), () => setOpen(true)) : null}
      {open ? <MoveFlightSheet leg={f.leg} tripId={f.tripId} onClose={() => setOpen(false)} onMoved={() => { setOpen(false); onMoved(); }} /> : null}
    </View>
  );
}

/** a flight in the wrong trip goes into the right one (Oliver, 31 Dec 2026) */
function MoveFlightButton({ f, onMoved }: { f: FlightItem; onMoved: () => void }) {
  const { p } = useFS();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); setOpen(true); }} accessibilityRole="button" accessibilityLabel={t('Move to another trip')} style={{ marginTop: 14, minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.TILE }}>
        <Ionicons name="briefcase-outline" size={19} color={p.INK} />
        <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: p.INK }} maxFontSizeMultiplier={1.3}>{t('Move to another trip')}</Text>
      </PressableBounce>
      {open ? <MoveFlightSheet leg={f.leg} tripId={f.tripId} onClose={() => setOpen(false)} onMoved={() => { setOpen(false); onMoved(); }} /> : null}
    </>
  );
}

function DeleteFlightButton({ f, onDeleted }: { f: FlightItem; onDeleted: () => void }) {
  const deleteThisFlight = useDeleteFlight();
  const { p } = useFS();
  const red = p.dark ? '#FF9A8A' : '#B3261E';
  return (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); void deleteThisFlight(f, onDeleted); }} accessibilityRole="button" accessibilityLabel={t('Delete this flight')} style={{ marginTop: 14, minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.dark ? '#3A2220' : '#FBE9E7' }}>
      <Ionicons name="trash-outline" size={19} color={red} />
      <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: red }} maxFontSizeMultiplier={1.3}>{t('Delete this flight')}</Text>
    </PressableBounce>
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
  // an open Duo is wide but short: all four on one row, so nothing under them is cut off
  const { width: winW, height: winH } = useWindowDimensions();
  const oneRow = winW >= 600 && winH < 760;
  const iso = parseFlightDate(value);
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const other = iso && iso !== day(-1) && iso !== day(0) && iso !== day(1) ? niceDate(iso) : null;
  const chip = (label: string, on: boolean, go: () => void, icon?: boolean) => (
    <Pressable
      key={label}
      onPress={() => { lightImpact(); Keyboard.dismiss(); go(); }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => ({ flexGrow: 1, flexShrink: 1, flexBasis: oneRow ? 'auto' : 0, minHeight: 48, paddingHorizontal: oneRow ? 7 : 12, borderRadius: 14, borderWidth: 1, borderColor: on ? '#E8501C' : p.LINE, backgroundColor: on ? '#E8501C' : p.TILE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: pressed ? 0.75 : 1 })}
    >
      {icon && !on && !oneRow ? <Ionicons name="calendar-outline" size={18} color={on ? '#FFFFFF' : p.INK} /> : null}
      <Text style={{ fontSize: 16, fontWeight: '800', color: on ? '#FFFFFF' : p.INK, flexShrink: 1, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  const days = [
    chip(t('Yesterday'), iso === day(-1), () => { onOpen(false); onChange(day(-1)); }),
    chip(t('Today'), iso === day(0), () => { onOpen(false); onChange(day(0)); }),
    chip(t('Tomorrow'), iso === day(1), () => { onOpen(false); onChange(day(1)); }),
    chip(other ?? t('Another day'), !!other, () => onOpen(!open), true),
  ];
  return (
    <View>
      <Text style={[s.famLabel, { textTransform: 'uppercase' }]}>{t('Which day does it leave?')}</Text>
      {/* two rows of two, set here rather than wrapped: wrapping sometimes put one on each row on a folded Duo.
          A flight that left before midnight is one tap too (Oliver, 29 Dec 2026) */}
      {(oneRow ? [days] : [days.slice(0, 2), days.slice(2)]).map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8, marginTop: i ? 8 : 0 }}>{row}</View>
      ))}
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

/** a number nobody knows yet is no dead end: the two things a traveller does know, where from and where to (28 Dec 2026) */
/** a step of Add a flight: one question is on the screen at a time */
type AddStep = 'which' | 'flight' | 'day' | 'results' | 'times' | 'others';

function WhereItFlies({ onRoute, bare }: { /** the page asks it already */ bare?: boolean; onRoute: (r: { from: string; to: string }) => void }) {
  const { p } = useFS();
  const [a, setA] = useState<Airport | null>(null);
  const [b, setB] = useState<Airport | null>(null);
  const [edit, setEdit] = useState<'a' | 'b' | null>(null);
  const done = (x: Airport | null, y: Airport | null) => { if (x && y && x.code !== y.code) { Keyboard.dismiss(); onRoute({ from: x.code, to: y.code }); } };
  return (
    <View style={{ marginTop: 12, gap: 8 }}>
      {bare ? null : <Text style={{ color: p.INK, fontSize: 18, fontWeight: '900' }}>{t('Where does it fly?')}</Text>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <AirportBox label="FROM" value={a} editing={edit === 'a'} onEdit={() => { setA(null); setEdit('a'); }} onPick={(x) => { setA(x); setEdit(b ? null : 'b'); done(x, b); }} placeholder={t('City or airport')} />
        <AirportBox label="TO" value={b} editing={edit === 'b'} onEdit={() => { setB(null); setEdit('b'); }} onPick={(x) => { setB(x); setEdit(null); done(a, x); }} placeholder={t('City or airport')} />
      </View>
    </View>
  );
}

function AirportBox({ label, value, onPick, placeholder, editing, onEdit }: { label: string; value: Airport | null; onPick: (a: Airport) => void; placeholder: string; editing: boolean; onEdit: () => void }) {
  const { s, p } = useFS();
  const [text, setText] = useState('');
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const tapped = useRef(false);
  useEffect(() => {
    if (!editing) return;
    setText('');
    // the keyboard only for a box somebody tapped, never because the page opened (Oliver, 31 Dec 2026)
    if (!tapped.current) return;
    tapped.current = false;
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
            tapped.current = true;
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
  /** the flight already there, when this is to change it (Oliver, 29 Dec 2026: "It should basically look the same as when you're adding the flight when you want to edit it") */
  change?: TransportLeg;
  /** that flight is all there is in the trip: deleting it takes the trip too */
  alone?: boolean;
};

/**
 * The trip planner's Add a flight opens this same sheet (Oliver 17 Dec: one way to add a flight, not two). With
 * `forTrip` the airports and date start filled in from the trip, and the flight goes straight into that trip's
 * slot through `onPickLeg`; `onOther` opens the old editor for a train, car or ferry.
 */
/** the seat and booking code from the pass, when it is for this very flight */
const withPass = (leg: TransportLeg, l: PassLeg | null): TransportLeg =>
  l && (leg.carrier || '').replace(/\s/g, '').toUpperCase() === l.carrier.replace(/\s/g, '').toUpperCase() && leg.date === l.date ? { ...leg, seat: l.seat || leg.seat, bookingRef: l.bookingRef || leg.bookingRef } : leg;

/** landed over six hours ago (without its times: left two days ago or more, so it can't still be up there) */
function longFlown(leg: TransportLeg): boolean {
  const lt = legTimes(leg, 'UTC'), arr = lt.arrive?.getTime();
  if (arr) return Date.now() - arr > 6 * 60 * MIN;
  const two = new Date(); two.setDate(two.getDate() - 2);
  return !!leg.date && leg.date <= isoOf(two);
}

export function AddMyFlightSheet({
  visible,
  onClose,
  onAdded,
  trips = [],
  forTrip,
  onPickLeg,
  onOther,
  onMore,
  onDelete,
  moveFrom,
  onMoved,
  startNumber,
  onFamily,
}: {
  /** it is someone else's flight: the number and day typed so far go with it to the Family sheet */
  onFamily?: (start: { flight: string; date: string }) => void;
  /** already typed when it opens: a flight sent over from the website */
  startNumber?: string;
  visible: boolean;
  onClose: () => void;
  /** `alone` comes with a flight that has just gone in on its own, so the page can ask about a trip */
  onAdded?: (key: string, alone?: { leg: TransportLeg; tripId: string }) => void;
  trips?: TripCollection[];
  forTrip?: FlightSheetTarget | null;
  onPickLeg?: (leg: TransportLeg) => void;
  onOther?: () => void;
  /** changing a flight: the long page with the seat, booking code, times and cost, with a number or day picked here but not saved yet */
  onMore?: (draft: Pick<TransportLeg, 'carrier' | 'date' | 'fromCode' | 'toCode'> | null) => void;
  /** changing a flight: take it out of the trip */
  onDelete?: () => void;
  /** the trip it is in: a flight in the wrong one can be moved, and `onMoved` gets the trip it went to */
  moveFrom?: string;
  onMoved?: (tripId: string) => void;
}) {
  const old = forTrip?.change;
  const { s, p } = useFS();
  const [mode, setMode] = useState<'route' | 'number'>('route');
  /** one question at a time (Oliver, 1 Jan 2027: "1 step at a time on the menus, please") */
  const [step, setStep] = useState<AddStep>('which');
  /** no list for these two airports, or theirs is not on it: the day first, then that day's own flights */
  const [byDay, setByDay] = useState(false);
  /** which airport box is being typed in (the first one opens ready to type) */
  const [editing, setEditing] = useState<'from' | 'to' | null>('from');
  const [from, setFrom] = useState<Airport | null>(null);
  const [to, setTo] = useState<Airport | null>(null);
  const [found, setFound] = useState<RouteFlight[] | null>(null);
  /** that day's flights are not out yet: these are the ones that fly on that weekday now */
  const [foundUsual, setFoundUsual] = useState(false);
  const [flight, setFlight] = useState('');
  const [date, setDate] = useState('');
  const [leaves, setLeaves] = useState('');
  const [lands, setLands] = useState('');
  const [needTimes, setNeedTimes] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** what the scanned boarding pass said that a timetable doesn't: seat and booking code, for this flight only */
  const [pass, setPass] = useState<PassLeg | null>(null);
  const [camera, setCamera] = useState(false);
  useEffect(() => {
    if (visible && canReadBoardingPass()) void canScanBoardingPass().then(setCamera);
  }, [visible]);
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
  useEffect(() => {
    if (!visible) return;
    const a = airportByCode(forTrip?.fromCode);
    const b = airportByCode(forTrip?.toCode);
    const today = isoOf(new Date());
    // the slot's own date, past ones too (the flight there for a trip that has started)
    const d = forTrip?.date && /^\d{4}-\d{2}-\d{2}$/.test(forTrip.date) ? forTrip.date : '';
    setMode(!old && (a || b) ? 'route' : 'number'); setFrom(a); setTo(b); setFound(null); setEditing(a ? (b ? null : 'to') : 'from');
    setFlight(startNumber && flightFromText(startNumber) ? flightFromText(startNumber)!.replace(/^(..)/, '$1 ') : ''); setDate(d || today); setLeaves(''); setLands(''); setNeedTimes(false); setErr(null); setBusy(false);  setPass(null);
    setByDay(false); setStep(!old && (flightFromText(startNumber || '') || (a && b)) ? 'flight' : 'which');
    setCalOpen(false);
    setOtherWay(null);
    setPicked(null);
    // today to begin with; the day a plane already in the air left takes its place (below)
    filledDay.current = d ? '' : today;
    if (old) {
      const n = flightFromText(old.carrier || '');
      setEditing(null);
      setFlight(n ? n.replace(/^(..)/, '$1 ') : old.carrier || '');
      if (n && old.fromCode && old.toCode) setPicked({ flight: n, from: old.fromCode, to: old.toCode });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  // chosen from the list between two airports: that part of the flight is the one shown (BA15 also goes on to Sydney)
  const [picked, setPicked] = useState<{ flight: string; from: string; to: string } | null>(null);
  /** "Not your route?" was tapped for this number */
  const [otherWay, setOtherWay] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const found0 = useFlightNumber(flight, visible && mode === 'number');
  const mine = picked && flightFromText(flight) === picked.flight ? picked : null;
  const number = onDay(withPart(found0, mine), parseFlightDate(date));
  const part = mine ?? (number.info?.parts ? { from: number.info.from, to: number.info.to } : null);
  const iso = parseFlightDate(date);
  // the plane is up there now: the day it left is filled in, which after midnight is yesterday (as for a family flight)
  const filledDay = useRef('');
  useEffect(() => {
    if (!found0.info) return;
    const d = leftOn(found0.info) ?? isoOf(new Date());
    setDate((had) => (!had || had === filledDay.current ? d : had));
    filledDay.current = d;
  }, [found0.info]);
  /** in on its own: nothing is asked about trips here, and it never joins one by itself (Oliver, 1 Jan 2027) */
  const addAlone = async (leg: TransportLeg) => {
    const created = createTripCollection(`${airportTown(leg.fromCode)} ${t('to')} ${airportTown(leg.toCode)}`, undefined, undefined, true);
    if (!created) {
      setErr(t('Something went wrong. Try again.'));
      return;
    }
    await addFlightToTrip({ tripId: created.id, tripName: created.name, slot: { kind: 'arrival' }, where: 'your flight there' }, leg, 'replace');
    onAdded?.(flightLegKey(leg), { leg, tripId: created.id });
  };
  const addLeg = async (leg: TransportLeg, seen: PassLeg | null = pass) => {
    // from the trip planner: straight into the slot it was opened for
    if (onPickLeg) {
      onPickLeg(leg);
      return;
    }
    const key = flightLegKey(leg);
    const meta = readMetaForAdd(await AsyncStorage.getItem(META_KEY).catch(() => null));
    // already there, on its own or in a trip: shown, never twice
    const has = trips.find((x) => x.id !== 'trip_showcase_asia_maldives' && allTripLegs(meta[x.id]).some((l) => flightLegKey(l) === key));
    if (has) {
      const plan = meta[has.id], there = plan?.arrivalLeg;
      // a boarding pass brings its seat and booking code
      if (seen && there && legFlights(there).length === 1 && flightLegKey(there) === key) await addFlightToTrip({ tripId: has.id, tripName: has.name, slot: { kind: 'arrival' }, where: '' }, { ...there, ...leg }, 'replace');
      onAdded?.(key);
      return;
    }
    // a flight already flown goes in your past flights (Oliver, 30 Dec 2026: "so I can add history").
    // Last night's long haul is still on its way, so it is never put away here
    if (longFlown(leg) || (seen && (leg.date || '') < isoOf(new Date()))) {
      await addPastFlights(legFlights(leg), seen ? 'pass' : 'typed');
      onAdded?.(key);
      return;
    }
    await addAlone(leg);
  };
  const findFlights = async (onDate = iso) => {
    Keyboard.dismiss(); setCalOpen(false);
    if (busy) return;
    lightImpact();
    setErr(null);
    setFound(null);
    if (!from || !to) return setErr('Pick where you fly from and to.');
    if (!onDate) return setErr('Add the date you fly, like 20 Dec.');
    setBusy(true);
    const { ans, usual } = await fetchRouteTimes(from.code, to.code, onDate);
    setFoundUsual(usual);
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
      // that date's own timetable, or the usual one, marked
      departTime: x.departTime,
      arriveTime: x.arriveTime,
      ...(foundUsual ? { usualTimes: true } : {}),
      aircraft: x.aircraft ? aircraftName(x.aircraft) : undefined,
    });
  };
  const untouched = () => !!old && iso === old.date && flightFromText(flight) === flightFromText(old.carrier || '') && (!part || (part.from === old.fromCode && part.to === old.toCode));
  const submitNumber = async (onDate = date) => {
    Keyboard.dismiss(); setCalOpen(false);
    if (busy) return;
    lightImpact();
    // nothing was changed: nothing to look up
    if (!needTimes && untouched()) return onClose();
    setBusy(true);
    setErr(null);
    const r: FlightLookup = await lookupMyFlight({ flight, date: onDate, leaves, lands, part }).catch(() => ({ ok: false as const, reason: 'Something went wrong. Try again.', needTimes: false }));
    setBusy(false);
    if (!r.ok) {
      // nobody has the times of an old flight: it goes in your past flights without them, never with guessed ones
      if (r.bare && !leaves && !lands && !onPickLeg && longFlown(r.bare)) {
        await addPastFlights([withPass(r.bare, pass)], 'typed');
        onAdded?.(flightLegKey(r.bare));
        return;
      }
      setErr(r.reason);
      if (r.needTimes) {
        setNeedTimes(true);
        setStep('times');
        setTimeout(() => addScroll.current?.scrollTo({ y: timesY.current, animated: true }), 100);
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
    setErr(null);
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
      setPass(l); setMode('number'); setFlight(l.carrier); setDate(l.date); setNeedTimes(true); setStep('times');
      setTimeout(() => addScroll.current?.scrollTo({ y: timesY.current, animated: true }), 100);
      return;
    }
    setBusy(false);
    setPass(legs[0]);
    await addLeg(found.length > 1 ? chainLegs(found) : found[0], legs[0]);
  };
  const input = [s.famInput, { color: p.INK, borderColor: p.LINE, backgroundColor: p.TILE }];
  const calendar = <DateCalendar value={date} open={calOpen} onOpen={setCalOpen} onChange={(d) => { setDate(d); setFound(null); setErr(null); }} />;
  const calendarStep = <DateCalendar value={date} open onOpen={() => undefined} onChange={(d) => chooseDay(d)} />;
  const dateBox = (
    <DateField
      label="DATE"
      value={date}
      open={calOpen}
      onOpen={(o) => { setCalOpen(o); if (o) setEditing(null); }}
    />
  );
  const foundList = found ? (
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
          <View style={{ width: 92, alignItems: 'flex-start', overflow: 'hidden' }}>
            <AirlineBadge carrier={x.flight} height={20} maxWidth={92} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* both times in full, always: on an iPhone 17 the landing time was cut to "16:…" (29 Dec 2026) */}
            <Text style={{ color: p.INK, fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.25}>
              {x.departTime} → {x.arriveTime}
              {x.days > 0 ? <Text style={{ color: p.CORAL, fontSize: 12 }}>{` +${x.days}`}</Text> : null}
            </Text>
            <Text style={s.small} numberOfLines={1}>
              {[`${x.flight.slice(0, 2)} ${x.flight.slice(2)}`, x.aircraft ? aircraftName(x.aircraft) : airlineProgrammeForCode(x.flight.slice(0, 2))?.airlineName ?? x.airline].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Ionicons name={!old ? 'add-circle' : flightFromText(old.carrier || '') === x.flight && old.date === iso ? 'checkmark-circle' : 'swap-horizontal'} size={24} color={p.CORAL} />
        </Pressable>
      ))}
      {foundUsual ? <Text style={[s.small, { color: p.INK, fontWeight: '800' }]}>{t('Usual times. We check them again nearer the day.')}</Text> : <Text style={[s.small, { fontSize: 11.5 }]}>That day's times, local at each airport. {old ? t('Tap the one you want instead.') : 'Tap yours to add it to your trip.'}</Text>}
    </View>
  ) : null;

  /* ---- adding: one question on the screen, and the answer moves it on ---- */
  const go = (x: AddStep) => { Keyboard.dismiss(); setErr(null); setCalOpen(false); setStep(x); };
  const typed = flightFromText(flight);
  const airportsOnly = keys > 0 && !!editing && !flight.trim();
  const canBack = step !== 'which' || !!(from || to);
  const back = () => {
    lightImpact();
    setErr(null); setFound(null); setCalOpen(false);
    if (step === 'which') { setFrom(null); setTo(null); setMode('number'); return; }
    if (step === 'times') { setNeedTimes(false); setPass(null); setLeaves(''); setLands(''); return go('day'); }
    if (step === 'results') return go('day');
    if (step === 'day') { if (byDay) { setByDay(false); return go('flight'); } if (from && to) { setMode('route'); setFlight(''); } return go('flight'); }
    if (step === 'flight' && mode === 'route') setTo(null);
    if (step === 'flight') setOtherWay(null);
    go('which');
  };
  const bothEnds = (a: Airport | null, b: Airport | null) => { if (a && b && a.code !== b.code) { setMode('route'); setFlight(''); setPicked(null); go('flight'); } };
  const chooseDay = (d: string) => {
    lightImpact();
    setDate(d); setCalOpen(false); setErr(null);
    filledDay.current = '';
    if (mode === 'route') { setStep('results'); void findFlights(d); } else void submitNumber(d);
  };
  /** "Thu 31 Dec": three days in a row never need a year */
  const dayWords = (d: string) => niceDate(d).replace(/,? 20\d\d$/, '').replace(', ', ' ');
  const dayFromNow = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return isoOf(d); };
  const big = (k: string, label: string, sub: string | null, icon: React.ComponentProps<typeof Ionicons>['name'] | null, press: () => void, on = false) => (
    <PressableBounce key={k} scaleTo={0.97} disabled={busy} onPress={press} accessibilityRole="button" accessibilityLabel={[label, sub].filter(Boolean).join('. ')} style={{ minHeight: 60, borderRadius: 18, borderWidth: 1, borderColor: p.LINE, backgroundColor: p.TILE, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
      {icon ? <Ionicons name={icon} size={22} color={p.CORAL} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: p.INK, fontSize: 18, lineHeight: 23, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{label}</Text>
        {sub ? <Text style={{ color: p.SUB, fontSize: 15, lineHeight: 20, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      </View>
      {on && busy ? <ActivityIndicator color={p.CORAL} /> : <Ionicons name="chevron-forward" size={18} color={p.SUB} />}
    </PressableBounce>
  );
  const quiet = (label: string, press: () => void) => (
    <Pressable onPress={() => { lightImpact(); press(); }} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ marginTop: 16, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: p.CORAL, fontSize: 15.5, lineHeight: 20, fontWeight: '800', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  const main = (label: string, press: () => void, off = false) => (
    <Pressable onPress={press} accessibilityRole="button" accessibilityState={{ disabled: off || busy }} disabled={off || busy} style={({ pressed }) => [s.famGo, { marginTop: 14 }, (pressed || busy) && { opacity: 0.75 }, off && { opacity: 0.4 }]}>
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[s.famGoText, { textAlign: 'center' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</Text>}
    </Pressable>
  );
  /** one number, two flights (London to Bangkok, then on to Taipei): each is an answer of its own */
  const parts = mode === 'number' ? number.info?.parts : undefined;
  const lost = mode === 'number' && !!typed && (number.unknown || otherWay === typed);
  const tripDay = forTrip?.date && ![dayFromNow(-1), dayFromNow(0), dayFromNow(1)].includes(forTrip.date) ? forTrip.date : null;
  /** up there now: the day it left says so */
  const upSince = found0.info?.now ? leftOn(found0.info) ?? dayFromNow(0) : null;
  const title = step === 'which' ? t('Add a flight') : step === 'others' ? t('Other ways to add it') : step === 'times' ? t('What times does it say?') : step === 'results' || (step === 'flight' && (mode === 'route' || (parts && !lost))) ? t('Which flight is yours?') : step === 'day' ? t('Which day does it leave?') : lost ? t('Where does it fly?') : t('Is this your flight?');
  if (!old) {
    const top = Math.max(insets.top + 12, Math.round(winH * 0.06));
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => (canBack ? back() : onClose())} supportedOrientations={['portrait', 'landscape']}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingRight: Math.max(20, insets.right + 8), paddingLeft: Math.max(20, insets.left + 8), paddingTop: top }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
          <View style={[s.famSheet, { backgroundColor: p.CARD, borderColor: p.LINE, maxHeight: winH - top - (keys ? keys + 8 : insets.bottom + 20) }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {canBack ? (
                <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={10} style={s.cardClose}>
                  <Ionicons name="chevron-back" size={20} color={p.INK} />
                </Pressable>
              ) : <View style={s.addPlus}><Ionicons name="airplane" size={18} color="#FFFFFF" /></View>}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.emptyTitle} accessibilityRole="header">{title}</Text>
                {step === 'which' && forTrip?.label ? <Text style={[s.small, { marginTop: 1 }]} numberOfLines={1}>{forTrip.label}</Text> : null}
              </View>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.cardClose}>
                <Ionicons name="close" size={20} color={p.INK} />
              </Pressable>
            </View>
            <ScrollView ref={addScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: 4 }}>
              <Rise key={step === 'which' ? step : `${step}${mode}`} style={{ marginTop: step === 'which' ? 4 : 0 }}>
                {step === 'which' ? (
                  <>
                    {/* an airport being typed has the page to itself, so what it finds shows above the keyboard */}
                    {from || to || airportsOnly ? null : (
                      <>
                        <Text style={s.famLabel}>FLIGHT NUMBER</Text>
                        <TextInput value={flight} onChangeText={(x) => { setMode('number'); setFlight(x); setErr(null); }} onFocus={() => setEditing(null)} onSubmitEditing={(e) => { if (flightFromText(e.nativeEvent.text)) go('flight'); }} placeholder="BA 612" placeholderTextColor={p.SUB} autoCapitalize="characters" autoCorrect={false} returnKeyType="next" style={[...input, { fontSize: 22, fontWeight: '800' }]} />
                      </>
                    )}
                    {flight.trim() ? null : (
                      <>
                        {from || to || airportsOnly ? null : <Text style={{ color: p.INK, fontSize: 16, lineHeight: 21, fontWeight: '800', marginTop: 20 }}>{t("Don't know the number?")}</Text>}
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <AirportBox label="FROM" value={from} editing={editing === 'from'} onEdit={() => { setEditing('from'); setFrom(null); }} onPick={(x) => { setFrom(x); setEditing(to ? null : 'to'); bothEnds(x, to); }} placeholder={t('City or code')} />
                          <AirportBox label="TO" value={to} editing={editing === 'to'} onEdit={() => { setEditing('to'); setTo(null); }} onPick={(x) => { setTo(x); setEditing(from ? null : 'from'); bothEnds(from, x); }} placeholder={t('City or code')} />
                        </View>
                      </>
                    )}
                  </>
                ) : step === 'flight' && mode === 'route' && from && to ? (
                  <>
                    <Text style={{ color: p.SUB, fontSize: 16, lineHeight: 21, fontWeight: '700', marginTop: 12 }}>{t('{from} to {to}', { from: airportTown(from.code), to: airportTown(to.code) })}</Text>
                    <RouteNumbers from={from.code} to={to.code} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} label={{ display: 'none' }} note={false} onNone={() => { setByDay(true); setStep('day'); }} onPick={(n, via) => { lightImpact(); setPicked({ flight: n, from: from.code, to: via ? via.split(', ')[0] : to.code }); setMode('number'); setFlight(`${n.slice(0, 2)} ${n.slice(2)}`); go('day'); }} />
                    {quiet(t('Not here? Pick the day first'), () => { setByDay(true); go('day'); })}
                  </>
                ) : step === 'flight' ? (
                  lost ? (
                    <WhereItFlies key={typed} bare onRoute={(x) => { setOtherWay(null); setPicked({ flight: typed ?? '', ...x }); go('day'); }} />
                  ) : (
                    parts ? (
                      <View style={{ gap: 8, marginTop: 14 }}>
                        <View style={{ flexDirection: 'row', marginBottom: 4 }}><AirlineBadge carrier={number.info!.flight} height={26} /></View>
                        {parts.map((x) => big(`${x.from}${x.to}`, t('{from} to {to}', { from: airportTown(x.from), to: airportTown(x.to) }), null, null, () => { lightImpact(); setPicked({ flight: typed ?? '', ...x }); go('day'); }))}
                        {quiet(t('Not your route? Change it'), () => setOtherWay(typed))}
                      </View>
                    ) : <NumberFound info={number.info} looking={number.looking} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} onPart={(x) => setPicked({ flight: typed ?? '', ...x })} onOther={() => setOtherWay(typed)} />
                  )
                ) : step === 'day' ? (
                  <View style={{ gap: 8, marginTop: 14 }}>
                    {calOpen ? calendarStep : (
                      <>
                        {tripDay ? big('trip', dayWords(tripDay), forTrip?.label ?? null, null, () => chooseDay(tripDay), date === tripDay) : null}
                        {([[0, t('Today')], [-1, t('Yesterday')], [1, t('Tomorrow')]] as const).map(([n, label]) => { const d = dayFromNow(n); return big(String(n), label, upSince === d ? t('In the air now') : dayWords(d), null, () => chooseDay(d), date === d); })}
                        {big('cal', t('Another day'), null, 'calendar-outline', () => { lightImpact(); setCalOpen(true); })}
                      </>
                    )}
                  </View>
                ) : step === 'results' ? (
                  busy ? <ActivityIndicator color={p.CORAL} style={{ marginVertical: 28 }} /> : foundList
                ) : step === 'times' ? (
                  <>
                    {pass || err ? <Text style={{ color: p.INK, fontSize: 16, lineHeight: 21, fontWeight: '700', marginTop: 12 }}>{err ?? t('We read your pass: {from} to {to}. Add the times from your booking.', { from: pass!.fromCode, to: pass!.toCode })}</Text> : null}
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
                  </>
                ) : (
                  <View style={{ gap: 8, marginTop: 14 }}>
                    {canReadBoardingPass() && camera ? big('scan', t('Scan boarding pass'), null, 'scan-outline', () => void readPass('camera')) : null}
                    {canReadBoardingPass() ? big('shot', t('Read a boarding pass screenshot'), null, 'image-outline', () => void readPass('photo')) : null}
                    {onOther ? null : big('book', t('Import a booking'), null, 'mail-outline', () => { lightImpact(); onClose(); router.push({ pathname: '/my-trips', params: { add: 'flight' } } as never); })}
                    {onFamily ? big('fam', t('For a family member'), null, 'people-outline', () => { lightImpact(); onFamily({ flight, date }); }) : null}
                    {onOther ? big('other', t('Train, car or ferry'), null, 'train-outline', () => { lightImpact(); onOther(); }) : null}
                  </View>
                )}
                {err && step !== 'times' ? <Text style={[s.small, { color: p.dark ? '#FF9A8A' : '#B3261E', fontSize: 15, lineHeight: 20, marginTop: 12 }]}>{err}</Text> : null}
              </Rise>
            </ScrollView>
            {/* outside the scrolling part, so it is always there */}
            {step === 'which' && !(from || to) && flight.trim() ? main(t('Next'), () => { lightImpact(); go('flight'); }, !typed) : null}
            {step === 'flight' && mode === 'number' && !lost && !parts ? main(number.info ? t('Yes, this is it') : t('Next'), () => { lightImpact(); go('day'); }, !number.info && number.looking) : null}
            {step === 'times' ? main(onPickLeg ? t('Add to my trip') : t('Add this flight'), () => void submitNumber()) : null}
            {step === 'which' && !keys && !flight.trim() && !from && !to ? quiet(t('Other ways to add it'), () => go('others')) : null}
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      {/* Duo: clear of the status rail down the right edge (Oliver 19 Dec, close and By flight number under it) */}
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'flex-start', padding: 20, paddingRight: Math.max(20, insets.right + 8), paddingLeft: Math.max(20, insets.left + 8), paddingTop: Math.max(insets.top + 12, Math.round(winH * 0.06)) }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View style={[s.famSheet, { backgroundColor: p.CARD, borderColor: p.LINE, maxHeight: winH - Math.max(insets.top + 12, Math.round(winH * 0.06)) - (keys ? keys + 8 : insets.bottom + 20) }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={s.addPlus}>
              <Ionicons name="airplane" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.emptyTitle}>{old ? t('Change this flight') : t('Add a flight')}</Text>
              {forTrip?.label ? <Text style={[s.small, { marginTop: 1 }]} numberOfLines={1}>{forTrip.label}</Text> : null}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.cardClose}>
              <Ionicons name="close" size={20} color={p.INK} />
            </Pressable>
          </View>
          {/* One form that moves as one: with the buttons standing still above it, only a thin strip moved on a folded Duo and
              it looked like two cards on top of each other (Oliver, 1 Jan 2027) */}
          <ScrollView ref={addScroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexGrow: 0, marginTop: 2 }} contentContainerStyle={{ paddingBottom: 4 }}>
            {/* while a number is being typed the flight itself needs the room above the keyboard */}
            {canReadBoardingPass() && !(pass && needTimes) && !(mode === 'number' && flight.trim()) && !keys ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                {([camera ? (['camera', t('Boarding pass'), 'scan-outline', t('Scan boarding pass')] as const) : null, ['photo', camera ? t('Screenshot') : t('Read a boarding pass screenshot'), 'image-outline', t('Read a boarding pass screenshot')] as const]).map((b) =>
                  b ? (
                    <Pressable key={b[0]} disabled={busy} onPress={() => void readPass(b[0])} accessibilityRole="button" accessibilityLabel={b[3]} style={({ pressed }) => ({ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 10, borderRadius: 16, backgroundColor: b[0] === 'camera' ? '#E8501A' : p.TILE, opacity: pressed || busy ? 0.6 : 1 })}>
                      <Ionicons name={b[2]} size={20} color={b[0] === 'camera' ? '#FFFFFF' : p.INK} />
                      <Text style={{ color: b[0] === 'camera' ? '#FFFFFF' : p.INK, fontSize: 15, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>{b[1]}</Text>
                    </Pressable>
                  ) : null,
                )}
              </View>
            ) : null}
            {/* a short window with the keyboard up: the days you choose from need this row's room */}
            {keys && winH < 720 && flight.trim() && mode === 'number' ? null : (
              <View style={[s.seg, { marginTop: 12 }]}>
                {([['number', 'By flight number', 'keypad-outline'], ['route', 'By airports', 'swap-horizontal']] as const).map(([k, label, icon]) => (
                  <Pressable key={k} onPress={() => { lightImpact(); setMode(k); setErr(null); }} accessibilityRole="tab" accessibilityState={{ selected: mode === k }} style={[s.segBtn, mode === k && s.segOn]}>
                    <Ionicons name={icon} size={16} color={mode === k ? p.INK : p.SUB} />
                    <Text style={[s.segText, mode === k && { color: p.INK }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.15}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {mode === 'route' ? (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <AirportBox label="FROM" value={from} editing={editing === 'from'} onEdit={() => { setEditing('from'); setFrom(null); setFound(null); }} onPick={(a) => { setFrom(a); setFound(null); setEditing(to ? null : 'to'); if (to) Keyboard.dismiss(); }} placeholder={t('City or code')} />
                  <AirportBox label="TO" value={to} editing={editing === 'to'} onEdit={() => { setEditing('to'); setTo(null); setFound(null); }} onPick={(a) => { setTo(a); setFound(null); setEditing(null); Keyboard.dismiss(); }} placeholder={t('City or code')} />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>{dateBox}</View>
                {calendar}
                {from && to && from.code !== to.code && !found && !calOpen ? (
                  <RouteNumbers from={from.code} to={to.code} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} label={s.famLabel} onPick={(n, via) => { lightImpact(); setErr(null); setPicked({ flight: n, from: from.code, to: via ? via.split(', ')[0] : to.code }); setMode('number'); setFlight(`${n.slice(0, 2)} ${n.slice(2)}`); addScroll.current?.scrollTo({ y: 0, animated: false }); }} />
                ) : null}
              </>
            ) : (
              <>
                {pass && needTimes ? (
                  <Text style={[s.small, { marginTop: 10, color: p.INK, fontWeight: '800' }]}>{t('We read your pass: {from} to {to}. Add the times from your booking.', { from: pass.fromCode, to: pass.toCode })}</Text>
                ) : null}
                <Text style={s.famLabel}>FLIGHT NUMBER</Text>
                <TextInput value={flight} onChangeText={setFlight} placeholder="BA 612" placeholderTextColor={p.SUB} autoCapitalize="characters" autoCorrect={false} returnKeyType="done" style={[...input, { fontSize: 20, fontWeight: '800' }]} />
                <DayPick value={date} open={calOpen} onOpen={setCalOpen} onChange={(d) => { setDate(d); setErr(null); }} />
                {calendar}
                <NumberFound info={number.info} looking={number.looking} ink={p.INK} sub={p.SUB} tile={p.TILE} line={p.LINE} onPart={(x) => setPicked({ flight: flightFromText(flight) ?? '', ...x })} onOther={() => setOtherWay(flightFromText(flight))} />
                {number.unknown || (otherWay && otherWay === flightFromText(flight)) ? <WhereItFlies key={flightFromText(flight)} onRoute={(x) => { setOtherWay(null); setPicked({ flight: flightFromText(flight) ?? '', ...x }); }} /> : null}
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
            {err ? <Text style={[s.small, { color: '#DC2626', marginTop: 10 }]}>{err}</Text> : null}
            {mode === 'route' && err && !found && !busy && iso ? (
              <Pressable
                onPress={() => { lightImpact(); setMode('number'); setErr(null); setNeedTimes(true); }}
                accessibilityRole="button"
                style={({ pressed }) => ({ marginTop: 10, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons name="keypad-outline" size={16} color={p.CORAL} />
                <Text style={[s.small, { color: p.CORAL, fontWeight: '800' }]}>{t('Add it by flight number and your booking’s times')}</Text>
              </Pressable>
            ) : null}
            {mode === 'route' && found ? foundList : null}
            {old && onMore ? (
              <Pressable
                onPress={() => { lightImpact(); Keyboard.dismiss(); onMore(untouched() ? null : { carrier: flight.trim(), date: iso || old.date, fromCode: part?.from, toCode: part?.to }); }}
                accessibilityRole="button"
                style={({ pressed }) => ({ marginTop: 10, minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: p.CORAL, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: p.CORAL, fontSize: 16.5, fontWeight: '800' }}>{t('More details')}</Text>
                  <Text style={[s.small, { marginTop: 1 }]}>{t('Seat, booking code, times and cost')}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={p.CORAL} />
              </Pressable>
            ) : null}
            {old && moveFrom && onMoved ? (
              <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); Keyboard.dismiss(); setMoving(true); }} accessibilityRole="button" accessibilityLabel={t('Move to another trip')} style={{ marginTop: 10, minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.TILE }}>
                <Ionicons name="briefcase-outline" size={19} color={p.INK} />
                <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: p.INK }} maxFontSizeMultiplier={1.3}>{t('Move to another trip')}</Text>
              </PressableBounce>
            ) : null}
            {old && onDelete ? (
              <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); Keyboard.dismiss(); askDelete(t('Delete {flight}?', { flight: (old.carrier || t('This flight')).toUpperCase() }), t(forTrip?.alone ? 'The trip {trip} goes too, as nothing else is in it.' : 'It comes off {trip} too.', { trip: forTrip?.label.split(' · ')[0] || '' }), t('Delete'), onDelete); }} accessibilityRole="button" accessibilityLabel={t('Delete this flight')} style={{ marginTop: 10, minHeight: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.dark ? '#3A2220' : '#FBE9E7' }}>
                <Ionicons name="trash-outline" size={19} color={p.dark ? '#FF9A8A' : '#B3261E'} />
                <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: p.dark ? '#FF9A8A' : '#B3261E' }} maxFontSizeMultiplier={1.3}>{t('Delete this flight')}</Text>
              </PressableBounce>
            ) : null}
            {onFamily && !old ? (
              <Pressable
                onPress={() => { lightImpact(); Keyboard.dismiss(); onFamily({ flight: mode === 'number' ? flight : '', date }); }}
                accessibilityRole="button"
                style={({ pressed }) => ({ marginTop: 10, minHeight: 50, borderRadius: 16, borderWidth: 1.5, borderColor: p.CORAL, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 12, opacity: pressed ? 0.7 : 1 })}
              >
                <Ionicons name="people" size={20} color={p.CORAL} />
                <Text style={{ color: p.CORAL, fontSize: 16.5, fontWeight: '800' }}>{t('Or add to family member')}</Text>
              </Pressable>
            ) : null}
            {onOther && !old ? (
              <Pressable
                onPress={() => { lightImpact(); onOther(); }}
                accessibilityRole="button"
                hitSlop={6}
                style={({ pressed }) => ({ marginTop: 14, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}
              >
                <Text style={[s.small, { color: p.CORAL, fontWeight: '800' }]}>Going by train, car or ferry instead?</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          {/* outside the scrolling part, so a two-part flight number or an open calendar never pushes it off the sheet */}
          {mode === 'route' && found ? null : (
            <Pressable onPress={() => void (mode === 'route' ? findFlights() : submitNumber())} accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.famGo, { marginTop: 12 }, (pressed || busy) && { opacity: 0.75 }]}>
              {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={[s.famGoText, { textAlign: 'center' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{mode === 'route' ? 'Find flights' : old ? t('Save') : onPickLeg ? t('Add to my trip') : t('Add this flight')}</Text>}
            </Pressable>
          )}
          {/* below the button, never behind it: on a phone it was cut in half until you scrolled (31 Dec 2026) */}
          {onOther || old || keys || calOpen || (mode === 'number' && flight.trim()) ? null : (
            <Pressable
              onPress={() => {
                lightImpact();
                onClose();
                router.push({ pathname: '/my-trips', params: { add: 'flight' } } as never);
              }}
              accessibilityRole="button"
              hitSlop={6}
              style={({ pressed }) => ({ marginTop: 14, alignSelf: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={[s.small, { color: p.CORAL, fontWeight: '800', textAlign: 'center' }]}>{t('Import a booking')}</Text>
            </Pressable>
          )}
        </View>
      </View>
      {/* inside this window: iOS drops one asked for while this one closes. And this one closes only when that one has gone: shut
          together, iOS shut the top one and left this one over the page, unseen, taking every tap (Oliver's Duo, 1 Jan 2027) */}
      {moving && old && moveFrom && onMoved ? <MoveFlightSheet leg={old} tripId={moveFrom} onClose={() => setMoving(false)} onMoved={(id) => { setMoving(false); setTimeout(() => onMoved(id), 450); }} /> : null}
    </Modal>
  );
}

function YearChips({ years, year, onPick }: { years: number[]; year: number | 'all'; onPick: (y: number | 'all') => void }) {
  const { s, p } = useFS();
  const chip = (name: string, on: boolean, press: () => void, list?: boolean) => (
    <Pressable onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, { textAlign: 'center' }, on && { color: '#FFFFFF' }]} numberOfLines={1}>{name}{list ? <> <Ionicons name="chevron-down" size={13} color={on ? '#FFFFFF' : p.SUB} /></> : null}</Text>
    </Pressable>
  );
  const all: readonly (number | 'all')[] = ['all', ...years];
  const name = (y: number | 'all') => (y === 'all' ? t('All time') : String(y));
  return <FitRow gap={6} value={String(year)} onPick={(k) => onPick(k === 'all' ? 'all' : Number(k))} more={(n, on, open) => chip(n, on, open, true)} items={all.map((y) => ({ k: String(y), name: name(y), el: chip(name(y), y === year, () => onPick(y)) }))} />;
}

type FlightsTab = 'flights' | 'map' | 'family' | 'passport';
/** 'boards' opens the airports' own page (Oliver, 31 Dec 2026: "how would you find it?") */
const FLIGHT_TABS: readonly PageTab<FlightsTab | 'boards'>[] = [
  { k: 'flights', n: 'Coming up' },
  ...(WEB ? [] : [{ k: 'map' as const, n: 'Map' }, { k: 'boards' as const, n: 'Boards' }]),
  { k: 'family', n: 'Family' },
  { k: 'passport', n: 'Passport' },
];

export default function FlightsScreen({ openAdd, openNumber, openHotels, openCarrier, openDate, openTap, openTab, openList, openHistory, openShared }: { /** "See all 3 flights" on Quick view: every flight as one line, no big card above them */ openList?: boolean; /** a new one for each tap on a flight's card, notification or widget */ openTap?: string; /** a flight number to have ready in that sheet (the website's "open in the app") */ openNumber?: string; /** from the simple page: the Add a flight sheet first */ openAdd?: boolean; /** the hotel passport's own button was tapped */ openHotels?: boolean; /** a flight someone shared (stayodds.com/flight/) */ openShared?: { f?: string; a?: string; b?: string; t?: string; u?: string }; /** a flight history file opened with StayOdds */ openHistory?: string; openCarrier?: string; openDate?: string; /** from the Passport widget / complication: stayodds://flights?tab=passport */ openTab?: 'map' | 'family' | 'passport' } = {}) {
  const { hotels: allHotels, allCollections: tripCollections } = useStayOdds();
  const deleteThisFlight = useDeleteFlight();
  const places = usePastPlaces();
  const { colors, isDark } = useThemeColors();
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
  const rail = useRailInsets();
  const top = insets.top;
  // iPhone Duo: the status bar runs down one side, whichever edge it is on
  const sideCol = Math.max(insets.left, insets.right) > 40 ? Math.max(insets.left, insets.right) : 0;
  const { width: winW, height: winH } = useWindowDimensions();
  // iPhone and iPad, in the bar's own tab: the iPhone's bar lies over the foot of the page (the Duo's is at the side, the iPad's at the top)
  const inTab = !WEB && (useSegments()[0] as string) === '(tabs)';
  const barH = inTab && IOS && !sideCol && !(Platform as unknown as { isPad?: boolean }).isPad ? 56 : 0;
  const home = useHomeTimeZone();
  const [country, setCountry] = useState<string | null>(null);
  const [flights, setFlights] = useState<FlightItem[] | null>(null);
  const [family, setFamily] = useState<FlightItem[] | null>(null);
  const [addingFamily, setAddingFamily] = useState(false);
  const [sharedFlight, setSharedFlight] = useState<FlightLink | null>(null);
  /** typed in Add a flight, then "add to family member" was tapped */
  const [familyStart, setFamilyStart] = useState<{ flight: string; date: string } | null>(null);
  const [addingMine, setAddingMine] = useState(!!openAdd);
  const [now, setNow] = useState(Date.now());
  const [pick, setPick] = useState<string | null>(null);
  // the page's parts as tabs (Oliver, 27 Dec 2026, from the drawing): your flights, the globe, family's flights, the Passport
  const [tab, setTab] = useState<FlightsTab>(openTab ?? 'flights');
  const tabRef = useRef(tab);
  tabRef.current = tab;
  // the Map tab: every route, or the one you chose; and only one year of them when the Passport sent you
  const [allRoutes, setAllRoutes] = useState(true);
  const [mapYear, setMapYear] = useState<number | null>(null);
  const [globeCorner, setGlobeCorner] = useState<'left' | 'right'>('right');
  // the card only shows once you tap a flight, then slides away again (Oliver 14 Dec)
  const [cardOpen, setCardOpen] = useState(false);
  // the card and its map stay up until the card has slid away
  const [over, setOver] = useState(false);
  // opened by a tap here, not by a link: Back closes the card first
  const [tapped, setTapped] = useState(false);
  // what LiveLook heard about the flight it watches
  const [look, setLook] = useState<{ key: string; live: LiveFlight | null } | null>(null);
  const slide = useRef(new Animated.Value(0)).current; // 0 hidden, 1 open
  const drag = useRef(new Animated.Value(0)).current;
  const cardAtTop = useRef(true);
  const showCard = useCallback(
    (on: boolean) => {
      setCardOpen(on);
      if (on) setOver(true);
      else setTapped(false);
      wideY.setValue(wideMax.current);
      Animated.timing(slide, { toValue: on ? 1 : 0, duration: on ? 420 : 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
        if (on || !finished) return;
        setOver(false);
        // back to your next flight; the Map tab keeps the route you chose
        if (tabRef.current !== 'map') setPick(null);
      });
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
      setTapped(true);
      setAllRoutes(false);
      showCard(true);
      if (peekRef.current) snapSheet(true);
    },
    [pick, cardOpen, showCard]
  );
  // narrow screens: the card rests at one of two heights, low (the globe and the route show above) or up; drag the
  // handle or the card between them (Oliver 14 Dec: "drag the cards down so we can see the Earth")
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
  const sheetLow = useRef(false); // where it rests, or is on its way to
  const snapSheet = useCallback((low: boolean) => {
    sheetLow.current = low;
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
  // open screens: the card rests halfway down and drags up from anywhere on it to the list's top, then scrolls; pull it
  // down from its resting place to put it away (Oliver 20 Dec, open Duo: "I can't drag the whole card up")
  const wideY = useRef(new Animated.Value(0)).current; // 0 up, wideMax.current resting
  const wideMax = useRef(0);
  const wideAt = useRef(0);
  const wideBase = useRef(0);
  const [wideUp, setWideUp] = useState(false);
  const [liveUp, setLiveUp] = useState(false);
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
  useEffect(() => {
    if (openTab) setTab(openTab);
  }, [openTab]);

  const [history, setHistory] = useState(false);
  const [moving, setMoving] = useState(false);
  const [sharing, setSharing] = useState<FlightItem | null>(null);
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
    const link = `${openCarrier}|${openDate ?? ''}|${openTap ?? ''}`;
    if (!openCarrier || !flights || !family || opened.current === link) return;
    const norm = (v?: string) => (v || '').replace(/\s+/g, '').toUpperCase();
    const match = (f: FlightItem) => norm(f.leg.carrier) === norm(openCarrier) && (!openDate || f.leg.date === openDate);
    // a family flight from the widget opens on the Family tab
    const famHit = flights.find(match) ? null : family.find(match);
    const hit = flights.find(match) ?? famHit;
    if (!hit) return;
    opened.current = link;
    // (from the Passport or the globe too: the flight's card is on this tab)
    setTab(famHit ? 'family' : 'flights');
    setPick(hit.key);
    showCard(true);
    // folded: start low, after the first layout has worked out how low that is
    setTimeout(() => peekRef.current && snapSheet(true), 50);
  }, [flights, family, openCarrier, openDate, openTap, showCard, snapSheet]);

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
  // the Android rail takes its room out of the page, never the two-column look
  // half folded like a laptop (Oliver, 29 Dec 2026, his Pixel: "I want to have the flights view split"): the map stands in the top
  // half, and the flights, or the one you tapped, lie in the lower half. The full-screen board is for the tent and its button
  const lap = useLaptop();
  const wide = !lap.on && avail >= (IOS || WEB ? 820 : 740);
  // the page under the header: the whole window on iPhone and iPad (their header floats), what the header leaves on Android
  const [area, setArea] = useState({ w: 0, h: 0 });
  // open Android screens have no header here: the map's box starts right under the clock, and the way
  // back stands beside the title (Oliver, 28 Dec 2026: "There shouldn't be a top section there so it matches the rest")
  const bare = !IOS && !WEB && (wide || lap.on);
  const pageH = area.h || winH - (IOS || bare ? 0 : top + 64);
  const pageTop = IOS ? top + (sideCol ? /* the Duo's thin header strip */ 28 : 52) : WEB ? 12 : bare ? top + 10 : 10;
  const pageFoot = Math.max(16, insets.bottom);
  // open screens: the map stands beside the list as a rounded window, and a flight's card slides up over its lower half
  // like the trip planner's: half the screen, right to its edges. On an iPad it starts under the clock's own strip
  // (Oliver, 28 Dec 2026: "make the maps half size, as in half the screen")
  const room = floatRoom(insets);
  const mapTop = WEB ? pageTop : room.top;
  const mapBoxH = Math.max(200, pageH - mapTop - (WEB ? pageFoot : room.bottom));
  const cardRest = Math.round(mapBoxH * 0.47);
  // narrow: the card lies over a full-screen map, from this far down when it is dragged right up
  const listTop = wide ? pageTop : Math.round(winH * 0.4);
  // where the cards rest: open screens push the flight card down to cardRest; narrow ones can go low, about two thirds down
  // dragged right up it stops below the bar's buttons (iPad) or just inside the map
  const cardLift = IOS && !sideCol ? pageTop - mapTop + 10 : 12;
  const wideRest = wide ? cardRest - cardLift : 0;
  // in the middle of its half while it rests (Oliver, 27 Dec 2026); pulled up, it slides clear of the open Duo's back button
  const cardShift = wideRest > 0 && rail.right > 0 ? wideY.interpolate({ inputRange: [0, wideRest], outputRange: [0, rail.right / 2], extrapolate: 'clamp' }) : 0;
  // folded, the box rests high enough to show your next flight whole (Oliver 26 Dec 2026)
  // (a little higher with live data, so the button to it shows without a drag)
  const lowRest = wide ? 0 : Math.max(0, Math.round(winH * 0.5 - listTop) - (liveUp ? 54 : 0));
  // a folded phone's outer screen is short: the box opens low there, so the globe has the room; drag it up for the rest
  // (Oliver 25 Dec: "The box should be opened smaller on the folded screen")
  const onTop = useIsFocused();
  const { hinge } = useFoldablePosture();
  const folded = !WEB && !wide && !lap.on && ((IOS && !!sideCol) || hinge != null);
  // folding or unfolding puts the card back at its opening height: it came out of a fold full height, over the route
  // (Oliver 23 Dec, Duo and Android folds)
  const wasWide = useRef<string | null>(null);
  const cardScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pageScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useLayoutEffect(() => {
    const now = `${wide}|${folded}`;
    const turned = wasWide.current !== now;
    const moved = wideMax.current !== wideRest;
    wasWide.current = now;
    wideMax.current = wideRest;
    const restWas = peekRef.current;
    peekRef.current = lowRest;
    if (turned) {
      wideY.stopAnimation();
      sheetY.stopAnimation();
      wideY.setValue(wideRest);
      sheetY.setValue(cardOpen || folded ? lowRest : 0);
      sheetLow.current = cardOpen || folded;
      sheetAt.current = cardOpen || folded ? lowRest : 0; // set before the listener below exists, on the first draw
      drag.setValue(0);
      cardScroll.current?.scrollTo({ y: 0, animated: false });
      cardAtTop.current = true;
    } else if (moved && !wideUp) wideY.setValue(wideRest);
    else if (!wide && restWas !== lowRest && sheetLow.current) snapSheet(true);
  }, [wide, folded, wideRest, lowRest, cardOpen, wideUp, wideY, sheetY, drag, snapSheet]);
  // folded iPhone Duo: our own rail inside the sheet's right margin, riding with it, instead of the system's header Back
  // and bottom toolbar, which stayed put while the sheet moved (Oliver 20 Dec, from Flighty)
  const duoRail = IOS && !WEB && !!sideCol && !wide && !lap.on;
  // in the bar's own tab the bar stands in that column, so the card stops beside it and keeps its own close button (30 Dec 2026)
  const ownRail = duoRail && !inTab;
  const pad = 16;
  const mapX = Math.min(Math.round(winW / 2), rail.left + 560 + pad * 2);
  const leftW = wide ? mapX - rail.left - pad * 2 : avail - pad * 2;
  const rightW = wide ? avail - leftW - pad * 3 : avail - pad * 2;

  const mine = flights ?? [];
  const list = tab === 'family' ? family ?? [] : mine;
  // two hours after landing a flight makes way for the next one and joins Flown (Oliver, 28 Dec 2026: a flight that landed five
  // hours before was still the big card under "Coming up")
  const live = list.filter((f) => {
    const stage = stageOf(f, now, cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg)));
    return stage !== 'past' && !(stage === 'landed' && now - f.arr > 120 * MIN && list.some((x) => x.dep > now));
  });
  const past = list.filter((f) => !live.includes(f)).reverse();
  const hero = list.find((f) => f.key === pick) ?? live[0] ?? past[0] ?? null;
  const thisYear = new Date().getFullYear();
  const flownYears = new Set(list.map((f) => flightYear(f)));
  // this year is always there, flights or not (Oliver 13 Dec: someone using the app now expects 2026)
  const years = [...new Set([...flownYears, thisYear])].sort((a, b) => b - a);
  // the next flight is the big card, the rest are lines; on the web the chosen one is the card
  // open screens: the flight you tapped takes the big card's place and the map beside it is all its own, never the first flight here
  // and the tapped one in a box over the map (Oliver, 30 Dec 2026, open Duo)
  const beside = wide && !WEB && (tab === 'flights' || tab === 'family');
  const tappedOne = beside && pick ? list.find((f) => f.key === pick) ?? null : null;
  const big = WEB ? (wide ? null : hero) : tappedOne ?? live[0] ?? null;
  const later = live.filter((f) => f !== big);
  const flown = past.filter((f) => f !== big);
  // from the day before until it has landed: everything the live card shows, right on the page
  // the flight board opens on the flight that is highlighted
  useEffect(() => { if (!WEB) setBoardFlight(pick); }, [pick]);
  const bigNear = !!big && (WEB || big.dep - now < 24 * 60 * MIN || stageOf(big, now, cachedLiveFlight(big.leg.carrier, big.leg.date, legEnds(big.leg))) !== 'upcoming');
  const bigLive = bigNear || !!tappedOne;
  const onList = tab === 'flights' || tab === 'family';
  // beside a list that already shows that whole card, its map is enough: never the same card twice
  const cardUp = cardOpen && tab !== 'passport' && !!hero && !(wide && onList && bigLive && hero.key === big?.key);
  // one flight is looked up at a time: the one whose card is open or on the map, else the next one
  const watched = tab === 'passport' ? null : WEB || cardOpen || tab === 'map' ? hero : big ?? hero;
  const liveOf = (f: FlightItem) => (look?.key === f.key && look.live) || cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg));
  const year = yearPick ?? (flownYears.has(thisYear) || !hero ? thisYear : flightYear(hero));

  // the big card is at the top of the list: bring it into view
  useEffect(() => { if (beside && pick) pageScroll.current?.scrollTo({ y: 0, animated: true }); }, [beside, pick]);

  const chooseTab = (k: FlightsTab | 'boards') => {
    if (k === 'boards') { router.push('/airport-board' as never); return; }
    if (cardOpen) showCard(false);
    setOver(false);
    setMapYear(null);
    // a flight in the air is what you want to see on the map; otherwise every route
    const up = k === 'map' ? mine.find((f) => stageOf(f, now, cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg))) === 'air') : undefined;
    setPick(up?.key ?? null);
    setAllRoutes(!up);
    setTab(k);
  };
  // beside the title (Oliver's Duo, 28 Dec 2026: floating, it covered the terminal and the landing time). Always there, so it is in the
  // same place on both lists
  const addRound = onList ? (
    <PressableBounce
      scaleTo={0.9}
      hitSlop={6}
      onPress={() => { lightImpact(); if (tab === 'family') setAddingFamily(true); else setAddingMine(true); }}
      accessibilityRole="button"
      accessibilityLabel={tab === 'family' ? t("Follow a friend's or family member's flight") : t('Add a flight')}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C2410C' }}
    >
      {/* the same plus on both lists (Oliver, 28 Dec 2026: the person with a small plus was not found) */}
      <Ionicons name="add" size={28} color="#FFFFFF" />
    </PressableBounce>
  ) : undefined;
  const pageHead = <FullTop page="flights" title="My Flights" right={addRound} tabs={FLIGHT_TABS} value={tab} onChange={chooseTab} edge={pad} tab={inTab} noPlane={IOS || !inTab} noWatch header={!bare} fitTabs={!WEB} lead={bare && !inTab ? <PressableBounce scaleTo={0.9} hitSlop={10} onPress={() => { lightImpact(); if (router.canGoBack()) router.back(); else router.replace('/'); }} accessibilityRole="button" accessibilityLabel={t('Back')} style={{ width: 34, height: 44, justifyContent: 'center' }}><Ionicons name="arrow-back" size={26} color={colors.inkPrimary} /></PressableBounce> : undefined} bg={IOS ? 'transparent' : undefined /* the bar floats over a flight's own map */} />;

  // the card is the button too, so the row above it only shows on the map
  const empty = list.length || tab === 'map' ? null : tab === 'family' ? (
    family ? <PictureStart photo={require('../assets/plane-photos-native/EK-airbus-a350-900.webp') as number} title={t("Follow someone's flight")} sub={t('Type their flight number')} onPress={() => { lightImpact(); setAddingFamily(true); }} /> : null
  ) : flights ? (
    <PictureStart photo={require('../assets/plane-photos-native/BA-boeing-787-9.webp') as number} title={t('Add a flight')} sub={t('Flight number and date, or a booking email')} onPress={() => { lightImpact(); setAddingMine(true); }} />
  ) : null;

  // swipe left to delete: your own flight comes off its trip too; a family flight stops being followed (the example
  // trip's flights stay, they come back with the example)
  const deleteFlight = (f: FlightItem) => {
    void deleteThisFlight(f, () => {
      if (pick === f.key) setPick(null);
      load();
    });
  };
  const flightChanged = (key?: string) => {
    load();
    if (key && (cardOpen || WEB)) setPick(key);
    else if (!key && cardOpen) showCard(false);
  };
  const swipeRow = (f: FlightItem, row: React.ReactElement) =>
    f.demo ? row : (
      <FlightSwipe key={f.key} label={(f.leg.carrier || 'flight').toUpperCase()} onDelete={() => deleteFlight(f)}>
        {row}
      </FlightSwipe>
    );

  const { openLoyalty, loyaltySheets } = useLoyaltySheets();
  const [adding, setAdding] = useState(false);
  const [askTrip, setAskTrip] = useState<{ leg: TransportLeg; tripId: string } | null>(null);
  const historyBar = (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); setMoving(false); setHistory(true); }} accessibilityRole="button" accessibilityLabel={t('Bring your flights from Flighty or another app')} style={({ pressed }) => [s.addBar, { marginTop: 16, borderBottomWidth: 0 }, pressed && { opacity: 0.8 }]}>
      <View style={[s.addPlus, { backgroundColor: '#0B6E73' }]}>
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
      <View style={[s.addPlus, { backgroundColor: '#0B6E73' }]}>
        <Ionicons name="phone-portrait-outline" size={18} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.addTitle, { color: p.INK }]}>{t('Copy your Passport')}</Text>
        <Text style={s.small} numberOfLines={2}>{t('To another phone, iPhone or Android')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.SUB} />
    </PressableBounce>
  );

  const open = (f: FlightItem) => (!WEB ? pickFlight(f.key) : setPick(f.key));
  const chosen = (f: FlightItem) => (wide && hero?.key === f.key && (cardUp || WEB || (tab === 'map' && !allRoutes)) ? true : undefined);
  const lineOf = (f: FlightItem) => {
    const prev = live[live.indexOf(f) - 1];
    // (a flight that moved up into the big card is not the line above this one any more)
    const before = prev === big && big !== live[0] ? undefined : prev;
    // from the day before, a line keeps its status, both times and their colours
    const near = f.dep - now < 24 * 60 * MIN || !!cachedLiveFlight(f.leg.carrier, f.leg.date, legEnds(f.leg));
    return (
      <View key={f.key}>
        {before ? <Connection a={before} b={f} bare /> : null}
        {swipeRow(f, near ? <View style={[{ paddingHorizontal: 8 }, chosen(f) ? { backgroundColor: PICKED[p.dark ? 'dark' : 'light'].bg, boxShadow: `inset 5px 0 0 ${PICKED[p.dark ? 'dark' : 'light'].edge}` } : null]}><FlightRow bare f={f} now={now} selected={!!chosen(f)} onPress={() => open(f)} /></View> : <FlightLine f={f} now={now} selected={chosen(f)} onPress={() => open(f)} />)}
      </View>
    );
  };
  const bigW = wide || lap.on ? leftW : Math.min(avail, 760) - pad * 2;
  const listsFor = (first: boolean) => {
    // a flight open at the side shows its plane there: the list stays a list, never the same plane twice (Oliver, 28 Dec 2026)
    const withBig = first && !(wide && cardUp && !bigLive);
    const rows = withBig ? later : live;
    return (
      <View style={{ gap: 14 }}>
        {withBig && big ? (
          <BoxIn key={big.key}>
            {bigLive ? (
              <View style={{ gap: 10 }}>
                <HeroCard onLive={(at) => toLive(pageScroll, at)} key={big.key} f={big} live={liveOf(big)} still={cardOpen && hero?.key !== big.key} onRemoved={flightChanged} onShare={() => { lightImpact(); setSharing(big); }} width={bigW} mapH={Math.round(rightW * 0.55)} now={now} noMap={!WEB} onClose={tappedOne && !(bigNear && big === live[0]) ? () => showCard(false) : undefined} />
                {WEB || wide ? null : <Group><LineRow icon="map-outline" title={t('See it on the map')} onPress={() => pickFlight(big.key)} /></Group>}
              </View>
            ) : (
              swipeRow(big, <NextFlightCard f={big} now={now} width={bigW} onPress={() => open(big)} />)
            )}
          </BoxIn>
        ) : null}
        {rows.length ? <Group>{rows.map(lineOf)}</Group> : null}
          <Group>
            {flown.length ? (
              // open by itself when there is nothing else to see
              <FoldRow key={`flown-${tab}-${live.length ? 1 : 0}`} icon="checkmark-done" title={t('Flown')} sub={flown.length === 1 ? t('1 flight') : t('{n} flights', { n: flown.length })} start={!live.length}>
                {(allPast ? flown : flown.slice(0, 12)).map((f) => swipeRow(f, <FlightLine f={f} now={now} past selected={chosen(f)} onPress={() => open(f)} />))}
                {flown.length > 12 && !allPast ? (
                  <Pressable onPress={() => { lightImpact(); setAllPast(true); }} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.TILE, margin: 14, opacity: pressed ? 0.7 : 1 }]}>
                    <Text style={[s.famGoText, { color: p.INK }]}>{t('Show all {n} flown flights', { n: flown.length })}</Text>
                  </Pressable>
                ) : null}
              </FoldRow>
            ) : null}
            {tab !== 'family' && !WEB ? <LineRow key="history" icon="cloud-download-outline" title={t('Bring your past flights')} sub={t('From Flighty, myFlightradar24 or OpenFlights')} label={t('Bring your flights from Flighty or another app')} onPress={() => { lightImpact(); setMoving(false); setHistory(true); }} /> : null}
            {tab !== 'family' && !WEB ? <LoyaltyRow key="air" kind="air" onOpen={openLoyalty} /> : null}
            {tab !== 'family' && !WEB ? <LoyaltyRow key="hotel" kind="hotel" onOpen={openLoyalty} /> : null}
            <FeaturesButton key="can-do" />
          </Group>
      </View>
    );
  };

  const yearList = year === 'all' ? list : list.filter((f) => flightYear(f) === year);
  // phones: the year's routes on a globe in the Passport itself; a tap opens it whole on the Map tab, where it can be turned
  const passportGlobe = WEB || wide || lap.on || tab !== 'passport' ? null : (
    <PressableBounce
      scaleTo={0.985}
      onPress={() => { lightImpact(); setMapYear(year === 'all' ? null : year); setAllRoutes(true); setPick(null); setTab('map'); }}
      accessibilityRole="button"
      accessibilityLabel={t('See it on the map')}
      style={{ borderRadius: 26, overflow: 'hidden' }}
    >
      <View pointerEvents="none"><PassportGlobe flights={yearList} dark={p.dark} height={Math.round(Math.min(340, Math.max(230, rightW * 0.66)))} onFreeCorner={setGlobeCorner} /></View>
      <View pointerEvents="none" style={{ position: 'absolute', [globeCorner]: 12, top: 12 }}><MapSizeButton onPress={() => undefined} /></View>
    </PressableBounce>
  );

  const log = list.length ? (
    <BoxIn style={{ gap: 12, marginTop: 4 }}>
      <YearChips years={years} year={year} onPick={setYearPick} />
      {passportGlobe}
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
      {!WEB && tab === 'passport' ? <View style={{ borderRadius: 22, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: p.dark ? '#26211D' : '#FFFFFF' }}><PassportExpiry list={list} home={homeIso(list, home)} now={now} /></View> : null}
      <LongestFlights list={list} year={year} onOpen={(k) => { setPick(k); setTab('flights'); if (!WEB) { showCard(true); } }} />
    </BoxIn>
  ) : !WEB && tab === 'passport' ? (
    <BoxIn style={{ gap: 12, marginTop: 4 }}>
      {/* nobody's first Passport is an empty globe: a picture and the one thing to do (28 Dec 2026) */}
      <PictureStart photo={require('../assets/images/home-flights.webp') as number} title={t('Bring your past flights')} sub={t('From Flighty, myFlightradar24 or OpenFlights')} onPress={() => { lightImpact(); setMoving(false); setHistory(true); }} />
      <PassportBook list={list} year="all" now={now} home={null} onOpen={() => undefined} />
      <HotelPassport year="all" openNow={openHotels} />
      <View style={{ borderRadius: 22, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: p.dark ? '#26211D' : '#FFFFFF' }}>
        <PhotoTripsRow home={null} />
        {moveBar}
        <PassportExpiry list={list} home={null} now={now} />
      </View>
      <PassportCountries open={country} setOpen={setCountry} list={list} year="all" now={now} homeZone={home} onOpen={() => undefined} />
    </BoxIn>
  ) : null;

  // the wide row only while there is nothing yet; after that the plus by the title does it
  const addBar = list.length || !(tab === 'family' ? family : flights) ? null : (
    <Group><View style={{ paddingHorizontal: 10 }}>{tab === 'family' ? <AddFamilyBar onPress={() => { lightImpact(); setAddingFamily(true); }} /> : <AddFlightBar onPress={() => setAddingMine(true)} />}</View></Group>
  );
  const familySheet = (
    <>
      {sharing ? <ShareLiveSheet f={sharing} onClose={() => setSharing(null)} /> : null}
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
      <AddFamilySheet visible={addingFamily} shared={sharedFlight} start={familyStart} onClose={() => { setAddingFamily(false); setSharedFlight(null); setFamilyStart(null); }} onAdded={(id) => { setAddingFamily(false); setSharedFlight(null); setFamilyStart(null); setTab('family'); load(); setPick(`fam-${id}`); if (!WEB) { showCard(true); } }} />
      <AddMyFlightSheet
        visible={addingMine}
        startNumber={openNumber}
        trips={tripCollections}
        onClose={() => setAddingMine(false)}
        onFamily={(x) => {
          setAddingMine(false);
          setFamilyStart(x);
          // after the sheet has gone, so the two never sit on top of each other
          setTimeout(() => setAddingFamily(true), 350);
        }}
        onAdded={(key, alone) => {
          setAddingMine(false);
          // after the sheet has gone: iOS drops a window opened while another closes
          if (alone) setTimeout(() => setAskTrip(alone), 600);
          setTab('flights');
          load();
          setPick(key);
          if (!WEB) showCard(true);
        }}
      />
      {/* "do you want to add it to a trip" (Oliver, 1 Jan 2027) */}
      {askTrip ? <MoveFlightSheet ask leg={askTrip.leg} tripId={askTrip.tripId} onClose={() => setAskTrip(null)} onMoved={() => { setAskTrip(null); load(); }} /> : null}
    </>
  );

  // the map behind everything, edge to edge (Oliver 14 Dec: "the maps could go straight across the entire screen ...
  // the map should be on top and the card should be drawn over the top", like the trip planner)
  const heroA = hero ? airportByCode(hero.leg.fromCode) : null;
  const heroB = hero ? airportByCode(hero.leg.toCode) : null;
  const heroLive = hero ? cachedLiveFlight(hero.leg.carrier, hero.leg.date, legEnds(hero.leg)) : null;
  const heroStage = hero ? stageOf(hero, now, heroLive) : 'upcoming';
  // flown in to one country, or pinched in by hand, the globe's map is flat and needs all of its window
  const [globeNear, setGlobeNear] = useState(false);
  // the map on its own across the whole screen (Oliver, 28 Dec 2026); the page's own map is put away meanwhile
  const [mapFull, setMapFull] = useState(false);
  const [routeNear, setRouteNear] = useState(false);
  const openFull = useCallback(() => setMapFull(true), []);
  // where the plane and its line are on the full screen map, told straight to the panel of facts (not through this whole page)
  const spots = useRef<{ last: MapSpots | null; tell: ((s: MapSpots) => void) | null }>({ last: null, tell: null });
  const spotsSaid = useCallback((x: MapSpots) => { spots.current.last = x; spots.current.tell?.(x); }, []);
  const spotsListen = useCallback((tell: (x: MapSpots) => void) => { spots.current = { last: null, tell }; return () => { spots.current = { last: null, tell: null }; }; }, []);
  const heroNow = hero ? withLive(hero, heroLive) : null;
  const heroPos = usePlanePosition(hero?.leg.carrier, heroA, heroB, (heroStage === 'air' || (heroStage === 'boarding' && !!heroNow && now >= heroNow.dep)) && !hero?.demo, now, heroNow ? (now - heroNow.dep) / Math.max(1, heroNow.arr - heroNow.dep) : undefined, heroNow ? { dep: heroNow.dep, arr: heroNow.arr } : undefined);
  const heroIsLive = !!heroPos && isLive(heroPos.at, now);
  // the full screen map and the Map page follow it too, with no flight page open behind them (Oliver, 30 Dec 2026)
  useLivePlane(hero?.leg.carrier, heroA, heroB, !!heroPos && pageFocused && (mapFull || tab === 'map'));
  useEffect(() => setLiveUp(heroIsLive), [heroIsLive]);
  const heroProgress = heroNow && heroStage === 'air' ? heroPos?.part ?? Math.min(1, (now - heroNow.dep) / (heroNow.arr - heroNow.dep)) : heroStage === 'landed' || heroStage === 'past' ? 1 : null;
  const heroHome = useHomeTimeZone();
  const heroColor = flightStatusColor(lateNow(heroLive, heroStage, delayOf(heroLive)), heroLive?.flightStatus === 'cancelled');
  // what the trip planner's card covered is not covered here: left set, the globe came out too big for its space
  useFocusEffect(
    useCallback(() => {
      if (!IOS) return;
      setMapBottomInset(0);
      setMapLeadingInset(0);
    }, [])
  );
  // over the country it left or lands in, that country's own flag and name are on the map already, under the plane
  const heroOver = heroPos ? overName(heroPos) : '';
  const heroEnds = [hero?.leg.fromCode, hero?.leg.toCode].map((c) => countryName(airportCountry((c || '').toUpperCase()) ?? ''));
  const heroPlane = heroPos ? { lat: heroPos.lat, lng: heroPos.lng, trail: heroPos.trail, name: heroOver && !heroEnds.some((c) => c && heroOver.endsWith(c)) ? t('Over {place}', { place: heroOver }) : '' } : null;
  const heroCodes: [string, string] | undefined = hero ? [hero.leg.fromCode || '', hero.leg.toCode || ''] : undefined;
  // a short route (London to Reykjavik) is drawn on a flat map, which ends in a hard edge unless it fills its window
  const span = heroA && heroB ? Math.max(Math.abs(heroA.lat - heroB.lat), Math.min(Math.abs(heroA.lng - heroB.lng), 360 - Math.abs(heroA.lng - heroB.lng))) : 0;
  const everyRoute = tab === 'passport' || !hero || !heroA || !heroB || (tab === 'map' && allRoutes && !cardUp);

  /** the globe in its own rounded window: the Map tab on a phone, beside the list on an open screen. Always dark. */
  // zoomed in by hand, the full-screen route map grows over the stars to the screen's edges
  const mapWindow = (w: number, h: number, x: number, full = false, page = false) => {
    if (mapFull && (!full || page)) return <StarField w={w} h={h} />;
    const beside = wide && !full;
    const up0 = cardUp && !full;
    const onTap = full && !page ? undefined : openFull;
    // Apple sizes the globe by the map's height, so in a tall window it lost both sides: there the map is only as tall as lets
    // the whole globe fit, in the middle, with the stars above and below it (Oliver's upright iPad)
    const whole = !IOS || (everyRoute ? globeNear : !!heroPlane || (span > 0 && span < 40));
    // (a little smaller while a flight's card is up, so both ends of the route stay in sight above it)
    const up = beside && up0 && !whole;
    // (the open Duo's half is squarer: there the map ends where the card begins, so the globe and Apple's mark both show)
    const low = up && h < w * 1.6;
    const lift = low ? Math.round(h * 0.09) : 0;
    const mapH = whole ? h : low ? cardRest + lift : Math.round(Math.min(h, w * (full && !everyRoute ? 1.28 : 1.55)) * (up ? 0.8 : 1));
    // with the flight's card up, the globe moves to the top, clear of it
    const off = beside && up0 ? -lift : Math.round((h - mapH) / 2);
    // Google's map works out where to look from the whole screen's width, so there it runs on behind the list as it always did
    const behind = !IOS && beside && everyRoute;
    return (
      <>
        {mapH < h || off < 0 ? <StarField w={w} h={h} /> : null}
        <View style={{ position: 'absolute', left: behind ? -x : 0, top: off, width: behind ? winW : w, height: mapH }}>
          {everyRoute ? (
            <PassportGlobe flights={tab === 'passport' ? yearList : tab === 'map' && mapYear ? mine.filter((f) => flightYear(f) === mapYear) : mine} dark={p.dark} edge beside={behind ? x : 0} onNear={setGlobeNear} onTap={onTap} />
          ) : heroA && heroB ? (
            <FlightCardMap flagNames={!low} /* on a narrow screen the panel of facts lies low: the globe turns so the route sits higher, clear of it */ north={full && !page && heroStage === 'air' && w < 600 ? -16 : 0} from={heroA} to={heroB} codes={heroCodes} dark={!!p.dark} width={w} height={mapH} progress={heroProgress} plane={heroPlane && full && !page ? { ...heroPlane, name: '' } : heroPlane /* the panel says where it is */} color={heroColor} onTap={onTap} onSpots={full && !page && heroStage === 'air' ? (x) => spotsSaid(!off ? x : { ...x, plane: x.plane && { x: x.plane.x, y: x.plane.y + off }, path: x.path.map((q) => ({ x: q.x, y: q.y + off })) }) : undefined} box={full ? (mapH < h ? { x: 40, y: 40, w: w - 80, h: mapH - 80 } : { x: 40, y: 110, w: w - 80, h: Math.max(140, h - 200) }) : { x: beside ? (w > 420 ? 64 : 40) : 24, y: Math.max(16, 64 - off), w: w - (beside ? (w > 420 ? 128 : 80) + rail.right : 48), h: Math.max(low ? 90 : 140, (up0 ? cardRest : h - 40) - Math.max(low ? 180 : 80, off + 32)) }} onNear={full && !whole ? setRouteNear : undefined} bleed={full && !whole && routeNear ? { x: 0, y: off, always: true } : undefined} open={full ? whole : beside && !IOS ? true : (beside && up0) || span < 40} />
          ) : null}
        </View>
      </>
    );
  };

  /** the flight's facts on the full screen map while it is in the air (Oliver, 29 Dec 2026) */
  const planePanel = (w: number, h: number) => {
    if (everyRoute || !hero || heroStage !== 'air') return null;
    const lt = applyLiveTimes(hero.lt, heroLive);
    const arr = lt.arrive?.getTime() ?? hero.arr;
    const last = heroPos ? null : planeLastHeard(hero.leg.carrier, heroA, heroB);
    const seen = heroPos ?? last;
    const over = seen ? planeOver(seen.lat, seen.lng) : null;
    const zone = heroHome || 'Europe/London';
    const abroad = heroHome && awayFromHome(hero.leg.fromCode, hero.leg.toCode, heroHome);
    // landing in the home clock's own time zone, the two are one time: said once (30 Dec 2026)
    const lands = lt.arriveLocal || clock(arr, hero.leg.toCode), landsHome = formatInZone(new Date(arr), zone).split(' ')[0];
    return (
      <MapPlanePanel
        w={w} h={h} listen={spotsListen} pos={heroPos} last={last} now={now}
        place={seen && over ? { flag: 'iso' in over ? flagEmoji(over.iso) : '🌊', name: overName(seen) } : null}
        lastAt={last ? formatInZone(new Date(last.at), zone).split(' ')[0] : ''}
        leftText={hm(Math.max(0, arr - now))} lands={lands}
        landsHome={abroad && landsHome !== lands ? t('{time} at home', { time: landsHome }) : null}
        color={flightInk(heroColor, !!p.dark)} p={p}
      />
    );
  };

  const openPlanner = () => {
    if (!hero) return;
    lightImpact();
    router.push({ pathname: '/my-trips', params: { trip: hero.tripId, from: 'flights' } } as never);
  };
  // the weather is a full page like Apple Weather (Oliver 14 Dec: the panel over the globe was boring)
  const openWeather = () => {
    if (!hero) return;
    lightImpact();
    // the trip's own stops, as the planner shows them (Oliver 14 Dec: from Flights it showed only Bangkok); worked
    // out from the flights only when the trip has no hotels with dates
    const fromFlights = flightWeatherStops(!hero.tripId ? [hero] : flights || [], hero.tripId);
    if (!hero.tripId || hero.solo) return openTripWeather(hero.tripName, fromFlights);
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
    if (!hero) return;
    lightImpact();
    setSharing(hero);
  };

  // phones: a flight opened over its own full-screen map, dark right up under the clock
  const layer = !WEB && !wide && !lap.on && over && tab !== 'passport' && !!hero;
  // Add a flight is open: no tour over it
  const adds = addingMine || addingFamily;
  // an open Duo's clock is over the map too
  const phoneMap = !wide && !lap.on && tab === 'map';
  const pageLight = layer || phoneMap || isDark || (wide && IOS && insets.right > 40);
  // the clock, signal and battery: white over the night map and at night, dark on the cream page
  useScreenStatusBar(pageLight ? 'light' : 'dark');
  useDarkFoot(layer || phoneMap);
  const canBack = layer && cardOpen && tapped && !duoRail;
  useEffect(() => {
    if (Platform.OS !== 'android' || !pageFocused || !cardOpen || !tapped) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      showCard(false);
      return true;
    });
    return () => sub.remove();
  }, [pageFocused, cardOpen, tapped, showCard]);

  /** the map's own buttons, for the one flight on it */
  const pills = (small?: boolean) =>
    !hero ? null : (
      <>
        {!hero.tripId || hero.solo ? null : <TripChip small={small} hotel={allHotels.find((h) => h.id === baseHotelId(tripCollections.find((c) => c.id === hero.tripId)?.hotelIds[0] ?? ''))} onPress={openPlanner} />}
        <WeatherChip small={small} f={hero} onPress={openWeather} />
      </>
    );
  const pillRow = { position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, top: 12, left: 12, right: 12 } as const;

  /** phones: the flight's own map across the screen, and its card floating over the lower half, like the trip planner's */
  const phoneCard = () => {
    if (!hero) return null;
    // Android on its side: the navigation buttons or the camera take one edge, so each side keeps its own space there (the
    // Duo's card runs under its clock column on purpose)
    const edgeL = IOS ? 0 : insets.left;
    const edgeR = IOS ? (duoRail && inTab ? sideCol - 6 : 0) : insets.right;
    const cardX = 11 + edgeL;
    const cardW = winW - 22 - edgeL - edgeR;
    // folded Duo: its buttons sit in a gutter inside the card's right side, which the text stays out of (Oliver 14 Dec)
    const gutter = IOS && sideCol && !(duoRail && inTab) ? 58 : 0;
    // Android draws under the navigation bar, so the card stops above it and shows its bottom corners (Oliver 22 Dec)
    const cardBottom = (IOS ? 34 : insets.bottom + 16) + barH;
    // folded Duo: the sheet offset at which the whole group of buttons no longer fits; below it only the first two stay
    const duoButtons = 2 + (hero.tripId ? 1 : 0) + 1;
    // (zoomed in on a plane that is really heard, the map is flat and fills the screen too)
    // iPhone, a long route: the globe is as tall as the space above the resting card, so both ends show (it was sized for the
    // whole screen, and London to Bangkok ran off both sides). A short route's flat map still fills the screen
    const globeTop = Math.round(insets.top * 0.7) + (IOS ? 20 : 0);
    const globeH = IOS && span >= 40 && !heroPlane ? Math.round(winH * 0.5) + 6 - globeTop : winH;
    duoPushRef.current = winH - cardBottom - 18 - (duoButtons * RAIL_ROW + 8) - (listTop + 16) - 25;
    return (
      <>
        {heroA && heroB ? (
          <>
            {globeH < winH ? <StarField w={winW} h={winH} /> : null}
            <View style={{ position: 'absolute', left: 0, top: globeH < winH ? globeTop : 0, width: winW, height: globeH }}>
              {mapFull ? null : <FlightCardMap onTap={openFull} from={heroA} to={heroB} codes={heroCodes} dark={!!p.dark} width={winW} height={globeH} progress={heroProgress} plane={heroPlane} color={heroColor} box={heroPlane ? /* below the Trip and Weather buttons, which lay over the plane */ { x: 24, y: top + 62, w: winW - 88, h: Math.max(130, listTop - top - 74) } : { x: 24, y: top + 12, w: winW - 88, h: Math.max(160, listTop - top - 40) }} open={cardOpen && span < 40} north={globeH < winH ? 0 : 14} underButtons />}
            </View>
          </>
        ) : <StarField w={winW} h={winH} />}
        <Animated.View
          pointerEvents={cardOpen ? 'auto' : 'none'}
          style={[
            s.panel,
            {
              // resting low, the card's top moves down and its bottom stays put, so it floats with all four corners showing
              // (Oliver 22 Dec: "I expect that to be floating too")
              position: 'absolute', left: cardX, top: Animated.add(sheetY, listTop) as never, bottom: cardBottom, width: cardW, backgroundColor: p.CARD,
              opacity: slide,
              transform: [{ translateY: Animated.add(slide.interpolate({ inputRange: [0, 1], outputRange: [winH - listTop, 0] }), drag) }],
            },
          ]}
        >
          {/* the handle: drag the card between its two heights */}
          <View {...sheetPan.panHandlers} style={{ position: 'absolute', top: 0, alignSelf: 'center', zIndex: 5, paddingTop: 7, paddingBottom: 5, paddingHorizontal: 40 }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.3)' }} />
          </View>
          <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets ref={cardScroll} showsVerticalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => (cardAtTop.current = e.nativeEvent.contentOffset.y <= 2)}>
            <View {...sheetPan.panHandlers}>
              <HeroCard onLive={(at) => { snapSheet(false); toLive(cardScroll, at); }} key={hero.key} f={hero} live={liveOf(hero)} onRemoved={flightChanged} width={cardW - gutter} now={now} noMap flat onShare={shareFlight} onClose={ownRail ? undefined : () => showCard(false)} photoW={gutter ? cardW : undefined} />
              <View style={{ height: 16 }} />
            </View>
          </ScrollView>
        </Animated.View>
        {ownRail && cardOpen ? <MapSizeButton onPress={openFull} style={{ position: 'absolute', top: Math.max(insets.top, 12) + 6, left: 14 + insets.left }} /> : null}
        {ownRail && cardOpen ? (
          // one group at the card's top corner, moving with it, instead of the system's buttons, which stayed put (Oliver 20 Dec)
          <Animated.View pointerEvents="box-none" style={{ position: 'absolute', zIndex: 20, left: winW - Math.round(sideCol / 2) - 30, top: listTop + 16, transform: [{ translateY: sheetY }] }}>
            <RailGroup>
              <RailRound icon="close" label={t('Close the flight')} onPress={() => showCard(false)} />
              <FeaturesButton round />
              {railHidden ? null : (
                <>
                  {!hero.tripId ? null : <RailRound icon="briefcase-outline" label={t('Open this trip in the trip planner')} onPress={openPlanner} />}
                  <RailRound icon="partly-sunny-outline" label={t('Weather for this trip')} onPress={openWeather} />
                </>
              )}
            </RailGroup>
          </Animated.View>
        ) : null}
        {/* Trip and Weather, over the map: at the foot of the page they covered the airports' names (27 Dec 2026) */}
        {ownRail || !cardOpen ? null : <View pointerEvents="box-none" style={[pillRow, { top: insets.top + (IOS && !sideCol ? 56 : 12), right: 12 + insets.right }]}>{/* under the phone's own bar: a button inside it never gets the tap */}{pills()}<MapSizeButton onPress={openFull} /></View>}
      </>
    );
  };

  // the flight you tapped, in the lower half under its own map
  const lapCard = lap.on && cardOpen && tab !== 'passport' ? hero : null;
  const mapW = Math.max(200, winW - mapX - (WEB ? pad + rail.right : FLOAT_GAP));
  // the bar's own buttons float over the map on iPhone and iPad: the map's start under them
  const pillTop = IOS ? pageTop - mapTop + 10 : 12;
  // little height (a phone on its side): the title and tabs scroll away with the page
  const headStays = !lap.on && pageH >= 560;
  const parts = tab === 'passport' ? log : (
    <View style={{ gap: 14 }}>
      {tab === 'map' && mine.length ? (
        <Group>
          <LineRow icon="globe-outline" title={mapYear ? String(mapYear) : t('All flights')} sub={((n) => (n === 1 ? t('1 flight') : t('{n} flights', { n })))(mapYear ? mine.filter((f) => flightYear(f) === mapYear).length : mine.length)} selected={everyRoute} chevron={false} end={everyRoute ? <Ionicons name="checkmark-circle" size={22} color="#E8501A" /> : undefined} onPress={() => { if (cardOpen) showCard(false); setAllRoutes(true); }} />
        </Group>
      ) : null}
      {tab === 'map' ? addBar : empty}
      {listsFor(tab !== 'map' && !(openList && tab === 'flights'))}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (!layer) setArea((a) => (a.w === Math.round(w) && a.h === Math.round(h) ? a : { w: Math.round(w), h: Math.round(h) })); }}>
      {/* the folded Duo's open flight has its own buttons, and Android's open flight has the whole screen */}
      <Stack.Screen options={IOS ? { title: '', headerTitle: '', /* no plane button on Flights itself */ unstable_headerRightItems: undefined, headerShown: !(ownRail && layer), headerTintColor: pageLight ? '#FFFFFF' : colors.accent } : { headerShown: !layer && !bare && !phoneMap }} />
      {pageFocused && Platform.OS === 'android' ? <StatusBar style={pageLight ? 'light' : 'dark'} /> : null}
      {watched ? <LiveLook key={watched.key} f={watched} onLive={setLook} /> : null}
      {familySheet}
      {loyaltySheets}
      {WEB ? null : <FullMap open={mapFull} onClose={() => setMapFull(false)} title={everyRoute || !hero ? (tab === 'map' && mapYear ? String(mapYear) : undefined) : t('{from} to {to}', { from: airportTown(heroCodes?.[0]) || heroCodes?.[0] || '', to: airportTown(heroCodes?.[1]) || heroCodes?.[1] || '' })}>{(w, h) => <>{mapWindow(w, h, 0, true)}{planePanel(w, h)}</>}</FullMap>}

      <PageCovered.Provider value={layer || adds}>
      <View style={[{ flex: 1, paddingTop: phoneMap || lap.on ? 0 : pageTop }, lap.body]} accessibilityElementsHidden={layer} importantForAccessibility={layer ? 'no-hide-descendants' : 'auto'}>
        <View style={wide ? { width: leftW, marginLeft: rail.left + pad, flex: 1 } : phoneMap ? { flex: 1 } : { flex: 1, paddingLeft: rail.left, paddingRight: rail.right }}>
          {headStays && !phoneMap ? <View style={{ paddingHorizontal: wide ? 0 : pad }}>{pageHead}</View> : null}
          {hinge && wide && tab === 'flights' ? (
            <BoardByTap />
          ) : null}
          {phoneMap ? (
            // the map is the page: no title over it, the tabs and the flights float on top (Oliver, 28 Dec 2026: "Any map should
            // be full screen. There shouldn't be any headers"). Built only here, and put away while a flight's own map lies over it
            <>
              <PhoneMapBox>{(w, h) => (layer ? null : mapWindow(w, h, 0, true, true))}</PhoneMapBox>
              {layer ? null : (
                <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + (IOS ? (sideCol ? 28 : 56) : 10), left: 12 + rail.left, right: 12 + rail.right, gap: 10 }}>
                  <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {IOS ? null : (
                      <Pressable onPress={() => { lightImpact(); if (router.canGoBack()) router.back(); else chooseTab('flights'); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Back')} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
                        <Ionicons name="chevron-back" size={24} color="#1B1A17" />
                      </Pressable>
                    )}
                    <View style={{ flex: 1 }}><PageTabs fit tabs={FLIGHT_TABS} value={tab} onChange={chooseTab} /></View>
                    <MapSizeButton onPress={openFull} style={{ width: 44, height: 44, borderRadius: 22 }} />
                  </View>
                  {everyRoute ? null : <View pointerEvents="box-none" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{pills()}</View>}
                </View>
              )}
              <View pointerEvents="box-none" style={{ position: 'absolute', left: rail.left, right: 0, bottom: insets.bottom + 24 + barH }}>
                {mine.length ? (
                  <RouteStrip
                    flights={[...live, ...past.slice(0, 12)]}
                    now={now}
                    value={everyRoute ? null : hero?.key ?? null}
                    year={mapYear ?? undefined}
                    count={mapYear ? mine.filter((f) => flightYear(f) === mapYear).length : mine.length}
                    onAll={() => setAllRoutes(true)}
                    onPick={pickFlight}
                    edge={12}
                  />
                ) : <View style={{ paddingHorizontal: pad }}>{addBar}</View>}
              </View>
            </>
          ) : (
            <ScrollView
              ref={pageScroll}
              key={tab}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: wide ? 0 : pad, paddingTop: 2, paddingBottom: insets.bottom + 96 + barH, width: '100%', maxWidth: wide || lap.on ? undefined : 760, alignSelf: 'center' }}
            >
              {lapCard ? (
                <View style={[s.panel, { backgroundColor: p.CARD, marginTop: 6 }]}>
                  <HeroCard onLive={(at) => toLive(pageScroll, at)} key={lapCard.key} f={lapCard} live={liveOf(lapCard)} onRemoved={flightChanged} width={leftW} now={now} noMap flat onShare={shareFlight} onClose={() => showCard(false)} />
                  <View style={{ height: 16 }} />
                </View>
              ) : (
                <>
                  {headStays ? null : pageHead}
                  {lap.on && tab === 'flights' ? <BoardByTap /> : null}
                  {parts}
                </>
              )}
            </ScrollView>
          )}
        </View>

        {wide && !WEB ? (
          <View style={{ position: 'absolute', left: mapX, top: mapTop, width: mapW, height: mapBoxH, ...floatBox, ...screenCorners('topRight', 'bottomRight'), backgroundColor: '#000' }}>
            {mapWindow(mapW, mapBoxH, mapX)}
            <View pointerEvents="box-none" style={[pillRow, { top: pillTop, right: 12 + rail.right }]}>{everyRoute ? null : pills(cardUp)}<MapSizeButton onPress={openFull} /></View>
            {over && hero && tab !== 'passport' && !(onList && bigLive && hero.key === big?.key) ? (
              // rests over the map's lower half and drags up from anywhere on it
              <Animated.View
                pointerEvents={cardOpen ? 'auto' : 'none'}
                style={[
                  s.panel,
                  { position: 'absolute', left: 12, right: 12 + rail.right, top: Animated.add(wideY, cardLift) as never, bottom: 12, backgroundColor: p.CARD, opacity: slide, transform: [{ translateY: Animated.add(slide.interpolate({ inputRange: [0, 1], outputRange: [mapBoxH, 0] }), drag) }, { translateX: cardShift }] },
                ]}
              >
                <View {...widePan.panHandlers} style={{ position: 'absolute', top: 0, alignSelf: 'center', zIndex: 5, paddingTop: 7, paddingBottom: 5, paddingHorizontal: 40 }}>
                  <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.3)' }} />
                </View>
                <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets ref={cardScroll} scrollEnabled={wideUp} showsVerticalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => (cardAtTop.current = e.nativeEvent.contentOffset.y <= 2)}>
                  <View {...widePan.panHandlers}>
                    <HeroCard onLive={(at) => { snapWide(true); toLive(cardScroll, at); }} key={hero.key} f={hero} live={liveOf(hero)} onRemoved={flightChanged} width={mapW - 24 - rail.right} now={now} noMap flat onShare={shareFlight} onClose={() => showCard(false)} />
                    <View style={{ height: 16 }} />
                  </View>
                </ScrollView>
              </Animated.View>
            ) : null}
          </View>
        ) : wide && tab !== 'passport' ? (
          <ScrollView keyboardShouldPersistTaps="handled" style={{ position: 'absolute', left: mapX, top: pageTop, bottom: 0, width: mapW }} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
            {hero ? <HeroCard key={hero.key} f={hero} live={liveOf(hero)} onRemoved={flightChanged} onShare={shareFlight} width={mapW} mapH={Math.max(260, Math.round(winH * 0.46))} now={now} /> : null}
          </ScrollView>
        ) : null}

      </View>
      </PageCovered.Provider>

      <LaptopTop lap={lap} bg="#000">
        {({ w, h }) => (
          <>
            {layer ? null : mapWindow(w, h, 0)}
            <View pointerEvents="box-none" style={pillRow}>{everyRoute ? null : pills(true)}<MapSizeButton onPress={openFull} /></View>
          </>
        )}
      </LaptopTop>

      {WEB ? null : <FlightWalk ready={onTop && !adds} card={!!hero && !hero.who && !hero.demo && tab === 'flights' && (wide || layer || (hero.key === big?.key && bigLive))} folds={!!hinge || folded} />}
      {layer && hero ? (
        <Reanimated.View entering={IOS ? FadeIn.duration(200) : undefined} exiting={IOS ? FadeOut.duration(180) : undefined} style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }]}>
          {phoneCard()}
        </Reanimated.View>
      ) : null}
      {inTab && IOS && !canBack && !(ownRail && layer) ? <RailShortcuts onDarkBackdrop={layer || phoneMap} /> : null}
      {/* iPhone: the system's own glass buttons. Back closes a flight you opened here; opened from a link, it goes back there */}
      {canBack && IOS ? (
        <Stack.Toolbar placement="left" tintColor="#FFFFFF">
          <Stack.Toolbar.Button tintColor="#FFFFFF" iconRenderingMode="template" icon="chevron.backward" accessibilityLabel={t('Back')} onPress={() => { lightImpact(); showCard(false); }} />
        </Stack.Toolbar>
      ) : null}
    </View>
  );
}

/** the phone's Map tab: tells the map how much room it has */
function PhoneMapBox({ children }: { children: (w: number, h: number) => React.ReactNode }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    <View
      onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width), h = Math.round(e.nativeEvent.layout.height); setBox((b) => (b.w === w && b.h === h ? b : { w, h })); }}
      style={{ flex: 1, backgroundColor: '#000' }}
    >
      {box.w && box.h ? children(box.w, box.h) : null}
    </View>
  );
}

function mk(p: Pal) {
  return StyleSheet.create({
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
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  bannerTitle: { fontSize: 19, fontWeight: '900', letterSpacing: -0.2 },
  bannerSub: { color: p.SUB, fontSize: 14.5, fontWeight: '600', marginTop: 1 },
  bannerBig: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },
  arcCode: { position: 'absolute', bottom: -4, color: p.SUB, fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },
  badge: { minWidth: 76, alignItems: 'center', backgroundColor: '#E8501A', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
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
  famGo: { marginTop: 18, backgroundColor: '#E8501A', borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
  famGoText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  chipOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  chipText: { color: p.SUB, fontSize: 14.5, fontWeight: '800' },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: p.TILE, alignItems: 'center', justifyContent: 'center' },
  title: { color: p.INK, fontSize: 25, fontWeight: '700', letterSpacing: -0.4 },
  hero: { backgroundColor: p.CARD, borderRadius: 26, overflow: 'hidden', ...photoBox },
  panel: { backgroundColor: p.BG, borderRadius: 30, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  rail: { position: "absolute", width: 46, paddingVertical: 6, gap: 4, borderRadius: 23, backgroundColor: "rgba(28,24,22,0.82)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.18)", alignItems: "center", shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  heroBody: { padding: 18 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flightNo: { color: p.INK, fontSize: 17, fontWeight: '900', letterSpacing: -0.3 },
  small: { color: p.SUB, fontSize: 13.5, fontWeight: '400' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13, fontWeight: '800' },
  code: { color: p.INK, fontSize: 32, fontWeight: '900', letterSpacing: -1.5 },
  city: { color: p.SUB, fontSize: 13.5, fontWeight: '700', marginTop: -2 },
  time: { color: p.INK, fontSize: 18, fontWeight: '800', marginTop: 6, fontVariant: ['tabular-nums'] },
  bar: { height: 4, borderRadius: 2, backgroundColor: p.LINE, marginTop: 16, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: p.LINE },
  countLabel: { color: p.SUB, fontSize: 13, fontWeight: '800', letterSpacing: 1.2 },
  flap: { backgroundColor: p.dark ? '#24201D' : '#FFFFFF', borderWidth: p.dark ? 0 : 1, borderColor: p.LINE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  flapSeam: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: p.dark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.08)' },
  cardClose: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: p.TILE },
  tile: { backgroundColor: p.TILE, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minWidth: '30%', flexGrow: 1 },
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
  emptyBtn: { marginTop: 6, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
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
