import { askAddFlight } from '../lib/addFlightAsk';
import { useLocalPriceRange } from '../lib/localPriceRange';
import { BigAnswer, QuietLink, StepBody, StepButton, StepHead, useStepColors } from './Steps';
import { SuggestMissing } from './SuggestMissing';
import { routes } from '../lib/nav';
import { openFlightLink } from '../lib/openFlightLink';
import { isTripShared, noteLocalChange, onSyncedMeta } from '../lib/sync';
import { tripEnd, tripLeaves, tripStart, localDay, plannedStart } from '../lib/pastTrips';
import { gapDays, gapsForNights, gapsFromDates } from '../lib/tripGaps';
import { isPastTrip } from '../lib/tripOver';
import { countryFilter } from '../lib/countrySearch';
import { SyncShareModal } from './SyncShareModal';
import { openExternalUrl } from '../lib/api';
import { checkStarlinkStatus } from '../lib/flights';
import { mapKitSafeArea } from './map/MapKitSafeProbe';
import { resyncWidgetsAndWatch, setMapBottomInset, saveStaySchedule, widgetCity, widgetLogoKey, startAndroidLiveFlightNotification, startTripLiveActivity, startStayCard, stayCardOpen, widgetImageKey } from '../lib/widgetSync';
import { fmtNum } from '../lib/format';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { useDarkFoot } from '../lib/navButtons';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { visitFullPage } from '../lib/simpleHome';
import { FullPageBar } from './SimplePageBar';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Alert, BackHandler, FlatList, PermissionsAndroid, Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { distanceKm, getCurrentLocation, getLocationStatus } from '../lib/nearby';
import { directionsToHotel } from '../lib/directionsSheet';
import { Modal } from './FadeModal';
import { Modal as SheetModal } from './SheetModal';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { getLanguage, t } from '../lib/i18n';
import { getBestMonths, getMonthShortName, isBestInMonth } from '../lib/insights';
import { FLOAT_GAP, floatBox, floatRoom, screenCorners } from '../lib/floatBox';
import { useAdaptiveLayout, useAndroidBarSpace, useBookHeld, useFoldablePosture, useRailInsets } from '../lib/layout';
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
  swapFlight,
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
import { addToOpenTrip, airportTown, joinLeg, tripNameAfter } from '../lib/legSlots';
import { isOnlyThisFlight } from '../lib/flightOnlyTrip';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import LegEditorSheet, { type LegEditorSeed } from './LegEditorSheet';
import { AddFamilySheet, AddMyFlightSheet, type FlightSheetTarget } from './FlightsScreen';
import SwipeToDelete from './SwipeToDelete';
import { directionsDeepLink } from '../lib/directions';
import { primeFlightRoutes } from '../lib/flightLookup';
import { HOME_ZONES, legTimes, setHomeTimeZone, useHomeTimeZone } from '../lib/homeTime';
import { DateRangePicker } from './DateRangePicker';
import { placeStay } from '../lib/placeStay';
import { SHOWCASE_ID, withShowcaseDemo } from '../lib/demoTrip';
import { openTravelBoards } from './TravelBoardsButton';
import { autoLiveEnabled } from '../lib/liveSettings';
import { aircraftShort, flightLogoKeys } from '../lib/aircraft';
import type { ImportedItem, ImportedLeg, ImportedStay } from '../lib/bookingImport';
import { onShareReceived, takeSharedPayload } from '../lib/bookingImportNative';
import { onSentToTrips, routeOf, takeForTrips, withRoutes } from '../lib/foundBooking';
import { importTripsOf } from '../lib/importTripsOf';
import { MapSizeButton } from './map/FullMap';
import { TripRouteMap } from './TripRouteMap';
import { TripShareCardModal } from './TripShareCardModal';
import { SharePlayTripBar } from './SharePlayTripBar';
import { tripSpan } from '../lib/tripSpan';
import { buildRecap, TripRecapButton, TripRecapModal } from './TripRecap';
import { tripCardColors } from './trips/tripCardColors';
import { journeyWeatherStops, weatherInputs, townOf } from './trips/TripWeatherCard';
import { NoTrips } from './trips/NoTrips';
import { FlightBox } from './trips/FlightBox';
import { tidyAllLegSlots } from '../lib/legSlots';
import { TripWeatherTeaser } from './weather/TripWeatherScreen';
import { BoxIn, PressableBounce } from './Motion';
import { TripBagsCard } from './TripBagsCard';
import { openTripWeather } from '../lib/weatherDetail';
import { LegLine } from './trips/LegLine';
import { PackingSheet } from './trips/PackingSheet';
import { TripCosts } from './trips/TripCosts';
import { TripHead } from './trips/TripHead';
import { CoverPicker } from './trips/CoverPicker';
import { TripPick } from './trips/TripPick';
import { TripTools, type TripTool } from './trips/TripTools';
import { KeysRoom } from './trips/StepParts';
import { coverFirst } from '../lib/coverFirst';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { goesTo, hotelsNearPlace, tripPlace, placeFromName } from '../lib/tripPlace';
import { WhereToStay } from './trips/WhereToStay';
import { PageTabs, QuickLink } from './FullPage';
import { LOYALTY_ICON, useLoyaltySheets } from './Loyalty';
import { voteLink } from '../lib/voteLink';
import { NextUpBlock, type NextUpFlight } from './trips/NextUpBlock';
import { StopRow } from './trips/StopRow';
import { OwnStays, ownStayLetter } from './trips/OwnStays';
import { useDayPlans } from '../lib/dayPlans';
import { addOwnStays, forgetOwnStays, placeOwnStays, useOwnCounts, useOwnStays } from '../lib/ownStays';
import { knowAddresses } from '../lib/bookingImport';
import { localNamesTable } from '../lib/travelExtras';
import { NEW_TRIP, type ImportTrip } from '../lib/importTrip';
import { StopControls } from './trips/StopControls';
import { dayMonth, nightsLabel, stayRange } from './trips/tripFormat';
import { addTripToCalendar, calendarAvailable } from '../lib/tripCalendar';
import { askTripAlertsOnce, willAskTripAlerts } from '../lib/localNotifications';
import { dkTone } from '../lib/appearance';
import { privateText, usePrivacyFold } from '../lib/privacyFold';
import { TripBookView } from './TripBookView';
import { regionCurrency, setUserCurrency } from '../lib/deviceCurrency';
import { journalWanted, setJournalChoice, setJournalExampleFrom, useJournalChoice } from '../lib/journalMode';
import { closeUnlessTyping } from '../lib/tapAway';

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
export type TripsCommand = 'cover' | 'import' | 'new' | 'trips' | 'share' | 'weather';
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

/** a trip tapped in Quick view, whose cover is the first thing to see (Oliver, 31 Dec 2026: "It should undoubtedly be on there first") */
type CoverAsk = { id: string; photo?: React.ComponentProps<typeof Image>['source']; at: number };
let askedCover: CoverAsk | null = null;
export function askTripCover(id: string, photo?: CoverAsk['photo']) {
  visitFullPage('trips');
  askedCover = { id, photo, at: Date.now() };
}

export type TripTab = 'plan' | 'map' | 'costs' | 'tools';
const TRIP_TABS = [
  { k: 'plan', n: 'Plan' },
  { k: 'map', n: 'Map' },
  { k: 'costs', n: 'Costs' },
  { k: 'tools', n: 'Tools' },
] as const;

type FlightDraft = Pick<TransportLeg, 'carrier' | 'date' | 'fromCode' | 'toCode'>;

export function TripsBuilderScreen({ onBack }: { /** Android: the way back to where the trip was opened */ onBack?: () => void } = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSplitScreen, width: winW, horizontalPadding } = useAdaptiveLayout();
  const railInsets = useRailInsets();
  const barSpace = useAndroidBarSpace();
  const padL = railInsets.left + horizontalPadding;
  const padR = railInsets.right + horizontalPadding;
  const bottomPad = Math.max(insets.bottom + 64, barSpace + 24);
  const twoCol = isSplitScreen || winW >= 640;
  const { isDark, colors } = useThemeColors();

  const {
    hotels,
    shortlist,
    allCollections,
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

  /** a flight on its own, here only because its details were opened from Flights: it is not in the list otherwise (Oliver, 1 Jan 2027) */
  const [guest, setGuest] = useState('');
  const tripCollections = useMemo(() => allCollections.filter((c) => !c.flightOnly || c.id === guest), [allCollections, guest]);
  useFocusEffect(useCallback(() => () => setGuest(''), []));

  const [selectedTripId, setSelectedTripId] = useState<string | null>(
    () => (tripCollections.find((c) => c.hotelIds.length > 0) ?? tripCollections[0])?.id ?? null
  );
  const [metaMap, setMetaMap] = useState<AllMetaMap>({});
  const covers = useTripCovers();
  const [coverPick, setCoverPick] = useState(false);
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

  // Hotel picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  // Share image modal
  const [shareCardOpen, setShareCardOpen] = useState(false);
  // the trip's cover, like Tripsy's trip page (Oliver 15 Dec 2026): tap the trip's name
  const [coverOpen, setCoverOpen] = useState(false);
  /** a trip just added: its cover comes up once its hotels are in */
  const newTrip = useRef<string | null>(null);
  /** tapped in Quick view: its cover is up from the first moment, its photo filling the page until the sheet is there */
  const [coverFrom, setCoverFrom] = useState<CoverAsk | null>(() => (askedCover && Date.now() - askedCover.at < 5000 ? askedCover : null));
  useEffect(() => {
    askedCover = null;
    // a trip that never gets there (no hotels in it) must not stay under its photo
    const id = setTimeout(() => setCoverFrom(null), 2500);
    return () => clearTimeout(id);
  }, []);
  /** asked for from another page */
  const [coverAsked, setCoverAsked] = useState(false);

  // Compact dropdown modals (Currency, Month, Export/More)
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  // the trip switcher keeps its open state in SwitcherHost, so opening it doesn't redraw the whole planner first
  const switcherRef = useRef<SwitcherHandle>(null);
  /** My trips: "Edit trips" is open, with rename and delete on each */
  const [editTrips, setEditTrips] = useState(false);
  const setSwitcherOpen = useCallback((v: boolean) => {
    if (v) setEditTrips(false);
    if (v) switcherRef.current?.open();
    else switcherRef.current?.close();
  }, []);
  /** My trips: the name being typed. `only` came straight from Tools, so there is no list to go back to */
  const [renaming, setRenaming] = useState<{ id: string; name: string; only?: boolean } | null>(null);
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  // the trip's weather in its own panel, from the rail (Oliver 14 Dec: the card under the stops was too hidden)
  const [weatherOpen, setWeatherOpen] = useState(false);
  // leaving the planner (to Flights, say) closes it, so it never sits over another screen
  useFocusEffect(useCallback(() => () => setWeatherOpen(false), []));
  // a tapped Lock Screen card or link opens its own page: the cover never stays on top of it (31 Dec 2026)
  useFocusEffect(useCallback(() => () => setCoverOpen(false), []));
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
      else if (c === 'cover') setCoverAsked(true);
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
  /** Import was opened from New Trip */
  const [importFresh, setImportFresh] = useState(false);
  const [importInitial, setImportInitial] = useState<{ text: string; label?: string; mail?: string } | null>(null);

  // What a stay costs, one question at a time: the live price or your own, then your own, or the rooms for these dates
  const [rateEditor, setRateEditor] = useState<{ hotel: Hotel; rate: string; step: 'which' | 'own' | 'rooms' } | null>(null);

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
      [tripId]: patch({ ...EMPTY_META, ...prev[tripId] }),
    }));
  };

  // Home's trip cards open the Trip Planner on that trip
  const linkParams = useLocalSearchParams<{ trip?: string; at?: string; add?: string; weather?: string; edit?: string; more?: string; tab?: string }>();
  // the page's parts; a link can ask for one (/my-trips?tab=costs)
  const [tab, setTab] = useState<TripTab>('plan');
  const pageScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pickTab = (k: TripTab) => {
    setTab(k);
    setCoverGone(false);
    pageScroll.current?.scrollTo({ y: 0, animated: false });
  };
  useEffect(() => {
    const want = TRIP_TABS.find((x) => x.k === linkParams.tab);
    if (!want) return;
    setTab(want.k);
    router.setParams({ tab: undefined } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkParams.tab]);
  const linkOpened = useRef('');
  useEffect(() => {
    const want = typeof linkParams.trip === 'string' ? linkParams.trip : '';
    // once for each link: every change to the list went back to that trip, so one just added stayed hidden (31 Dec 2026)
    const link = `${want}|${linkParams.at ?? ''}`;
    const trip = allCollections.find((c) => c.id === want);
    if (want && linkOpened.current !== link && trip) {
      linkOpened.current = link;
      if (trip.flightOnly) setGuest(want);
      userPickedTripRef.current = true;
      setSelectedTripId(want);
    }
  }, [linkParams.trip, linkParams.at, allCollections]);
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
    const todayIso = localDay();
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
    // a plan saved without one of its parts still opens (28 Dec 2026)
    () => (activeTrip && metaMap[activeTrip.id] ? { ...EMPTY_META, ...metaMap[activeTrip.id] } : EMPTY_META),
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
    // a stand-in start (the 10th of a month) gives way to the flight there, for good
    const wrong = Object.keys(metaMap).filter((id) => id !== SHOWCASE_TRIP_ID && metaMap[id]?.startDate && plannedStart(metaMap[id]) !== metaMap[id].startDate);
    if (wrong.length) persistMeta((prev) => ({ ...prev, ...Object.fromEntries(wrong.filter((id) => prev[id]).map((id) => [id, { ...prev[id], startDate: plannedStart(prev[id]) }])) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metaReady, metaMap, hotelById, tripCollections]);

  const startDateIso = useMemo(
    () =>
      plannedStart(activeMeta) ||
      (activeMeta.arrivalLeg?.date && /^\d{4}-\d{2}-\d{2}$/.test(activeMeta.arrivalLeg.date) ? activeMeta.arrivalLeg.date : '') ||
      defaultStartDateForMonth(activeTrip?.targetMonth),
    [activeMeta, activeTrip?.targetMonth]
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
    const arr = activeMeta.arrivalLeg;
    const dep = activeMeta.departureLeg;
    // a flight added as a trip of its own has a route before it has a hotel
    if (!stops.length && !arr && !dep) return out;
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
    // never beside a real flight out: London to Mexico City and a guessed Cancún to London read as going back by way of London
    // (Oliver, 31 Dec 2026)
    if (!dep && !arr && home && lastAp && home.code !== lastAp.code && far(home, lastAp) && !(firstAp && lastAp.code === firstAp.code)) {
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
  const hasMap = Boolean(activeTrip && (hasGeoStops || tripJourneys.length));
  const { height: winH } = useWindowDimensions();
  // Wide screens (iPad, the open Duo, a phone on its side): the page in a panel on the left and the map always beside it.
  // A phone held upright: one page, with the map in its own tab.
  const landscapePhone = winW > winH && winH < 520 && winW >= 560;
  const wide = winW >= 700 || landscapePhone;
  const { isTabletop, isBook } = useFoldablePosture();
  // half folded like a laptop, inside screen on: the map stands up on top and the plan lies below (Oliver, 28 Dec 2026)
  const laptop = isTabletop && hasMap && Math.min(winW, winH) >= 560;
  const sideMode = wide && hasMap && !laptop;
  // the map and the trip's photo are rounded boxes with a gap round them (lib/floatBox)
  const floating = laptop || (sideMode && !landscapePhone);
  const room = floatRoom(insets);
  const sidePanelW = landscapePhone ? Math.round(Math.min(400, Math.max(300, winW * 0.47))) 
    // an iPad: half and half with the map, as on Home (Oliver, 29 Dec 2026)
    : winW >= 1000 ? Math.round(Math.min(700, winW * 0.5)) : Math.round(Math.min(520, Math.max(360, winW * 0.44)));
  // a small screen (the folded Duo's cover screen either way up, a phone on its side, small phones): a shorter photo
  const compactCard = winH < 520 || (winW < 520 && winH < 760);

  // the journal: picked from a tent board or Tools (any device), or held like a book where gravity can tell (lib/journalMode)
  const journalPick = useJournalChoice();
  const bookHeld = useBookHeld();
  const journalOn = journalWanted(journalPick, bookHeld);
  // book posture (foldable held open like a book): the trip journal, one day across two pages (TripBookView).
  // "Full trip" on it goes back to this planner until the phone is folded again.
  const [bookOff, setBookOff] = useState(false);
  useEffect(() => {
    if (!bookHeld) setBookOff(false);
  }, [bookHeld]);
  useEffect(() => {
    if (journalPick === 'journal') setBookOff(false);
  }, [journalPick]);
  // Half-folded (tent or laptop pose): just the map with score-only pins. One tap on the chip brings the details back.
  const [glanceOff, setGlanceOff] = useState(false);
  useEffect(() => {
    if (!isTabletop) setGlanceOff(false);
  }, [isTabletop]);
  const tripGlance = isTabletop && !glanceOff && !laptop;

  // Android's bottom inset is exactly the taskbar / gesture bar, so things sat right on it (Oliver 21 Dec, open Fold):
  // keep a 12 dp gap above it, as the home indicator's inset gives on iPhone
  const sheetBottomGap = Math.max(insets.bottom + (Platform.OS === 'android' ? 12 : 0), barSpace, 10);
  // white over the trip's photo and the map, dark once the cream page has scrolled up under the clock. See
  // lib/useScreenStatusBar.ts. The book-posture journal is a cream page in light mode: dark there (final QA 12 Dec)
  const [coverGone, setCoverGone] = useState(false);
  const headFixed = sideMode && !landscapePhone;
  const underClock = coverGone && !headFixed && !laptop && !(tripGlance && hasMap);
  // floating boxes leave the page's cream behind the clock, but for the open Duo's, which stands over the map
  const creamClock = floating && !(process.env.EXPO_OS === 'ios' && (insets.left > 40 || insets.right > 40));
  const [screenFocused, setScreenFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, [])
  );
  // the tab's page and the map's place under it
  const [headH, setHeadH] = useState(0);
  const mapOn = hasMap && (tripGlance || sideMode || laptop || tab === 'map');
  // the map across the whole screen, by its button or a tap on it (Oliver, 28 Dec 2026: "every map should be openable in full
  // screen"). On a folded phone the Map tab opens that way at once, with the tabs floating on it: the photo took a third of it.
  const [wantFull, setWantFull] = useState(false);
  const mapFull = wantFull && mapOn && !tripGlance;
  const mapBare = !mapFull && hasMap && tab === 'map' && !sideMode && !laptop && !tripGlance && (compactCard || (winW < 600 && !landscapePhone));
  const mapAll = mapFull || mapBare;
  useEffect(() => { setWantFull(false); }, [tab, activeTrip?.id]);
  useEffect(() => {
    if (!mapFull || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setWantFull(false); return true; });
    return () => sub.remove();
  }, [mapFull]);
  const barStyle = isDark || mapAll ? 'light' : journalOn && !bookOff ? 'dark' : activeTrip && !underClock && !creamClock ? 'light' : 'dark';
  useScreenStatusBar(barStyle);
  useDarkFoot(mapAll);
  // under the page's own buttons, which the Duo keeps down its side
  const clearTop = Math.max(insets.top, 12) + (process.env.EXPO_OS === 'ios' && Math.max(insets.left, insets.right) > 40 ? 8 : 54);
  // built when it is first wanted, then kept behind the other tabs so it never loads twice
  const [mapBuilt, setMapBuilt] = useState(false);
  useEffect(() => {
    if (mapOn) setMapBuilt(true);
  }, [mapOn]);
  // no Map tab where the map is beside the page already, or with no places to show
  const tabs = hasMap && !sideMode && !laptop ? TRIP_TABS : TRIP_TABS.filter((x) => x.k !== 'map');
  const shownTab: TripTab = tabs.some((x) => x.k === tab) ? tab : 'plan';
  // bottom of the search bar over the map (measured)
  const [topStackBottom, setTopStackBottom] = useState(0);
  // the phone's own buttons are over the map's top corner where it reaches the top of the screen
  const topStackY = mapFull ? clearTop : mapBare ? headH + 2 : floating ? (process.env.EXPO_OS === 'ios' ? Math.max(insets.top, 12) + 62 - room.top : 12) : sideMode ? Math.max(insets.top, 12) + 10 : 12;
  const mapGap = mapAll ? sheetBottomGap : floating ? Math.max(10, laptop ? 10 : sheetBottomGap - room.bottom) : sheetBottomGap;
  // Apple's Maps logo and Google's: clear of the tab bar. MapKit's own safe area already holds it
  useFocusEffect(
    useCallback(() => {
      const mkBottom = Platform.OS === 'ios' ? (mapKitSafeArea()?.bottom ?? insets.bottom) : 0;
      setMapBottomInset(mapOn ? Math.max(0, sheetBottomGap - mkBottom) : 0);
    }, [mapOn, sheetBottomGap, insets.bottom])
  );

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
  const guidePrice = useLocalPriceRange();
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
        fxRates,
        activeMeta.gapBefore
      ),
    [startDateIso, orderedStopHotels, activeMeta.nightsByHotel, activeMeta.gapBefore, activeMeta.rateByHotel, liveRates, currency, fxRates]
  );
  // the cover comes up by itself for a trip just added, and for one tapped in Quick view (Oliver, 31 Dec 2026: "It seems hidden")
  const coverFull = !!activeTrip && (schedule.length > 0 || !activeTrip.hotelIds.length); // its hotels are in, or it has none
  const coverDue = coverFull && (coverAsked || newTrip.current === activeTrip.id) && !pickerOpen && !importOpen && !createOpen;
  useEffect(() => {
    if (!coverDue) return;
    const id = setTimeout(() => { newTrip.current = null; setCoverAsked(false); if (coverFirst()) setCoverOpen(true); }, 500);
    return () => clearTimeout(id);
  }, [coverDue]);
  const coverNow = !!coverFrom && metaReady && activeTrip?.id === coverFrom.id && coverFull;
  // a tap must not open another trip's later
  useEffect(() => {
    if (!coverAsked) return;
    const id = setTimeout(() => setCoverAsked(false), 3000);
    return () => clearTimeout(id);
  }, [coverAsked]);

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
  const bookJournal = journalOn && !bookOff && Boolean(activeTrip) && schedule.length > 0;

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

  const scDark = isDark;
  const sc = {
    pageBg: scDark ? '#141210' : colors.sand,
    cardBg: scDark ? '#221E1B' : '#FFFFFF',
    cardBorder: scDark ? '#383029' : '#ECE0D3',
    pillBg: scDark ? '#2E2824' : colors.sand,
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
      const was = cur.nightsByHotel[hotelId] ?? 3;
      const n = Math.max(1, Math.min(90, was + delta));
      return { ...cur, gapBefore: gapsForNights(cur, orderedStopHotels.map((h) => h.id), hotelId, n - was), nightsByHotel: { ...cur.nightsByHotel, [hotelId]: n } };
    });
  };

  /** the stay whose dates are being changed in the calendar */
  const [datesFor, setDatesFor] = useState<string | null>(null);
  const datesStop = datesFor ? schedule.find((s) => s.hotel.id === datesFor) : undefined;
  const setStayDates = (hotelId: string, checkIn: string, checkOut: string) => {
    if (!activeTrip) return;
    const tripId = activeTrip.id;
    const was = activeMeta;
    const next = placeStay(schedule.map((s) => ({ id: s.hotel.id, checkIn: s.checkIn, checkOut: s.checkOut })), hotelId, checkIn, checkOut);
    if (!next) return;
    updateActiveMeta(tripId, (cur) => ({
      ...cur,
      startDate: next.startDate,
      order: next.order,
      nightsByHotel: { ...cur.nightsByHotel, ...next.nights },
      gapBefore: next.gaps,
      ...(cur.bookedCheckIn?.[hotelId] ? { bookedCheckIn: { ...cur.bookedCheckIn, [hotelId]: checkIn } } : null),
    }));
    const beside = next.before ? schedule.find((s) => s.hotel.id === next.before?.id)?.hotel.name : null;
    offerUndo(
      beside && next.before ? t('Dates changed. {name} now ends {date}', { name: beside, date: formatFullDateIso(next.before.checkOut) }) : t('Dates changed'),
      () => updateActiveMeta(tripId, () => was)
    );
    offerTripAlerts();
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
    // the two that change places stand one after the other
    updateActiveMeta(tripId, (cur) => ({ ...cur, order: copy, gapBefore: { ...cur.gapBefore, [item]: 0, [ids[target]]: 0 } }));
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
      const gaps = { ...cur.gapBefore };
      const rates = { ...cur.rateByHotel };
      let order = ids.filter((id) => id !== stopId);
      if (!isRepeatStay(stopId)) {
        const promote = repeats[0];
        order = order.map((id) => (id === promote ? base : id));
        if (nights[promote] != null) nights[base] = nights[promote];
        else delete nights[base];
        if (rates[promote] != null) rates[base] = rates[promote];
        else delete rates[base];
        if (gaps[promote] != null) gaps[base] = gaps[promote];
        else delete gaps[base];
        delete gaps[promote];
        delete nights[promote];
        delete rates[promote];
      } else {
        delete nights[stopId];
        delete gaps[stopId];
        delete rates[stopId];
      }
      return { ...cur, order, nightsByHotel: nights, gapBefore: gaps, rateByHotel: rates };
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
  /** the flight typed in that sheet, when it turns out to be a family member's */
  const [familyStart, setFamilyStart] = useState<{ flight: string; date: string } | null>(null);
  const [flightSheet, setFlightSheet] = useState<{ slot: 'pair' | 'arrival' | 'departure'; from: Hotel; to: Hotel; target: FlightSheetTarget } | null>(null);
  const stopDates = (id: string) => schedule.find((x) => x.hotel.id === id);
  const openFlightSheet = (slot: 'pair' | 'arrival' | 'departure', from: Hotel, to: Hotel, after?: TransportLeg, change?: TransportLeg) => {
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
    // a trip nobody has dated yet has only a stand-in (the 10th of some month): the flight starts on today (Oliver, 1 Jan 2027)
    const standIn = !Object.values(activeMeta.bookedCheckIn || {}).some(Boolean) && !legFlights(activeMeta.arrivalLeg).some((l) => l.date) && (!activeMeta.startDate || activeMeta.startDate === defaultStartDateForMonth(Number(activeMeta.startDate.slice(5, 7)))) && activeTrip?.id !== SHOWCASE_TRIP_ID;
    const date = standIn ? undefined : slot === 'arrival' ? stopDates(to.id)?.checkIn : stopDates(from.id)?.checkOut;
    // a flight already there: the same page, filled in with it
    if (change) {
      setFlightSheet({ slot, from, to, target: { label: [name, where].filter(Boolean).join(' · '), fromCode: change.fromCode, toCode: change.toCode, date: change.date, change, alone: onlyFlight(change) } });
      return;
    }
    // the next flight of a journey: from where the last one lands, that day, and the far end left open
    if (after) {
      setFlightSheet({ slot, from, to, target: { label: [name, t('Connecting flight')].filter(Boolean).join(' · '), fromCode: after.toCode || '', toCode: '', date: after.date || date || undefined } });
      return;
    }
    setFlightSheet({ slot, from, to, target: { label: [name, where].filter(Boolean).join(' · '), fromCode, toCode, date: date || undefined } });
  };

  /** changed on the same simple page a flight is added on; trains, cars and ferries keep the long one */
  const simpleFlight = (l?: TransportLeg): l is TransportLeg => l?.mode === 'flight' && !!l.carrier;

  /** a trip that adding this one flight made: it goes when the flight goes, never left behind blank (Oliver, 29 Dec 2026) */
  const onlyFlight = (l?: TransportLeg) => !!activeTrip && !!l && !ownStays.length && !ownPlans.length && isOnlyThisFlight(activeTrip, activeMeta, flightLegKey(l), airportTown(l.fromCode), airportTown(l.toCode), (x) => legFlights(x).map(flightLegKey));

  /** a number or day picked on the simple page and not saved: its times and seat are not the old flight's */
  const withDraft = (l: TransportLeg | undefined, draft?: FlightDraft | null) => (l && draft ? swapFlight(l, { mode: 'flight', ...draft }) : l);
  const openLegEditor = (from: Hotel, to: Hotel, direct = false, draft?: FlightDraft | null) => {
    lightImpact();
    const existing = withDraft(activeMeta.legsByPair[legPairKey(from.id, to.id)], draft);
    const dist = distanceKmBetween(from, to);
    const defaultMode: TransportMode = dist != null && dist < 80 ? 'transfer' : 'flight';
    if (!existing && !direct && defaultMode === 'flight') return openFlightSheet('pair', from, to);
    if (!direct && simpleFlight(existing)) return openFlightSheet('pair', from, to, undefined, existing);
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

  // no hotels yet: where the flight goes stands in for the first and last stay
  const place = orderedStopHotels.length ? null : tripPlace(activeMeta);
  const placeStop = { id: '', name: place?.town || activeTrip?.name || '', location: place?.town || activeTrip?.name || '', country: place?.country ?? '', lat: place?.lat, lng: place?.lng } as unknown as Hotel;
  const openEndLegEditor = (slot: 'arrival' | 'departure', direct = false, draft?: FlightDraft | null) => {
    lightImpact();
    const stop = (slot === 'arrival' ? orderedStopHotels[0] : orderedStopHotels[orderedStopHotels.length - 1]) ?? placeStop;
    const existing = withDraft(slot === 'arrival' ? activeMeta.arrivalLeg : activeMeta.departureLeg, draft);
    if (!existing && !direct) return openFlightSheet(slot, stop, stop);
    if (!direct && simpleFlight(existing)) return openFlightSheet(slot, stop, stop, undefined, existing);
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
    // the address is cleared once it has opened: the same flight can be opened again
    if (!want) editDone.current = '';
    if (!want || editDone.current === want || !activeTrip || activeTrip.id !== linkParams.trip) return;
    const m = activeMeta;
    const is = (l?: TransportLeg) => !!l && flightLegKey(l) === want;
    let opened = false;
    // the empty seat, plane and booking code go straight to the page that has them
    const more = linkParams.more === '1';
    if (is(m.arrivalLeg)) { openEndLegEditor('arrival', more); opened = true; }
    else if (is(m.departureLeg)) { openEndLegEditor('departure', more); opened = true; }
    else {
      const pair = Object.entries(m.legsByPair || {}).find(([, l]) => is(l));
      const [a, b] = pair ? pair[0].split('__') : [];
      const from = orderedStopHotels.find((h) => h.id === a);
      const to = orderedStopHotels.find((h) => h.id === b);
      if (from && to) { openLegEditor(from, to, more); opened = true; }
    }
    if (!opened) return;
    editDone.current = want;
    router.setParams({ edit: undefined, more: undefined } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkParams.edit, linkParams.more, linkParams.trip, activeTrip?.id, activeMeta, orderedStopHotels]);

  const legIn = (slot: 'pair' | 'arrival' | 'departure', key: string) => (slot === 'arrival' ? activeMeta.arrivalLeg : slot === 'departure' ? activeMeta.departureLeg : activeMeta.legsByPair[key]);
  // a trip named after this flight ("London to Bangkok") is named after the one now in its place
  const rename = (was?: TransportLeg, now?: TransportLeg) => {
    const name = activeTrip ? tripNameAfter(activeTrip.name, was, now, t('to')) : null;
    if (activeTrip && name) renameTripCollection(activeTrip.id, name);
  };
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
            // moved to another day with no stays yet: the trip moves with its flight
            ...((!cur.startDate || (how === 'edit' && !orderedStopHotels.length && cur.startDate === old?.date)) && leg.date && /^\d{4}-\d{2}-\d{2}$/.test(leg.date) ? { startDate: leg.date } : {}),
          }
        : slot === 'departure'
        ? { ...cur, departureLeg: leg }
        : { ...cur, legsByPair: { ...cur.legsByPair, [key]: leg } };
    });
    if (how === 'edit') rename(legIn(slot, key), raw);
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

  /** `keepRest`: only the first flight goes, its connections stay */
  const clearLeg = (at: { from: Hotel; to: Hotel; slot?: 'pair' | 'arrival' | 'departure' }, keepRest = false) => {
    if (!activeTrip) return;
    lightImpact();
    const key = legPairKey(at.from.id, at.to.id);
    const slot = at.slot || 'pair';
    const had = legIn(slot, key);
    if (keepRest) rename(had, legFlights(had)[1]);
    updateActiveMeta(activeTrip.id, (cur) => {
      const rest = keepRest ? legFlights(slot === 'arrival' ? cur.arrivalLeg : slot === 'departure' ? cur.departureLeg : cur.legsByPair[key]).slice(1) : [];
      const left = rest.length ? chainLegs(rest) : undefined;
      if (slot === 'arrival') return { ...cur, arrivalLeg: left };
      if (slot === 'departure') return { ...cur, departureLeg: left };
      const nextLegs = { ...cur.legsByPair };
      if (left) nextLegs[key] = left;
      else delete nextLegs[key];
      return { ...cur, legsByPair: nextLegs };
    });
  };
  const clearLegEditor = () => {
    if (!legEditor || !activeTrip) return;
    const { id, name } = activeTrip;
    if (legEditor.mode === 'flight' && onlyFlight(legEditor.base)) {
      Alert.alert(t('Delete {flight}?', { flight: (legEditor.carrier || t('This flight')).toUpperCase() }), t('The trip {trip} goes too, as nothing else is in it.', { trip: name }), [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Delete'), style: 'destructive', onPress: () => { setLegEditor(null); deleteTripCollection(id); } },
      ]);
      return;
    }
    clearLeg(legEditor);
    setLegEditor(null);
  };

  /** Adds what the booking import found: hotels (with their dates and nights) and the transport between them. */
  const applyImportWithRoutes = async (items: ImportedItem[], into: string) => applyImport(await withRoutes(items), into);

  /** a trip made for a booking is called after where it goes */
  const nameForImport = (items: ImportedItem[]): string => {
    for (const i of items) {
      if (i.kind === 'stay') {
        const ours = i.hotelId ? hotelById.get(i.hotelId) : undefined;
        const town = ours ? townOf(ours) : i.hotelName === 'Hotel booking' ? '' : i.hotelName;
        if (town) return town;
      }
    }
    const r = routeOf(items);
    return r ? `${airportTown(r.from)} ${t('to')} ${airportTown(r.to)}` : t('My trip');
  };

  const applyImport = (items: ImportedItem[], into: string) => {
    let tripOrNull: TripCollection | null = into === NEW_TRIP ? null : tripCollections.find((x) => x.id === into) ?? activeTrip;
    if (!tripOrNull) {
      const created = createTripCollection(nameForImport(items));
      if (!created) return;
      tripOrNull = created;
      newTrip.current = created.id;
      userPickedTripRef.current = true;
      setSelectedTripId(created.id);
    }
    const trip = tripOrNull as TripCollection;
    const tripId = trip.id;
    // stay on the trip it was added to, whatever the new dates do to the order
    userPickedTripRef.current = true;
    setSelectedTripId(tripId);
    const stays = items.filter((i): i is ImportedStay => i.kind === 'stay');
    const legs = items.filter((i): i is ImportedLeg => i.kind === 'transport');
    // a hotel StayOdds does not have used to be dropped while the app said "Added 1" (Oliver, 31 Dec 2026)
    const own = stays.filter((st) => !st.hotelId);
    if (own.length) void addOwnStays(tripId, own);
    const ids = new Set(trip.hotelIds);
    for (const st of stays) {
      if (st.hotelId && !ids.has(st.hotelId)) {
        toggleHotelInCollection(tripId, st.hotelId);
        ids.add(st.hotelId);
      }
    }
    const isOpen = trip.id === activeTrip?.id;
    const savedOrder = metaMap[trip.id]?.order ?? [];
    const currentOrder = isOpen ? orderedStopHotels.map((h) => h.id) : [...savedOrder.filter((k) => trip.hotelIds.includes(baseHotelId(k))), ...trip.hotelIds.filter((id) => !savedOrder.includes(id))];
    updateActiveMeta(tripId, (cur) => {
      const firstDay = isOpen ? startDateIso : tripStart(cur) || startDateIso;
      const next: TripPlanMeta = { ...cur, nightsByHotel: { ...cur.nightsByHotel }, legsByPair: { ...cur.legsByPair } };
      const all = [...currentOrder, ...[...ids].filter((id) => !currentOrder.includes(id))];
      const checkIns: Record<string, string> = {};
      // a trip with no dates of its own takes the booking's: its other hotels follow
      const dates = Boolean(cur.startDate || tripStart(cur));
      let cursor = cur.startDate || firstDay;
      for (const [i, id] of (dates ? currentOrder : []).entries()) {
        checkIns[id] = i ? addDaysIso(cursor, gapDays(cur, id)) : cursor;
        cursor = addDaysIso(checkIns[id], cur.nightsByHotel[id] ?? 3);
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
        if (st.nights) next.nightsByHotel[key] = Math.min(90, Math.max(1, st.nights));
      }
      next.bookedCheckIn = booked;
      const dated = all.filter((id) => checkIns[id]).sort((a, b) => checkIns[a].localeCompare(checkIns[b]));
      next.order = [...dated, ...all.filter((id) => !checkIns[id])];
      // a hotel booked for later keeps its own day, with the days between left free (1 Jan 2027)
      next.gapBefore = gapsFromDates(dated, checkIns, next);
      if (datedImport && dated.length) next.startDate = checkIns[dated[0]];
      // an empty trip starts with it; one with a flight already keeps its own first day
      else if (!all.length && !legs.length && !allTripLegs(cur).length) next.startDate = own.map((st) => st.checkIn).filter(Boolean).sort()[0] || next.startDate;
      // where each stop sits once the import is in
      const sched: { id: string; checkIn: string; checkOut: string }[] = [];
      let c2 = next.startDate || firstDay;
      for (const [i, id] of next.order.entries()) {
        const n = next.nightsByHotel[id] ?? 3;
        if (i) c2 = addDaysIso(c2, gapDays(next, id));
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
          Object.assign(next, addToOpenTrip(next, leg));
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
          next.arrivalLeg = joinLeg(next.arrivalLeg, leg);
        } else if (lg.date >= sched[sched.length - 1].checkOut) {
          next.departureLeg = joinLeg(next.departureLeg, leg);
        } else {
          let best = 0;
          let bestD = Infinity;
          for (let i = 0; i < sched.length - 1; i++) {
            const out = sched[i].checkOut, back = sched[i + 1].checkIn;
            const d = lg.date >= out && lg.date <= back ? 0 : Math.min(Math.abs(Date.parse(out) - Date.parse(lg.date)), Math.abs(Date.parse(back) - Date.parse(lg.date)));
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          }
          if (sched.length >= 2) next.legsByPair[legPairKey(sched[best].id, sched[best + 1].id)] = joinLeg(next.legsByPair[legPairKey(sched[best].id, sched[best + 1].id)], leg);
          else next.departureLeg = joinLeg(next.departureLeg, leg);
        }
      }
      if (unplaced) setTimeout(() => showToast(t('Some transport had no date; open a stop to add it')), 2800);
      return next;
    });
    setImportOpen(false);
    setImportInitial(null);
    setImportFresh(false);
    showToast(t('Added {n} from your bookings', { n: items.length }));
  };

  // hotels booked elsewhere that we do not have: in the plan, and on the trip map by their address (Oliver, 31 Dec 2026)
  const ownStays = useOwnStays(activeTrip?.id);
  const ownCounts = useOwnCounts();
  const { plans: ownPlans } = useDayPlans(activeTrip?.id);
  useEffect(() => {
    if (activeTrip?.id) void placeOwnStays(activeTrip.id, ownStays);
  }, [activeTrip?.id, ownStays]);
  const ownPins = useMemo(
    () => ownStays.flatMap((s, i) => (s.lat != null && s.lng != null ? [{ id: `own-${i}-${s.checkIn || ''}`, num: i + 1, label: ownStayLetter(i), lat: s.lat, lng: s.lng, title: s.hotelName }] : [])),
    [ownStays]
  );
  const importTrips = useMemo<ImportTrip[]>(
    () => importTripsOf(sortedTrips.filter((x) => x.id !== SHOWCASE_TRIP_ID || x.id === activeTrip?.id), metaMap, hotelById),
    [sortedTrips, metaMap, hotelById, activeTrip?.id]
  );
  const addressesReady = useRef<Promise<void> | null>(null);
  useEffect(() => {
    addressesReady.current = localNamesTable().then((table) => knowAddresses(table as Parameters<typeof knowAddresses>[0])).catch(() => undefined);
  }, []);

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

  // a booking found on another page (components/FoundTripHost.tsx) becomes a trip here, once the saved trips are read
  const applyNow = useRef(applyImportWithRoutes);
  useEffect(() => { applyNow.current = applyImportWithRoutes; });
  useFocusEffect(
    useCallback(() => {
      if (!metaReady) return;
      const take = () => { const w = takeForTrips(); if (w) void applyNow.current(w.items, w.into); };
      take();
      return onSentToTrips(take);
    }, [metaReady])
  );

  /** an empty rate takes your own price off, and the live one (or the usual one) counts again */
  const saveRateEditor = (rate: string) => {
    if (!activeTrip || !rateEditor) return;
    lightImpact();
    const num = Number(rate.replace(/[^0-9.]/g, ''));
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
    const created = createTripCollection(name);
    if (created) {
      userPickedTripRef.current = true;
      setSelectedTripId(created.id);
      newTrip.current = created.id;
      setNewTripName('');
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

  const handleCalendarExport = async () => {
    if (!activeTrip || !schedule.length) return;
    // 1.3.6: straight into the phone's calendar (permission asked now, on tap); older builds keep the .ics file
    if (calendarAvailable()) {
      lightImpact();
      const r = await addTripToCalendar({ tripId: activeTrip.id, schedule, meta: activeMeta, homeZone });
      if (r.status === 'ok') {
        if (r.left && Platform.OS === 'ios') {
          // iPhone lets us add but never change or remove
          Alert.alert(t('Added with the new details'), t('The old ones may still be in your calendar. Your phone only lets StayOdds add, so please delete those yourself.'));
          return;
        }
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
        : flying && leg ? openFlightLink(leg) : 'stayodds://my-trips';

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
      // a flight has ONE card, made in lib/liveFlight. This page used to put up its own, with no airline logo or flight
      // number, over the good one (Oliver's Duo, AM 8, 29 Dec 2026: the Aeromexico logo vanished from the Lock Screen)
      const flightCard = flying && leg?.fromCode && leg?.toCode ? legTimes(leg, homeZone) : null;
      const takesOff = flightCard?.depart?.getTime();
      if (silent && takesOff) {
        const { startNextFlightLive } = require('../lib/liveFlight') as typeof import('../lib/liveFlight');
        await startNextFlightLive({ auto: true });
        return;
      }
      if (silent && (await AsyncStorage.getItem(autoKey))) return;
      const { flightLivePayload } = require('../lib/liveFlight') as typeof import('../lib/liveFlight');
      const lands = flightCard?.arrive && !flightCard.estimated ? flightCard.arrive.getTime() : undefined;
      const ok = await startTripLiveActivity(takesOff && leg ? await flightLivePayload(leg, activeTrip.name, next.hotel.id, takesOff, lands && lands > takesOff ? lands : undefined, homeZone) : {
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
          void forgetOwnStays(trip.id);
        },
      },
    ]);
  };

  // ---------------- the page: Plan, Map, Costs, Tools (Oliver, 27 Dec 2026) ----------------
  const cc = tripCardColors(isDark);
  const [openStop, setOpenStop] = useState<string | null>(null);
  const [openLeg, setOpenLeg] = useState<string | null>(null);
  const [packingOpen, setPackingOpen] = useState(false);
  const { openLoyalty, loyaltySheets } = useLoyaltySheets();
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  /** the plus menu's "Add to Thailand" is open: hotel, flight, bookings */
  const [addInto, setAddInto] = useState(false);
  /** New trip, second question */
  const [naming, setNaming] = useState(false);
  /** New trip, "Other ways to start" */
  const [otherStart, setOtherStart] = useState(false);
  useEffect(() => {
    if (createOpen) return;
    const again = setTimeout(() => { setNaming(false); setOtherStart(false); }, 300);
    return () => clearTimeout(again);
  }, [createOpen]);
  const [recapOpen, setRecapOpen] = useState(false);
  const recapData = useMemo(() => buildRecap(schedule, activeMeta, ownStays), [schedule, activeMeta, ownStays]);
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

  /** the hotel's card on the Lock Screen, from its button (Oliver, 31 Dec 2026) */
  const lockStay = async (h: Hotel, checkIn: string, checkOut: string, nights: number, odds: number | null) => {
    if (!activeTrip) return;
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const res = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) return showToast(t('Allow notifications for StayOdds to see your hotel there.'));
    }
    const ok = await startStayCard(activeTrip.id, activeTrip.name, { ...h, id: baseHotelId(h.id) }, checkIn, checkOut, nights, odds);
    if (Platform.OS === 'ios') showToast(ok ? t('{name} is on your Lock Screen').replace('{name}', h.name) : t('Turn on Live Activities for StayOdds in Settings.'));
    else showToast(ok ? t('{name} is in your notifications').replace('{name}', h.name) : t('Not available'));
  };

  /** Add flight: our own flight search, for the first missing one (getting there, between stops, going home) */
  const addFlight = () => {
    const stops = orderedStopHotels;
    if (!activeMeta.arrivalLeg) return openEndLegEditor('arrival');
    for (let i = 0; i < stops.length - 1; i++) {
      if (!activeMeta.legsByPair[legPairKey(stops[i].id, stops[i + 1].id)]) return openLegEditor(stops[i], stops[i + 1]);
    }
    if (!activeMeta.departureLeg) return openEndLegEditor('departure');
    openEndLegEditor('arrival');
  };

  // with the hotels StayOdds does not have: one booked to 3 January stood under "29 Dec to 1 Jan · 1 hotel · 3 nights"
  const span = tripSpan(schedule, ownStays);
  const hotelCount = orderedStopHotels.length + ownStays.length;
  const tripMetaLine = [
    span.start && span.end ? `${stayRange(span.start, span.end)} ${span.end.slice(0, 4)}` : formatFullDateIso(startDateIso),
    !hotelCount ? null : hotelCount === 1 ? t('1 hotel') : t('{0} hotels', { 0: hotelCount }),
    metaReady && span.nights ? nightsLabel(span.nights) : null,
  ].filter(Boolean).join(' · ');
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

  const openWeather = () => { lightImpact(); openTripWeather(activeTrip?.name || t('Weather'), weatherStops); };
  /** the transport before the first stop, between two stops or after the last */
  const renderLegRow = (key: string, slot: 'arrival' | 'departure' | 'pair', from: Hotel, to: Hotel | null) => {
    const leg = slot === 'arrival' ? activeMeta.arrivalLeg : slot === 'departure' ? activeMeta.departureLeg : to ? activeMeta.legsByPair[legPairKey(from.id, to.id)] : undefined;
    const onPress = slot === 'pair' && to ? () => openLegEditor(from, to) : () => openEndLegEditor(slot === 'departure' ? 'departure' : 'arrival');
    const isAir = leg?.mode === 'flight' || leg?.mode === 'seaplane';
    const modeObj = leg ? TRANSPORT_MODES.find((m) => m.key === leg.mode) : undefined;
    if (!leg) {
      const text =
        slot === 'arrival'
          ? t('+ Getting there · flight or boat to {place}', { place: shortPlace(from.location) || from.location })
          : slot === 'departure'
          ? span.end > (schedule[schedule.length - 1]?.checkOut ?? span.end)
            ? `+ ${t('Going home')}`
            : t('+ Going home · from {place}', { place: shortPlace(from.location) || from.location })
          : `${t('+ Add transport')} · ${shortPlace(from.location)} → ${shortPlace(to?.location)}`;
      return (
        <LegLine key={key} icon={slot === 'departure' ? 'home-outline' : 'add-circle-outline'} text={text} empty c={cc} onPress={onPress} />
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
    // every flight in its own box in the airline's colour, always open: airline, times, gate, weather where it lands, and the buttons to add
    // a connection or change it (Oliver, 27 Dec 2026: "just make that always available, and maybe try a different color")
    if (isAir && chain.every((f) => f.carrier || f.departTime)) {
      return (
        <SwipeToDelete key={key} label={t('Remove')} onDelete={() => swipeDeleteLeg(slot, from, to ?? undefined)}>
          <View style={{ gap: 8, paddingVertical: 10 }}>
            {chain.map((f, fi) => (
              <FlightBox
                key={flightLegKey(f)}
                leg={f}
                c={cc}
                homeZone={homeZone}
                slotName={fi ? null : slot === 'arrival' ? t('Getting there') : slot === 'departure' ? t('Going home') : null}
                landing={weatherStops.find((w) => w.key === `fly-${(f.toCode || '').toUpperCase()}@${f.date}`)}
                onWeather={openWeather}
                onConnection={fi === chain.length - 1 ? () => openFlightSheet(slot, from, to || from, chain[chain.length - 1]) : undefined}
                onChange={fi === chain.length - 1 ? onPress : undefined}
              />
            ))}
          </View>
        </SwipeToDelete>
      );
    }
    return (
      <SwipeToDelete key={key} label={t('Remove')} onDelete={() => swipeDeleteLeg(slot, from, to ?? undefined)}>
        <LegLine
          icon={(modeObj?.icon as string) || 'airplane-outline'}
          code={chain.length > 1 ? chain.map((x) => x.carrier).filter(Boolean).join(' + ') || modeObj?.label : leg.carrier || modeObj?.label}
          text={text || t('Tap to add the time')}
          c={cc}
          // a flight with a number opens in Flights (live status, gate, Wallet); editing is in its opened row
          // (Oliver 14 Dec: flights stay in the planner but open Flights; cities in Flights open the planner)
          onPress={leg.mode === 'flight' && leg.carrier ? () => router.push({ pathname: '/flights', params: { carrier: leg.carrier || '', date: leg.date || '' } } as never) : onPress}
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
        </LegLine>
      </SwipeToDelete>
    );
  };

  const renderStop = (item: (typeof schedule)[number], idx: number) => {
    if (!activeTrip) return null;
    const { hotel: h, nights } = item;
    const odds = computeStayOdds(h).greatStayOdds;
    const bestSeason = activeTrip.targetMonth ? isBestInMonth(h, activeTrip.targetMonth) : null;
    return (
      <View key={h.id}>
      <SwipeToDelete label={t('Remove')} onDelete={() => swipeDeleteStop(h)}>
        <StopRow
          num={item.stopNumber}
          hotel={h}
          when={`${stayRange(item.checkIn, item.checkOut)} · ${nightsLabel(nights)}`}
          checkIn={item.checkIn}
          checkOut={item.checkOut}
          onWeather={openWeather}
          onDates={() => setDatesFor(h.id)}
          onLock={activeTrip.id !== SHOWCASE_TRIP_ID && stayCardOpen({ checkIn: item.checkIn, checkOut: item.checkOut, lat: h.lat, lng: h.lng }) ? () => void lockStay(h, item.checkIn, item.checkOut, nights, odds ?? null) : undefined}
          odds={odds}
          c={cc}
          expanded={openStop === h.id}
          onOpen={() => openHotel(h)}
          onToggle={() => setOpenStop((o) => (o === h.id ? null : h.id))}
        >
          <StopControls
            c={cc}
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
            before={idx > 0 ? schedule[idx - 1].hotel.name : undefined}
            after={idx < schedule.length - 1 ? schedule[idx + 1].hotel.name : undefined}
            onRemove={() => swipeDeleteStop(h)}
            wallet={<WalletPassButton stay={{ hotel: h, checkIn: item.checkIn, checkOut: item.checkOut, tripName: activeTrip.name }} />}
          />
        </StopRow>
      </SwipeToDelete>
      </View>
    );
  };

  /** the trip's first day and its month, under the timeline */
  const renderTripSettings = () =>
    activeTrip ? (
      <View style={[styles.metaBarRow, { marginTop: 14 }]}>
        <View style={[styles.dateStepper, { minHeight: 44, backgroundColor: cc.btnBg, borderColor: cc.btnBorder }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('A day earlier')} onPress={() => shiftStartDate(activeTrip.id, -1)} style={styles.dateStepBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={17} color={cc.deep} />
          </Pressable>
          <Pressable onPress={() => setStartPickerOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Pick the trip start date')}>
            <Text style={[styles.dateStepText, { color: cc.ink, textDecorationLine: 'underline' }]}>{formatFullDateIso(startDateIso)}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('A day later')} onPress={() => shiftStartDate(activeTrip.id, 1)} style={styles.dateStepBtn} hitSlop={8}>
            <Ionicons name="chevron-forward" size={17} color={cc.deep} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('A week later')} onPress={() => shiftStartDate(activeTrip.id, 7)} hitSlop={8} style={[styles.weekPill, { backgroundColor: cc.card }]}>
            <Text style={[styles.weekPillText, { color: cc.deep }]}>+1w</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            lightImpact();
            setMonthMenuOpen(true);
          }}
          style={[styles.statPill, { minHeight: 44, backgroundColor: cc.btnBg, borderColor: cc.btnBorder }]}
        >
          <Text style={[styles.statPillText, { color: cc.ink }]}>{activeTrip.targetMonth ? getMonthShortName(activeTrip.targetMonth) : t('Month')}</Text>
          <Ionicons name="chevron-down" size={15} color={cc.muted} />
        </Pressable>
      </View>
    ) : null;

  /** Plan: the trip as one line from top to bottom, flights and stays in the order they happen */
  const renderPlan = () => {
    if (!activeTrip) return null;
    const boxed = new Set(allTripLegs(activeMeta).filter((l) => l.mode === 'flight' || l.mode === 'seaplane').filter((l) => l.carrier).map((l) => `fly-${(l.toCode || '').toUpperCase()}@${l.date}`));
    const looseWeather = weatherStops.filter((w) => w.flight && !boxed.has(w.key));
    return (
      <View>
        <BoxIn>
        <NextUpBlock
          tripId={activeTrip.id}
          flights={nextUpFlights}
          schedule={schedule}
          own={ownStays}
          compact={compactCard}
          c={cc}
          onOpenHotel={openHotel}
          recap={<TripRecapButton trip={activeTrip} meta={activeMeta} schedule={schedule} part="card" />}
        />
        </BoxIn>
        <OwnStays tripId={activeTrip.id} stays={ownStays} c={cc} showToast={showToast} />
        {schedule.length ? (
          <>
            {renderLegRow('arrive', 'arrival', schedule[0].hotel, null)}
            {schedule.map((item, i) => (
              <BoxIn key={item.hotel.id}>
                {i ? renderLegRow(`leg${i - 1}`, 'pair', schedule[i - 1].hotel, item.hotel) : null}
                {renderStop(item, i)}
              </BoxIn>
            ))}
            {renderLegRow('depart', 'departure', schedule[schedule.length - 1].hotel, null)}
            {/* each stay's weather is with the stay, and a flight's with the flight; only what has no line is left for here */}
            {looseWeather.length ? <BoxIn><TripWeatherTeaser title={activeTrip.name || t('Weather')} stops={looseWeather} /></BoxIn> : null}
            <BoxIn><TripBagsCard tripId={activeTrip.id} flights={nextUpFlights} c={cc} compact={compactCard} flightsShownAbove /></BoxIn>
          </>
        ) : (
          <>
            {place || activeMeta.arrivalLeg ? renderLegRow('arrive', 'arrival', placeStop, null) : null}
            <BoxIn>
            <WhereToStay
              place={place?.town ?? null}
              hotels={hotelsNearPlace(hotels, place)}
              c={cc}
              onOpen={openHotel}
              onAdd={(h) => { toggleHotelInCollection(activeTrip.id, h.id); showToast(t('{name} added', { name: h.name })); }}
              onAll={() => { setPickerSearch(place ? place.country || place.town : ''); setPickerOpen(true); }}
            />
            </BoxIn>
            {place || activeMeta.departureLeg ? renderLegRow('depart', 'departure', placeStop, null) : (
              <LegLine icon="airplane-outline" text={t('Add a flight')} empty c={cc} onPress={addFlight} />
            )}
            {looseWeather.length ? <BoxIn><TripWeatherTeaser title={activeTrip.name || t('Weather')} stops={looseWeather} /></BoxIn> : null}
            {nextUpFlights.length ? <BoxIn><TripBagsCard tripId={activeTrip.id} flights={nextUpFlights} c={cc} compact={compactCard} flightsShownAbove /></BoxIn> : null}
          </>
        )}
        {renderTripSettings()}
        {/* in sight on every trip, above all one with nothing left in it (Oliver, 29 Dec 2026: "It's not blatantly obvious how to delete it") */}
        <PressableBounce
          scaleTo={0.97}
          onPress={() => { lightImpact(); void handleDeleteTrip(activeTrip); }}
          accessibilityRole="button"
          accessibilityLabel={t('Delete this trip')}
          style={{ marginTop: 18, minHeight: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: isDark ? '#3A2220' : '#FBE9E7' }}
        >
          <Ionicons name="trash-outline" size={19} color={isDark ? '#FF9A8A' : '#B3261E'} />
          <Text style={{ fontSize: 16, lineHeight: 21, fontWeight: '800', color: isDark ? '#FF9A8A' : '#B3261E' }} maxFontSizeMultiplier={1.3}>{t('Delete this trip')}</Text>
        </PressableBounce>
      </View>
    );
  };

  /** Costs: the total and what is in it, then every stay's price and what you paid */
  const renderCosts = (w: number) => {
    if (!activeTrip) return null;
    const settled = estimatedTotalLocal != null && !fetchingLive;
    return (
      <TripCosts
        w={w}
        c={cc}
        total={estimatedTotalLocal != null ? fmtLocal(estimatedTotalLocal) : null}
        note={estimatedTotalLocal != null ? (liveCount ? totalNote : t('Estimated from usual prices')) : totalPending ? t('Pricing your trip…') : liveTriedNone ? t('No live rooms') : t('No prices yet')}
        stays={settled && hotelSubtotalLocal > 0 ? fmtLocal(hotelSubtotalLocal) : undefined}
        travel={settled && transportSubtotalLocal > 0 ? fmtLocal(transportSubtotalLocal) : undefined}
        checking={fetchingLive}
        currency={TRIP_CURRENCIES.find((x) => x.code === currency)?.label || currency}
        onCurrency={() => setCurrencyMenuOpen(true)}
        onRefresh={hasLiveCapable ? () => void fetchLiveRatesForTrip(true) : undefined}
        stops={schedule.map((item) => {
          const { hotel: h, nights, nightlyRate, stopCost } = item;
          const live = item.isLive && item.liveRate ? item.liveRate : null;
          return {
            hotel: h,
            when: `${stayRange(item.checkIn, item.checkOut)} · ${nightsLabel(nights)}`,
            live: Boolean(live),
            price: live
              ? `${t('Live')} · ${fmtLocal(live.total)} · ${t('{0} a night', { 0: fmtLocal(live.perNight) })}${live.refundable ? ` · ${t('Refundable')}` : ''}`
              : fetchingLive && h.nuiteeHotelId
              ? t('Checking live price')
              : stopCost != null && nightlyRate != null
              ? `${fmtMoney(stopCost)} · ${t('{0} a night', { 0: fmtMoney(nightlyRate) })}`
              : guidePrice(h.priceRange) || `+ ${t('Price a night')} (${curSymbol.trim()})`,
            // the box starts with your own price, never with a live one that saving would then fix in place
            onEdit: () => setRateEditor({ hotel: h, rate: activeMeta.rateByHotel[h.id] > 0 ? String(convertFromUsd(activeMeta.rateByHotel[h.id], currency, fxRates)) : '', step: h.nuiteeHotelId ? 'which' : 'own' }),
            paid: (
              <PaidVsLive
                tripId={activeTrip.id}
                hotelId={h.id}
                liveTotal={live ? live.total : null}
                watch={h.nuiteeHotelId ? { hotelId: baseHotelId(h.id), hotelName: h.name, nuiteeId: h.nuiteeHotelId, checkIn: item.checkIn, checkOut: item.checkOut, currency } : undefined}
                fmt={fmtLocal}
                symbol={curSymbol}
                colors={{ ink: cc.ink, sub: cc.sub, okBg: cc.okBg, okText: cc.okText, line: cc.line, deep: cc.deep }}
              />
            ),
          };
        })}
      />
    );
  };

  /** Tools: every other thing a trip can do, by name (what was behind ⋯ and the menu) */
  const renderTools = (w: number) => {
    if (!activeTrip) return null;
    const some = schedule.length > 0;
    const vote = voteLink(orderedStopHotels.map((h) => baseHotelId(h.id)));
    const only = (list: (TripTool | false | null)[]) => list.filter((x): x is TripTool => Boolean(x));
    // a new trip, a road trip, a booking to add and the other trips have their doors on the plus and the trip's name
    const tools = only([
      {
        icon: 'checkmark-circle-outline',
        label: t('Get ready'),
        items: only([
          some && { icon: 'partly-sunny-outline', label: t('Weather'), onPress: openWeather },
          { icon: 'briefcase-outline', label: t('Packing'), onPress: () => setPackingOpen(true) },
          some && { icon: 'calendar-outline', label: t('Calendar'), onPress: () => void handleCalendarExport() },
          some && (Platform.OS === 'ios' || Platform.OS === 'android') && { icon: 'timer-outline', label: t('Countdown'), onPress: () => void handleLiveCountdown() },
          { icon: 'grid-outline', label: t('Travel boards'), onPress: () => openTravelBoards() },
          {
            icon: LOYALTY_ICON.hotel,
            label: t('Loyalty'),
            items: [
              { icon: LOYALTY_ICON.hotel, label: t('Hotel loyalty'), onPress: () => openLoyalty('hotel') },
              { icon: LOYALTY_ICON.air, label: t('Airline loyalty'), onPress: () => openLoyalty('air') },
            ],
          },
        ]),
      },
      {
        icon: 'share-outline',
        label: t('Share'),
        items: only([
          some && { icon: 'paper-plane-outline', label: t('Send the trip'), onPress: () => void handleItineraryExport() },
          { icon: 'people-outline', label: t('Plan with someone'), sub: t('With a link, or on your own devices'), onPress: () => setSyncOpen(true) },
          vote ? { icon: 'checkbox-outline', label: t('Ask friends to vote'), onPress: () => void Share.share({ message: `${t('Which hotel would you pick? Tap your favourite:')}\n${vote}` }).catch(() => {}) } : null,
          some && { icon: 'image-outline', label: t('Make a picture'), onPress: () => setShareCardOpen(true) },
        ]),
        foot: <SharePlayTripBar trip={activeTrip} />,
      },
      {
        icon: 'heart-outline',
        label: t('Memories'),
        items: only([
          some && { icon: 'book-outline', label: t('Journal'), onPress: () => setJournalChoice('journal') },
          recapData ? { icon: 'film-outline', label: t('Recap'), onPress: () => setRecapOpen(true) } : null,
          {
            icon: 'earth-outline',
            label: t('Passport'),
            items: [
              { icon: 'airplane-outline', label: t('Flights'), onPress: () => router.push('/flights?tab=passport' as never) },
              { icon: 'bed-outline', label: t('Hotels'), onPress: () => router.push('/flights?tab=passport&hotels=1' as never) },
            ],
          },
          activeTrip.id !== SHOWCASE_ID && { icon: 'sparkles-outline', label: t('Example journal'), onPress: () => { setJournalExampleFrom(activeTrip.id); setJournalChoice('journal'); router.setParams({ trip: SHOWCASE_ID } as never); } },
        ]),
      },
      {
        icon: 'create-outline',
        label: t('Change this trip'),
        items: only([
          { icon: 'pencil-outline', label: t('Name'), onPress: () => { setRenaming({ id: activeTrip.id, name: activeTrip.name, only: true }); setSwitcherOpen(true); } },
          { icon: 'image-outline', label: t('Photo'), onPress: () => setCoverPick(true) },
          some && { icon: 'albums-outline', label: t('Trip cover'), onPress: () => setCoverOpen(true) },
          { icon: 'home-outline', label: t('Your home time'), onPress: () => setZonePickerOpen(true) },
          orderedStopHotels.length > 1 && { icon: 'git-compare-outline', label: t('Compare the hotels'), onPress: () => handleCompareTrip() },
          { icon: 'trash-outline', label: t('Delete this trip'), bad: true, onPress: () => void handleDeleteTrip(activeTrip) },
        ]),
      },
    ]);
    return <TripTools key={activeTrip.id} width={w} tools={tools} />;
  };

  // one row for every trip that is over, with photos of where they were; tap to open the list
  const pastPhotos = pastTrips
    .map((c) => {
      const h = c.hotelIds.map((id) => hotelById.get(baseHotelId(id)) || hotelById.get(id)).find(Boolean);
      return h ? { id: c.id, src: resolveHotelPhotoSource(h.id, h.thumbnail) } : null;
    })
    .filter((x) => x?.src)
    .slice(0, 3);
  // the list of trips: two side by side on an open screen
  // folded Duo: its clock column stood on the list's Close and on the first trip's bin (31 Dec 2026)
  const besideL = winW < 700 && insets.left > 40 ? insets.left : 0;
  const besideR = winW < 700 && insets.right > 40 ? insets.right : 0;
  const listW = Math.min(760, winW) - 36 - besideL - besideR;
  const cardW = listW >= 600 ? Math.floor((listW - 12) / 2) : listW;
  const stepC = useStepColors();
  /** the price window's first question: a hotel with no live prices only has your own */
  const rateFirst = rateEditor?.hotel.nuiteeHotelId ? 'which' : 'own';
  const saveName = () => {
    const n = renaming?.name.trim();
    if (renaming && n) renameTripCollection(renaming.id, n);
    Keyboard.dismiss();
    if (renaming?.only) setSwitcherOpen(false);
    setRenaming(null);
  };
  const pastRow = (
    <Pressable
      key="past-trips"
      onPress={() => {
        lightImpact();
        setPastOpen((v) => !v);
      }}
      accessibilityRole="button"
      accessibilityState={{ expanded: pastOpen }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 20, backgroundColor: stepC.tile }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: sc.ink, fontSize: 16, fontWeight: '800' }}>{t('Past trips')}</Text>
        <Text style={{ color: sc.sub, fontSize: 13, marginTop: 2 }} numberOfLines={2}>{pastTrips.map((c) => c.name).join(', ')}</Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {pastPhotos.map((x, i) => (
          <Image key={x!.id} source={x!.src} style={{ width: 40, height: 40, borderRadius: 12, borderWidth: 2, borderColor: stepC.tile, marginLeft: i ? -12 : 0 }} />
        ))}
      </View>
      <Ionicons name={pastOpen ? 'chevron-up' : 'chevron-down'} size={18} color={sc.muted} />
    </Pressable>
  );

  /** with no trip yet: the ways to start one */
  const startButtons = (
    <View style={styles.tripTabs}>
      {([
        { k: 'new', icon: 'add', name: t('New Trip'), go: () => setCreateOpen(true) },
        { k: 'plan', icon: 'sparkles', name: t('Plan a trip'), go: () => router.push('/plan-like-oliver' as never) },
        { k: 'road', icon: 'car-sport', name: t('Road trip'), go: () => router.push('/road-trip' as never) },
      ] as const).map((x) => (
        <Pressable
          key={x.k}
          accessibilityRole="button"
          onPress={() => {
            lightImpact();
            x.go();
          }}
          style={[styles.newTripBtn, { minHeight: 44, backgroundColor: sc.pillBg, borderColor: sc.orange }]}
        >
          <Ionicons name={x.icon} size={16} color={sc.deep} />
          <Text style={[styles.newTripBtnText, { color: sc.deep }]}>{x.name}</Text>
        </Pressable>
      ))}
    </View>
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

  const coverFlights = allTripLegs(activeMeta).filter((l) => l.mode === 'flight' || l.mode === 'seaplane');
  const first = orderedStopHotels[0];
  // a trip with no hotels yet: the best scored hotel of the country in its name, if there is one
  const nearHotels = first ? [] : hotelsNearPlace(hotels, place);
  const coverHotel = first ?? nearHotels[0] ?? (activeTrip ? hotels.find((h) => h.country && activeTrip.name.toLowerCase().includes(h.country.toLowerCase())) : undefined);
  const coverHotels = orderedStopHotels.length ? orderedStopHotels : nearHotels.length ? nearHotels : coverHotel ? [coverHotel] : [];
  const cover = tripCover(covers[activeTrip?.id ?? ''], coverHotels, undefined, place ?? (coverHotels.length ? null : placeFromName(activeTrip?.name))) ?? { k: 'country:japan', source: REGIONAL_PHOTO_ASSETS.japan, placeholder: undefined };
  const panelW = railInsets.left + sidePanelW;
  // what the open Duo's rail covers of the map
  const mapRight = mapAll ? railInsets.right : floating ? (laptop ? 0 : Math.max(0, railInsets.right - FLOAT_GAP)) : railInsets.right;
  const pageW = sideMode ? panelW : winW;
  const edge = landscapePhone ? 14 : Math.min(horizontalPadding, 24);
  const pageL = railInsets.left + edge;
  const pageR = sideMode ? edge : railInsets.right + edge;
  const bodyW = Math.min(1100, pageW - pageL - pageR);
  const mapPage = shownTab === 'map' && !tripGlance;
  const coverTop = laptop ? (Platform.OS === 'android' ? 56 : 14) : Math.max(insets.top, 12) + 54 - (floating ? room.top : 0);
  const boxL = railInsets.left ? railInsets.left + 4 : FLOAT_GAP;
  // shorter over the map and on small screens, so what you came for has the room
  const coverH = coverTop + (mapPage || landscapePhone || laptop ? 84 : compactCard ? 120 : wide ? Math.round(Math.min(260, winH * 0.24)) : Math.round(Math.min(230, winH * 0.24)));
  const quickBeside = pageW - pageL - pageR >= 500;
  const head = activeTrip && mapBare ? (
    <View onLayout={(e) => { const v = Math.round(e.nativeEvent.layout.height); setHeadH((o) => (Math.abs(o - v) < 2 ? o : v)); }} style={{ paddingTop: clearTop, paddingLeft: pageL, paddingRight: pageR, paddingBottom: 8 }}>
      <PageTabs tabs={tabs} value={shownTab} onChange={pickTab} edge={edge} />
    </View>
  ) : activeTrip ? (
    <View
      onLayout={(e) => {
        const v = Math.round(e.nativeEvent.layout.height);
        setHeadH((o) => (Math.abs(o - v) < 2 ? o : v));
      }}
      style={{ backgroundColor: sc.pageBg }}
    >
      <View style={floating ? { ...floatBox, ...screenCorners(!laptop && !railInsets.left && 'topLeft'), marginTop: laptop ? 0 : room.top, marginLeft: boxL, marginRight: sideMode ? FLOAT_GAP / 2 : railInsets.right + FLOAT_GAP } : null}>
      <TripHead
        photo={cover?.source}
        placeholder={cover?.placeholder}
        name={activeTrip.name}
        meta={tripMetaLine}
        odds={avgOdds}
        demo={activeTrip.id === SHOWCASE_TRIP_ID}
        quick={!quickBeside}
        minHeight={coverH}
        top={coverTop}
        left={floating ? Math.max(12, pageL - boxL) : pageL}
        right={floating ? Math.max(12, pageR - FLOAT_GAP) : pageR}
        onSwitch={() => {
          setRenaming(null);
          setSwitcherOpen(true);
        }}
        onCover={schedule.length ? () => setCoverOpen(true) : undefined}
        onPhoto={coverHotels.length ? () => setCoverPick(true) : undefined}
        onBack={onBack}
      />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: quickBeside ? 14 : 8, paddingLeft: pageL, paddingRight: pageR, paddingVertical: 12 }}>
        <PageTabs fit={!quickBeside} tabs={tabs} value={shownTab} onChange={pickTab} edge={edge} /* flex: 1 loses to the row's own flexGrow 0 and left no width at all */ style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }} />
        {quickBeside ? <QuickLink page="trips" /> : null}
        {/* beside the tabs, not floating: over the page it covered the flight card's words (Oliver, 28 Dec 2026, on Flights) */}
        {shownTab === 'plan' ? (
          <PressableBounce scaleTo={0.92} hitSlop={4} onPress={() => { lightImpact(); setAddInto(false); setAddMenuOpen(true); }} accessibilityRole="button" accessibilityLabel={t('Add')} style={styles.addRound}>
            <Ionicons name="add" size={26} color="#FFFFFF" />
          </PressableBounce>
        ) : null}
      </View>
    </View>
  ) : null;

  return (
    // nothing until the trip's own dates are read: it opened for a moment on another date and photo (Oliver's film, 31 Dec 2026)
    <View style={[styles.root, { backgroundColor: tripGlance && hasMap ? '#05080D' : sc.pageBg }, metaReady || coverFrom ? null : { opacity: 0 }]}>
      {screenFocused ? <StatusBar style={barStyle} /> : null}
      {activeTrip ? (
        <View style={styles.root}>
          {hasMap && (mapOn || mapBuilt) ? (
          // one map for the tab, the wide screen's right side and the half-folded view, kept while you look at other tabs
          <View
            pointerEvents={mapOn ? 'auto' : 'none'}
            accessibilityElementsHidden={!mapOn}
            importantForAccessibility={mapOn ? 'auto' : 'no-hide-descendants'}
            style={[{ position: 'absolute', right: 0, bottom: 0, top: tripGlance || sideMode ? 0 : headH, left: sideMode && !tripGlance ? panelW : 0, opacity: mapOn ? 1 : 0, backgroundColor: '#05080D' }, mapAll ? { top: 0, left: 0, right: 0, bottom: 0 } : floating && { ...floatBox, ...(laptop ? null : screenCorners('topRight', 'bottomRight')), top: room.top, right: FLOAT_GAP + (laptop ? railInsets.right : 0), bottom: laptop ? winH / 2 + 14 : room.bottom, left: laptop ? boxL : panelW + FLOAT_GAP / 2 }]}
          >
          <TripRouteMap
            refitToken={refitToken}
            stops={orderedStopHotels}
            planPins={ownPins}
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
            rightInset={mapRight}
            coverRight={mapRight}
            coverTop={!tripGlance && topStackBottom ? topStackBottom + 8 : 0}
            coverBottom={tripGlance ? 0 : mapGap}
            bottomInset={mapGap}
            searchPins={mapSearchResults}
            focusHotel={mapFocusHotel}
            here={nearHotel ? here : null}
            hereHotel={nearHotel}
            onBackToHotel={(h) => {
              if (Number.isFinite(h.lat as number) && Number.isFinite(h.lng as number)) directionsToHotel({ ...h, lat: h.lat as number, lng: h.lng as number }, computeStayOdds(h).greatStayOdds);
            }}
            onAroundHere={() => router.push(`${routes.mapPath}?around=${Date.now()}` as never)}
            onSelectStop={openHotel}
            onTapMap={tripGlance ? undefined : () => setWantFull((v) => !v)}
            onSelectSearchPin={(h) => {
              toggleHotelInCollection(activeTrip.id, h.id);
              setMapFocusHotel(null);
              setMapSearch('');
              showToast(`Added ${h.name} to ${activeTrip.name}`);
            }}
          />
          {/* find a hotel or a price on the map and add it */}
          {!tripGlance ? (
          <View
            pointerEvents="box-none"
            style={[styles.floatingTopStack, { top: topStackY, left: 0 }]}
            onLayout={(e) => {
              const b = Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
              // the results under the bar come and go; the map's room is the bar alone
              if (!mapSearchResults.length) setTopStackBottom((v) => (Math.abs(v - b) < 2 ? v : b));
            }}
          >
            <View style={{ paddingLeft: mapAll ? railInsets.left + 12 : floating || sideMode ? 12 : pageL, paddingRight: floating || sideMode || mapAll ? mapRight + 12 : pageR }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {/* on a phone the map fills the page already: a tap on it puts the tabs away */}
              {mapBare ? null : <MapSizeButton full={mapFull} onPress={() => setWantFull((v) => !v)} />}
              <View style={[styles.mapSearchBar, styles.floatingPillShadow, { flex: 1 }, isDark ? null : { backgroundColor: 'rgba(255,255,255,0.97)', borderColor: 'rgba(15,43,51,0.10)' }]} onLayout={(e) => setMapSearchW(e.nativeEvent.layout.width)}>
                <Ionicons name="search" size={16} color="#E8501A" />
                <TextInput
                  value={mapSearch}
                  onChangeText={(v) => {
                    setMapSearch(v);
                    if (!v.trim()) setMapFocusHotel(null);
                  }}
                  // the longest hint that fits the bar, so it is never cut with "…" (Oliver 4 Dec, Duo)
                  placeholder={mapSearchW >= 430 ? t('Search hotels or price, e.g. Bangkok £150 or Bali') : mapSearchW >= 340 ? t('Search hotels or price, e.g. Bali £150') : t('Hotel or price, e.g. Bali £150')}
                  placeholderTextColor={isDark ? 'rgba(255,255,255,0.7)' : '#5B544B'}
                  style={[styles.mapSearchInput, isDark ? null : { color: '#0F2B33' }]}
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
                    <Ionicons name="close-circle" size={18} color={isDark ? 'rgba(255,255,255,0.75)' : '#5B544B'} />
                  </Pressable>
                ) : null}
              </View>
              </View>

              {mapSearchResults.length > 0 ? (
                <View style={[styles.mapSearchDropdown, isDark ? null : { backgroundColor: 'rgba(255,255,255,0.98)', borderColor: 'rgba(15,43,51,0.10)' }]}>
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
                            }}
                          >
                            <Text style={[styles.mapSearchTitle, isDark ? null : { color: '#0F2B33' }]} numberOfLines={1}>
                              {h.name}
                            </Text>
                            <Text style={[styles.mapSearchSub, isDark ? null : { color: '#4A443C' }]} numberOfLines={1}>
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
          ) : null}
          </View>
          ) : null}

          {tripGlance && hasMap ? (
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
          ) : (
            <View pointerEvents="box-none" style={mapFull ? { display: 'none' } : laptop ? { position: 'absolute', left: 0, right: 0, bottom: 0, top: winH / 2 + 14 } : sideMode ? { width: panelW, flex: 1 } : { flex: 1 }}>
              {headFixed ? head : null}
              <ScrollView
                ref={pageScroll}
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                // on the Map tab only the top is left, and the map takes the rest
                scrollEnabled={!mapPage}
                style={[{ backgroundColor: mapBare ? 'transparent' : sc.pageBg }, mapPage ? { flexGrow: 0 } : { flex: 1 }]}
                // the round + (64 high, 12 up) floats over the end of the Plan: the last card stops well above it
                contentContainerStyle={{ paddingBottom: mapPage ? 0 : sheetBottomGap + (shownTab === 'plan' ? 12 + 64 + 36 : 28) }}
                contentInsetAdjustmentBehavior="never"
                automaticallyAdjustContentInsets={false}
                automaticallyAdjustsScrollIndicatorInsets={false}
                scrollEventThrottle={32}
                onScroll={(e) => {
                  const on = e.nativeEvent.contentOffset.y > coverH - Math.max(insets.top, 12) - 12;
                  setCoverGone((v) => (v === on ? v : on));
                }}
              >
                {headFixed ? null : head}
                {mapPage ? null : (
                  <View style={{ width: bodyW, marginLeft: pageL + Math.max(0, Math.floor((pageW - pageL - pageR - bodyW) / 2)), paddingTop: 2 }}>
                    {shownTab === 'costs' ? renderCosts(bodyW) : shownTab === 'tools' ? renderTools(bodyW) : renderPlan()}
                  </View>
                )}
              </ScrollView>
              {/* the page's colour under the clock once the photo has gone up */}
              {underClock && !mapPage ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: sc.pageBg }} /> : null}
            </View>
          )}
          {toast ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 14 + railInsets.left, right: 14 + railInsets.right, bottom: sheetBottomGap + 84, alignItems: 'center' }}>
              <View style={{ backgroundColor: isDark ? '#F5F2EC' : '#1B1A17', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, maxWidth: '100%' }}>
                <Text style={{ color: isDark ? '#1B1A17' : '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '700' }}>✓ {toast}</Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <ScrollView keyboardDismissMode="on-drag"
          style={[styles.screen, { backgroundColor: sc.pageBg }]}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: Math.max(insets.top, 12) + (Platform.OS === 'ios' ? 54 : 8),
              paddingLeft: padL,
              paddingRight: padR,
              paddingBottom: bottomPad,
            },
          ]}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          automaticallyAdjustsScrollIndicatorInsets={false}
        >
          <FullPageBar page="trips" noWatch={Platform.OS === 'ios'} style={{ marginBottom: 12 }} />
          {startButtons}
            {/* photos to the bottom of the screen, not a small white box over an empty page (Oliver, 27 Dec 2026) */}
            <NoTrips
              hasSaved={shortlist.length}
              onSaved={handleImportShortlist}
              onExample={() => { lightImpact(); showExampleTrip(); }}
              onStarter={(i) => handleStarterTrip(STARTER_TRIPS[i])}
              starters={STARTER_TRIPS}
              minHeight={Math.max(420, winH - Math.max(insets.top, 12) - (Platform.OS === 'ios' ? 54 : 8) - bottomPad - 130)}
            />
        </ScrollView>
      )}

      <SyncShareModal visible={syncOpen} onClose={() => setSyncOpen(false)} trip={activeTrip} />
      <DateRangePicker
        single
        past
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

      {coverFrom ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 95, elevation: 40, backgroundColor: sc.pageBg }]}>
          {/* on a wide screen the cover is a card in the middle: the plain page behind it, not a second big photo */}
          {coverFrom.photo && winW < 700 ? <Image source={coverFrom.photo} style={[StyleSheet.absoluteFill, { height: 560 }]} contentFit="cover" transition={0} /> : null}
        </View>
      ) : null}

      {/* one hotel's own dates */}
      <DateRangePicker
        past
        title={datesStop?.hotel.name}
        visible={!!datesStop}
        checkin={datesStop?.checkIn}
        checkout={datesStop?.checkOut}
        onClose={() => setDatesFor(null)}
        onDone={(a, b) => {
          if (datesFor) setStayDates(datesFor, a, b);
          setDatesFor(null);
        }}
      />

      {/* Trip switcher: every trip, rename, new trip */}
      <SwitcherHost
        ref={switcherRef}
        onBack={() => {
          if (renaming && !renaming.only) setRenaming(null);
          else if (!renaming && editTrips) setEditTrips(false);
          else return false;
          return true;
        }}
      >
        {() => (
        <>
        {/* the haze covers the whole screen, round the sides of the sheet too (iPad: only a strip at the left and bottom
            was dimmed, QA 12 Dec) */}
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }}>
        <KeysRoom>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(() => setSwitcherOpen(false))} />
        <View
          style={{
            backgroundColor: stepC.card,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            padding: 18,
            paddingLeft: 18 + besideL,
            paddingRight: 18 + besideR,
            paddingBottom: 0, // the list runs to the edge: an empty black band stood under it (1 Jan 2027)
            maxHeight: '88%',
            width: '100%',
            maxWidth: 760,
            alignSelf: 'center',
          }}
        >
          <StepHead
            title={renaming ? t('What shall we call it?') : editTrips ? t('Edit trips') : t('Which trip?')}
            icon="briefcase"
            onBack={renaming ? (renaming.only ? null : () => { Keyboard.dismiss(); setRenaming(null); }) : editTrips ? () => setEditTrips(false) : null}
            onClose={() => setSwitcherOpen(false)}
          />
          {renaming ? (
            <View style={{ flexShrink: 1, paddingBottom: (Platform.OS === 'ios' ? Math.min(insets.bottom, 34) : insets.bottom) + 16 }}>
              <StepBody step="name">
                <TextInput
                  value={renaming.name}
                  onChangeText={(v) => setRenaming({ ...renaming, name: v })}
                  selectTextOnFocus
                  returnKeyType="done"
                  maxLength={60}
                  onSubmitEditing={saveName}
                  style={[styles.input, { backgroundColor: stepC.tile, borderColor: stepC.line, color: stepC.ink, fontSize: 18, minHeight: 54 }]}
                  accessibilityLabel={t('Trip name')}
                />
              </StepBody>
              <StepButton label={t('Save')} off={!renaming.name.trim()} onPress={saveName} />
            </View>
          ) : (
          /* everything scrolls together: with something fixed under the list, the list shrank to nothing on the folded Duo
              (Oliver 11 Dec: "My trips lists no trips") */
          <ScrollView keyboardDismissMode="on-drag" style={{ marginTop: 14, flexGrow: 0, flexShrink: 1 }} /* iOS counts the tab bar in, which this window covers */ contentContainerStyle={{ paddingBottom: (Platform.OS === 'ios' ? Math.min(insets.bottom, 34) : insets.bottom) + 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {((usedCovers: Set<string>) => [...sortedTrips.filter((c) => !pastTrips.includes(c)), ...(pastTrips.length ? [null] : []), ...(pastOpen ? pastTrips : [])].map((trip, _i, all) => {
              if (!trip) return <View key="past" style={{ width: listW }}>{pastRow}</View>;
              const demo = trip.id === SHOWCASE_TRIP_ID;
              const own = trip.hotelIds.map((id) => hotelById.get(baseHotelId(id)) || hotelById.get(id)).filter((h): h is Hotel => Boolean(h));
              const goes = own.length ? null : goesTo(metaMap[trip.id], trip.name);
              const c = tripCover(covers[trip.id], own.length ? own : hotelsNearPlace(hotels, goes), usedCovers, goes);
              if (c) usedCovers.add(c.k);
              const pcts = own.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => typeof x === 'number');
              const start = tripStart(metaMap[trip.id]);
              const end = tripEnd(trip, metaMap[trip.id]);
              const count = trip.hotelIds.length + (ownCounts[trip.id] || 0);
              return (
                <TripPick
                  key={trip.id}
                  width={all.length === 1 ? listW : cardW}
                  photo={c?.source}
                  placeholder={c?.placeholder}
                  name={trip.name}
                  line={[start && end ? `${stayRange(start, end)} ${end.slice(0, 4)}` : null, count ? `${count} ${count === 1 ? t('hotel') : t('hotels')}` : null].filter(Boolean).join(' · ')}
                  odds={pcts.length ? Math.round(pcts.reduce((x, y) => x + y, 0) / pcts.length) : null}
                  on={trip.id === activeTrip?.id}
                  demo={demo}
                  onOpen={editTrips ? () => { lightImpact(); setRenaming({ id: trip.id, name: trip.name }); } : () => {
                    lightImpact();
                    userPickedTripRef.current = true;
                    setSelectedTripId(trip.id);
                    // the map comes back to the whole trip (final test 12 Dec: after a pinch it stayed lost)
                    setRefitToken((n) => n + 1);
                    setSwitcherOpen(false);
                  }}
                  onRename={editTrips ? () => setRenaming({ id: trip.id, name: trip.name }) : undefined}
                  onRemove={editTrips ? () => {
                    if (demo) {
                      deleteTripCollection(trip.id);
                      showToast(t('Demo trip hidden. Bring it back below or on Home any time.'));
                    } else {
                      void handleDeleteTrip(trip);
                    }
                  } : undefined}
                />
              );
            }))(new Set<string>())}
            </View>
            {editTrips ? (
              // the demo trip comes back where it was hidden; the rest of the demo is in Settings
              sortedTrips.some((x) => x.id === SHOWCASE_TRIP_ID) ? null : <QuietLink label={t('Show the demo trip')} onPress={showExampleTrip} />
            ) : (
              <>
                <View style={{ marginTop: 12 }}>
                  <BigAnswer icon="add" label={t('New trip')} onPress={() => { setSwitcherOpen(false); setTimeout(() => setCreateOpen(true), 300); }} />
                </View>
                <QuietLink label={t('Edit trips')} onPress={() => setEditTrips(true)} />
              </>
            )}
          </ScrollView>
          )}
        </View>
        </View>
        </KeysRoom>
        </View>
        </>
        )}
      </SwitcherHost>
      <BookingImportModal
        visible={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportInitial(null);
          setImportFresh(false);
        }}
        fresh={importFresh}
        onAddFlight={importFresh ? () => { setImportOpen(false); setImportFresh(false); setTimeout(() => router.push((Platform.OS === 'ios' ? '/my-flights?add=1' : '/flights?add=1') as never), 350); } : undefined}
        hotels={hotels}
        initialText={importInitial?.text}
        initialLabel={importInitial?.label}
        initialMail={importInitial?.mail}
        trips={importTrips}
        openTripId={activeTrip?.id ?? null}
        onApply={(items, into) => void applyImportWithRoutes(items, into)}
      />

      {activeTrip && coverHotels.length ? <CoverPicker visible={coverPick} onClose={() => setCoverPick(false)} tripId={activeTrip.id} hotels={coverHotels} /> : null}
      {activeTrip ? (
        <>
          <TripCover
            photo={cover?.source}
            onPhoto={coverHotels.length ? () => { setCoverOpen(false); setTimeout(() => setCoverPick(true), 350); } : undefined}
            visible={coverOpen || coverNow}
            instant={!!coverFrom}
            onShown={() => { if (coverNow) setCoverOpen(true); setCoverFrom(null); }}
            onClose={() => setCoverOpen(false)}
            name={activeTrip.name}
            stops={schedule.map((it) => ({ hotel: it.hotel, nights: it.nights, checkIn: it.checkIn, odds: computeStayOdds(it.hotel).greatStayOdds ?? null }))}
            own={ownStays}
            homeAirport={homeCode()}
            leaves={tripLeaves(activeMeta)}
            ends={tripEnd(activeTrip, activeMeta) ?? undefined}
            legs={coverFlights.map((l) => ({ from: (l.fromCode || '').toUpperCase(), to: (l.toCode || '').toUpperCase(), number: l.carrier || '', date: l.date || '', departs: l.departTime }))}
            odds={avgOdds}
            total={!schedule.length || (estimatedTotalLocal == null && !totalPending && span.start <= todayIso) /* already there: no rooms to sell */ ? '' : totalLine}
            flights={coverFlights.length}
            onSwitch={() => { setCoverOpen(false); setRenaming(null); setTimeout(() => setSwitcherOpen(true), 350); }}
            onAddHotel={() => { setCoverOpen(false); setPickerSearch(''); setTimeout(() => setPickerOpen(true), 350); }}
            onFlights={() => { setCoverOpen(false); setTimeout(() => (coverFlights.length ? router.push('/flights' as never) : addFlight()), 350); }}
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
        onRequestClose={() => (naming ? setNaming(false) : otherStart ? setOtherStart(false) : setCreateOpen(false))}
      >
        <View style={{ flex: 1, backgroundColor: styles.modalBackdrop.backgroundColor }}>
        <KeysRoom>
        <View style={[styles.modalBackdrop, { backgroundColor: 'transparent', paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingLeft: 20 + besideL, paddingRight: 20 + besideR }]}>
          <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(() => setCreateOpen(false))} />
          {/* one question, then the next (Oliver, 1 Jan 2027: "1 step at a time on the menus, please") */}
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#26211D' : '#FFFFFF', borderColor: sc.cardBorder, gap: 0, padding: 20, borderRadius: 26 }, { maxHeight: '100%' }]}>
            <StepHead title={naming ? t('What shall we call it?') : otherStart ? t('Other ways to start') : t('Is it booked already?')} icon="briefcase" onBack={naming ? () => { Keyboard.dismiss(); setNaming(false); } : otherStart ? () => setOtherStart(false) : null} onClose={() => setCreateOpen(false)} />
            <StepBody step={naming ? 'name' : otherStart ? 'other' : 'booked'}>
              {naming ? (
                <TextInput
                  value={newTripName}
                  onChangeText={setNewTripName}
                  placeholder={t('Thailand, or summer with Mum')}
                  placeholderTextColor={sc.muted}
                  returnKeyType="done"
                  onSubmitEditing={handleCreateTrip}
                  style={[styles.input, { backgroundColor: isDark ? '#3A332D' : '#F7F0E3', borderColor: sc.cardBorder, color: sc.ink, fontSize: 18, minHeight: 54 }]}
                />
              ) : otherStart ? (
                <>
                  <BigAnswer label={t('Plan it for me')} sub={t('A route from hotels we stayed in and filmed')} icon="sparkles-outline" onPress={() => { setCreateOpen(false); setTimeout(() => router.push('/plan-like-oliver' as never), 300); }} />
                  <BigAnswer label={t('Road trip')} sub={t('Hotels along a drive')} icon="car-outline" onPress={() => { setCreateOpen(false); setTimeout(() => router.push('/road-trip' as never), 300); }} />
                </>
              ) : (
                <>
                  <BigAnswer label={t("No, I'm planning it")} sub={t('Pick hotels, see the cost')} icon="map-outline" onPress={() => setNaming(true)} />
                  {/* everything already booked: the ways in are on the next page (Oliver, 31 Dec 2026: "too complicated") */}
                  <BigAnswer label={t('Yes, I have a booking')} sub={t('Email, screenshot or calendar')} icon="mail-outline" onPress={() => { setCreateOpen(false); setImportInitial(null); setImportFresh(true); setTimeout(() => setImportOpen(true), 350); }} />
                </>
              )}
            </StepBody>
            {naming ? <StepButton label={t('Next')} off={!newTripName.trim()} onPress={handleCreateTrip} /> : otherStart ? null : <QuietLink label={t('Other ways to start')} onPress={() => setOtherStart(true)} />}
          </View>
        </View>
        </KeysRoom>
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
          const old = flightSheet.target.change;
          if (!old) return saveLeg(leg, flightSheet, 'add');
          saveLeg(swapFlight(old, leg), flightSheet, 'edit');
        }}
        onMore={(draft) => {
          const f = flightSheet;
          setFlightSheet(null);
          if (!f) return;
          setTimeout(() => (f.slot === 'pair' ? openLegEditor(f.from, f.to, true, draft) : openEndLegEditor(f.slot, true, draft)), 350);
        }}
        moveFrom={activeTrip?.id}
        onMoved={(id) => { setFlightSheet(null); userPickedTripRef.current = true; setSelectedTripId(id); }}
        onDelete={() => {
          const f = flightSheet;
          if (!f || !activeTrip) return;
          setFlightSheet(null);
          if (f.target.alone) deleteTripCollection(activeTrip.id);
          else clearLeg(f, true);
        }}
        onFamily={(x) => {
          setFlightSheet(null);
          setTimeout(() => setFamilyStart(x), 350);
        }}
        onOther={() => {
          const f = flightSheet;
          setFlightSheet(null);
          if (!f) return;
          // after the sheet has gone, so the two never sit on top of each other
          setTimeout(() => (f.slot === 'pair' ? openLegEditor(f.from, f.to, true) : openEndLegEditor(f.slot as 'arrival' | 'departure', true)), 350);
        }}
      />

      {/* "add to family member" from that sheet: the same Family sheet as in Flights, then Flights opens on it */}
      <AddFamilySheet
        visible={!!familyStart}
        start={familyStart}
        onClose={() => setFamilyStart(null)}
        onAdded={() => {
          setFamilyStart(null);
          router.push({ pathname: '/flights', params: { tab: 'family' } } as never);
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
            <Text style={{ flex: 1, color: isDark ? dkTone('#1B1A17') : '#FFFFFF', fontWeight: '800', fontSize: 14.5, lineHeight: 19 }} numberOfLines={3}>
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

      {/* What a stay costs: one question, then the next */}
      <Modal
        visible={Boolean(rateEditor)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => (rateEditor && rateEditor.step !== rateFirst ? setRateEditor({ ...rateEditor, step: rateFirst }) : setRateEditor(null))}
      >
        <View style={{ flex: 1, backgroundColor: styles.modalBackdrop.backgroundColor }}>
        <KeysRoom>
        <View style={[styles.modalBackdrop, { backgroundColor: 'transparent', paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingLeft: 20 + besideL, paddingRight: 20 + besideR }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(() => setRateEditor(null))} />
          {rateEditor ? (() => {
            const { hotel: h, rate, step } = rateEditor;
            const st = schedule.find((x) => x.hotel.id === h.id);
            const live = st?.liveRate ?? null;
            const mine = activeMeta.rateByHotel[h.id] > 0 ? activeMeta.rateByHotel[h.id] : null;
            const bookRooms = () => {
              if (!st) return;
              const d = { checkin: st.checkIn, checkout: st.checkOut, adults: 2 };
              void openExternalUrl(!isOwnSiteUrl(h.bookingUrl) && h.bookingUrl ? datedBookingUrl(h.bookingUrl, d) : bookingComSearchUrl([h.name, h.location, h.country].filter(Boolean).join(', '), d));
            };
            return (
              <View style={[styles.modalCard, { backgroundColor: stepC.card, borderColor: stepC.line, gap: 0, padding: 20, borderRadius: 26, maxHeight: '100%' }]}>
                <StepHead
                  title={step === 'which' ? t('What are you paying?') : step === 'own' ? t('How much a night?') : t('Rooms for these dates')}
                  sub={step === 'rooms' && st ? st.rangeLabel : h.name}
                  icon="bed"
                  onBack={step === rateFirst ? null : () => { Keyboard.dismiss(); setRateEditor({ ...rateEditor, step: rateFirst }); }}
                  onClose={() => setRateEditor(null)}
                />
                <StepBody step={step}>
                  {step === 'which' ? (
                    <>
                      {/* with no live price yet, the tap looks for one and your own price stays */}
                      <BigAnswer
                        icon="pricetag-outline"
                        label={live ? t('Use the live price') : t('Find the live price')}
                        sub={fetchingLive ? t('Checking live prices') : live ? t('{0} a night', { 0: fmtLocal(live.perNight) }) : st ? `${t('No live price yet for')} ${st.rangeLabel}` : null}
                        busy={fetchingLive}
                        onPress={live ? () => saveRateEditor('') : () => { void fetchLiveRatesForTrip(true); }}
                      />
                      <BigAnswer icon="create-outline" label={t('I have my own price')} value={mine ? fmtMoney(mine) : null} onPress={() => setRateEditor({ ...rateEditor, step: 'own' })} />
                    </>
                  ) : step === 'own' ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 18, borderWidth: 1, borderColor: stepC.line, backgroundColor: stepC.tile, paddingHorizontal: 16 }}>
                      <Text style={{ color: stepC.sub, fontSize: 24, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{curSymbol.trim()}</Text>
                      <TextInput
                        value={rate}
                        onChangeText={(v) => setRateEditor({ ...rateEditor, rate: v })}
                        placeholder="650"
                        placeholderTextColor={sc.muted}
                        keyboardType="numeric"
                        returnKeyType="done"
                        onSubmitEditing={() => { if (rate.trim() || mine) saveRateEditor(rate); }}
                        accessibilityLabel={`${t('Price a night')} (${currency})`}
                        style={{ flex: 1, minHeight: 60, color: stepC.ink, fontSize: 24, fontWeight: '800' }}
                      />
                    </View>
                  ) : (
                    <>
                      {live && st ? (
                        <View style={{ backgroundColor: stepC.tile, borderRadius: 18, padding: 14 }}>
                          <LivePriceBreakdown rate={live} adults={2} rangeLabel={st.rangeLabel} dark={scDark} />
                        </View>
                      ) : null}
                      <BigAnswer icon="open-outline" label={t('See rooms and book')} onPress={bookRooms} />
                      <BigAnswer
                        icon="calendar-outline"
                        label={t('Try other dates')}
                        onPress={() => {
                          setRateEditor(null);
                          router.push({ pathname: '/hotel/[id]', params: { id: baseHotelId(h.id), ...(st ? { when: exactDatesKey(st.checkIn, st.checkOut) } : null) } });
                        }}
                      />
                      {h.nuiteeHotelId && live ? <BigAnswer icon="refresh" label={t('Get the live price again')} busy={fetchingLive} onPress={() => void fetchLiveRatesForTrip(true)} /> : null}
                    </>
                  )}
                </StepBody>
                {/* emptied, your own price comes off */}
                {step === 'own' ? <StepButton label={t('Save')} off={!rate.trim() && !mine} onPress={() => saveRateEditor(rate)} /> : null}
                {step === rateFirst && st ? <QuietLink label={t('See rooms for these dates')} onPress={() => { Keyboard.dismiss(); setRateEditor({ ...rateEditor, step: 'rooms' }); }} /> : null}
              </View>
            );
          })() : null}
        </View>
        </KeysRoom>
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
              placeholder={`Search ${hotels.length ? fmtNum(hotels.length) + ' ' : ''}luxury hotels, cities, brands...`}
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
                <SuggestMissing name={pickerSearch} close={() => setPickerOpen(false)} />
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

      {/* The plus: a flight, a trip, or something for the trip that is open (Oliver, 1 Jan 2027: "it should say plus new flight plus
          new trip, and then underneath it should say add to whatever your existing trip is, and then tap on that") */}
      <Modal visible={addMenuOpen && Boolean(activeTrip)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => (addInto ? setAddInto(false) : setAddMenuOpen(false))}>
        <View style={[styles.modalBackdrop, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingLeft: 20 + besideL, paddingRight: 20 + besideR }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} style={StyleSheet.absoluteFill} onPress={() => setAddMenuOpen(false)} />
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12 }} bounces={false} showsVerticalScrollIndicator={false}>
            <View style={[styles.modalCard, { backgroundColor: sc.pageBg, borderColor: sc.cardBorder, padding: 14, borderRadius: 30 }]}>
              {addInto ? null : (
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {(
                    [
                      { icon: 'airplane', label: t('New flight'), go: () => (askAddFlight(), Platform.OS === 'ios' ? router.navigate({ pathname: '/my-flights', params: { add: '1', tap: String(Date.now()) } } as never) : router.push({ pathname: '/flights', params: { add: '1' } } as never)) },
                      { icon: 'briefcase', label: t('New trip'), go: () => setCreateOpen(true) },
                    ] as const
                  ).map((it) => (
                    <PressableBounce
                      key={it.icon}
                      scaleTo={0.96}
                      wrapStyle={{ flex: 1 }}
                      onPress={() => { lightImpact(); setAddMenuOpen(false); setTimeout(it.go, 300); }}
                      style={{ minHeight: 116, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 12, backgroundColor: '#C2410C' }}
                      accessibilityRole="button"
                      accessibilityLabel={it.label}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="add" size={26} color="#FFFFFF" />
                        <Ionicons name={it.icon} size={28} color="#FFFFFF" />
                      </View>
                      <Text style={{ color: '#FFFFFF', fontSize: 19, lineHeight: 24, fontWeight: '900', textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{it.label}</Text>
                    </PressableBounce>
                  ))}
                </View>
              )}
              {/* the trip that is open, on its own photo */}
              <PressableBounce
                scaleTo={addInto ? 1 : 0.97}
                onPress={() => { lightImpact(); setAddInto((v) => !v); }}
                style={{ minHeight: 104, borderRadius: 22, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#0C3F69' }}
                accessibilityRole="button"
                accessibilityState={{ expanded: addInto }}
                accessibilityLabel={t('Add to {name}', { name: activeTrip?.name || '' })}
              >
                <Image source={cover.source} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                <SmoothShade stops={[[0, 0.1], [0.4, 0.25], [1, 0.8]]} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 13 }}>
                  <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 20, lineHeight: 25, fontWeight: '900' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{t('Add to {name}', { name: (activeTrip?.name || '').trim().split(/\s+/).length > 2 ? `“${activeTrip?.name}”` : activeTrip?.name || '' })}</Text>
                  <Ionicons name={addInto ? 'chevron-up' : 'chevron-forward'} size={22} color="#FFFFFF" />
                </View>
              </PressableBounce>
              {addInto ? (
                [
                  { icon: 'bed-outline', label: t('Hotel'), sub: '', go: () => { setPickerSearch(''); setPickerOpen(true); } },
                  { icon: 'airplane-outline', label: t('Flight'), sub: '', go: addFlight },
                  { icon: 'mail-outline', label: t('Import bookings'), sub: t('Email, screenshot or calendar'), go: () => { setImportInitial(null); setImportOpen(true); } },
                ] as const
              ).map((it) => (
                <PressableBounce
                  key={it.icon}
                  scaleTo={0.97}
                  onPress={() => { lightImpact(); setAddMenuOpen(false); setTimeout(it.go, 300); }}
                  style={{ minHeight: 62, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: sc.cardBg }}
                  accessibilityRole="button"
                  accessibilityLabel={[it.label, it.sub].filter(Boolean).join('. ')}
                >
                  <Ionicons name={it.icon} size={26} color={isDark ? '#FF8B5E' : '#C2410C'} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: sc.ink, fontSize: 18, lineHeight: 23, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{it.label}</Text>
                    {it.sub ? <Text style={{ color: sc.muted, fontSize: 15, lineHeight: 20, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{it.sub}</Text> : null}
                  </View>
                </PressableBounce>
              )) : null}
            </View>
          </ScrollView>
        </View>
      </Modal>
      {activeTrip && recapData && recapOpen ? <TripRecapModal visible={recapOpen} onClose={() => setRecapOpen(false)} trip={activeTrip} data={recapData} /> : null}

      {loyaltySheets}
      {activeTrip ? <PackingSheet visible={packingOpen} onClose={() => setPackingOpen(false)} trip={activeTrip} hotels={hotels} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  addRound: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C2410C' },
  root: { flex: 1 },
  screen: { flex: 1 },
  content: { paddingTop: 10, gap: 12, maxWidth: 1180, width: '100%', alignSelf: 'center' },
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
    paddingVertical: 11,
    maxWidth: 460,
  },
  mapSearchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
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
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  sub: { fontSize: 13.5, lineHeight: 19 },
  tripTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 2 },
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
  dateStepBtn: { padding: 5 },
  dateStepText: { fontSize: 15, fontWeight: '800' },
  weekPill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, marginLeft: 2 },
  weekPillText: { fontSize: 14, fontWeight: '800' },
  statPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  statPillText: { fontSize: 15, fontWeight: '700' },
  monthLabel: { fontSize: 12, fontWeight: '600' },
  monthStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 1 },
  monthChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  /** two even lines of six */
  monthSix: { flexGrow: 1, flexBasis: '14%', alignItems: 'center', paddingHorizontal: 0, paddingVertical: 9 },
  monthChipText: { fontSize: 12, fontWeight: '800' },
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
  emptyStops: { borderRadius: 20, borderWidth: 1, padding: 20, alignItems: 'center', gap: 6 },
  emptyStopsTitle: { fontSize: 16, fontWeight: '800' },
  emptyStopsSub: { fontSize: 13.5, textAlign: 'center', lineHeight: 19 },
  // the pill shrinks and wraps inside the name column so the edit mark never runs into the score (Oliver 11 Dec)
  miniBtn: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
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
const SwitcherHost = React.forwardRef<SwitcherHandle, { /** Android's back: true when it went a step back instead of closing */ onBack: () => boolean; children: () => React.ReactNode }>(function SwitcherHost({ onBack, children }, ref) {
  const [open, setOpen] = useState(false);
  React.useImperativeHandle(ref, () => ({ open: () => setOpen(true), close: () => setOpen(false) }), []);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => { if (!onBack()) setOpen(false); }}>
      {children()}
    </Modal>
  );
});
