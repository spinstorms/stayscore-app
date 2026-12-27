import { isTripShared, noteLocalChange, onSyncedMeta } from '../lib/sync';
import { isPastTrip, tripLeaves, tripStart } from '../lib/pastTrips';
import { countryFilter } from '../lib/countrySearch';
import { SyncShareModal } from './SyncShareModal';
import { SmoothShade } from './SmoothShade';
import { openExternalUrl } from '../lib/api';
import { buildFlightStatusUrl, checkStarlinkStatus } from '../lib/flights';
import { mapKitSafeArea } from './map/MapKitSafeProbe';
import { mapLeadingInsetSupported, resyncWidgetsAndWatch, setMapBottomInset, saveStaySchedule, widgetCity, widgetLogoKey, startAndroidLiveFlightNotification, startTripLiveActivity, widgetImageKey } from '../lib/widgetSync';
import { fmtNum } from '../lib/format';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from './SafeImage';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import { useFocusEffect, useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { visitFullPage } from '../lib/simpleHome';
import { FullPageBar } from './SimplePageBar';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, FlatList, PanResponder, PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { distanceKm, getCurrentLocation, getLocationStatus } from '../lib/nearby';
import { directionsToHotel } from '../lib/directionsSheet';
import { Modal } from './FadeModal';
import { Modal as SheetModal } from './SheetModal';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { getLanguage, t } from '../lib/i18n';
import { fmtRoadKm } from '../lib/units';
import { getBestMonths, getMonthShortName, isBestInMonth } from '../lib/insights';
import { useAdaptiveLayout, useAndroidBarSpace, useFoldablePosture, useRailInsets } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { TripCover } from './TripCover';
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
  allTripLegs,
  chainLegs,
  flightLegKey,
  legFlights,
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
import { WalletPassButton } from './WalletPassButton';
import FlightTimesStrip from './FlightTimesStrip';
import LegEditorSheet, { type LegEditorSeed } from './LegEditorSheet';
import { AddMyFlightSheet, type FlightSheetTarget } from './FlightsScreen';
import SwipeToDelete from './SwipeToDelete';
import { directionsDeepLink } from '../lib/directions';
import { lookupFlightRoute, primeFlightRoutes } from '../lib/flightLookup';
import { flightDuration } from '../lib/bookingImport';
import { HOME_ZONES, homeZoneLabel, legTimes, legTimesLine, setHomeTimeZone, useHomeTimeZone } from '../lib/homeTime';
import { DateRangePicker } from './DateRangePicker';
import { FeatureTip } from './FeatureTip';
import { SHOWCASE_ID, withShowcaseDemo } from '../lib/demoTrip';
import { openTravelBoards } from './TravelBoardsButton';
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
import { buildRecap, TripRecapButton, TripRecapModal } from './TripRecap';
import { tripCardColors } from './trips/tripCardColors';
import { journeyWeatherStops, weatherInputs } from './trips/TripWeatherCard';
import { TripFlightCard } from './trips/TripFlightCard';
import { tidyAllLegSlots } from '../lib/legSlots';
import { TripWeatherTeaser } from './weather/TripWeatherScreen';
import { Rise } from './Motion';
import { TripBagsCard } from './TripBagsCard';
import { openTripWeather } from '../lib/weatherDetail';
import { TripLine } from './trips/TripLine';
import { NextUpBlock, type NextUpFlight } from './trips/NextUpBlock';
import { StopRow } from './trips/StopRow';
import { StopControls } from './trips/StopControls';
import { LegRow } from './trips/LegRow';
import { TripActions } from './trips/TripActions';
import { dayMonth, nightsLabel, stayRange } from './trips/tripFormat';
import { addTripToCalendar, calendarAvailable } from '../lib/tripCalendar';
import { askTripAlertsOnce, willAskTripAlerts } from '../lib/localNotifications';
import { dkTone } from '../lib/appearance';
import { privateRef, privateText, usePrivacyFold } from '../lib/privacyFold';
import { Private } from './Private';
import { TripBookView } from './TripBookView';
import { regionCurrency, setUserCurrency } from '../lib/deviceCurrency';
import { journalWanted, setJournalChoice, setJournalExampleFrom, useJournalChoice } from '../lib/journalMode';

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
  const pick = parts.length <= 1 ? parts[0] || '' : parts.length >= 3 ? parts[parts.length - 2] : parts[0];
  // short names ("Mu Si", "Koh Chang") never break across lines: non-breaking spaces (Oliver 12 Dec)
  return pick.length <= 18 ? pick.replace(/ /g, '\u00A0') : pick;
}

/** Commands from the Trips toolbar (the side / top button on iPhone, iPad and Mac). */
export type TripsCommand = 'import' | 'new' | 'trips' | 'share' | 'weather';
const tripsCommandListeners = new Set<(c: TripsCommand) => void>();
/** a command sent before the planner was on screen (the features page opens it, then asks): run once it mounts */
let pendingTripsCommand: { c: TripsCommand; at: number } | null = null;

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

/** opens the planner's import, weather, share or trips panel even when the planner isn't mounted yet */
export function queueTripsCommand(c: TripsCommand) {
  visitFullPage('trips'); // its panels are on the full page
  pendingTripsCommand = { c, at: Date.now() };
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
  // nothing chosen yet: the phone's region, the same as Rate Scout and prices elsewhere (was always GBP; 12 Dec)
  const [currency, setCurrency] = useState<TripCurrencyCode>(() => regionCurrency());
  const [fxRates, setFxRates] = useState<Record<TripCurrencyCode, number>>(DEFAULT_USD_RATES);
  const [fxReady, setFxReady] = useState(false);

  // privacy fold: prices and booking refs masked while a foldable is partly closed (lib/privacyFold.ts)
  const { hidden: privHidden } = usePrivacyFold();
  const fmtMoney = (usd: number) => privateText(formatTripMoney(usd, currency, fxRates), privHidden);
  const curSymbol = getCurrencySymbol(currency);

  const selectCurrency = (next: TripCurrencyCode) => {
    lightImpact();
    setCurrency(next);
    setUserCurrency(next);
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
  // the trip's cover, like Tripsy's trip page (Oliver 15 Dec 2026): tap the trip's name
  const [coverOpen, setCoverOpen] = useState(false);

  // Compact dropdown modals (Currency, Month, Export/More)
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  // the trip switcher keeps its open state in SwitcherHost, so opening it doesn't redraw the whole planner first
  const switcherRef = useRef<SwitcherHandle>(null);
  const setSwitcherOpen = useCallback((v: boolean) => (v ? switcherRef.current?.open() : switcherRef.current?.close()), []);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  // the trip's weather in its own panel, from the rail (Oliver 14 Dec: the card under the stops was too hidden)
  const [weatherOpen, setWeatherOpen] = useState(false);
  // leaving the planner (to Flights, say) closes it, so it never sits over another screen
  useFocusEffect(useCallback(() => () => setWeatherOpen(false), []));
  // a panel asked for from another screen (the features page): open it once the planner is on screen
  useFocusEffect(
    useCallback(() => {
      const p = pendingTripsCommand;
      pendingTripsCommand = null;
      if (!p || Date.now() - p.at > 15000) return;
      const id = setTimeout(() => sendTripsCommand(p.c), 450);
      return () => clearTimeout(id);
    }, [])
  );
  useEffect(() => {
    const l = (c: TripsCommand) => {
      if (c === 'import') setImportOpen(true);
      else if (c === 'new') setCreateOpen(true);
      else if (c === 'share') setSyncOpen(true);
      else if (c === 'weather') setWeatherOpen(true);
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
  const linkParams = useLocalSearchParams<{ trip?: string; add?: string; weather?: string; edit?: string }>();
  useEffect(() => {
    const want = typeof linkParams.trip === 'string' ? linkParams.trip : '';
    if (want && tripCollections.some((c) => c.id === want)) {
      userPickedTripRef.current = true;
      setSelectedTripId(want);
    }
  }, [linkParams.trip, tripCollections]);
  // Flights' weather button opens the trip's weather here (14 Dec), once the trip is showing
  useEffect(() => {
    if (linkParams.weather !== '1') return;
    // clearing the param re-runs this effect, so the timer must not be cancelled by that (it was: the button only
    // opened the planner, Oliver 14 Dec)
    setTimeout(() => setWeatherOpen(true), 500);
    router.setParams({ weather: undefined } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkParams.weather]);
  // Flights' "Add a flight" opens the booking import here (13 Dec): email, screenshot or calendar
  useEffect(() => {
    if (linkParams.add !== 'flight') return;
    setImportInitial(null);
    setImportOpen(true);
    router.setParams({ add: undefined } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkParams.add]);

  // Trips in date order: the next one coming up first, then trips with no dates, then past trips (most recent first);
  // the example trip always last
  const sortedTrips = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const startOf = (c: TripCollection) => tripStart(metaMap[c.id]);
    const rank = (c: TripCollection) => {
      if (c.id === SHOWCASE_TRIP_ID) return 3;
      const st = startOf(c);
      if (!st) return 1;
      return isPastTrip(c, metaMap[c.id], todayIso) ? 2 : 0;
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
  // trips that are over leave the list and sit under "Past trips" (Oliver 26 Dec: Iceland and Norway "just sitting there")
  const pastTrips = useMemo(() => sortedTrips.filter((c) => c.id !== SHOWCASE_TRIP_ID && isPastTrip(c, metaMap[c.id])), [sortedTrips, metaMap]);
  const [pastOpen, setPastOpen] = useState(false);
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

  // every trip's journeys in their right places, for every trip and every flight (Oliver 19 Dec, Tromsø: LO 492 +
  // LO 1285 home sat in "Getting there"): from the airports by each stay, else the dates. Saved once when it moves.
  useEffect(() => {
    if (!metaReady || !hotelById.size) return;
    const ptsOf = (tripId: string) => {
      const trip = tripCollections.find((c) => c.id === tripId);
      if (!trip) return [];
      return orderedStopIds(trip.hotelIds, metaMap[tripId]?.order)
        .map((id) => hotelById.get(baseHotelId(id)) || hotelById.get(id))
        .filter((h): h is Hotel => !!h && Number.isFinite(h.lat as number) && Number.isFinite(h.lng as number))
        .map((h) => ({ lat: h.lat as number, lng: h.lng as number }));
    };
    const tidy = tidyAllLegSlots(metaMap, ptsOf);
    if (tidy !== metaMap) persistMeta((prev) => tidyAllLegSlots(prev, ptsOf));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metaReady, metaMap, hotelById, tripCollections]);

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
    const legs = allTripLegs(activeMeta);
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
  const { height: winH, fontScale } = useWindowDimensions();
  // One card (approved design, 12 Dec 2026): a left side panel on iPad, the open Duo and any landscape or wide screen,
  // a bottom sheet on a phone held upright
  const landscapePhone = winW > winH && winH < 520 && winW >= 560 && !embedded;
  const sideMode = !embedded && (winW >= 700 || landscapePhone);
  const sidePanelW = !sideMode ? null : landscapePhone ? Math.round(Math.min(380, Math.max(300, winW * 0.47))) : Math.round(Math.min(440, Math.max(350, winW * 0.4)));
  // a small screen (the folded Duo's cover screen either way up, a phone on its side, small phones): the card keeps to
  // the trip line, Next up, the first stops and Fly My Trip; the rest scrolls, and the map gets the room
  const compactCard = winH < 520 || (winW < 520 && winH < 760);

  const { hinge, isTabletop, isBook, foldGap, hingeAxis } = useFoldablePosture();
  // the card opens small on small screens and on any foldable's outer screen: a closed Pixel or Galaxy Fold is taller
  // than the Duo, so its size alone doesn't say it (Oliver 23 Dec)
  const opensSmall = !sideMode && (compactCard || (hinge != null && winW < 520));
  // the journal: picked from a tent board or ⋯ (any device), or held like a book where gravity can tell (lib/journalMode)
  const journalPick = useJournalChoice();
  const journalOn = journalWanted(journalPick, isBook, hingeAxis != null);
  // book posture (foldable held open like a book): the trip journal, one day across two pages (TripBookView).
  // "Full trip" on it goes back to this planner until the phone is folded again.
  const [bookOff, setBookOff] = useState(false);
  useEffect(() => {
    if (!isBook) setBookOff(false);
  }, [isBook]);
  useEffect(() => {
    if (journalPick === 'journal') setBookOff(false);
  }, [journalPick]);
  // Half-folded (tent or laptop pose): just the map with score-only pins. One tap on the chip brings the details back.
  const [glanceOff, setGlanceOff] = useState(false);
  useEffect(() => {
    if (!isTabletop) setGlanceOff(false);
  }, [isTabletop]);
  const tripGlance = isTabletop && !glanceOff;

  // the card's measured parts: the grab handle + trip line, Next up + the first stop, and the actions row. The phone's
  // sheet rests at exactly those (trip line, Next up, first stop, actions), so the map keeps the rest of the screen
  const [cardHeadH, setCardHeadH] = useState(0);
  // the card's list has been scrolled: a hairline and a soft fade under the trip header, so a row going under it
  // doesn't look sliced ("Ratchaprasong" / "96%" cut at the top, Oliver's folded Duo 12 Dec)
  const [cardScrolled, setCardScrolled] = useState(false);
  const [cardLeadH, setCardLeadH] = useState(0);
  // Next up on its own (0 when there is none)
  const [cardNextH, setCardNextH] = useState(0);
  const [cardActH, setCardActH] = useState(0);
  // the card's list at its full height: the side panel is only as tall as its content (iPad 13 upright left an empty
  // gap under the stops, QA 12 Dec), the map gets the room below it
  const [cardBodyH, setCardBodyH] = useState(0);
  const [settingsRowW, setSettingsRowW] = useState(0);
  const peekH = cardHeadH && cardActH ? cardHeadH + cardActH : 124;
  // bottom of the search bar (measured)
  const [topStackBottom, setTopStackBottom] = useState(0);
  // Android's bottom inset is exactly the taskbar / gesture bar, so the card sat right on it (Oliver 21 Dec, open Fold):
  // keep a 12 dp gap above it, as the home indicator's inset gives on iPhone
  const sheetBottomGap = Math.max(insets.bottom + (Platform.OS === 'android' ? 12 : 0), barSpace, 10);
  // the trip page's header and map are always dark: white status bar text while it's on screen, in light mode too
  // (Oliver 11 Dec, folded Duo: the clock was black on the dark header). See lib/useScreenStatusBar.ts.
  // the book-posture journal is a cream page in light mode: dark status bar text there (final QA 12 Dec: white on cream)
  useScreenStatusBar(embedded ? null : isDark ? 'light' : isBook && !bookOff ? 'dark' : hasTopMap ? 'light' : 'dark');
  const [screenFocused, setScreenFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, [])
  );
  // on a small screen the card opens at the trip line, Next up and the actions, so the map shows; the stops are a swipe
  // up (Oliver 23 Dec, folded Duo: "it takes up all the space")
  const midLeadH = opensSmall && cardNextH > 20 ? cardNextH : cardLeadH;
  const midWant = cardHeadH && cardLeadH && cardActH ? cardHeadH + midLeadH + 8 + cardActH : Math.round(winH * (opensSmall ? 0.34 : 0.48));
  const midH = isTabletop
    ? Math.max(240, Math.round(winH * 0.46) - Math.round(foldGap / 2))
    : Math.max(peekH + 60, Math.min(midWant, Math.round(winH * (compactCard ? 0.6 : 0.62))));
  // full: up to just under the toolbar (Import / More), counted from where the sheet really stands (above the tab bar)
  const [pageH, setPageH] = useState(0);
  const fullH = Math.max(landscapePhone ? 160 : 420, Math.round((pageH || winH) - sheetBottomGap - (Math.max(insets.top, 20) + 54)));
  const [sheetSnap, setSheetSnap] = useState<'peek' | 'mid' | 'full'>('mid');
  // left tall, then off to another tab: small screens come back to the opening height (a hotel page doesn't reset it)
  const segs = useSegments() as string[];
  const onOtherTab = segs[0] === '(tabs)' && !!segs[1] && segs[1] !== '(trips)';
  useEffect(() => {
    if (onOtherTab && opensSmall && !embedded) setSheetSnap('mid');
  }, [onOtherTab, opensSmall, embedded]);
  // folded, unfolded or turned: the card starts again at its opening height, not the tall or tiny one left on the other
  // screen (Oliver 23 Dec, Duo and Android folds)
  const cardShape = sideMode ? 'side' : winW < 520 ? 'small' : 'middle';
  const lastCardShape = useRef(cardShape);
  useEffect(() => {
    if (lastCardShape.current === cardShape) return;
    lastCardShape.current = cardShape;
    setSheetSnap('mid');
  }, [cardShape]);
  // the side panel: from level with the search bar to the foot of the page, full height, all of the trip in it
  const topStackY = Math.max(insets.top, 12) + (process.env.EXPO_OS === 'ios' && twoCol ? 62 : twoCol ? 10 : landscapePhone ? 10 : 58);
  const panelLeft = 10 + (embedded ? 0 : railInsets.left);
  // an app build whose map can't keep the panel out of its safe area (no leading inset): the panel stops short of the
  // foot so Apple's Maps logo and Legal link, in the bottom-left corner, stay in sight under it
  const legalUnderPanel = sideMode && Platform.OS === 'ios' && !mapLeadingInsetSupported();
  const panelMaxH = Math.max(200, Math.round((pageH || winH) - topStackY - sheetBottomGap - (legalUnderPanel ? 30 : 0)));
  const panelH = cardHeadH && cardActH && cardBodyH ? Math.min(panelMaxH, cardHeadH + cardBodyH + cardActH + 2) : panelMaxH;
  // Apple's Maps logo + Legal link: just above the bottom sheet's resting height; beside a side panel MapKit keeps the
  // panel out of its safe area (the leading inset, sent by TripRouteMap), so they sit in the corner right of it
  useFocusEffect(
    useCallback(() => {
      if (!hasTopMap) {
        setMapBottomInset(0);
        return;
      }
      if (sideMode && !tripGlance) {
        setMapBottomInset(0);
        return;
      }
      const sheetNow = sheetSnap === 'mid' ? Math.min(midH, fullH) : peekH;
      // MapKit adds this to its own safe area, which already holds the tab bar and home indicator
      const mkBottom = Platform.OS === 'ios' ? (mapKitSafeArea()?.bottom ?? insets.bottom) : 0;
      const gap = Math.max(0, sheetBottomGap - mkBottom);
      setMapBottomInset(tripGlance ? peekH + gap + 10 : Math.min(sheetNow, Math.round(winH * 0.6)) + gap + 10);
    }, [hasTopMap, peekH, sheetBottomGap, sideMode, tripGlance, winH, sheetSnap, midH, fullH, insets.bottom])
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

  // out and about on a trip day (Oliver 18 Dec 2026 in Tromsø: the map showed the whole trip, not where he was, what
  // was round him or the way back): tonight's hotel, and where the phone is, checked each minute while Trips is open.
  // Near the hotel (within 60 km) the map frames you both, with the blue dot and a Back to the hotel button.
  const todayIso = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const tonightHotel = useMemo(() => schedule.find((s) => s.checkIn <= todayIso && todayIso < s.checkOut)?.hotel ?? null, [schedule, todayIso]);
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!tonightHotel) return;
    let on = true;
    const look = async () => {
      const st = await getLocationStatus();
      if (st !== 'whenInUse' && st !== 'always') return;
      const at = await getCurrentLocation();
      // only a real move (150 m) changes the map, so it doesn't creep about under your finger
      if (on && at) setHere((prev) => (prev && distanceKm(prev, at) < 0.15 ? prev : at));
    };
    void look();
    const id = setInterval(look, 60_000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, [tonightHotel]);
  const nearHotel =
    here && tonightHotel && Number.isFinite(tonightHotel.lat as number) && Number.isFinite(tonightHotel.lng as number) && distanceKm(here, { lat: tonightHotel.lat as number, lng: tonightHotel.lng as number }) < 60
      ? tonightHotel
      : null;

  // the weather is a full page of its own now, like Apple Weather (Oliver 14 Dec: the card was boring)
  // plus the places the flights take you that aren't stays: a connection (Warsaw) and where the flight home lands
  // (Oliver 19 Dec, flying TOS to WAW to LHR: "I expect to see the weather in Warsaw"), in date order
  const weatherStops = useMemo(() => {
    const stays = schedule.map((it) => ({ hotel: it.hotel, checkIn: it.checkIn, checkOut: it.checkOut }));
    const today = new Date().toISOString().slice(0, 10);
    const all = [...weatherInputs(stays), ...journeyWeatherStops(activeMeta, stays, today)];
    return all.sort((a, b) => a.checkIn.localeCompare(b.checkIn) || (a.flight ? 1 : 0) - (b.flight ? 1 : 0));
  }, [schedule, activeMeta]);
  useEffect(() => {
    if (!weatherOpen) return;
    setWeatherOpen(false);
    openTripWeather(activeTrip?.name || t('Weather'), weatherStops);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weatherOpen]);

  // the flight / transfer from each stop to the next, for the book-mode journal
  const legsBetween = useMemo(
    () => orderedStopHotels.slice(0, -1).map((h, i) => activeMeta.legsByPair[legPairKey(h.id, orderedStopHotels[i + 1].id)]),
    [orderedStopHotels, activeMeta.legsByPair]
  );
  const bookJournal = journalOn && !bookOff && !embedded && Boolean(activeTrip) && schedule.length > 0;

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

  // Add a flight here opens the Flights tab's own sheet (Oliver 17 Dec: the trip planner couldn't find BA612
  // Heathrow to Tromsø when the Flights tab could; one way to add a flight, not two). It starts with the trip's
  // airports and date filled in and the flight goes straight into this slot.
  const [flightSheet, setFlightSheet] = useState<{ slot: 'pair' | 'arrival' | 'departure'; from: Hotel; to: Hotel; target: FlightSheetTarget } | null>(null);
  const stopDates = (id: string) => schedule.find((x) => x.hotel.id === id);
  const openFlightSheet = (slot: 'pair' | 'arrival' | 'departure', from: Hotel, to: Hotel, after?: TransportLeg) => {
    const name = activeTrip?.name || '';
    const where =
      slot === 'arrival'
        ? t('To {place}', { place: shortPlace(to.location) || to.location })
        : slot === 'departure'
        ? t('From {place}', { place: shortPlace(from.location) || from.location })
        : `${shortPlace(from.location) || from.location} → ${shortPlace(to.location) || to.location}`;
    // Oliver 19 Dec (Tromsø, flying home via Warsaw): never guess the far end (home); only the airport by the hotel
    const fromCode = slot === 'arrival' ? '' : airportNear(from);
    const toCode = slot === 'departure' ? '' : airportNear(to);
    const date = slot === 'arrival' ? stopDates(to.id)?.checkIn : stopDates(from.id)?.checkOut;
    // the next flight of a journey: from where the last one lands, that day, and the far end left open
    if (after) {
      setFlightSheet({ slot, from, to, target: { label: [name, t('Connecting flight')].filter(Boolean).join(' · '), fromCode: after.toCode || '', toCode: '', date: after.date || date || undefined } });
      return;
    }
    setFlightSheet({ slot, from, to, target: { label: [name, where].filter(Boolean).join(' · '), fromCode, toCode, date: date || undefined } });
  };

  const openLegEditor = (from: Hotel, to: Hotel, direct = false) => {
    lightImpact();
    const existing = activeMeta.legsByPair[legPairKey(from.id, to.id)];
    const dist = distanceKmBetween(from, to);
    const defaultMode: TransportMode = dist != null && dist < 80 ? 'transfer' : 'flight';
    if (!existing && !direct && defaultMode === 'flight') return openFlightSheet('pair', from, to);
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

  const openEndLegEditor = (slot: 'arrival' | 'departure', direct = false) => {
    if (!orderedStopHotels.length) return;
    lightImpact();
    const stop = slot === 'arrival' ? orderedStopHotels[0] : orderedStopHotels[orderedStopHotels.length - 1];
    const existing = slot === 'arrival' ? activeMeta.arrivalLeg : activeMeta.departureLeg;
    if (!existing && !direct) return openFlightSheet(slot, stop, stop);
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

  // Flights' empty Seat, Plane and Booking code spaces open that flight's editor here (Oliver 14 Dec), once its trip shows
  const editDone = useRef('');
  useEffect(() => {
    const want = typeof linkParams.edit === 'string' ? linkParams.edit : '';
    if (!want || editDone.current === want || !activeTrip || activeTrip.id !== linkParams.trip) return;
    const m = activeMeta;
    const is = (l?: TransportLeg) => !!l && flightLegKey(l) === want;
    let opened = false;
    if (is(m.arrivalLeg)) { openEndLegEditor('arrival'); opened = true; }
    else if (is(m.departureLeg)) { openEndLegEditor('departure'); opened = true; }
    else {
      const pair = Object.entries(m.legsByPair || {}).find(([, l]) => is(l));
      const [a, b] = pair ? pair[0].split('__') : [];
      const from = orderedStopHotels.find((h) => h.id === a);
      const to = orderedStopHotels.find((h) => h.id === b);
      if (from && to) { openLegEditor(from, to); opened = true; }
    }
    if (!opened) return;
    editDone.current = want;
    router.setParams({ edit: undefined } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkParams.edit, linkParams.trip, activeTrip?.id, activeMeta, orderedStopHotels]);

  const saveLeg = (
    raw: TransportLeg,
    target: { from: Hotel; to: Hotel; slot?: 'pair' | 'arrival' | 'departure' } | null = legEditor,
    /** 'add': a flight from Add a flight joins the one already there as a connection (Oliver 19 Dec: TOS to WAW, then
     * WAW to LHR, both on the way home); 'edit': the editor changes the first flight and keeps its connections */
    how: 'edit' | 'add' = 'edit',
  ) => {
    if (!activeTrip || !target) return;
    const key = legPairKey(target.from.id, target.to.id);
    const slot = target.slot || 'pair';
    updateActiveMeta(activeTrip.id, (cur) => {
      const old = slot === 'arrival' ? cur.arrivalLeg : slot === 'departure' ? cur.departureLeg : cur.legsByPair[key];
      const flying = (l?: TransportLeg) => !!l && (l.mode === 'flight' || l.mode === 'seaplane');
      const leg: TransportLeg =
        how === 'add' && old && flying(old) && flying(raw)
          ? chainLegs([old, raw])
          : how === 'edit' && old?.connections?.length && !raw.connections
          ? { ...raw, connections: old.connections }
          : raw;
      return slot === 'arrival'
        ? {
            ...cur,
            arrivalLeg: leg,
            // a trip with no start date starts the day the flight there leaves (Oliver 10 Dec: Iceland had BA800 on
            // 11 Dec but no start date, so its stop dates and place in the trip list were wrong)
            ...(!cur.startDate && leg.date && /^\d{4}-\d{2}-\d{2}$/.test(leg.date) ? { startDate: leg.date } : {}),
          }
        : slot === 'departure'
        ? { ...cur, departureLeg: leg }
        : { ...cur, legsByPair: { ...cur.legsByPair, [key]: leg } };
    });
    setLegEditor(null);
    setFlightSheet(null);
    showToast(t('Saved'));
    if (raw.date && raw.departTime) setTimeout(offerTripAlerts, 2700);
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
      // a booking with two flights the same way (TOS to WAW, WAW to LHR) is one journey: the second joins the first
      // instead of overwriting it (Oliver 19 Dec)
      const join = (old: TransportLeg | undefined, leg: TransportLeg): TransportLeg => {
        const air = (l?: TransportLeg) => !!l && (l.mode === 'flight' || l.mode === 'seaplane');
        if (!old || !air(old) || !air(leg) || !leg.date) return leg;
        const days = legFlights(old).map((x) => x.date).filter(Boolean) as string[];
        const close = days.some((d) => Math.abs(Date.parse(d) - Date.parse(leg.date!)) <= 86400000);
        return close ? chainLegs([old, leg]) : leg;
      };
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
          next.arrivalLeg = join(next.arrivalLeg, leg);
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
          next.arrivalLeg = join(next.arrivalLeg, leg);
        } else if (lg.date >= sched[sched.length - 1].checkOut) {
          next.departureLeg = join(next.departureLeg, leg);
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
          if (sched.length >= 2) next.legsByPair[legPairKey(sched[best].id, sched[best + 1].id)] = join(next.legsByPair[legPairKey(sched[best].id, sched[best + 1].id)], leg);
          else next.departureLeg = join(next.departureLeg, leg);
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
      Alert.alert(t('Add 2+ hotels'), t('Add at least two hotels to your trip to compare them side by side.'));
      return;
    }
    lightImpact();
    const uniq = [...new Set(orderedStopHotels.map((h) => baseHotelId(h.id)))];
    if (uniq.length < 2) return;
    setCompareA(uniq[0]);
    setCompareB(uniq[1]);
    setCompareC(uniq[2] ?? null);
    visitFullPage('compare');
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
                // the worked-out landing, not a saved time the app already ignores as impossible (Oliver 13 Dec)
                arriveTime: lt.arriveLocal?.split(' ')[0] || leg.arriveTime,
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
              flightNumber: leg.carrier,
              flightDate: leg.date,
              schedDepartAtMs: flt.depart?.getTime(),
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

  const handleDeleteTrip = async (trip: TripCollection) => {
    const shared = await isTripShared(trip.id).catch(() => false);
    const ask = t('Remove “{name}” from your trips?', { name: trip.name });
    Alert.alert(t('Delete trip?'), shared ? `${ask} ${t('It goes from all your devices. Anyone you share it with keeps their copy.')}` : ask, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: () => {
          lightImpact();
          deleteTripCollection(trip.id);
        },
      },
    ]);
  };

  // ---------------- the one trip card (approved design, 12 Dec 2026) ----------------
  const cc = tripCardColors(isDark);
  const [openStop, setOpenStop] = useState<string | null>(null);
  const [openLeg, setOpenLeg] = useState<string | null>(null);
  const [touring, setTouring] = useState(false);
  const [flyRequest, setFlyRequest] = useState(0);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [menuHint, setMenuHint] = useState<string | null>(null);
  const recapData = useMemo(() => buildRecap(schedule, activeMeta), [schedule, activeMeta]);
  useEffect(() => {
    setOpenStop(null);
    setOpenLeg(null);
  }, [activeTrip?.id]);
  const openHotel = useCallback((h: Hotel) => router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(h.id) } }), [router]);

  // the trip's flights for Next up, with their airports from the map's journeys
  const nextUpFlights = useMemo<NextUpFlight[]>(
    () =>
      tripJourneys
        .filter((j) => j.kind === 'flight' && j.leg && !j.estimated)
        .map((j) => {
          const es = j.editSlot as { slot?: 'arrival' | 'departure'; from?: Hotel; to?: Hotel } | undefined;
          return {
            id: j.id,
            leg: j.leg as TransportLeg,
            fromCode: j.from.code,
            toCode: j.to.code,
            progress: j.progress,
            stayHotel: es?.slot === 'arrival' ? orderedStopHotels[0] ?? null : es?.to ?? null,
            // the hotel you're leaving (the trip card on the flight home shows the stay you had)
            fromHotel: es?.slot === 'departure' ? orderedStopHotels[orderedStopHotels.length - 1] ?? null : es?.from ?? null,
          };
        }),
    [tripJourneys, orderedStopHotels]
  );

  /** Add flight: the first missing one (getting there, between stops, going home), else the flight there */
  const addFlight = () => {
    const stops = orderedStopHotels;
    if (!stops.length) {
      void openExternalUrl('https://www.google.com/travel/flights');
      return;
    }
    if (!activeMeta.arrivalLeg) return openEndLegEditor('arrival');
    for (let i = 0; i < stops.length - 1; i++) {
      if (!activeMeta.legsByPair[legPairKey(stops[i].id, stops[i + 1].id)]) return openLegEditor(stops[i], stops[i + 1]);
    }
    if (!activeMeta.departureLeg) return openEndLegEditor('departure');
    openEndLegEditor('arrival');
  };

  const tripMetaLine = `${formatFullDateIso(startDateIso).replace(/ /g, ' ')} · ${orderedStopHotels.length} ${orderedStopHotels.length === 1 ? t('stop') : t('stops')}${metaReady ? ` · ${totalNights} ${totalNights === 1 ? t('night') : t('nights')}` : ''}`;
  const totalLine =
    estimatedTotalLocal != null
      ? `${fmtLocal(estimatedTotalLocal)} ${totalNote}`
      : totalPending
      ? t('Pricing your trip…')
      : liveTriedNone
      ? t('No live rooms')
      : hasLiveCapable
      ? t('Check prices')
      : currency;

  const renderTripLine = () =>
    activeTrip ? (
      <TripLine
        name={activeTrip.name}
        // always says so: "Is that my trip?" (Oliver's friend, 26 Dec 2026)
        meta={activeTrip.id === SHOWCASE_TRIP_ID ? `${t('Demo trip')} · ${tripMetaLine}` : tripMetaLine}
        odds={avgOdds}
        total={totalLine}
        totalNote={estimatedTotalLocal != null ? 'price' : 'note'}
        fetching={fetchingLive}
        compact={compactCard}
        c={cc}
        onOpenSwitcher={() => {
          setRenaming(null);
          setSwitcherOpen(true);
        }}
        onOpenCover={() => setCoverOpen(true)}
        onTotalPress={() => {
          if (hasLiveCapable) void fetchLiveRatesForTrip(true);
          else setCurrencyMenuOpen(true);
        }}
      />
    ) : null;

  /** a slim row for the transport before the first stop, between two stops or after the last */
  const renderLegRow = (key: string, slot: 'arrival' | 'departure' | 'pair', from: Hotel, to: Hotel | null) => {
    const leg = slot === 'arrival' ? activeMeta.arrivalLeg : slot === 'departure' ? activeMeta.departureLeg : to ? activeMeta.legsByPair[legPairKey(from.id, to.id)] : undefined;
    const onPress = slot === 'pair' && to ? () => openLegEditor(from, to) : () => openEndLegEditor(slot === 'departure' ? 'departure' : 'arrival');
    const isAir = leg?.mode === 'flight' || leg?.mode === 'seaplane';
    const modeObj = leg ? TRANSPORT_MODES.find((m) => m.key === leg.mode) : undefined;
    const edge = slot === 'arrival' ? 'top' : slot === 'departure' ? 'bottom' : undefined;
    if (!leg) {
      const text =
        slot === 'arrival'
          ? t('+ Getting there · flight or boat to {place}', { place: shortPlace(from.location) || from.location })
          : slot === 'departure'
          ? t('+ Going home · from {place}', { place: shortPlace(from.location) || from.location })
          : `${t('+ Add transport')} · ${shortPlace(from.location)} → ${shortPlace(to?.location)}`;
      return (
        <LegRow key={key} icon={slot === 'departure' ? 'home-outline' : 'add-circle-outline'} text={text} empty c={cc} compact={compactCard} onPress={onPress} edge={edge} />
      );
    }
    // a journey of several flights shows all its airports and flight numbers (TOS → WAW → LHR · LO 492 + LO 1285)
    const chain = legFlights(leg);
    const codes = chain.every((x) => x.fromCode && x.toCode) ? [chain[0].fromCode, ...chain.map((x) => x.toCode)].join(' → ') : '';
    const route = codes || (slot === 'pair' && to ? `${shortPlace(from.location)} → ${shortPlace(to.location)}` : '');
    const when = leg.date ? `${dayMonth(leg.date)}${leg.departTime ? ` ${leg.departTime}` : ''}` : '';
    const text = [slot === 'arrival' ? t('Getting there') : slot === 'departure' ? t('Going home') : null, route, when].filter(Boolean).join(' · ');
    const legKey = `${key}:${leg.carrier || ''}`;
    const stayHotel = slot === 'arrival' ? from : slot === 'pair' ? to : null;
    const fromHotel = slot === 'arrival' ? null : from;
    // flights with numbers: the same dark card as Your bags, one per flight, under the slot's name (Oliver 19 Dec in
    // Warsaw: "we should have that as the design for showing all flights... in the trip area"). Each card opens the
    // flight in Flights; the small buttons add a connection or change the flight.
    if (isAir && chain.every((f) => f.carrier)) {
      const head = [slot === 'arrival' ? t('Getting there') : slot === 'departure' ? t('Going home') : route, when].filter(Boolean).join(' · ');
      // a narrow column (the folded Duo, a phone, the side panel) keeps the heading whole: round icon buttons (names
      // still read out), and the heading may take a second line (it read "GETTING THE…" on the Duo, 19 Dec)
      // also with large text (Oliver 19 Dec: the words crowded the heading on his phone): judged by width per text size
      const iconOnly = (sidePanelW ?? winW) / Math.max(1, fontScale) < 430;
      const small = (icon: string, label: string, onTap: () => void) => (
        <Pressable
          onPress={() => { lightImpact(); onTap(); }}
          accessibilityRole="button"
          accessibilityLabel={label}
          hitSlop={8}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: iconOnly ? 7 : 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: cc.line, opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name={icon as never} size={iconOnly ? 16 : 14} color={cc.ink} />
          {iconOnly ? null : <Text style={{ color: cc.ink, fontSize: 12.5, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{label}</Text>}
        </Pressable>
      );
      return (
        <SwipeToDelete key={key} label={t('Remove')} onDelete={() => swipeDeleteLeg(slot, from, to ?? undefined)}>
          <View style={{ marginVertical: compactCard ? 6 : 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Text style={{ flex: 1, color: cc.sub, fontSize: 12, fontWeight: '900', letterSpacing: 1 }} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                {head.toUpperCase()}
              </Text>
              {small('add', t('Connection'), () => openFlightSheet(slot, from, to || from, chain[chain.length - 1]))}
              {small('create-outline', t('Change'), onPress)}
            </View>
            {chain.map((f, fi) => (
              <TripFlightCard key={flightLegKey(f)} leg={f} c={cc} homeZone={homeZone} style={fi ? { marginTop: 8 } : undefined} />
            ))}
          </View>
        </SwipeToDelete>
      );
    }
    return (
      <SwipeToDelete key={key} label={t('Remove')} onDelete={() => swipeDeleteLeg(slot, from, to ?? undefined)}>
        <LegRow
          icon={(modeObj?.icon as string) || 'airplane-outline'}
          code={chain.length > 1 ? chain.map((x) => x.carrier).filter(Boolean).join(' + ') || modeObj?.label : leg.carrier || modeObj?.label}
          text={text || t('Tap to add the time')}
          c={cc}
          compact={compactCard}
          // a flight with a number opens in Flights (live status, gate, Wallet); editing is in its opened row
          // (Oliver 14 Dec: flights stay in the planner but open Flights; cities in Flights open the planner)
          onPress={leg.mode === 'flight' && leg.carrier ? () => router.push({ pathname: '/flights', params: { carrier: leg.carrier || '', date: leg.date || '' } } as never) : onPress}
          edge={edge}
          expanded={openLeg === legKey}
          onToggle={isAir ? () => setOpenLeg((o) => (o === legKey ? null : legKey)) : undefined}
        >
          {isAir ? (
            <>
              {chain.map((f, fi) => (
                <View key={flightLegKey(f)} style={fi ? { marginTop: 8 } : undefined}>
                  <FlightTimesStrip
                    compact
                    lt={legTimes(f, homeZone)}
                    fromCode={f.fromCode}
                    toCode={f.toCode}
                    colors={{ ink: cc.ink, sub: cc.sub, accent: cc.green, bg: cc.rowBg, border: cc.line }}
                    flight={f.carrier}
                    date={f.date}
                    stayHotel={fi === chain.length - 1 ? stayHotel : null}
                    fromHotel={fi === 0 ? fromHotel : null}
                    onPress={onPress}
                  />
                </View>
              ))}
              {/* another flight on the same journey (Oliver 19 Dec: home via Warsaw is two flights) */}
              <Pressable
                onPress={() => {
                  lightImpact();
                  openFlightSheet(slot, from, to || from, chain[chain.length - 1]);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: cc.rowBg, borderWidth: 1, borderColor: cc.line }, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="add-circle-outline" size={15} color={cc.ink} />
                <Text style={{ flex: 1, color: cc.ink, fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>
                  {t('Add a connecting flight')}
                </Text>
                <Ionicons name="chevron-forward" size={15} color={cc.sub} />
              </Pressable>
              {/* live status, gate, the board, Lock Screen and Wallet live on the flight's card in Flights; the planner
                  keeps the planning details above (Oliver 14 Dec: one place for each job) */}
              {/* the row itself opens Flights, so changing the flight lives here */}
              <Pressable
                onPress={() => {
                  lightImpact();
                  onPress();
                }}
                accessibilityRole="button"
                style={({ pressed }) => [{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: cc.rowBg, borderWidth: 1, borderColor: cc.line }, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="create-outline" size={15} color={cc.ink} />
                <Text style={{ flex: 1, color: cc.ink, fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>
                  {t('Change this flight')}
                </Text>
                <Ionicons name="chevron-forward" size={15} color={cc.sub} />
              </Pressable>
            </>
          ) : null}
        </LegRow>
      </SwipeToDelete>
    );
  };

  const renderStop = (item: (typeof schedule)[number], idx: number) => {
    if (!activeTrip) return null;
    const { hotel: h, nights, nightlyRate, stopCost } = item;
    const odds = computeStayOdds(h).greatStayOdds;
    const bestSeason = activeTrip.targetMonth ? isBestInMonth(h, activeTrip.targetMonth) : null;
    const price =
      item.isLive && item.liveRate
        ? `Live · ${fmtLocal(item.liveRate.total)} (${nights}n · ${fmtLocal(item.liveRate.perNight)}/nt${item.liveRate.refundable ? ' · Refundable' : ''})`
        : fetchingLive && h.nuiteeHotelId
        ? t('Checking live price')
        : stopCost != null && nightlyRate != null
        ? `Est. ${fmtMoney(stopCost)} (${fmtMoney(nightlyRate)}/nt)`
        : h.priceRange || `+ Set nightly rate (${curSymbol.trim()})`;
    return (
      <Rise key={h.id} i={idx}>
      <SwipeToDelete label={t('Remove')} onDelete={() => swipeDeleteStop(h)}>
        <StopRow
          num={item.stopNumber}
          hotel={h}
          when={`${stayRange(item.checkIn, item.checkOut)} · ${nightsLabel(nights)}`}
          checkIn={item.checkIn}
          checkOut={item.checkOut}
          odds={odds}
          c={cc}
          compact={compactCard}
          expanded={openStop === h.id}
          onOpen={() => openHotel(h)}
          onToggle={() => setOpenStop((o) => (o === h.id ? null : h.id))}
        >
          <StopControls
            c={cc}
            price={price}
            priceLive={Boolean(item.isLive && item.liveRate)}
            onPrice={() =>
              setRateEditor({
                hotel: h,
                rate: item.isLive && item.liveRate ? String(item.liveRate.perNight) : nightlyRate != null ? String(convertFromUsd(nightlyRate, currency, fxRates)) : '',
              })
            }
            season={
              bestSeason !== null
                ? { text: bestSeason ? '✓ Best Season' : '⚠ Off-Peak', tone: bestSeason ? 'ok' : 'warn' }
                : { text: `Best: ${getBestMonths(h).shortLabel}`, tone: 'plain' }
            }
            nights={nights}
            onNights={(d) => setNights(activeTrip.id, h.id, d)}
            onStayAgain={() => stayAgain(activeTrip.id, h.id)}
            onUp={idx > 0 ? () => moveStop(activeTrip.id, h.id, -1) : undefined}
            onDown={idx < schedule.length - 1 ? () => moveStop(activeTrip.id, h.id, 1) : undefined}
            onRemove={() => swipeDeleteStop(h)}
            paid={
              <PaidVsLive
                tripId={activeTrip.id}
                hotelId={h.id}
                liveTotal={item.isLive && item.liveRate ? item.liveRate.total : null}
                watch={h.nuiteeHotelId ? { hotelId: baseHotelId(h.id), hotelName: h.name, nuiteeId: h.nuiteeHotelId, checkIn: item.checkIn, checkOut: item.checkOut, currency } : undefined}
                fmt={fmtLocal}
                symbol={curSymbol}
                colors={{ ink: cc.ink, sub: cc.sub, okBg: cc.okBg, okText: cc.okText, line: cc.line, deep: cc.deep }}
              />
            }
            wallet={<WalletPassButton stay={{ hotel: h, checkIn: item.checkIn, checkOut: item.checkOut, tripName: activeTrip.name }} />}
          />
        </StopRow>
      </SwipeToDelete>
      </Rise>
    );
  };

  const narrowSettings = settingsRowW > 0 && settingsRowW < 350;
  /** dates, currency and travel month, under the stops */
  const renderTripSettings = () =>
    activeTrip ? (
      // one row always: on a narrow panel (iPad 11, 350 pt) "Jul" wrapped onto a second line (QA 12 Dec), so there the
      // date drops its year and the currency shows just its symbol
      <View
        onLayout={(e) => {
          const v = Math.round(e.nativeEvent.layout.width);
          setSettingsRowW((o) => (Math.abs(o - v) < 2 ? o : v));
        }}
        style={[styles.metaBarRow, { marginTop: 12, flexWrap: 'nowrap' }]}
      >
        <View style={[styles.dateStepper, { backgroundColor: cc.btnBg, borderColor: cc.btnBorder }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('A day earlier')} onPress={() => shiftStartDate(activeTrip.id, -1)} style={styles.dateStepBtn} hitSlop={6}>
            <Ionicons name="chevron-back" size={14} color={cc.deep} />
          </Pressable>
          <Pressable onPress={() => setStartPickerOpen(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Pick the trip start date')}>
            <Text style={[styles.dateStepText, { color: cc.ink, textDecorationLine: 'underline' }]}>{narrowSettings ? formatFullDateIso(startDateIso).replace(/\s+\d{4}$/, '') : formatFullDateIso(startDateIso)}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('A day later')} onPress={() => shiftStartDate(activeTrip.id, 1)} style={styles.dateStepBtn} hitSlop={6}>
            <Ionicons name="chevron-forward" size={14} color={cc.deep} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('A week later')} onPress={() => shiftStartDate(activeTrip.id, 7)} style={[styles.weekPill, { backgroundColor: cc.card }]}>
            <Text style={[styles.weekPillText, { color: cc.deep }]}>+1w</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            lightImpact();
            setCurrencyMenuOpen(true);
          }}
          style={[styles.statPill, { backgroundColor: cc.btnBg, borderColor: cc.btnBorder }]}
        >
          <Text style={[styles.statPillText, { color: cc.ink }]}>{narrowSettings ? curSymbol || currency : TRIP_CURRENCIES.find((x) => x.code === currency)?.label || currency}</Text>
          <Ionicons name="chevron-down" size={13} color={cc.muted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            lightImpact();
            setMonthMenuOpen(true);
          }}
          style={[styles.statPill, { backgroundColor: cc.btnBg, borderColor: cc.btnBorder }]}
        >
          <Text style={[styles.statPillText, { color: cc.ink }]}>{activeTrip.targetMonth ? getMonthShortName(activeTrip.targetMonth) : t('Month')}</Text>
          <Ionicons name="chevron-down" size={13} color={cc.muted} />
        </Pressable>
      </View>
    ) : null;

  /** the card's scrolling middle: Next up, the stops with their transport, the trip's settings */
  const renderCardBody = () => {
    if (!activeTrip) return null;
    const first = schedule[0];
    return (
      <>
        <View
          onLayout={(e) => {
            const v = Math.round(e.nativeEvent.layout.height);
            setCardLeadH((o) => (Math.abs(o - v) < 2 ? o : v));
          }}
        >
          <View
            onLayout={(e) => {
              const v = Math.round(e.nativeEvent.layout.height);
              setCardNextH((o) => (Math.abs(o - v) < 2 ? o : v));
            }}
          >
            <NextUpBlock
              tripId={activeTrip.id}
              flights={nextUpFlights}
              schedule={schedule}
              compact={compactCard}
              c={cc}
              onOpenHotel={openHotel}
              recap={<TripRecapButton trip={activeTrip} meta={activeMeta} schedule={schedule} part="card" />}
            />
          </View>
          <View style={{ height: 10 }} />
          {first ? (
            <>
              {renderLegRow('arrive', 'arrival', first.hotel, null)}
              {renderStop(first, 0)}
            </>
          ) : (
            <View style={[styles.emptyStops, { backgroundColor: cc.rowBg, borderColor: cc.line }]}>
              <Text style={[styles.emptyStopsTitle, { color: cc.ink }]}>{t('No hotels added yet')}</Text>
              <Text style={[styles.emptyStopsSub, { color: cc.sub }]}>{t('Tap Add to build your route across {n} stays.', { n: fmtNum(hotels.length) })}</Text>
            </View>
          )}
        </View>
        {schedule.slice(1).map((item, i) => (
          <View key={item.hotel.id}>
            {renderLegRow(`leg${i}`, 'pair', schedule[i].hotel, item.hotel)}
            {renderStop(item, i + 1)}
          </View>
        ))}
        {first ? renderLegRow('depart', 'departure', schedule[schedule.length - 1].hotel, null) : null}
        {/* the whole trip's weather: forecast when close, else the usual for the dates (Oliver 14 Dec) */}
        {first ? <TripWeatherTeaser title={activeTrip?.name || t('Weather')} stops={weatherStops} /> : null}
        {first && activeTrip ? <TripBagsCard tripId={activeTrip.id} flights={nextUpFlights} c={cc} compact={compactCard} flightsShownAbove /> : null}
        {renderTripSettings()}
        <View style={{ marginTop: 12 }}>
          <SharePlayTripBar trip={activeTrip} cream={!isDark} />
        </View>
        <FeatureTip
          id="trip_menu"
          icon="ellipsis-horizontal"
          pointer="none"
          title="Import bookings and plan together"
          body="Tap ••• on your trip card to import a booking email, screenshot or calendar event, share the trip to edit together, or sync your devices."
        />
      </>
    );
  };

  const renderCardActions = () =>
    activeTrip ? (
      <TripActions
        c={cc}
        compact={compactCard}
        touring={touring}
        // Oliver 14 Dec: no zooming flyover in the trip planner (Fly My Trip removed)
        canFly={false}
        canShare={schedule.length > 0}
        onAdd={() => setAddMenuOpen(true)}
        onFly={() => setFlyRequest((n) => n + 1)}
        onTogether={() => setSyncOpen(true)}
        onShare={() => setShareCardOpen(true)}
        onMore={() => setActionsMenuOpen(true)}
      />
    ) : null;

  // one row for every trip that is over, with photos of where they were; tap to open the list
  const pastPhotos = pastTrips
    .map((c) => {
      const h = c.hotelIds.map((id) => hotelById.get(baseHotelId(id)) || hotelById.get(id)).find(Boolean);
      return h ? { id: c.id, src: resolveHotelPhotoSource(h.id, h.thumbnail) } : null;
    })
    .filter((x) => x?.src)
    .slice(0, 3);
  const pastRow = (
    <Pressable
      key="past-trips"
      onPress={() => {
        lightImpact();
        setPastOpen((v) => !v);
      }}
      accessibilityRole="button"
      accessibilityState={{ expanded: pastOpen }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8, borderRadius: 16, borderWidth: 1.5, borderColor: sc.cardBorder, backgroundColor: sc.pillBg }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: sc.ink, fontSize: 16, fontWeight: '800' }}>{t('Past trips')}</Text>
        <Text style={{ color: sc.sub, fontSize: 13, marginTop: 2 }} numberOfLines={2}>{pastTrips.map((c) => c.name).join(', ')}</Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {pastPhotos.map((x, i) => (
          <Image key={x!.id} source={x!.src} style={{ width: 40, height: 40, borderRadius: 12, borderWidth: 2, borderColor: sc.pillBg, marginLeft: i ? -12 : 0 }} />
        ))}
      </View>
      <Ionicons name={pastOpen ? 'chevron-up' : 'chevron-down'} size={18} color={sc.muted} />
    </Pressable>
  );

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
      {sortedTrips.filter((c) => c.id === activeTrip?.id || !pastTrips.includes(c)).map((trip) => {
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
      {/* plan a whole trip from a sentence ("a week in Thailand in March"); it was only in Settings and Ask (Oliver 17 Dec 2026) */}
      <Pressable accessibilityRole="button"
        accessibilityLabel={t('Plan a trip')}
        onPress={() => {
          lightImpact();
          router.push('/plan-like-oliver' as never);
        }}
        style={[
          styles.newTripBtn,
          {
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
        <Ionicons name="sparkles" size={15} color={sc.orange} />
        <Text style={[styles.newTripBtnText, { color: sc.orange }]}>{t('Plan a trip')}</Text>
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
          onClose={() => {
            setBookOff(true);
            if (journalPick === 'journal') setJournalChoice(null);
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: hasTopMap ? '#05080D' : sc.pageBg }]}>
      {hasTopMap && screenFocused ? <StatusBar style="light" /> : null}
      {hasTopMap && activeTrip ? (
        <View style={styles.root}>
          {/* 1. The map: only the route and the stops' numbered pins (1, 2, 3, as on the card), fitted into the open part
              beside or above the card */}
          <View style={StyleSheet.absoluteFill}>
          <TripRouteMap
            refitToken={refitToken}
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
            routeOnly={!tripGlance}
            glance={tripGlance}
            flyRequest={flyRequest}
            onTourChange={setTouring}
            rightInset={railInsets.right}
            coverRight={!sideMode ? railInsets.right : 0}
            coverTop={!tripGlance && topStackBottom ? topStackBottom + 8 : 0}
            coverPanel={sideMode && !tripGlance && sidePanelW ? { w: panelLeft + sidePanelW + 10, h: panelMaxH + sheetBottomGap } : null}
            coverBottom={!sideMode && !tripGlance ? (sheetSnap === 'peek' ? peekH : Math.min(midH, fullH)) + sheetBottomGap + 8 : 0}
            // the flyover's stop card sits just above the bottom sheet, or right of the side panel
            flyLeft={sideMode && sidePanelW ? panelLeft + sidePanelW + 12 : 14}
            bottomInset={!sideMode && !tripGlance ? (sheetSnap === 'full' ? Math.min(midH, fullH) : sheetSnap === 'peek' ? peekH : Math.min(midH, fullH)) + sheetBottomGap + 12 : sheetBottomGap}
            searchPins={mapSearchResults}
            focusHotel={mapFocusHotel}
            here={nearHotel ? here : null}
            hereHotel={nearHotel}
            onBackToHotel={(h) => {
              if (Number.isFinite(h.lat as number) && Number.isFinite(h.lng as number)) directionsToHotel({ ...h, lat: h.lat as number, lng: h.lng as number }, computeStayOdds(h).greatStayOdds);
            }}
            onAroundHere={() => router.push(`/map?around=${Date.now()}` as never)}
            onSelectStop={openHotel}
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
          {/* the page's real height (above the tab bar), for the card's heights */}
          <View
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
            onLayout={(e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              setPageH((v) => (Math.abs(v - h) < 2 ? v : h));
            }}
          />
          {/* 2. The shared top search (find a hotel or a price on the map and add it): across the top on a phone, right of
              the side panel on wide screens */}
          <View
            pointerEvents={sheetSnap === 'full' && !sideMode ? 'none' : 'box-none'}
            style={[
              styles.floatingTopStack,
              { top: topStackY, left: sideMode && sidePanelW ? panelLeft + sidePanelW + 12 : 0, opacity: sheetSnap === 'full' && !sideMode ? 0 : 1 },
            ]}
            onLayout={(e) => {
              const b = Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
              setTopStackBottom((v) => (Math.abs(v - b) < 2 ? v : b));
            }}
          >
            <View style={{ paddingLeft: sideMode ? 0 : padL, paddingRight: padR }}>
              {/* Flights (Oliver 13 Dec): a plane on the top row opens every flight in your trips, Flighty-style */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {/* on iPhone Flights is a rail button under the three dots instead (Oliver 14 Dec); Android keeps this */}
              {process.env.EXPO_OS === 'ios' ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Flights')}
                onPress={() => {
                  lightImpact();
                  router.push('/flights' as never);
                }}
                style={({ pressed }) => [styles.mapSearchBar, styles.floatingPillShadow, { width: 46, paddingHorizontal: 0, justifyContent: 'center', flexGrow: 0, flexShrink: 0 }, pressed && { opacity: 0.75 }]}
              >
                <Ionicons name="airplane" size={19} color="#FF8B5E" />
              </Pressable>
              )}
              {process.env.EXPO_OS === 'ios' ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Weather for your trip')}
                onPress={() => {
                  lightImpact();
                  setWeatherOpen(true);
                }}
                style={({ pressed }) => [styles.mapSearchBar, styles.floatingPillShadow, { width: 46, paddingHorizontal: 0, justifyContent: 'center', flexGrow: 0, flexShrink: 0 }, pressed && { opacity: 0.75 }]}
              >
                <Ionicons name="partly-sunny" size={19} color="#F2A33A" />
              </Pressable>
              )}
              <View style={[styles.mapSearchBar, styles.floatingPillShadow, { flex: 1 }]} onLayout={(e) => setMapSearchW(e.nativeEvent.layout.width)}>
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
                    accessibilityLabel={t('Close')}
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
              </View>

              {mapSearchResults.length > 0 ? (
                <View style={styles.mapSearchDropdown}>
                  <ScrollView keyboardDismissMode="on-drag"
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
          </View>

          {/* 3. The one trip card: a bottom sheet on a phone held upright (rests about half up: trip line, Next up, the
              first stop and the actions; drag up for all), a full-height side panel on wide screens */}
          <Animated.View
            style={[
              styles.floatingGlassSheet,
              {
                left: panelLeft,
                backgroundColor: cc.card,
                borderColor: cc.border,
              },
              sideMode && sidePanelW
                ? { width: sidePanelW, top: topStackY, height: panelH }
                : { right: 10 + (embedded ? 0 : railInsets.right), bottom: sheetBottomGap, height: sheetHeightAnim },
            ]}
          >
            <View
              {...(sideMode ? {} : sheetPanResponder.panHandlers)}
              onLayout={(e) => {
                const v = Math.round(e.nativeEvent.layout.height);
                setCardHeadH((o) => (Math.abs(o - v) < 2 ? o : v));
              }}
              style={{ paddingHorizontal: compactCard ? 14 : 18, paddingTop: sideMode ? (compactCard ? 12 : 18) : 4, paddingBottom: compactCard ? 8 : 10 }}
            >
              {!sideMode ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('Show more or less of the trip')} onPress={cycleSheetSnap} hitSlop={10} style={styles.grabberHit}>
                  <View style={[styles.sheetGrabber, { backgroundColor: cc.grabber }]} />
                </Pressable>
              ) : null}
              {embedded ? null : <FullPageBar page="trips" noWatch style={{ marginBottom: 10 }} />}
              {renderTripLine()}
            </View>
            <View style={styles.floatingSheetScroll}>
            <ScrollView keyboardDismissMode="on-drag"
              style={styles.floatingSheetScroll}
              contentContainerStyle={{ paddingHorizontal: compactCard ? 14 : 18, paddingBottom: 12 }}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              scrollEventThrottle={32}
              onContentSizeChange={(_w, h) => {
                const v = Math.round(h);
                setCardBodyH((o) => (Math.abs(o - v) < 2 ? o : v));
              }}
              onScroll={(e) => {
                const on = e.nativeEvent.contentOffset.y > 2;
                setCardScrolled((v) => (v === on ? v : on));
              }}
            >
              {renderCardBody()}
            </ScrollView>
            {cardScrolled ? (
              // just the hairline: the stepped fade under it showed as bands (Oliver 20 Dec, Android: "I don't like that")
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cc.line }} />
            ) : null}
            </View>
            <View
              onLayout={(e) => {
                const v = Math.round(e.nativeEvent.layout.height);
                setCardActH((o) => (Math.abs(o - v) < 2 ? o : v));
              }}
              style={{ paddingHorizontal: compactCard ? 14 : 18, paddingTop: 8, paddingBottom: compactCard ? 12 : 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cc.line, backgroundColor: cc.card }}
            >
              {renderCardActions()}
            </View>
            {toast ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: 14, right: 14, bottom: (cardActH || 60) + 6, alignItems: 'center' }}>
                <View style={{ backgroundColor: isDark ? '#F5F2EC' : '#1B1A17', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, maxWidth: '100%' }}>
                  <Text style={{ color: isDark ? '#1B1A17' : '#FFFFFF', fontSize: 12.5, fontWeight: '800' }} numberOfLines={3}>
                    ✓ {toast}
                  </Text>
                </View>
              </View>
            ) : null}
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
        <ScrollView keyboardDismissMode="on-drag"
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
          {embedded ? null : <FullPageBar page="trips" noWatch style={{ marginBottom: 12 }} />}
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
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    showExampleTrip();
                  }}
                  style={[styles.secondaryCta, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                >
                  <Text style={[styles.secondaryCtaText, { color: sc.ink }]}>See how a trip looks</Text>
                </Pressable>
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
            // a trip with no places on the map yet: the same card, in the page
            <View style={{ backgroundColor: cc.card, borderRadius: 24, borderWidth: 1, borderColor: cc.border, padding: 16, gap: 12 }}>
              {renderTripLine()}
              <View>{renderCardBody()}</View>
              {renderCardActions()}
              {toast ? <Text style={[styles.toastText, { color: cc.deep }]}>✓ {toast}</Text> : null}
            </View>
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
          <ScrollView keyboardDismissMode="on-drag" style={{ marginTop: 6, flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {[...sortedTrips.filter((c) => !pastTrips.includes(c)), ...(pastTrips.length ? [null] : []), ...(pastOpen ? pastTrips : [])].map((trip) => {
              if (!trip) return pastRow;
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
                        {pastTrips.includes(trip) ? ` · ${new Date(`${tripStart(metaMap[trip.id])}T12:00:00`).toLocaleDateString(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { month: 'long', year: 'numeric' })}` : ''}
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
                          void handleDeleteTrip(trip);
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
            {/* Road trip planner: hotels for every night of a drive (was a pill over the map) */}
            <Pressable
              onPress={() => {
                lightImpact();
                setSwitcherOpen(false);
                router.push('/road-trip' as never);
              }}
              style={[styles.secondaryCta, { backgroundColor: sc.cardBg, borderColor: sc.orange, marginTop: 8 }]}
              accessibilityRole="button"
            >
              <Ionicons name="car-sport" size={16} color={sc.orange} />
              <Text style={[styles.secondaryCtaText, { color: sc.orange, fontSize: 14 }]}>{t('Road trip')}</Text>
            </Pressable>
            {/* plan a whole trip from a sentence */}
            <Pressable
              onPress={() => {
                lightImpact();
                setSwitcherOpen(false);
                router.push('/plan-like-oliver' as never);
              }}
              style={[styles.secondaryCta, { backgroundColor: sc.cardBg, borderColor: sc.orange, marginTop: 8 }]}
              accessibilityRole="button"
            >
              <Ionicons name="sparkles" size={16} color={sc.orange} />
              <Text style={[styles.secondaryCtaText, { color: sc.orange, fontSize: 14 }]}>{t('Plan a trip from a sentence')}</Text>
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
        <>
          <TripCover
            visible={coverOpen}
            onClose={() => setCoverOpen(false)}
            name={activeTrip.name}
            stops={schedule.map((it) => ({ hotel: it.hotel, nights: it.nights, checkIn: it.checkIn, odds: computeStayOdds(it.hotel).greatStayOdds ?? null }))}
            homeAirport={homeCode()}
            leaves={tripLeaves(activeMeta)}
            odds={avgOdds}
            total={totalLine}
            flights={allTripLegs(activeMeta).filter((l) => l.mode === 'flight' || l.mode === 'seaplane').length}
            onSwitch={() => { setCoverOpen(false); setRenaming(null); setTimeout(() => setSwitcherOpen(true), 350); }}
            onAddHotel={() => { setCoverOpen(false); setPickerSearch(''); setTimeout(() => setPickerOpen(true), 350); }}
            onFlights={() => { setCoverOpen(false); setTimeout(() => router.push('/flights' as never), 350); }}
            onWeather={() => { setCoverOpen(false); setTimeout(() => openTripWeather(activeTrip.name, weatherStops), 350); }}
            onShare={() => { setCoverOpen(false); setTimeout(() => setShareCardOpen(true), 350); }}
            onStop={(h) => { setCoverOpen(false); setTimeout(() => openHotel(h), 350); }}
          />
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
        </>
      ) : null}

      <Modal visible={zonePickerOpen} transparent animationType="fade" onRequestClose={() => setZonePickerOpen(false)}>
        <Pressable accessibilityRole="button" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 22 }} onPress={() => setZonePickerOpen(false)}>
          <Pressable accessibilityRole="button" style={{ backgroundColor: sc.cardBg, borderRadius: 20, padding: 16, maxHeight: '80%', maxWidth: 460, width: '100%', alignSelf: 'center' }}>
            <Text style={{ color: sc.ink, fontSize: 18, fontWeight: '900', marginBottom: 4 }}>{t('Your home time')}</Text>
            <Text style={{ color: sc.sub, fontSize: 13, marginBottom: 10 }}>
              {t('Flights show the local time where you land and the time at home.')}
            </Text>
            <ScrollView keyboardDismissMode="on-drag">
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
              <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setCreateOpen(false)} hitSlop={10}>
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

      {/* Add a flight: the same sheet as the Flights tab, for this trip's slot */}
      <AddMyFlightSheet
        visible={!!flightSheet}
        forTrip={flightSheet?.target}
        onClose={() => setFlightSheet(null)}
        onPickLeg={(leg) => {
          if (!flightSheet) return;
          lightImpact();
          saveLeg(leg, flightSheet, 'add');
        }}
        onOther={() => {
          const f = flightSheet;
          setFlightSheet(null);
          if (!f) return;
          // after the sheet has gone, so the two never sit on top of each other
          setTimeout(() => (f.slot === 'pair' ? openLegEditor(f.from, f.to, true) : openEndLegEditor(f.slot as 'arrival' | 'departure', true)), 350);
        }}
      />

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
                <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setRateEditor(null)} hitSlop={10}>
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
      <SheetModal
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

          <FlatList keyboardDismissMode="on-drag"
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
      </SheetModal>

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

      {/* Add: a hotel, a flight or bookings (the card's + Add) */}
      <Modal visible={addMenuOpen && Boolean(activeTrip)} transparent animationType="fade" onRequestClose={() => setAddMenuOpen(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.modalBackdrop} onPress={() => setAddMenuOpen(false)}>
          <Pressable style={[styles.modalCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder, gap: 10 }]} onPress={() => {}}>
            <Text style={[styles.modalTitle, { color: sc.ink }]}>{t('Add to {name}', { name: activeTrip?.name || '' })}</Text>
            {(
              [
                { icon: 'bed-outline', label: t('Add Hotel'), go: () => { setPickerSearch(''); setPickerOpen(true); } },
                { icon: 'airplane-outline', label: t('Add Flight'), go: addFlight },
                { icon: 'download-outline', label: t('Import bookings (email, screenshot, calendar)'), go: () => { setImportInitial(null); setImportOpen(true); } },
              ] as const
            ).map((it) => (
              <Pressable
                key={it.icon}
                onPress={() => {
                  lightImpact();
                  setAddMenuOpen(false);
                  setTimeout(it.go, 250);
                }}
                style={[styles.secondaryCta, { justifyContent: 'flex-start', paddingVertical: 13, backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                accessibilityRole="button"
              >
                <Ionicons name={it.icon} size={18} color={sc.orange} />
                <Text style={[styles.secondaryCtaText, { color: sc.ink, fontSize: 14.5, flexShrink: 1 }]}>{it.label}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
      {activeTrip && recapData && recapOpen ? <TripRecapModal visible={recapOpen} onClose={() => setRecapOpen(false)} trip={activeTrip} data={recapData} /> : null}

      {/* Export & More Action Sheet Modal */}
      <Modal
        visible={actionsMenuOpen && Boolean(activeTrip)}
        transparent
        animationType="fade"
        onRequestClose={() => setActionsMenuOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          {/* the backdrop beside the card, not around it, so the options list scrolls (a wrapping Pressable kept the touch) */}
          <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={() => setActionsMenuOpen(false)} accessibilityLabel={t('Close')} />
          {/* the list is taller than a phone in landscape or the open Duo: the card keeps its rounded top and bottom inside
              the safe area and the options scroll (Oliver 13 Dec: "that card has no top and no bottom") */}
          <View
            style={[styles.modalCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder, paddingHorizontal: 0, paddingBottom: 0, maxHeight: winH - insets.top - insets.bottom - 40, overflow: 'hidden' }]}
          >
            <Text style={[styles.modalTitle, { color: sc.ink, paddingHorizontal: 20 }]}>{t('Trip options')}</Text>
            <ScrollView keyboardDismissMode="on-drag" style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 20, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
            {/* icons, not a wall of text (Oliver 13 Dec: "would it be better to have them as icons instead of text and then
                have the text drop down?"): a grid of tiles with short names; press and hold one for what it does */}
            {(() => {
              type Tile = { k: string; icon: keyof typeof Ionicons.glyphMap; label: string; hint: string; off?: boolean; run: () => void; delay?: boolean };
              const none = !schedule.length;
              const tiles: Tile[] = [
                { k: 'trips', icon: 'albums-outline', label: t('My trips'), hint: t('Rename trip · All my trips · New trip'), run: () => { if (activeTrip) setRenaming({ id: activeTrip.id, name: activeTrip.name }); setSwitcherOpen(true); } },
                { k: 'flights', icon: 'airplane-outline', label: t('Flights'), hint: t('Every flight in your trips, with live status, gate and the flight board'), run: () => router.push('/flights' as never) },
                { k: 'stays', icon: 'bed-outline', label: t('Hotel passport'), hint: t('Every hotel you have stayed in, on one card'), run: () => router.push('/flights?tab=passport&hotels=1' as never) },
                ...(schedule.length ? [{ k: 'journal', icon: 'book-outline' as const, label: t('Journal'), hint: t('Trip journal'), run: () => setJournalChoice('journal') }] : []),
                { k: 'boards', icon: 'grid-outline', label: t('Boards'), hint: t('Travel boards'), run: () => openTravelBoards() },
                ...(recapData ? [{ k: 'recap', icon: 'sparkles' as const, label: t('Recap'), hint: t('Trip recap'), run: () => setRecapOpen(true), delay: true }] : []),
                { k: 'card', icon: 'image-outline', label: t('Share card'), hint: t('Share trip card'), off: none, run: () => setShareCardOpen(true), delay: true },
                { k: 'together', icon: 'people-outline', label: t('Together'), hint: t('Share to plan together · Sync my devices'), run: () => setSyncOpen(true) },
                { k: 'import', icon: 'mail-unread-outline', label: t('Import'), hint: t('Import bookings (email, screenshot, calendar)'), run: () => { setImportInitial(null); setImportOpen(true); } },
                { k: 'calendar', icon: 'calendar-outline', label: t('Calendar'), hint: calendarAvailable() ? t('Add to calendar') : t('Save to calendar (.ics)'), off: none, run: () => handleCalendarExport() },
                ...(Platform.OS === 'ios' || Platform.OS === 'android'
                  ? [{ k: 'countdown', icon: (Platform.OS === 'ios' ? 'phone-portrait-outline' : 'notifications-outline') as keyof typeof Ionicons.glyphMap, label: t('Countdown'), hint: Platform.OS === 'ios' ? t('Check-in countdown on Lock Screen') : t('Check-in countdown notification'), off: none, run: () => handleLiveCountdown() }]
                  : []),
                { k: 'text', icon: 'document-text-outline', label: t('Itinerary'), hint: t('Share text itinerary ({currency})', { currency }), off: none, run: () => handleItineraryExport() },
                { k: 'compare', icon: 'git-compare-outline', label: t('Compare'), hint: t('Compare stops side by side'), off: orderedStopHotels.length < 2, run: () => handleCompareTrip() },
                ...(activeTrip && activeTrip.id !== SHOWCASE_ID
                  ? [{ k: 'example', icon: 'sparkles-outline' as const, label: t('Example'), hint: t('See an example journal'), run: () => { setJournalExampleFrom(activeTrip.id); setJournalChoice('journal'); router.setParams({ trip: SHOWCASE_ID } as never); } }]
                  : []),
              ];
              return (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, justifyContent: 'space-between' }}>
                    {tiles.map((x) => (
                      <Pressable
                        key={x.k}
                        accessibilityRole="button"
                        accessibilityLabel={x.hint}
                        disabled={x.off}
                        onPress={() => {
                          lightImpact();
                          setActionsMenuOpen(false);
                          setMenuHint(null);
                          if (x.delay) setTimeout(x.run, 250);
                          else x.run();
                        }}
                        onLongPress={() => {
                          lightImpact();
                          setMenuHint(x.k);
                        }}
                        style={({ pressed }) => [
                          {
                            width: '31.5%',
                            alignItems: 'center',
                            gap: 7,
                            paddingVertical: 14,
                            paddingHorizontal: 6,
                            borderRadius: 18,
                            borderWidth: 1,
                            backgroundColor: menuHint === x.k ? sc.orange + '1F' : sc.pillBg,
                            borderColor: menuHint === x.k ? sc.orange : sc.cardBorder,
                            opacity: x.off ? 0.4 : pressed ? 0.7 : 1,
                          },
                        ]}
                      >
                        <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: sc.orange + '1A' }}>
                          <Ionicons name={x.icon} size={21} color={sc.orange} />
                        </View>
                        <Text style={{ color: sc.ink, fontSize: 13, fontWeight: '800', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                          {x.label}
                        </Text>
                      </Pressable>
                    ))}
                    {Array.from({ length: (3 - (tiles.length % 3)) % 3 }, (_, i) => (
                      <View key={`pad${i}`} style={{ width: '31.5%' }} />
                    ))}
                  </View>
                  <Text style={{ color: sc.sub, fontSize: 13, fontWeight: '600', textAlign: 'center', minHeight: 18 }}>
                    {menuHint ? tiles.find((x) => x.k === menuHint)?.hint : t('Press and hold a tile to see what it does')}
                  </Text>
                </>
              );
            })()}

            <Pressable accessibilityRole="button"
              onPress={() => {
                setActionsMenuOpen(false);
                if (activeTrip) handleDeleteTrip(activeTrip);
              }}
              style={[styles.secondaryCta, { justifyContent: 'center', paddingVertical: 12, backgroundColor: 'transparent', borderColor: 'rgba(220,38,38,0.35)' }]}
            >
              <Ionicons name="trash-outline" size={17} color="#DC2626" />
              <Text style={[styles.secondaryCtaText, { color: '#DC2626', fontSize: 14.5 }]}>{t('Delete trip')}</Text>
            </Pressable>
            </ScrollView>
          </View>
        </View>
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
