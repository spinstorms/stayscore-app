import { fmtNum } from '../../../lib/format';
import { visitFullPage } from '../../../lib/simpleHome';
import { Ionicons } from '../../../lib/SystemIcon';
import { Image } from '../../../components/SafeImage';
import { distanceKm, findNearby, getCurrentLocation, getLastLocation, getLocationStatus, requestLocation } from '../../../lib/nearby';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, NativeScrollEvent, NativeSyntheticEvent, PixelRatio, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PressableBounce, SlideIn } from '../../../components/Motion';
import { Text } from '../../../lib/TText';
import { useSafeAreaInsets } from '../../../lib/safeArea';
import { AroundHotelPanel, AroundHotelPill, mapPlacesFor, useAroundStay } from '../../../components/AroundHotelPanel';
import { GlassSurface } from '../../../components/GlassSurface';
import { lazyTab } from '../../../components/LazyTab';
import { DotMap } from '../../../components/map/DotMap';
import { NativeHotelMap, nativeMapAvailable } from '../../../components/map/NativeHotelMap';
import type { MapBounds, MapCameraState, MapPlace, MapStyleMode, NativeHotelMapHandle } from '../../../components/map/types';
import { mx, my } from '../../../components/map/types';
import type { NearPlace } from '../../../lib/aroundYou';
import { directionsToPlace } from '../../../lib/directionsSheet';
import { useScreenStatusBar } from '../../../lib/useScreenStatusBar';
import { RailShortcuts } from '../../../components/RailShortcuts';
import { ShortlistModal } from '../../../components/ShortlistModal';
import { openExternalUrl } from '../../../lib/api';
import {
  applyAwardFilters,
  AWARD_FILTERS,
  AWARD_LISTS,
  matchesAwardList,
  type AwardFilterId,
  type AwardListId,
  type DiningMap,
} from '../../../lib/awards';
import { lightImpact } from '../../../lib/haptics';
import { routes } from '../../../lib/nav';
import { t } from '../../../lib/i18n';
import {
  FOLD_DIVISION_BAND,
  useAdaptiveLayout,
  useAndroidBarSpace,
  useFoldablePosture,
  useRailInsets,
} from '../../../lib/layout';
import { openInMaps } from '../../../lib/openInMaps';
import { homeAreaNow, loadHomeArea, type HomeArea } from '../../../lib/homeArea';
import { loadGuestRanks } from '../../../lib/ranks';
import { computeStayOdds, getTonePalette, isVisitedProperty } from '../../../lib/scoring';
import { useStayOdds } from '../../../lib/store';
import {
  clearDatePrices,
  PRICE_LIMIT,
  pinPrice,
  priceable,
  priceHotels,
  priceSteps,
  setMaxPerNight,
  setPriceDates,
  shortMoney,
  underCap,
  useDatePrices,
  datesShort,
} from '../../../lib/datePrices';
import { shortDate } from '../../../lib/dates';
import { DateRangePicker } from '../../../components/DateRangePicker';
import { resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { Colors, Fonts, useThemeColors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';
import { onMapInsetChange, setMapBottomInset } from '../../../lib/widgetSync';
import { MapKitSafeProbe, mapKitSafeArea } from '../../../components/map/MapKitSafeProbe';

type MapScope = 'all' | 'visited' | 'saved' | AwardListId;
const AWARD_SCOPES = AWARD_LISTS.map((l) => l.id) as string[];

interface RegionViewport {
  id: string;
  label: string;
  regionFilter: string | null;
  countryFilter?: string[];
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const REGION_VIEWPORTS: RegionViewport[] = [
  { id: 'world', label: 'World', regionFilter: null, minLat: -55, maxLat: 66, minLng: -162, maxLng: 179.5 },
  { id: 'europe', label: 'Europe', regionFilter: 'Europe', minLat: 35.0, maxLat: 65.5, minLng: -25.0, maxLng: 36.0 },
  { id: 'asia', label: 'Asia', regionFilter: 'Asia', minLat: -11.5, maxLat: 46.0, minLng: 70.0, maxLng: 146.5 },
  { id: 'maldives-io', label: 'Maldives & Indian Ocean', regionFilter: 'Maldives & Indian Ocean', minLat: -22.5, maxLat: 8.5, minLng: 51.0, maxLng: 76.0 },
  { id: 'australia-pacific', label: 'Australia & Pacific', regionFilter: 'Australia & Pacific', minLat: -47.5, maxLat: -10.0, minLng: 112.0, maxLng: 179.5 },
  { id: 'americas', label: 'Americas', regionFilter: 'Americas', minLat: -54.0, maxLat: 54.0, minLng: -162.0, maxLng: -34.0 },
  { id: 'caribbean-mexico', label: 'Caribbean & Mexico', regionFilter: 'Caribbean & Mexico', minLat: 10.5, maxLat: 33.0, minLng: -112.0, maxLng: -58.5 },
  { id: 'middle-east', label: 'Middle East', regionFilter: 'Middle East', minLat: 19.0, maxLat: 31.5, minLng: 29.0, maxLng: 60.0 },
  { id: 'africa', label: 'Africa', regionFilter: 'Africa', minLat: -36.0, maxLat: 36.0, minLng: -18.0, maxLng: 45.0 },
  { id: 'japan', label: 'Japan', regionFilter: null, countryFilter: ['Japan'], minLat: 24.0, maxLat: 45.8, minLng: 123.5, maxLng: 146.0 },
  { id: 'maldives', label: 'Maldives', regionFilter: null, countryFilter: ['Maldives'], minLat: -1.2, maxLat: 7.4, minLng: 71.8, maxLng: 74.6 },
  { id: 'mexico', label: 'Mexico', regionFilter: null, countryFilter: ['Mexico'], minLat: 16.5, maxLat: 26.0, minLng: -112.0, maxLng: -85.5 },
  { id: 'bali', label: 'Indonesia', regionFilter: null, countryFilter: ['Indonesia'], minLat: -10.8, maxLat: -6.5, minLng: 109.5, maxLng: 121.0 },
  { id: 'thailand', label: 'Thailand', regionFilter: null, countryFilter: ['Thailand'], minLat: 6.5, maxLat: 20.5, minLng: 97.5, maxLng: 103.5 },
  { id: 'greece', label: 'Greece', regionFilter: null, countryFilter: ['Greece'], minLat: 34.8, maxLat: 41.2, minLng: 19.5, maxLng: 28.5 },
  { id: 'turkey', label: 'Turkey', regionFilter: null, countryFilter: ['Turkey'], minLat: 36.2, maxLat: 42.0, minLng: 26.2, maxLng: 36.5 },
  { id: 'egypt', label: 'Egypt', regionFilter: null, countryFilter: ['Egypt'], minLat: 23.5, maxLat: 31.5, minLng: 29.0, maxLng: 35.5 },
];

const MAP_STYLES: MapStyleMode[] = ['hybrid', 'satellite', 'standard'];

/** The box a camera shows (from its spans, or from the zoom when the map didn't report them). */
function boundsOfCamera(cam: MapCameraState | null | undefined): MapBounds | null {
  if (!cam || typeof cam.latitude !== 'number' || typeof cam.longitude !== 'number') return null;
  const latSpan = typeof cam.latitudeDelta === 'number' && cam.latitudeDelta > 0 ? cam.latitudeDelta : 180 / Math.pow(2, Math.max(1, cam.zoom));
  const lngSpan = typeof cam.longitudeDelta === 'number' && cam.longitudeDelta > 0 ? cam.longitudeDelta : 360 / Math.pow(2, Math.max(1, cam.zoom));
  return { minLat: cam.latitude - latSpan / 2, maxLat: cam.latitude + latSpan / 2, minLng: cam.longitude - lngSpan / 2, maxLng: cam.longitude + lngSpan / 2 };
}

function mapStyleLabel(mode: MapStyleMode): string {
  if (mode === 'hybrid') return '3D Hybrid';
  if (mode === 'satellite') return t('Satellite');
  return t('Map');
}

export function WorldMapScreen() {
  const router = useRouter();
  const {
    hotels,
    shortlist,
    tripCollections,
    isShortlisted,
    toggleShortlist,
    pushToCompare,
    mapViewportId,
    setMapViewportId,
    selectedMapHotelId,
    setSelectedMapHotelId,
    lastMapCamera,
    setLastMapCamera,
    loading,
  } = useStayOdds();

  const mapRef = useRef<NativeHotelMapHandle | null>(null);
  const carouselRef = useRef<FlatList<Hotel> | null>(null);
  const insets = useSafeAreaInsets();
  const railInsets = useRailInsets();
  const androidBarSpace = useAndroidBarSpace();
  const { isSplitScreen, width: winW, height: winH } = useAdaptiveLayout();
  const { isTabletop } = useFoldablePosture();
  // Half-folded (tent or laptop pose) opens map-first: no panels or text, just the pins. Tap the pill for the split view.
  const [mapGlanceOff, setMapGlanceOff] = useState(false);
  useEffect(() => {
    if (!isTabletop) setMapGlanceOff(false);
  }, [isTabletop]);

  // Around [hotel] (Oliver 11 Dec): only while you're staying at a trip hotel, arriving within a day, or near one.
  // Side panel on the open Duo / iPad (right of the map, clear of the hinge), a sheet on phones that opens from a pill.
  const around = useAroundStay(tripCollections, hotels);
  const aroundRef = useRef(around);
  aroundRef.current = around;
  const [aroundOpen, setAroundOpen] = useState<boolean | null>(null);
  // a hotel or area the map was opened on ("Map of Capella Bangkok", a hotel's "Show on map"): it wins over Around.
  // Around only opens by itself for that same hotel; otherwise it stays folded to its pill and leaves the camera alone
  // (QA 12 Dec, iPad: Map of Capella flew to Bangkok, then Around The St. Regis Bali opened and flew back to Bali)
  const focusParams = useLocalSearchParams<{ hotel?: string; pick?: string; bounds?: string; around?: string }>();
  const [mapFocus, setMapFocus] = useState<string | null>(() =>
    focusParams.hotel ? String(focusParams.hotel) : focusParams.pick ? String(focusParams.pick) : focusParams.bounds ? 'area' : null
  );
  const aroundAutoOpen = !mapFocus || (around != null && mapFocus === around.stay.id);
  const aroundAutoOpenRef = useRef(aroundAutoOpen);
  aroundAutoOpenRef.current = aroundAutoOpen;
  // out away from the trip hotel (over ~1.2 km, under 150 km): Around shows what's round you (Oliver 18 Dec 2026, on a
  // tour in Tromsø); looked up each time the Map tab comes into view
  const [meAway, setMeAway] = useState<{ lat: number; lng: number } | null>(null);
  // the trip map's "What's around you" opens the Map tab with Around open (each tap sends a new value)
  useEffect(() => {
    if (focusParams.around) setAroundOpen(true);
  }, [focusParams.around]);
  useFocusEffect(
    useCallback(() => {
      const st0 = aroundRef.current?.stay;
      if (!st0 || typeof st0.lat !== 'number' || typeof st0.lng !== 'number') return;
      let on = true;
      (async () => {
        const st = await getLocationStatus();
        if (st !== 'always' && st !== 'whenInUse') return;
        const at = await getCurrentLocation();
        if (!on || !at) return;
        const km = distanceKm(at, { lat: st0.lat as number, lng: st0.lng as number });
        setMeAway((prev) => {
          const next = km > 1.2 && km < 150 ? at : null;
          if (!next) return null;
          return prev && distanceKm(prev, next) < 0.4 ? prev : next;
        });
      })();
      return () => {
        on = false;
      };
    }, [around?.stay.id]),
  );
  const [aroundPlaces, setAroundPlaces] = useState<MapPlace[]>([]);
  const aroundListRef = useRef<NearPlace[]>([]);
  const [aroundCoverH, setAroundCoverH] = useState(0);
  // where the folded "Around [hotel]" pill's top is (phones), and the screen's real safe area (MapKitSafeProbe)
  const [aroundPillH, setAroundPillH] = useState(50);
  const [mkSafe, setMkSafe] = useState<{ top: number; bottom: number } | null>(() => mapKitSafeArea());
  const handleAroundPlaces = useCallback((stay: Hotel, list: NearPlace[], kind: string) => {
    aroundListRef.current = list;
    const pts = mapPlacesFor(list);
    setAroundPlaces(pts);
    // the hotel in the middle of the part of the map you can see, with the nearest places around it (a box mirrored
    // about the hotel, so its logo pin never ends up at an edge, under the Dynamic Island or a panel)
    // Phones: the Around sheet leaves only a ~180 pt strip of map, and a box mirrored round eight places fitted at a
    // city-wide zoom where every place pin piled onto the hotel (QA 12 Dec). There the box is just the hotel and the
    // first four places (the ones you see in the sheet), so they stand apart.
    const strip = !aroundSideRef.current;
    const near = pts.slice(0, strip ? 4 : 8);
    const dLat = Math.max(0.004, ...near.map((p) => Math.abs(p.lat - stay.lat))) * 1.15;
    const dLng = Math.max(0.004, ...near.map((p) => Math.abs(p.lng - stay.lng))) * 1.15;
    const lats = [stay.lat, ...near.map((p) => p.lat)];
    const lngs = [stay.lng, ...near.map((p) => p.lng)];
    // the strip's own fit leaves a pill's room at the edges, so its box needs no padding of its own
    const pad = (a: number, b: number) => (strip ? 0 : Math.max(0.0015, (b - a) * 0.15));
    const box = strip
      ? {
          minLat: Math.min(...lats) - pad(Math.min(...lats), Math.max(...lats)),
          maxLat: Math.max(...lats) + pad(Math.min(...lats), Math.max(...lats)),
          minLng: Math.min(...lngs) - pad(Math.min(...lngs), Math.max(...lngs)),
          maxLng: Math.max(...lngs) + pad(Math.min(...lngs), Math.max(...lngs)),
        }
      : { minLat: stay.lat - dLat, maxLat: stay.lat + dLat, minLng: stay.lng - dLng, maxLng: stay.lng + dLng };
    // exact: Apple's own zoom and safe area, so the hotel sits in the middle of the gap between the panels (QA 12 Dec:
    // it was off to one side, out of sight). The first time, once more a moment later: the map may still be
    // settling, the panels still measuring, or the start-up "near you" fly still landing.
    // One fit for a place and a kind of place: the list arrives in several goes over ~25 seconds, and each one moved the
    // map again under your finger (27 Dec 2026).
    const last = aroundFlownFor.current;
    const samePlace = Boolean(last && distanceKm(last, stay) < 0.5);
    if (last && samePlace && last.kind === kind && last.me === stay.id.startsWith('here:')) return;
    aroundFlownFor.current = { lat: stay.lat, lng: stay.lng, kind, me: stay.id.startsWith('here:') };
    const fly = () => mapRef.current?.flyToBounds(box, { exact: true });
    setTimeout(fly, 80);
    if (!samePlace) setTimeout(fly, 1200);
  }, []);
  const aroundFlownFor = useRef<{ lat: number; lng: number; kind: string; me: boolean } | null>(null);
  const handleAroundPlacePress = useCallback((id: string) => {
    const p = aroundListRef.current.find((x) => x.id === id);
    if (p) directionsToPlace({ lat: p.lat, lng: p.lng, name: p.name, photo: p.photo, about: p.about });
  }, []);

  const shortLandscape = !isSplitScreen && !isTabletop && winW > winH && winW >= 560;
  // read inside handleAroundPlaces (made once): the Around panel is a side panel rather than a sheet
  const aroundSideRef = useRef(false);
  aroundSideRef.current = isSplitScreen || shortLandscape;
  const DOCK_W = 360;
  // open Duo / iPad / landscape: the stays drawer starts folded while the Around panel is up (QA 12 Dec: both panels
  // open left a sliver of map between them)
  const aroundFolded = useRef(false);
  useEffect(() => {
    if (!around || aroundFolded.current || aroundOpen === false || (aroundOpen == null && !aroundAutoOpenRef.current)) return;
    if (isSplitScreen || shortLandscape) {
      aroundFolded.current = true;
      setSheetVisible(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [around, isSplitScreen, shortLandscape]);

  const viewportId = mapViewportId;
  const setViewportId = setMapViewportId;

  const params = useLocalSearchParams<{ scope?: string; awards?: string; match?: string; trip?: string; hotel?: string; near?: string; bounds?: string; area?: string; pick?: string; t?: string }>();
  const [scope, setScope] = useState<MapScope>('all');
  const [activeTripId, setActiveTripId] = useState<string | null>(params.trip ? String(params.trip) : null);
  // Where the bottom carousel is centred (your location / a hotel you opened / a pin you tapped)
  const [carouselAnchor, setCarouselAnchor] = useState<{ lat: number; lng: number } | null>(null);
  const [awards, setAwards] = useState<AwardFilterId[]>([]);
  const [awardMatch, setAwardMatch] = useState<'all' | 'any'>('all');
  const [dining, setDining] = useState<DiningMap>({});

  React.useEffect(() => {
    if (params.trip) {
      setActiveTripId(String(params.trip));
      setAreaBounds(null);
      setViewportId('world');
      setSheetVisible(true);
    }
    const sc = params.scope ? String(params.scope) : '';
    if (sc === 'w50' || sc === 'tl100' || sc === 'laliste') {
      setScope('all');
      setAwards((a) => (a.includes(sc) ? a : [...a, sc]));
    } else if (sc && AWARD_SCOPES.includes(sc)) {
      setScope(sc as MapScope);
    }
    if (params.awards) {
      const ids = String(params.awards)
        .split(',')
        .filter((a): a is AwardFilterId => AWARD_FILTERS.some((f) => f.id === a));
      setAwards(ids);
    }
    if (params.match === 'any') setAwardMatch('any');
  }, [params.scope, params.awards, params.match, params.trip, setViewportId]);

  React.useEffect(() => {
    let active = true;
    loadGuestRanks().then((d) => {
      if (!active || !d?.extras) return;
      const m: DiningMap = {};
      for (const [id, x] of Object.entries(d.extras)) if (x.dining?.length) m[id] = x.dining;
      setDining(m);
    });
    return () => {
      active = false;
    };
  }, []);

  // before a hotel is picked, the card is the stay nearest where the map opens (final check 12 Dec, fin-duo-03: the
  // fixed TA'AKTANA card sat over a map of Bangkok for ~2 s until the "near you" pick came in)
  // the first open: straight onto your own area (last GPS fix, else the phone's country), worked out before the map
  // draws so it never starts on the world and flies across (Oliver 22 Dec 2026)
  const [homeCam, setHomeCam] = useState<HomeArea | null | undefined>(() => (lastMapCamera ? null : homeAreaNow()));
  useEffect(() => {
    if (homeCam !== undefined || !hotels.length) return;
    let live = true;
    void loadHomeArea(hotels).then((a) => live && setHomeCam(a));
    const t = setTimeout(() => live && setHomeCam((c) => (c === undefined ? null : c)), 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [homeCam, hotels]);
  const [openCam] = useState(() => lastMapCamera);
  const openNearestId = useMemo(() => {
    if (selectedMapHotelId || !openCam || typeof openCam.latitude !== 'number' || typeof openCam.longitude !== 'number' || (openCam.zoom ?? 0) < 5) return null;
    return findNearby(hotels, { lat: openCam.latitude, lng: openCam.longitude }, 1)[0]?.hotel.id ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCam, hotels.length, Boolean(selectedMapHotelId)]);
  // (zoomed out, no fixed hotel either: the best stay on show leads, as in the list)
  const selectedId = selectedMapHotelId || openNearestId || '';
  const [leadId, setLeadId] = useState<string | null>(null);
  const [carouselW, setCarouselW] = useState(0);
  const [sheetVisible, setSheetVisible] = useState<boolean>(true);
  const [sheetExpanded, setSheetExpanded] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [awardsOpen, setAwardsOpen] = useState<boolean>(false);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>('hybrid');
  // the clock and battery follow the map under them: white on satellite, hybrid and the night map, black on the light
  // Standard map (final check 12 Dec, z-ipad-07 / z-iphone-01: white on the light Standard map, unreadable)
  const { isDark: uiDarkForBar } = useThemeColors();
  const barStyle: 'light' | 'dark' = mapStyle === 'standard' && !uiDarkForBar ? 'dark' : 'light';
  useScreenStatusBar(barStyle);
  // Android keeps every tab mounted and the last <StatusBar> mounted wins, so the map's white clock stayed on Compare
  // and Hub (white on cream, Material 3 audit 21 Dec). Only the focused map sets it.
  const mapFocused = useIsFocused();
  useEffect(() => setMapBackdropDark(barStyle === 'light'), [barStyle]);
  const [shortlistTarget, setShortlistTarget] = useState<{ id: string; name: string } | null>(null);

  // "Search this area" state (Airbnb / Apple Maps pattern)
  const [areaBounds, setAreaBounds] = useState<MapBounds | null>(null);
  const [pendingAreaBounds, setPendingAreaBounds] = useState<MapBounds | null>(null);
  const [showSearchArea, setShowSearchArea] = useState<boolean>(false);
  const openAimAtRef = useRef(0);
  // where the "Search this area" pill stands on screen: map pins keep out from under it, like the top bar
  const [searchRect, setSearchRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const searchPillRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const suppressAreaUntilRef = useRef<number>(Date.now() + 1800);
  const settledCam = useRef<MapCameraState | null>(null);
  const suppressAreaPrompt = useCallback(() => {
    suppressAreaUntilRef.current = Date.now() + 1400;
  }, []);
  // the page floating into place is not somebody moving the map: "Search this area" popped up on every visit (27 Dec 2026)
  useFocusEffect(useCallback(() => {
    suppressAreaPrompt();
  }, [suppressAreaPrompt]));

  const toggleAward = (id: AwardFilterId) => {
    lightImpact();
    setAwards((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  };

  const viewport = useMemo(
    () => REGION_VIEWPORTS.find((v) => v.id === viewportId) || REGION_VIEWPORTS[0],
    [viewportId]
  );
  const openStateRef = useRef({
    viewportId,
    viewport,
    area: Boolean(areaBounds),
    trip: Boolean(activeTripId),
    searchShown: showSearchArea,
    bounds: Boolean(params.bounds || params.hotel || params.near),
    zoom: lastMapCamera?.zoom as number | undefined,
  });
  openStateRef.current = {
    viewportId,
    viewport,
    area: Boolean(areaBounds),
    trip: Boolean(activeTripId),
    searchShown: showSearchArea,
    bounds: Boolean(params.bounds || params.hotel || params.near),
    zoom: lastMapCamera?.zoom,
  };

  const shortlistSet = useMemo(() => new Set(shortlist), [shortlist]);
  const activeTrip = useMemo(
    () => (activeTripId ? tripCollections.find((c) => c.id === activeTripId) || null : null),
    [activeTripId, tripCollections]
  );
  const activeTripSet = useMemo(
    () => (activeTrip ? new Set(activeTrip.hotelIds) : null),
    [activeTrip]
  );

  // Cached StayOdds % lookup for map score-pill pins
  const oddsCache = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStayOdds>>();
    for (const h of hotels) map.set(h.id, computeStayOdds(h));
    return map;
  }, [hotels]);

  const scoreFor = useCallback(
    (h: Hotel) => oddsCache.get(h.id)?.greatStayOdds ?? null,
    [oddsCache]
  );

  const scopeBase = useMemo(() => {
    return hotels.filter((h) => {
      if (typeof h.lat !== 'number' || typeof h.lng !== 'number') return false;
      if (Math.abs(h.lat) < 0.01 && Math.abs(h.lng) < 0.01) return false;
      if (activeTripSet) return activeTripSet.has(h.id);
      if (scope === 'visited' && !isVisitedProperty(h)) return false;
      if (scope === 'saved' && !shortlistSet.has(h.id)) return false;
      if (AWARD_SCOPES.includes(scope) && !matchesAwardList(h, scope as AwardListId)) return false;
      return true;
    });
  }, [hotels, scope, shortlistSet, activeTripSet]);

  // One count everywhere (QA 12 Dec: Explore said 4,294, the Map 4,196 or 4,216): with nothing filtered the Map
  // shows the same total as Explore and the splash (every stay we have, the store's hotels list); filtered, the
  // number of stays it plots
  const mappableCount = useMemo(
    () => hotels.filter((h) => typeof h.lat === 'number' && typeof h.lng === 'number' && (Math.abs(h.lat) >= 0.01 || Math.abs(h.lng) >= 0.01)).length,
    [hotels]
  );
  const countOf = useCallback((n: number) => (n === mappableCount ? hotels.length : n), [mappableCount, hotels.length]);

  const awardMatched = useMemo(
    () => (activeTripSet ? scopeBase : applyAwardFilters(scopeBase, awards, awardMatch, dining)),
    [scopeBase, awards, awardMatch, dining, activeTripSet]
  );

  // Prices for your dates (Oliver 17 Dec, Rovaniemi): live prices a night on the pins, and a price cap that hides
  // hotels over it (or with no rooms those dates)
  const dp = useDatePrices();
  const [pricePickerOpen, setPricePickerOpen] = useState(false);
  // where the price buttons stand on screen: pins keep out from under them, like the "Search this area" pill
  const priceRowRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [priceRect, setPriceRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const priceFor = useCallback(
    (h: Hotel) => pinPrice(h.id, dp),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dp.prices, dp.currency]
  );

  const visibleHotels = useMemo(
    () =>
      awardMatched.filter((h) => {
        if (dp.maxPerNight != null && !underCap(h.id, dp)) return false;
        if (activeTripSet) return true;
        if (areaBounds) {
          return (
            h.lat >= areaBounds.minLat &&
            h.lat <= areaBounds.maxLat &&
            h.lng >= areaBounds.minLng &&
            h.lng <= areaBounds.maxLng
          );
        }
        if (viewport.countryFilter && !viewport.countryFilter.includes(h.country)) return false;
        if (viewport.regionFilter && h.region !== viewport.regionFilter) return false;
        return true;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [awardMatched, viewport, areaBounds, activeTripSet, dp.maxPerNight, dp.prices]
  );

  // Auto-fit map bounds whenever plotting a specific Trip on the full map
  React.useEffect(() => {
    if (!activeTrip || !visibleHotels.length) return;
    suppressAreaPrompt();
    const lats = visibleHotels.map((h) => h.lat);
    const lngs = visibleHotels.map((h) => h.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const padLat = Math.max(0.5, (maxLat - minLat) * 0.35);
    const padLng = Math.max(0.5, (maxLng - minLng) * 0.35);
    setSelectedMapHotelId(visibleHotels[0].id);
    const timer = setTimeout(() => {
      mapRef.current?.flyToBounds({
        minLat: minLat - padLat,
        maxLat: maxLat + padLat,
        minLng: minLng - padLng,
        maxLng: maxLng + padLng,
      });
    }, 220);
    return () => clearTimeout(timer);
  }, [activeTrip, visibleHotels, suppressAreaPrompt, setSelectedMapHotelId]);

  // has the map been moved since it opened (by hand, or for something tapped)? Its first second of reports is it settling.
  const camRef = useRef<{ at: number; lat: number; lng: number; zoom: number; moved: boolean }>({ at: 0, lat: 0, lng: 0, zoom: 0, moved: false });
  const handleCameraMove = useCallback(
    (cam: MapCameraState) => {
      const c = camRef.current;
      if (typeof cam.latitude === 'number' && typeof cam.longitude === 'number' && !c.moved) {
        if (!c.at || Date.now() - c.at < 1200) camRef.current = { at: c.at || Date.now(), lat: cam.latitude, lng: cam.longitude, zoom: cam.zoom, moved: false };
        else if (Math.abs(cam.zoom - c.zoom) > 0.4 || distanceKm({ lat: c.lat, lng: c.lng }, { lat: cam.latitude, lng: cam.longitude }) > 4) c.moved = true;
      }
      setLastMapCamera(cam);
      setPendingAreaBounds(boundsOfCamera(cam));
      // the same picture told again (coming back to the tab, a late tile) is not a move
      const was = settledCam.current;
      const span = 360 / 2 ** cam.zoom;
      const moved = !!was && (Math.abs(was.zoom - cam.zoom) > 0.08 || Math.abs((was.latitude ?? 0) - (cam.latitude ?? 0)) > span * 0.03 || Math.abs((was.longitude ?? 0) - (cam.longitude ?? 0)) > span * 0.03);
      const quiet = Date.now() <= suppressAreaUntilRef.current;
      if (!was || moved || quiet) settledCam.current = cam;
      if (moved && !quiet && cam.zoom >= 3.2) {
        setShowSearchArea(true);
      }
    },
    [setLastMapCamera]
  );

  // the hotels on screen the live price service can price, nearest the middle first
  const onScreenPriceable = useMemo(() => {
    const b = pendingAreaBounds ?? areaBounds;
    const list = awardMatched.filter(
      (h) => priceable(h) && (!b || (h.lat >= b.minLat && h.lat <= b.maxLat && h.lng >= b.minLng && h.lng <= b.maxLng))
    );
    if (!b) return list;
    const cy = (b.minLat + b.maxLat) / 2;
    const cx = (b.minLng + b.maxLng) / 2;
    return list.sort((a, z) => Math.hypot(a.lat - cy, a.lng - cx) - Math.hypot(z.lat - cy, z.lng - cx));
  }, [awardMatched, pendingAreaBounds, areaBounds]);
  const unpricedHere = onScreenPriceable.filter((h) => !(h.id in dp.prices)).length;
  const pricedHere = onScreenPriceable.filter((h) => h.id in dp.prices);
  const withRoomsHere = pricedHere.filter((h) => dp.prices[h.id]).length;
  const steps = priceSteps(dp);
  const priceHere = useCallback(() => {
    lightImpact();
    priceHotels(onScreenPriceable);
  }, [onScreenPriceable]);

  const handleApplySearchArea = useCallback(() => {
    if (!pendingAreaBounds) return;
    lightImpact();
    setAreaBounds(pendingAreaBounds);
    setCarouselAnchor({
      lat: (pendingAreaBounds.minLat + pendingAreaBounds.maxLat) / 2,
      lng: (pendingAreaBounds.minLng + pendingAreaBounds.maxLng) / 2,
    });
    setShowSearchArea(false);
    setSheetVisible(true);
  }, [pendingAreaBounds]);

  const handleClearSearchArea = useCallback(() => {
    lightImpact();
    setAreaBounds(null);
    setShowSearchArea(false);
  }, []);

  const savedKey = shortlist.join(',');
  const colorFor = useCallback(
    (h: Hotel) =>
      shortlistSet.has(h.id) ? '#E11D48' : isVisitedProperty(h) ? '#EA580C' : '#9A3412',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedKey]
  );

  const pinKind = useCallback(
    (h: Hotel) =>
      (shortlistSet.has(h.id) ? 'saved' : isVisitedProperty(h) ? 'ours' : 'global') as
        | 'saved'
        | 'ours'
        | 'global',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedKey]
  );

  const selectedHotel: Hotel | null = useMemo(() => {
    return (
      visibleHotels.find((h) => h.id === selectedId) ||
      visibleHotels[0] ||
      hotels.find((h) => h.id === selectedId) ||
      null
    );
  }, [visibleHotels, hotels, selectedId]);

  // in the half-folded map-first view, tapping a pin brings the split view back so you can see that hotel
  const glanceSelRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const id = selectedId ?? null;
    if (glanceSelRef.current !== undefined && id && id !== glanceSelRef.current && isTabletop && !mapGlanceOff) setMapGlanceOff(true);
    glanceSelRef.current = id;
  }, [selectedId, isTabletop, mapGlanceOff]);


  const selectedOdds = useMemo(
    () => (selectedHotel ? oddsCache.get(selectedHotel.id) || computeStayOdds(selectedHotel) : null),
    [selectedHotel, oddsCache]
  );

  // Where the carousel is centred: your location, a hotel you opened, or a pin you tapped.
  // Swiping the carousel never moves it, so the cards stay local and the map doesn't jump around the world.

  // Synced bottom carousel items: hotels around the anchor (best odds first), always including the active hotel
  const carouselHotels = useMemo(() => {
    let slice: Hotel[];
    if (!activeTripSet && carouselAnchor) {
      slice = findNearby(visibleHotels, carouselAnchor, 40).map((n) => n.hotel);
    } else {
      slice = visibleHotels.slice(0, 60);
    }
    if (selectedHotel && !slice.some((h) => h.id === selectedHotel.id)) {
      return [selectedHotel, ...slice.slice(0, 59)];
    }
    return slice;
  }, [visibleHotels, carouselAnchor, activeTripSet, selectedHotel]);

  // No location yet: the first hotel shown becomes the anchor (fixed, so swiping doesn't reshuffle)
  React.useEffect(() => {
    if (!carouselAnchor && selectedHotel && !activeTripSet) {
      setCarouselAnchor({ lat: selectedHotel.lat, lng: selectedHotel.lng });
    }
  }, [carouselAnchor, selectedHotel, activeTripSet]);

  // A scroll we start ourselves must not count as a swipe: iOS reports it as a momentum end too, and snapping to
  // that card used to pick (and fly to) a different hotel than the one you tapped (Oliver, 4 Dec: The Old Rectory).
  // and only a finger on the row counts at all: a scroll of ours across many cards ends later than any timer allows for,
  // so the map flew off to whichever card it stopped on, over and over (Oliver, 27 Dec 2026: "jumping all over the place")
  const cardsDragged = useRef(false);
  // N39: the trip map shares the native inset, so send ours again whenever Explore comes back into view
  const mapInsetRef = useRef(0);
  // how much of the map's bottom the stays sheet covers (phones), so fly-tos land above it
  const [sheetCover, setSheetCover] = useState(0);
  // the hotel card follows Light/Dark (Oliver 6 Dec: a white card in Dark Mode didn't match)
  const { isDark: darkUi } = useThemeColors();
  // the panels over the map follow the phone's look too: they were near-black in the daytime (Oliver, 27 Dec 2026, Pixel Fold)
  const styles = darkUi ? night : day;
  const panelInk = darkUi ? '#FFFFFF' : '#1B1A17';
  const panelSoft = darkUi ? 'rgba(255,255,255,0.68)' : '#5E554B';
  const panelFaint = darkUi ? 'rgba(255,255,255,0.45)' : '#8A7D70';
  const panelOrange = darkUi ? '#FF8B5E' : '#C2410C';
  const panelTile = darkUi ? 'rgba(255,255,255,0.06)' : '#FFFFFF';
  const panelLine = darkUi ? 'rgba(255,255,255,0.1)' : '#E8DBCC';
  const panelGlass = darkUi
    ? ({ fallbackBackground: 'rgba(13, 21, 28, 0.94)', fallbackBorderColor: 'rgba(255, 255, 255, 0.17)', tintColor: 'rgba(13, 21, 28, 0.45)', colorScheme: 'dark' } as const)
    : ({ fallbackBackground: 'rgba(255, 250, 245, 0.97)', fallbackBorderColor: 'rgba(120, 68, 42, 0.16)', tintColor: 'rgba(255, 250, 245, 0.86)', colorScheme: 'light' } as const);
  const cardTheme = darkUi
    ? {
        card: { backgroundColor: '#1E1C1A' },
        thumb: { backgroundColor: '#262320' },
        title: { color: '#F5F2EC' },
        loc: { color: '#C2B9AD' },
        btn: { backgroundColor: '#262320', borderColor: '#3B3631' },
        btnText: { color: '#F5F2EC' },
        saved: { backgroundColor: '#3A1820' },
        icon: '#F5F2EC',
      }
    : { card: null, thumb: null, title: null, loc: null, btn: null, btnText: null, saved: null, icon: '#1B1A17' };
  useFocusEffect(
    useCallback(() => {
      // 0 too: a side-panel map (iPad, open Duo) keeps Apple's mark in the bottom corner, and an inset another screen
      // left behind hid it under the stays panel (final check 12 Dec, fin-ipad-02: no Maps logo or Legal)
      setMapBottomInset(mapInsetRef.current);
      // the World view zoomed out to the globe (not a place the user panned to): face the stays from the open part of
      // the map each time the tab opens (final check 12 Dec, z-ipad-03 / -06: it stayed on the Pacific from before)
      const aimT = setTimeout(() => {
        const o = openStateRef.current;
        // it opened on your own area (or where you left it): leave it there, no fly
        if (homeAreaNow()) return;
        if (o.viewportId !== 'world' || o.area || o.trip || o.searchShown || o.bounds || (o.zoom ?? 0) >= 5) return;
        openAimAtRef.current = Date.now();
        suppressAreaPrompt();
        // open on the user's own part of the world when we know it: the whole-world fit came out centred on the
        // Atlantic and America on the Fold, for someone in the UK (Oliver's video, 21 Dec)
        void getLastLocation().then((me) => {
          const o2 = openStateRef.current;
          if (o2.viewportId !== 'world' || o2.area || o2.trip || o2.searchShown || o2.bounds) return;
          if (me) {
            mapRef.current?.flyToBounds({
              minLat: Math.max(-60, me.lat - 16),
              maxLat: Math.min(72, me.lat + 16),
              minLng: me.lng - 28,
              maxLng: me.lng + 28,
            } as never);
          } else {
            mapRef.current?.flyToBounds(o2.viewport);
          }
        });
      }, 250);
      // a screen kept alive in another tab (the trip page) can set the shared inset while the Map is in front, which
      // put Apple's mark mid-left behind the stays panel (final check 12 Dec, z-ipad-02 / z-ipad-03b): ours wins here
      let fixT: ReturnType<typeof setTimeout> | null = null;
      const off = onMapInsetChange((v) => {
        if (v === mapInsetRef.current) return;
        if (fixT) clearTimeout(fixT);
        fixT = setTimeout(() => setMapBottomInset(mapInsetRef.current), 0);
      });
      return () => {
        off();
        clearTimeout(aimT);
        if (fixT) clearTimeout(fixT);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );
  const scrollCarouselToHotel = useCallback(
    (id: string) => {
      const idx = carouselHotels.findIndex((h) => h.id === id);
      if (idx >= 0 && carouselRef.current) {
        cardsDragged.current = false;
        try {
          // from the carousel's left edge, as a swipe snaps (snapToAlignment start): centred, the card before it
          // peeked in on the left (final check 12 Dec, z-duo-01)
          carouselRef.current.scrollToIndex({ index: idx, animated: true, viewPosition: 0 });
        } catch {
          // ignore before initial layout
        }
      }
    },
    [carouselHotels]
  );

  const handleSelectById = useCallback(
    (id: string, fly = false, syncCarousel = true) => {
      lightImpact();
      setSelectedMapHotelId(id);
      setSheetVisible(true);
      if (syncCarousel) scrollCarouselToHotel(id);
      if (fly) {
        const target =
          visibleHotels.find((h) => h.id === id) || hotels.find((h) => h.id === id);
        if (target) {
          suppressAreaPrompt();
          mapRef.current?.flyToHotel(target, 14.2);
        }
      }
    },
    [hotels, scrollCarouselToHotel, setSelectedMapHotelId, suppressAreaPrompt, visibleHotels]
  );

  const handleSelectRegion = useCallback(
    (rv: RegionViewport) => {
      lightImpact();
      suppressAreaPrompt();
      setAreaBounds(null);
      setShowSearchArea(false);
      setViewportId(rv.id);
      mapRef.current?.flyToBounds(rv);
    },
    [setViewportId, suppressAreaPrompt]
  );

  const handleCycleStyle = useCallback(() => {
    lightImpact();
    setMapStyle((prev) => MAP_STYLES[(MAP_STYLES.indexOf(prev) + 1) % MAP_STYLES.length]);
  }, []);

  const handleFlyToSelected = useCallback(() => {
    if (!selectedHotel) return;
    lightImpact();
    suppressAreaPrompt();
    mapRef.current?.flyToHotel(selectedHotel, 14.8);
  }, [selectedHotel, suppressAreaPrompt]);

  // Best odds near you: show the blue dot, fly to the user and open the top-scoring hotel around them
  const [showUserLocation, setShowUserLocation] = useState(false);
  const [locating, setLocating] = useState(false);
  const handleNearMe = useCallback(async () => {
    lightImpact();
    setLocating(true);
    try {
      let status = await getLocationStatus();
      if (status !== 'always' && status !== 'whenInUse') status = await requestLocation();
      if (status !== 'always' && status !== 'whenInUse') return;
      const here = await getCurrentLocation();
      if (!here) return;
      setShowUserLocation(true);
      setCarouselAnchor(here);
      setActiveTripId(null);
      setAreaBounds(null);
      setShowSearchArea(false);
      setViewportId('world');
      suppressAreaPrompt();
      mapRef.current?.flyToCoordinates?.(here.lat, here.lng, 10.5);
      const best = findNearby(hotels, here, 1)[0];
      if (best) {
        setTimeout(() => handleSelectById(best.hotel.id, false, true), 900);
      }
    } finally {
      setLocating(false);
    }
  }, [handleSelectById, hotels, setViewportId, suppressAreaPrompt]);

  const [mountedAt] = useState(() => Date.now());
  const mountedAtRef = useRef(mountedAt);
  const selectLatestRef = useRef(handleSelectById);
  const scrollLatestRef = useRef(scrollCarouselToHotel);
  React.useEffect(() => {
    selectLatestRef.current = handleSelectById;
    scrollLatestRef.current = scrollCarouselToHotel;
  });
  // Opened from a hotel page ("Show on map"): fly straight to that hotel
  React.useEffect(() => {
    const id = params.hotel ? String(params.hotel) : '';
    if (!id) return;
    explicitAimRef.current = Date.now();
    setMapFocus(id);
    // Around stays as you left it only for that same hotel
    if (aroundRef.current && aroundRef.current.stay.id !== id) setAroundOpen((o) => (o ? false : o));
    const opened = hotels.find((h) => h.id === id);
    if (opened) setCarouselAnchor({ lat: opened.lat, lng: opened.lng });
    setActiveTripId(null);
    setAreaBounds(null);
    setShowSearchArea(false);
    setViewportId('world');
    const t1 = setTimeout(() => selectLatestRef.current(id, true, true), 450);
    // the map was only just built for this link: Apple Maps drops a camera sent in
    // its first second, so it stayed on the last place. Aim once more when it has settled.
    const fresh = Date.now() - mountedAtRef.current < 1500;
    const t2 = fresh ? setTimeout(() => selectLatestRef.current(id, true, true), 1700) : undefined;
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.hotel, params.t]);
  // Opened from a Listings search ("Map of Singapore"): fly to the area the search covers (Oliver, 6 Dec 2026)
  const pendingPickRef = useRef<string | null>(null);
  // when the map was last opened on something (an area, a hotel): your own location doesn't take the map back home
  // afterwards (Oliver 17 Dec: "Map of Rovaniemi" from Home stayed on Chertsey; the first GPS fix landed after the fly)
  const explicitAimRef = useRef(0);
  const applyPendingPick = () => {
    const pick = pendingPickRef.current;
    if (!pick || !hotels.length) return;
    pendingPickRef.current = null;
    // a hotel with no place on the map: the best stay in view becomes the card instead of the world's first hotel
    if (!scopeBase.some((h) => h.id === pick)) return;
    setLeadId(pick);
    setSelectedMapHotelId(pick);
    setTimeout(() => scrollCarouselToHotel(pick), 300);
  };
  React.useEffect(() => {
    applyPendingPick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotels.length]);
  React.useEffect(() => {
    const b = params.bounds ? String(params.bounds).split(',').map(Number) : [];
    if (b.length !== 4 || b.some((x) => !Number.isFinite(x))) return;
    const [minLat, maxLat, minLng, maxLng] = b;
    explicitAimRef.current = Date.now();
    const focusId = params.pick ? String(params.pick) : 'area';
    setMapFocus(focusId);
    if (aroundRef.current && aroundRef.current.stay.id !== focusId) setAroundOpen((o) => (o ? false : o));
    setActiveTripId(null);
    setAreaBounds(null);
    setShowSearchArea(false);
    setViewportId('world');
    setCarouselAnchor({ lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 });
    // the hotel the search was for is the card and the map's focus (QA 12 Dec, final: "Map of Capella Bangkok" opened
    // on TA'AKTANA, then Siri Sala)
    const pick = params.pick ? String(params.pick) : '';
    if (pick) {
      // after a cold launch the hotels may still be loading: the pick waits for them (final check 12 Dec, iPhone: the
      // first "Map of Capella Bangkok" settled on Siri Sala)
      pendingPickRef.current = pick;
      applyPendingPick();
    }
    const padLat = Math.max(0.04, (maxLat - minLat) * 0.18);
    const padLng = Math.max(0.04, (maxLng - minLng) * 0.18);
    const t1 = setTimeout(() => {
      // the fly is ours, not a pan: no "Search this area" when it lands (final check 12 Dec, a stray pill after
      // "Map of Capella" on a slow first open)
      suppressAreaUntilRef.current = Date.now() + 2600;
      setShowSearchArea(false);
      mapRef.current?.flyToBounds({ minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng });
    }, 450);
    return () => clearTimeout(t1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.bounds, params.t]);
  // First open: if StayOdds already has your location, start on the best-scoring hotel near you
  // (instead of a fixed default hotel). Never asks for permission here.
  const autoNearDone = useRef(false);
  React.useEffect(() => {
    if (autoNearDone.current || selectedMapHotelId || params.hotel || params.trip || params.near || params.bounds || !hotels.length) return;
    autoNearDone.current = true;
    void (async () => {
      const status = await getLocationStatus();
      if (status !== 'always' && status !== 'whenInUse') return;
      // The map has opened on the last place StayOdds saw you (or where you left it), so it stays still: only the dot, the
      // cards and the best stay near you are filled in. It moves once at most, when the phone's fresh position is far
      // from what the map opened on and you haven't moved the map yourself (Oliver, 27 Dec 2026: the location "is
      // jumping all over the place"; it opened, flew to the same place closer in, then flew again for the fresh fix).
      // staying somewhere (Around [hotel] is up): the map is about that hotel, so don't fly off or open the drawer
      const busy = () => Boolean(aroundRef.current || explicitAimRef.current);
      const fill = (here: { lat: number; lng: number }, wait: number) => {
        const best = findNearby(hotels, here, 1)[0];
        if (!best) return;
        setCarouselAnchor(here);
        setTimeout(() => {
          if (busy() || camRef.current.moved) return;
          setSelectedMapHotelId(best.hotel.id);
          scrollLatestRef.current(best.hotel.id);
        }, wait);
      };
      if (busy()) return;
      setShowUserLocation(true);
      const home = homeAreaNow();
      const saved = await getLastLocation();
      const openedOn = openCam ? null : home?.from === 'gps' ? saved : null;
      if (openedOn) fill(openedOn, 300);
      const here = (await getCurrentLocation()) ?? null;
      if (!here || busy() || openCam || camRef.current.moved) return;
      if (openedOn && distanceKm(openedOn, here) < 25) return;
      setViewportId('world');
      suppressAreaPrompt();
      mapRef.current?.flyToCoordinates?.(here.lat, here.lng, 8.5);
      fill(here, 900);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotels.length]);

  React.useEffect(() => {
    if (params.near) void handleNearMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.near, params.t]);

  // Android: Flights from the map as well (iPhone and iPad have it in the rail with the four squares); Insights where the side bar has Flights
  const planeButton = process.env.EXPO_OS === 'ios' ? null : (
    <Pressable hitSlop={8} style={styles.circleIconBtn} onPress={() => { lightImpact(); if (isSplitScreen) router.navigate(routes.insights() as never); else router.push('/flights' as never); }} accessibilityRole="button" accessibilityLabel={t(isSplitScreen ? 'Insights' : 'Flights')}>
      <Ionicons name={isSplitScreen ? 'stats-chart' : 'airplane'} size={16} color={panelInk} />
    </Pressable>
  );
  const nearMeButton = nativeMapAvailable ? (
    <Pressable hitSlop={8}
      style={styles.circleIconBtn}
      onPress={() => void handleNearMe()}
      accessibilityRole="button"
      accessibilityLabel={t('Show the top-scoring hotels near me')}
    >
      {locating ? <ActivityIndicator size="small" color={panelInk} /> : <Ionicons name="navigate" size={16} color={panelInk} />}
    </Pressable>
  ) : null;

  const handleFlyToRegion = useCallback(() => {
    lightImpact();
    suppressAreaPrompt();
    setAreaBounds(null);
    setShowSearchArea(false);
    mapRef.current?.flyToBounds(viewport);
  }, [suppressAreaPrompt, viewport]);

  const openWebMap = () => {
    const q = viewport.regionFilter ? `?region=${encodeURIComponent(viewport.regionFilter)}` : '';
    openExternalUrl(`https://stayodds.com/hotels/${q}`);
  };

  const handleSavePress = (h: Hotel) => {
    if (!isShortlisted(h.id)) {
      toggleShortlist(h.id);
    } else {
      lightImpact();
    }
    setShortlistTarget({ id: h.id, name: h.name });
  };

  if (loading && !hotels.length) {
    return (
      <View style={styles.center}>
        {mapFocused ? <StatusBar style={barStyle} /> : null}
        <ActivityIndicator size="large" color={Colors.uncharted} />
        <Text style={styles.loadingText}>{t('Plotting luxury stays worldwide…')}</Text>
      </View>
    );
  }

  const isIos = process.env.EXPO_OS === 'ios';
  const topOffset = Math.max(insets.top, 20) + (isIos ? 58 : 10);
  const rightControlsTop = Math.max(insets.top, 28) + (isIos ? 54 : 14);
  const leftInset = railInsets.left + 12;
  const rightInset = railInsets.right + 12;
  const railOnSide = insets.left > 40 || insets.right > 40;
  const mobileBottomOffset =
    process.env.EXPO_OS === 'ios'
      ? insets.bottom + (railOnSide ? 12 : 60)
      : androidBarSpace > 0
        ? androidBarSpace + 4
        : Math.max(insets.bottom, 12) + 8;

  // The list is rebuilt around the hotel you tapped (new anchor), so scroll once it has its new order
  React.useEffect(() => {
    if (!sheetVisible || !selectedHotel) return;
    const id = selectedHotel.id;
    const t = setTimeout(() => scrollCarouselToHotel(id), 60);
    return () => clearTimeout(t);
    // the card's width too: turning the phone changes it, and the old offset left a card half in (z-duo-01)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carouselHotels, selectedHotel, sheetVisible, scrollCarouselToHotel, winW, carouselW]);

  const carouselCardWidth = shortLandscape
    ? // the dock's carousel as measured (z-duo-01: a 336 pt card in a ~325 pt carousel sat off-centre, the next card
      // clipped and the one before peeking in)
      carouselW > 0
      ? Math.min(DOCK_W - 24, carouselW - 18)
      : DOCK_W - 24
    : // never wider than the sheet: the closed Duo's clock column leaves ~204 pt, and a 264 pt card stood out past the
      // sheet's edge, centred off to the right with its % and heart cut (final check 12 Dec, fin-duo-05)
      // the carousel's own measured width once known (the closed Duo's numbers left it 170 pt and squeezed the text)
      carouselW > 0
      ? Math.min(360, carouselW - 18)
      : Math.min(360, Math.max(Math.min(264, winW - leftInset - rightInset - 26), 180));
  const CAROUSEL_GAP = 10;

  const onCarouselSnap = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!cardsDragged.current) return;
    cardsDragged.current = false;
    const offset = e.nativeEvent.contentOffset.x;
    const idx = Math.max(
      0,
      Math.min(carouselHotels.length - 1, Math.round(offset / (carouselCardWidth + CAROUSEL_GAP)))
    );
    const snapped = carouselHotels[idx];
    if (snapped && snapped.id !== selectedHotel?.id) {
      handleSelectById(snapped.id, true, false);
    }
  };

  const renderAwardsPanel = () => (
    <View style={styles.awardsBox}>
      <View style={styles.awardsHeaderRow}>
        <Text style={styles.awardRowLabel}>{t('Awards (pick one or more)')}</Text>
        {awards.length > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => setAwards([])} hitSlop={8}>
            <Text style={styles.awardClearText}>{t('Clear')}</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
        {AWARD_SCOPES.includes(scope)
          ? AWARD_LISTS.filter((l) => l.id === scope).map((l) => (
              <Pressable accessibilityRole="button"
                key={l.id}
                onPress={() => setScope('all')}
                style={[styles.glassPill, styles.glassPillActive]}
              >
                <Text style={[styles.glassPillText, styles.glassPillTextActive]}>
                  {l.id === 'w50' ? "World's 50 Best" : l.id === 'tl100' ? "T+L World's Best 100" : l.id === 'laliste' ? 'LA LISTE Top 1000' : `MICHELIN ${l.short}`} ✕
                </Text>
              </Pressable>
            ))
          : null}

        {AWARD_FILTERS.map((f) => {
          const on = awards.includes(f.id);
          const cnt = scopeBase.filter((h) => f.test(h, dining)).length;
          if (!cnt && !on) return null;
          return (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => toggleAward(f.id)}
              style={[styles.glassPill, on && styles.glassPillTealActive]}
            >
              <Text style={[styles.glassPillText, on && styles.glassPillTextActive]}>
                {on ? '✓ ' : ''}
                {f.label} ({cnt})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {awards.length > 1 ? (
        <View style={styles.matchRow}>
          <Text style={styles.matchText}>{t('Show hotels with')}</Text>
          {(['all', 'any'] as const).map((m) => (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityState={{ selected: awardMatch === m }}
              onPress={() => setAwardMatch(m)}
              style={[styles.matchBtn, awardMatch === m && styles.matchBtnActive]}
            >
              <Text style={[styles.matchBtnText, awardMatch === m && styles.matchBtnTextActive]}>
                {m === 'all' ? 'all of these' : 'any of these'}
              </Text>
            </Pressable>
          ))}
          <Text style={styles.matchText}>
            · {awardMatched.length} hotel{awardMatched.length === 1 ? '' : 's'}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const renderFiltersBlock = () => (
    <View style={styles.filterBlock}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
        {activeTrip ? (
          <Pressable accessibilityRole="button"
            onPress={() => {
              lightImpact();
              setActiveTripId(null);
            }}
            style={[styles.glassPill, styles.glassPillActive]}
          >
            <View style={styles.inlineIconRow}>
              <Ionicons name="briefcase" size={12} color="#FFFFFF" />
              <Text style={[styles.glassPillText, styles.glassPillTextActive]}>
                Trip: {activeTrip.name} ({activeTrip.hotelIds.length}) ✕
              </Text>
            </View>
          </Pressable>
        ) : null}

        {(
          [
            ['all', `All (${fmtNum(hotels.length)})`],
            ['visited', 'Verified'],
            ['saved', `♥ ${shortlist.length}`],
          ] as const
        ).map(([k, lbl]) => {
          const active = !activeTrip && scope === k;
          return (
            <Pressable accessibilityRole="button"
              key={k}
              onPress={() => {
                lightImpact();
                setActiveTripId(null);
                setScope(k);
              }}
              style={[styles.glassPill, active && styles.glassPillActive]}
            >
              <Text style={[styles.glassPillText, active && styles.glassPillTextActive]}>{lbl}</Text>
            </Pressable>
          );
        })}

        <Pressable accessibilityRole="button"
          onPress={() => {
            lightImpact();
            setAwardsOpen((v) => !v);
          }}
          style={[styles.glassPill, (awardsOpen || awards.length > 0) && styles.glassPillTealActive]}
        >
          <View style={styles.inlineIconRow}>
            <Ionicons name="trophy-outline" size={12} color={awardsOpen || awards.length > 0 ? '#FFFFFF' : panelInk} />
            <Text style={[styles.glassPillText, (awardsOpen || awards.length > 0) && styles.glassPillTextActive]}>
              {t('Awards')}{awards.length ? ` (${awards.length})` : ''}
            </Text>
          </View>
        </Pressable>
      </ScrollView>

      {awardsOpen ? renderAwardsPanel() : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
        {REGION_VIEWPORTS.map((rv) => {
          const active = !activeTrip && rv.id === viewportId;
          return (
            <Pressable accessibilityRole="button"
              key={rv.id}
              onPress={() => {
                setActiveTripId(null);
                handleSelectRegion(rv);
              }}
              style={[styles.regionChip, active && styles.regionChipActive]}
            >
              <Text style={[styles.regionChipText, active && styles.regionChipTextActive]}>
                {t(rv.label)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderHotelCardItem = (hotel: Hotel, cardWidth?: number) => {
    const o = oddsCache.get(hotel.id) || computeStayOdds(hotel);
    const saved = isShortlisted(hotel.id);
    const isOurs = isVisitedProperty(hotel);
    const isActive = selectedHotel?.id === hotel.id;
    // in the narrow iPad side panel the buttons wrap onto two rows and fill them; carousel cards stay on one row
    const bigText = PixelRatio.getFontScale() > 1.15;
    const grow = cardWidth && !bigText ? null : { flexGrow: 1 };

    return (
      <View
        style={[
          styles.selectedCard,
          cardTheme.card,
          cardWidth ? { width: cardWidth } : null,
          isActive && styles.selectedCardActive,
        ]}
      >
        <Pressable accessibilityRole="button"
          style={styles.selectedTop}
          onPress={() => handleSelectById(hotel.id, true, false)}
          accessibilityLabel={`Fly to ${hotel.name}`}
        >
          <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={[styles.selectedThumb, cardTheme.thumb]} contentFit="cover" cachePolicy="memory-disk" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.bedBadgeRow}>
              <View
                style={[
                  styles.bedMiniIcon,
                  { backgroundColor: saved ? '#E11D48' : '#E8501A' },
                ]}
              >
                <Ionicons name="bed" size={11} color="#FFFFFF" />
              </View>
              <Text
                style={[styles.selectedTier, { color: darkUi ? (isOurs ? '#FF8A5B' : '#F2A27E') : '#B45309' }]}
                numberOfLines={2}
              >
                {o.tierLabel}
              </Text>
            </View>

            <Text style={[styles.selectedTitle, cardTheme.title]}>
              {hotel.name}
            </Text>
            <Text style={[styles.selectedLoc, cardTheme.loc]} numberOfLines={2}>
              {[hotel.location, hotel.country].filter(Boolean).join(", ")}
            </Text>
            {dp.dates && hotel.id in dp.prices ? (
              <Text style={[styles.selectedLoc, cardTheme.loc, { fontWeight: '700', marginTop: 3 }]} numberOfLines={1}>
                {dp.prices[hotel.id]
                  ? `${shortMoney(dp.prices[hotel.id]!.perNight, dp.currency)} ${t('a night')} · ${t('{0} total', { 0: shortMoney(dp.prices[hotel.id]!.total, dp.currency) })}`
                  : t('No rooms {0}', { 0: datesShort(dp.dates) })}
              </Text>
            ) : null}
          </View>

          <View style={styles.oddsRing}>
            <Text style={styles.oddsRingNum}>
              {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
            </Text>
            <Text style={styles.oddsRingLbl}>STAYODDS</Text>
          </View>
        </Pressable>

        {/* bigger text (Oliver 21 Dec, his mum's Pixel): Android shrank "Full Breakdown" to an unreadable sliver to fit one
            row, so at large text sizes it takes its own full-width row and the other buttons sit under it */}
        <View style={[styles.actionRow, cardWidth && !bigText ? { flexWrap: 'nowrap' } : null]}>
          <PressableBounce scaleTo={0.95} wrapStyle={bigText ? { width: '100%' } : cardWidth ? { flex: 1 } : { flexGrow: 1, minWidth: 160 }} accessibilityRole="button"
            style={[styles.primaryBtn, bigText ? { width: '100%' } : cardWidth ? { flex: 1 } : { flexGrow: 1, minWidth: 160, alignItems: 'center', justifyContent: 'center' }]}
            onPress={() => {
              lightImpact();
              router.push({ pathname: '/hotel/[id]', params: { id: hotel.id } });
            }}
          >
            <Text style={styles.primaryBtnText} numberOfLines={1} adjustsFontSizeToFit={Boolean(cardWidth) && !bigText} minimumFontScale={0.88}>
              {t('Full Breakdown →')}
            </Text>
          </PressableBounce>

          <PressableBounce scaleTo={0.94} wrapStyle={grow} accessibilityRole="button"
            style={[styles.secondaryBtn, cardTheme.btn, grow]}
            accessibilityLabel={
              t(process.env.EXPO_OS === 'ios' ? 'Open in Apple Maps' : 'Open in Google Maps')
            }
            onPress={() => openInMaps(hotel)}
          >
            <Ionicons name="navigate-outline" size={14} color={cardTheme.icon} />
            <Text style={[styles.secondaryBtnText, cardTheme.btnText]}>{t('Maps')}</Text>
          </PressableBounce>

          <PressableBounce scaleTo={0.94} wrapStyle={grow} accessibilityRole="button"
            style={[styles.secondaryBtn, cardTheme.btn, grow]}
            onPress={() => {
              lightImpact();
              pushToCompare(hotel.id);
              visitFullPage('compare');
              router.push('/compare');
            }}
          >
            <Ionicons name="git-compare-outline" size={14} color={cardTheme.icon} />
            <Text style={[styles.secondaryBtnText, cardTheme.btnText]}>VS</Text>
          </PressableBounce>

          <PressableBounce scaleTo={0.94} wrapStyle={grow} accessibilityRole="button"
            style={[styles.secondaryBtn, cardTheme.btn, grow, saved && styles.savedBtnActive, saved && cardTheme.saved]}
            onPress={() => handleSavePress(hotel)}
            accessibilityLabel={t(saved ? 'Manage saved trips' : 'Save hotel')}
          >
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={15}
              color={saved ? '#E11D48' : cardTheme.icon}
            />
          </PressableBounce>
        </View>
      </View>
    );
  };

  const renderSelectedCard = () => {
    if (!selectedHotel || !selectedOdds) {
      return (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>
            {scope === 'saved'
              ? 'No saved hotels in this region yet'
              : 'No hotels matched this map filter'}
          </Text>
          <Text style={styles.emptySub}>
            Switch to World or All to see all {fmtNum(hotels.length)} plotted luxury properties.
          </Text>
        </View>
      );
    }
    return renderHotelCardItem(selectedHotel);
  };

  const renderSyncedCarousel = () => {
    if (!carouselHotels.length) return renderSelectedCard();
    return (
      <FlatList
        ref={carouselRef}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 0 && w !== carouselW) setCarouselW(w);
        }}
        data={carouselHotels}
        keyExtractor={(item) => item.id}
        horizontal
        style={{ flexGrow: 0 }}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={carouselCardWidth + CAROUSEL_GAP}
        snapToAlignment="start"
        contentContainerStyle={{ gap: CAROUSEL_GAP, paddingRight: 16, alignItems: 'flex-start' }}
        onScrollBeginDrag={() => {
          cardsDragged.current = true;
        }}
        onMomentumScrollEnd={onCarouselSnap}
        initialScrollIndex={Math.max(0, selectedHotel ? carouselHotels.findIndex((h) => h.id === selectedHotel.id) : 0)}
        getItemLayout={(_, index) => ({
          length: carouselCardWidth + CAROUSEL_GAP,
          offset: (carouselCardWidth + CAROUSEL_GAP) * index,
          index,
        })}
        renderItem={({ item }) => renderHotelCardItem(item, carouselCardWidth)}
        extraData={dp}
      />
    );
  };

  // zoomed in by hand (QA 12 Dec: "World · 4,196 stays" over Bangkok, world hotels listed over Bali): the stays the map
  // shows, best first; the header names the map area and counts them
  // From the first render too (QA 12 Dec: the Duo opened over Khao Yai listing world hotels): the camera the map opens
  // with counts, as does a programmatic fly (Around a hotel), as long as it's zoomed in past a whole continent.
  // only the open part of the map counts as "in view": the stays panel (left) and the Around panel (right) cover the
  // rest (QA 12 Dec, retest: the card showed TA'AKTANA behind the panel while the list began with Mt Mulligan)
  // the Around side panel: on a phone on its side at most about half the width, so the top bar keeps its buttons
  // beside it (final check 12 Dec, z-duo-01: the panel ran over the bar's globe and filter buttons)
  // opening or folding a panel moves the map for it: that refit is ours, not a pan, so no "Search this area"
  useEffect(() => {
    suppressAreaPrompt();
    setShowSearchArea(false);
  }, [Boolean(around), aroundOpen, sheetVisible, suppressAreaPrompt]);
  const AROUND_W = shortLandscape ? Math.min(340, Math.round((winW - leftInset - rightInset - 12) * 0.5)) : 340;
  const sideL = isSplitScreen && sheetVisible ? leftInset + 344 + 12 : shortLandscape && sheetVisible ? leftInset + DOCK_W + 12 : 0;
  const sideR = Boolean(around) && (isSplitScreen || shortLandscape) && (aroundOpen ?? aroundAutoOpen) ? rightInset + AROUND_W + 12 : 0;
  const fullBounds = pendingAreaBounds ? null : boundsOfCamera(lastMapCamera);
  const viewBounds =
    pendingAreaBounds ??
    (fullBounds && (sideL || sideR) && fullBounds.maxLng > fullBounds.minLng
      ? {
          ...fullBounds,
          minLng: fullBounds.minLng + ((fullBounds.maxLng - fullBounds.minLng) * sideL) / winW,
          maxLng: fullBounds.maxLng - ((fullBounds.maxLng - fullBounds.minLng) * sideR) / winW,
        }
      : fullBounds);
  const inViewHotels =
    viewBounds && !areaBounds && (showSearchArea || (viewportId === 'world' && viewBounds.maxLat - viewBounds.minLat < 25))
      ? visibleHotels
          .filter((h) => h.lat >= viewBounds.minLat && h.lat <= viewBounds.maxLat && h.lng >= viewBounds.minLng && h.lng <= viewBounds.maxLng)
          .sort((a, b) => (scoreFor(b) ?? 0) - (scoreFor(a) ?? 0))
      : null;
  // zoomed out to the globe (QA 12 Dec, final: the iPad listed Koh Samui and Abu Dhabi over the Pacific): the list
  // keeps to the side of the Earth you can see, best first
  const globeList = useMemo(() => {
    const cam = lastMapCamera;
    if (inViewHotels || areaBounds || !cam || typeof cam.latitude !== 'number' || typeof cam.longitude !== 'number') return null;
    const r = Math.PI / 180;
    const lat0 = cam.latitude * r;
    // the middle of the open part is east or west of the camera's: on the globe that is a turn of the Earth
    const R = (1.1 * Math.max(320, winW) * Math.pow(2, cam.zoom ?? 1)) / (2 * Math.PI);
    const lng0 = cam.longitude + Math.asin(Math.max(-1, Math.min(1, (sideL - sideR) / 2 / R))) / r;
    // how far round the globe you see: most of the hemisphere zoomed right out, less as it zooms in
    // (55 degrees zoomed right out: the globe's rim, where pins crowd and the side sheet sits, is left out)
    const reach = Math.cos(Math.min(55, 80 / Math.pow(2, Math.max(0, (cam.zoom ?? 1) - 2))) * r);
    return visibleHotels
      .filter((h) => Math.sin(lat0) * Math.sin(h.lat * r) + Math.cos(lat0) * Math.cos(h.lat * r) * Math.cos((h.lng - lng0) * r) > reach)
      .sort((a, b) => (scoreFor(b) ?? 0) - (scoreFor(a) ?? 0));
  }, [inViewHotels, areaBounds, lastMapCamera, visibleHotels, scoreFor, sideL, sideR, winW, winH]);
  // the hotel the map was opened for ("Map of Capella Bangkok") heads the list while it is the card (final check 12 Dec,
  // fin-ipad-02: the list began with Siri Sala and Capella wasn't in the first rows)
  const leadFirst = (list: Hotel[]) => {
    if (!leadId || selectedHotel?.id !== leadId) return list;
    const i = list.findIndex((h) => h.id === leadId);
    return i <= 0 ? list : [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
  };
  const renderStaysList = (maxHeight?: number) => (
    <ScrollView
      style={maxHeight ? { maxHeight } : { flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.staysListContent}
    >
      {leadFirst(inViewHotels ?? globeList ?? visibleHotels).length === 0 ? (
        // zoomed into a patch with no hotels the panel was a big empty black box (Oliver's Fold video, 21 Dec)
        <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16, gap: 8 }}>
          <Ionicons name="bed-outline" size={26} color={panelSoft} />
          <Text style={{ color: panelInk, fontSize: 15, fontWeight: '700', textAlign: 'center' }}>No StayOdds hotels just here</Text>
          <Text style={{ color: panelSoft, fontSize: 13, textAlign: 'center', lineHeight: 18 }}>
            Zoom out or pick World above to see the nearest ones.
          </Text>
        </View>
      ) : null}
      {leadFirst(inViewHotels ?? globeList ?? visibleHotels).slice(0, 60).map((hotel) => {
        const active = selectedHotel?.id === hotel.id;
        const saved = shortlistSet.has(hotel.id);
        const isOurs = isVisitedProperty(hotel);
        const pct = scoreFor(hotel);
        const iconBg = saved ? '#E11D48' : isOurs ? '#EA580C' : '#9A3412';

        return (
          <PressableBounce scaleTo={0.97} accessibilityRole="button"
            key={hotel.id}
            onPress={() => {
              setCarouselAnchor({ lat: hotel.lat, lng: hotel.lng });
              handleSelectById(hotel.id, true);
              if (!isSplitScreen && !isTabletop) setSheetExpanded(false);
            }}
            style={[styles.stayRow, active && styles.stayRowActive]}
          >
            <View style={[styles.stayRowIcon, { backgroundColor: iconBg }]}>
              <Text style={styles.stayRowPct}>{pct != null ? `${pct}%` : '★'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stayRowTitle} numberOfLines={2}>
                {hotel.name}
              </Text>
              <Text style={styles.stayRowSub} numberOfLines={2}>
                {[hotel.location, hotel.country].filter(Boolean).join(", ")}
                {hotel.brand ? ` • ${hotel.brand}` : ''}
              </Text>
              {dp.dates && dp.prices[hotel.id] ? (
                <Text style={[styles.stayRowSub, { fontWeight: '800', color: '#E8501A' }]} numberOfLines={1}>
                  {`${shortMoney(dp.prices[hotel.id]!.perNight, dp.currency)} ${t('a night')}`}
                </Text>
              ) : null}
            </View>
            <Ionicons
              name="navigate-outline"
              size={15}
              color={active ? panelOrange : panelFaint}
            />
          </PressableBounce>
        );
      })}
    </ScrollView>
  );

  // The part of the map our own panels cover, so "Map of Bali", hotel taps and trip fits land in the open part
  // (Oliver, 6 Dec 2026: Bali sat under the side panel). iPad / open Duo: the side panel on the left;
  // phones: the stays sheet at the bottom (or the left dock in landscape); always the top bar and the right rail.
  const inView = inViewHotels ? inViewHotels.length : null;
  const headLabel = inView !== null ? t('This map area') : t(viewport.label);
  const headCount = inView ?? countOf(visibleHotels.length);
  const aroundSide = isSplitScreen || shortLandscape;
  const aroundIsOpen = Boolean(around) && (aroundOpen ?? (aroundSide && aroundAutoOpen));
  // the folded "Around Moxy Tromsø" pill only while that hotel is on (or just off) the map you're looking at
  // (Oliver 17 Dec 2026: it showed over Rovaniemi because Tromsø was his next trip)
  const nearView = (pt: { lat?: number; lng?: number } | null | undefined) => {
    const vb = pendingAreaBounds ?? fullBounds ?? boundsOfCamera(lastMapCamera) ?? areaBounds;
    if (!pt || !vb) return true;
    const { lat, lng } = pt;
    if (typeof lat !== 'number' || typeof lng !== 'number') return true;
    const padLat = Math.max(0.3, (vb.maxLat - vb.minLat) * 0.25);
    const padLng = Math.max(0.3, (vb.maxLng - vb.minLng) * 0.25);
    const inLng = vb.maxLng >= vb.minLng
      ? lng >= vb.minLng - padLng && lng <= vb.maxLng + padLng
      : lng >= vb.minLng - padLng || lng <= vb.maxLng + padLng;
    return lat >= vb.minLat - padLat && lat <= vb.maxLat + padLat && inLng;
  };
  // (or, out on a tour, while where you are is in view)
  const aroundNear = !around ? true : nearView(around.stay) || (meAway ? nearView(meAway) : false);
  // phones with the Around sheet up: the map is about that hotel, and the "Search this area" pill took most of the strip
  // of map left above the sheet (final check 12 Dec, closed Duo: Capella fitted under the sheet, only place pins above)
  const searchPillOn = showSearchArea && !(aroundIsOpen && !aroundSide);

  // The card and the map always agree (QA 12 Dec, final: the TA'AKTANA card over a map of Bangkok, the Moxy card
  // behind Around Capella). With Around open the card is the Around hotel; otherwise, once the map has been still
  // for a moment with the picked hotel out of sight, the best stay you can see becomes the card (no fly).
  useEffect(() => {
    if (!aroundIsOpen || !around) return;
    if (selectedMapHotelId !== around.stay.id) {
      setSelectedMapHotelId(around.stay.id);
      scrollCarouselToHotel(around.stay.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aroundIsOpen, around?.stay.id]);
  const shownList = inViewHotels ?? globeList;
  // when the pick last changed: a hotel just picked from the list or a pin is still being flown to, so it keeps its card
  const pickedAtRef = useRef(0);
  useEffect(() => {
    pickedAtRef.current = Date.now();
  }, [selectedId]);
  useEffect(() => {
    if (aroundIsOpen || activeTripSet || !shownList || !shownList.length) return;
    if (shownList.some((h) => h.id === selectedId)) return;
    // the hotel the map was just opened for keeps its card while the map flies there (a cold start can take seconds;
    // final check 12 Dec, iPhone: the card ran past a UK hotel to Siri Sala before the map reached Capella)
    if (leadId && selectedId === leadId && Date.now() - pickedAtRef.current < 6000) return;
    // still anywhere on screen (a pin, a plate or inside a count bubble) keeps its card (QA 12 Dec, final: zooming out
    // swapped Capella for Kempinski while Capella sat in a "2" bubble): the map's own scale, 360 deg across its width
    const cam = lastMapCamera;
    const sel = hotels.find((h) => h.id === selectedId);
    if (sel && cam && typeof cam.latitude === 'number' && typeof cam.longitude === 'number' && (cam.zoom ?? 0) >= 5) {
      const world = Math.max(320, winW) * Math.pow(2, cam.zoom);
      let ddx = mx(sel.lng) - mx(cam.longitude);
      if (ddx > 0.5) ddx -= 1;
      if (ddx < -0.5) ddx += 1;
      const x = winW / 2 + ddx * world;
      const y = winH / 2 + (my(sel.lat) - my(cam.latitude)) * world;
      // the camera's centre can sit up to a third of the screen above the view's middle (the sheet's inset)
      if (x > 0 && x < winW && y > -winH / 3 && y < winH) return;
    }
    // as soon as the map comes to rest (QA 12 Dec, final: the old hotel's card stayed 1 to 2 s after a move); only a
    // fresh pick waits for its fly to land
    // nothing picked yet (the map opened zoomed out): the list's first stay at once, no stand-in card first
    // (or once the opening turn of the globe has landed, so the card isn't from the side it turned away from)
    const wait = !selectedId
      ? Math.max(0, openAimAtRef.current + 1300 - Date.now())
      : Math.max(0, 1500 - (Date.now() - pickedAtRef.current));
    const timer = setTimeout(() => {
      setSelectedMapHotelId(shownList[0].id);
      scrollCarouselToHotel(shownList[0].id);
    }, wait);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownList, selectedId, aroundIsOpen, activeTripSet, leadId]);
  // the folded "Around [hotel]" pill (phones), worked out rather than measured: a measured top lagged behind the sheet
  // and Apple's Maps mark ended up under the pill (QA 12 Dec, retest)
  const aroundPillBottom = (sheetVisible ? Math.max(sheetCover, mobileBottomOffset + 48) : mobileBottomOffset + 52) + 8;
  const aroundPillTop: number | null = aroundSide ? null : winH - aroundPillBottom - aroundPillH;
  const coverInsets = {
    // iPad / open Duo with the side sheet folded: the "This map area" pill stands top left (QA 12 Dec, final)
    // phones: the "Search this area" pill under the header covers the map too, so fits land below it
    // and below the "Prices for your dates" row, which stands under the header on every map (Oliver 17 Dec, Duo:
    // "Map of Rovaniemi" put the Rovaniemi hotels right behind that row, so none of them showed)
    top: Math.max(
      topOffset + (isSplitScreen ? (sheetVisible ? 0 : 44) : searchPillOn ? 104 : 56),
      priceRect && !activeTripSet && !aroundIsOpen ? priceRect.y + priceRect.h + 6 : 0
    ),
    right: rightInset + (aroundIsOpen && aroundSide ? AROUND_W + 12 : 0),
    // phones: the folded "Around [hotel]" pill above the sheet counts too, so pins and fits stay clear of it
    bottom: isSplitScreen || shortLandscape
      ? Math.max(insets.bottom, 14) + 8
      : aroundIsOpen
        ? Math.max(aroundCoverH, 0)
        : Math.max(
            sheetVisible ? Math.max(sheetCover, 0) : Math.max(insets.bottom, 14) + 60,
            around && aroundPillTop != null ? winH - aroundPillTop : 0
          ),
    left: isSplitScreen ? (sheetVisible ? leftInset + 344 + 12 : leftInset) : shortLandscape && sheetVisible ? leftInset + DOCK_W + 12 : leftInset,
  };

  // N39: Apple's Maps logo and Legal link (which must stay on show) sit just above the lowest of our own controls on
  // the left: the stays sheet, the folded "Around [hotel]" pill above it, or the open Around sheet. MapKit adds the
  // inset to the screen's own safe area, which on iPhone includes the tab bar (QA 12 Dec, shot 22: with the window's
  // numbers Legal floated ~50 pt above the sheet, out over the map, beside the Around pill).
  // (a phone on its side keeps the mark in its bottom corner, the dock ending above it as on the iPad: an inset
  // the height of the dock moved the whole map up each time it opened or closed; final check 12 Dec, z-duo-01)
  const phoneSheets = !isSplitScreen && !isTabletop && !shortLandscape;
  const aroundPillShown = Boolean(around) && aroundNear && !aroundIsOpen && !aroundSide;
  const legalTop = !phoneSheets
    ? null
    : Math.min(
        aroundIsOpen && !aroundSide && aroundCoverH > 0 ? winH - aroundCoverH : winH,
        !aroundIsOpen && sheetCover > 0 ? winH - sheetCover : winH,
        aroundPillShown && aroundPillTop != null ? aroundPillTop : winH
      );
  const mkBottom = mkSafe?.bottom ?? insets.bottom;
  const legalInset = legalTop == null || legalTop >= winH ? null : Math.max(0, Math.round(winH - legalTop - mkBottom + 2));
  useEffect(() => {
    // side panels (iPad, open Duo): the mark goes back to the bottom corner (QA 12 Dec, final: the open Duo kept the
    // folded phone's inset and showed it mid-screen)
    const v = legalInset ?? 0;
    mapInsetRef.current = v;
    setMapBottomInset(v);
  }, [legalInset]);

  const mapCanvas = (
    <View style={StyleSheet.absoluteFill}>
      {nativeMapAvailable && !lastMapCamera && homeCam === undefined && !params.bounds && !params.hotel && !params.near ? null : nativeMapAvailable ? (
        <NativeHotelMap
          ref={mapRef}
          hotels={visibleHotels}
          selectedId={selectedHotel?.id ?? null}
          onSelect={(id) => {
            const tapped = hotels.find((h) => h.id === id);
            if (tapped) setCarouselAnchor({ lat: tapped.lat, lng: tapped.lng });
            handleSelectById(id, true, true);
          }}
          colorFor={colorFor}
          scoreFor={scoreFor}
          priceFor={priceFor}
          bounds={viewport}
          initialCamera={lastMapCamera ?? (homeCam ? { latitude: homeCam.latitude, longitude: homeCam.longitude, zoom: homeCam.zoom } : null)}
          onCameraMove={handleCameraMove}
          mapStyle={mapStyle}
          pinKind={pinKind}
          showUserLocation={showUserLocation}
          coverInsets={coverInsets}
          // N132: the stays panel runs down the whole left (iPad, open Duo): MapKit centres right of it and keeps
          // Apple's logo + Legal in the corner beside it; none on phones (a sheet) or a phone on its side
          leadingInset={isSplitScreen && sheetVisible && winH >= 520 ? sideL : 0}
          places={aroundIsOpen ? aroundPlaces : undefined}
          onPlacePress={handleAroundPlacePress}
          focusId={aroundIsOpen && around ? around.stay.id : null}
          avoidRects={
            filtersOpen || awardsOpen
              ? undefined
              : [...(searchPillOn && searchRect ? [searchRect] : []), ...(priceRect && !activeTripSet && !aroundIsOpen ? [priceRect] : [])]
          }
        />
      ) : (
        <DotMap
          hotels={visibleHotels}
          selectedId={selectedHotel?.id ?? null}
          onSelect={(id) => {
            const tapped = hotels.find((h) => h.id === id);
            if (tapped) setCarouselAnchor({ lat: tapped.lat, lng: tapped.lng });
            handleSelectById(id, false, true);
          }}
          colorFor={colorFor}
          bounds={viewport}
        />
      )}
    </View>
  );

  const priceChip = (label: string, onPress: () => void, opts?: { icon?: React.ComponentProps<typeof Ionicons>['name']; strong?: boolean; a11y?: string }) => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={opts?.a11y ?? label}>
      <GlassSurface
        style={styles.reopenPillGlass}
        fallbackBackground={opts?.strong ? 'rgba(27, 26, 23, 0.94)' : 'rgba(255, 250, 245, 0.94)'}
        fallbackBorderColor={opts?.strong ? 'rgba(255, 255, 255, 0.25)' : 'rgba(232, 80, 26, 0.35)'}
        tintColor={opts?.strong ? 'rgba(27, 26, 23, 0.86)' : 'rgba(255, 250, 245, 0.86)'}
        colorScheme={opts?.strong ? 'dark' : 'light'}
        interactive
      >
        {opts?.icon ? <Ionicons name={opts.icon} size={14} color={opts?.strong ? '#FFFFFF' : '#E8501A'} /> : null}
        <Text numberOfLines={1} style={[styles.reopenPillText, { color: opts?.strong ? '#FFFFFF' : '#1B1A17', flexShrink: 0 }]}>{label}</Text>
      </GlassSurface>
    </Pressable>
  );
  const datesLabel = datesShort(dp.dates);
  const anyPriced = Object.keys(dp.prices).length > 0;
  const besideAroundPill = Boolean(around) && aroundSide && !aroundIsOpen && !shortLandscape;
  const datePriceRow = activeTripSet || aroundIsOpen ? null : (
    <View
      ref={priceRowRef}
      onLayout={() =>
        priceRowRef.current?.measureInWindow((x, y, w, h) => {
          if (w > 0 && h > 0) setPriceRect({ x, y, w, h });
        })
      }
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
        marginTop: searchPillOn || areaBounds ? 8 : besideAroundPill ? 56 : 0,
        paddingHorizontal: 12,
        // the column keeps clear of the folded Around pill, but this row sits below that pill, so it may use the
        // width under it too: on the open Duo the dates squeezed into a narrow column and broke over two lines
        // (Oliver 17 Dec, press shots)
        marginRight: besideAroundPill ? -(AROUND_W + 12) : 0,
      }}
    >
      {!anyPriced ? (
        dp.loading ? (
          priceChip(t('Checking prices…'), () => undefined, { icon: 'hourglass-outline' })
        ) : dp.dates ? (
          <>
            {priceChip(t('Prices for {0}', { 0: datesLabel }), priceHere, { icon: 'pricetag', strong: true })}
            {priceChip(t('Dates'), () => setPricePickerOpen(true), { icon: 'calendar-outline', a11y: t('Change dates') })}
          </>
        ) : (
          priceChip(t('Prices for your dates'), () => setPricePickerOpen(true), { icon: 'pricetag', strong: true })
        )
      ) : (
        <>
          {priceChip(
            dp.loading
              ? t('Checking prices…')
              : pricedHere.length
                ? t('{0} · {1} of {2} free', { 0: datesLabel, 1: withRoomsHere, 2: pricedHere.length })
                : datesLabel,
            () => setPricePickerOpen(true),
            { icon: 'calendar-outline', a11y: t('Change dates') }
          )}
          {steps.length
            ? priceChip(
                dp.maxPerNight == null ? t('Any price') : t('Under {0}', { 0: shortMoney(dp.maxPerNight, dp.currency) }),
                () => {
                  lightImpact();
                  const order: (number | null)[] = [null, ...steps];
                  const i = order.indexOf(dp.maxPerNight);
                  setMaxPerNight(order[(i + 1) % order.length]);
                },
                { icon: 'funnel-outline', strong: dp.maxPerNight != null, a11y: t('Price a night, tap to change') }
              )
            : null}
          {unpricedHere > 0 && !dp.loading
            ? priceChip(t('Price {0} more here', { 0: Math.min(unpricedHere, PRICE_LIMIT) }), priceHere, { icon: 'refresh' })
            : null}
          {priceChip('', () => {
            lightImpact();
            clearDatePrices();
          }, { icon: 'close', a11y: t('Hide prices') })}
        </>
      )}
      {dp.busy ? <Text style={{ width: '100%', textAlign: 'center', color: '#FFFFFF', fontSize: 12.5, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 }}>{t('Live prices are busy right now. Try again later.')}</Text> : null}
      <DateRangePicker
        visible={pricePickerOpen}
        checkin={dp.dates?.checkin}
        checkout={dp.dates?.checkout}
        onClose={() => setPricePickerOpen(false)}
        onDone={(ci, co) => {
          setPricePickerOpen(false);
          const d = { checkin: ci, checkout: co, adults: dp.dates?.adults ?? 2 };
          setPriceDates(d);
          priceHotels(onScreenPriceable, d);
        }}
      />
    </View>
  );

  const searchAreaPill =
    // hidden while the filter panel is open: it sat on the Verified and Awards chips (QA 12 Dec, final)
    !filtersOpen && !awardsOpen ? (
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: isTabletop
            ? Math.max(insets.top, 12) + 8
            : isSplitScreen
              ? // the folded drawer's pill sits top left: go below it rather than over it
                topOffset + (sheetVisible ? 0 : 52)
              : topOffset + 62,
          // centred in the open map, never over the side sheet (QA 12 Dec, final: it sat on the sheet's Hide button)
          left: isSplitScreen && sheetVisible ? leftInset + 344 + 12 : shortLandscape && sheetVisible ? leftInset + DOCK_W + 12 : 0,
          // and clear of the Around panel or its folded pill, both top right beside the map (a phone on its side has
          // no room beside both: there the pill goes under the folded Around pill, right of the stays dock;
          // final check 12 Dec, z-duo-01: it sat on the dock)
          right: around && aroundSide && !(shortLandscape && !aroundIsOpen) ? rightInset + AROUND_W + 12 : shortLandscape ? rightInset : 0,
          alignItems: 'center',
          zIndex: 28,
        }}
      >
        {searchPillOn ? (
          <Pressable
            ref={searchPillRef}
            onLayout={() =>
              searchPillRef.current?.measureInWindow((x, y, w, h) => {
                if (w > 0 && h > 0) setSearchRect({ x, y, w, h });
              })
            }
            onPress={handleApplySearchArea}
            accessibilityRole="button"
            accessibilityLabel={t('Search this area')}
          >
            <GlassSurface
              style={styles.reopenPillGlass}
              fallbackBackground="rgba(255, 250, 245, 0.94)"
              fallbackBorderColor="rgba(232, 80, 26, 0.35)"
              tintColor="rgba(255, 250, 245, 0.86)"
              colorScheme="light"
              interactive
            >
              <Ionicons name="search" size={14} color="#E8501A" />
              <Text style={[styles.reopenPillText, { color: '#1B1A17' }]}>{t('Search this area')}</Text>
            </GlassSurface>
          </Pressable>
        ) : areaBounds ? (
          <Pressable onPress={handleClearSearchArea} accessibilityRole="button" accessibilityLabel={t('Clear area filter')}>
            <GlassSurface
              style={styles.reopenPillGlass}
              fallbackBackground="rgba(232, 80, 26, 0.94)"
              fallbackBorderColor="rgba(255, 255, 255, 0.45)"
              tintColor="rgba(232, 80, 26, 0.85)"
              colorScheme="dark"
              interactive
            >
              <Ionicons name="locate" size={14} color="#FFFFFF" />
              <Text style={[styles.reopenPillText, { color: '#FFFFFF' }]}>
                {fmtNum(countOf(visibleHotels.length))} in this area
              </Text>
              <Ionicons name="close-circle" size={15} color="rgba(255,255,255,0.9)" />
            </GlassSurface>
          </Pressable>
        ) : null}
        {datePriceRow}
      </View>
    ) : null;

  const rightControls = null;

  const shortlistModalNode = (
    <ShortlistModal
      visible={Boolean(shortlistTarget)}
      hotelId={shortlistTarget?.id ?? null}
      hotelName={shortlistTarget?.name}
      onClose={() => setShortlistTarget(null)}
    />
  );

  // Tabletop / Half-Folded Horizontal Pose:
  // Top Half = Interactive 3D Globe/Map; Middle = 40pt empty fold division band; Bottom Half = Synced Carousel & Controls
  if (isTabletop && !mapGlanceOff) {
    return (
      <View style={styles.screen}>
        {mapFocused ? <StatusBar style={barStyle} /> : null}
        {mapCanvas}
        <Pressable
          onPress={() => {
            lightImpact();
            setMapGlanceOff(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('Show hotel details')}
          style={{ position: 'absolute', bottom: Math.max(insets.bottom, 12) + 10, right: rightInset + 14 }}
        >
          <GlassSurface
            style={[styles.tabletopPill, { position: 'relative', top: 0, left: 0 }]}
            {...panelGlass}
          >
            <Ionicons name="bed" size={13} color="#EA580C" />
            <Text style={styles.reopenPillText}>{fmtNum(countOf(visibleHotels.length))} stays</Text>
            <Ionicons name="chevron-up" size={13} color={panelInk} />
          </GlassSurface>
        </Pressable>
      </View>
    );
  }
  if (isTabletop) {
    return (
      <View style={styles.screen}>
        {mapFocused ? <StatusBar style={barStyle} /> : null}
        <View style={styles.tabletopTop}>
          {mapCanvas}
          {rightControls}
          {searchAreaPill}
          <GlassSurface
            style={[styles.tabletopPill, { top: Math.max(insets.top, 12) + 8, left: leftInset }]}
            {...panelGlass}
          >
            <Ionicons name="bed" size={13} color="#EA580C" />
            <Text style={styles.reopenPillText}>
              {areaBounds ? 'In this area' : t(viewport.label)} · {fmtNum(countOf(visibleHotels.length))} stays
            </Text>
          </GlassSurface>
        </View>

        {/* 40pt Fold-Division Band — zero interactive controls overlap the hinge */}
        <View style={styles.foldBand}>
          <View style={styles.foldBandLine} />
        </View>

        <View
          style={[
            styles.tabletopBottom,
            {
              paddingLeft: leftInset,
              paddingRight: rightInset,
              paddingBottom: Math.max(insets.bottom, 12) + 6,
            },
          ]}
        >
          {renderFiltersBlock()}
          {renderSyncedCarousel()}

          {/* Fill the lower half-folded canvas with Selected Hotel Quick Verdict + Top in View */}
          {(() => {
            const active = selectedHotel || carouselHotels[0];
            if (!active) return null;
            const ao = computeStayOdds(active);
            const quickList = carouselHotels.filter((h) => h.id !== active.id).slice(0, 3);
            return (
              <View style={{ marginTop: 10, gap: 8, flex: 1 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: panelTile,
                    borderWidth: 1,
                    borderColor: panelLine,
                    borderRadius: 14,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: panelOrange, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>
                      {ao.scoreTrackLabel.toUpperCase()} · {active.brand || active.country}
                    </Text>
                    <Text style={{ color: panelInk, fontSize: 12.5, fontWeight: '700', marginTop: 2 }} numberOfLines={2}>
                      {active.standout || active.verdict || `${active.location}, ${active.country}`}
                    </Text>
                  </View>
                  <PressableBounce scaleTo={0.94} accessibilityRole="button"
                    onPress={() => {
                      lightImpact();
                      router.push({ pathname: '/hotel/[id]', params: { id: active.id } } as never);
                    }}
                    style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>{t('Details')} →</Text>
                  </PressableBounce>
                </View>

                {quickList.length ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: panelSoft, fontSize: 11, fontWeight: '800', letterSpacing: 0.7 }}>
                      {t('MORE TOP STAYS IN VIEW')}
                    </Text>
                    {quickList.map((h) => {
                      const ho = computeStayOdds(h);
                      return (
                        <Pressable accessibilityRole="button"
                          key={h.id}
                          onPress={() => {
                            lightImpact();
                            router.push({ pathname: '/hotel/[id]', params: { id: h.id } } as never);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            backgroundColor: panelTile,
                            borderRadius: 12,
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                          }}
                        >
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <Text style={{ color: panelInk, fontSize: 12.5, fontWeight: '700' }} numberOfLines={2}>
                              {h.name}
                            </Text>
                            <Text style={{ color: panelSoft, fontSize: 11 }} numberOfLines={2}>
                              {[h.location, h.country].filter(Boolean).join(", ")}
                            </Text>
                          </View>
                          <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                            <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' }}>
                              {ho.greatStayOdds != null ? `${ho.greatStayOdds}%` : '★'}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })()}
        </View>
        {shortlistModalNode}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {mapFocused ? <StatusBar style={barStyle} /> : null}
      <MapKitSafeProbe onChange={setMkSafe} />

      {mapCanvas}
      {searchAreaPill}

      {around && (aroundIsOpen || aroundNear) ? (
        aroundIsOpen ? (
          <AroundHotelPanel
            around={around}
            here={meAway}
            onPlaces={handleAroundPlaces}
            onClose={() => {
              setAroundOpen(false);
              setAroundPlaces([]);
              aroundFlownFor.current = null; // opened again: fit it again
            }}
            // phones: the list gives way so at least ~220 pt of map stays open above the sheet for the hotel's plate and
            // the place pins (QA 12 Dec, final: on the folded Duo the sheet took two thirds and hid them all); the
            // hero, chips and footer take about 210 pt
            maxListHeight={
              aroundSide
                ? undefined
                : Math.max(108, Math.min(250, Math.round(winH * 0.3), winH - (topOffset + 56) - 220 - 210 - mobileBottomOffset))
            }
            onLayout={aroundSide ? undefined : (e) => setAroundCoverH(Math.round(winH - e.nativeEvent.layout.y))}
            style={
              aroundSide
                ? { position: 'absolute', zIndex: 26, top: topOffset, right: rightInset, width: AROUND_W, maxHeight: winH - topOffset - Math.max(insets.bottom, 14) - 8 }
                : { position: 'absolute', zIndex: 26, left: leftInset, right: rightInset, bottom: mobileBottomOffset }
            }
          />
        ) : (
          <View
            pointerEvents="box-none"
            onLayout={aroundSide ? undefined : (e) => setAroundPillH(Math.round(e.nativeEvent.layout.height) || 50)}
            style={
              shortLandscape
                ? // a phone on its side: top right in the Around panel's own column, the top bar ending before it
                  // (final check 12 Dec, z-duo-01: it covered the bar's globe and filter buttons)
                  { position: 'absolute', zIndex: 26, top: topOffset, right: rightInset + 8, maxWidth: AROUND_W - 8 }
                : aroundSide
                ? { position: 'absolute', zIndex: 26, top: topOffset, right: rightInset }
                : { position: 'absolute', zIndex: 26, left: leftInset, bottom: aroundPillBottom }
            }
          >
            <AroundHotelPill
              around={around}
              here={meAway}
              onPress={() => {
                setAroundOpen(true);
                // open Duo / iPad: the map gets the left pane while you look around the hotel (the stays drawer folds to its pill)
                if (aroundSide) setSheetVisible(false);
              }}
            />
          </View>
        )
      ) : null}

      {/* Unfolded Foldable / iPad / Wide Desktop: Collapsible Floating Left Drawer */}
      {isSplitScreen ? (
        sheetVisible ? (
          <SlideIn from="left"
            style={[
              styles.sideSheetGlass,
              {
                top: topOffset,
                left: leftInset,
                // ends just above Apple's "Maps · Legal" mark, which MapKit keeps bottom left (QA 12 Dec, final: it
                // showed through the panel on the iPad)
                bottom: Math.max(insets.bottom, 14) + 30,
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              {/* the title and the number of hotels have their own line below the buttons (six of them: beside them the number was
                  too small to read, Oliver's Fold, 27 Dec 2026) */}
              <View style={{ flex: 1 }} />

              {nativeMapAvailable ? (
                <>
                  {nearMeButton}
                {planeButton}
                  <Pressable hitSlop={8}
                    style={styles.circleIconBtn}
                    onPress={handleCycleStyle}
                    accessibilityRole="button"
                    accessibilityLabel={`Switch map style, currently ${mapStyleLabel(mapStyle)}`}
                  >
                    <Ionicons
                      name={
                        mapStyle === 'standard'
                          ? 'map-outline'
                          : mapStyle === 'satellite'
                            ? 'layers-outline'
                            : 'earth-outline'
                      }
                      size={16}
                      color={panelInk}
                    />
                  </Pressable>
                  <Pressable hitSlop={8}
                    style={styles.circleIconBtn}
                    onPress={handleFlyToRegion}
                    accessibilityRole="button"
                    accessibilityLabel={t('Reset globe view')}
                  >
                    <Ionicons name="globe-outline" size={16} color={panelInk} />
                  </Pressable>
                </>
              ) : null}

              <Pressable hitSlop={8}
                style={styles.circleIconBtn}
                onPress={() => {
                  lightImpact();
                  setAwardsOpen((v) => !v);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Filter by awards')}
              >
                <Ionicons
                  name={awardsOpen || awards.length > 0 ? 'options' : 'options-outline'}
                  size={17}
                  color={awardsOpen || awards.length > 0 ? panelOrange : panelInk}
                />
              </Pressable>

              <Pressable
                style={styles.collapseDrawerBtn}
                onPress={() => {
                  lightImpact();
                  setSheetVisible(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Collapse map drawer into floating pill')}
              >
                <Ionicons name="chevron-back" size={16} color={panelInk} />
                <Text style={styles.collapseDrawerText}>{t('Hide')}</Text>
              </Pressable>
            </View>
            <Text style={[styles.sheetTitle, { marginTop: -4 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {headLabel}
              <Text style={{ fontSize: 15, letterSpacing: 0, color: panelSoft }}>{`  ${t('{0} stays', { 0: fmtNum(headCount) })}`}</Text>
            </Text>

            {renderFiltersBlock()}
            {renderSelectedCard()}

            <View style={styles.listHeaderRow}>
              <Text style={styles.listHeaderLabel}>{t('STAYS IN VIEW')}</Text>
              <Text style={styles.listHeaderHint}>{t('Tap to fly')}</Text>
            </View>
            {renderStaysList()}
          </SlideIn>
        ) : (
          <View
            style={[
              styles.reopenTouchWrap,
              { top: topOffset, left: leftInset, flexDirection: 'row', alignItems: 'center', gap: 8 },
            ]}
          >
            <Pressable
              onPress={() => {
                lightImpact();
                setSheetVisible(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Expand ${viewport.label} stays drawer`}
            >
              <GlassSurface
                style={styles.reopenPillGlass}
                {...panelGlass}
              >
                <Ionicons name="bed" size={15} color="#EA580C" />
                <Text style={styles.reopenPillText}>
                  {headLabel} · {fmtNum(headCount)} stays
                </Text>
                <Ionicons name="chevron-forward" size={14} color={panelSoft} />
              </GlassSurface>
            </Pressable>
            {nativeMapAvailable ? (
              <Pressable
                onPress={() => void handleNearMe()}
                accessibilityRole="button"
                accessibilityLabel={t('Show the top-scoring hotels near me')}
              >
                <GlassSurface
                  style={[styles.reopenPillGlass, { paddingHorizontal: 11 }]}
                  {...panelGlass}
                >
                  {locating ? (
                    <ActivityIndicator size="small" color={panelInk} />
                  ) : (
                    <Ionicons name="navigate" size={16} color={panelInk} />
                  )}
                </GlassSurface>
              </Pressable>
            ) : null}
            {nativeMapAvailable ? (
              <Pressable
                onPress={handleCycleStyle}
                accessibilityRole="button"
                accessibilityLabel={`Switch map style, currently ${mapStyleLabel(mapStyle)}`}
              >
                <GlassSurface
                  style={[styles.reopenPillGlass, { paddingHorizontal: 11 }]}
                  {...panelGlass}
                >
                  <Ionicons
                    name={
                      mapStyle === 'standard'
                        ? 'map-outline'
                        : mapStyle === 'satellite'
                          ? 'layers-outline'
                          : 'earth-outline'
                    }
                    size={16}
                    color={panelInk}
                  />
                </GlassSurface>
              </Pressable>
            ) : null}
          </View>
        )
      ) : (
        /* Folded Phone / iPhone Portrait: Single Sleek Top Pill (zero right-edge clutter beside Duo rail) */
        <>
          <SlideIn from="top"
            style={[
              styles.mobileTopWrap,
              shortLandscape
                ? {
                    top: topOffset,
                    left: leftInset,
                    width: around ? Math.min(DOCK_W, winW - leftInset - rightInset - AROUND_W - 12) : DOCK_W,
                  }
                : { top: topOffset, left: leftInset, right: rightInset + 8 },
            ]}
            pointerEvents="box-none"
          >
            <GlassSurface
              style={styles.mobileHeaderGlass}
              {...panelGlass}
            >
              <View style={styles.mobileHeaderMain}>
                <Pressable accessibilityRole="button"
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  onPress={() => {
                    lightImpact();
                    setFiltersOpen((v) => !v);
                  }}
                >
                  <View style={styles.mobileBedDot}>
                    <Ionicons name="bed" size={12} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.mobileHeaderTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                      {headLabel}
                    </Text>
                    <Text style={styles.mobileHeaderSub} numberOfLines={1}>
                      {fmtNum(headCount)} {headCount === 1 ? 'stay' : 'stays'}
                      {awards.length ? ` • ${awards.length} awards` : ''}
                    </Text>
                  </View>
                </Pressable>

                {nearMeButton}
                {planeButton}
                {nativeMapAvailable ? (
                  <Pressable hitSlop={8}
                    style={styles.circleIconBtn}
                    onPress={handleCycleStyle}
                    accessibilityRole="button"
                    accessibilityLabel={`Switch map style, currently ${mapStyleLabel(mapStyle)}`}
                  >
                    <Ionicons
                      name={
                        mapStyle === 'standard'
                          ? 'map-outline'
                          : mapStyle === 'satellite'
                            ? 'layers-outline'
                            : 'earth-outline'
                      }
                      size={16}
                      color={panelInk}
                    />
                  </Pressable>
                ) : null}

                <Pressable hitSlop={8}
                  style={styles.circleIconBtn}
                  onPress={() => {
                    lightImpact();
                    setFiltersOpen((v) => !v);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('Toggle map filters')}
                >
                  <Ionicons
                    name={filtersOpen ? 'chevron-up' : 'options-outline'}
                    size={16}
                    color={filtersOpen || awards.length > 0 ? panelOrange : panelInk}
                  />
                </Pressable>
              </View>

              {filtersOpen ? (
                <View style={styles.mobileFiltersInner}>{renderFiltersBlock()}</View>
              ) : null}
            </GlassSurface>
          </SlideIn>

          {aroundIsOpen ? null : sheetVisible ? (
            <SlideIn from="bottom"
              style={[
                styles.bottomSheetGlass,
                shortLandscape
                  ? { bottom: Math.max(insets.bottom, 14) + 30, left: leftInset, width: DOCK_W }
                  : { bottom: mobileBottomOffset, left: leftInset, right: rightInset },
              ]}
              onLayout={(e) => {
                // N39: Apple's Maps logo + Legal link sit just above the sheet (legalInset below)
                setSheetCover(Math.round(winH - e.nativeEvent.layout.y));
              }}
            >
              <View style={styles.sheetTopBar}>
                <Pressable accessibilityRole="button"
                  style={styles.handleHitArea}
                  onPress={() => {
                    lightImpact();
                    setSheetExpanded((v) => !v);
                  }}
                >
                  <View style={styles.grabHandle} />
                </Pressable>

                <View style={styles.bottomHeaderRow}>
                  <Pressable accessibilityRole="button"
                    style={styles.listToggleBtn}
                    onPress={() => {
                      lightImpact();
                      setSheetExpanded((v) => !v);
                    }}
                  >
                    <Ionicons
                      name={sheetExpanded ? 'chevron-down' : 'list-outline'}
                      size={14}
                      color={panelInk}
                    />
                    <Text style={styles.listToggleText}>
                      {sheetExpanded ? 'Carousel' : `All ${fmtNum(countOf(visibleHotels.length))} Stays`}
                    </Text>
                  </Pressable>

                  <View style={[styles.miniLegendRow, shortLandscape && { display: 'none' }]}>
                    <View style={[styles.legendDot, { backgroundColor: '#EA580C' }]} />
                    <Text style={styles.miniLegendText}>{t('Verified')}</Text>
                    <View style={[styles.legendDot, { backgroundColor: '#9A3412' }]} />
                    <Text style={styles.miniLegendText}>{t('Global')}</Text>
                  </View>

                  <Pressable hitSlop={8} accessibilityRole="button"
                    style={styles.smallCloseBtn}
                    onPress={() => {
                      lightImpact();
                      setSheetVisible(false);
                    }}
                    accessibilityLabel={t('Hide stays panel')}
                  >
                    <Ionicons name="close" size={15} color={panelInk} />
                  </Pressable>
                </View>
              </View>

              {sheetExpanded ? (
                <>
                  {renderSelectedCard()}
                  {renderStaysList(shortLandscape ? Math.max(120, winH - 330) : 220)}
                </>
              ) : (
                renderSyncedCarousel()
              )}
            </SlideIn>
          ) : (
            <Pressable accessibilityRole="button"
              onLayout={(e) => {
                setSheetCover(Math.round(winH - e.nativeEvent.layout.y));
              }}
              style={[
                styles.reopenTouchWrap,
                styles.reopenBottomPos,
                { bottom: mobileBottomOffset + 4 },
                // a phone on its side: under the dock's own place, bottom left, so the folded Around pill (bottom
                // right) never lands on it (final check 12 Dec, z-duo-01)
                shortLandscape && { alignSelf: 'flex-start', left: leftInset, bottom: Math.max(insets.bottom, 14) + 30 },
              ]}
              accessibilityLabel={`${t(viewport.label)}, ${fmtNum(countOf(visibleHotels.length))} stays`}
              onPress={() => {
                // a phone on its side: the dock comes back over the left of the map, so the card's hotel is moved
                // into the part left open (final check 12 Dec, z-duo-01: Capella ended under the dock and the card
                // jumped to Hyatt)
                if (shortLandscape && selectedHotel) {
                  lightImpact();
                  suppressAreaPrompt();
                  setSheetVisible(true);
                  const h = selectedHotel;
                  const z = Math.max(12, lastMapCamera?.zoom ?? 13);
                  setTimeout(() => {
                    suppressAreaPrompt();
                    mapRef.current?.flyToHotel(h, z);
                  }, 600);
                  return;
                }
                // it names a region ("World · 4,294 stays"), so it goes there as well as bringing the stays back
                // (QA 12 Dec, retest: it only reopened the card over Bangkok)
                handleFlyToRegion();
                setSheetVisible(true);
              }}
            >
              <GlassSurface
                style={styles.reopenPillGlass}
                {...panelGlass}
              >
                <Ionicons name="bed" size={15} color="#EA580C" />
                <Text style={styles.reopenPillText}>
                  {t(viewport.label)} · {fmtNum(countOf(visibleHotels.length))} stays
                </Text>
              </GlassSurface>
            </Pressable>
          )}
        </>
      )}

      {shortlistModalNode}
    </View>
  );
}

const night = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#07131A',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#07131A',
  },
  loadingText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },

  /* Tabletop / Half-Folded Horizontal Split */
  tabletopTop: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  tabletopPill: {
    position: 'absolute',
    zIndex: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  foldBand: {
    height: FOLD_DIVISION_BAND,
    backgroundColor: '#0A1015',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  foldBandLine: {
    width: 48,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  tabletopBottom: {
    flex: 1,
    backgroundColor: '#0D151C',
    paddingTop: 12,
    gap: 12,
    justifyContent: 'flex-start',
  },

  /* Right-side Floating Map Controls */
  rightControlsWrap: {
    position: 'absolute',
    alignItems: 'flex-end',
    gap: 7,
    zIndex: 30,
  },
  rightControlsGlass: {
    width: 44,
    borderRadius: 22,
    alignItems: 'center',
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  controlBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDivider: {
    width: 24,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  styleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  styleBadgeText: {
    color: '#F1F5F9',
    fontSize: 11,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },

  /* Unfolded / Tablet Floating Left Glass Sheet */
  sideSheetGlass: {
    position: 'absolute',
    width: 344,
    zIndex: 25,
    backgroundColor: 'rgba(13, 21, 28, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 26,
    padding: 14,
    gap: 11,
    shadowColor: '#000',
    shadowOpacity: 0.48,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetKicker: {
    color: 'rgba(203, 213, 225, 0.7)',
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  sheetTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontFamily: Fonts.serifBold,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  circleIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  collapseDrawerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  collapseDrawerText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },

  /* Mobile Portrait Top Floating Filter Bar */
  mobileTopWrap: {
    position: 'absolute',
    zIndex: 25,
  },
  mobileHeaderGlass: {
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  mobileHeaderMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mobileBedDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#EA580C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: Fonts.serifBold,
    fontWeight: '700',
  },
  mobileHeaderSub: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 11,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },
  mobileFiltersInner: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },

  /* Filter Pills & Awards */
  filterBlock: {
    gap: 8,
  },
  pillRow: {
    gap: 6,
    paddingRight: 8,
  },
  inlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  glassPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  glassPillActive: {
    backgroundColor: '#E8501A',
    borderColor: '#FF8B5E',
  },
  glassPillTealActive: {
    backgroundColor: '#C2410C',
    borderColor: '#FF8B5E',
  },
  glassPillText: {
    color: 'rgba(241, 245, 249, 0.86)',
    fontSize: 11.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  glassPillTextActive: {
    color: '#FFFFFF',
  },
  awardsBox: {
    gap: 7,
    padding: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  awardsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  awardRowLabel: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 11,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  awardClearText: {
    color: '#FF8B5E',
    fontSize: 11.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  matchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  matchText: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 11.5,
  },
  matchBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  matchBtnActive: {
    backgroundColor: '#E8501A',
    borderColor: '#FF8B5E',
  },
  matchBtnText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
  },
  matchBtnTextActive: {
    color: '#FFFFFF',
  },
  webLinkText: {
    color: '#FF8B5E',
    fontSize: 11.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  regionChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  regionChipActive: {
    backgroundColor: '#FFEFE4',
    borderColor: '#FFEFE4',
  },
  regionChipText: {
    color: 'rgba(226, 232, 240, 0.88)',
    fontSize: 11.5,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },
  regionChipTextActive: {
    color: '#C2410C',
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
  },

  /* Mobile Portrait Bottom Floating Sheet (Liquid Glass Smoked Tray) */
  bottomSheetGlass: {
    position: 'absolute',
    zIndex: 25,
    backgroundColor: 'rgba(42, 39, 36, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 30,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.38,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  sheetTopBar: {
    gap: 4,
  },
  handleHitArea: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  grabHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  bottomHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  listToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  listToggleText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  miniLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  miniLegendText: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
    marginRight: 4,
  },
  smallCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Selected Hotel Pure-White Floating Card inside Liquid Glass Sheet */
  selectedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 13,
    borderWidth: 1,
    borderColor: '#ECE0D3',
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  selectedCardActive: {
    borderColor: '#F2B89F',
    borderWidth: 1,
  },
  selectedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  selectedThumb: {
    width: 62,
    height: 62,
    borderRadius: 15,
    backgroundColor: '#FAF6F0',
  },
  bedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bedMiniIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedTier: {
    // wraps inside its column rather than running into the score (QA 12 Dec, final: "GLOBAL DIRECTORY" over "100%")
    flexShrink: 1,
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  selectedTitle: {
    color: '#1B1A17',
    fontSize: 15.5,
    fontFamily: Fonts.serifBold,
    fontWeight: '800',
    marginTop: 2,
  },
  selectedLoc: {
    color: '#4A443C',
    fontSize: 12,
    fontFamily: Fonts.sans,
    marginTop: 1,
  },
  oddsRing: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 58,
  },
  oddsRingNum: {
    color: '#E8501A',
    fontSize: 26,
    fontFamily: Fonts.sansExtra,
    fontWeight: '900',
    letterSpacing: -0.9,
    lineHeight: 28,
  },
  oddsRingLbl: {
    color: '#C2410C',
    fontSize: 11,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  actionRow: {
    // wraps in a narrow panel (iPad map), so "Full Breakdown" gets its own row instead of being cut off
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  primaryBtn: {
    backgroundColor: '#E8501A',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FAF6F0',
    borderWidth: 1,
    borderColor: '#E6D6C5',
  },
  savedBtnActive: {
    backgroundColor: '#FFF1F2',
    borderColor: '#F43F5E',
  },
  secondaryBtnText: {
    color: '#1B1A17',
    fontSize: 12,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },

  /* Stays List */
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  listHeaderLabel: {
    color: 'rgba(148, 163, 184, 0.85)',
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  listHeaderHint: {
    color: '#FF8B5E',
    fontSize: 11,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },
  staysListContent: {
    gap: 6,
    paddingBottom: 6,
  },
  stayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  stayRowActive: {
    backgroundColor: 'rgba(234, 88, 12, 0.22)',
    borderColor: 'rgba(255, 139, 94, 0.55)',
  },
  stayRowIcon: {
    minWidth: 36,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stayRowPct: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
  },
  stayRowTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  stayRowSub: {
    color: 'rgba(203, 213, 225, 0.72)',
    fontSize: 11.5,
    fontFamily: Fonts.sans,
    marginTop: 1,
  },

  /* Reopen Pill */
  reopenTouchWrap: {
    position: 'absolute',
    zIndex: 25,
  },
  reopenPillGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  reopenBottomPos: {
    alignSelf: 'center',
  },
  reopenPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },

  /* Empty State */
  emptyCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  emptySub: {
    color: 'rgba(203, 213, 225, 0.75)',
    fontSize: 12,
    fontFamily: Fonts.sans,
    textAlign: 'center',
  },
});

/** the same shapes in daytime colours: cream panels, dark words, white rows */
const INK = { color: '#1B1A17' }, SOFT = { color: '#5E554B' }, TILE = { backgroundColor: '#FFFFFF', borderColor: '#E8DBCC' };
const daytime: Record<string, object> = {
  sideSheetGlass: { backgroundColor: 'rgba(255, 250, 245, 0.97)', borderColor: 'rgba(120, 68, 42, 0.14)', shadowOpacity: 0.22 },
  bottomSheetGlass: { backgroundColor: 'rgba(255, 250, 245, 0.97)', borderColor: 'rgba(120, 68, 42, 0.14)', shadowOpacity: 0.22 },
  tabletopBottom: { backgroundColor: '#FCFAF6' }, foldBand: { backgroundColor: '#EFE5D8', borderColor: '#E0D2C1' }, foldBandLine: { backgroundColor: 'rgba(60, 30, 15, 0.22)' },
  sheetKicker: SOFT, sheetTitle: INK, circleIconBtn: TILE, collapseDrawerBtn: TILE, collapseDrawerText: INK,
  mobileHeaderTitle: INK, mobileHeaderSub: SOFT, mobileFiltersInner: { borderTopColor: '#E8DBCC' },
  glassPill: TILE, glassPillText: INK, awardsBox: { backgroundColor: 'rgba(120, 68, 42, 0.05)', borderColor: '#E8DBCC' },
  awardRowLabel: SOFT, awardClearText: { color: '#C2410C' }, matchText: SOFT, matchBtn: { borderColor: '#D9C7B4' }, matchBtnText: INK,
  webLinkText: { color: '#C2410C' }, regionChip: TILE, regionChipText: INK, regionChipActive: { backgroundColor: '#FFE1D0', borderColor: '#F2B89F' },
  grabHandle: { backgroundColor: 'rgba(60, 30, 15, 0.25)' }, listToggleBtn: { backgroundColor: 'rgba(120, 68, 42, 0.09)' }, listToggleText: INK,
  miniLegendText: SOFT, smallCloseBtn: { backgroundColor: 'rgba(120, 68, 42, 0.10)' },
  listHeaderLabel: SOFT, listHeaderHint: { color: '#C2410C' }, stayRow: TILE, stayRowActive: { backgroundColor: '#FFEFE4', borderColor: '#F2B89F' },
  stayRowTitle: INK, stayRowSub: SOFT, reopenPillText: INK, emptyCard: TILE, emptyTitle: INK, emptySub: SOFT,
};
const day = StyleSheet.create(Object.fromEntries(Object.entries(night).map(([k, v]) => [k, { ...(v as object), ...daytime[k] }])) as never) as typeof night;

// the "..." shortcuts button follows the map under it too: light on the dark maps, dark on the light Standard map
// (final check 12 Dec, z-iphone-01: it faded to white on the pale map)
let mapBackdropDark = true;
const backdropListeners = new Set<(dark: boolean) => void>();
function setMapBackdropDark(dark: boolean) {
  if (dark === mapBackdropDark) return;
  mapBackdropDark = dark;
  for (const cb of backdropListeners) cb(dark);
}
function WorldMapWithShortcuts() {
  const [dark, setDark] = useState(mapBackdropDark);
  useEffect(() => {
    backdropListeners.add(setDark);
    return () => {
      backdropListeners.delete(setDark);
    };
  }, []);
  return (
    <>
      <RailShortcuts onDarkBackdrop={dark} />
      <WorldMapScreen />
    </>
  );
}

// The map has no simple version (Oliver, 27 Dec 2026: "The full version was fine"): a map is already the simple picture,
// and one with fewer hotels on it only looked slow.
export default lazyTab(WorldMapWithShortcuts);
