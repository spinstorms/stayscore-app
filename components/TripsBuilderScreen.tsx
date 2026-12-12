import { noteLocalChange, onSyncedMeta } from '../lib/sync';
import { countryFilter } from '../lib/countrySearch';
import { SyncShareModal } from './SyncShareModal';
import { SmoothShade } from './SmoothShade';
import { openExternalUrl } from '../lib/api';
import { buildFlightStatusUrl, checkStarlinkStatus } from '../lib/flights';
import { mapKitSafeArea } from './map/MapKitSafeProbe';
import { resyncWidgetsAndWatch, setMapBottomInset, saveStaySchedule, widgetCity, widgetLogoKey, startAndroidLiveFlightNotification, startTripLiveActivity, widgetImageKey } from '../lib/widgetSync';
import { fmtNum } from '../lib/format';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from './SafeImage';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, Modal, PanResponder, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { fmtRoadKm } from '../lib/units';
import { getBestMonths, getMonthShortName, isBestInMonth } from '../lib/insights';
import { useAdaptiveLayout, useAndroidBarSpace, useFoldablePosture, useRailInsets } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { SHOWCASE_TRIP_ID, useStayOdds, type TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import {
  addDaysIso,
  computeTripSchedule,
  convertFromUsd,
  convertToUsd,
  DEFAULT_USD_RATES,
  defaultStartDateForMonth,
  distanceKmBetween,
  exportTripItinerary,
  exportTripToCalendarIcs,
  fetchLiveStopRate,
  formatFullDateIso,
  formatTripMoney,
  getCachedLiveStopRate,
  getCurrencySymbol,
  baseHotelId,
  isRepeatStay,
  legPairKey,
  liveStopRateKey,
  orderedStopIds,
  REPEAT_STAY_SEP,
  loadTripFxRates,
  TRANSPORT_MODES,
  TRIP_CURRENCIES,
  type LiveStopRate,
  type TransportLeg,
  type TransportMode,
  type TripCurrencyCode,
  type TripPlanMeta,
} from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { BookingImportModal } from './BookingImportModal';
import { bookingComSearchUrl, datedBookingUrl, exactDatesKey, isOwnSiteUrl } from '../lib/dates';
import { LivePriceBreakdown } from './LivePriceBreakdown';
import { type Airport, airportByCode, airportsInText, homeAirportGuess, nearestAirport } from '../lib/airports';
import { PaidVsLive } from './PaidVsLive';
import { FlightWalletButton, WalletPassButton } from './WalletPassButton';
import { flightCanBePass } from '../lib/walletPass';
import FlightTimesStrip from './FlightTimesStrip';
import LegEditorSheet, { type LegEditorSeed } from './LegEditorSheet';
import SwipeToDelete from './SwipeToDelete';
import { directionsDeepLink } from '../lib/directions';
import { lookupFlightRoute, primeFlightRoutes } from '../lib/flightLookup';
import { flightDuration } from '../lib/bookingImport';
import { HOME_ZONES, homeZoneLabel, legTimes, legTimesLine, setHomeTimeZone, useHomeTimeZone } from '../lib/homeTime';
import { DateRangePicker } from './DateRangePicker';
import { FeatureTip } from './FeatureTip';
import { withShowcaseDemo } from '../lib/demoTrip';
import { DemoControls } from './DemoControls';
import { autoLiveEnabled } from '../lib/liveSettings';
import { AircraftBadge } from './AircraftBadge';
import { AirlineBadge } from './AirlineBadge';
import { aircraftName, aircraftShort, flightLogoKeys } from '../lib/aircraft';
import type { ImportedItem, ImportedLeg, ImportedStay } from '../lib/bookingImport';
import { onShareReceived, takeSharedPayload } from '../lib/bookingImportNative';
import { TripRouteMap } from './TripRouteMap';
import { TripShareCardModal } from './TripShareCardModal';
import { SharePlayTripBar } from './SharePlayTripBar';
import { TripRecapButton } from './TripRecap';
import { addTripToCalendar, calendarAvailable } from '../lib/tripCalendar';
import { askTripAlertsOnce, willAskTripAlerts } from '../lib/localNotifications';
import { dkTone } from '../lib/appearance';
import { privateRef, privateText, usePrivacyFold } from '../lib/privacyFold';
import { Private } from './Private';
import { TripBookView } from './TripBookView';

const TRIP_META_STORAGE_KEY = 'stayodds_trip_plan_meta_v2';
const TRIP_CURRENCY_STORAGE_KEY = 'stayodds_trip_currency_v1';
const LEGACY_NIGHTS_KEY = 'stayodds_trip_nights_v1';
const LEGACY_ORDER_KEY = 'stayodds_trip_order_v1';
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const STARTER_TRIPS: { name: string; month: number; subtitle: string; query: string }[] = [
  { name: 'Thailand Escape', month: 1, subtitle: 'Jan · Bangkok, Samui & Phuket', query: 'thailand' },
  { name: 'Maldives Luxury', month: 2, subtitle: 'Feb · Overwater villas', query: 'maldives' },
  { name: 'Japan Highlights', month: 10, subtitle: 'Oct · Kyoto & Tokyo', query: 'japan' },
];

type AllMetaMap = Record<string, TripPlanMeta>;

const EMPTY_META: TripPlanMeta = {
  nightsByHotel: {},
  rateByHotel: {},
  order: [],
  legsByPair: {},
};

/** "Chao Phraya River, Bangkok, Thailand" → "Bangkok": the town, for a leg's title */
function shortPlace(loc?: string | null): string {
  const parts = String(loc || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  return parts.length >= 3 ? parts[parts.length - 2] : parts[0];
}

/** Commands from the Trips toolbar (the side / top button on iPhone, iPad and Mac). */
export type TripsCommand = 'import' | 'trips' | 'share';
const tripsCommandListeners = new Set<(c: TripsCommand) => void>();

/** How far along a flight is right now (0–1), from its date and local departure/arrival times; undefined when not flying.
 * Local times are turned into UTC roughly from each airport's longitude (no network lookup). */
function flightProgress(leg: TransportLeg, fromLng: number, toLng: number, now: number): number | undefined {
  // exact when both airports' time zones are known; otherwise a rough guess from longitude
  const lt = legTimes(leg, 'UTC');
  let dep = lt.depart?.getTime();
  let arr = lt.arrive?.getTime();
  if (dep == null || arr == null) {
    if (!leg.date || !leg.departTime || !leg.arriveTime) return undefined;
    const [y, mo, d] = leg.date.split('-').map(Number);
    const hm = (t: string) => t.split(':').map(Number);
    const [dh, dm] = hm(leg.departTime);
    const [ah, am] = hm(leg.arriveTime);
    if ([y, mo, d, dh, dm, ah, am].some((n) => !Number.isFinite(n))) return undefined;
    dep = Date.UTC(y, mo - 1, d, dh, dm) - Math.round(fromLng / 15) * 3600000;
    arr = Date.UTC(y, mo - 1, d, ah, am) - Math.round(toLng / 15) * 3600000;
    while (arr <= dep) arr += 86400000;
  }
  if (arr - dep > 20 * 3600000) return undefined;
  if (now < dep || now > arr) return undefined;
  return (now - dep) / (arr - dep);
}

export function sendTripsCommand(c: TripsCommand) {
  tripsCommandListeners.forEach((l) => l(c));
}

export function TripsBuilderScreen({ embedded }: { embedded?: boolean } = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSplitScreen, width: winW, horizontalPadding } = useAdaptiveLayout();
  const railInsets = useRailInsets({ rail: !embedded });
  const barSpace = useAndroidBarSpace();
  const padL = (embedded ? 0 : railInsets.left) + horizontalPadding;
  const padR = (embedded ? 0 : railInsets.right) + horizontalPadding;
  const bottomPad = Math.max(insets.bottom + 64, barSpace + 24);
  const twoCol = isSplitScreen || winW >= 640;
  const { isDark } = useThemeColors();

  const {
    hotels,
    shortlist,
    tripCollections,
    createTripCollection,
    renameTripCollection,
    showExampleTrip,
    deleteTripCollection,
    setTripCollectionMonth,
    toggleHotelInCollection,
    setCollectionHotelIds,
    setCompareA,
    setCompareB,
    setCompareC,
  } = useStayOdds();

  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    () => (tripCollections.find((c) => c.hotelIds.length > 0) ?? tripCollections[0])?.id ?? null
  );
  const [metaMap, setMetaMap] = useState<AllMetaMap>({});
  const [syncOpen, setSyncOpen] = useState(false);
  const [currency, setCurrency] = useState<TripCurrencyCode>('GBP');
  const [fxRates, setFxRates] = useState<Record<TripCurrencyCode, number>>(DEFAULT_USD_RATES);
  const [fxReady, setFxReady] = useState(false);

  // privacy fold: prices and booking refs masked while a foldable is partly closed (lib/privacyFold.ts)
  const { hidden: privHidden } = usePrivacyFold();
  const fmtMoney = (usd: number) => privateText(formatTripMoney(usd, currency, fxRates), privHidden);
  const curSymbol = getCurrencySymbol(currency);

  const selectCurrency = (next: TripCurrencyCode) => {
    lightImpact();
    setCurrency(next);
    AsyncStorage.setItem(TRIP_CURRENCY_STORAGE_KEY, next).catch(() => {});
  };

  // Create trip modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTripName, setNewTripName] = useState('');
  const [newTripMonth, setNewTripMonth] = useState<number | undefined>(undefined);

  // Hotel picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  // Share image modal
  const [shareCardOpen, setShareCardOpen] = useState(false);

  // Compact dropdown modals (Currency, Month, Export/More)
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  // the trip switcher keeps its open state in SwitcherHost, so opening it doesn't redraw the whole planner first
  const switcherRef = useRef<SwitcherHandle>(null);
  const setSwitcherOpen = useCallback((v: boolean) => (v ? switcherRef.current?.open() : switcherRef.current?.close()), []);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  useEffect(() => {
    const l = (c: TripsCommand) => {
      if (c === 'import') setImportOpen(true);
      else if (c === 'share') setSyncOpen(true);
      else {
        setRenaming(null);
        setSwitcherOpen(true);
      }
    };
    tripsCommandListeners.add(l);
    return () => {
      tripsCommandListeners.delete(l);
    };
  }, []);

  // Transport leg modal
  const [legEditor, setLegEditor] = useState<{
    from: Hotel;
    to: Hotel;
    mode: TransportMode;
    carrier: string;
    duration: string;
    cost: string;
    notes: string;
    date: string;
    departTime: string;
    fromCode: string;
    toCode: string;
    /** which leg is edited: between two stops (default), getting there, or going home */
    slot?: 'pair' | 'arrival' | 'departure';
    base?: TransportLeg;
  } | null>(null);

  // Booking import sheet (paste / screenshot / calendar / share sheet)
  const [importOpen, setImportOpen] = useState(false);
  const [importInitial, setImportInitial] = useState<{ text: string; label?: string } | null>(null);

  // Nightly rate editor modal
  const [rateEditor, setRateEditor] = useState<{ hotel: Hotel; rate: string } | null>(null);

  // Toast banner
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };
  // the saved nights and order have been read: until then each stop would count as 3 nights (final test 12 Dec,
  // iPhone 17: "15 nights" while pricing, then "16 nights")
  const [metaReady, setMetaReady] = useState(false);
  // bumped to aim the trip map at the whole trip again (trip chip tapped, theme changed)
  const [refitToken, setRefitToken] = useState(0);
  // swipe-to-delete leaves a few seconds to undo
  const [undo, setUndo] = useState<{ label: string; run: () => void } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offerUndo = (label: string, run: () => void) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ label, run });
    undoTimer.current = setTimeout(() => setUndo(null), 10000);
  };

  useEffect(() => {
    loadTripFxRates().then(setFxRates).catch(() => {}).finally(() => setFxReady(true));
    AsyncStorage.getItem(TRIP_CURRENCY_STORAGE_KEY)
      .then((saved) => {
        if (saved && TRIP_CURRENCIES.some((c) => c.code === saved)) {
          setCurrency(saved as TripCurrencyCode);
        }
      })
      .catch(() => {});
    Promise.all([
      AsyncStorage.getItem(TRIP_META_STORAGE_KEY),
      AsyncStorage.getItem(LEGACY_NIGHTS_KEY),
      AsyncStorage.getItem(LEGACY_ORDER_KEY),
    ])
      .then(([rawMeta, rawNights, rawOrder]) => {
        // the example trip gets example flights once (never over anything the person changed)
        const applyDemo = (m: AllMetaMap) => {
          const withDemo = withShowcaseDemo(m);
          setMetaReady(true);
          if (!withDemo) {
            setMetaMap(m);
            return;
          }
          setMetaMap(withDemo);
          AsyncStorage.setItem(TRIP_META_STORAGE_KEY, JSON.stringify(withDemo))
            .then(() => resyncWidgetsAndWatch())
            .catch(() => {});
        };
        if (rawMeta) {
          const parsed = JSON.parse(rawMeta);
          if (parsed && typeof parsed === 'object') {
            applyDemo(parsed);
            return;
          }
        }
        // Migrate v1 nights & order seamlessly if present
        const migrated: AllMetaMap = {};
        const nightsObj = rawNights ? JSON.parse(rawNights) : {};
        const orderObj = rawOrder ? JSON.parse(rawOrder) : {};
        const ids = new Set([...Object.keys(nightsObj || {}), ...Object.keys(orderObj || {})]);
        for (const id of ids) {
          migrated[id] = {
            nightsByHotel: nightsObj?.[id] || {},
            rateByHotel: {},
            order: Array.isArray(orderObj?.[id]) ? orderObj[id] : [],
            legsByPair: {},
          };
        }
        applyDemo(migrated);
      })
      .catch(() => setMetaReady(true));
  }, []);

  const persistMeta = (updater: (prev: AllMetaMap) => AllMetaMap) => {
    setMetaMap((prev) => {
      const next = updater(prev);
      AsyncStorage.setItem(TRIP_META_STORAGE_KEY, JSON.stringify(next))
        .then(() => {
          resyncWidgetsAndWatch();
          noteLocalChange();
        })
        .catch(() => {});
      return next;
    });
  };

  // plans edited on another device or by a trip partner
  useEffect(
    () =>
      onSyncedMeta(() => {
        AsyncStorage.getItem(TRIP_META_STORAGE_KEY)
          .then((raw) => {
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed && typeof parsed === 'object') setMetaMap(parsed);
            resyncWidgetsAndWatch();
          })
          .catch(() => {});
      }),
    []
  );

  const updateActiveMeta = (tripId: string, patch: (cur: TripPlanMeta) => TripPlanMeta) => {
    persistMeta((prev) => ({
      ...prev,
      [tripId]: patch(prev[tripId] || { ...EMPTY_META }),
    }));
  };

  // Home's trip cards open the Trip Planner on that trip
  const linkParams = useLocalSearchParams<{ trip?: string }>();
  useEffect(() => {
    const want = typeof linkParams.trip === 'string' ? linkParams.trip : '';
    if (want && tripCollections.some((c) => c.id === want)) {
      userPickedTripRef.current = true;
      setSelectedTripId(want);
    }
  }, [linkParams.trip, tripCollections]);

  // Trips in date order: the next one coming up first, then trips with no dates, then past trips (most recent first);
  // the example trip always last
  const sortedTrips = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    // a trip with no start date set still has a date when its flight or a booking does (Iceland: only BA800 on 11 Dec
    // was dated, so it sorted after Japan in Oct 2027; Oliver 10 Dec)
    const startOf = (c: TripCollection) => {
      const m = metaMap[c.id];
      if (!m) return '';
      if (m.startDate) return m.startDate;
      const booked = Object.values(m.bookedCheckIn || {}).filter(Boolean).sort()[0];
      const flown = m.arrivalLeg?.date && /^\d{4}-\d{2}-\d{2}$/.test(m.arrivalLeg.date) ? m.arrivalLeg.date : '';
      return [booked, flown].filter(Boolean).sort()[0] || '';
    };
    const endOf = (c: TripCollection) => {
      const m = metaMap[c.id];
      const st = startOf(c);
      if (!m || !st) return '';
      const nights = (m.order?.length ? m.order : c.hotelIds).reduce((n, id) => n + (m.nightsByHotel?.[id] ?? 3), 0);
      return addDaysIso(st, nights);
    };
    const rank = (c: TripCollection) => {
      if (c.id === SHOWCASE_TRIP_ID) return 3;
      const st = startOf(c);
      if (!st) return 1;
      return endOf(c) >= todayIso ? 0 : 2;
    };
    return [...tripCollections].sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 0) return startOf(a).localeCompare(startOf(b));
      if (ra === 2) return startOf(b).localeCompare(startOf(a));
      return 0;
    });
  }, [tripCollections, metaMap]);
  const userPickedTripRef = useRef(false);
  // home time: flight arrivals also show the time back home (e.g. lands 17:00 Singapore · 09:00 UK)
  const homeZone = useHomeTimeZone();
  const [zonePickerOpen, setZonePickerOpen] = useState(false);

  useEffect(() => {
    if (!tripCollections.length) {
      if (selectedTripId !== null) setSelectedTripId(null);
      return;
    }
    const soonest = sortedTrips.find((c) => c.hotelIds.length > 0) ?? sortedTrips[0];
    if (!selectedTripId || !tripCollections.some((c) => c.id === selectedTripId)) {
      setSelectedTripId(soonest.id);
    } else if (!userPickedTripRef.current && soonest && soonest.id !== selectedTripId) {
      // dates load after the first render: open on the trip coming up next unless you've picked one
      setSelectedTripId(soonest.id);
    }
  }, [tripCollections, selectedTripId, sortedTrips]);

  const hotelById = useMemo(() => {
    const m = new Map<string, Hotel>();
    for (const h of hotels) m.set(h.id, h);
    return m;
  }, [hotels]);

  const activeTrip: TripCollection | null = useMemo(
    () => tripCollections.find((c) => c.id === selectedTripId) ?? tripCollections[0] ?? null,
    [tripCollections, selectedTripId]
  );

  const activeMeta: TripPlanMeta = useMemo(
    () => (activeTrip ? metaMap[activeTrip.id] || EMPTY_META : EMPTY_META),
    [activeTrip, metaMap]
  );

  const startDateIso = useMemo(
    () =>
      activeMeta.startDate ||
      (activeMeta.arrivalLeg?.date && /^\d{4}-\d{2}-\d{2}$/.test(activeMeta.arrivalLeg.date) ? activeMeta.arrivalLeg.date : '') ||
      defaultStartDateForMonth(activeTrip?.targetMonth),
    [activeMeta.startDate, activeMeta.arrivalLeg?.date, activeTrip?.targetMonth]
  );

  const orderedStopHotels: Hotel[] = useMemo(() => {
    if (!activeTrip) return [];
    // repeat stays (same hotel again later in the trip) get their own stop id, `<hotelId>~r<n>`
    return orderedStopIds(activeTrip.hotelIds, activeMeta.order)
      .map((id) => {
        const h = hotelById.get(baseHotelId(id));
        return h ? (id === h.id ? h : { ...h, id }) : null;
      })
      .filter((h): h is Hotel => Boolean(h));
  }, [activeTrip, activeMeta.order, hotelById]);

  // the stored hotel list follows the trip's own stop order, so Home's trip card, the widgets and the watch read the
  // stops in the same order as here (final check 12 Dec, z-iphone-02: an Undo had put the St. Regis first there)
  useEffect(() => {
    if (!metaReady || !activeTrip || !activeMeta.order?.length) return;
    const ids = activeTrip.hotelIds;
    const want: string[] = [];
    for (const id of orderedStopIds(ids, activeMeta.order)) {
      const b = baseHotelId(id);
      if (ids.includes(b) && !want.includes(b)) want.push(b);
    }
    for (const id of ids) if (!want.includes(id)) want.push(id);
    if (want.length === ids.length && want.some((id, i) => id !== ids[i])) setCollectionHotelIds(activeTrip.id, want);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metaReady, activeTrip?.id, activeTrip?.hotelIds.join('|'), activeMeta.order?.join('|')]);

  // ticks once a minute while one of this trip's flights is in the air (or about to be), to move the plane on the map
  const [nowTick, setNowTick] = useState(() => Date.now());
  const flightToday = useMemo(() => {
    const legs = [activeMeta.arrivalLeg, activeMeta.departureLeg, ...Object.values(activeMeta.legsByPair || {})];
    const today = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const days = [iso(new Date(today.getTime() - 86400000)), iso(today)];
    return legs.some((l) => l && (l.mode === 'flight' || l.mode === 'seaplane') && l.date && days.includes(l.date));
  }, [activeMeta.arrivalLeg, activeMeta.departureLeg, activeMeta.legsByPair]);
  useEffect(() => {
    if (!flightToday) return;
    const t = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(t);
  }, [flightToday]);

  // Flights with known airports (e.g. LHR → KEF), plus the drive from the airport to the hotel, for the map
  const tripJourneys = useMemo(() => {
    const out: {
      id: string;
      kind: 'flight' | 'ground';
      from: { lat: number; lng: number; code?: string };
      to: { lat: number; lng: number; code?: string };
      progress?: number;
      estimated?: boolean;
      leg?: TransportLeg;
      editSlot?: { slot: 'arrival' | 'departure' } | { from: Hotel; to: Hotel };
    }[] = [];
    const geo = (h?: Hotel) =>
      h && typeof h.lat === 'number' && typeof h.lng === 'number' && Number.isFinite(h.lat) && Number.isFinite(h.lng)
        ? { lat: h.lat, lng: h.lng }
        : null;
    const ap = (code?: string) => {
      const a = airportByCode(code);
      return a ? { lat: a.lat, lng: a.lng, code: a.code } : null;
    };
    const pt = (a: Airport | null) => (a ? { lat: a.lat, lng: a.lng, code: a.code } : null);
    const near = (h?: Hotel) => {
      const g = geo(h);
      return g ? pt(nearestAirport(g.lat, g.lng)) : null;
    };
    // airports written on the leg (codes or names in the notes, e.g. "London Heathrow → Reykjavik")
    const fromText = (leg: TransportLeg) => airportsInText([leg.notes, leg.carrier].filter(Boolean).join(' '));
    const isAir = (leg?: TransportLeg) => leg?.mode === 'flight' || leg?.mode === 'seaplane';
    const stops = orderedStopHotels;
    if (!stops.length) return out;
    const arr = activeMeta.arrivalLeg;
    const dep = activeMeta.departureLeg;
    // home: where the flight out leaves from / the flight back lands, else a guess from the phone's region
    const arrText = arr ? fromText(arr) : [];
    const depText = dep ? fromText(dep) : [];
    const home =
      ap(arr?.fromCode) || ap(dep?.toCode) || (arrText.length >= 2 ? pt(arrText[0]) : null) ||
      (depText.length >= 2 ? pt(depText[depText.length - 1]) : null) || pt(homeAirportGuess());
    const addLeg = (id: string, leg: TransportLeg | undefined, before?: Hotel, after?: Hotel) => {
      if (!leg) return;
      const txt = fromText(leg);
      const kind: 'flight' | 'ground' = isAir(leg) ? 'flight' : 'ground';
      let from = ap(leg.fromCode) || (txt.length >= 2 ? pt(txt[0]) : null);
      let to = ap(leg.toCode) || (txt.length >= 2 ? pt(txt[txt.length - 1]) : null);
      if (kind === 'flight') {
        // fill gaps from the hotels either side (nearest airport) and from home for the flights out and back
        if (!from) from = before ? near(before) : id === 'arrive' ? home : null;
        if (!to) to = after ? near(after) : id === 'depart' ? home : null;
      }
      if (from && to && from.code !== to.code) {
        out.push({
          id: `${id}:air`,
          kind,
          from,
          to,
          progress: kind === 'flight' ? flightProgress(leg, from.lng, to.lng, nowTick) : undefined,
          leg: { ...leg, fromCode: leg.fromCode || from.code, toCode: leg.toCode || to.code },
          editSlot: id === 'arrive' ? { slot: 'arrival' } : id === 'depart' ? { slot: 'departure' } : before && after ? { from: before, to: after } : undefined,
        });
      }
      const b = geo(before);
      const a = geo(after);
      if (b && from) out.push({ id: `${id}:out`, kind: 'ground', from: b, to: from });
      if (a && to) out.push({ id: `${id}:in`, kind: 'ground', from: to, to: a });
    };
    addLeg('arrive', arr, undefined, stops[0]);
    for (let i = 0; i < stops.length - 1; i++) {
      addLeg(`leg${i}`, activeMeta.legsByPair[legPairKey(stops[i].id, stops[i + 1].id)], stops[i], stops[i + 1]);
    }
    addLeg('depart', dep, stops[stops.length - 1], undefined);
    // no flight entered yet for getting there / going home: show the likely route (home airport → nearest airport),
    // drawn fainter, when it's far enough away that you'd fly
    const far = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
      const r = Math.PI / 180;
      const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
      return 12742 * Math.asin(Math.sqrt(h)) > 400;
    };
    const firstAp = near(stops[0]);
    const lastAp = near(stops[stops.length - 1]);
    if (!arr && home && firstAp && home.code !== firstAp.code && far(home, firstAp)) {
      out.push({ id: 'arrive:est', kind: 'flight', from: home, to: firstAp, estimated: true });
    }
    if (!dep && home && lastAp && home.code !== lastAp.code && far(home, lastAp) && !(firstAp && lastAp.code === firstAp.code && !arr)) {
      out.push({ id: 'depart:est', kind: 'flight', from: lastAp, to: home, estimated: true });
    }
    return out;
  }, [orderedStopHotels, activeMeta.arrivalLeg, activeMeta.departureLeg, activeMeta.legsByPair, nowTick]);

  const hasGeoStops = useMemo(
    () =>
      orderedStopHotels.some(
        (h) =>
          typeof h.lat === 'number' &&
          typeof h.lng === 'number' &&
          Number.isFinite(h.lat) &&
          Number.isFinite(h.lng)
      ),
    [orderedStopHotels]
  );
  const hasTopMap = Boolean(!embedded && activeTrip && hasGeoStops);
  const { height: winH } = useWindowDimensions();
  // iPad and other big screens: the trip sheet is a side panel about half the width, the map stays visible beside it
  // a phone on its side (folded Duo in landscape): a side panel too, so the bottom sheet doesn't cover most of the
  // globe and squeeze the plates between it and the chips (final test 12 Dec, fin-duo-02)
  const landscapePhone = winW > winH && winH < 520 && winW >= 600 && !embedded;
  const sidePanelW = winW >= 900 ? Math.min(680, Math.max(560, Math.round(winW * 0.46))) : landscapePhone ? Math.round(Math.min(420, Math.max(320, winW * 0.48))) : null;
  const topMapHeight = Math.max(twoCol ? 360 : 335, insets.top + (twoCol ? 300 : 265));

  const { isTabletop, isBook, foldGap } = useFoldablePosture();
  // book posture (foldable held open like a book): the trip journal, one day across two pages (TripBookView).
  // "Full trip" on it goes back to this planner until the phone is folded again.
  const [bookOff, setBookOff] = useState(false);
  useEffect(() => {
    if (!isBook) setBookOff(false);
  }, [isBook]);
  // Half-folded (tent or laptop pose): just the map with score-only pins. One tap on the chip brings the details back.
  const [glanceOff, setGlanceOff] = useState(false);
  useEffect(() => {
    if (!isTabletop) setGlanceOff(false);
  }, [isTabletop]);
  const tripGlance = isTabletop && !glanceOff;

  // True floating swipeable sheet over full-screen interactive 3D map (peek / mid / full)
  // In Foldable Tabletop Mode (half-folded clamshell), lock the deck neatly below the horizontal hinge
  // so the upper screen becomes a pure unobstructed 3D Fly My Trip cinema.
  const peekH = 124;
  /** the open band of map kept between the top cards and the sheet when the planner opens */
  const MAP_BAND = 170;
  // bottom of the search bar + trip pills (measured), and whether the flight clock strip sits under them
  const [topStackBottom, setTopStackBottom] = useState(0);
  const [tripTitleW, setTripTitleW] = useState(0);
  const [clockRoom, setClockRoom] = useState(false);
  // a phone on its side: room under the side panel for Apple's Maps mark and Legal link, which must stay visible
  // a side panel on a big screen (iPad landscape) leaves a strip under it for Apple's Maps mark and Legal link: pulled
  // up tall, the panel covered them while the map beside it was still in view (QA 12 Dec, iPad 11 landscape)
  const sheetBottomGap = Math.max(insets.bottom, barSpace, 10, landscapePhone ? 62 : 0, sidePanelW && !landscapePhone && !embedded ? insets.bottom + 34 : 0);
  // the trip page's header and map are always dark: white status bar text while it's on screen, in light mode too
  // (Oliver 11 Dec, folded Duo: the clock was black on the dark header). On iPhone the root stack's "(tabs)" screen
  // decides the status bar (react-native-screens stops there: the native tab bar doesn't pass it on, and a
  // <StatusBar> from expo-status-bar only reaches modals), so set it on that screen while this page is focused.
  const navigation = useNavigation();
  useFocusEffect(
    useCallback(() => {
      if (embedded || process.env.EXPO_OS !== 'ios') return undefined;
      type Nav = { getParent?: () => Nav | undefined; setOptions?: (o: object) => void };
      // every screen from this one up to the root: which of them iOS asks depends on how the navigators nest (the
      // top one alone didn't reach it, Oliver 11 Dec, iPhone 17 Pro Max: clock still black on the globe)
      const chain: Nav[] = [];
      for (let p: Nav | undefined = navigation as unknown as Nav; p; p = p.getParent?.()) chain.push(p);
      // the book-posture journal is a cream page in light mode: dark status bar text there (final QA 12 Dec: white on cream)
      const style = isDark ? 'light' : isBook && !bookOff ? 'dark' : hasTopMap ? 'light' : 'dark';
      const set = (v: string) => {
        for (const n of chain) {
          try {
            n.setOptions?.({ statusBarStyle: v });
          } catch {
            // not a native stack screen
          }
        }
      };
      set(style);
      return () => set('auto');
    }, [navigation, hasTopMap, isDark, embedded, isBook, bookOff]),
  );
  const [screenFocused, setScreenFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, [])
  );
  const midH = isTabletop
    ? Math.max(240, Math.round(winH * 0.46) - Math.round(foldGap / 2))
    : clockRoom && topStackBottom
      ? // the sheet stops below the clock strip (about 66pt tall) leaving an open band of map (at least 170pt) for the
        // stops' logo pins, so nothing opens under a card; on short screens (the folded Duo) the sheet gives way
        Math.max(250, Math.min(Math.round(winH * (winW / winH >= 0.6 ? 0.64 : 0.54)), winH - sheetBottomGap - (topStackBottom + 6 + 66 + MAP_BAND)))
      : Math.max(250, Math.min(430, Math.round(winH * 0.48), topStackBottom ? winH - sheetBottomGap - (topStackBottom + MAP_BAND) : 430));
  // full: up to just under the toolbar (Import / More), counted from where the sheet really stands (above the tab bar);
  // it used to ignore that and rose under the toolbar (Oliver 11 Dec, iPhone 17 Pro Max)
  const [pageH, setPageH] = useState(0);
  // iPad's side panel stops under the search bar and trip pills (they were hidden under it, QA 12 Dec)
  const fullH = Math.max(
    // a phone on its side is under 420 pt tall: the floor pushed the side panel up over the trip pills
    landscapePhone ? 160 : 420,
    Math.round((pageH || winH) - sheetBottomGap - (sidePanelW && topStackBottom ? topStackBottom + 10 : Math.max(insets.top, 20) + 54)),
  );
  const [sheetSnap, setSheetSnap] = useState<'peek' | 'mid' | 'full'>('mid');
  // the side panel's height as it stands (peek, mid or full), for Apple's Legal mark above it
  const sidePanelInsetH = sheetSnap === 'peek' ? peekH : sheetSnap === 'full' ? fullH : Math.min(midH, fullH);
  // the folded Duo's stacked page (same test as duoStack further down, which needs it before then)
  const duoStackEarly = process.env.EXPO_OS === 'ios' && !twoCol && !sidePanelW && !embedded && (railInsets.right > 40 || railInsets.left > 40);
  // N39: Apple's Maps logo + Legal link sit 10 pt above the trip sheet's lowest resting height (native, next build).
  useFocusEffect(
    useCallback(() => {
      // the small embedded map (Home) has no sheet over it: Apple's logo stays at its own bottom edge
      // a side panel (iPad, a phone on its side) stands in the bottom-left corner, over where Apple's mark goes: it goes
      // just above the panel instead, in the open map (final check 12 Dec, iPad 11 landscape: no Maps logo or Legal)
      // the bottom sheet the same way: at its peek height only, Apple's mark sat under the sheet whenever it stood at mid
      // (iPad portrait, final check 12 Dec); at full there is no map to see, so the peek height stands
      const sheetNow = sidePanelW ? sidePanelInsetH : sheetSnap === 'mid' ? Math.min(midH, fullH) : peekH;
      // a phone on its side (folded Duo): the side panel runs nearly top to bottom, so lifting the mark over it put it
      // under the trip pills; it sits in the strip under the panel instead
      // a tall side panel (iPad landscape at full or mid): lifting the mark over it hit the 60% cap and left it under the
      // panel, so it sits in the strip under the panel instead, like a phone on its side
      // the folded Duo's stacked page: the map already has its own band between the header and the trip card, so a bottom
      // inset the height of the card squeezed the trip into a sliver at the band's top, plates under the search bar and
      // pills (Oliver's Duo 12 Dec 14:36)
      if (hasTopMap && duoStackEarly && !tripGlance) {
        setMapBottomInset(0);
        return;
      }
      if (hasTopMap && sidePanelW && !tripGlance && (winH < 520 || sheetNow > Math.round(winH * 0.6) - sheetBottomGap - 10)) {
        setMapBottomInset(0);
        return;
      }
      // MapKit adds this to its own safe area, which already holds the tab bar and home indicator (sheetBottomGap): adding
      // the gap again lifted Apple's mark ~85 pt above the sheet, and Fly My Trip with it, up against the flight bar
      // (QA 12 Dec, iPhone 17). Only the sheet itself, and any gap beyond the map's own safe area, count.
      const mkBottom = Platform.OS === 'ios' ? (mapKitSafeArea()?.bottom ?? insets.bottom) : 0;
      const gap = Math.max(0, sheetBottomGap - mkBottom);
      setMapBottomInset(!hasTopMap || tripGlance ? (hasTopMap ? peekH + gap + 10 : 0) : Math.min(sheetNow, Math.round(winH * 0.6)) + gap + 10);
    }, [hasTopMap, peekH, sheetBottomGap, sidePanelW, tripGlance, sidePanelInsetH, winH, sheetSnap, midH, fullH, insets.bottom, duoStackEarly])
  );
  const sheetHeightAnim = useRef(new Animated.Value(midH)).current;
  const sheetHeightValRef = useRef(midH);
  const dragStartRef = useRef(midH);

  useEffect(() => {
    if (isTabletop && sheetSnap === 'full') {
      setSheetSnap('mid');
    }
  }, [isTabletop, sheetSnap]);

  useEffect(() => {
    // never taller than full (on iPad's side panel that keeps it under the search bar and trip pills)
    const target = sheetSnap === 'peek' ? peekH : sheetSnap === 'full' ? fullH : Math.min(midH, fullH);
    sheetHeightValRef.current = target;
    Animated.spring(sheetHeightAnim, {
      toValue: target,
      useNativeDriver: false,
      damping: 22,
      stiffness: 220,
    }).start();
  }, [sheetSnap, peekH, midH, fullH, sheetHeightAnim]);

  const snapToHeight = useCallback(
    (h: number) => {
      const dPeek = Math.abs(h - peekH);
      const dMid = Math.abs(h - midH);
      const dFull = Math.abs(h - fullH);
      const next: 'peek' | 'mid' | 'full' =
        dPeek <= dMid && dPeek <= dFull ? 'peek' : dFull <= dMid ? 'full' : 'mid';
      setSheetSnap(next);
      const target = next === 'peek' ? peekH : next === 'full' ? fullH : midH;
      sheetHeightValRef.current = target;
      Animated.spring(sheetHeightAnim, {
        toValue: target,
        useNativeDriver: false,
        damping: 22,
        stiffness: 220,
      }).start();
    },
    [peekH, midH, fullH, sheetHeightAnim]
  );

  const sheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => {
          dragStartRef.current = sheetHeightValRef.current;
        },
        onPanResponderMove: (_, g) => {
          const next = Math.max(peekH - 18, Math.min(fullH + 18, dragStartRef.current - g.dy));
          sheetHeightValRef.current = next;
          sheetHeightAnim.setValue(next);
        },
        onPanResponderRelease: (_, g) => {
          // a quick flick moves one stop in its direction however short it was (iPad QA: a quick swipe didn't collapse)
          if (Math.abs(g.vy) > 0.45) {
            const order = [peekH, midH, fullH];
            const start = dragStartRef.current;
            const at = order.reduce((bi, h, i) => (Math.abs(h - start) < Math.abs(order[bi] - start) ? i : bi), 0);
            const to = Math.max(0, Math.min(2, at + (g.vy > 0 ? -1 : 1)));
            snapToHeight(order[to]);
            return;
          }
          const projected = dragStartRef.current - g.dy - g.vy * 140;
          snapToHeight(projected);
        },
      }),
    [peekH, midH, fullH, sheetHeightAnim, snapToHeight]
  );

  const cycleSheetSnap = () => {
    lightImpact();
    setSheetSnap((cur) => (cur === 'peek' ? 'mid' : cur === 'mid' ? 'full' : 'peek'));
  };

  // Inline search right on the Trip Map so users can find hotels on the map & add them directly (supports price filter e.g. "Bangkok £150")
  const [mapSearch, setMapSearch] = useState('');
  const [mapSearchW, setMapSearchW] = useState(0);
  const [mapFocusHotel, setMapFocusHotel] = useState<Hotel | null>(null);
  const parsedMapQuery = useMemo(() => {
    const raw = mapSearch.trim();
    const priceMatch = raw.match(/(?:under|max|<=|<|below)?\s*([£$€])?\s*(\d{2,4})(?:\s*(gbp|usd|eur|£|\$|€))?/i);
    let maxNightlyUsd: number | null = null;
    let priceLabel: string | null = null;
    let textQuery = raw;
    if (priceMatch && (priceMatch[1] || priceMatch[3] || /under|max|<=|<|below/i.test(priceMatch[0]))) {
      const amount = Number(priceMatch[2]);
      const sym = (priceMatch[1] || priceMatch[3] || '$').toLowerCase();
      const usdMult = sym === '£' || sym === 'gbp' ? 1.27 : sym === '€' || sym === 'eur' ? 1.09 : 1;
      maxNightlyUsd = Math.round(amount * usdMult);
      const dispSym = sym === '£' || sym === 'gbp' ? '£' : sym === '€' || sym === 'eur' ? '€' : '$';
      priceLabel = `≤ ${dispSym}${amount}/night`;
      textQuery = raw.replace(priceMatch[0], '').replace(/\s+/g, ' ').trim();
    }
    return { textQuery: textQuery.toLowerCase(), maxNightlyUsd, priceLabel };
  }, [mapSearch]);

  const mapSearchResults: Hotel[] = useMemo(() => {
    const { textQuery, maxNightlyUsd } = parsedMapQuery;
    if (textQuery.length < 2 && maxNightlyUsd == null) return [];
    const cf = countryFilter(textQuery, hotels);
    return hotels
      .filter((h) => {
        if (!cf.keep(h)) return false;
        if (textQuery.length >= 2) {
          const hay = `${h.name} ${h.location} ${h.country} ${h.region || ''} ${h.brand || ''}`.toLowerCase();
          const tokens = cf.rest.toLowerCase().split(/\s+/).filter(Boolean);
          if (!tokens.every((tok) => hay.includes(tok))) return false;
        }
        if (maxNightlyUsd != null) {
          // Estimate nightly USD from priceRange (e.g. "£120–£180/night") or priceBand
          const pr = String((h as unknown as { priceRange?: string }).priceRange || '');
          const nums = pr.match(/\d{2,4}/g)?.map(Number) || [];
          let estUsd: number | null = null;
          if (nums.length) {
            const mult = pr.includes('£') ? 1.27 : pr.includes('€') ? 1.09 : 1;
            estUsd = Math.round(nums[0] * mult);
          } else if (typeof (h as unknown as { nightlyUsd?: number }).nightlyUsd === 'number') {
            estUsd = (h as unknown as { nightlyUsd: number }).nightlyUsd;
          }
          if (estUsd != null && estUsd > maxNightlyUsd * 1.15) return false;
        }
        return true;
      })
      .sort((a, b) => (computeStayOdds(b).greatStayOdds ?? 0) - (computeStayOdds(a).greatStayOdds ?? 0))
      .slice(0, 14);
  }, [parsedMapQuery, hotels]);

  const [liveRates, setLiveRates] = useState<Record<string, LiveStopRate | null>>({});
  const [fetchingLive, setFetchingLive] = useState(false);
  const liveFetchSeqRef = useRef(0);

  const schedule = useMemo(
    () =>
      computeTripSchedule(
        startDateIso,
        orderedStopHotels,
        activeMeta.nightsByHotel,
        activeMeta.rateByHotel,
        liveRates,
        currency,
        fxRates
      ),
    [startDateIso, orderedStopHotels, activeMeta.nightsByHotel, activeMeta.rateByHotel, liveRates, currency, fxRates]
  );

  // the flight / transfer from each stop to the next, for the book-mode journal
  const legsBetween = useMemo(
    () => orderedStopHotels.slice(0, -1).map((h, i) => activeMeta.legsByPair[legPairKey(h.id, orderedStopHotels[i + 1].id)]),
    [orderedStopHotels, activeMeta.legsByPair]
  );
  const bookJournal = isBook && !bookOff && !embedded && Boolean(activeTrip) && schedule.length > 0;

  // N10c: remember this trip's stays so the app can show "Night 1 of 3" on the Lock Screen while you're there
  useEffect(() => {
    if (!activeTrip || !schedule.length) return;
    void saveStaySchedule(
      activeTrip.id,
      activeTrip.name,
      schedule.map((s) => ({
        hotelId: s.hotel.id,
        name: s.hotel.name,
        location: [widgetCity(s.hotel.location, s.hotel.country), s.hotel.country].filter(Boolean).join(', '),
        odds: computeStayOdds(s.hotel).greatStayOdds,
        checkIn: s.checkIn,
        checkOut: s.checkOut,
        nights: s.nights,
        lat: s.hotel.lat,
        lng: s.hotel.lng,
      }))
    );
  }, [activeTrip?.id, activeTrip?.name, schedule]);

  const scheduleLiveSig = useMemo(
    () =>
      schedule
        .map((s) => `${s.hotel.nuiteeHotelId || ''}:${s.checkIn}:${s.checkOut}`)
        .join('|') + `|${currency}`,
    [schedule, currency]
  );

  const hasLiveCapable = useMemo(
    () => schedule.some((s) => Boolean(s.hotel.nuiteeHotelId)),
    [schedule]
  );

  const fetchLiveRatesForTrip = useCallback(
    async (force = false) => {
      const targets = schedule.filter((s) => Boolean(s.hotel.nuiteeHotelId));
      if (!targets.length) return;

      // Seed any already-cached live rates immediately
      if (!force) {
        const cachedPatch: Record<string, LiveStopRate | null> = {};
        let anyCached = false;
        for (const s of targets) {
          const nid = s.hotel.nuiteeHotelId!;
          const cached = getCachedLiveStopRate(nid, s.checkIn, s.checkOut, currency);
          if (cached !== undefined) {
            cachedPatch[liveStopRateKey(nid, s.checkIn, s.checkOut, currency)] = cached;
            anyCached = true;
          }
        }
        if (anyCached) {
          setLiveRates((prev) => ({ ...prev, ...cachedPatch }));
        }
      }

      const toFetch = targets.filter((s) => {
        const nid = s.hotel.nuiteeHotelId!;
        return force || getCachedLiveStopRate(nid, s.checkIn, s.checkOut, currency) === undefined;
      });
      if (!toFetch.length) {
        setFetchingLive(false);
        return;
      }

      const seq = ++liveFetchSeqRef.current;
      setFetchingLive(true);

      const queue = [...toFetch];
      const results: Record<string, LiveStopRate | null> = {};
      const worker = async () => {
        while (queue.length && liveFetchSeqRef.current === seq) {
          const s = queue.shift()!;
          const nid = s.hotel.nuiteeHotelId!;
          const k = liveStopRateKey(nid, s.checkIn, s.checkOut, currency);
          const rate = await fetchLiveStopRate(nid, s.checkIn, s.checkOut, currency, 2, force);
          results[k] = rate;
        }
      };

      await Promise.all([worker(), worker(), worker()]);
      if (liveFetchSeqRef.current === seq) {
        setLiveRates((prev) => ({ ...prev, ...results }));
        setFetchingLive(false);
        if (force) {
          const found = Object.values(results).filter(Boolean).length;
          showToast(found > 0 ? `Updated live prices for ${found} hotel${found === 1 ? '' : 's'}` : 'No live rooms returned for those dates');
        }
      }
    },
    [schedule, currency]
  );

  // which trip's first round of live prices has finished (found or not), so the total can wait for it
  const [liveRoundSig, setLiveRoundSig] = useState<string | null>(null);
  useEffect(() => {
    if (!activeTrip || !hasLiveCapable) return;
    let alive = true;
    const sig = `${activeTrip.id}|${scheduleLiveSig}`;
    Promise.resolve(fetchLiveRatesForTrip(false))
      .catch(() => undefined)
      .finally(() => alive && setLiveRoundSig(sig));
    return () => {
      alive = false;
      liveFetchSeqRef.current += 1;
      // the round it cancels never reaches its own "done": the spinner kept turning for good after a stop was removed
      // and put back (final check 12 Dec, z-iphone-03: "Checking live prices" for 15 minutes beside £8,566 est.)
      setFetchingLive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrip?.id, scheduleLiveSig]);
  // and never longer than 20 s, whatever happens to the lookups
  useEffect(() => {
    if (!fetchingLive) return;
    const id = setTimeout(() => setFetchingLive(false), 20000);
    return () => clearTimeout(id);
  }, [fetchingLive]);

  // the trip already has its dates; when the live check came back empty for every stop, say so (not "Add dates")
  const liveTriedNone = useMemo(
    () =>
      !fetchingLive &&
      schedule.some((s) => s.hotel.nuiteeHotelId) &&
      schedule.filter((s) => s.hotel.nuiteeHotelId).every((s) => liveRates[liveStopRateKey(s.hotel.nuiteeHotelId!, s.checkIn, s.checkOut, currency)] === null),
    [schedule, liveRates, currency, fetchingLive]
  );
  const totalNights = useMemo(() => schedule.reduce((s, x) => s + x.nights, 0), [schedule]);

  const fmtLocalRaw = (amt: number) => `${curSymbol}${fmtNum(Math.round(amt))}`;
  const fmtLocal = (amt: number) => privateText(fmtLocalRaw(amt), privHidden);

  const {
    hotelSubtotal,
    transportSubtotal,
    estimatedTotal,
    hotelSubtotalLocal,
    transportSubtotalLocal,
    estimatedTotalLocal: totalNowLocal,
    liveCount: liveNow,
  } = useMemo(() => {
    let hSum = 0;
    let hSumLocal = 0;
    let hasHotelCost = false;
    let liveStops = 0;
    for (const s of schedule) {
      if (s.isLive && s.liveRate) {
        liveStops += 1;
        hSumLocal += s.liveRate.total;
        if (s.stopCost != null) hSum += s.stopCost;
        hasHotelCost = true;
      } else if (s.stopCost != null) {
        hSum += s.stopCost;
        hSumLocal += convertFromUsd(s.stopCost, currency, fxRates);
        hasHotelCost = true;
      }
    }
    let tSum = 0;
    let tSumLocal = 0;
    for (let i = 0; i < schedule.length - 1; i++) {
      const leg = activeMeta.legsByPair[legPairKey(schedule[i].hotel.id, schedule[i + 1].hotel.id)];
      if (leg?.cost && leg.cost > 0) {
        tSum += leg.cost;
        tSumLocal += convertFromUsd(leg.cost, currency, fxRates);
      }
    }
    const tot = hasHotelCost || tSum > 0 ? hSum + tSum : null;
    const totLocal = hasHotelCost || tSumLocal > 0 ? hSumLocal + tSumLocal : null;
    return {
      hotelSubtotal: hSum,
      transportSubtotal: tSum,
      estimatedTotal: tot,
      hotelSubtotalLocal: hSumLocal,
      transportSubtotalLocal: tSumLocal,
      estimatedTotalLocal: totLocal,
      liveCount: liveStops,
    };
  }, [schedule, activeMeta.legsByPair, currency, fxRates]);
  // the total holds still while the exchange rates and a round of live prices come in, then moves once (final QA
  // 12 Dec: it jumped £8,566, £7,978, £10,100 as each hotel's price landed). A new trip or currency starts afresh.
  const totalKey = `${activeTrip?.id ?? ''}|${currency}|${schedule.length}`;
  const heldTotal = useRef<{ key: string; total: number | null; live: number; settled: boolean } | null>(null);
  // a slow price or FX lookup never leaves the total waiting for ever
  const [totalWaitOver, setTotalWaitOver] = useState<string | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setTotalWaitOver(totalKey), 15000);
    return () => clearTimeout(id);
  }, [totalKey]);
  const liveRoundDone = metaReady && (!hasLiveCapable || liveRoundSig === `${activeTrip?.id}|${scheduleLiveSig}`);
  const totalSettled = (fxReady && !fetchingLive && liveRoundDone) || totalWaitOver === totalKey;
  {
    const h = heldTotal.current;
    if (!h || h.key !== totalKey) heldTotal.current = { key: totalKey, total: totalNowLocal, live: liveNow, settled: totalSettled };
    else if (totalSettled || !h.settled || h.total == null) {
      if (h.total !== totalNowLocal || h.live !== liveNow || h.settled !== (h.settled || totalSettled)) {
        heldTotal.current = { key: totalKey, total: totalNowLocal, live: liveNow, settled: h.settled || totalSettled };
      }
    }
  }
  // retest 12 Dec: £8,058 est. then £11,321 est. two seconds later, and the title rewrapped. No figure until the
  // first round of prices and exchange rates is in; a quiet "Pricing…" holds its place meanwhile
  const totalPending = !heldTotal.current!.settled;
  const estimatedTotalLocal = totalPending ? null : heldTotal.current!.total;
  const liveCount = totalPending ? 0 : heldTotal.current!.live;
  const allLive = liveCount > 0 && liveCount >= schedule.length;
  // "£2,093 live" only when every stop has a live price; otherwise it's an estimate, with how many are live
  const totalNote = allLive ? t('live') : liveCount > 0 ? t('est. · {n} of {m} live', { n: liveCount, m: schedule.length }) : t('est.');

  const avgOdds = useMemo(() => {
    const vals = orderedStopHotels
      .map((h) => computeStayOdds(h).greatStayOdds)
      .filter((v): v is number => typeof v === 'number');
    if (!vals.length) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [orderedStopHotels]);

  const pickerResults: Hotel[] = useMemo(() => {
    if (!pickerOpen) return [];
    const cf = countryFilter(pickerSearch, hotels);
    const q = pickerSearch.trim().toLowerCase();
    // punctuation and accents as spaces and plain letters, like the hotel names below ("St. Regis Bali" found nothing
    // while "Regis Bali" did, final test 12 Dec)
    const plain = (x: string) => x.toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const rest = plain(cf.rest);
    const list = q
      ? hotels.filter((h) => {
          // a country shows that country only (Oliver 10 Dec)
          if (!cf.keep(h)) return false;
          if (!rest) return true;
          const hay = plain(`${h.name} ${h.location} ${h.country} ${h.region || ''} ${h.brand || ''}`);
          // from the start of a word: "bali" must not find "Jabali"
          return ` ${hay}`.includes(` ${rest}`);
        })
      : (() => {
          // the trip's own places first (Oliver 10 Dec: "Add to Iceland" opened on Bali, the Maldives and Costa Rica).
          // Countries come from the stops already in the trip and from the trip's name ("Iceland", "Japan Highlights").
          const norm = (x?: string | null) => (x || '').trim().toLowerCase();
          const tripHotels = (activeTrip?.hotelIds || []).map((id) => hotels.find((h) => h.id === baseHotelId(id))).filter(Boolean) as Hotel[];
          const countries = new Set(tripHotels.map((h) => norm(h.country)).filter(Boolean));
          const regions = new Set(tripHotels.map((h) => norm(h.region)).filter(Boolean));
          const name = ` ${norm(activeTrip?.name).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
          for (const h of hotels) {
            const c = norm(h.country);
            if (c && !countries.has(c) && name.includes(` ${c} `)) countries.add(c);
          }
          const tier = (h: Hotel) => (countries.has(norm(h.country)) ? 0 : regions.has(norm(h.region)) ? 1 : 2);
          const odds = (h: Hotel) => computeStayOdds(h).greatStayOdds ?? 0;
          return [...hotels].sort((a, b) => tier(a) - tier(b) || odds(b) - odds(a));
        })();
    return list.slice(0, 60);
  }, [pickerOpen, pickerSearch, hotels, activeTrip?.hotelIds, activeTrip?.name]);

  // The trip sheet over the map is cream (the app's warm page colour) in light and dark mode alike; in dark mode it is a
  // slightly deeper cream so it doesn't glare at night. Its cards, pills and pop-ups follow it.
  // dark mode gets the dark sheet over the globe too; the cream one stayed bright at night (Oliver 11 Dec, QA 45)
  const creamSheet = hasTopMap && !isDark;
  const scDark = isDark && !creamSheet;
  const dimCream = isDark && creamSheet;
  const sc = {
    pageBg: scDark ? '#141210' : dimCream ? '#E6DCCB' : '#FAF6F0',
    cardBg: scDark ? '#221E1B' : dimCream ? '#F3ECE0' : '#FFFFFF',
    cardBorder: scDark ? '#383029' : dimCream ? '#D3C4AD' : '#ECE0D3',
    pillBg: scDark ? '#2E2824' : dimCream ? '#EADFCF' : '#FAF6F0',
    ink: scDark ? '#F5F2EC' : '#1B1A17',
    sub: scDark ? '#C2B9AD' : '#4A443C',
    muted: scDark ? '#948B80' : '#665D52',
    orange: '#E8501A',
    deep: scDark ? '#FF7A47' : '#C2410C',
    okBg: scDark ? '#173123' : '#DCFCE7',
    okText: scDark ? '#86EFAC' : '#166534',
    warnBg: scDark ? '#3B2314' : '#FEF3C7',
    warnText: scDark ? '#FCD34D' : '#92400E',
  };
  // pulled all the way up the sheet is the page: solid, so the map's pins and labels don't ghost through the text
  // solid at every height: at 97% the search bar, trip pills and Fly My Trip ghosted through (iPad QA 12 Dec)
  const sheetSolid = true;
  const sheetBg = creamSheet
    ? isDark
      ? sheetSolid ? '#E2D7C5' : 'rgba(226,215,197,0.97)'
      : sheetSolid ? '#FBF7F2' : 'rgba(251,247,242,0.97)'
    : isDark
      ? sheetSolid ? '#1C1A18' : 'rgba(28, 26, 24, 0.94)'
      : sheetSolid ? '#2A2724' : 'rgba(42, 39, 36, 0.91)';

  const stripColors = {
    ink: sc.ink,
    sub: sc.sub,
    accent: scDark ? '#34C76F' : '#15803D',
    bg: sc.cardBg,
    border: sc.cardBorder,
  };

  useEffect(() => {
    primeFlightRoutes();
  }, []);

  // 1.3.6: the first time a trip gets real dates (or a timed flight), ask once for proper notifications so the
  // check-in morning and leave-for-the-airport reminders can reach the Lock Screen. Never at launch.
  const offerTripAlerts = () => {
    void willAskTripAlerts().then((ask) => {
      if (!ask) return;
      showToast(t('StayOdds can remind you on check-in day and when to leave for the airport'));
      setTimeout(() => void askTripAlertsOnce(), 1400);
    });
  };

  const shiftStartDate = (tripId: string, days: number) => {
    lightImpact();
    const nextIso = addDaysIso(startDateIso, days);
    updateActiveMeta(tripId, (cur) => ({ ...cur, startDate: nextIso }));
  };

  const setTripMonth = (tripId: string, month?: number) => {
    lightImpact();
    setTripCollectionMonth(tripId, month);
    if (month) {
      updateActiveMeta(tripId, (cur) => ({
        ...cur,
        startDate: defaultStartDateForMonth(month),
      }));
    }
  };

  const setNights = (tripId: string, hotelId: string, delta: number) => {
    lightImpact();
    updateActiveMeta(tripId, (cur) => {
      const n = Math.max(1, Math.min(21, (cur.nightsByHotel[hotelId] ?? 3) + delta));
      return { ...cur, nightsByHotel: { ...cur.nightsByHotel, [hotelId]: n } };
    });
  };

  const moveStop = (tripId: string, hotelId: string, dir: -1 | 1) => {
    const ids = orderedStopHotels.map((h) => h.id);
    const idx = ids.indexOf(hotelId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    lightImpact();
    const copy = [...ids];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    updateActiveMeta(tripId, (cur) => ({ ...cur, order: copy }));
  };

  /** Add the same hotel again as a later stop (e.g. back to Bangkok after Samui). */
  const stayAgain = (tripId: string, stopId: string) => {
    lightImpact();
    const base = baseHotelId(stopId);
    const ids = orderedStopHotels.map((h) => h.id);
    let n = 2;
    while (ids.includes(`${base}${REPEAT_STAY_SEP}${n}`)) n += 1;
    const key = `${base}${REPEAT_STAY_SEP}${n}`;
    updateActiveMeta(tripId, (cur) => ({
      ...cur,
      order: [...ids, key],
      nightsByHotel: { ...cur.nightsByHotel, [key]: cur.nightsByHotel[key] ?? 1 },
    }));
    const h = hotelById.get(base);
    showToast(`Added ${h?.name || 'hotel'} again as the last stop`);
  };

  /** Remove one stop. A repeat stay only leaves the order; removing the first stay of a hotel that
   * appears again promotes its next stay so that stay keeps its place. */
  const removeStop = (tripId: string, stopId: string) => {
    lightImpact();
    const ids = orderedStopHotels.map((h) => h.id);
    const base = baseHotelId(stopId);
    const repeats = ids.filter((id) => id !== stopId && baseHotelId(id) === base);
    if (!isRepeatStay(stopId) && !repeats.length) {
      toggleHotelInCollection(tripId, stopId);
      return;
    }
    updateActiveMeta(tripId, (cur) => {
      const nights = { ...cur.nightsByHotel };
      const rates = { ...cur.rateByHotel };
      let order = ids.filter((id) => id !== stopId);
      if (!isRepeatStay(stopId)) {
        const promote = repeats[0];
        order = order.map((id) => (id === promote ? base : id));
        if (nights[promote] != null) nights[base] = nights[promote];
        else delete nights[base];
        if (rates[promote] != null) rates[base] = rates[promote];
        else delete rates[base];
        delete nights[promote];
        delete rates[promote];
      } else {
        delete nights[stopId];
        delete rates[stopId];
      }
      return { ...cur, order, nightsByHotel: nights, rateByHotel: rates };
    });
  };

  const swipeDeleteLeg = (slot: 'arrival' | 'departure' | 'pair', from?: Hotel, to?: Hotel) => {
    if (!activeTrip) return;
    const tripId = activeTrip.id;
    const before = activeMeta;
    updateActiveMeta(tripId, (cur) => {
      if (slot === 'arrival') return { ...cur, arrivalLeg: undefined };
      if (slot === 'departure') return { ...cur, departureLeg: undefined };
      const nextLegs = { ...cur.legsByPair };
      if (from && to) delete nextLegs[legPairKey(from.id, to.id)];
      return { ...cur, legsByPair: nextLegs };
    });
    offerUndo(t('Transport removed'), () => updateActiveMeta(tripId, () => before));
  };

  // the trips as they are now, for Undo: the list captured at swipe time still had the hotel, so Undo never put it
  // back (final test 12 Dec, iPhone: St. Regis removed, Undo, still 4 stops)
  const tripCollectionsRef = useRef(tripCollections);
  tripCollectionsRef.current = tripCollections;
  const swipeDeleteStop = (h: Hotel) => {
    if (!activeTrip) return;
    const tripId = activeTrip.id;
    const before = activeMeta;
    const base = baseHotelId(h.id);
    const prevIds = tripCollectionsRef.current.find((c) => c.id === tripId)?.hotelIds ?? [];
    const prevAt = prevIds.indexOf(base);
    removeStop(tripId, h.id);
    offerUndo(t('{name} removed', { name: h.name }), () => {
      const col = tripCollectionsRef.current.find((c) => c.id === tripId);
      // back in its old place: adding it again put it first in the stored list, so Home's trip card, the widgets and
      // the watch read "St. Regis, Capella, The Sira" with the St. Regis photo (final check 12 Dec, z-iphone-02)
      if (col && !col.hotelIds.includes(base)) {
        const ids = [...col.hotelIds];
        ids.splice(prevAt < 0 ? ids.length : Math.min(prevAt, ids.length), 0, base);
        setCollectionHotelIds(tripId, ids);
      }
      updateActiveMeta(tripId, () => before);
    });
  };

  // nearest listed airport to a hotel (prefills the flight form; you can change it)
  const airportNear = (h?: Hotel) =>
    h && typeof h.lat === 'number' && typeof h.lng === 'number' && Number.isFinite(h.lat) && Number.isFinite(h.lng)
      ? nearestAirport(h.lat, h.lng)?.code || ''
      : '';
  const homeCode = () =>
    activeMeta.arrivalLeg?.fromCode || activeMeta.departureLeg?.toCode || homeAirportGuess()?.code || '';

  const openLegEditor = (from: Hotel, to: Hotel) => {
    lightImpact();
    const existing = activeMeta.legsByPair[legPairKey(from.id, to.id)];
    const dist = distanceKmBetween(from, to);
    const defaultMode: TransportMode = dist != null && dist < 80 ? 'transfer' : 'flight';
    setLegEditor({
      from,
      to,
      mode: existing?.mode || defaultMode,
      carrier: existing?.carrier || '',
      duration: existing?.duration || '',
      cost: existing?.cost ? String(convertFromUsd(existing.cost, currency, fxRates)) : '',
      notes: existing?.notes || '',
      date: existing?.date || '',
      departTime: existing?.departTime || '',
      fromCode: existing?.fromCode || (!existing && defaultMode === 'flight' ? airportNear(from) : ''),
      toCode: existing?.toCode || (!existing && defaultMode === 'flight' ? airportNear(to) : ''),
      slot: 'pair',
      base: existing,
    });
  };

  const openEndLegEditor = (slot: 'arrival' | 'departure') => {
    if (!orderedStopHotels.length) return;
    lightImpact();
    const stop = slot === 'arrival' ? orderedStopHotels[0] : orderedStopHotels[orderedStopHotels.length - 1];
    const existing = slot === 'arrival' ? activeMeta.arrivalLeg : activeMeta.departureLeg;
    setLegEditor({
      from: stop,
      to: stop,
      mode: existing?.mode || 'flight',
      carrier: existing?.carrier || '',
      duration: existing?.duration || '',
      cost: existing?.cost ? String(convertFromUsd(existing.cost, currency, fxRates)) : '',
      notes: existing?.notes || '',
      date: existing?.date || '',
      departTime: existing?.departTime || '',
      fromCode: existing?.fromCode || (!existing ? (slot === 'arrival' ? homeCode() : airportNear(stop)) : ''),
      toCode: existing?.toCode || (!existing ? (slot === 'arrival' ? airportNear(stop) : homeCode()) : ''),
      slot,
      base: existing,
    });
  };

  const saveLeg = (leg: TransportLeg) => {
    if (!activeTrip || !legEditor) return;
    const key = legPairKey(legEditor.from.id, legEditor.to.id);
    const slot = legEditor.slot || 'pair';
    updateActiveMeta(activeTrip.id, (cur) =>
      slot === 'arrival'
        ? {
            ...cur,
            arrivalLeg: leg,
            // a trip with no start date starts the day the flight there leaves (Oliver 10 Dec: Iceland had BA800 on
            // 11 Dec but no start date, so its stop dates and place in the trip list were wrong)
            ...(!cur.startDate && leg.date && /^\d{4}-\d{2}-\d{2}$/.test(leg.date) ? { startDate: leg.date } : {}),
          }
        : slot === 'departure'
        ? { ...cur, departureLeg: leg }
        : { ...cur, legsByPair: { ...cur.legsByPair, [key]: leg } }
    );
    setLegEditor(null);
    showToast(t('Saved'));
    if (leg.date && leg.departTime) setTimeout(offerTripAlerts, 2700);
  };

  // what the editor opens with
  const legSeed = useMemo<LegEditorSeed | null>(() => {
    if (!legEditor) return null;
    const b = legEditor.base;
    return {
      eyebrow:
        legEditor.slot === 'arrival' ? t('GETTING THERE') : legEditor.slot === 'departure' ? t('GOING HOME') : t('TRANSPORT BETWEEN STOPS'),
      title:
        legEditor.slot === 'arrival'
          ? t('To {place}', { place: legEditor.to.location })
          : legEditor.slot === 'departure'
          ? t('From {place}', { place: legEditor.from.location })
          : `${legEditor.from.location} → ${legEditor.to.location}`,
      form: {
        mode: legEditor.mode,
        carrier: legEditor.carrier,
        fromCode: legEditor.fromCode,
        toCode: legEditor.toCode,
        date: legEditor.date,
        departTime: legEditor.departTime,
        arriveTime: b?.arriveTime || '',
        duration: b?.arriveTime ? '' : legEditor.duration,
        cost: legEditor.cost,
        notes: legEditor.notes,
        seat: b?.seat || '',
        terminal: b?.terminal || '',
        gate: b?.gate || '',
        aircraft: b?.aircraft || '',
        bookingRef: b?.bookingRef || '',
      },
      guessedCodes: !b?.fromCode && !b?.toCode,
      isNew: !b,
    };
  }, [legEditor]);

  const clearLegEditor = () => {
    if (!activeTrip || !legEditor) return;
    lightImpact();
    const key = legPairKey(legEditor.from.id, legEditor.to.id);
    const slot = legEditor.slot || 'pair';
    updateActiveMeta(activeTrip.id, (cur) => {
      if (slot === 'arrival') return { ...cur, arrivalLeg: undefined };
      if (slot === 'departure') return { ...cur, departureLeg: undefined };
      const nextLegs = { ...cur.legsByPair };
      delete nextLegs[key];
      return { ...cur, legsByPair: nextLegs };
    });
    setLegEditor(null);
  };

  /** Adds what the booking import found: hotels (with their dates and nights) and the transport between them. */
  // flights in an import with no airports (e.g. just "BA 800" on a screenshot) get them from the free route lookup
  const applyImportWithRoutes = async (items: ImportedItem[]) => {
    const out = await Promise.all(
      items.map(async (it) => {
        if (it.kind !== 'transport' || it.mode !== 'flight' || (it.fromCode && it.toCode)) return it;
        const r = await lookupFlightRoute(it.code || it.carrier);
        if (!r) return it;
        const ok =
          (!it.fromCode && !it.toCode) || (it.fromCode && it.fromCode === r.fromCode) || (it.toCode && it.toCode === r.toCode);
        if (!ok) return it;
        const fromCode = it.fromCode || r.fromCode;
        const toCode = it.toCode || r.toCode;
        return {
          ...it,
          fromCode,
          toCode,
          duration: it.duration || flightDuration(it.date, it.departTime, it.arriveTime, fromCode, toCode),
        } as ImportedLeg;
      })
    );
    applyImport(out);
  };

  const applyImport = (items: ImportedItem[]) => {
    let tripOrNull: TripCollection | null = activeTrip;
    if (!tripOrNull) {
      const created = createTripCollection(t('My trip'));
      if (!created) return;
      tripOrNull = created;
      userPickedTripRef.current = true;
      setSelectedTripId(created.id);
    }
    const trip = tripOrNull as TripCollection;
    const tripId = trip.id;
    const stays = items.filter((i): i is ImportedStay => i.kind === 'stay');
    const legs = items.filter((i): i is ImportedLeg => i.kind === 'transport');
    const ids = new Set(trip.hotelIds);
    for (const st of stays) {
      if (st.hotelId && !ids.has(st.hotelId)) {
        toggleHotelInCollection(tripId, st.hotelId);
        ids.add(st.hotelId);
      }
    }
    const currentOrder = trip.id === activeTrip?.id ? orderedStopHotels.map((h) => h.id) : [...trip.hotelIds];
    updateActiveMeta(tripId, (cur) => {
      const next: TripPlanMeta = { ...cur, nightsByHotel: { ...cur.nightsByHotel }, legsByPair: { ...cur.legsByPair } };
      const all = [...currentOrder, ...[...ids].filter((id) => !currentOrder.includes(id))];
      const checkIns: Record<string, string> = {};
      let cursor = cur.startDate || startDateIso;
      for (const id of currentOrder) {
        checkIns[id] = cursor;
        cursor = addDaysIso(cursor, cur.nightsByHotel[id] ?? 3);
      }
      let datedImport = false;
      // two bookings at the same hotel on different dates (e.g. Bangkok before and after Samui) become two stops,
      // also when the second booking is imported later: a stop already holding another booking's date is never moved
      const booked: Record<string, string> = { ...(cur.bookedCheckIn || {}) };
      const claimed = new Set<string>();
      const keysFor = (hid: string) => all.filter((k) => baseHotelId(k) === hid);
      for (const st of stays) {
        if (!st.hotelId) continue;
        const existing = keysFor(st.hotelId);
        let key =
          (st.checkIn && existing.find((k) => !claimed.has(k) && booked[k] === st.checkIn)) ||
          existing.find((k) => !claimed.has(k) && !booked[k]) ||
          (!st.checkIn ? existing.find((k) => !claimed.has(k)) : undefined);
        if (!key) {
          let n = 2;
          while (all.includes(`${st.hotelId}${REPEAT_STAY_SEP}${n}`)) n += 1;
          key = `${st.hotelId}${REPEAT_STAY_SEP}${n}`;
          all.push(key);
        }
        claimed.add(key);
        if (st.checkIn) {
          checkIns[key] = st.checkIn;
          booked[key] = st.checkIn;
          datedImport = true;
        }
        if (st.nights) next.nightsByHotel[key] = Math.min(21, Math.max(1, st.nights));
      }
      next.bookedCheckIn = booked;
      const dated = all.filter((id) => checkIns[id]).sort((a, b) => checkIns[a].localeCompare(checkIns[b]));
      next.order = [...dated, ...all.filter((id) => !checkIns[id])];
      if (datedImport && dated.length) next.startDate = checkIns[dated[0]];
      // where each stop sits once the import is in
      const sched: { id: string; checkIn: string; checkOut: string }[] = [];
      let c2 = next.startDate || startDateIso;
      for (const id of next.order) {
        const n = next.nightsByHotel[id] ?? 3;
        sched.push({ id, checkIn: c2, checkOut: addDaysIso(c2, n) });
        c2 = addDaysIso(c2, n);
      }
      let unplaced = 0;
      for (const lg of legs) {
        const leg: TransportLeg = {
          mode: lg.mode,
          carrier: lg.code || lg.carrier || undefined,
          notes: [lg.code && lg.carrier ? lg.carrier : '', lg.fromName && lg.toName ? `${lg.fromName} → ${lg.toName}` : '']
            .filter(Boolean)
            .join(' · ') || undefined,
          date: lg.date,
          departTime: lg.departTime,
          arriveTime: lg.arriveTime,
          duration: lg.duration,
          fromCode: lg.fromCode,
          toCode: lg.toCode,
          bookingRef: lg.bookingRef,
          seat: lg.seat,
          terminal: lg.terminal,
        };
        if (!sched.length) {
          next.arrivalLeg = leg;
          continue;
        }
        if (!lg.date) {
          // no date: the first gap between stops that has no transport yet
          let placed = false;
          for (let i = 0; i < sched.length - 1; i++) {
            const k = legPairKey(sched[i].id, sched[i + 1].id);
            if (!next.legsByPair[k]) {
              next.legsByPair[k] = leg;
              placed = true;
              break;
            }
          }
          if (!placed) unplaced += 1;
          continue;
        }
        if (lg.date <= sched[0].checkIn) {
          next.arrivalLeg = leg;
        } else if (lg.date >= sched[sched.length - 1].checkOut) {
          next.departureLeg = leg;
        } else {
          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < sched.length - 1; i++) {
            const d = Math.abs(Date.parse(sched[i].checkOut) - Date.parse(lg.date));
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          }
          if (sched.length >= 2) next.legsByPair[legPairKey(sched[best].id, sched[best + 1].id)] = leg;
          else next.departureLeg = leg;
        }
      }
      if (unplaced) setTimeout(() => showToast(t('Some transport had no date; open a stop to add it')), 2800);
      return next;
    });
    setImportOpen(false);
    setImportInitial(null);
    showToast(t('Added {n} from your bookings', { n: items.length }));
  };

  // Bookings shared to StayOdds from Mail, Gmail, Files or Photos open the import sheet
  useEffect(() => {
    let alive = true;
    takeSharedPayload().then((p) => {
      if (alive && p) {
        setImportInitial({ text: p.extractedText || p.text || '', label: p.label });
        setImportOpen(true);
      }
    });
    const off = onShareReceived((p) => {
      if (p && (p.text || p.extractedText)) {
        setImportInitial({ text: p.extractedText || p.text || '', label: p.label });
        setImportOpen(true);
      }
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const saveRateEditor = () => {
    if (!activeTrip || !rateEditor) return;
    lightImpact();
    const num = Number(rateEditor.rate.replace(/[^0-9.]/g, ''));
    updateActiveMeta(activeTrip.id, (cur) => {
      const nextRates = { ...cur.rateByHotel };
      if (Number.isFinite(num) && num > 0) {
        nextRates[rateEditor.hotel.id] = convertToUsd(num, currency, fxRates);
      } else {
        delete nextRates[rateEditor.hotel.id];
      }
      return { ...cur, rateByHotel: nextRates };
    });
    setRateEditor(null);
  };

  const handleCreateTrip = () => {
    const name = newTripName.trim();
    if (!name) return;
    const created = createTripCollection(name, undefined, newTripMonth);
    if (created) {
      userPickedTripRef.current = true;
      setSelectedTripId(created.id);
      if (newTripMonth) {
        updateActiveMeta(created.id, (cur) => ({
          ...cur,
          startDate: defaultStartDateForMonth(newTripMonth),
        }));
      }
      setNewTripName('');
      setNewTripMonth(undefined);
      setCreateOpen(false);
      setPickerOpen(true);
    }
  };

  const handleStarterTrip = (tpl: (typeof STARTER_TRIPS)[number]) => {
    lightImpact();
    const matches = hotels
      .filter((h) => `${h.location} ${h.country} ${h.region || ''}`.toLowerCase().includes(tpl.query))
      .sort((a, b) => (computeStayOdds(b).greatStayOdds ?? 0) - (computeStayOdds(a).greatStayOdds ?? 0))
      .slice(0, 3);
    const created = createTripCollection(tpl.name, matches[0]?.id, tpl.month);
    if (created) {
      for (const extra of matches.slice(1)) {
        toggleHotelInCollection(created.id, extra.id);
      }
      updateActiveMeta(created.id, (cur) => ({
        ...cur,
        startDate: defaultStartDateForMonth(tpl.month),
      }));
      userPickedTripRef.current = true;
      setSelectedTripId(created.id);
    }
  };

  const handleImportShortlist = () => {
    if (!shortlist.length) return;
    lightImpact();
    const created = createTripCollection('My Saved Trip', shortlist[0]);
    if (created) {
      for (const id of shortlist.slice(1, 8)) {
        toggleHotelInCollection(created.id, id);
      }
      userPickedTripRef.current = true;
      setSelectedTripId(created.id);
    }
  };

  const handleCompareTrip = () => {
    if (orderedStopHotels.length < 2) {
      Alert.alert('Add 2+ hotels', 'Add at least two hotels to your trip to compare them side by side.');
      return;
    }
    lightImpact();
    const uniq = [...new Set(orderedStopHotels.map((h) => baseHotelId(h.id)))];
    if (uniq.length < 2) return;
    setCompareA(uniq[0]);
    setCompareB(uniq[1]);
    setCompareC(uniq[2] ?? null);
    router.push('/compare' as never);
  };

  const handleOpenFullMap = () => {
    if (!activeTrip) return;
    lightImpact();
    router.push(`/map?trip=${encodeURIComponent(activeTrip.id)}` as never);
  };

  const handleCalendarExport = async () => {
    if (!activeTrip || !schedule.length) return;
    // 1.3.6: straight into the phone's calendar (permission asked now, on tap); older builds keep the .ics file
    if (calendarAvailable()) {
      lightImpact();
      const r = await addTripToCalendar({ tripId: activeTrip.id, schedule, meta: activeMeta, homeZone });
      if (r.status === 'ok') {
        const n = r.added + r.updated;
        showToast(n ? (n === 1 ? t('Added 1 event to your calendar') : t('Added {n} events to your calendar', { n })) : t('Already in your calendar'));
        return;
      }
      if (r.status === 'denied') {
        showToast(t('Allow Calendar for StayOdds in Settings to add your trip'));
        return;
      }
      if (r.status === 'nothing') {
        showToast(t('Add dates to your trip first'));
        return;
      }
      // unavailable / failed: fall through to the .ics file
    }
    const ok = await exportTripToCalendarIcs({
      tripName: activeTrip.name,
      schedule,
      legsByPair: activeMeta.legsByPair,
      targetMonth: activeTrip.targetMonth,
      currency,
      fxRates,
    });
    if (ok) showToast('Calendar file (.ics) ready — tap Calendar to save');
  };

  /**
   * Countdown to the next check-in on the Lock Screen / Dynamic Island (iOS Live Activity) or as an
   * ongoing notification (Android). Uses only what the user planned: the stop, its date and any flight they typed.
   */
  const handleLiveCountdown = async (silent = false) => {
    // the automatic start respects the in-app switch (Trip home); the button always works
    if (silent && !(await autoLiveEnabled())) return;
    if (!activeTrip || !schedule.length) return;
    if (!silent) lightImpact();
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextIdx = schedule.findIndex((s) => s.checkIn >= todayIso);
    if (nextIdx < 0) {
      showToast('This trip has no check-in coming up');
      return;
    }
    const next = schedule[nextIdx];
    // hotels usually open check-in mid-afternoon; the countdown runs to 3pm local time on check-in day
    const targetMs = new Date(`${next.checkIn}T15:00:00`).getTime();
    const prev = nextIdx > 0 ? schedule[nextIdx - 1] : null;
    // the first stop's flight is the trip's arrival leg (e.g. BA800 London → Reykjavik); it used to be left out, so the
    // countdown showed only the check-in (Oliver 10 Dec)
    const leg = prev ? activeMeta.legsByPair[legPairKey(prev.hotel.id, next.hotel.id)] : nextIdx === 0 ? activeMeta.arrivalLeg : undefined;
    const flying = leg?.mode === 'flight';
    const starlink = flying ? checkStarlinkStatus(leg?.carrier) : null;
    const hasStarlink = starlink?.status === 'live';
    const odds = computeStayOdds(next.hotel).greatStayOdds;
    const subtitle = `Check-in ${formatFullDateIso(next.checkIn)} · ${next.hotel.location}`;
    // on a drive to the hotel (no flight), tapping the Lock Screen / CarPlay countdown opens directions there
    // how you get there: a flight, a drive/transfer you planned, or nothing planned (a plain check-in card)
    const arrival: 'flight' | 'drive' | 'none' = flying ? 'flight' : leg ? 'drive' : 'none';
    const deepLink =
      !flying && typeof next.hotel.lat === 'number' && typeof next.hotel.lng === 'number' && !(next.hotel.lat === 0 && next.hotel.lng === 0)
        ? directionsDeepLink(next.hotel.lat, next.hotel.lng, next.hotel.name, next.hotel.id)
        : 'stayodds://my-trips';

    if (Platform.OS === 'ios') {
      if (targetMs - Date.now() > 12 * 3600 * 1000) {
        if (!silent) {
          const hrs = Math.round((targetMs - Date.now()) / 3600000);
          const when = hrs > 48 ? `${Math.round(hrs / 24)} days` : `${hrs} hours`;
          showToast(
            `Check-in is in ${when}. Apple only allows a Lock Screen countdown in the last 12 hours, so it will start by itself when you open StayOdds then. Until then, add the Next leg widget to your Lock Screen.`
          );
        }
        return;
      }
      // start it once per stop, automatically, when the app is opened inside the 12-hour window; only marked done once
      // it really started (it used to be marked first, so one failed start meant none ever again; Oliver 11 Dec)
      const autoKey = `liveCountdownStarted:${activeTrip.id}:${next.hotel.id}:${next.checkIn}`;
      if (silent && (await AsyncStorage.getItem(autoKey))) return;
      const ok = await startTripLiveActivity({
        tripName: activeTrip.name,
        title: next.hotel.name,
        destCountry: next.hotel.country || undefined,
        subtitle,
        flightCode: flying ? [leg?.carrier, leg?.aircraft ? aircraftShort(leg.aircraft) : null].filter(Boolean).join(' · ') || undefined : undefined,
        mode: flying ? 'flight' : 'checkin',
        deepLink,
        stayOdds: odds,
        hasStarlink,
        statusLabel: 'CHECK-IN',
        targetTimestampMs: targetMs,
        // 1.3 builds draw the flight path and the hotel photo
        ...(flying && leg?.fromCode && leg?.toCode
          ? (() => {
              const lt = legTimes(leg, homeZone);
              return {
                fromCode: leg.fromCode,
                toCode: leg.toCode,
                fromCity: lt.departPlace,
                toCity: lt.arrivePlace,
                departTime: leg.departTime,
                arriveTime: leg.arriveTime,
                departAtMs: lt.depart?.getTime(),
                arriveAtMs: lt.arrive && !lt.estimated ? lt.arrive.getTime() : undefined,
                // no 'At home' tile when home and the destination share a clock (Reykjavik = UK in winter; Oliver 11 Dec)
                homeArrive: lt.arriveHome && lt.diffLabel !== 'same time' ? `${lt.arriveHome.replace(/\s*[+-]\d+d$/, '')} at home` : undefined,
              };
            })()
          : {}),
        imageKey: widgetImageKey(next.hotel.id),
        // the hotel's logo on the check-in / stay card, white on the photo (Oliver 4 Dec)
        hotelLogoKey: widgetLogoKey(next.hotel.brand, next.hotel.id),
        nights: next.nights,
        seat: flying ? leg?.seat : undefined,
        terminal: flying ? leg?.terminal : undefined,
        gate: flying ? leg?.gate : undefined,
        arrival,
      });
      if (ok) void AsyncStorage.setItem(autoKey, '1').catch(() => undefined);
      if (!silent || ok) showToast(ok ? 'Countdown added to your Lock Screen' : 'Turn on Live Activities for StayOdds in Settings');
      return;
    }
    if (Platform.OS === 'android') {
      if (typeof Platform.Version === 'number' && Platform.Version >= 33) {
        const res = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
        if (res !== PermissionsAndroid.RESULTS.GRANTED) {
          showToast('Allow notifications for StayOdds to see the countdown');
          return;
        }
      }
      const flt = flying && leg?.fromCode && leg?.toCode ? legTimes(leg, homeZone) : null;
      const ok = await startAndroidLiveFlightNotification({
        title: next.hotel.name,
        subtitle,
        hasStarlink,
        targetTimestampMs: targetMs,
        deepLink,
        ...(flt && leg
          ? {
              flightCode: leg.carrier,
              fromCode: leg.fromCode,
              toCode: leg.toCode,
              departTime: leg.departTime,
              arriveTime: leg.arriveTime,
              departAtMs: flt.depart?.getTime(),
              arriveAtMs: flt.arrive && !flt.estimated ? flt.arrive.getTime() : undefined,
              homeArrive: flt.arriveHome ? `${flt.arriveHome.replace(/\s*[+-]\d+d$/, '')} at home` : undefined,
              // N92 builds lay these out like the iPhone card; older builds ignore them
              toCity: flt.arrivePlace,
              terminal: leg.terminal,
              gate: leg.gate,
              seat: leg.seat,
              hotelName: next.hotel.name,
              ...flightLogoKeys(leg.carrier, leg.aircraft),
            }
          : {}),
        imageKey: widgetImageKey(next.hotel.id),
        tripName: activeTrip.name,
      });
      showToast(ok ? 'Countdown added to your notifications' : 'Update StayOdds to use the countdown');
    }
  };

  const handleItineraryExport = async () => {
    if (!activeTrip || !schedule.length) return;
    const ok = await exportTripItinerary({
      tripName: activeTrip.name,
      schedule,
      legsByPair: activeMeta.legsByPair,
      currency,
      fxRates,
    });
    if (ok) showToast('Full itinerary copied & ready to share');
  };

  const handleDeleteTrip = (trip: TripCollection) => {
    Alert.alert('Delete trip?', `Remove "${trip.name}" from your trips?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          lightImpact();
          deleteTripCollection(trip.id);
        },
      },
    ]);
  };

  const renderTimeline = () => {
    if (!activeTrip) return null;
    if (!schedule.length) {
      return (
        <View style={[styles.emptyStops, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}>
          <Text style={[styles.emptyStopsTitle, { color: sc.ink }]}>No hotels added yet</Text>
          <Text style={[styles.emptyStopsSub, { color: sc.sub }]}>
            Tap "Add Hotels" to build your luxury route across all {fmtNum(hotels.length)} stays.
          </Text>
        </View>
      );
    }

    const endLegCard = (slot: 'arrival' | 'departure') => {
      const leg = slot === 'arrival' ? activeMeta.arrivalLeg : activeMeta.departureLeg;
      const stop = slot === 'arrival' ? schedule[0]?.hotel : schedule[schedule.length - 1]?.hotel;
      if (!stop) return null;
      const modeObj = leg ? TRANSPORT_MODES.find((m) => m.key === leg.mode) : undefined;
      const route = leg?.fromCode && leg?.toCode ? `${leg.fromCode} → ${leg.toCode}` : null;
      const isFlightLeg = leg?.mode === 'flight' || leg?.mode === 'seaplane';
      return (
        <SwipeToDelete label={t('Remove')} enabled={Boolean(leg)} onDelete={() => swipeDeleteLeg(slot)}>
        <Pressable
          onPress={() => openEndLegEditor(slot)}
          accessibilityRole="button"
          style={[
            styles.legCard,
            isFlightLeg
              ? { backgroundColor: 'transparent', borderColor: 'transparent', marginVertical: 4, paddingHorizontal: 0 }
              : { backgroundColor: sc.pillBg, borderColor: leg ? sc.orange : sc.cardBorder, marginVertical: 6 },
          ]}
        >
          <View style={[styles.legIconBadge, { backgroundColor: sc.cardBg, display: isFlightLeg ? 'none' : 'flex' }]}>
            <Ionicons
              name={((modeObj?.icon as keyof typeof Ionicons.glyphMap) || (slot === 'arrival' ? 'airplane-outline' : 'home-outline'))}
              size={16}
              color={sc.orange}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {leg && modeObj ? (
              <>
                {leg.mode === 'flight' || leg.mode === 'seaplane' ? (
                  // flights: one small label, then the Live-Activity-style card says the rest
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={{ color: sc.orange, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>
                      {(slot === 'arrival' ? t('Getting there') : t('Going home')).toUpperCase()}
                    </Text>
                    {[leg.terminal ? `T${leg.terminal}` : null, leg.gate ? `${t('Gate')} ${leg.gate}` : null, leg.seat ? `${t('Seat')} ${leg.seat}` : null, leg.bookingRef ? `${t('Ref')} ${privateRef(leg.bookingRef, privHidden)}` : null]
                      .filter(Boolean)
                      .map((x) => (
                        <View key={x as string} style={{ backgroundColor: sc.cardBg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                          <Text style={{ color: sc.sub, fontSize: 11, fontWeight: '800' }}>{x}</Text>
                        </View>
                      ))}
                    {leg.mode === 'flight' ? <AirlineBadge carrier={leg.carrier} height={20} /> : null}
                    {leg.aircraft ? <AircraftBadge aircraft={leg.aircraft} height={20} /> : null}
                  </View>
                ) : (
                  <>
                <Text style={[styles.legTitle, { color: sc.ink }]} numberOfLines={1}>
                  {slot === 'arrival' ? t('Getting there') : t('Going home')} · {[modeObj.label, leg.carrier, route].filter(Boolean).join(' · ')}
                </Text>
                <Text style={[styles.legMeta, { color: sc.sub }]} numberOfLines={1}>
                  {[
                    leg.date ? `${formatFullDateIso(leg.date)}${leg.departTime ? ` ${leg.departTime}${leg.arriveTime ? `–${leg.arriveTime}` : ''}` : ''}` : null,
                    leg.duration || null,
                    leg.terminal ? `T${leg.terminal}` : null,
                    leg.seat ? `${t('Seat')} ${leg.seat}` : null,
                    leg.aircraft ? aircraftName(leg.aircraft) : null,
                    leg.bookingRef ? `${t('Ref')} ${privateRef(leg.bookingRef, privHidden)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || t('Tap to add the time')}
                </Text>
                  </>
                )}
                {(() => {
                  const lt = legTimes(leg, homeZone);
                  if (leg.mode === 'flight' || leg.mode === 'seaplane')
                    return (
                      <>
                        <FlightTimesStrip compact lt={lt} fromCode={leg.fromCode} toCode={leg.toCode} colors={stripColors} flight={leg.carrier} date={leg.date} stayHotel={stop} onPress={() => openEndLegEditor(slot)} />
                        {/* the flight's details as a Wallet pass, like the stays' button (iPhone; not a boarding pass) */}
                        {Platform.OS === 'ios' && flightCanBePass(leg) ? <FlightWalletButton leg={leg} style={{ marginTop: 10 }} /> : null}
                      </>
                    );
                  const line = legTimesLine(lt);
                  return line ? (
                    <Text style={[styles.legMeta, { color: '#38BDF8', fontWeight: '700' }]} numberOfLines={1}>
                      {line}
                    </Text>
                  ) : null;
                })()}
              </>
            ) : (
              <Text style={[styles.legAddTitle, { color: sc.deep }]} numberOfLines={1}>
                {slot === 'arrival'
                  ? t('+ Getting there · flight or boat to {place}', { place: stop.location })
                  : t('+ Going home · from {place}', { place: stop.location })}
              </Text>
            )}
          </View>
          <Ionicons name="chevron-forward" size={15} color={sc.muted} />
        </Pressable>
        </SwipeToDelete>
      );
    };

    return (
      <View style={styles.timelineWrap}>
        <FeatureTip
          id="trip_menu"
          icon="ellipsis-horizontal"
          pointer="none"
          title="Import bookings and plan together"
          body="Tap ••• at the top of your trip to import a booking email, screenshot or calendar event, share the trip to edit together, or sync your devices."
        />
        {endLegCard('arrival')}
        {schedule.map((item, idx) => {
          const { hotel: h, stopNumber, nights, rangeLabel, nightlyRate, stopCost } = item;
          const odds = computeStayOdds(h).greatStayOdds;
          const bestMonths = getBestMonths(h);
          const bestSeason = activeTrip.targetMonth ? isBestInMonth(h, activeTrip.targetMonth) : null;
          const nextStop = schedule[idx + 1];
          const pairKey = nextStop ? legPairKey(h.id, nextStop.hotel.id) : null;
          const leg = pairKey ? activeMeta.legsByPair[pairKey] : undefined;
          const distKm = nextStop ? distanceKmBetween(h, nextStop.hotel) : null;
          const modeObj = leg ? TRANSPORT_MODES.find((m) => m.key === leg.mode) || TRANSPORT_MODES[0] : null;

          return (
            <View key={h.id}>
              {/* Hotel Stop Card */}
              <SwipeToDelete label={t('Remove')} onDelete={() => swipeDeleteStop(h)}>
              <View style={[styles.stopCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}>
                <View style={styles.stopTopRow}>
                  <View style={styles.stopBadgeGroup}>
                    <View style={[styles.stopBadge, { backgroundColor: sc.orange }]}>
                      <Text style={styles.stopBadgeText}>STOP {stopNumber}</Text>
                    </View>
                    <Text style={[styles.dateRangeText, { color: sc.deep }]}>
                      {rangeLabel} · {nights}n
                    </Text>
                  </View>

                  {bestSeason !== null ? (
                    <View style={[styles.seasonBadge, { backgroundColor: bestSeason ? sc.okBg : sc.warnBg }]}>
                      <Text style={[styles.seasonBadgeText, { color: bestSeason ? sc.okText : sc.warnText }]}>
                        {bestSeason ? '✓ Best Season' : `⚠ Off-Peak`}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.bestMonthsHint, { color: sc.sub }]} numberOfLines={1}>
                      Best: {bestMonths.shortLabel}
                    </Text>
                  )}
                </View>

                <Pressable accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(h.id) } });
                  }}
                  style={styles.stopMain}
                >
                  {resolveHotelPhotoSource(h.id, h.thumbnail) ? (
                    <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={styles.stopThumb} />
                  ) : (
                    <View style={[styles.stopThumb, { backgroundColor: sc.pillBg }]} />
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[styles.stopName, { color: sc.ink }]} numberOfLines={2}>
                      {h.name}
                    </Text>
                    <Text style={[styles.stopMeta, { color: sc.sub }]} numberOfLines={1}>
                      {[h.location, h.country].filter(Boolean).join(", ")}
                    </Text>
                    <Pressable accessibilityRole="button"
                      onPress={(e) => {
                        e.stopPropagation?.();
                        lightImpact();
                        setRateEditor({
                          hotel: h,
                          rate:
                            item.isLive && item.liveRate
                              ? String(item.liveRate.perNight)
                              : nightlyRate != null
                              ? String(convertFromUsd(nightlyRate, currency, fxRates))
                              : '',
                        });
                      }}
                      style={styles.rateRow}
                    >
                      {item.isLive && item.liveRate ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: sc.okBg,
                            borderRadius: 999,
                            paddingHorizontal: 9,
                            paddingVertical: 3,
                            alignSelf: 'flex-start',
                            flexShrink: 1,
                          }}
                        >
                          <Text style={[styles.stopPrice, { color: sc.okText, flexShrink: 1 }]}>
                            Live · {fmtLocal(item.liveRate.total)} ({nights}n · {fmtLocal(item.liveRate.perNight)}/nt
                            {item.liveRate.refundable ? ' · Refundable' : ''})
                          </Text>
                        </View>
                      ) : fetchingLive && h.nuiteeHotelId ? (
                        <Text style={[styles.stopPrice, { color: sc.deep }]}>{t('Checking live price')}</Text>
                      ) : (
                        <Text style={[styles.stopPrice, { color: sc.deep }]}>
                          {stopCost != null && nightlyRate != null
                            ? `Est. ${fmtMoney(stopCost)} (${fmtMoney(nightlyRate)}/nt)`
                            : h.priceRange || `+ Set nightly rate (${curSymbol.trim()})`}
                        </Text>
                      )}
                      <Ionicons name="create-outline" size={12} color={sc.deep} />
                    </Pressable>
                    {/* What I paid vs today's live price (Oliver 11 Dec) */}
                    {activeTrip ? (
                      <PaidVsLive
                        tripId={activeTrip.id}
                        hotelId={h.id}
                        liveTotal={item.isLive && item.liveRate ? item.liveRate.total : null}
                        watch={h.nuiteeHotelId ? { hotelId: baseHotelId(h.id), hotelName: h.name, nuiteeId: h.nuiteeHotelId, checkIn: item.checkIn, checkOut: item.checkOut, currency } : undefined}
                        fmt={fmtLocal}
                        symbol={curSymbol}
                        colors={{ ink: sc.ink, sub: sc.sub, okBg: sc.okBg, okText: sc.okText, line: sc.cardBorder, deep: sc.deep }}
                      />
                    ) : null}
                  </View>
                  <View style={styles.stopOddsBox}>
                    <Text style={[styles.stopOddsNum, { color: sc.orange }]}>
                      {odds != null ? `${odds}%` : '—'}
                    </Text>
                    <Text style={[styles.stopOddsLbl, { color: sc.deep }]}>STAYODDS</Text>
                  </View>
                </Pressable>

                {/* 1.3.5: the stay as an Apple Wallet pass (iPhone builds with the Wallet module, dated stays only) */}
                <WalletPassButton style={{ marginTop: 10, marginLeft: 12 }} stay={{ hotel: h, checkIn: item.checkIn, checkOut: item.checkOut, tripName: activeTrip.name }} />

                {/* Nights stepper + Reorder + Remove */}
                <View style={[styles.stopControls, { borderTopColor: sc.cardBorder }]}>
                  <View style={[styles.stepper, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
                    <Pressable accessibilityRole="button" onPress={() => setNights(activeTrip.id, h.id, -1)} style={styles.stepperBtn} hitSlop={6}>
                      <Ionicons name="remove" size={15} color={sc.ink} />
                    </Pressable>
                    <Text style={[styles.stepperText, { color: sc.ink }]}>
                      {nights} {nights === 1 ? 'night' : 'nights'}
                    </Text>
                    <Pressable accessibilityRole="button" onPress={() => setNights(activeTrip.id, h.id, 1)} style={styles.stepperBtn} hitSlop={6}>
                      <Ionicons name="add" size={15} color={sc.ink} />
                    </Pressable>
                  </View>

                  <View style={styles.reorderGroup}>
                    <Pressable accessibilityRole="button"
                      onPress={() => stayAgain(activeTrip.id, h.id)}
                      style={[styles.miniBtn, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                      accessibilityLabel={`Stay at ${h.name} again later in the trip`}
                      hitSlop={4}
                    >
                      <Ionicons name="repeat" size={15} color={sc.ink} />
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      onPress={() => moveStop(activeTrip.id, h.id, -1)}
                      disabled={idx === 0}
                      style={[
                        styles.miniBtn,
                        { backgroundColor: sc.pillBg, borderColor: sc.cardBorder, opacity: idx === 0 ? 0.35 : 1 },
                      ]}
                      accessibilityLabel="Move stop up"
                    >
                      <Ionicons name="chevron-up" size={15} color={sc.ink} />
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      onPress={() => moveStop(activeTrip.id, h.id, 1)}
                      disabled={idx === schedule.length - 1}
                      style={[
                        styles.miniBtn,
                        {
                          backgroundColor: sc.pillBg,
                          borderColor: sc.cardBorder,
                          opacity: idx === schedule.length - 1 ? 0.35 : 1,
                        },
                      ]}
                      accessibilityLabel="Move stop down"
                    >
                      <Ionicons name="chevron-down" size={15} color={sc.ink} />
                    </Pressable>
                    <Pressable accessibilityRole="button"
                      onPress={() => {
                        // same Undo as the swipe: the ✕ removed the stop with no way back (QA 12 Dec)
                        swipeDeleteStop(h);
                      }}
                      style={[styles.miniBtn, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                      accessibilityLabel="Remove this stop from the trip"
                    >
                      <Ionicons name="close" size={15} color={sc.muted} />
                    </Pressable>
                  </View>
                </View>
              </View>
              </SwipeToDelete>

              {idx === 0 && schedule.length >= 2 ? (
                <FeatureTip
                  id="trip_stay_again"
                  icon="repeat"
                  pointer="none"
                  title="Going back to the same hotel?"
                  body="Tap ↻ on a stop to stay there again later in the trip, e.g. Bangkok before and after the islands."
                />
              ) : null}
              {/* Transport Connector Leg between Stop i and Stop i+1 */}
              {nextStop ? (
                <View style={styles.connectorWrap}>
                  <View style={[styles.connectorLine, { backgroundColor: sc.cardBorder }]} />
                  <SwipeToDelete label={t('Remove')} enabled={Boolean(leg)} onDelete={() => swipeDeleteLeg('pair', h, nextStop.hotel)}>
                  <Pressable accessibilityRole="button"
                    onPress={() => openLegEditor(h, nextStop.hotel)}
                    style={[
                      styles.legCard,
                      { backgroundColor: sc.pillBg, borderColor: leg ? sc.orange : sc.cardBorder },
                    ]}
                  >
                    <View style={[styles.legIconBadge, { backgroundColor: sc.cardBg }]}>
                      <Ionicons
                        name={(modeObj?.icon as keyof typeof Ionicons.glyphMap) || 'airplane-outline'}
                        size={16}
                        color={sc.orange}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      {leg && modeObj ? (
                        <>
                          <Text style={[styles.legTitle, { color: sc.ink }]} numberOfLines={1}>
                            {/* a flight reads as its route ("Flight · BKK → DPS"), not the hotels' street addresses */}
                            {modeObj.label} ·{' '}
                            {leg.mode === 'flight' && leg.fromCode && leg.toCode
                              ? `${leg.fromCode} → ${leg.toCode}`
                              : `${shortPlace(h.location)} → ${shortPlace(nextStop.hotel.location)}`}
                          </Text>
                          <Text style={[styles.legMeta, { color: sc.sub }]} numberOfLines={1}>
                            {[
                              leg.date ? `${formatFullDateIso(leg.date)}${leg.departTime ? ` ${leg.departTime}${leg.arriveTime ? `–${leg.arriveTime}` : ''}` : ''}` : null,
                              distKm != null ? fmtRoadKm(distKm) : null,
                              leg.duration,
                              leg.carrier,
                              leg.cost ? fmtMoney(leg.cost) : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Tap to add flight / transfer details'}
                          </Text>
                          {(() => {
                            const lt = legTimes(leg, homeZone);
                            if (leg.mode === 'flight' || leg.mode === 'seaplane')
                              return (
                                <>
                                  <FlightTimesStrip compact lt={lt} fromCode={leg.fromCode} toCode={leg.toCode} colors={stripColors} flight={leg.carrier} date={leg.date} stayHotel={nextStop.hotel} onPress={() => openLegEditor(h, nextStop.hotel)} />
                                  {Platform.OS === 'ios' && flightCanBePass(leg) ? <FlightWalletButton leg={leg} style={{ marginTop: 10 }} /> : null}
                                </>
                              );
                            const line = legTimesLine(lt);
                            return line ? (
                              <Text style={[styles.legMeta, { color: '#38BDF8', fontWeight: '700' }]} numberOfLines={1}>
                                {line}
                              </Text>
                            ) : null;
                          })()}
                        </>
                      ) : (
                        <>
                          <Text style={[styles.legAddTitle, { color: sc.deep }]} numberOfLines={1}>
                            + Add transport · {h.location} → {nextStop.hotel.location}
                          </Text>
                          <Text style={[styles.legMeta, { color: sc.muted }]} numberOfLines={1}>
                            {distKm != null ? `~${fmtRoadKm(distKm)} · ` : ''}Flight, seaplane, boat, train or transfer
                          </Text>
                        </>
                      )}
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={sc.muted} />
                  </Pressable>
                  </SwipeToDelete>
                  <View style={[styles.connectorLine, { backgroundColor: sc.cardBorder }]} />
                </View>
              ) : null}
            </View>
          );
        })}
        {endLegCard('departure')}
      </View>
    );
  };

  const renderTripTabs = (floatingOverMap = false) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // over the map the row stops where the phone's own right-hand column starts (the Duo's clock pill and tab bar):
      // pills scrolled under it before (Oliver 11 Dec: "+ Trip" under the clock)
      style={floatingOverMap && !embedded ? { marginRight: railInsets.right } : undefined}
      contentContainerStyle={[
        styles.tripTabs,
        floatingOverMap && { paddingLeft: padL, paddingRight: padR - (embedded ? 0 : railInsets.right), paddingVertical: 4 },
      ]}
    >
      {sortedTrips.map((trip) => {
        const on = activeTrip?.id === trip.id;
        return (
          <Pressable accessibilityRole="button"
            key={trip.id}
            onPress={() => {
              lightImpact();
              userPickedTripRef.current = true;
              setSelectedTripId(trip.id);
              // tapping the chip always brings the trip back into view (final test 12 Dec: after a pinch it stayed lost)
              setRefitToken((n) => n + 1);
            }}
            onLongPress={() => {
              lightImpact();
              userPickedTripRef.current = true;
              setSelectedTripId(trip.id);
              setRenaming({ id: trip.id, name: trip.name });
              setSwitcherOpen(true);
            }}
            accessibilityHint={t('Long-press to rename')}
            style={[
              styles.tripPill,
              {
                backgroundColor: on
                  ? sc.orange
                  : floatingOverMap
                    ? isDark
                      ? 'rgba(28, 26, 24, 0.94)'
                      : 'rgba(251, 247, 242, 0.97)'
                    : sc.cardBg,
                borderColor: on ? sc.orange : floatingOverMap && isDark ? 'rgba(255, 255, 255, 0.22)' : sc.cardBorder,
              },
              floatingOverMap && styles.floatingPillShadow,
            ]}
          >
            <Text style={[styles.tripPillText, { color: on ? '#FFFFFF' : sc.ink }]} numberOfLines={1}>
              {trip.name}
            </Text>
            <View style={[styles.tripCountBadge, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : sc.pillBg }]}>
              <Text style={[styles.tripCountText, { color: on ? '#FFFFFF' : sc.deep }]}>{trip.hotelIds.length}</Text>
            </View>
          </Pressable>
        );
      })}

      <Pressable accessibilityRole="button"
        onPress={() => {
          lightImpact();
          setCreateOpen(true);
        }}
        style={[
          styles.newTripBtn,
          {
            // dark mode: the same dark glass as the search bar and Fly My Trip, not a cream chip (QA 12 Dec)
            backgroundColor: floatingOverMap
              ? isDark
                ? 'rgba(28, 26, 24, 0.94)'
                : 'rgba(251, 247, 242, 0.97)'
              : sc.pillBg,
            borderColor: sc.orange,
          },
          floatingOverMap && styles.floatingPillShadow,
        ]}
      >
        <Text style={[styles.newTripBtnText, { color: sc.orange }]}>+ {t('New Trip')}</Text>
      </Pressable>
      {/* Road trip planner: hotels for every night of a drive */}
      <Pressable accessibilityRole="button"
        accessibilityLabel={t('Road trip')}
        onPress={() => {
          lightImpact();
          router.push('/road-trip' as never);
        }}
        style={[
          styles.newTripBtn,
          {
            // dark mode: the same dark glass as the search bar and Fly My Trip, not a cream chip (QA 12 Dec)
            backgroundColor: floatingOverMap
              ? isDark
                ? 'rgba(28, 26, 24, 0.94)'
                : 'rgba(251, 247, 242, 0.97)'
              : sc.pillBg,
            borderColor: sc.orange,
          },
          floatingOverMap && styles.floatingPillShadow,
        ]}
      >
        <Ionicons name="car-sport" size={16} color={sc.orange} />
        <Text style={[styles.newTripBtnText, { color: sc.orange }]}>{t('Road trip')}</Text>
      </Pressable>
    </ScrollView>
  );

  // iOS: start the Lock Screen countdown automatically when the app is opened in the 12 hours before the next check-in
  useEffect(() => {
    if (Platform.OS !== 'ios' || !activeTrip || !schedule.length) return;
    const id = setTimeout(() => void handleLiveCountdown(true), 1500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrip?.id, schedule.length]);

  const renderActiveTripBody = () => {
    if (!activeTrip) return null;
    return (
      <>
        <SharePlayTripBar trip={activeTrip} cream={creamSheet} trailing={<TripRecapButton trip={activeTrip} meta={activeMeta} schedule={schedule} part="pill" />} />
        <TripRecapButton trip={activeTrip} meta={activeMeta} schedule={schedule} part="card" />
        {embedded && hasGeoStops ? (
          <TripRouteMap
            refitToken={refitToken}
            clockPending={!metaReady && activeTrip?.id === SHOWCASE_TRIP_ID}
            stops={orderedStopHotels}
            journeys={tripJourneys}
            onEditJourney={(j) => {
              const es = j.editSlot as { slot?: 'arrival' | 'departure'; from?: Hotel; to?: Hotel } | undefined;
              if (es?.slot) openEndLegEditor(es.slot);
              else if (es?.from && es?.to) openLegEditor(es.from, es.to);
            }}
            totalNights={totalNights}
            estimatedTotal={estimatedTotal}
            estimatedTotalLabel={estimatedTotalLocal != null ? fmtLocal(estimatedTotalLocal) : null}
            avgOdds={avgOdds}
            height={230}
            logoPins
            onSelectStop={(h) => router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(h.id) } })}
            onOpenFullMap={handleOpenFullMap}
          />
        ) : null}

        {/* Compact Hero Scoreboard: % StayOdds + Live Total */}
        <View style={[styles.summaryCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder, padding: 10, gap: 8 }]}>
          {/* Photo hero: the trip's hotels side by side, the trip score big, live total and each stop's score */}
          <View style={{ height: 168, borderRadius: 18, overflow: 'hidden', backgroundColor: '#1D1916' }}>
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
              {orderedStopHotels.slice(0, 4).map((h) => (
                <Image key={h.id} source={resolveHotelPhotoSource(baseHotelId(h.id), h.thumbnail)} style={{ flex: 1, height: '100%' }} contentFit="cover" cachePolicy="memory-disk" />
              ))}
            </View>
            <SmoothShade stops={[[0.00, 0.7], [0.17, 0.45], [0.33, 0.2], [0.50, 0.15], [0.67, 0.35], [0.83, 0.65], [1.00, 0.85]]} />
            <View style={{ position: 'absolute', left: 14, top: 10 }}>
              <Text style={{ color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>{t('TRIP STAYODDS')}</Text>
              <Text style={{ color: '#FF8B5E', fontSize: 46, fontWeight: '900', letterSpacing: -1.5, lineHeight: 50 }}>{avgOdds != null ? `${avgOdds}%` : '—'}</Text>
              <Text style={{ color: '#F4EDE3', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
                {orderedStopHotels.length} {orderedStopHotels.length === 1 ? t('stop') : t('stops')}{metaReady ? ` · ${totalNights} ${totalNights === 1 ? t('night') : t('nights')}` : ''}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                lightImpact();
                if (hasLiveCapable) fetchLiveRatesForTrip(true);
                else setCurrencyMenuOpen(true);
              }}
              accessibilityRole="button"
              style={{
                position: 'absolute',
                right: 12,
                top: 12,
                maxWidth: '50%',
                backgroundColor: allLive ? 'rgba(16,185,129,0.92)' : liveCount > 0 ? 'rgba(13,120,90,0.9)' : 'rgba(20,18,16,0.82)',
                borderRadius: 16,
                paddingHorizontal: 12,
                paddingVertical: 8,
                alignItems: 'flex-end',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                {fetchingLive ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
                <Private onDark off={estimatedTotalLocal == null}>
                  <Text style={{ color: '#FFFFFF', fontSize: estimatedTotalLocal != null ? 22 : 15, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {estimatedTotalLocal != null ? fmtLocalRaw(estimatedTotalLocal) : totalPending ? t('Pricing…') : liveTriedNone ? t('No live rooms') : hasLiveCapable ? t('Check prices') : t('No live prices')}
                  </Text>
                </Private>
              </View>
              {/* two lines rather than "Estimate · 1 of 3 live ·…" on a narrow card (final test 12 Dec, Duo closed) */}
              <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 11, fontWeight: '700', textAlign: 'right' }} numberOfLines={2}>
                {fetchingLive || totalPending
                  ? t('Checking live prices')
                  : liveCount > 0
                  ? allLive ? `${t('Live')} · ${currency}` : `${t('Estimate')} · ${t('{n} of {m} live', { n: liveCount, m: schedule.length })} · ${currency}`
                  : estimatedTotalLocal != null
                  ? // a price is shown: say what it is, quietly (final test 12 Dec: "For these dates · tap to retry" beside
                    // £8,566 read like an error and wrapped on iPhone 17); the card can still be tapped to look again
                    `${t('Estimate')} · ${currency}`
                  : liveTriedNone
                  ? t('Tap to try again')
                  : hasLiveCapable
                  ? t('Tap for live prices')
                  : t("Book on the hotels' own sites")}
              </Text>
            </Pressable>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ position: 'absolute', left: 0, right: 0, bottom: 10 }}
              contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}
            >
              {orderedStopHotels.map((h, i) => {
                const o = computeStayOdds(h).greatStayOdds;
                return (
                  <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(20,18,16,0.78)', borderRadius: 999, paddingVertical: 4, paddingLeft: 4, paddingRight: 10 }}>
                    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>{i + 1}</Text>
                    </View>
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800', maxWidth: 170 }} numberOfLines={2}>
                      {/* no "…" (Oliver 4 Dec, iPad): the name before its first comma, on up to two lines */}
                      {h.name.split(/[,(—–]/)[0].trim()}
                    </Text>
                    {o != null ? <Text style={{ color: '#FF8B5E', fontSize: 12, fontWeight: '900' }}>{o}%</Text> : null}
                  </View>
                );
              })}
            </ScrollView>
          </View>

          {/* Compact Controls Row */}
          <View style={styles.metaBarRow}>
            <View style={[styles.dateStepper, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
              <Pressable accessibilityRole="button" onPress={() => shiftStartDate(activeTrip.id, -1)} style={styles.dateStepBtn} hitSlop={6}>
                <Ionicons name="chevron-back" size={14} color={sc.deep} />
              </Pressable>
              <Pressable onPress={() => setStartPickerOpen(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Pick the trip start date')}>
                <Text style={[styles.dateStepText, { color: sc.ink, textDecorationLine: 'underline' }]}>{formatFullDateIso(startDateIso)}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => shiftStartDate(activeTrip.id, 1)} style={styles.dateStepBtn} hitSlop={6}>
                <Ionicons name="chevron-forward" size={14} color={sc.deep} />
              </Pressable>
              <Pressable accessibilityRole="button"
                onPress={() => shiftStartDate(activeTrip.id, 7)}
                style={[styles.weekPill, { backgroundColor: sc.cardBg }]}
              >
                <Text style={[styles.weekPillText, { color: sc.deep }]}>+1w</Text>
              </Pressable>
            </View>

            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setCurrencyMenuOpen(true);
              }}
              style={[styles.statPill, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
            >
              <Text style={[styles.statPillText, { color: sc.ink }]}>
                {TRIP_CURRENCIES.find((c) => c.code === currency)?.label || currency}
              </Text>
              <Ionicons name="chevron-down" size={13} color={sc.muted} />
            </Pressable>

            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setMonthMenuOpen(true);
              }}
              style={[styles.statPill, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
            >
              <Text style={[styles.statPillText, { color: sc.ink }]}>
                {activeTrip.targetMonth ? getMonthShortName(activeTrip.targetMonth) : 'Month'}
              </Text>
              <Ionicons name="chevron-down" size={13} color={sc.muted} />
            </Pressable>
          </View>

          {/* Primary Action Bar: Big + Add Hotel & + Add Flight + Compact Share/More */}
          <View style={[styles.actionRow, { gap: 8 }]}>
            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setPickerSearch('');
                setPickerOpen(true);
              }}
              accessibilityLabel={t('Add Hotel')}
              style={[styles.primaryCta, { backgroundColor: sc.orange, flex: 1, flexDirection: 'row', gap: 5, paddingVertical: 10 }]}
            >
              <Ionicons name="add-circle" size={16} color="#FFFFFF" />
              {/* Android has Import on this row too (five buttons), so the long labels were cut to "Add Hot…" (Oliver 9 Dec, Pixel Fold) */}
              <Text style={styles.primaryCtaText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{Platform.OS === 'ios' ? t('Add Hotel') : t('Hotel')}</Text>
            </Pressable>

            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                if (orderedStopHotels.length >= 2) {
                  openLegEditor(orderedStopHotels[0], orderedStopHotels[1]);
                } else {
                  const dest = orderedStopHotels[0]?.location || orderedStopHotels[0]?.country || 'Bangkok';
                  openExternalUrl(`https://www.google.com/travel/flights?q=Flights+to+${encodeURIComponent(dest)}`);
                }
              }}
              accessibilityLabel={t('Add Flight')}
              style={[
                styles.primaryCta,
                {
                  // in dark mode a black button vanished into the dark sheet (final QA 12 Dec): a lifted warm grey with an edge
                  backgroundColor: isDark && !creamSheet ? '#3A302A' : '#1B1A17',
                  borderWidth: isDark && !creamSheet ? 1 : 0,
                  borderColor: 'rgba(255,139,94,0.45)',
                  flex: 1,
                  flexDirection: 'row',
                  gap: 5,
                  paddingVertical: 10,
                },
              ]}
            >
              <Ionicons name="airplane" size={15} color="#FF8C5A" />
              <Text style={styles.primaryCtaText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{Platform.OS === 'ios' ? t('Add Flight') : t('Flight')}</Text>
            </Pressable>

            {/* iPhone, iPad and Mac have Import on the toolbar button; Android has no toolbar, so it stays here */}
            {Platform.OS !== 'ios' ? (
            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setImportOpen(true);
              }}
              accessibilityLabel={t('Import bookings')}
              style={[
                styles.secondaryCta,
                { backgroundColor: sc.pillBg, borderColor: sc.orange, paddingHorizontal: 11, flexDirection: 'row', gap: 4 },
              ]}
            >
              <Ionicons name="download-outline" size={16} color={sc.orange} />
              <Text style={{ color: sc.orange, fontWeight: '800', fontSize: 13 }}>{t('Import')}</Text>
            </Pressable>
            ) : null}

            <Pressable accessibilityRole="button"
              onPress={() => {
                if (!schedule.length) return;
                lightImpact();
                setShareCardOpen(true);
              }}
              disabled={!schedule.length}
              accessibilityLabel="Share Trip Card"
              style={[
                styles.secondaryCta,
                {
                  backgroundColor: sc.pillBg,
                  borderColor: sc.cardBorder,
                  opacity: schedule.length ? 1 : 0.45,
                  paddingHorizontal: 11,
                },
              ]}
            >
              <Ionicons name="share-outline" size={16} color={sc.ink} />
            </Pressable>

            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setActionsMenuOpen(true);
              }}
              accessibilityLabel="More trip actions"
              style={[
                styles.secondaryCta,
                { backgroundColor: sc.pillBg, borderColor: sc.cardBorder, paddingHorizontal: 11 },
              ]}
            >
              <Ionicons name="ellipsis-horizontal" size={16} color={sc.ink} />
            </Pressable>
          </View>

          {toast ? <Text style={[styles.toastText, { color: sc.deep }]}>✓ {toast}</Text> : null}
        </View>

        {renderTimeline()}
      </>
    );
  };

  // floating top stack on the trip map: search first, then the trip pills; the flip clock sits beside the pills
  // (narrow screens) so the trip sheet doesn't cover it
  const topStackY = Math.max(insets.top, 12) + (process.env.EXPO_OS === 'ios' && twoCol ? 62 : twoCol ? 10 : 58);
  const hasFlightClock = tripJourneys.some((j) => j.kind === 'flight' && j.leg);
  // phones and the folded Duo: the flight clock is a slim strip right under the trip pills (not a tall box beside them),
  // and the trip sheet starts just below it, so neither covers the other
  const clockBesidePills = false;
  const clockStrip = hasFlightClock && !twoCol && !sidePanelW;
  // Folded iPhone Duo (a system rail down one side, one column): a stacked page, not overlays. A solid header holds the
  // search, trip pills and flight clock, the map sits in its own band between that header and the trip card, so no pin
  // can end up under anything (Oliver 11 Dec, after several overlay fixes kept slipping)
  const duoStack = process.env.EXPO_OS === 'ios' && !twoCol && !sidePanelW && !embedded && (railInsets.right > 40 || railInsets.left > 40);
  const duoHeaderH = topStackBottom ? topStackBottom + (clockStrip ? 6 + 66 : 0) + 6 : 0;
  // the trip title never breaks inside a word (Oliver's folded Duo 12 Dec 14:36: "Icel / and" in the side panel): on a
  // narrow sheet the totals column gives up width, on a phone on its side the "2 trips" count goes (the pills above list
  // every trip), and
  // the title's size is chosen so its longest word fits the width it really has
  const narrowSheet = (sidePanelW ?? winW - railInsets.left - railInsets.right - 20) < 440;
  const titleFont = (() => {
    const name = activeTrip?.name || '';
    if (!tripTitleW || !name) return 0;
    const longest = Math.max(1, ...name.split(/\s+/).map((w) => w.length));
    const room = tripTitleW - 26 - (tripCollections.length > 1 && !landscapePhone ? 60 : 0);
    return Math.max(13, Math.min(21, Math.floor(room / (longest * 0.66))));
  })();
  useEffect(() => {
    setClockRoom(clockStrip);
  }, [clockStrip]);

  if (bookJournal && activeTrip) {
    return (
      <View style={styles.root}>
        <TripBookView
          tripId={activeTrip.id}
          tripName={activeTrip.name}
          schedule={schedule}
          arrivalLeg={activeMeta.arrivalLeg}
          departureLeg={activeMeta.departureLeg}
          legsBetween={legsBetween}
          journeys={tripJourneys}
          onOpenHotel={(h) => router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(h.id) } })}
          onClose={() => setBookOff(true)}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: hasTopMap ? '#05080D' : sc.pageBg }]}>
      {hasTopMap && screenFocused ? <StatusBar style="light" /> : null}
      {hasTopMap && activeTrip ? (
        <View style={styles.root}>
          {/* folded Duo: the solid header behind the search, pills and clock */}
          {duoStack && !tripGlance && duoHeaderH ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: duoHeaderH, backgroundColor: '#05080D' }} /> : null}
          {/* 1. Full-Screen 100% Interactive 3D Satellite Map behind the side rail and floating sheet; on the folded Duo,
              a band between the header and the trip card */}
          <View style={duoStack ? { position: 'absolute', top: duoHeaderH, left: 0, right: 0, bottom: tripGlance ? 0 : midH + sheetBottomGap } : StyleSheet.absoluteFill}>
          <TripRouteMap
            refitToken={refitToken}
            clockPending={!metaReady && activeTrip?.id === SHOWCASE_TRIP_ID}
            stops={orderedStopHotels}
            journeys={tripJourneys}
            onEditJourney={(j) => {
              const es = j.editSlot as { slot?: 'arrival' | 'departure'; from?: Hotel; to?: Hotel } | undefined;
              if (es?.slot) openEndLegEditor(es.slot);
              else if (es?.from && es?.to) openLegEditor(es.from, es.to);
            }}
            totalNights={totalNights}
            estimatedTotal={estimatedTotal}
            estimatedTotalLabel={estimatedTotalLocal != null ? fmtLocal(estimatedTotalLocal) : null}
            avgOdds={avgOdds}
            fullBleed
            fillParent
            logoPins={!tripGlance}
            glance={tripGlance}
            rightInset={railInsets.right}
            // pins and their cards stay left of the phone's own right-hand column too
            coverRight={!sidePanelW && !twoCol ? railInsets.right : 0}
            // a phone on its side (folded Duo in landscape): the clock is its small pill right under the trip pills (the big
            // card sat over the pills and covered the only open map beside the panel, Oliver's Duo 12 Dec 14:36)
            flipClockTop={duoStack && clockStrip ? -(66 + 6) : clockStrip && topStackBottom ? topStackBottom + 6 : landscapePhone && topStackBottom ? topStackBottom + 6 : topStackY + 56}
            clockMini={landscapePhone}
            flipClockStrip={clockStrip}
            clockAbove={duoStack}
            // the search bar and trip pills float over the map in every layout (wide and folded landscape too), so the
            // pins always keep clear of them (Oliver 11 Dec: the EDITION pin was under the bar on the folded Duo)
            coverTop={duoStack ? 0 : hasTopMap && topStackBottom ? topStackBottom + (clockStrip ? 6 + 66 : landscapePhone && hasFlightClock ? 6 + 36 : 0) + 8 : 0}
            // beside a wide map the sheet stands in the bottom-left corner instead: the stops go above it or right of it
            coverPanel={!duoStack && hasTopMap && sidePanelW && !tripGlance ? { w: sidePanelW + 10 + railInsets.left, h: (sheetSnap === 'peek' ? peekH : sheetSnap === 'full' ? fullH : Math.min(midH, fullH)) + sheetBottomGap + 8 } : null}
            coverBottom={duoStack ? 0 : hasTopMap && !sidePanelW && !tripGlance ? (sheetSnap === 'peek' ? peekH : midH) + sheetBottomGap + 8 : 0}
            // the stops refit into the open band above the sheet each time it settles at peek or mid (full hides the map,
            // so the camera stays where mid left it; QA 12 Dec). iPad portrait has the same full-width sheet (only the
            // side panel of a wide screen leaves the map's foot open), where Bali sat under it and Fly My Trip behind it
            // Fly My Trip and Full Map sit just above the sheet, not behind it and the tab bar (Oliver 11 Dec, iPhone)
            // QA 12 Dec: with the sheet at full height they dropped to 34 pt and sat under the tab bar; there they now tuck
            // in just above the sheet's foot, behind the solid sheet, and come back with it at mid and peek
            // beside the side sheet of a wide screen (open Duo, iPads) Fly My Trip sat behind the sheet: it goes just right of
            // it, level with the sheet's foot (final QA 12 Dec)
            flyLeft={!duoStack && sidePanelW && !tripGlance ? 10 + railInsets.left + sidePanelW + 12 : 14}
            bottomInset={!duoStack && hasTopMap && !sidePanelW && !tripGlance ? (sheetSnap === 'full' ? 0 : sheetSnap === 'peek' ? peekH : midH) + sheetBottomGap + 12 : !duoStack && sidePanelW && !tripGlance ? sheetBottomGap : 34}
            searchPins={mapSearchResults}
            focusHotel={mapFocusHotel}
            onSelectStop={(h) => router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(h.id) } })}
            onSelectSearchPin={(h) => {
              toggleHotelInCollection(activeTrip.id, h.id);
              setMapFocusHotel(null);
              setMapSearch('');
              showToast(`Added ${h.name} to ${activeTrip.name}`);
            }}
          />
          </View>

          {!tripGlance ? (
          <>
          {/* 2. Floating Top Overlay: Trip Selector Pills + Inline Map Search-to-Add */}
          <View
            pointerEvents={sheetSnap === 'full' && !sidePanelW ? 'none' : 'box-none'}
            style={[
              styles.floatingTopStack,
              // the full sheet covers the search bar; the trip pills row is wider than the sheet, so its last pill peeked
              // out at the sheet's edge (folded Duo, 11 Dec): hide the stack while the sheet is full
              { top: topStackY, opacity: sheetSnap === 'full' && !sidePanelW ? 0 : 1 },
            ]}
            onLayout={(e) => {
              const b = Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
              setTopStackBottom((v) => (Math.abs(v - b) < 2 ? v : b));
            }}
          >
            <View style={{ paddingLeft: padL, paddingRight: padR, marginBottom: 8 }}>
              <View style={[styles.mapSearchBar, styles.floatingPillShadow]} onLayout={(e) => setMapSearchW(e.nativeEvent.layout.width)}>
                <Ionicons name="search" size={16} color="#E8501A" />
                <TextInput
                  value={mapSearch}
                  onChangeText={(v) => {
                    setMapSearch(v);
                    if (!v.trim()) setMapFocusHotel(null);
                    else if (sheetSnap === 'full') setSheetSnap('peek');
                  }}
                  // the longest hint that fits the bar, so it is never cut with "…" (Oliver 4 Dec, Duo)
                  placeholder={mapSearchW >= 430 ? t('Search hotels or price, e.g. Bangkok £150 or Bali') : mapSearchW >= 340 ? t('Search hotels or price, e.g. Bali £150') : t('Hotel or price, e.g. Bali £150')}
                  placeholderTextColor="rgba(255,255,255,0.65)"
                  style={styles.mapSearchInput}
                  returnKeyType="search"
                />
                {parsedMapQuery.priceLabel ? (
                  <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginRight: 4 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{parsedMapQuery.priceLabel}</Text>
                  </View>
                ) : null}
                {mapSearch.trim() ? (
                  <Pressable accessibilityRole="button"
                    onPress={() => {
                      setMapSearch('');
                      setMapFocusHotel(null);
                    }}
                    hitSlop={8}
                  >
                    <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.75)" />
                  </Pressable>
                ) : null}
              </View>

              {mapSearchResults.length > 0 ? (
                <View style={styles.mapSearchDropdown}>
                  <ScrollView
                    style={{ maxHeight: 205 }}
                    keyboardShouldPersistTaps="handled"
                    nestedScrollEnabled
                  >
                    {mapSearchResults.map((h) => {
                      const inTrip = activeTrip.hotelIds.includes(h.id);
                      const odds = computeStayOdds(h).greatStayOdds;
                      return (
                        <View key={h.id} style={styles.mapSearchRow}>
                          <Pressable accessibilityRole="button"
                            style={{ flex: 1, minWidth: 0 }}
                            onPress={() => {
                              lightImpact();
                              setMapFocusHotel(h);
                              setSheetSnap('peek');
                            }}
                          >
                            <Text style={styles.mapSearchTitle} numberOfLines={1}>
                              {h.name}
                            </Text>
                            <Text style={styles.mapSearchSub} numberOfLines={1}>
                              {[h.location, h.country].filter(Boolean).join(", ")}
                              {odds != null ? ` · ${odds}%` : ''}
                            </Text>
                          </Pressable>
                          <Pressable accessibilityRole="button"
                            onPress={() => {
                              lightImpact();
                              toggleHotelInCollection(activeTrip.id, h.id);
                              showToast(inTrip ? `Removed ${h.name}` : `Added ${h.name}`);
                            }}
                            style={[
                              styles.mapSearchAddBtn,
                              { backgroundColor: inTrip ? '#166534' : '#E8501A' },
                            ]}
                          >
                            <Text style={styles.mapSearchAddText}>{inTrip ? '✓ Added' : '+ Add'}</Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}
            </View>
            {/* trip pills under the search; on narrow screens they stop short of the flip clock on the right */}
            <View style={{ paddingRight: clockBesidePills ? 190 : 0 }}>{renderTripTabs(true)}</View>
          </View>
          </>
          ) : null}

          {!tripGlance ? (
          <>
          {/* the page's real height (above the tab bar), for the sheet's full height */}
          <View
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            onLayout={(e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              setPageH((v) => (Math.abs(v - h) < 2 ? v : h));
            }}
          />
          {/* 3. TRUE Floating, Swipeable Liquid Glass Bottom Sheet (rounded on all 4 corners) */}
          <Animated.View
            style={[
              styles.floatingGlassSheet,
              {
                height: sheetHeightAnim,
                left: 10 + (embedded ? 0 : railInsets.left),
                ...(sidePanelW ? { width: sidePanelW } : { right: 10 + (embedded ? 0 : railInsets.right) }),
                bottom: sheetBottomGap,
                backgroundColor: sheetBg,
                borderColor: creamSheet ? 'rgba(232,80,26,0.28)' : 'rgba(255, 255, 255, 0.18)',
              },
            ]}
          >
            {/* Draggable / Tappable Top Header & 3 Circular Glass Buttons */}
            <View {...sheetPanResponder.panHandlers} style={styles.floatingSheetHandleZone}>
              <Pressable accessibilityRole="button" onPress={cycleSheetSnap} hitSlop={10} style={styles.grabberHit}>
                <View style={[styles.sheetGrabber, creamSheet && { backgroundColor: 'rgba(27,26,23,0.28)' }]} />
              </Pressable>

              <View style={styles.glassTripHeader}>
                <Pressable
                  onPress={() => {
                    lightImpact();
                    setRenaming(null);
                    setSwitcherOpen(true);
                  }}
                  style={{ flex: 1, minWidth: 0 }}
                  onLayout={(e) => {
                    const w = Math.round(e.nativeEvent.layout.width);
                    setTripTitleW((v) => (Math.abs(v - w) < 2 ? v : w));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${activeTrip.name}. ${t('Switch, rename or add trips')}`}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.glassTripTitle, { flexShrink: 1 }, titleFont ? { fontSize: titleFont } : null, creamSheet && { color: sc.ink }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                      {activeTrip.name}
                    </Text>
                    <Ionicons name="chevron-down-circle" size={20} color={creamSheet ? sc.orange : 'rgba(255,255,255,0.8)'} />
                    {tripCollections.length > 1 && !landscapePhone ? (
                      <Text style={{ color: creamSheet ? sc.muted : 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '800' }}>
                        {tripCollections.length} {t('trips')}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.glassTripSub, creamSheet && { color: sc.sub }]} numberOfLines={2}>
                    {/* non-breaking spaces keep "16 nights" and "10 Jul 2027" whole when the line wraps (final test 12 Dec,
                        iPhone 17: "nights" alone on the second line) */}
                    {formatFullDateIso(startDateIso).replace(/ /g, '\u00A0')} · {orderedStopHotels.length}{'\u00A0'}
                    {orderedStopHotels.length === 1 ? t('stop') : t('stops')}{metaReady ? ` · ${totalNights}\u00A0${totalNights === 1 ? t('night') : t('nights')}` : ''}
                  </Text>
                </Pressable>
                {/* a steady width, so the title never rewraps when the total arrives (retest 12 Dec) */}
                <Pressable accessibilityRole="button" onPress={cycleSheetSnap} style={{ alignItems: 'flex-end', minWidth: narrowSheet ? 92 : 156 }}>
                  <Text style={[styles.glassTripOdds, creamSheet && { color: sc.orange }]}>
                    {avgOdds != null ? `${avgOdds}%` : '—'}
                  </Text>
                  <Text style={[styles.glassTripTotal, creamSheet && { color: '#15803D' }]}>
                    {estimatedTotalLocal != null
                      ? `${fmtLocal(estimatedTotalLocal)} ${totalNote}`
                      : totalPending
                      ? t('Pricing your trip…')
                      : currency}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Scrollable Pure-White Floating Cards inside the Sheet, or Compact Stop Strip in Peek Mode */}
            {sheetSnap !== 'peek' ? (
              <ScrollView
                style={styles.floatingSheetScroll}
                contentContainerStyle={styles.floatingSheetScrollContent}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
              >
                {renderActiveTripBody()}
              </ScrollView>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 10, gap: 8, alignItems: 'center' }}
              >
                <Pressable accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    setPickerSearch('');
                    setPickerOpen(true);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: '#E8501A',
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Ionicons name="add" size={13} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>{t('Hotel')}</Text>
                </Pressable>

                <Pressable accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    if (orderedStopHotels.length >= 2) {
                      openLegEditor(orderedStopHotels[0], orderedStopHotels[1]);
                    } else {
                      const dest = orderedStopHotels[0]?.location || orderedStopHotels[0]?.country || 'Bangkok';
                      openExternalUrl(`https://www.google.com/travel/flights?q=Flights+to+${encodeURIComponent(dest)}`);
                    }
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: creamSheet ? sc.cardBg : 'rgba(255,255,255,0.14)',
                    borderWidth: 1,
                    borderColor: creamSheet ? sc.cardBorder : 'rgba(255,255,255,0.2)',
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Ionicons name="airplane" size={12} color={creamSheet ? sc.deep : '#FF8C5A'} />
                  <Text style={{ color: creamSheet ? sc.ink : '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>{t('Flight')}</Text>
                </Pressable>
                {Platform.OS !== 'ios' ? (
                <Pressable accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    setImportOpen(true);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: creamSheet ? sc.cardBg : 'rgba(255,255,255,0.14)',
                    borderWidth: 1,
                    borderColor: '#FF8C5A',
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                  accessibilityLabel={t('Import bookings')}
                >
                  <Ionicons name="download-outline" size={12} color={creamSheet ? sc.deep : '#FF8C5A'} />
                  <Text style={{ color: creamSheet ? sc.ink : '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>{t('Import')}</Text>
                </Pressable>
                ) : null}

                {orderedStopHotels.map((h, idx) => {
                  const odds = computeStayOdds(h).greatStayOdds;
                  return (
                    <Pressable accessibilityRole="button"
                      key={h.id}
                      onPress={() => {
                        lightImpact();
                        setMapFocusHotel(h);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: creamSheet ? sc.cardBg : 'rgba(255,255,255,0.10)',
                        borderWidth: 1,
                        borderColor: creamSheet ? sc.cardBorder : 'rgba(255,255,255,0.16)',
                        borderRadius: 999,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      }}
                    >
                      <Text style={{ color: creamSheet ? sc.deep : '#FF8C5A', fontSize: 11, fontWeight: '900' }}>{idx + 1}</Text>
                      <Text style={{ color: creamSheet ? sc.ink : '#FFFFFF', fontSize: 11.5, fontWeight: '700', maxWidth: 140 }} numberOfLines={1}>
                        {h.name}
                      </Text>
                      {odds != null ? (
                        <Text style={{ color: creamSheet ? sc.deep : '#FF8C5A', fontSize: 11, fontWeight: '900' }}>{odds}%</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </Animated.View>
          </>
          ) : null}
          {tripGlance ? (
            <Pressable
              onPress={() => {
                lightImpact();
                setGlanceOff(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${activeTrip.name}${avgOdds != null ? `, ${avgOdds}% StayOdds` : ''}. Show trip details`}
              style={[styles.glanceChip, { bottom: Math.max(insets.bottom, 12) + 10, right: 14 + railInsets.right }]}
            >
              <Text style={styles.glanceChipText} numberOfLines={1}>
                {activeTrip.name}
                {avgOdds != null ? <Text style={{ color: '#FF8B5E' }}>{`  ${avgOdds}%`}</Text> : null}
              </Text>
              <Ionicons name="chevron-up" size={14} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <ScrollView
          style={[styles.screen, { backgroundColor: sc.pageBg }]}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: embedded ? 4 : Math.max(insets.top, 12) + 8,
              paddingLeft: padL,
              paddingRight: padR,
              paddingBottom: bottomPad,
            },
          ]}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          automaticallyAdjustsScrollIndicatorInsets={false}
        >
          {renderTripTabs(false)}

          {!activeTrip ? (
            <View style={[styles.emptyCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}>
              <Text style={[styles.emptyTitle, { color: sc.ink }]}>Start your first trip</Text>
              <View style={styles.emptyActions}>
                <Pressable accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    setCreateOpen(true);
                  }}
                  style={[styles.primaryCta, { backgroundColor: sc.orange }]}
                >
                  <Text style={styles.primaryCtaText}>+ Create Custom Trip</Text>
                </Pressable>

                {shortlist.length > 0 ? (
                  <Pressable accessibilityRole="button"
                    onPress={handleImportShortlist}
                    style={[styles.secondaryCta, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                  >
                    <Text style={[styles.secondaryCtaText, { color: sc.ink }]}>
                      Import Saved ({shortlist.length})
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={[styles.starterHeading, { color: sc.deep }]}>1-TAP STARTER ROUTES</Text>
              <View style={twoCol ? styles.starterGridWide : styles.starterStack}>
                {STARTER_TRIPS.map((tpl) => (
                  <Pressable accessibilityRole="button"
                    key={tpl.name}
                    onPress={() => handleStarterTrip(tpl)}
                    style={[
                      styles.starterCard,
                      { backgroundColor: sc.pillBg, borderColor: sc.cardBorder },
                      twoCol && { flex: 1 },
                    ]}
                  >
                    <Text style={[styles.starterTitle, { color: sc.ink }]}>{tpl.name}</Text>
                    <Text style={[styles.starterSub, { color: sc.sub }]}>{tpl.subtitle}</Text>
                    <Text style={[styles.starterTap, { color: sc.orange }]}>Launch →</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            renderActiveTripBody()
          )}
        </ScrollView>
      )}

      <SyncShareModal visible={syncOpen} onClose={() => setSyncOpen(false)} trip={activeTrip} />
      <DateRangePicker
        single
        title={t('Trip start date')}
        visible={startPickerOpen}
        checkin={startDateIso}
        checkout={startDateIso}
        onClose={() => setStartPickerOpen(false)}
        onDone={(d) => {
          setStartPickerOpen(false);
          if (activeTrip) {
            updateActiveMeta(activeTrip.id, (cur) => ({ ...cur, startDate: d }));
            offerTripAlerts();
          }
        }}
      />

      {/* Trip switcher: every trip, rename, new trip */}
      <SwitcherHost ref={switcherRef}>
        {() => (
        <>
        {/* the haze covers the whole screen, round the sides of the sheet too (iPad: only a strip at the left and bottom
            was dimmed, QA 12 Dec) */}
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} style={StyleSheet.absoluteFill} onPress={() => setSwitcherOpen(false)} />
        <View
          style={{
            backgroundColor: sc.pageBg,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            padding: 18,
            paddingBottom: insets.bottom + 16,
            maxHeight: '80%',
            width: '100%',
            maxWidth: 620,
            alignSelf: 'center',
          }}
        >
          <View style={styles.modalHead}>
            <Text style={[styles.modalTitle, { color: sc.ink }]}>{t('My trips')}</Text>
            <Pressable accessibilityRole="button" onPress={() => setSwitcherOpen(false)} hitSlop={10} accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={22} color={sc.ink} />
            </Pressable>
          </View>
          {/* the trips and the demo controls scroll together: with the demo controls fixed under the list, the list
              shrank to nothing on the folded Duo (Oliver 11 Dec: "My trips lists no trips") */}
          <ScrollView style={{ marginTop: 6, flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {sortedTrips.map((trip) => {
              const on = trip.id === activeTrip?.id;
              const editing = renaming?.id === trip.id;
              return (
                <View
                  key={trip.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    marginBottom: 8,
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: on ? sc.orange : sc.cardBorder,
                    backgroundColor: sc.cardBg,
                  }}
                >
                  {editing ? (
                    <TextInput
                      value={renaming.name}
                      onChangeText={(v) => setRenaming({ id: trip.id, name: v })}
                      autoFocus
                      selectTextOnFocus
                      returnKeyType="done"
                      maxLength={60}
                      onSubmitEditing={() => {
                        const n = renaming.name.trim();
                        if (n) renameTripCollection(trip.id, n);
                        setRenaming(null);
                      }}
                      style={[styles.input, { flex: 1, marginVertical: 0, backgroundColor: sc.pillBg, borderColor: sc.cardBorder, color: sc.ink }]}
                      accessibilityLabel={t('Trip name')}
                    />
                  ) : (
                    <Pressable
                      style={{ flex: 1, minWidth: 0 }}
                      onPress={() => {
                        lightImpact();
                        userPickedTripRef.current = true;
              setSelectedTripId(trip.id);
                        setSwitcherOpen(false);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={{ color: sc.ink, fontSize: 16, fontWeight: '800' }} numberOfLines={1}>
                        {trip.name}
                      </Text>
                      <Text style={{ color: sc.sub, fontSize: 13, marginTop: 2 }}>
                        {trip.id === SHOWCASE_TRIP_ID ? `${t('Demo trip')} · ` : ''}
                        {trip.hotelIds.length} {trip.hotelIds.length === 1 ? t('hotel') : t('hotels')}
                        {on ? ` · ${t('Open now')}` : ''}
                      </Text>
                    </Pressable>
                  )}
                  {editing ? (
                    <Pressable
                      onPress={() => {
                        lightImpact();
                        const n = renaming.name.trim();
                        if (n) renameTripCollection(trip.id, n);
                        setRenaming(null);
                      }}
                      style={[styles.doneBtn, { backgroundColor: sc.orange }]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.doneBtnText}>{t('Save')}</Text>
                    </Pressable>
                  ) : (
                    <Pressable accessibilityRole="button"
                      onPress={() => {
                        lightImpact();
                        setRenaming({ id: trip.id, name: trip.name });
                      }}
                      hitSlop={8}
                      style={[styles.miniBtn, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                      accessibilityLabel={`${t('Rename')} ${trip.name}`}
                    >
                      <Ionicons name="pencil" size={15} color={sc.ink} />
                    </Pressable>
                  )}
                  {!editing ? (
                    <Pressable accessibilityRole="button"
                      onPress={() => {
                        if (trip.id === SHOWCASE_TRIP_ID) {
                          lightImpact();
                          deleteTripCollection(trip.id);
                          showToast(t('Demo trip hidden. Bring it back below or on Home any time.'));
                        } else {
                          handleDeleteTrip(trip);
                        }
                      }}
                      hitSlop={8}
                      style={[styles.miniBtn, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                      accessibilityLabel={trip.id === SHOWCASE_TRIP_ID ? t('Hide the demo trip') : `${t('Delete')} ${trip.name}`}
                    >
                      <Ionicons name={trip.id === SHOWCASE_TRIP_ID ? 'eye-off-outline' : 'trash-outline'} size={15} color={sc.muted} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            <Pressable
              onPress={() => {
                lightImpact();
                setSwitcherOpen(false);
                setTimeout(() => setCreateOpen(true), 300);
              }}
              style={[styles.primaryCta, { backgroundColor: sc.orange, marginTop: 6 }]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryCtaText}>+ {t('New trip')}</Text>
            </Pressable>
            {/* Demo trip and demo flight: hide them, bring them back, play the flight; the board opens once the sheet has gone */}
            <DemoControls compact onBeforeBoard={() => setSwitcherOpen(false)} />
          </ScrollView>
        </View>
        </View>
        </>
        )}
      </SwitcherHost>
      <BookingImportModal
        visible={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportInitial(null);
        }}
        hotels={hotels}
        tripName={activeTrip?.name}
        initialText={importInitial?.text}
        initialLabel={importInitial?.label}
        onApply={(items) => void applyImportWithRoutes(items)}
      />

      {activeTrip && schedule.length > 0 ? (
        <TripShareCardModal
          visible={shareCardOpen}
          onClose={() => setShareCardOpen(false)}
          tripName={activeTrip.name}
          startDateIso={startDateIso}
          schedule={schedule}
          legsByPair={activeMeta.legsByPair}
          totalNights={totalNights}
          estimatedTotal={estimatedTotal}
          estimatedTotalLabel={estimatedTotalLocal != null ? fmtLocal(estimatedTotalLocal) : null}
          avgOdds={avgOdds}
        />
      ) : null}

      <Modal visible={zonePickerOpen} transparent animationType="fade" onRequestClose={() => setZonePickerOpen(false)}>
        <Pressable accessibilityRole="button" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 22 }} onPress={() => setZonePickerOpen(false)}>
          <Pressable accessibilityRole="button" style={{ backgroundColor: sc.cardBg, borderRadius: 20, padding: 16, maxHeight: '80%', maxWidth: 460, width: '100%', alignSelf: 'center' }}>
            <Text style={{ color: sc.ink, fontSize: 18, fontWeight: '900', marginBottom: 4 }}>{t('Your home time')}</Text>
            <Text style={{ color: sc.sub, fontSize: 13, marginBottom: 10 }}>
              {t('Flights show the local time where you land and the time at home.')}
            </Text>
            <ScrollView>
              {HOME_ZONES.map((z) => (
                <Pressable accessibilityRole="button"
                  key={z.zone}
                  onPress={() => {
                    lightImpact();
                    void setHomeTimeZone(z.zone);
                    setZonePickerOpen(false);
                  }}
                  style={{ paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <Text style={{ color: sc.ink, fontSize: 15, fontWeight: z.zone === homeZone ? '800' : '500' }}>{z.label}</Text>
                  {z.zone === homeZone ? <Ionicons name="checkmark" size={18} color={sc.orange} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Create New Trip Modal */}
      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={() => setCreateOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: sc.pageBg, borderColor: sc.cardBorder }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: sc.ink }]}>New Trip</Text>
              <Pressable accessibilityRole="button" onPress={() => setCreateOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={sc.ink} />
              </Pressable>
            </View>

            <TextInput
              value={newTripName}
              onChangeText={setNewTripName}
              placeholder="e.g. Thailand Island Hopping"
              placeholderTextColor={sc.muted}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCreateTrip}
              style={[styles.input, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder, color: sc.ink }]}
            />

            <Text style={[styles.monthLabel, { color: sc.sub }]}>Target travel month (optional):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.monthStrip}>
              {MONTHS.map((m) => {
                const on = newTripMonth === m;
                return (
                  <Pressable accessibilityRole="button"
                    key={m}
                    onPress={() => setNewTripMonth(on ? undefined : m)}
                    style={[
                      styles.monthChip,
                      { backgroundColor: on ? sc.orange : sc.cardBg, borderColor: on ? sc.orange : sc.cardBorder },
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: on ? '#FFFFFF' : sc.ink }]}>
                      {getMonthShortName(m)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable accessibilityRole="button"
              onPress={handleCreateTrip}
              disabled={!newTripName.trim()}
              style={[
                styles.primaryCta,
                { backgroundColor: sc.orange, opacity: newTripName.trim() ? 1 : 0.45, marginTop: 4 },
              ]}
            >
              <Text style={styles.primaryCtaText}>Create & Pick Hotels →</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Transport leg editor (its own component: typing doesn't re-render the whole trip) */}
      <LegEditorSheet
        seed={legSeed}
        base={legEditor?.base}
        homeZone={homeZone}
        onChangeHomeZone={(z) => void setHomeTimeZone(z)}
        onSave={saveLeg}
        onClear={clearLegEditor}
        onClose={() => setLegEditor(null)}
        colors={{ ...sc, accent: stripColors.accent }}
        curSymbol={curSymbol}
        costToUsd={(n) => convertToUsd(n, currency, fxRates)}
      />

      {undo ? (
        // above the floating tab bar (retest 12 Dec: at 110 pt it sat behind the iPhone tab bar, so no Undo was seen)
        <View style={[styles.undoBar, { bottom: Math.max(110, insets.bottom + 120), zIndex: 90, elevation: 30 }]} pointerEvents="box-none">
          <View style={[styles.undoInner, { backgroundColor: isDark ? '#F5F2EC' : '#1B1A17' }]}>
            <Text style={{ flex: 1, color: isDark ? dkTone('#1B1A17') : '#FFFFFF', fontWeight: '800', fontSize: 13.5 }} numberOfLines={1}>
              {undo.label}
            </Text>
            <Pressable
              onPress={() => {
                lightImpact();
                undo.run();
                setUndo(null);
              }}
              hitSlop={10}
              accessibilityRole="button"
            >
              <Text style={{ color: sc.orange, fontWeight: '900', fontSize: 14 }}>{t('Undo')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Nightly Rate Modal */}
      <Modal
        visible={Boolean(rateEditor)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setRateEditor(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={() => setRateEditor(null)} />
          {rateEditor ? (
            <View style={[styles.modalCard, { backgroundColor: sc.pageBg, borderColor: sc.cardBorder }]}>
              <View style={styles.modalHead}>
                <Text style={[styles.modalTitle, { color: sc.ink }]} numberOfLines={1}>
                  Nightly Rate ({curSymbol.trim()} {currency})
                </Text>
                <Pressable accessibilityRole="button" onPress={() => setRateEditor(null)} hitSlop={10}>
                  <Ionicons name="close" size={22} color={sc.ink} />
                </Pressable>
              </View>
              <Text style={[styles.sub, { color: sc.sub }]}>{rateEditor.hotel.name}</Text>
              {(() => {
                const st = schedule.find((x) => x.hotel.id === rateEditor.hotel.id);
                if (!st) return null;
                return (
                  <View style={{ gap: 6 }}>
                    {st.liveRate ? (
                      <View style={{ backgroundColor: sc.okBg, borderRadius: 12, padding: 10 }}>
                        <LivePriceBreakdown rate={st.liveRate} adults={2} rangeLabel={`${st.rangeLabel}`} dark={scDark} />
                      </View>
                    ) : (
                      <Text style={[styles.sub, { color: sc.sub }]}>
                        {rateEditor.hotel.nuiteeHotelId
                          ? `${t('No live price yet for')} ${st.rangeLabel} (${st.nights}n).`
                          : `${t('This stop is')} ${st.rangeLabel} (${st.nights}n). ${t('Live prices aren\'t available for this hotel, so type the nightly rate you were quoted.')}`}
                      </Text>
                    )}
                    {rateEditor.hotel.nuiteeHotelId ? (
                      <Pressable
                        onPress={() => {
                          lightImpact();
                          void fetchLiveRatesForTrip(true);
                        }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 }}
                        accessibilityRole="button"
                      >
                        <Ionicons name="refresh" size={15} color={sc.orange} />
                        <Text style={{ color: sc.orange, fontWeight: '800', fontSize: 14 }}>
                          {fetchingLive ? t('Checking live prices') : t('Get the live price again')}
                        </Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => {
                        lightImpact();
                        const h = rateEditor.hotel;
                        const own = isOwnSiteUrl(h.bookingUrl);
                        const d = { checkin: st.checkIn, checkout: st.checkOut, adults: 2 };
                        const url = !own && h.bookingUrl
                          ? datedBookingUrl(h.bookingUrl, d)
                          : bookingComSearchUrl([h.name, h.location, h.country].filter(Boolean).join(', '), d);
                        void openExternalUrl(url);
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 }}
                      accessibilityRole="link"
                    >
                      <Ionicons name="open-outline" size={15} color={sc.orange} />
                      <Text style={{ color: sc.orange, fontWeight: '800', fontSize: 14 }}>
                        {t('See rooms and book for these dates')}
                      </Text>
                    </Pressable>
                    <Text style={[styles.sub, { color: sc.sub }]}>
                      {t('Booked or quoted a different price? Type your nightly rate below and the trip uses it instead.')}
                    </Text>
                    <Pressable
                      onPress={() => {
                        lightImpact();
                        setRateEditor(null);
                        router.push({
                          pathname: '/hotel/[id]',
                          params: { id: baseHotelId(rateEditor.hotel.id), when: exactDatesKey(st.checkIn, st.checkOut) },
                        });
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 }}
                      accessibilityRole="button"
                    >
                      <Ionicons name="calendar-outline" size={15} color={sc.orange} />
                      <Text style={{ color: sc.orange, fontWeight: '800', fontSize: 14 }}>
                        {t('Check live prices for any dates')}
                      </Text>
                    </Pressable>
                  </View>
                );
              })()}
              <TextInput
                value={rateEditor.rate}
                onChangeText={(v) => setRateEditor({ ...rateEditor, rate: v })}
                placeholder="e.g. 650"
                placeholderTextColor={sc.muted}
                keyboardType="numeric"
                onSubmitEditing={saveRateEditor}
                style={[styles.input, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder, color: sc.ink }]}
              />
              <Pressable accessibilityRole="button" onPress={saveRateEditor} style={[styles.primaryCta, { backgroundColor: sc.orange }]}>
                <Text style={styles.primaryCtaText}>Save Rate</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* Hotel Picker Modal */}
      <Modal
        visible={pickerOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View
          style={[
            styles.pickerRoot,
            {
              backgroundColor: sc.pageBg,
              paddingTop: Math.max(insets.top, 16),
              paddingBottom: insets.bottom + 12,
              // keep clear of side status rails (iPhone Duo / landscape)
              paddingLeft: 16 + Math.max(insets.left, railInsets.left),
              paddingRight: 16 + Math.max(insets.right, railInsets.right),
            },
          ]}
        >
          <View style={styles.pickerHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: sc.deep }]}>ADD TO {activeTrip?.name.toUpperCase() || 'TRIP'}</Text>
              <Text style={[styles.modalTitle, { color: sc.ink }]}>Pick Hotels</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setPickerOpen(false)} style={[styles.doneBtn, { backgroundColor: sc.orange }]}>
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </View>

          <View style={[styles.searchBox, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
            <Ionicons name="search" size={17} color={sc.muted} />
            <TextInput
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder={`Search ${hotels.length ? hotels.length.toLocaleString('en-GB') + ' ' : ''}luxury hotels, cities, brands...`}
              placeholderTextColor={sc.muted}
              style={[styles.searchInput, { color: sc.ink }]}
              clearButtonMode="while-editing"
            />
          </View>

          <FlatList
            data={pickerResults}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.pickerList}
            // a search with no hotels said nothing at all (final test 12 Dec, iPhone): say so
            ListEmptyComponent={
              pickerSearch.trim() ? (
                <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 6 }}>
                  <Ionicons name="search" size={26} color={sc.sub} />
                  <Text style={{ color: sc.ink, fontSize: 17, fontWeight: '800', textAlign: 'center' }}>{t('No hotels match')}</Text>
                  <Text style={{ color: sc.sub, fontSize: 14, textAlign: 'center' }}>{t('Try the hotel name, a town or a country')}</Text>
                </View>
              ) : undefined
            }
            renderItem={({ item: h }) => {
              const inTrip = Boolean(activeTrip?.hotelIds.includes(h.id));
              const odds = computeStayOdds(h).greatStayOdds;
              const bestSeason = activeTrip?.targetMonth ? isBestInMonth(h, activeTrip.targetMonth) : null;
              return (
                <Pressable accessibilityRole="button"
                  onPress={() => {
                    if (!activeTrip) return;
                    lightImpact();
                    toggleHotelInCollection(activeTrip.id, h.id);
                  }}
                  style={[
                    styles.pickerRow,
                    {
                      backgroundColor: inTrip ? sc.cardBg : sc.pillBg,
                      borderColor: inTrip ? sc.orange : sc.cardBorder,
                    },
                  ]}
                >
                  {resolveHotelPhotoSource(h.id, h.thumbnail) ? (
                    <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={styles.pickerThumb} />
                  ) : (
                    <View style={[styles.pickerThumb, { backgroundColor: sc.cardBg }]} />
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[styles.pickerName, { color: sc.ink }]} numberOfLines={1}>
                      {h.name}
                    </Text>
                    <Text style={[styles.pickerMeta, { color: sc.sub }]} numberOfLines={1}>
                      {[h.location, h.country].filter(Boolean).join(", ")}
                      {odds != null ? ` · ${odds}% StayOdds` : ''}
                    </Text>
                    {bestSeason !== null ? (
                      <Text style={{ fontSize: 11, fontWeight: '700', color: bestSeason ? sc.okText : sc.warnText }}>
                        {bestSeason ? '✓ Best season for trip month' : '⚠ Off-peak for trip month'}
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.pickerToggle,
                      { backgroundColor: inTrip ? sc.orange : sc.cardBg, borderColor: inTrip ? sc.orange : sc.cardBorder },
                    ]}
                  >
                    <Ionicons name={inTrip ? 'checkmark' : 'add'} size={16} color={inTrip ? '#FFFFFF' : sc.deep} />
                    <Text style={[styles.pickerToggleText, { color: inTrip ? '#FFFFFF' : sc.deep }]}>
                      {inTrip ? 'Added' : 'Add'}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>

      {/* Currency Dropdown Modal */}
      <Modal
        visible={currencyMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCurrencyMenuOpen(false)}
      >
        <Pressable accessibilityRole="button" style={styles.modalBackdrop} onPress={() => setCurrencyMenuOpen(false)}>
          <Pressable accessibilityRole="button"
            style={[styles.modalCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}
            onPress={() => {}}
          >
            <Text style={[styles.modalTitle, { color: sc.ink }]}>Select Currency</Text>
            <Text style={[styles.sub, { color: sc.sub }]}>
              Live exchange rates applied to hotel rates, transport legs, and exports.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TRIP_CURRENCIES.map((c) => {
                const on = currency === c.code;
                return (
                  <Pressable accessibilityRole="button"
                    key={c.code}
                    onPress={() => {
                      selectCurrency(c.code);
                      setCurrencyMenuOpen(false);
                    }}
                    style={[
                      styles.monthChip,
                      {
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        backgroundColor: on ? sc.orange : sc.pillBg,
                        borderColor: on ? sc.orange : sc.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: on ? '#FFFFFF' : sc.ink }]}>{c.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Travel Month Dropdown Modal */}
      <Modal
        visible={monthMenuOpen && Boolean(activeTrip)}
        transparent
        animationType="fade"
        onRequestClose={() => setMonthMenuOpen(false)}
      >
        <Pressable accessibilityRole="button" style={styles.modalBackdrop} onPress={() => setMonthMenuOpen(false)}>
          <Pressable accessibilityRole="button"
            style={[styles.modalCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}
            onPress={() => {}}
          >
            <Text style={[styles.modalTitle, { color: sc.ink }]}>Travel Month</Text>
            <Text style={[styles.sub, { color: sc.sub }]}>
              Highlights best weather season badges for each stop.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pressable accessibilityRole="button"
                onPress={() => {
                  if (activeTrip) setTripMonth(activeTrip.id, undefined);
                  setMonthMenuOpen(false);
                }}
                style={[
                  styles.monthChip,
                  {
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    backgroundColor: !activeTrip?.targetMonth ? sc.orange : sc.pillBg,
                    borderColor: !activeTrip?.targetMonth ? sc.orange : sc.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.monthChipText, { color: !activeTrip?.targetMonth ? '#FFFFFF' : sc.ink }]}>
                  Any month
                </Text>
              </Pressable>
              {MONTHS.map((m) => {
                const on = activeTrip?.targetMonth === m;
                return (
                  <Pressable accessibilityRole="button"
                    key={m}
                    onPress={() => {
                      if (activeTrip) setTripMonth(activeTrip.id, m);
                      setMonthMenuOpen(false);
                    }}
                    style={[
                      styles.monthChip,
                      {
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        backgroundColor: on ? sc.orange : sc.pillBg,
                        borderColor: on ? sc.orange : sc.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: on ? '#FFFFFF' : sc.ink }]}>
                      {getMonthShortName(m)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Export & More Action Sheet Modal */}
      <Modal
        visible={actionsMenuOpen && Boolean(activeTrip)}
        transparent
        animationType="fade"
        onRequestClose={() => setActionsMenuOpen(false)}
      >
        <Pressable accessibilityRole="button" style={styles.modalBackdrop} onPress={() => setActionsMenuOpen(false)}>
          <Pressable accessibilityRole="button"
            style={[styles.modalCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder, gap: 10 }]}
            onPress={() => {}}
          >
            <Text style={[styles.modalTitle, { color: sc.ink }]}>{t('Export & trip options')}</Text>

            <Pressable
              onPress={() => {
                setActionsMenuOpen(false);
                if (activeTrip) setRenaming({ id: activeTrip.id, name: activeTrip.name });
                setSwitcherOpen(true);
              }}
              style={[styles.secondaryCta, { justifyContent: 'flex-start', paddingVertical: 13, backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
              accessibilityRole="button"
            >
              <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>{t('Rename trip · All my trips · New trip')}</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setActionsMenuOpen(false);
                setSyncOpen(true);
              }}
              style={[
                styles.secondaryCta,
                { justifyContent: 'flex-start', paddingVertical: 13, backgroundColor: sc.pillBg, borderColor: sc.cardBorder },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>
                {t('Share to plan together · Sync my devices')}
              </Text>
            </Pressable>

            <Pressable accessibilityRole="button"
              onPress={() => {
                setActionsMenuOpen(false);
                setImportInitial(null);
                setImportOpen(true);
              }}
              style={[
                styles.secondaryCta,
                { justifyContent: 'flex-start', paddingVertical: 13, backgroundColor: sc.pillBg, borderColor: sc.cardBorder },
              ]}
            >
              <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>
                {t('Import bookings (email, screenshot, calendar)')}
              </Text>
            </Pressable>

            <Pressable accessibilityRole="button"
              disabled={!schedule.length}
              onPress={() => {
                setActionsMenuOpen(false);
                handleCalendarExport();
              }}
              style={[
                styles.secondaryCta,
                {
                  justifyContent: 'flex-start',
                  paddingVertical: 13,
                  backgroundColor: sc.pillBg,
                  borderColor: sc.cardBorder,
                  opacity: schedule.length ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>
                {calendarAvailable() ? t('Add to calendar') : t('Save to calendar (.ics)')}
              </Text>
            </Pressable>

            {Platform.OS === 'ios' || Platform.OS === 'android' ? (
              <Pressable accessibilityRole="button"
                disabled={!schedule.length}
                onPress={() => {
                  setActionsMenuOpen(false);
                  handleLiveCountdown();
                }}
                style={[
                  styles.secondaryCta,
                  {
                    justifyContent: 'flex-start',
                    paddingVertical: 13,
                    backgroundColor: sc.pillBg,
                    borderColor: sc.cardBorder,
                    opacity: schedule.length ? 1 : 0.45,
                  },
                ]}
              >
                <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>
                  {Platform.OS === 'ios' ? 'Check-in countdown on Lock Screen' : 'Check-in countdown notification'}
                </Text>
              </Pressable>
            ) : null}

            <Pressable accessibilityRole="button"
              disabled={!schedule.length}
              onPress={() => {
                setActionsMenuOpen(false);
                handleItineraryExport();
              }}
              style={[
                styles.secondaryCta,
                {
                  justifyContent: 'flex-start',
                  paddingVertical: 13,
                  backgroundColor: sc.pillBg,
                  borderColor: sc.cardBorder,
                  opacity: schedule.length ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>
                {t('Share text itinerary ({currency})', { currency })}
              </Text>
            </Pressable>

            <Pressable accessibilityRole="button"
              disabled={orderedStopHotels.length < 2}
              onPress={() => {
                setActionsMenuOpen(false);
                handleCompareTrip();
              }}
              style={[
                styles.secondaryCta,
                {
                  justifyContent: 'flex-start',
                  paddingVertical: 13,
                  backgroundColor: sc.pillBg,
                  borderColor: sc.cardBorder,
                  opacity: orderedStopHotels.length >= 2 ? 1 : 0.45,
                },
              ]}
            >
              <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5 }]}>
                {t('Compare stops side by side')}
              </Text>
            </Pressable>

            <Pressable accessibilityRole="button"
              onPress={() => {
                setActionsMenuOpen(false);
                if (activeTrip) handleDeleteTrip(activeTrip);
              }}
              style={[
                styles.secondaryCta,
                {
                  justifyContent: 'flex-start',
                  paddingVertical: 13,
                  backgroundColor: sc.pillBg,
                  borderColor: sc.cardBorder,
                },
              ]}
            >
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
              <Text style={[styles.secondaryCtaText, { color: '#DC2626', fontSize: 14.5 }]}>
                {t('Delete trip')}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { flex: 1 },
  content: { paddingTop: 10, gap: 12, maxWidth: 1180, width: '100%', alignSelf: 'center' },
  topMapHero: { width: '100%', position: 'relative' },
  topMapBounceFill: {
    position: 'absolute',
    top: -260,
    left: 0,
    right: 0,
    height: 260,
  },
  floatingTabsOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  floatingPillShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  glanceChip: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 260,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 17, 23, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  glanceChipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5, flexShrink: 1 },
  floatingTopStack: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 20,
  },
  mapSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(26, 24, 22, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    maxWidth: 460,
  },
  mapSearchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
    padding: 0,
  },
  mapSearchDropdown: {
    marginTop: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(26, 24, 22, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
    maxWidth: 460,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  mapSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
  },
  mapSearchTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  mapSearchSub: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11.5,
    marginTop: 1,
  },
  mapSearchAddBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  mapSearchAddText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  floatingGlassSheet: {
    position: 'absolute',
    zIndex: 25,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.42,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  floatingSheetHandleZone: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 6,
    gap: 6,
  },
  grabberHit: {
    alignItems: 'center',
    paddingVertical: 5,
  },
  floatingSheetScroll: {
    flex: 1,
  },
  floatingSheetScrollContent: {
    paddingHorizontal: 14,
    paddingBottom: 18,
    gap: 12,
  },
  topMapSheet: {
    marginTop: -28,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingTop: 12,
  },
  sheetGrabber: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.42)',
    alignSelf: 'center',
  },
  glassTripHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  glassTripTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  glassTripSub: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  glassTripOdds: {
    color: '#FF7A47',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.7,
    lineHeight: 26,
  },
  glassTripTotal: {
    color: '#86EFAC',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  circleActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 6,
  },
  circleActionItem: {
    alignItems: 'center',
    gap: 6,
  },
  circleActionBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  circleActionCode: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  circleActionLabel: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11.5,
    fontWeight: '700',
  },
  sheetInner: {
    maxWidth: 1040,
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  headerBlock: { gap: 2 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  h1: { fontSize: 26, fontWeight: '900', letterSpacing: -0.6, lineHeight: 31 },
  sub: { fontSize: 13.5, lineHeight: 19 },
  tripTabs: { gap: 8, paddingVertical: 2 },
  tripPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 220,
  },
  tripPillText: { fontSize: 13.5, fontWeight: '800', flexShrink: 1 },
  tripCountBadge: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 999 },
  tripCountText: { fontSize: 11.5, fontWeight: '800' },
  newTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  newTripBtnText: { fontSize: 13.5, fontWeight: '800' },
  emptyCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 14, alignItems: 'center' },
  emptyIconWrap: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.3, textAlign: 'center' },
  emptySub: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 440 },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  starterHeading: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 6 },
  starterStack: { width: '100%', gap: 10 },
  starterGridWide: { width: '100%', flexDirection: 'row', gap: 10 },
  starterCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  starterTitle: { fontSize: 15, fontWeight: '800' },
  starterSub: { fontSize: 12.5 },
  starterTap: { fontSize: 12.5, fontWeight: '800', marginTop: 4 },
  summaryCard: { borderRadius: 20, borderWidth: 1, padding: 11, gap: 8 },
  heroStatsGrid: { flexDirection: 'row', gap: 8 },
  heroStatTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 1,
    justifyContent: 'center',
  },
  heroStatBig: { fontSize: 26, fontWeight: '900', letterSpacing: -0.8, lineHeight: 28 },
  heroPriceBig: { fontSize: 22, fontWeight: '900', letterSpacing: -0.6, lineHeight: 26 },
  heroStatLbl: { fontSize: 11, fontWeight: '900', letterSpacing: 0.8, marginTop: 1 },
  heroStatSub: { fontSize: 11, fontWeight: '600' },
  summaryTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  summaryEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.0 },
  summaryTitle: { fontSize: 18, fontWeight: '900', letterSpacing: -0.3, marginTop: 1 },
  avgOddsBox: { alignItems: 'flex-end' },
  avgOddsNum: { fontSize: 26, fontWeight: '900', letterSpacing: -0.8, lineHeight: 28 },
  avgOddsLbl: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  metaBarRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  dateStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  dateStepBtn: { padding: 2 },
  dateStepText: { fontSize: 12, fontWeight: '800' },
  weekPill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 999, marginLeft: 2 },
  weekPillText: { fontSize: 11, fontWeight: '800' },
  statPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  statPillText: { fontSize: 12, fontWeight: '700' },
  monthLabel: { fontSize: 12, fontWeight: '600' },
  monthStrip: { gap: 5, paddingVertical: 1 },
  monthChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  monthChipText: { fontSize: 12, fontWeight: '800' },
  modeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  modeChipText: { fontSize: 12.5, fontWeight: '800' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 1 },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  primaryCtaText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  secondaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryCtaText: { fontSize: 13, fontWeight: '800' },
  iconActionBtn: { width: 40, height: 40, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  toastText: { fontSize: 12.5, fontWeight: '800' },
  undoBar: { position: 'absolute', left: 16, right: 16, bottom: 110, alignItems: 'center' },
  undoInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    maxWidth: 480,
    width: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  splitColumns: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  leftMapCol: { flex: 0.95, gap: 12 },
  rightTimelineCol: { flex: 1.05 },
  budgetCard: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 8 },
  budgetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetLbl: { fontSize: 13, fontWeight: '600' },
  budgetVal: { fontSize: 13.5, fontWeight: '800' },
  budgetTotalRow: { paddingTop: 8, marginTop: 2, borderTopWidth: 1 },
  budgetTotalLbl: { fontSize: 14, fontWeight: '900' },
  budgetTotalVal: { fontSize: 17, fontWeight: '900' },
  emptyStops: { borderRadius: 20, borderWidth: 1, padding: 20, alignItems: 'center', gap: 6 },
  emptyStopsTitle: { fontSize: 16, fontWeight: '800' },
  emptyStopsSub: { fontSize: 13.5, textAlign: 'center', lineHeight: 19 },
  timelineWrap: { gap: 0 },
  stopCard: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 11 },
  stopTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  stopBadgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stopBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  stopBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  dateRangeText: { fontSize: 12, fontWeight: '800' },
  seasonBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  seasonBadgeText: { fontSize: 11, fontWeight: '800' },
  bestMonthsHint: { fontSize: 11.5, fontWeight: '700' },
  stopMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stopThumb: { width: 74, height: 64, borderRadius: 12 },
  stopName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  stopMeta: { fontSize: 12.5 },
  // the pill shrinks and wraps inside the name column so the edit mark never runs into the score (Oliver 11 Dec)
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3, maxWidth: '100%', paddingRight: 14 },
  stopPrice: { fontSize: 12, fontWeight: '800' },
  stopOddsBox: { alignItems: 'flex-end', minWidth: 62 },
  stopOddsNum: { fontSize: 26, fontWeight: '900', letterSpacing: -0.8, lineHeight: 28 },
  stopOddsLbl: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  stopControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1, paddingHorizontal: 4, paddingVertical: 3, gap: 8 },
  stepperBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepperText: { fontSize: 13, fontWeight: '800', minWidth: 60, textAlign: 'center' },
  reorderGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  connectorWrap: { alignItems: 'center', paddingHorizontal: 14 },
  connectorLine: { width: 2, height: 10 },
  legCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  legIconBadge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  legTitle: { fontSize: 13.5, fontWeight: '800' },
  legAddTitle: { fontSize: 13, fontWeight: '800' },
  legMeta: { fontSize: 12, marginTop: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(12,10,8,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 12, maxWidth: 440, width: '100%', alignSelf: 'center' },
  modalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  modalTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  input: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14.5, fontWeight: '600' },
  pickerRoot: { flex: 1, paddingHorizontal: 16, gap: 12 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  doneBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  doneBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', padding: 0 },
  pickerList: { gap: 8, paddingBottom: 24 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, padding: 10 },
  pickerThumb: { width: 56, height: 48, borderRadius: 10 },
  pickerName: { fontSize: 14.5, fontWeight: '800' },
  pickerMeta: { fontSize: 12 },
  pickerToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  pickerToggleText: { fontSize: 12, fontWeight: '800' },
});

type SwitcherHandle = { open: () => void; close: () => void };
/**
 * The "My trips" switcher's own open state (QA 12 Dec: the trip-title chevron felt slow, and a tap while the map was
 * busy could be lost). Held here, opening it redraws only the switcher, not the planner with its map and every stop.
 */
const SwitcherHost = React.forwardRef<SwitcherHandle, { children: () => React.ReactNode }>(function SwitcherHost({ children }, ref) {
  const [open, setOpen] = useState(false);
  React.useImperativeHandle(ref, () => ({ open: () => setOpen(true), close: () => setOpen(false) }), []);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      {children()}
    </Modal>
  );
});
