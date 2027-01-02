import { lateForColour } from '../lib/lateColour';
import { GoogleMapView } from './map/GoogleMap';
import { calendarDaysUntil, flightCountdown as flightCountdownLabel, flightInHours } from '../lib/countdown';
import { useReduceMotion } from '../lib/reduceMotion';
import { dateLocale, t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { flightStatusColor } from '../lib/flightColors';
import { fmtNum } from '../lib/format';
import { aircraftName } from '../lib/aircraft';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, PixelRatio, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { chooseTransfer } from '../lib/directions';
import { Text } from '../lib/TText';
import { useDragOffset } from '../lib/useDragOffset';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact, selectionTick } from '../lib/haptics';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors, floatLight } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { appleZoomFor, cameraFor, cameraForView } from './map/types';
import { useClearMapInset } from './map/useClearMapInset';
import { Image as SafeImage } from './SafeImage';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { brandLogoSource, currentMapBottomInset, currentMapLeadingInset, onMapInsetChange, onMapLeadingInsetChange, setMapBottomInset, setMapLeadingInset } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import { MapKitSafeProbe, mapKitSafeArea } from './map/MapKitSafeProbe';
import { useFocusEffect } from 'expo-router';
import { plateBoxFor, useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { countryName, flagEmoji, isoForCountry } from '../lib/regionFlags';
import { legTimes, useHomeTimeZone } from '../lib/homeTime';
import { applyLiveTimes, cachedLiveFlight, useLiveFlight, legEnds } from '../lib/flightStatus';
import { legOnlyDue } from '../lib/planePosition';
import { in180 } from '../lib/dateLimits';
import { lngSpan } from '../lib/lngSpan';
import type { TransportLeg } from '../lib/tripExport';
import FlightTimesStrip from './FlightTimesStrip';
import FlightPassCard from './FlightPassCard';
import { FlipClock } from './FlipClock';
import { alongRoute, distKm, smoothFlightPath } from '../lib/flightPath';
import { dkTone } from '../lib/appearance';

const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;

export interface TripRouteMapProps {
  stops: Hotel[];
  totalNights: number;
  estimatedTotal: number | null;
  estimatedTotalLabel?: string | null;
  avgOdds: number | null;
  height?: number;
  fullBleed?: boolean;
  fillParent?: boolean;
  rightInset?: number;
  bottomInset?: number;
  /** full-bleed: Fly My Trip's left edge (beside a side sheet on wide screens, which it would sit behind) */
  flyLeft?: number;
  /** change it to aim the map at the whole trip again */
  refitToken?: number;
  searchPins?: Hotel[];
  focusHotel?: Hotel | null;
  /** where the phone is, when it's near tonight's hotel on a trip day: the map frames you and the hotel, shows the
   *  blue dot and what's around, and a Back to the hotel button (Oliver 18 Dec 2026, out in Tromsø) */
  here?: { lat: number; lng: number } | null;
  hereHotel?: Hotel | null;
  onBackToHotel?: (hotel: Hotel) => void;
  /** out on a tour: open what's round you (the Map tab's Around) */
  onAroundHere?: () => void;
  onSelectStop?: (hotel: Hotel) => void;
  onSelectSearchPin?: (hotel: Hotel) => void;
  onOpenFullMap?: () => void;
  /** a tap on the empty map, not on a pin */
  onTapMap?: () => void;
  /** flights, boats and transfers with known airports/places, drawn as their own lines (e.g. LHR → KEF) */
  journeys?: TripJourney[];
  /** open the editor for a flight tapped on the map */
  onEditJourney?: (j: TripJourney) => void;
  /** half-folded (tent / tabletop) glance view: just the map, scores only on pins, no cards or buttons */
  glance?: boolean;
  /**
   * Fit every stop and flight end inside this map's own measured box (a small map on a page, like the half-open
   * Duo's trip book), clear of the tag at the top and the summary pill at the bottom, with room for the logo plates.
   */
  fitView?: boolean;
  /** leave out the "flight data isn't live" note (the trip book: it sat on the summary pill) */
  noFlightNote?: boolean;
  /** satellite photo map (Home tiles) */
  satellite?: boolean;
  /** where the flip clock sits (the trip planner lines it up with the trip pills) */
  flipClockTop?: number;
  /** let the flight clock sit above the map's own box (folded Duo: the clock lives in the header over the map band) */
  clockAbove?: boolean;
  /** phones and the folded Duo: the flip clock as a slim full-width strip */
  flipClockStrip?: boolean;
  /** start the flight clock as its small pill (a phone on its side) */
  clockMini?: boolean;
  /** the trip's flights are still loading: keep the times strip's place so nothing jumps when it arrives */
  clockPending?: boolean;
  /** Home map: a big photo card (hotel, StayOdds %, brand logo) pointing at each stop, instead of only small pins */
  hotelCards?: boolean;
  /** every map (trip planner, phones): each stop as a white plate with the hotel's brand logo (EDITION, St. Regis…) and its StayOdds %, instead of a plain % pill; leaves the camera as it is */
  logoPins?: boolean;
  /** width covered by a panel on the right of the map: the camera centres the stops in the space left of it */
  coverRight?: number;
  /** where the Fly my trip button sits from the top (iPad Home: under the trip chips in the top-left corner) */
  flyTop?: number;
  /** Home's own card: only the pins, one white "Fly my trip" in the corner and a round button for the big map */
  plain?: boolean;
  /** points covered at the top (search, pills, flight clock) and bottom (the sheet): the first view fits the stops
      into the open band between them, so no pin opens under a card */
  coverTop?: number;
  coverBottom?: number;
  /** a panel standing in the map's bottom-left corner (the trip sheet beside a wide map): its width and height */
  coverPanel?: { w: number; h: number } | null;
  /** the Trips screen's map (one-card design, 12 Dec 2026): just the route and numbered pins 1, 2, 3 matching the
   *  card's stops. No brand plates, airport or flight-number labels, flight clock or Fly My Trip button (it's on the card) */
  routeOnly?: boolean;
  /** change it to start (or stop) the 3D flyover from outside the map (the card's Fly My Trip) */
  flyRequest?: number;
  /** the flyover started or stopped */
  onTourChange?: (touring: boolean) => void;
  /** the day's plans with a place (the trip journal): small numbered pins, the numbers as in the plan list */
  planPins?: { id: string; num: number; /** shown on the pin instead of num: A, B, C so a day's plans never share a number with the trip's stops (Oliver 18 Dec) */ label?: string; lat: number; lng: number; title: string }[];
}

export interface TripJourneyPoint {
  lat: number;
  lng: number;
  /** IATA code shown on the map, e.g. LHR */
  code?: string;
}
export interface TripJourney {
  id: string;
  kind: 'flight' | 'ground';
  from: TripJourneyPoint;
  to: TripJourneyPoint;
  /** 0–1 while the flight is in the air: a plane is drawn this far along the route */
  progress?: number;
  /** a likely route (no flight entered yet): drawn fainter */
  estimated?: boolean;
  /** the flight as entered, for the details card when its line or label is tapped */
  leg?: TransportLeg;
  editSlot?: unknown;
}

/** Point a fraction f of the way along a flight's drawn route (matches the line on the map). */
function routePoint(a: TripJourneyPoint, b: TripJourneyPoint, f: number): { latitude: number; longitude: number } {
  const p = alongRoute(smoothFlightPath(a, b), f);
  return { latitude: p.lat, longitude: p.lng };
}

/** how much of a drawn route lies before its point k, 0 to 1 (the same measure as alongRoute) */
function gone(pts: { lat: number; lng: number }[], k: number): number {
  let at = 0, all = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = distKm(pts[i - 1], pts[i]);
    all += d;
    if (i <= k) at += d;
  }
  return all ? at / all : 0;
}

/** the times strip's last height on screen, kept for its place while a trip's flights load */
let lastStripH = 66;
export function TripRouteMap({
  stops,
  totalNights,
  estimatedTotal,
  estimatedTotalLabel,
  avgOdds,
  height = 240,
  fullBleed = false,
  fillParent = false,
  rightInset = 0,
  bottomInset = 34,
  flyLeft = 14,
  refitToken = 0,
  searchPins = [],
  focusHotel = null,
  here = null,
  hereHotel = null,
  onBackToHotel,
  onAroundHere,
  onSelectStop,
  onSelectSearchPin,
  onOpenFullMap,
  onTapMap,
  journeys = [],
  onEditJourney,
  glance = false,
  fitView = false,
  noFlightNote = false,
  satellite = false,
  flipClockTop,
  clockAbove = false,
  flipClockStrip = false,
  clockMini = false,
  clockPending = false,
  hotelCards = false,
  logoPins = false,
  coverRight = 0,
  flyTop = 12,
  plain = false,
  coverTop: coverTopProp = 0,
  coverBottom = 0,
  coverPanel = null,
  routeOnly = false,
  flyRequest = 0,
  onTourChange,
  planPins = [],
}: TripRouteMapProps) {
  // the flight strip / opened flight card can be taller than the room the screen reserved for it (folded Duo: big
  // digits + place names); measure it so hotel logo cards never sit underneath it (Oliver 9 Dec)
  // (a cold open: the strip came a second after the first frame and pushed the map down, final test 12 Dec)
  const [clockBox, setClockBox] = useState(() => (clockPending && flipClockStrip ? lastStripH : 0));
  const coverTop = flipClockStrip && flipClockTop != null && clockBox > 0 ? Math.max(coverTopProp, flipClockTop + clockBox + 8) : coverTopProp;
  // the big photo cards are drawn over the map; logo pins are real map pins (pictures) so they never drift. Until a
  // stop's picture is ready the map shows its own "1 · 89%" pill, which is also a real map pin: plates drawn over the
  // map lagged behind and pointed at the wrong spot while the map moved (Oliver, 5 Dec)
  const cardsOn = hotelCards;
  const logoIconsRef = useRef<Record<string, { ref: unknown; anchor: { x: number; y: number } }>>({});
  // map size and live camera, so the hotel cards can be drawn over the right spot on the map
  const [mapSize, setMapSize] = useState({ w: 0, h: 0 });
  // the shared Legal inset: MapKit centres its camera above it, so the fit is worked out again when it changes
  const [legalInset, setLegalInset] = useState(() => currentMapBottomInset());
  useEffect(() => onMapInsetChange(setLegalInset), []);
  // N132: the shared leading inset (a full-height side panel on the left): MapKit centres right of it
  const [leadingInset, setLeadingInset] = useState(() => currentMapLeadingInset());
  // every change redraws the native map, even one that ends where it began (another screen's 0 and back in the
  // same moment), as the map reads the inset only when it redraws
  const [leadingDraws, setLeadingDraws] = useState(0);
  useEffect(() => onMapLeadingInsetChange((v) => {
    setLeadingInset(v);
    setLeadingDraws((n) => n + 1);
  }), []);
  // the trip panel beside the full trip map (iPad, open Duo) runs down the left: the native map keeps it out of its
  // safe area, so the globe and every fly-to land in the open part right of it and Apple's logo + Legal sit in the
  // corner beside it. None on phones, a phone on its side (the folded Duo) or a small map.
  const { width: winWd, height: winHt } = useWindowDimensions();
  // only a side column: the folded Duo's sheet runs nearly the full width, and as a "left inset" it left MapKit a sliver
  // to centre in, so the trip sat up under the chips (12 Dec)
  // (the Trips card's own side panel on a phone on its side counts too: it leaves about half the screen open, and its
  // width is counted from the screen's own safe edge, which MapKit already keeps clear, e.g. the folded Duo's rail)
  const safeL = useSafeAreaInsets().left;
  const leadingWant = IOS && (fillParent || fullBleed) && coverPanel && coverPanel.w > 0 && coverPanel.h > 0 && (routeOnly ? winWd - coverPanel.w >= 200 : winHt >= 520 && winWd - coverPanel.w >= 360) ? Math.max(0, Math.round(coverPanel.w - (routeOnly ? safeL : 0))) : 0;
  useFocusEffect(
    useCallback(() => {
      if (!IOS) return;
      setMapLeadingInset(leadingWant);
      return () => {
        if (leadingWant) setMapLeadingInset(0);
      };
    }, [leadingWant])
  );
  // where the Fly My Trip and Full Map buttons sit on the map (from their layout), so flight labels keep clear of them
  const [btnBoxes, setBtnBoxes] = useState<{ fly?: { x: number; y: number; w: number; h: number }; full?: { x: number; y: number; w: number; h: number } }>({});
  const noteBtn = (k: 'fly' | 'full') => (e: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    setBtnBoxes((b) => {
      const o = b[k];
      return o && Math.abs(o.x - x) < 1 && Math.abs(o.y - y) < 1 && Math.abs(o.w - w) < 1 && Math.abs(o.h - h) < 1 ? b : { ...b, [k]: { x, y, w, h } };
    });
  };
  // a fitted page map (the half-open book view) has nothing over its foot: drop the inset the trip sheet leaves, or
  // MapKit frames it in the top half (the Legal mark sat mid-map and pin 1 ran off the edge, Oliver 11 Dec)
  useClearMapInset(fitView);
  const [liveCam, setLiveCam] = useState<{ lat: number; lng: number; zoom: number; lngDelta?: number } | null>(null);
  // the widest longitude span MapKit's globe will really show in this map (it stops zooming out well before the region
  // asked for): read back from the camera once it settles, so the trip fit below can work at the scale it gets
  const [globeSpan, setGlobeSpan] = useState<{ w: number; h: number; span: number } | null>(null);
  const askedSpanRef = useRef<number | null>(null);
  // how far the stops' plates reach round their points (half the widest plate across, the tallest above), from the
  // drawn pin pictures once they're made: a hotel without a brand logo gets a wide name plate (~340 pt)
  const [plateReach, setPlateReach] = useState({ side: 70, up: 76 });
  // the hotels' logo plates ("1 [EDITION] 89%") on every trip map but the tent glance, the Trips screen's route map too
  // (Oliver 12 Dec: its plain "1" pins looked bare next to the trip journal's plates)
  const platesOn = (logoPins || routeOnly) && !hotelCards && !glance;
  // small maps (the folded Duo upright or on its side, a phone on its side): a compact
  // plate (number, a smaller logo, a smaller %), so several fit beside the card without sitting on each other
  const compactPlates = routeOnly && mapSize.w > 0 && (mapSize.w < 420 || mapSize.h < 520);
  // the screen's real safe area (with the tab bar), which MapKit centres its camera in (MapKitSafeProbe)
  const [mkSafe, setMkSafe] = useState<{ top: number; bottom: number } | null>(() => mapKitSafeArea());
  const settleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // MapKit's zoom for a wide map (open Duo, iPads) doesn't always land on the span asked for: the settled span corrects
  // the next ask, and only a span that won't move with the zoom counts as the globe's smallest size (final QA 12 Dec:
  // a close landing was taken for that limit and the stops slid under the trip pills)
  const [zoomFix, setZoomFix] = useState<{ w: number; h: number; dz: number; tries: number; asked?: number } | null>(null);
  const lastSettleRef = useRef<{ asked: number; got: number } | null>(null);
  const { isDark } = useThemeColors();
  const homeZone = useHomeTimeZone();
  const safe = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(null);
  const pickedJourney = picked ? journeys.find((j) => j.id === picked) || null : null;
  // a tap on a flight's line, label, plane or airport opens its details
  const pickFromId = (raw: unknown): boolean => {
    if (typeof raw !== 'string') return false;
    const m = raw.match(/^(?:flight|plane|journey):(.+)$/);
    let id = m ? m[1].replace(/~[af].*$/, '') : null;
    if (!id && raw.startsWith('airport:')) {
      const code = raw.slice(8);
      id = journeys.find((j) => j.kind === 'flight' && j.leg && (j.from.code === code || j.to.code === code))?.id || null;
    }
    // the line between an airport and a hotel: how to get between them, by public transport or car (Oliver 18 Dec)
    const g = id ? journeys.find((x) => x.id === id && x.kind === 'ground') : null;
    if (g) {
      const apEnd = g.from.code ? g.from : g.to.code ? g.to : null;
      const other = apEnd === g.from ? g.to : g.from;
      const hotel = geoStops.find((h) => Math.abs((h.lat as number) - other.lat) < 1e-4 && Math.abs((h.lng as number) - other.lng) < 1e-4);
      lightImpact();
      const inbound = apEnd === g.from;
      const apPt = apEnd ? { lat: apEnd.lat, lng: apEnd.lng, label: `${t('Airport')} ${apEnd.code}`, name: `${apEnd.code} ${t('Airport')}` } : { lat: g.from.lat, lng: g.from.lng, label: t('Start'), name: t('Start') };
      const hPt = { lat: other.lat, lng: other.lng, label: hotel?.name || t('Hotel'), name: hotel?.name || t('Hotel') };
      chooseTransfer(inbound ? apPt : hPt, inbound ? hPt : apPt, t, (a, b, c) => Alert.alert(a, b, c));
      return true;
    }
    const j = id ? journeys.find((x) => x.id === id && x.kind === 'flight') : null;
    if (!j) return false;
    lightImpact();
    setPicked(j.id);
    return true;
  };
  const appleRef = useRef<AppleMaps.MapView | null>(null);
  const googleRef = useRef<GoogleMaps.MapView | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const geoStops = useMemo(
    () =>
      stops.filter(
        (h) =>
          typeof h.lat === 'number' &&
          typeof h.lng === 'number' &&
          Number.isFinite(h.lat) &&
          Number.isFinite(h.lng)
      ),
    [stops]
  );
  // a plan at the hotel itself (a swim, dinner in its restaurant) is already marked by the hotel's plate
  const geoPlanPins = planPins.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && !geoStops.some((h) => Math.abs((h.lat as number) - p.lat) < 0.002 && Math.abs((h.lng as number) - p.lng) < 0.002)
  );

  const geoSearchPins = useMemo(() => {
    const stopIds = new Set(geoStops.map((h) => h.id));
    return searchPins
      .filter(
        (h) =>
          !stopIds.has(h.id) &&
          typeof h.lat === 'number' &&
          typeof h.lng === 'number' &&
          Number.isFinite(h.lat) &&
          Number.isFinite(h.lng)
      )
      .slice(0, 18);
  }, [searchPins, geoStops]);

  const airportPins = useMemo(() => {
    const seen = new Map<string, TripJourneyPoint>();
    for (const j of journeys) {
      for (const p of [j.from, j.to]) {
        if (p.code && !seen.has(p.code)) seen.set(p.code, p);
      }
    }
    return [...seen.values()];
  }, [journeys]);
  // where a flight meets a ground transfer (TOS airport to the Moxy): the airport's label stands at that join on every
  // map, the trip card's too, so the lines meet at a named stop instead of a rough corner (Oliver 19 Dec)
  const junctionPins = useMemo(() => {
    const flightCodes = new Set(journeys.filter((j) => j.kind === 'flight').flatMap((j) => [j.from.code, j.to.code]).filter(Boolean));
    const groundCodes = new Set(journeys.filter((j) => j.kind !== 'flight').flatMap((j) => [j.from.code, j.to.code]).filter(Boolean));
    return airportPins.filter((p) => p.code && flightCodes.has(p.code) && groundCodes.has(p.code));
  }, [airportPins, journeys]);

  // how far each flight has got, by the live times once they are known: by the timetable alone a late flight counted as
  // landed while it was still in the air, and its plane went missing (BA 277, Oliver's Pixel fold, 30 Dec 2026). Read from
  // what the phone already holds, so the map never asks for anything itself
  const [warm, setWarm] = useState(0);
  useEffect(() => {
    const a = setTimeout(() => setWarm(1), 1500), b = setTimeout(() => setWarm(2), 6000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  const air = useMemo(() => {
    void warm;
    const out = new Map<string, { at?: number; color: string }>();
    for (const j of journeys) {
      if (j.kind !== 'flight') continue;
      const leg = j.leg;
      const live = leg && !j.estimated ? cachedLiveFlight(leg.carrier, leg.date, legEnds(leg)) : null;
      if (!leg || !live) { out.set(j.id, { at: j.progress, color: flightStatusColor(null) }); continue; }
      const lt = applyLiveTimes(legTimes(leg, 'UTC'), live);
      const dep = lt.depart?.getTime(), arr = lt.arrive?.getTime(), now = Date.now();
const up = live.flightStatus !== 'landed' && !lt.cancelled && dep != null && arr != null && now > dep;
      // (past its landing time with nobody saying it is down: it waits just short of the airport, as the card says "in the air")
      const at = up && now < arr ? (now - dep) / (arr - dep) : up && live.flightStatus === 'active' && now < arr + 2 * 3600000 ? 0.985 : dep == null || arr == null ? j.progress : undefined;
      // the same colour as the trip's own flight card beside the map
      out.set(j.id, { at, color: flightStatusColor(lateForColour(lt, live.flightStatus === 'active' || live.flightStatus === 'landed' || !!up), lt.cancelled) });
    }
    return out;
  }, [journeys, warm]);

  // the flight in the air now, if there is one
  const flyingNow = journeys.find((j) => j.kind === 'flight' && air.get(j.id)?.at != null);
  // a trip that is only a flight has no hotels to show, so its airports are named, as on the Flights page
  const tagPins = routeOnly && geoStops.length ? junctionPins : airportPins;

  const bounds = useMemo(() => {
    // Home map with hotel cards: a trip spread across countries (e.g. Bangkok → Bali → Maldives) would zoom out to the
    // whole globe, so it shows the first hotel up close with its card instead
    const spanOf = (pts: Hotel[]) =>
      pts.length < 2 ? 0 : Math.max(Math.max(...pts.map((h) => h.lat as number)) - Math.min(...pts.map((h) => h.lat as number)), Math.max(...pts.map((h) => h.lng as number)) - Math.min(...pts.map((h) => h.lng as number)));
    const cardPts = hotelCards && spanOf(geoStops) > 6 ? geoStops.slice(0, 1) : geoStops;
    const allPts: { lat: number; lng: number }[] = geoSearchPins.length
      ? [...geoSearchPins]
      : [...cardPts, ...geoPlanPins, ...journeys.flatMap((j) => [j.from, j.to])].filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (!allPts.length) return { minLat: -10, maxLat: 45, minLng: -10, maxLng: 110 };
    const lats = allPts.map((h) => h.lat);
    const lngs = allPts.map((h) => h.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const { min: minLng, max: maxLng } = lngSpan(lngs);
    const padFactor = fullBleed ? 0.45 : hotelCards ? 0.5 : 0.28;
    const padLat = Math.max(hotelCards ? 0.12 : 0.35, (maxLat - minLat) * padFactor);
    const padLng = Math.max(hotelCards ? 0.12 : 0.35, (maxLng - minLng) * padFactor);
    return {
      minLat: minLat - padLat,
      // room above the pins for the hotel cards
      maxLat: maxLat + padLat * (hotelCards ? 2.2 : 1),
      minLng: minLng - padLng,
      maxLng: maxLng + padLng,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoStops, geoSearchPins, fullBleed, journeys, hotelCards, geoPlanPins.map((p) => p.id).join('|')]);

  // expo-maps (iOS) turns zoom into a square region 360/2^zoom degrees tall: a trip spanning half the world (London →
  // Maldives) asked for ~151° at 21°N, which runs past the North Pole, so MapKit threw the camera away and the globe
  // stayed on North America. Zoom out only as far as keeps the region on the globe.
  const onGlobe = (c: { coordinates: { latitude: number; longitude: number }; zoom: number }) => {
    if (!IOS) return c;
    const room = 2 * (90 - Math.min(80, Math.abs(c.coordinates.latitude))) - 4;
    const minZoom = Math.log2(360 / room);
    return c.zoom >= minZoom ? c : { ...c, zoom: minZoom };
  };
  /** the longitude span across the map the last trip fit asked for (the plates' grouping uses it until the camera reports) */
  const fitSpanRef = useRef<number | null>(null);
  const camera = useMemo(() => onGlobe(sameWorld(planeInView(rawCamera()))), [geoStops, flyingNow?.id, geoSearchPins, focusHotel, here?.lat, here?.lng, hereHotel?.id, bounds, journeys.length, hotelCards, logoPins, coverRight, coverTop, coverBottom, mapSize.w, mapSize.h, fitView, globeSpan, zoomFix, mkSafe, coverPanel?.w, coverPanel?.h, plateReach, btnBoxes.fly?.y, btnBoxes.fly?.x, legalInset, leadingInset, routeOnly]);
  /** stops sitting almost on top of each other (e.g. several Bali hotels on a region-wide map) share one pin,
   *  so their labels don't overlap: "2–4 · 93%" instead of three stacked pins */
  // the zoom the map is really showing, in half steps (so a pan doesn't regroup the pins): two stops 1° apart are far
  // apart on a city map but one pill on a whole-region Home map (Oliver 11 Dec: two 99% pins sat on top of each other)
  const shownZoom = liveCam ? Math.round(liveCam.zoom * 2) / 2 : null;
  // the longitude span MapKit reports across the map (in quarter steps of doubling), which on its globe is what the
  // plates' size compares with: the zoom number alone took the folded Duo's two Thailand plates for apart (12 Dec)
  const shownDeltaStep = liveCam?.lngDelta ? Math.round(Math.log2(liveCam.lngDelta) * 4) / 4 : null;
  // the stops that shared a plate last time stay together until they are clear by a margin (x1.25), so a small zoom
  // doesn't flip them back and forth
  const groupedRef = useRef<{ key: string; pairs: Set<string> }>({ key: '', pairs: new Set() });
  const stopPins = useMemo(() => {
    if (!geoStops.length) return [] as { h: Hotel; nums: number[]; odds: (number | null)[] }[];
    const lats = geoStops.map((h) => h.lat as number);
    const lngs = geoStops.map((h) => h.lng as number);
    const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lngs) - Math.min(...lngs), 0.01);
    // a label pill is ~15% of the stops' spread, or ~76 pt of the map as it is shown, whichever is wider
    const W = mapSize.w;
    const shownSpan = shownZoom != null && W > 10 ? (IOS ? 360 / Math.pow(2, shownZoom) : (360 * W) / (256 * Math.pow(2, shownZoom))) : 0;
    const near = Math.max(span * 0.15, W > 10 ? (shownSpan * 76) / W : 0);
    // with logo plates, two stops share one plate whenever their plates would touch on screen at the zoom shown: a plate
    // is far wider than tall (~200 x 54 pt, compact ~120 x 40), so the square test above let wide plates overlap
    const mercY = (a: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, a)) * Math.PI) / 360));
    const plateW = (h: Hotel) => {
      const b = plateBoxFor({ id: h.id, brand: h.brand, name: h.name, pct: 99 });
      return compactPlates ? Math.round(b.w * 0.62) + 22 : b.w + 30;
    };
    const plateH = compactPlates ? 48 : Math.max(52, plateBoxFor({ id: '', name: '' }).up);
    // before the map reports its camera (it may not, until it is touched), the span the trip fit asked for
    const seenSpan = shownDeltaStep != null ? Math.pow(2, shownDeltaStep) : shownSpan > 0 ? shownSpan : fitSpanRef.current ?? 0;
    // MapKit's reported span covers its own safe area only: the side panel's leading inset and the side safe areas are
    // outside it (folded Duo on its side: 19.5 deg reported across 255 pt, the whole 678 pt map showing ~55 deg, 12 Dec)
    const spanW = IOS && shownDeltaStep != null ? Math.max(120, W - safe.left - safe.right - leadingInset) : W;
    const ppd = platesOn && seenSpan > 0 && W > 10 ? spanW / seenSpan : 0;
    const tripKey = geoStops.map((h) => h.id).join(',');
    const before = groupedRef.current.key === tripKey ? groupedRef.current.pairs : new Set<string>();
    const touches = (a: Hotel, b: Hotel) => {
      const k = before.has(`${a.id}|${b.id}`) ? 1.25 : 1;
      const dLat = Math.abs((a.lat as number) - (b.lat as number));
      const dLng = Math.abs((a.lng as number) - (b.lng as number));
      // (with plates, only the plates' own size on screen decides: the ~76 pt square rule merged Bangkok into Khao Yai's
      // plate on the open Duo, 12 Dec, with both plates well apart)
      if (!ppd) return dLat < near && dLng < near;
      if (dLat < span * 0.02 && dLng < span * 0.02) return true;
      const dx = Math.min(dLng, 360 - dLng) * ppd;
      const dy = (Math.abs(mercY(a.lat as number) - mercY(b.lat as number)) * 180 * ppd) / Math.PI;
      // a plate stands on its pointer, so the lower plate covers the upper one's pointer once they are closer than a
      // plate's full height, pointer included (plateBoxFor's up)
      return dx < ((plateW(a) + plateW(b)) / 2 + 6) * k && dy < (plateH + 6) * k;
    };
    // a grouped plate shows the first stop's logo, so it shows that hotel's own StayOdds too (final QA 12 Dec: "2–4" had
    // St. Regis's logo with The Sira's 96%); odds[0] is that hotel's
    const pins: { h: Hotel; nums: number[]; odds: (number | null)[] }[] = [];
    geoStops.forEach((h, i) => {
      const o = computeStayOdds(h).greatStayOdds;
      const hit = pins.find((p) => touches(p.h, h));
      if (hit) {
        hit.nums.push(i + 1);
        hit.odds.push(o);
      } else pins.push({ h, nums: [i + 1], odds: [o] });
    });
    const pairs = new Set<string>();
    pins.forEach((p) => p.nums.slice(1).forEach((n) => pairs.add(`${p.h.id}|${geoStops[n - 1].id}`)));
    groupedRef.current = { key: tripKey, pairs };
    return pins;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoStops, shownZoom, shownDeltaStep, mapSize.w, platesOn, compactPlates, safe.left, safe.right, leadingInset]);

  /** a middle worked out across the date line can lie past 180: Apple throws such a camera away */
  function sameWorld(cam: ReturnType<typeof cameraFor>): ReturnType<typeof cameraFor> {
    return { ...cam, coordinates: { ...cam.coordinates, longitude: ((((cam.coordinates.longitude + 180) % 360) + 360) % 360) - 180 } };
  }

  /** Google's flat map can't go out far enough for a long flight on half an open phone, and both ends ran off it: the plane
   *  (or where the flight is going) stays well inside, and the rest of the line runs off, as on the Flights page */
  function planeInView(cam: ReturnType<typeof cameraFor>): ReturnType<typeof cameraFor> {
    if (IOS || focusHotel || (geoStops.length && !flyingNow) || geoSearchPins.length || mapSize.w < 10) return cam;
    const j = flyingNow ?? journeys.find((x) => x.kind === 'flight');
    if (!j) return cam;
    const degPerPt = 360 / (256 * 2 ** Math.max(cam.zoom, Math.log2((Math.max(mapSize.w, mapSize.h) * PixelRatio.get()) / 256)));
    const at = routePoint(j.from, j.to, air.get(j.id)?.at ?? 1);
    // (a trip with hotels is framed on what is left of the flight, the rest on the whole of it)
    const wide = (geoStops.length ? [{ lat: at.latitude, lng: at.longitude }, j.to] : smoothFlightPath(j.from, j.to)).map((p) => ((p.lng - j.from.lng + 540) % 360) - 180);
    if ((Math.max(...wide) - Math.min(...wide)) / degPerPt < mapSize.w * 0.85) return cam;
    const x = mapSize.w / 2 + (((at.longitude - cam.coordinates.longitude + 540) % 360) - 180) / degPerPt;
    const keep = Math.max(mapSize.w * 0.3, Math.min(mapSize.w * 0.7, x));
    return { ...cam, coordinates: { ...cam.coordinates, longitude: ((cam.coordinates.longitude + (x - keep) * degPerPt + 540) % 360) - 180 } };
  }

  function rawCamera() {
    askedSpanRef.current = null;
    if (
      focusHotel &&
      typeof focusHotel.lat === 'number' &&
      typeof focusHotel.lng === 'number' &&
      Number.isFinite(focusHotel.lat) &&
      Number.isFinite(focusHotel.lng)
    ) {
      return {
        coordinates: { latitude: focusHotel.lat, longitude: focusHotel.lng },
        zoom: 12.5,
      };
    }
    const allPts = geoSearchPins.length ? geoSearchPins : geoStops;
    // one hotel: centred at street-ish zoom, but still moved clear of the search bar and pills above it (Oliver 11 Dec:
    // The Reykjavik EDITION's logo pin sat under the search bar on the folded Duo in landscape)
    const single = allPts.length === 1 && !journeys.length;
    if (fitView && mapSize.w > 0 && mapSize.h > 0 && !single) {
      // a day with a long flight (the journal's day 1, London to Bangkok) opened on a whole continent: frame the day's
      // hotels with a region round them and let the route run in from the edge (final test 12 Dec)
      let fitBox = bounds;
      const hs = geoStops.filter((h) => Number.isFinite(h.lat as number) && Number.isFinite(h.lng as number));
      if (journeys.length && hs.length) {
        const hl = hs.map((h) => h.lat as number);
        const hg = hs.map((h) => h.lng as number);
        const hb = { minLat: Math.min(...hl), maxLat: Math.max(...hl), minLng: Math.min(...hg), maxLng: Math.max(...hg) };
        const spanH = Math.max(hb.maxLat - hb.minLat, hb.maxLng - hb.minLng);
        const spanAll = Math.max(bounds.maxLat - bounds.minLat, bounds.maxLng - bounds.minLng);
        if (spanAll > Math.max(8, spanH * 4)) {
          const pad = Math.max(1.2, spanH * 0.4);
          fitBox = { minLat: hb.minLat - pad * 0.7, maxLat: hb.maxLat + pad * 0.7, minLng: hb.minLng - pad, maxLng: hb.maxLng + pad };
        }
      }
      // the logo plate rises ~76 pt above its point and is ~140 pt wide: room for it on every side, the summary pill below,
      // and the panels laid over the map (iPad Home: the flight and hotel panel covered the trip's pins, QA 12 Dec)
      const cam = cameraForView(fitBox, mapSize.w, mapSize.h, { top: 58 + (logoPins ? 70 : 0), bottom: 58, left: logoPins ? 74 : 24, right: (logoPins ? 74 : 24) + (mapSize.w > coverRight + 200 ? coverRight : 0) }, 12);
      if (IOS && geoStops.length) {
        // a narrow map (the Duo's journal page) can't shrink the globe enough for a long flight (London to Bangkok needs
        // ~100 degrees, a 466 pt page shows ~75): the day's hotels stay in view and the route runs in from the edge,
        // rather than the middle of the flight (final QA 12 Dec: the page showed Europe and never Mu Si)
        const W = mapSize.w;
        const H = mapSize.h;
        const ppd = globeSpan && globeSpan.w === W && globeSpan.h === H ? W / globeSpan.span : 6.2;
        const visLng = W / ppd;
        if (fitBox.maxLng - fitBox.minLng + 160 / ppd > visLng) {
          const hl = geoStops.map((h) => h.lat as number);
          const hg = geoStops.map((h) => h.lng as number);
          const mLng = 90 / ppd;
          let lng = cam.coordinates.longitude;
          lng = Math.max(Math.max(...hg) + mLng - visLng / 2, Math.min(Math.min(...hg) - mLng + visLng / 2, lng));
          const cos = Math.cos((cam.coordinates.latitude * Math.PI) / 180);
          const visLat = (H * cos) / ppd;
          let lat = cam.coordinates.latitude;
          lat = Math.max(Math.max(...hl) + (100 * cos) / ppd - visLat / 2, Math.min(Math.min(...hl) - (80 * cos) / ppd + visLat / 2, lat));
          return { coordinates: { latitude: Math.max(-70, Math.min(70, lat)), longitude: ((lng + 540) % 360) - 180 }, zoom: appleZoomFor(cam.zoom, W, H, lat) };
        }
      }
      return IOS ? { ...cam, zoom: appleZoomFor(cam.zoom, mapSize.w, mapSize.h, cam.coordinates.latitude) } : cam;
    }
    // a tile map with logo plates and nothing laid over its top or bottom, maybe a panel on its right (iPad Home: the
    // flight and check-in panel, QA 12 Dec: Bali's "2–4" plate sat under it). The rough zoom + slide below misjudged how far a wide panel reaches,
    // so fit the stops properly into the open part left of it, with room for the logo plates (~140 pt wide, ~76 pt tall)
    if (logoPins && !hotelCards && !fullBleed && !fillParent && !coverTop && !coverBottom && !single && mapSize.w > coverRight + 240 && mapSize.h > 220) {
      const cam = cameraForView(bounds, mapSize.w, mapSize.h, { top: 58 + 70, bottom: 58, left: 74, right: coverRight + 74 }, 12);
      // zoomed right out (a trip across half the world on a narrow map, iPad portrait) the globe can't shrink any further,
      // and the slide away from the panel would turn the stops round the far side of it: keep the centre on the trip
      const lng = Math.max(bounds.minLng, Math.min(bounds.maxLng, cam.coordinates.longitude));
      const fitted = { ...cam, coordinates: { ...cam.coordinates, longitude: lng } };
      return IOS ? { ...fitted, zoom: appleZoomFor(cam.zoom, mapSize.w, mapSize.h, cam.coordinates.latitude) } : fitted;
    }
    // the full-screen trip map (phone Trips tab) with the search bar and pills over its top and the sheet over its
    // foot: fit the stops themselves, plates and all, into the open band between them at the sheet's current height.
    // Framing every flight's airport too (London → Bali) centred the globe on India and pushed the Capella and St. Regis
    // plates off the right edge (QA 12 Dec, iPhone 17); the flights' lines still run off towards their airports.
    // out and about near tonight's hotel: frame where you are and the hotel, close enough to see the streets round you
    const nearPts = here && hereHotel && Number.isFinite(hereHotel.lat as number) && Number.isFinite(hereHotel.lng as number) ? [{ lat: here.lat, lng: here.lng }, { lat: hereHotel.lat as number, lng: hereHotel.lng as number }] : null;
    // (on the way there, the plane and where it is going: the hotels' own streets showed no plane at all, 30 Dec 2026)
    const plane = flyingNow ? routePoint(flyingNow.from, flyingNow.to, air.get(flyingNow.id)?.at ?? 0) : null;
    const stopPts = nearPts ?? (plane && flyingNow && geoStops.length && routeOnly ? [{ lat: plane.latitude, lng: plane.longitude }, { lat: flyingNow.to.lat, lng: flyingNow.to.lng }] : null) ?? [...geoStops.filter((h) => Number.isFinite(h.lat as number) && Number.isFinite(h.lng as number)), ...(routeOnly && geoStops.length ? geoPlanPins.filter((p) => geoStops.some((h) => Math.abs((h.lat as number) - p.lat) < 25 && Math.abs((((h.lng as number) - p.lng + 540) % 360) - 180) < 35)) : [])];
    // (the trip's own map also takes in the hotels booked elsewhere, or one in the next city was off the edge; one a continent away would push the trip's own hotels off instead)
    // (routeOnly: the same fit for the numbered pins, which are small; a side panel counts as cover too)
    if ((logoPins || routeOnly) && !hotelCards && (fullBleed || fillParent) && !geoSearchPins.length && stopPts.length >= 1 && (coverTop > 0 || coverBottom > 0 || (routeOnly && !!coverPanel)) && mapSize.w > coverRight + 200 && mapSize.h > coverTop + coverBottom + 60) {
      const lats = stopPts.map((h) => h.lat as number);
      const lngs = stopPts.map((h) => h.lng as number);
      const sb = { minLat: Math.min(...lats), maxLat: Math.max(...lats), minLng: Math.min(...lngs), maxLng: Math.max(...lngs) };
      if (sb.maxLng - sb.minLng < 180) {
        // plates are ~140 pt wide on their point and rise ~76 pt above it (badge included); wider name plates count too
        // Worked out in the same terms as project() (the visible longitude span across the map's width), at the zoom the
        // map will really use: the globe can't shrink past its smallest size, and a slide worked out at a zoom it never
        // reaches threw the stops far south (and cameraForView's 120 pt floor on the open height zoomed in too far for
        // the short band left above the sheet at mid)
        const W = mapSize.w;
        const H = mapSize.h;
        const merc = (a: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, a)) * Math.PI) / 360));
        // one hotel (Oliver's Iceland trip, flight tomorrow): town zoom, in the middle of the biggest open box. It used to be
        // centred on the whole map, its plate under the search bar and trip pills (folded Duo on its side, 12 Dec 14:36)
        const oneStop = stopPts.length === 1;
        const midLat = (sb.minLat + sb.maxLat) / 2;
        const midLng = (sb.minLng + sb.maxLng) / 2;
        // longitude span across the width that fits the stops both ways into the open box (k = W / span in radians on y)
        const spanFor = (c: { top: number; bottom: number; left: number; right: number }) => {
          const visW = Math.max(60, W - c.left - c.right);
          const visH = Math.max(40, H - c.top - c.bottom);
          return Math.max(((sb.maxLng - sb.minLng) * W) / (visW * 0.9), ((merc(sb.maxLat) - merc(sb.minLat)) * W * 180) / Math.PI / (visH * 0.9), oneStop ? (360 * W) / (256 * 2 ** 11) : 0.02);
        };
        // 16 pt clear of the edge, not 6: a wide name plate (The Retreat Koh Chang, Duo closed landscape) touched the
        // screen's right edge (final check 12 Dec)
        const reach = plateReach;
        const pad = reach.side + 16;
        // (the side safe area counts as covered: the open Duo's clock and button column runs down the right)
        // Fly My Trip stands just above the sheet: it counts as covered too (final test 12 Dec, iPhone 17: the W plate of
        // stop 5 sat under it). A point just above it keeps its plate (which rises above the point) clear of it.
        const flyB = btnBoxes.fly && (!coverPanel || btnBoxes.fly.x >= coverPanel.w) ? btnBoxes.fly : null;
        const flyCover = flyB ? Math.max(0, H - flyB.y + 6) : 0;
        const base = { top: coverTop + reach.up + 8 + (nearPts ? (onAroundHere ? 112 : 58) : 0), bottom: Math.max(coverBottom + 14, flyCover), left: safe.left + pad, right: Math.max(coverRight, safe.right) + pad };
        // a sheet standing in the bottom-left corner (open Duo, iPad landscape): the stops go either above it or right of
        // it, whichever open box fits them closer (Oliver's open Duo: a Bangkok plate sat under the sheet)
        const boxes = coverPanel && coverPanel.w > 0 && coverPanel.h > 0
          ? [{ ...base, bottom: Math.max(base.bottom, coverPanel.h + 14) }, { ...base, left: coverPanel.w + pad }]
          : [base];
        // a strip beside the panel narrower than both plates' reach (folded Duo on its side: the panel takes over half
        // the width) is widened into the panel's side, where the nearer plate (often a narrow logo plate) still has room,
        // rather than the far one running off the screen's edge (final check 12 Dec, The Retreat Koh Chang)
        for (let i = 0; i < boxes.length; i++) {
          const room = W - boxes[i].left - boxes[i].right;
          // widened evenly (as far as the screen's own edge allows), so a lone plate stays in the middle of the strip: all
          // into the panel's side put Oliver's one-stop trip half under the panel (folded Duo on its side, 12 Dec 14:36)
          if (room < 56) {
            const d = 56 - room;
            const r = Math.max(Math.max(coverRight, safe.right) + 16, boxes[i].right - d / 2);
            boxes[i] = { ...boxes[i], right: r, left: boxes[i].left - (d - (boxes[i].right - r)) };
          }
        }
        // the widest the map can really show: onGlobe's widest region, and on iPhone and iPad the globe's smallest size
        const room = 2 * (90 - Math.min(80, Math.abs(midLat))) - 4;
        const widest = IOS ? Math.min(room, globeSpan && globeSpan.w === W && globeSpan.h === H ? globeSpan.span : room) : 300;
        // when neither box beside the sheet can hold the stops at the globe's smallest size (open Duo, a trip across the
        // Indian Ocean), the whole open map is used instead, so plates don't end up under the trip pills (final QA 12 Dec)
        // (not beside the Trips card's full-height side panel: the whole map is under it there, and the trip went half
        // under the card on iPad; the box right of it is used, the globe as small as it goes)
        // (a box that leaves only a sliver open is never picked: on the folded Duo on its side the strip above the Trips
        // panel is ~60 pt tall, and a world-scale trip "fitted" there rolled the globe so the Maldives plate went under
        // the panel, 12 Dec)
        const roomy = boxes.filter((b) => Math.min(W - b.left - b.right, H - b.top - b.bottom) >= 50);
        if (roomy.length && roomy.length < boxes.length) boxes.splice(0, boxes.length, ...roomy);
        const pickFrom = coverPanel && !routeOnly ? [...boxes, base] : boxes;
        const fits = boxes.filter((b) => spanFor(b) <= widest);
        const openSide = (c: { top: number; bottom: number; left: number; right: number }) => Math.min(W - c.left - c.right, H - c.top - c.bottom);
        const cover = { ...(oneStop
          ? boxes.reduce((a, b) => (openSide(b) > openSide(a) ? b : a))
          : (fits.length ? fits : pickFrom).reduce((a, b) => (spanFor(b) < spanFor(a) ? b : a))) };
        // a lone plate beside the panel goes in the middle of the strip right of it (its width is the same either side)
        if (oneStop && coverPanel && cover.left > coverPanel.w * 0.6) Object.assign(cover, { left: coverPanel.w + 28, right: Math.max(coverRight, safe.right) + 4 });
        let span = spanFor(cover);
        if (IOS) {
          span = Math.min(span, room);
          askedSpanRef.current = span;
          // the globe can't shrink to that: work at the widest it really shows
          span = Math.min(span, widest);
        } else {
          span = Math.min(span, 300);
        }
        fitSpanRef.current = span;
        const k = W / ((span * Math.PI) / 180);
        // put the stops' middle in the middle of the open band. MapKit puts the camera's centre in the middle of its own
        // safe area (status bar, tab bar and the sheet's shared bottom inset off), not of the view: with the sheet up
        // that sat ~130 pt above the middle and the plates went under the search bar
        const mk = IOS ? { top: mkSafe?.top ?? safe.top, bottom: (mkSafe?.bottom ?? safe.bottom) + currentMapBottomInset() } : { top: 0, bottom: 0 };
        const offY = (cover.top - cover.bottom) / 2 - (mk.top - mk.bottom) / 2;
        // (the side safe area too: the open Duo's clock column on the right moves MapKit's centre left)
        // (and the side panel's leading inset, which moves it right)
        const offX = (cover.left - cover.right) / 2 - (IOS ? (safe.left + currentMapLeadingInset() - safe.right) / 2 : 0);
        const latC = (Math.atan(Math.sinh(merc(midLat) + offY / k)) * 180) / Math.PI;
        const lngC = midLng - (offX * span) / W;
        // the zoom number that gives that scale: MapKit fits a square region into its safe area, so on a wide map (the
        // open Duo, iPad landscape) the height decides it, not the width (appleZoomFor works that out)
        const tileZoom = Math.log2((360 * W) / (256 * span));
        const zoom = IOS ? appleZoomFor(tileZoom, Math.max(120, W - safe.left - safe.right - currentMapLeadingInset()), Math.max(120, H - mk.top - mk.bottom), latC) : tileZoom;
        const fix = IOS && zoomFix && zoomFix.w === W && zoomFix.h === H ? zoomFix.dz : 0;
        return { coordinates: { latitude: Math.max(-80, Math.min(80, latC)), longitude: ((lngC + 540) % 360) - 180 }, zoom: Math.min(zoom + fix, IOS ? 14 : 12) };
      }
    }
    // (one hotel with the journal's day plans round it: framed on the hotel and the plans together, a little closer in)
    const planBox = single && geoPlanPins.length
      ? (() => {
          const pts = [...geoPlanPins, { lat: allPts[0].lat as number, lng: allPts[0].lng as number }];
          const la = pts.map((q) => q.lat);
          const lo = pts.map((q) => q.lng);
          return { minLat: Math.min(...la), maxLat: Math.max(...la), minLng: Math.min(...lo), maxLng: Math.max(...lo) };
        })()
      : null;
    const base0 = planBox
      ? {
          coordinates: { latitude: (planBox.minLat + planBox.maxLat) / 2, longitude: (planBox.minLng + planBox.maxLng) / 2 },
          zoom: Math.max(11, Math.min(16, Math.log2((360 * Math.max(200, mapSize.w)) / (256 * Math.max(0.01, (planBox.maxLng - planBox.minLng) * 1.5, (planBox.maxLat - planBox.minLat) * 1.7))))),
        }
      : single ? { coordinates: { latitude: allPts[0].lat, longitude: allPts[0].lng }, zoom: 11 } : cameraFor(bounds);
    // a route across a hemisphere (Reykjavik to Thailand) on MapKit's globe: its middle is the centre, but the globe
    // squeezes and turns away the far ends, so the hotel at one end hung half off the edge (final QA 12 Dec, Duo tent:
    // "99%" cut at the right). Keep the trip's hotels within ~40 degrees of the centre; the flight's far end can turn away.
    const base = (() => {
      if (!IOS || single || !geoStops.length || bounds.maxLng - bounds.minLng < 80) return base0;
      const hg = geoStops.map((h) => h.lng as number);
      const hl = geoStops.map((h) => h.lat as number);
      const { latitude, longitude } = base0.coordinates;
      const lng = Math.max(Math.max(...hg) - 40, Math.min(Math.min(...hg) + 40, longitude));
      const lat = Math.max(Math.max(...hl) - 35, Math.min(Math.min(...hl) + 35, latitude));
      return { ...base0, coordinates: { latitude: lat, longitude: lng } };
    })();
    if (hotelCards && coverRight > 0 && mapSize.w > coverRight + 120) {
      // keep the stops in the open part of the map, left of the panel: zoom out to fit it, then slide the centre right
      const W = mapSize.w;
      const free = W - coverRight;
      const zoom = base.zoom - Math.log2(W / free);
      const lngSpan = IOS ? 360 / Math.pow(2, zoom) : (360 * W) / (256 * Math.pow(2, zoom));
      return { ...base, zoom, coordinates: { ...base.coordinates, longitude: base.coordinates.longitude + (lngSpan * coverRight) / W / 2 } };
    }
    // logo pins stand on their point, so the plate (~52 pt) rises above it: leave that much under the top cover too,
    // or the topmost hotel's logo tucks under the flight strip (folded Duo, Oliver 9 Dec)
    // (76 pt: the plate plus its number badge; 52 left the EDITION logo under the flight clock, Oliver 11 Dec)
    const topRoom = coverTop > 0 ? coverTop + (logoPins ? 76 : 0) : 0;
    const rightRoom = coverRight > 0 && mapSize.w > coverRight + 160 ? coverRight + (logoPins ? 90 : 0) : 0;
    if (!hotelCards && (topRoom > 0 || coverBottom > 0 || rightRoom > 0) && mapSize.h > topRoom + coverBottom + 100 && mapSize.w > 0) {
      // fit the stops into the open box between the top cards, the sheet and the phone's right-hand column, then
      // slide them into its middle
      const H = mapSize.h;
      const W = mapSize.w;
      const free = H - topRoom - coverBottom;
      const zoom = base.zoom - Math.max(Math.log2(H / free), rightRoom ? Math.log2(W / (W - rightRoom)) : 0);
      const lngSpan = IOS ? 360 / Math.pow(2, zoom) : (360 * W) / (256 * Math.pow(2, zoom));
      const latPerPx = (lngSpan / W) * Math.cos((base.coordinates.latitude * Math.PI) / 180);
      const shiftPx = (coverBottom - topRoom) / 2; // the band's middle sits this far above the screen's middle
      // A long trip (London → Tokyo) is zoomed far out, where this slide ran to tens of degrees and dropped the camera
      // on Antarctica. Keep the slide inside the trip's own box, and don't slide at all once the whole world is in view.
      const lat0 = base.coordinates.latitude;
      const slid = zoom < 3 ? lat0 : lat0 - shiftPx * latPerPx;
      const latitude = single ? Math.max(-70, Math.min(70, slid)) : Math.max(bounds.minLat, Math.min(bounds.maxLat, Math.max(-70, Math.min(70, slid))));
      const lngShift = rightRoom ? (Math.min(lngSpan, 180) * rightRoom) / W / 2 : 0;
      return { ...base, zoom, coordinates: { latitude: Number.isFinite(latitude) ? latitude : lat0, longitude: base.coordinates.longitude + lngShift } };
    }
    return base;
  }

  const initialCameraRef = useRef(camera);

  const stopKey = `${geoStops.map((h) => h.id).join(',')}|${geoSearchPins.map((h) => h.id).join(',')}|${focusHotel?.id || ''}|${journeys.map((j) => j.id).join(',')}|${flyingNow?.id || ''}${routeOnly ? `|${geoPlanPins.map((p) => p.id).join(',')}` : ''}`;

  const [tourIdx, setTourIdx] = useState<number | null>(null);
  const tourTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTour = useCallback(
    (resetOverview = true) => {
      if (tourTimerRef.current) {
        clearTimeout(tourTimerRef.current);
        tourTimerRef.current = null;
      }
      setTourIdx(null);
      lastFlyRef.current = null;
      if (hopTimerRef.current) {
        clearTimeout(hopTimerRef.current);
        hopTimerRef.current = null;
      }
      if (resetOverview && mountedRef.current) {
        try {
          if (IOS) {
            Promise.resolve(appleRef.current?.setCameraPosition(camera)).catch(() => {});
          } else {
            Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 700 })).catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    },
    [camera]
  );

  const stillMotion = useReduceMotion();
  const stillRef = useRef(stillMotion);
  stillRef.current = stillMotion;
  // where the flyover camera last landed, so long hops (Bangkok → Bali) can rise up, cross and drop in quickly
  const lastFlyRef = useRef<{ lat: number; lng: number } | null>(null);
  const hopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (hopTimerRef.current) clearTimeout(hopTimerRef.current);
  }, []);

  const flyToStop = useCallback(
    (idx: number) => {
      const target = geoStops[idx];
      if (!target || !mountedRef.current) return;
      const still = stillRef.current;
      const flyCam = {
        coordinates: { latitude: target.lat, longitude: target.lng },
        // 12 rather than street level: far fewer satellite tiles to stream, so each stop lands quickly
        zoom: 10.8,
      };
      const setCam = (cam: { coordinates: { latitude: number; longitude: number }; zoom: number }, ms: number) => {
        try {
          if (IOS) {
            Promise.resolve(appleRef.current?.setCameraPosition(onGlobe(cam))).catch(() => {});
          } else {
            Promise.resolve(googleRef.current?.setCameraPosition({ ...cam, duration: still ? 1 : ms })).catch(() => {});
          }
        } catch {
          // ignore
        }
      };
      if (still) {
        // Reduce Motion: no rise-and-drop between stops, the flyover steps straight to each hotel
        lastFlyRef.current = { lat: target.lat as number, lng: target.lng as number };
        setCam(flyCam, 1);
        return;
      }
      if (hopTimerRef.current) {
        clearTimeout(hopTimerRef.current);
        hopTimerRef.current = null;
      }
      const from = lastFlyRef.current;
      lastFlyRef.current = { lat: target.lat as number, lng: target.lng as number };
      // a long hop at street zoom makes the map stream thousands of tiles and crawl for minutes (Android):
      // pull out to see both places, then drop into the next hotel, about 2 seconds in all
      const span = from ? Math.max(Math.abs(from.lat - (target.lat as number)), Math.abs(from.lng - (target.lng as number))) : 0;
      if (from && span > 2.5) {
        const mid = { latitude: (from.lat + (target.lat as number)) / 2, longitude: (from.lng + (target.lng as number)) / 2 };
        // jump straight out (no slow pull-back), then a short glide into the next hotel
        const outZoom = Math.max(2, Math.min(4.5, Math.log2(360 / (span * 1.8))));
        setCam({ coordinates: mid, zoom: outZoom }, 1);
        hopTimerRef.current = setTimeout(() => {
          hopTimerRef.current = null;
          if (mountedRef.current) setCam(flyCam, 420);
        }, 120);
        return;
      }
      if (!from) {
        // first stop: snap close to it, then a short glide in (a long zoom from the whole-trip view crawls)
        setCam({ coordinates: flyCam.coordinates, zoom: 7 }, 1);
        hopTimerRef.current = setTimeout(() => {
          hopTimerRef.current = null;
          if (mountedRef.current) setCam(flyCam, 420);
        }, 120);
        return;
      }
      setCam(flyCam, 420);
    },
    [geoStops]
  );

  const startTour = useCallback(() => {
    if (geoStops.length < 2) return;
    // no haptics during the flyover: a buzz at every stop gets annoying
    setTourIdx(0);
  }, [geoStops.length]);

  // the card's Fly My Trip (routeOnly): each new request starts the flyover, or stops one that's running
  const flyReqRef = useRef(flyRequest);
  useEffect(() => {
    if (flyReqRef.current === flyRequest) return;
    flyReqRef.current = flyRequest;
    if (tourIdx !== null) {
      selectionTick();
      stopTour(true);
    } else startTour();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyRequest]);
  const touring = tourIdx !== null;
  useEffect(() => {
    onTourChange?.(touring);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touring]);

  useEffect(() => {
    if (tourIdx === null) return;
    if (!geoStops.length || tourIdx >= geoStops.length) {
      stopTour(true);
      return;
    }
    flyToStop(tourIdx);
    tourTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setTourIdx((prev) => (prev === null ? null : prev + 1));
    }, 2300);
    return () => {
      if (tourTimerRef.current) {
        clearTimeout(tourTimerRef.current);
        tourTimerRef.current = null;
      }
    };
  }, [tourIdx, geoStops.length, flyToStop, stopTour]);

  // the last view sent for these stops: dragging the card or weather lines loading change the free space a little, and
  // refitting each time made two nearby stops (Capella Bangkok, Ko Chang) zoom in and out (Oliver 14 Dec)
  const sentCam = useRef<{ key: string; lat: number; lng: number; zoom: number } | null>(null);
  // no zooming when a trip opens (Oliver 15 Dec, open Duo: the map started on the whole world, then glided in to
  // Thailand). The big trip map waits under a cover in the colour of space until its first move has landed, and a
  // switch to another trip does the same, so the trip simply appears
  const bigMap = Boolean(fullBleed || fillParent);
  const landCover = useRef(new Animated.Value(bigMap ? 1 : 0)).current;
  const landTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uncoverAfter = (ms: number) => {
    if (landTimer.current) clearTimeout(landTimer.current);
    landTimer.current = setTimeout(() => {
      if (mountedRef.current) Animated.timing(landCover, { toValue: 0, duration: 260, useNativeDriver: true }).start();
    }, ms);
  };
  useEffect(() => {
    if (!bigMap) return;
    uncoverAfter(3200); // never stay covered, whatever happens
    return () => {
      if (landTimer.current) clearTimeout(landTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (tourIdx !== null) return;
    if ((!geoStops.length && !geoSearchPins.length && !focusHotel) || !mountedRef.current) return;
    const key = `${stopKey}|${geoSearchPins.length}|${focusHotel?.id ?? ''}`;
    const c = camera as { coordinates?: { latitude?: number; longitude?: number }; zoom?: number };
    const lat = c.coordinates?.latitude ?? 0;
    const lng = c.coordinates?.longitude ?? 0;
    const zoom = c.zoom ?? 0;
    const last = sentCam.current;
    if (last && last.key === key) {
      const span = 360 / 2 ** Math.max(0, zoom);
      const dLng = Math.abs(((lng - last.lng + 540) % 360) - 180);
      // same stops: only move for a clearly different view (Oliver 14 Dec: "way too much zooming")
      if (Math.abs(zoom - last.zoom) < 1.1 && Math.abs(lat - last.lat) < span * 0.3 && dLng < span * 0.3) return;
    }
    // same stops, new space: wait for the card to settle before moving (a drag sends many sizes)
    const wait = last && last.key === key ? 350 : 0;
    const newTrip = bigMap && (!last || last.key !== key);
    if (newTrip && last) {
      landCover.stopAnimation();
      landCover.setValue(1);
    }
    const go = () => {
      if (!mountedRef.current) return;
      if (newTrip) uncoverAfter(IOS ? 1250 : 700);
      sentCam.current = { key, lat, lng, zoom };
      progCamAt.current = Date.now() + 900;
      try {
        if (IOS) {
          Promise.resolve(appleRef.current?.setCameraPosition(camera)).catch(() => {});
        } else {
          Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 550 })).catch(() => {});
        }
      } catch {
        // Ignore native view tag race on unmount
      }
    };
    const first = wait ? setTimeout(go, wait) : (go(), null);
    // MapKit drops a move sent while the last one is still gliding (the fit changes again as the logo plates are drawn
    // and their real sizes come in), which left the map on the earlier camera: send it once more when that has landed
    const again = IOS
      ? setTimeout(() => {
          if (!mountedRef.current) return;
          try {
            Promise.resolve(appleRef.current?.setCameraPosition(camera)).catch(() => {});
          } catch {}
        }, 900 + wait)
      : null;
    return () => {
      if (first) clearTimeout(first);
      if (again) clearTimeout(again);
    };
  }, [stopKey, camera, geoStops.length, geoSearchPins.length, focusHotel, tourIdx]);

  // the iPad's Trips tab builds its map while the tab is still hidden, and MapKit drops a camera move made off screen
  // (the globe sat on North America with the trip out of sight): aim at the trip again each time the screen shows
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const tourIdxRef = useRef(tourIdx);
  tourIdxRef.current = tourIdx;
  const aimNudge = useRef(0.00001);
  const [propCam, setPropCam] = useState(() => initialCameraRef.current);
  const aimAtTrip = useCallback(() => {
    if (!mountedRef.current || tourIdxRef.current !== null) return;
    progCamAt.current = Date.now();
    // a hair different each time: the native map keeps the last camera it was sent and skips one that is equal, so
    // after MapKit had lost the trip off screen (the iPad, Trips → Map tab → Trips: the globe on the Americas' night
    // side) the same camera sent again changed nothing (final check 12 Dec)
    aimNudge.current = -aimNudge.current;
    const c = cameraRef.current;
    const nudged = c.coordinates
      ? { ...c, coordinates: { ...c.coordinates, longitude: (c.coordinates.longitude ?? 0) + aimNudge.current } }
      : c;
    // also through the cameraPosition prop: after a tab switch on the iPad the native map can be rebuilt (it came back on
    // MapKit's default view of the Americas) and the ref's setCameraPosition then reaches the old copy, not the map on
    // screen; a changed prop always reaches the one on screen
    if (IOS) setPropCam(nudged);
    try {
      if (IOS) Promise.resolve(appleRef.current?.setCameraPosition(nudged)).catch(() => {});
      else Promise.resolve(googleRef.current?.setCameraPosition({ ...cameraRef.current, duration: 1 })).catch(() => {});
    } catch {
      // ignore
    }
  }, []);
  // sent twice: MapKit drops a move made while the screen is still fading in (final test 12 Dec, iPad: after a pinch,
  // Explore, Home and a switch to dark, the globe came back on the Americas with the trip out of view)
  useFocusEffect(
    useCallback(() => {
      const a = setTimeout(aimAtTrip, 120);
      const b = setTimeout(aimAtTrip, 900);
      return () => {
        clearTimeout(a);
        clearTimeout(b);
      };
    }, [aimAtTrip])
  );
  // the trip chip tapped again, the theme changed (the map redraws its style and can lose the camera), or the map
  // changed size (a Duo or foldable opened or closed: the trip sat at the right edge until the chip was tapped)
  const sizeKey = `${Math.round(mapSize.w / 40)}x${Math.round(mapSize.h / 40)}`;
  const refitFirst = useRef(true);
  useEffect(() => {
    if (refitFirst.current) {
      refitFirst.current = false;
      return;
    }
    const a = setTimeout(aimAtTrip, 60);
    const b = setTimeout(aimAtTrip, 900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [refitToken, isDark, sizeKey, legalInset, leadingInset, aimAtTrip]);

  // the window changed size (a Duo folded or opened, an iPad turned). A 3D flyover running then left the map black for
  // good on the Duo (MapKit stopped drawing after the fold, 12 Dec): the flyover stops and, once the new size has
  // settled, the map is built again on the trip's camera. Any size change also veils the map until it is back on the
  // trip, so MapKit's default view of the Americas doesn't flash up in between (iPad rotation, 12 Dec)
  const [mapEpoch, setMapEpoch] = useState(0);
  const veil = useRef(new Animated.Value(0)).current;
  const winKey = `${Math.round(winWd)}x${Math.round(winHt)}`;
  const winKeyRef = useRef(winKey);
  const remountWanted = useRef(false);
  useEffect(() => {
    if (winKeyRef.current === winKey) return;
    winKeyRef.current = winKey;
    if (!IOS || !(fullBleed || fillParent)) return;
    if (tourIdxRef.current !== null) {
      stopTour(false);
      remountWanted.current = true;
    }
    const touring = remountWanted.current;
    // an ordinary fold, unfold or turn keeps the map on screen and just aims at the trip again: the black cover and
    // remount on every size change showed black for seconds (Oliver's Duo 12 Dec 15:14). Only a flyover that was running
    // (MapKit stopped drawing after a fold mid-flyover) gets the rebuild, behind a short cover in the map's own colour
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (!touring) {
      timers.push(setTimeout(aimAtTrip, 120));
      timers.push(setTimeout(aimAtTrip, 700));
      return () => timers.forEach(clearTimeout);
    }
    veil.stopAnimation();
    veil.setValue(1);
    timers.push(setTimeout(() => {
      if (!mountedRef.current) return;
      remountWanted.current = false;
      setPropCam(cameraRef.current);
      setMapEpoch((e) => e + 1);
      timers.push(setTimeout(aimAtTrip, 120));
      timers.push(setTimeout(aimAtTrip, 700));
      timers.push(setTimeout(() => {
        if (mountedRef.current) Animated.timing(veil, { toValue: 0, duration: 120, useNativeDriver: true }).start();
      }, 150));
    }, 120));
    return () => {
      timers.forEach(clearTimeout);
      if (mountedRef.current) veil.setValue(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winKey]);

  const polylineCoords = useMemo(
    () => geoStops.map((h) => ({ latitude: h.lat, longitude: h.lng })),
    [geoStops]
  );

  // the orange route, one short line per leg: legs between stops that share one plate are left out (zoomed out, a
  // trip's stops under one "1–3" plate drew a fat orange V below it, final QA 12 Dec), and so are legs of no length.
  // One line per leg also keeps MapKit's sharp mitred corners away: a leg that turns back on itself drew a long spike
  const routeSegs = useMemo(() => {
    const groupOf = new Map<number, number>();
    stopPins.forEach((p, g) => p.nums.forEach((n) => groupOf.set(n - 1, g)));
    return polylineCoords.slice(1).flatMap((b, k) => {
      const a = polylineCoords[k];
      if (Math.abs(a.latitude - b.latitude) < 1e-5 && Math.abs(a.longitude - b.longitude) < 1e-5) return [];
      if (groupOf.has(k) && groupOf.get(k) === groupOf.get(k + 1)) return [];
      // a leg that a ground transfer already draws (airport to the Moxy) is left to the transfer: the two lines of
      // different widths on top of each other made a rough, doubled join (Oliver 19 Dec, Tromsø trip map)
      const near = (p: { lat: number; lng: number }, q: { latitude: number; longitude: number }) => Math.abs(p.lat - q.latitude) < 0.03 && Math.abs(p.lng - q.longitude) < 0.03;
      if (journeys.some((j) => j.kind !== 'flight' && ((near(j.from, a) && near(j.to, b)) || (near(j.from, b) && near(j.to, a))))) return [];
      return [{ id: k === 0 ? 'trip-route' : `trip-route:${k}`, coordinates: [a, b] }];
    });
  }, [polylineCoords, stopPins, journeys]);

  // flights (curved, great-circle), ground transfers from the airport in a thin light line
  const journeyLines = useMemo(
    () =>
      journeys.flatMap((j) => {
        // flights follow a rough usual route around closed airspace; ground transfers stay straight
        const pts = j.kind === 'flight' ? smoothFlightPath(j.from, j.to) : [j.from, j.to];
        const put = (list: { lat: number; lng: number }[]) => list.map((p) => ({ latitude: p.lat, longitude: IOS ? in180(p.lng) : p.lng }));
        const flight = j.kind === 'flight';
        // the likely flight home runs along the very same line: left out while you fly there, it muddied its colours
        if (j.estimated && journeys.some((o) => air.get(o.id)?.at != null && o.from.code === j.to.code && o.to.code === j.from.code)) return [];
        const at = flight ? air.get(j.id)?.at : undefined;
        // the airport to hotel transfer stands out too, and can be tapped for bus or car directions
        const width = flight ? (j.estimated ? 2 : 3) : 3;
        const color = flight ? (air.get(j.id)?.color ?? flightStatusColor(null)) + (j.estimated ? '73' : '') : '#E8501A';
        if (at == null) return [{ id: `journey:${j.id}`, coordinates: put(pts), color, width, flight }];
        // in the air: flown in the colour of on time or late, the rest white, cut at the plane itself (as on Flights). The
        // map keeps an old line under the same name, so a stretch that grew gets a new one
        const step = Math.round(at * 500);
        const here = alongRoute(pts, at);
        let cut = 1, best = Infinity;
        for (let q = 1; q < pts.length; q++) {
          const f = Math.abs(gone(pts, q) - at);
          if (f < best) { best = f; cut = q; }
        }
        if (gone(pts, cut) > at) cut -= 1;
        return [
          { id: `journey:${j.id}~a${step}`, coordinates: put([here, ...pts.slice(cut + 1)]), color: '#FFFFFF', width, flight },
          { id: `journey:${j.id}~f${step}${color}`, coordinates: put([...pts.slice(0, cut + 1), here]), color, width, flight },
        ].filter((l) => l.coordinates.length > 1);
      }),
    [journeys, air]
  );

  // flights in the air right now: a plane along the line, turned the way it flies
  const livePlanes = useMemo(
    () =>
      journeys
        .filter((j) => j.kind === 'flight' && air.get(j.id)?.at != null)
        .map((j) => {
          const at = air.get(j.id)?.at as number;
          const a = routePoint(j.from, j.to, Math.max(0, at - 0.01)), b = routePoint(j.from, j.to, Math.min(1, at + 0.01));
          const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
          const dx = (((b.longitude - a.longitude + 540) % 360) - 180) * (Math.PI / 180);
          return {
            id: `plane:${j.id}`,
            coordinates: routePoint(j.from, j.to, at),
            label: `✈ ${j.from.code || ''}→${j.to.code || ''} ${Math.round(at * 100)}%`,
            turn: (((Math.round((Math.atan2(dx, my(b.latitude) - my(a.latitude)) * 180) / Math.PI / 5) * 5) % 360) + 360) % 360,
          };
        }),
    [journeys, air]
  );
  const jetItems = useMemo<LogoPinItem[]>(() => livePlanes.map((p) => ({ id: p.id, name: '', jet: { turn: p.turn } })), [livePlanes]);
  const { icons: jetIcons, factory: jetFactory } = useLogoPinIcons(jetItems);

  // flights still to come (or in the air), soonest first, for the "Upcoming flights" box on the full-screen trip map
  const [flightsOpen, setFlightsOpen] = useState(false);
  // the flight card floats top-right at a readable width (phone width at most, even on the open Duo / iPad)
  // and can be dragged anywhere on the map; where it was left is remembered
  const win = useWindowDimensions();
  const cardW = Math.min(380, win.width - 24 - rightInset);
  const cardTop = safe.top + 178;
  const cardDrag = useDragOffset('stayodds_flightcard_offset_v1', {
    minX: -Math.max(0, win.width - cardW - 24 - rightInset),
    maxX: 0,
    minY: -(cardTop - safe.top - 8),
    maxY: Math.max(0, win.height - cardTop - 260),
  });
  const [flightIdx, setFlightIdx] = useState(0);
  const upcoming = useMemo(() => {
    const now = Date.now();
    return journeys
      .filter((j) => j.kind === 'flight' && j.leg && !j.estimated)
      .map((j) => ({ j, lt: legTimes(j.leg as TransportLeg, homeZone) }))
      .filter(({ lt, j }) => {
        if (lt.arrive) return lt.arrive.getTime() > now;
        if (j.leg?.date) return j.leg.date >= new Date(now - 86400000).toISOString().slice(0, 10);
        return true;
      })
      .sort((a, b) => (a.lt.depart?.getTime() ?? Infinity) - (b.lt.depart?.getTime() ?? Infinity) || String(a.j.leg?.date).localeCompare(String(b.j.leg?.date)));
  }, [journeys, homeZone]);
  // the flights have loaded and there are none: give the kept place back
  useEffect(() => {
    if (!clockPending && !upcoming.length) setClockBox(0);
  }, [clockPending, upcoming.length]);

  // the hotel a flight takes you to: the trip stop nearest its arrival airport (photo on the share card)
  const stayNear = (pt?: TripJourneyPoint | null) => {
    if (!pt || !stops.length) return null;
    let best: (typeof stops)[number] | null = null;
    let bd = Infinity;
    for (const h of stops) {
      if (typeof h.lat !== 'number' || typeof h.lng !== 'number') continue;
      const d = (h.lat - pt.lat) ** 2 + ((h.lng - pt.lng) * Math.cos((pt.lat * Math.PI) / 180)) ** 2;
      if (d < bd) { bd = d; best = h; }
    }
    // within ~300 km of the airport, else it's not where this flight goes
    return bd < 7.5 ? best : null;
  };
  const curPlanned = upcoming[Math.min(flightIdx, Math.max(upcoming.length - 1, 0))];
  // on the day, the map clock and countdown follow the live times (a delay moves departure; Oliver 11 Dec, BA800)
  const curLive = useLiveFlight((curPlanned?.j.leg as TransportLeg | undefined)?.carrier, (curPlanned?.j.leg as TransportLeg | undefined)?.date, curPlanned?.lt.depart, undefined, legEnds(curPlanned?.j.leg as TransportLeg | undefined));
  const cur = curPlanned ? { ...curPlanned, lt: applyLiveTimes(curPlanned.lt, curLive) } : curPlanned;
  // the full flight card only opens by itself from 24 hours before take-off (or in the air); before that it's a slim pill
  const curDepartMs = cur?.lt.depart?.getTime();
  const flightSoon = Boolean(cur && (typeof cur.j.progress === 'number' || (curDepartMs && curDepartMs - Date.now() < 24 * 3600000)));
  // the corner flip clock stays as it is (open or mini, the user's choice); the full card opens only on a tap
  void flightSoon;
  const flightCountdown = (() => {
    if (!cur) return '';
    if (typeof cur.j.progress === 'number') return 'in the air';
    const leg = cur.j.leg as TransportLeg;
    const ms = curDepartMs ?? (leg.date ? new Date(`${leg.date}T12:00:00`).getTime() : NaN);
    if (!Number.isFinite(ms)) return '';
    const h = (ms - Date.now()) / 3600000;
    if (cur.lt.cancelled) return 'cancelled';
    if (cur.lt.delayMin && h < 24) return `late ${cur.lt.delayMin}m · leaves ${(cur.lt.departLocal || '').split(' ')[0]}`;
    if (h < 1) return 'boarding soon';
    // it counts down to take-off, so it says so (the strip's "LANDS" is the landing time beside it), and in calendar
    // days like Home's trip card: "in 210 days" here and 211 on Home (Oliver 11 Dec, iPhone 17 Pro Max)
    // QA 12 Dec: one wording everywhere (lib/countdown): "Flight in 209 days", counted to the flight's own day
    if (h < 24) return flightInHours(h);
    return flightCountdownLabel(calendarDaysUntil(leg.date || ms)) ?? '';
  })();

  // a label halfway along each entered flight (tap it for the details)
  const flightLabels = useMemo(
    () =>
      journeys
        .filter((j) => j.kind === 'flight' && j.leg && !j.estimated && air.get(j.id)?.at == null)
        .map((j) => ({
          id: `flight:${j.id}`,
          coordinates: routePoint(j.from, j.to, 0.5),
          from: j.from,
          to: j.to,
          label: `✈ ${j.leg?.carrier || `${j.from.code || ''}→${j.to.code || ''}`}`,
        })),
    [journeys, air]
  );

  const sc = {
    border: isDark ? dkTone('#342B24') : '#F2D7C3',
    pillBg: isDark ? 'rgba(31, 27, 24, 0.94)' : floatLight(0.95),
    btnBg: isDark ? dkTone('#2B2521') : '#FFFFFF',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    deep: isDark ? '#FF7A47' : '#C2410C',
    orange: '#E8501A',
  };

  // one-time, dismissible note: routes and plane positions are worked out on the phone, not live flight tracking
  const hasFlights = journeys.some((j) => j.kind === 'flight');
  const hasLive = livePlanes.length > 0;
  const noteKey = hasLive ? 'stayodds_note_live_plane_v1' : 'stayodds_note_flight_routes_v1';
  const [noteHidden, setNoteHidden] = useState(true);
  useEffect(() => {
    if (!hasFlights) return;
    let alive = true;
    AsyncStorage.getItem(noteKey)
      .then((v) => alive && setNoteHidden(v === '1'))
      .catch(() => alive && setNoteHidden(false));
    return () => {
      alive = false;
    };
  }, [hasFlights, noteKey]);
  const dismissNote = () => {
    lightImpact();
    setNoteHidden(true);
    AsyncStorage.setItem(noteKey, '1').catch(() => {});
  };

  // when the app itself last moved the camera (mount, the fit, a refit), so its glide doesn't count as a pan
  const progCamAt = useRef(Date.now());
  // HIG Maps: panels over the map step back while you pan or zoom, then return when the map settles
  const panFade = useRef(new Animated.Value(1)).current;
  const panTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panFaded = useRef(false);
  function camMove(e: Parameters<typeof onCam>[0]) {
    onCam(e);
    if (!(fullBleed || fillParent)) return;
    // only for the person's own pan or pinch: the map's own glide to the trip (on opening, and the re-send after it)
    // ghosted the countdown panel for ~2 s with "ASIA" showing through it (final test 12 Dec, iPhone dark)
    if (Date.now() - progCamAt.current < 2200) return;
    if (!panFaded.current) {
      panFaded.current = true;
      Animated.timing(panFade, { toValue: 0.22, duration: 160, useNativeDriver: true }).start();
    }
    if (panTimer.current) clearTimeout(panTimer.current);
    panTimer.current = setTimeout(() => {
      panFaded.current = false;
      Animated.timing(panFade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    }, 650);
  }
  function onCam(e: { coordinates?: { latitude?: number; longitude?: number }; zoom?: number; longitudeDelta?: number }) {
    const lat = e?.coordinates?.latitude;
    const lng = e?.coordinates?.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number' || typeof e.zoom !== 'number' || !Number.isFinite(e.zoom)) return;
    const lngDelta = typeof e.longitudeDelta === 'number' && e.longitudeDelta > 0 ? e.longitudeDelta : undefined;
    if (IOS && lngDelta) {
      // once the camera has settled: if it shows less than the fit asked for, the globe is at its smallest
      if (settleRef.current) clearTimeout(settleRef.current);
      const asked = askedSpanRef.current;
      const sz = { w: mapSize.w, h: mapSize.h };
      settleRef.current = setTimeout(() => {
        if (!mountedRef.current || !asked || tourIdx !== null) return;
        const last = lastSettleRef.current;
        lastSettleRef.current = { asked, got: lngDelta };
        const off = lngDelta < asked * 0.9 || lngDelta > asked * 1.15;
        if (!off) return;
        // the same ask landing on the same span again after a zoom change: that is the globe's limit
        const stuck = !!last && Math.abs(last.asked - asked) < asked * 0.02 && Math.abs(last.got - lngDelta) < lngDelta * 0.04;
        const fx0 = zoomFix && zoomFix.w === sz.w && zoomFix.h === sz.h ? zoomFix : { ...sz, dz: 0, tries: 0 };
        const fx = fx0.asked != null && Math.abs(fx0.asked - asked) > asked * 0.02 ? { ...fx0, tries: 0 } : fx0;
        if (!stuck && fx.tries < 3) {
          const dz = Math.max(-2, Math.min(2, fx.dz + Math.log2(lngDelta / asked)));
          if (Math.abs(dz - fx.dz) > 0.03) {
            setZoomFix({ ...sz, dz, tries: fx.tries + 1, asked });
            return;
          }
        }
        if (lngDelta < 25 || lngDelta > asked * 0.9) return; // (a pinch in, or the flyover, isn't the globe's limit)
        setGlobeSpan((g) => (g && g.w === sz.w && g.h === sz.h && g.span >= lngDelta - 0.5 ? g : { ...sz, span: lngDelta }));
      }, 450);
    }
    setLiveCam((c) =>
      c && Math.abs(c.lat - lat) < 1e-6 && Math.abs(c.lng - lng) < 1e-6 && Math.abs(c.zoom - e.zoom!) < 1e-4 ? c : { lat, lng, zoom: e.zoom!, lngDelta }
    );
  }

  /** where a point is on the map view, from the live camera (Web Mercator, which both map kits use) */
  function project(lat: number, lng: number): { x: number; y: number } | null {
    if (!liveCam || mapSize.w < 10) return null;
    const W = mapSize.w;
    const H = mapSize.h;
    const span = liveCam.lngDelta ?? (IOS ? 360 / Math.pow(2, liveCam.zoom) : (360 * W) / (256 * Math.pow(2, liveCam.zoom)));
    if (!(span > 0)) return null;
    const dLng = ((lng - liveCam.lng + 540) % 360) - 180;
    const k = W / ((span * Math.PI) / 180);
    const my = (a: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, a)) * Math.PI) / 360));
    // MapKit puts the camera's centre in the middle of its own safe area (status bar, tab bar, the shared bottom inset),
    // not the middle of the view: labels were tested ~60 pt off where they really are, so TG917 ran under the
    // countdown bar and TG431 under a plate (final QA 12 Dec)
    const cx = IOS && mkSafe ? W / 2 + (safe.left + currentMapLeadingInset() - safe.right) / 2 : W / 2;
    const cy = IOS && mkSafe ? H / 2 + (mkSafe.top - (mkSafe.bottom + currentMapBottomInset())) / 2 : H / 2;
    const x = cx + (dLng / span) * W;
    const y = cy - (my(lat) - my(liveCam.lat)) * k;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  /** where each hotel card goes (at most 3, none overlapping, none under the right-hand panel) */
  function layoutCards(): { pin: (typeof stopPins)[number]; l: number; top: number; p: { x: number; y: number }; cardW: number; cardH: number }[] {
    const W = mapSize.w;
    const H = mapSize.h;
    if (!cardsOn || !liveCam || W < 10 || tourIdx !== null) return [];
    const compact = !hotelCards;
    const cardW = compact ? (W >= 560 ? 132 : 112) : W >= 900 ? 250 : W >= 560 ? 214 : W >= 360 ? 204 : 176;
    const cardH = compact ? (W >= 560 ? 40 : 36) : W >= 560 ? 66 : 56;
    const maxCards = compact ? 8 : 3;
    const out: { pin: (typeof stopPins)[number]; l: number; top: number; p: { x: number; y: number }; cardW: number; cardH: number }[] = [];
    for (const pin of stopPins) {
      if (out.length >= maxCards) break;
      if (!hotelCards && logoIconsRef.current[pin.h.id]) continue; // shown as a real map pin
      const p = project(pin.h.lat as number, pin.h.lng as number);
      if (!p) continue;
      // never under the top cards or the sheet
      if (p.x < 8 || p.x > W - coverRight - 8 || p.y < cardH + 20 + coverTop || p.y > H - 8 - coverBottom) continue;
      const l = Math.max(8, Math.min(W - coverRight - cardW - 8, p.x - cardW / 2));
      const top = p.y - cardH - 16;
      if (out.some((q) => Math.abs(q.l - l) < cardW + 6 && Math.abs(q.top - top) < cardH + 6)) continue;
      out.push({ pin, l, top, p, cardW, cardH });
    }
    return out;
  }

  function renderHotelCards() {
    return cardSpots.map(({ pin, l, top, p, cardW, cardH }) => {
      const h = pin.h;
      const known = pin.odds.filter((x): x is number => x != null);
      const o = (known.length ? known[0] : null);
      const logo = brandLogoSource(h.brand, h.id);
      const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
      const big = cardH > 60;
      if (!hotelCards) {
        // compact logo plate: brand logo (or the stop number + short name), StayOdds % on the right
        const shortName = h.name.split(/[,(—–-]/)[0].trim();
        return (
          <View key={`card:${h.id}`} pointerEvents="box-none" style={{ position: 'absolute', left: l, top, width: cardW }}>
            <Pressable
              onPress={() => {
                lightImpact();
                onSelectStop?.(h);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${h.name}${o != null ? `, ${o}% StayOdds` : ''}`}
              style={[styles.logoPin, { height: cardH }]}
            >
              <View style={styles.logoPinNum}><Text style={styles.logoPinNumText}>{pin.nums[0]}</Text></View>
              <View style={{ flex: 1, minWidth: 0, height: '100%', justifyContent: 'center' }}>
                {logo ? (
                  <BrandPlate brand={h.brand} hotelId={h.id} height={cardH - 16} maxWidth={Math.max(40, cardW - 84)} style={{ paddingHorizontal: 0, paddingVertical: 0, alignSelf: 'center' }} />
                ) : (
                  <Text style={styles.logoPinName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>{shortName}</Text>
                )}
              </View>
              {o != null ? <Text style={styles.logoPinPct}>{o}%</Text> : null}
            </Pressable>
            <View style={[styles.logoPinTip, { left: Math.max(10, Math.min(cardW - 22, p.x - l - 6)) }]} />
          </View>
        );
      }
      return (
        <View key={`card:${h.id}`} pointerEvents="box-none" style={{ position: 'absolute', left: l, top, width: cardW }}>
          <Pressable
            onPress={() => {
              lightImpact();
              onSelectStop?.(h);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${h.name}${o != null ? `, ${o}% StayOdds` : ''}`}
            style={styles.hotelCard}
          >
            <View style={[styles.hotelCardPhoto, { width: cardH - 12, height: cardH - 12 }]}>
              {photo ? <SafeImage source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {logo ? (
                <BrandPlate brand={h.brand} hotelId={h.id} height={big ? 14 : 12} maxWidth={big ? 64 : 52} style={{ paddingHorizontal: 0, paddingVertical: 0, marginBottom: 2 }} />
              ) : (
                <Text style={styles.hotelCardKicker} numberOfLines={1}>{pin.nums.length > 1 ? `STOPS ${pin.nums.join(' · ')}` : `STOP ${pin.nums[0]}`}</Text>
              )}
              <Text style={[styles.hotelCardName, { fontSize: big ? 14 : 12.5 }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.88}>
                {h.name}
                {pin.nums.length > 1 ? <Text style={{ color: '#8A7E72' }}>{`  +${pin.nums.length - 1}`}</Text> : null}
              </Text>
            </View>
            {o != null ? <Text style={[styles.hotelCardPct, { fontSize: big ? 22 : 18 }]}>{o}%</Text> : null}
          </Pressable>
          <View style={[styles.hotelCardTip, { left: Math.max(14, Math.min(cardW - 28, p.x - l - 8)) }]} />
        </View>
      );
    });
  }

  const pinNumLabel = (nums: number[]) =>
    nums.length === 1 ? String(nums[0]) : nums.every((v, k) => k === 0 || v === nums[k - 1] + 1) ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(',');
  // a trip across countries puts each country's flag inside its hotels' plates (one picture, not a flag pin as well)
  const multiCountry = useMemo(() => new Set(stops.map((h) => isoForCountry(h.country)).filter(Boolean)).size >= 2, [stops]);
  const logoPinItems = useMemo<LogoPinItem[]>(
    () =>
      platesOn
        ? stopPins.map(({ h, nums, odds }) => {
            const known = odds.filter((x): x is number => x != null);
            return { id: h.id, brand: h.brand, name: h.name, pct: (known.length ? known[0] : null), num: pinNumLabel(nums), compact: compactPlates, badge: multiCountry ? isoForCountry(h.country) : null };
          })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [platesOn, compactPlates, stopPins, multiCountry]
  );
  const { icons: logoIcons, factory: logoFactory } = useLogoPinIcons(logoPinItems, platesOn);
  // Android: Google Maps has no text markers (iPhone draws these pills as text annotations), so without a picture every
  // airport, plane, flight label and not-yet-ready stop showed Google's default red pin (Oliver, 9 Dec). Draw the same
  // pills as pictures; a marker is only added once its picture is ready.
  const stopPillText = (nums: number[], odds: (number | null)[], name = '') => {
    const known = odds.filter((x): x is number => x != null);
    const o = (known.length ? known[0] : null);
    const n = pinNumLabel(nums);
    // (until its plate is ready, never a bare number: the hotel's short name goes with it)
    if (routeOnly) return name ? `${n} · ${name.split(/[,(—–]/)[0].trim()}` : n;
    if (glance || (cardsOn && liveCam)) return o != null ? `${o}%` : n;
    return o != null ? `${n} · ${o}%` : n;
  };
  const pillItems = useMemo<LogoPinItem[]>(() => {
    // (on iPhone and iPad only the journal's plan numbers are drawn as pills: MapKit's own text marker is a balloon)
    if (IOS) return geoPlanPins.map((p) => ({ id: `plan:${p.id}`, name: '', pill: { text: p.label ?? String(p.num), bg: '#E8501A' } }));
    return [
      ...stopPins.map(({ h, nums, odds }) => ({ id: `stop:${h.id}`, name: '', pill: { text: String(stopPillText(nums, odds, h.name)), bg: '#E8501A' } })),
      ...airportPins.map((p) => ({ id: `airport:${p.code}`, name: '', pill: { text: String(glance ? p.code : `✈ ${p.code}`), bg: '#0B3B5C' } })),
      ...geoPlanPins.map((p) => ({ id: `plan:${p.id}`, name: '', pill: { text: p.label ?? String(p.num), bg: '#E8501A' } })),
      ...(glance ? [] : flightLabels).filter((p) => p.label).map((p) => ({ id: `pill:${p.id}`, name: '', pill: { text: String(p.label), bg: '#0284C7' } })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopPins, airportPins, livePlanes, flightLabels, glance, cardsOn, liveCam, geoPlanPins.map((p) => `${p.id}:${p.num}`).join('|')]);
  const { icons: pillIcons, factory: pillFactory } = useLogoPinIcons(pillItems, !IOS || geoPlanPins.length > 0);
  // a round flag for each country on the trip, hanging under its stops with the country's name (Oliver 15 Dec, from
  // Tripsy's visited-countries globe). Only when the map is out far enough to see whole countries: a trip across
  // countries shows them from the start, a one-country trip once you zoom out; never in the half-folded glance view
  const tripCountries = useMemo(() => {
    const by = new Map<string, { lat: number; lng: number; n: number }>();
    for (const h of stops) {
      const iso = isoForCountry(h.country);
      if (!iso || h.lat == null || h.lng == null) continue;
      const c = by.get(iso) || { lat: 0, lng: 0, n: 0 };
      c.lat += h.lat; c.lng += h.lng; c.n += 1;
      by.set(iso, c);
    }
    return [...by.entries()].map(([iso, c]) => ({ iso, lat: c.lat / c.n, lng: c.lng / c.n }));
  }, [stops]);
  // (the separate flag pins under the plates were too much on a trip map, Oliver 15 Dec: the flag now sits in the plate)
  const flagsOn: boolean = false;
  const flagItems = useMemo<LogoPinItem[]>(
    () => tripCountries.map((c) => ({ id: `flag:${c.iso}`, name: '', flag: { iso: c.iso, emoji: flagEmoji(c.iso), label: countryName(c.iso) } })),
    [tripCountries]
  );
  const { icons: flagIcons, factory: flagFactory } = useLogoPinIcons(flagItems);
  // (the flag's top at the stops' middle, so it hangs under the hotel plates, whose tips point at the hotel)
  const flagMarks = flagsOn
    ? tripCountries.filter((c) => flagIcons[`flag:${c.iso}`]).map((c) => ({ id: `flag:${c.iso}`, coordinates: { latitude: c.lat, longitude: c.lng }, title: countryName(c.iso), text: '', icon: flagIcons[`flag:${c.iso}`].ref, anchor: { x: 0.5, y: 0 } }))
    : [];
  // A hotel with a brand logo isn't put on the map until its logo picture is ready (up to 2.5 s), so the map draws
  // the logo pin first time. Apple Maps kept the quick "1" pill it drew first and ignored the swap (Oliver, 6 Dec).
  // the full-screen trip map flies in to the trip when it opens: its stop plates wait until it has arrived, instead of
  // sliding under the trip chips and the sheet on the way (final test 12 Dec, Duo tent, fin-duo-01)
  const [flyingIn, setFlyingIn] = useState(Boolean(fullBleed || fillParent));
  useEffect(() => {
    if (!flyingIn) return;
    const t = setTimeout(() => setFlyingIn(false), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [logoWaitOver, setLogoWaitOver] = useState(false);
  const logoWaitKey = stopPins.map((p) => p.h.id).join('|');
  useEffect(() => {
    setLogoWaitOver(false);
    const t = setTimeout(() => setLogoWaitOver(true), 6000);
    return () => clearTimeout(t);
  }, [logoWaitKey]);
  const waitingForLogo = (h: { id: string; brand?: string | null }) =>
    platesOn && !logoWaitOver && !logoIcons[h.id] && !!brandLogoSource(h.brand, h.id);
  logoIconsRef.current = logoIcons;
  useEffect(() => {
    // (before the pictures exist: a compact plate reaches ~45 pt each side and ~50 pt up)
    let side = compactPlates ? 45 : 70;
    let up = compactPlates ? 50 : 76;
    for (const pin of stopPins) {
      const ic = logoIcons[pin.h.id];
      if (!ic?.w || !ic?.h) continue;
      side = Math.max(side, ic.w / 2);
      up = Math.max(up, ic.h * ic.anchor.y);
    }
    // every stop's own plate counts, grouped or not: otherwise a merged plate let the fit zoom in, which split the plates,
    // which zoomed back out (folded Duo on its side, Thailand Escape, 12 Dec)
    if (platesOn) {
      for (const h of geoStops) {
        const b = plateBoxFor({ id: h.id, brand: h.brand, name: h.name, pct: 99 });
        side = Math.max(side, (compactPlates ? Math.round(b.w * 0.62) + 22 : b.w) / 2);
      }
    }
    side = Math.round(side);
    up = Math.round(up);
    setPlateReach((r) => (Math.abs(r.side - side) < 2 && Math.abs(r.up - up) < 2 ? r : { side, up }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logoIcons, stopPins, compactPlates, platesOn, geoStops]);
  // Oliver 4 Dec (Trips globe, Bali): the flight labels and airport pins piled onto each other and onto the hotel
  // pins. With the live camera, each label is placed only where it doesn't cover a hotel pin or a label already
  // placed (hotel pins first, then airports, planes in the air, flight labels); zoom in and the rest appear.
  // where each flight label really goes: slid along its own route when the middle is off screen or taken
  const labelAt = new Map<string, { latitude: number; longitude: number }>();
  const hiddenIds = (() => {
    const out = new Set<string>();
    if (!liveCam || mapSize.w < 10) return out;
    type Box = { l: number; r: number; t: number; b: number };
    const placed: Box[] = [];
    // the search bar and trip pills over the top, and the phone's column on the right, count as taken: an airport or
    // flight label under them is hidden rather than showing through (Oliver 11 Dec, open Duo: KEF under the search bar)
    if (coverTop > 0) placed.push({ l: -1e5, r: 1e5, t: -1e5, b: coverTop });
    if (coverRight > 0) placed.push({ l: mapSize.w - coverRight, r: 1e5, t: -1e5, b: 1e5 });
    // Fly My Trip and Full Map count as taken too: on iPhone with the sheet at peek the EK 653 label sat under Fly My
    // Trip (QA 12 Dec)
    for (const bt of [btnBoxes.fly, btnBoxes.full]) if (bt) placed.push({ l: bt.x, r: bt.x + bt.w, t: bt.y, b: bt.y + bt.h });
    // the flight clock laid over the map (not a strip under the pills, which coverTop already has): across a phone,
    // a card in the top-right corner of a wide map (QA 12 Dec: LHR and TG917 showed through it)
    if ((fullBleed || fillParent) && !glance && !routeOnly && !pickedJourney && upcoming.length && !flipClockStrip && clockBox > 0) {
      const ct = flipClockTop ?? safe.top + 178;
      placed.push({ l: mapSize.w < 600 ? -1e5 : mapSize.w - 12 - rightInset - 230, r: 1e5, t: ct, b: ct + clockBox });
    }
    const pillW = (text: string) => 18 + text.length * 7.6;
    const hits = (bx: Box) => placed.some((q) => bx.l < q.r + 4 && bx.r > q.l - 4 && bx.t < q.b + 3 && bx.b > q.t - 3);
    const pill = (lat: number, lng: number, text: string): Box | null => {
      const p = project(lat, lng);
      if (!p) return null;
      const w = pillW(text);
      return { l: p.x - w / 2, r: p.x + w / 2, t: p.y - 12, b: p.y + 12 };
    };
    // hotel pins always show
    for (const pin of stopPins) {
      const p = project(pin.h.lat as number, pin.h.lng as number);
      if (!p) continue;
      const ic = logoIcons[pin.h.id];
      if (ic?.w && ic?.h) {
        // padded: where MapKit's globe really draws a point can be ~25 pt from this flat estimate, and a flight label
        // half under a plate looked broken (retest 12 Dec, iPad landscape: TG431 and SQ 949 under the "2–4" plate)
        const px = 22;
        const py = 18;
        placed.push({ l: p.x - ic.w / 2 - px, r: p.x + ic.w / 2 + px, t: p.y - ic.h * ic.anchor.y - py, b: p.y + ic.h * (1 - ic.anchor.y) + py });
      } else {
        placed.push({ l: p.x - 30, r: p.x + 30, t: p.y - 12, b: p.y + 12 });
      }
    }
    // the lettered pins (a day's plans, hotels booked elsewhere) always show too: the LHR tag half covered one in London
    for (const pin of geoPlanPins) {
      const p = project(pin.lat, pin.lng);
      if (p) placed.push({ l: p.x - 34, r: p.x + 34, t: p.y - 28, b: p.y + 28 });
    }
    const tryPlace = (id: string, bx: Box | null) => {
      if (!bx) return;
      if (hits(bx)) out.add(id);
      else placed.push(bx);
    };
    // airport pills stand on their airport, so one that would run off the edge is left out rather than cut in half
    const onScreen = (bx: Box | null) => !!bx && bx.l >= 4 && bx.r <= mapSize.w - 4 && bx.t >= 2 && bx.b <= mapSize.h - 2;
    // the plane always shows, and the tags make room for it. Tags that this map never draws took room all the same, and hid
    // the plane near its airport (Oliver's Pixel fold, 30 Dec 2026: "Android no plane on the line")
    for (const pl of livePlanes) {
      const p = project(pl.coordinates.latitude, pl.coordinates.longitude);
      if (p) placed.push({ l: p.x - 18, r: p.x + 18, t: p.y - 18, b: p.y + 18 });
    }
    for (const a of tagPins) {
      const bx = pill(a.lat, a.lng, glance ? a.code || '' : `✈ ${a.code}`);
      if (!glance && bx && !onScreen(bx) && !(routeOnly && !geoStops.length)) out.add(`airport:${a.code}`);
      else tryPlace(`airport:${a.code}`, bx);
    }
    // flight labels: fully on screen with a clear gap round the others (QA 12 Dec, iPhone 17: EK 653 ran off the left
    // edge and butted against TG917). Try the route's middle first, then slide along the route towards the screen;
    // hidden only when nowhere on the line has room.
    if (!glance) {
      const W = mapSize.w;
      const H = mapSize.h;
      const gapHits = (bx: Box) => placed.some((q) => bx.l < q.r + 8 && bx.r > q.l - 8 && bx.t < q.b + 6 && bx.b > q.t - 6);
      for (const f of flightLabels) {
        let done = false;
        for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82]) {
          const at = t === 0.5 ? f.coordinates : routePoint(f.from, f.to, t);
          const bx = pill(at.latitude, at.longitude, f.label);
          if (!bx || bx.l < 8 || bx.r > W - 8 || bx.t < 4 || bx.b > H - 4 || gapHits(bx)) continue;
          placed.push(bx);
          if (t !== 0.5) labelAt.set(f.id, at);
          done = true;
          break;
        }
        if (!done) out.add(f.id);
      }
    }
    return out;
  })();
  // N39: a small map (Home, the trip card) has no sheet over it, so Apple's logo goes back to its own bottom edge
  // (the native inset is shared with the full trip map and Explore, which send theirs again when they come back)
  const smallMap = !fillParent && !fullBleed;
  useFocusEffect(
    useCallback(() => {
      if (smallMap) setMapBottomInset(0);
    }, [smallMap])
  );
  const cardSpots = layoutCards();
  // a hotel with its card doesn't also get the small % pin under it
  const cardedIds = new Set(cardSpots.map((c) => c.pin.h.id));

  if (!geoStops.length && !fillParent) return null;

  const summaryBits = [
    `${stops.length} ${stops.length === 1 ? 'Stop' : 'Stops'}`,
    totalNights > 0 ? `${totalNights} ${totalNights === 1 ? 'Night' : 'Nights'}` : null,
    estimatedTotalLabel
      ? `Est. ${estimatedTotalLabel}`
      : estimatedTotal != null && estimatedTotal > 0
        ? `Est. $${fmtNum(estimatedTotal)}`
        : null,
    avgOdds != null ? `${avgOdds}% Avg` : null,
  ].filter(Boolean);

  return (
    <View
      style={[
        styles.wrap,
        fillParent ? StyleSheet.absoluteFill : { height },
        { borderColor: sc.border },
        (fullBleed || fillParent) && { borderRadius: 0, borderWidth: 0 },
        clockAbove && { overflow: 'visible' },
      ]}
      onLayout={cardsOn || fullBleed || fillParent || fitView || logoPins ? (e) => {
        const { width, height: hh } = e.nativeEvent.layout;
        setMapSize((m) => (Math.abs(m.w - width) < 1 && Math.abs(m.h - hh) < 1 ? m : { w: width, h: hh }));
      } : undefined}
    >
      {/* map-pin plates are drawn here, behind the map (on screen so the capture always works), then captured */}
      {logoFactory}
      {pillFactory}{jetFactory}
      {flagFactory}
      {IOS ? (
        <AppleMaps.View
          key={`trip-map:${mapEpoch}`}
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={propCam}
          // HIG Maps: follow Light/Dark like the rest of the app
          colorScheme={(isDark ? 'DARK' : 'LIGHT') as never}
          {...(cardsOn || fullBleed || fillParent ? { onCameraMove: camMove } : {})}
          markers={[]}
          annotations={[
            ...flagMarks,
            // the logo pin gets its own id: the map keeps a pin drawn once per id, so swapping the quick "1" pill for
            // the logo under the same id left the first trip showing just "1" until you switched trips (Oliver, 6 Dec)
            ...stopPins.filter((pin) => !flyingIn && !cardedIds.has(pin.h.id) && !waitingForLogo(pin.h)).map(({ h, nums, odds }) => logoIcons[h.id] ? {
              // (a plate drawn with the hotel's name while its logo was late gets its own id too, so the logo plate
              // that follows really replaces it)
              id: `${logoIcons[h.id].fallback ? 'logoname' : 'logo'}:${h.id}`,
              coordinates: { latitude: h.lat, longitude: h.lng },
              text: '',
              icon: logoIcons[h.id].ref,
              anchor: logoIcons[h.id].anchor,
            } : ({
              id: h.id,
              coordinates: { latitude: h.lat, longitude: h.lng },
              text: (() => {
                const known = odds.filter((x): x is number => x != null);
                const o = (known.length ? known[0] : null);
                const n =
                  nums.length === 1
                    ? String(nums[0])
                    : nums.every((v, k) => k === 0 || v === nums[k - 1] + 1)
                      ? `${nums[0]}–${nums[nums.length - 1]}`
                      : nums.join(',');
                if (routeOnly) return `${n} · ${h.name.split(/[,(—–]/)[0].trim()}`;
                if (glance || (cardsOn && liveCam)) return o != null ? `${o}%` : n;
                return o != null ? `${n} · ${o}%` : n;
              })(),
              backgroundColor: '#E8501A',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
            ...tagPins.filter((p) => !hiddenIds.has(`airport:${p.code}`)).map((p) => ({
              id: `airport:${p.code}`,
              coordinates: { latitude: p.lat, longitude: p.lng },
              text: glance ? p.code : `✈ ${p.code}`,
              backgroundColor: '#0B3B5C',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
            ...livePlanes.filter((p) => jetIcons[p.id]).map((p) => ({
              id: p.id,
              coordinates: p.coordinates,
              text: '',
              icon: jetIcons[p.id].ref,
              anchor: { x: 0.5, y: 0.5 },
            })),
            ...(glance || routeOnly ? [] : flightLabels).filter((p) => !hiddenIds.has(p.id)).map((p) => ({
              id: p.id,
              coordinates: labelAt.get(p.id) ?? p.coordinates,
              text: p.label,
              backgroundColor: 'rgba(2,132,199,0.92)',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
            ...geoPlanPins.map((p) => pillIcons[`plan:${p.id}`] ? {
              id: `planic:${p.id}`,
              coordinates: { latitude: p.lat, longitude: p.lng },
              text: '',
              icon: pillIcons[`plan:${p.id}`].ref,
              anchor: { x: 0.5, y: 0.5 },
            } : {
              id: `plan:${p.id}`,
              coordinates: { latitude: p.lat, longitude: p.lng },
              text: p.label ?? String(p.num),
              backgroundColor: '#E8501A',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            }),
            ...geoSearchPins.map((h) => ({
              id: `search:${h.id}`,
              coordinates: { latitude: h.lat, longitude: h.lng },
              text: '+',
              backgroundColor: '#0F766E',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
          ]}
          polylines={[
            ...journeyLines.map((l) => ({
              id: l.id,
              coordinates: l.coordinates,
              color: l.color,
              width: l.flight ? l.width : 3.5,
              contourStyle: (l.flight ? 'GEODESIC' : 'STRAIGHT') as never,
            })),
            ...routeSegs.map((seg) => ({ ...seg, color: '#E8501A', width: 3.5 })),
          ]}
          {...({ onPolylineClick: (e: { id?: string }) => pickFromId(e?.id) } as object)}
          {...(onTapMap ? { onMapClick: onTapMap } : null)}
          onAnnotationClick={(a0) => {
            const a = { ...a0, id: typeof a0.id === 'string' ? a0.id.replace(/^logo(?:name)?:/, '') : a0.id };
            if (pickFromId(a.id)) return;
            if (typeof a.id === 'string' && (a.id.startsWith('airport:') || a.id.startsWith('plane:'))) return;
            if (typeof a.id === 'string' && a.id.startsWith('search:')) {
              const rawId = a.id.slice(7);
              const found = geoSearchPins.find((h) => h.id === rawId);
              if (found && onSelectSearchPin) {
                lightImpact();
                onSelectSearchPin(found);
              }
              return;
            }
            const found = geoStops.find((h) => h.id === a.id);
            if (found && onSelectStop) {
              lightImpact();
              onSelectStop(found);
            }
          }}
          properties={{
            mapType: 'HYBRID' as never, // satellite with labels by default everywhere (Oliver 21 Dec)
            elevation: 'REALISTIC' as never,
            // HIG Maps: muted base map so the route and logo plates stand out (standard map only)
            emphasis: (satellite || fullBleed || fillParent ? 'AUTOMATIC' : 'MUTED') as never,
            // our logo plates show the hotels: no second Apple label for the same hotel
            pointsOfInterest: { excluding: ['HOTEL'] } as never,
            // your own blue dot while you're out near tonight's hotel
            isMyLocationEnabled: Boolean(here),
            // not read by the map: a changed value makes it redraw and pick up the new Legal inset (iPad landscape:
            // Apple's logo and Legal sat under the trip panel, final check 12 Dec)
            stayoddsLegalInset: legalInset,
            stayoddsLeadingInset: `${leadingInset}:${leadingDraws}`,
          } as never}
          uiSettings={{
            // HIG Maps: once the map is turned, the compass appears so you can tap back to north (hidden when north-up)
            compassEnabled: true,
            scaleBarEnabled: false,
            myLocationButtonEnabled: false,
            togglePitchEnabled: false,
          }}
        />
      ) : (
        <GoogleMapView
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCameraRef.current}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          {...(cardsOn || fullBleed || fillParent ? { onCameraMove: camMove } : {})}
          markers={[
            ...flagMarks.map(({ text: _t, ...m }) => m),
            // grouped like iPhone (stops on top of each other share one pin), logo plate first, else the orange pill
            ...stopPins
              .filter(({ h }) => !flyingIn && !cardedIds.has(h.id) && !waitingForLogo(h) && (logoIcons[h.id] || pillIcons[`stop:${h.id}`]))
              .map(({ h, nums }, i) => {
                const o = computeStayOdds(h).greatStayOdds;
                const ic = logoIcons[h.id];
                const pill = pillIcons[`stop:${h.id}`];
                return {
                  id: ic ? `${ic.fallback ? 'logoname' : 'logo'}:${h.id}` : `pill:${h.id}`,
                  coordinates: { latitude: h.lat, longitude: h.lng },
                  title: `Stop ${pinNumLabel(nums)}: ${h.name}`,
                  snippet: `${o != null ? `${o}% StayOdds · ` : ''}${h.location}, ${h.country}`,
                  icon: (ic || pill).ref,
                  anchor: (ic || pill).anchor,
                  zIndex: 20 + i,
                };
              }),
            ...tagPins.filter((p) => !hiddenIds.has(`airport:${p.code}`) && pillIcons[`airport:${p.code}`]).map((p) => ({
              id: `airport:${p.code}`,
              coordinates: { latitude: p.lat, longitude: p.lng },
              title: `✈ ${p.code}`,
              icon: pillIcons[`airport:${p.code}`].ref,
              anchor: { x: 0.5, y: 0.5 },
              zIndex: 5,
            })),
            ...geoPlanPins.filter((p) => pillIcons[`plan:${p.id}`]).map((p) => ({
              id: `plan:${p.id}`,
              coordinates: { latitude: p.lat, longitude: p.lng },
              title: `${p.label ?? p.num}. ${p.title}`,
              icon: pillIcons[`plan:${p.id}`].ref,
              anchor: { x: 0.5, y: 0.5 },
              zIndex: 15,
            })),
            ...livePlanes.filter((p) => jetIcons[p.id]).map((p) => ({
              id: p.id,
              coordinates: p.coordinates,
              title: p.label,
              icon: jetIcons[p.id].ref,
              anchor: jetIcons[p.id].anchor,
              zIndex: 30,
            })),
            ...(glance || routeOnly ? [] : flightLabels).filter((p) => !hiddenIds.has(p.id) && pillIcons[`pill:${p.id}`]).map((p) => ({
              id: p.id,
              coordinates: labelAt.get(p.id) ?? p.coordinates,
              title: p.label,
              icon: pillIcons[`pill:${p.id}`].ref,
              anchor: { x: 0.5, y: 0.5 },
              zIndex: 25,
            })),
          ]}
          polylines={[
            ...journeyLines.map((l) => ({
              id: l.id,
              coordinates: l.coordinates,
              color: l.color,
              // Google's Android map takes screen pixels: 5 was under 2 points on a phone (Oliver 22 Dec: "really narrow")
              width: 5 * PixelRatio.get(),
              geodesic: l.flight,
            })),
            ...routeSegs.map((seg) => ({ ...seg, color: '#E8501A', width: 5 * PixelRatio.get(), geodesic: true })),
          ]}
          {...({ onPolylineClick: (e: { id?: string }) => pickFromId(e?.id) } as object)}
          {...(onTapMap ? { onMapClick: onTapMap } : null)}
          onMarkerClick={(m0) => {
            const m = { ...m0, id: typeof m0.id === 'string' ? m0.id.replace(/^(logo|logoname|pill):/, '') : m0.id };
            if (pickFromId(m.id)) return;
            const found = geoStops.find((h) => h.id === m.id);
            if (found && onSelectStop) {
              lightImpact();
              onSelectStop(found);
            }
          }}
          properties={{ mapType: 'HYBRID' as never, isMyLocationEnabled: Boolean(here) }}
          uiSettings={{ myLocationButtonEnabled: false,
            compassEnabled: false,
            mapToolbarEnabled: false,
            zoomControlsEnabled: false,
          }}
        />
      )}
      {IOS && (fullBleed || fillParent) ? (
        // covers the map (not the plates and buttons drawn after it) while it finds the trip again after a size change
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#0B1A2A' : '#9CC7E0', opacity: veil }]} />
      ) : null}

      {bigMap ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', opacity: landCover }]} /> : null}
      {cardsOn ? renderHotelCards() : null}
      {IOS && (fullBleed || fillParent) ? <MapKitSafeProbe onChange={setMkSafe} /> : null}
      {geoStops.length >= 2 && !glance && !routeOnly ? (
        <Pressable
          onPress={() => {
            if (tourIdx !== null) {
              selectionTick();
              stopTour(true);
            } else {
              startTour();
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={t(tourIdx !== null ? 'Stop 3D trip flyover' : 'Fly my trip in 3D')}
          onLayout={noteBtn('fly')}
          style={[
            styles.flyBtn,
            {
              backgroundColor: tourIdx !== null ? '#E8501A' : plain ? '#FFFFFF' : 'rgba(20, 17, 15, 0.86)',
              borderColor: plain ? 'transparent' : tourIdx !== null ? '#FF8B5E' : 'rgba(255,255,255,0.2)',
            },
            fullBleed
              ? // Apple's Maps logo and Legal stand just above the sheet in the same corner now: the button goes above
                // them (final check 12 Dec, iPad portrait: Legal under Fly My Trip)
                // (N132: beside a side panel the mark stands in the bottom corner right of it, where this button starts: it
                // goes just above the mark)
                { top: undefined, bottom: IOS && legalInset > 0 && flyLeft < 100 ? Math.max(bottomInset, (mkSafe?.bottom ?? 0) + legalInset + 36) : IOS && leadingInset > 0 && flyLeft < leadingInset + 120 ? Math.max(bottomInset, (mkSafe?.bottom ?? 0) + 40) : bottomInset, left: flyLeft }
              : plain
                ? { bottom: tourIdx !== null ? undefined : Platform.OS === 'android' ? 32 : 12, top: tourIdx !== null ? 12 : undefined, right: 12, minHeight: 42, paddingHorizontal: 16 }
                : { top: flyTop, left: 12 },
          ]}
        >
          <Ionicons
            name={tourIdx !== null ? 'stop' : 'airplane'}
            size={plain ? 17 : 13}
            color={plain && tourIdx === null ? '#E8501A' : '#FFFFFF'}
          />
          <Text style={[styles.flyBtnText, plain && { fontSize: 16, color: tourIdx === null ? '#1B1A17' : '#FFFFFF' }]} maxFontSizeMultiplier={1.3}>
            {plain ? t(tourIdx !== null ? 'Stop' : 'Fly my trip') : tourIdx !== null ? 'Stop Tour' : 'Fly My Trip'}
          </Text>
        </Pressable>
      ) : null}

      {/* side by side, so they don't cover the map (Oliver 19 Dec, Tromsø). Folded screen and phones: two round icon
          buttons, no words ("just the location arrow and the around you icon"). Open screen and iPad: with their words.
          VoiceOver reads the full names either way. */}
      {here && tourIdx === null && ((hereHotel && onBackToHotel) || onAroundHere) ? (() => {
        const roomy = winWd >= 700;
        return (
          <View style={{ position: 'absolute', top: coverTop + 4, left: safe.left + 14, flexDirection: 'row', gap: 10, maxWidth: Math.max(200, mapSize.w - Math.max(coverRight, safe.right) - safe.left - 28) }}>
            {hereHotel && onBackToHotel ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  onBackToHotel(hereHotel);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Back to {hotel}', { hotel: hereHotel.name })}
                hitSlop={6}
                style={({ pressed }) => [styles.backHotelBtn, roomy ? styles.mapChip : styles.mapRound, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Ionicons name="navigate" size={roomy ? 16 : 20} color="#FFFFFF" />
                {roomy ? <Text style={styles.backHotelText} numberOfLines={1}>{t('Back to {hotel}', { hotel: hereHotel.name })}</Text> : null}
              </Pressable>
            ) : null}
            {onAroundHere ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  onAroundHere();
                }}
                accessibilityRole="button"
                accessibilityLabel={t("What's around you")}
                hitSlop={6}
                style={({ pressed }) => [styles.backHotelBtn, styles.aroundBtn, roomy ? styles.mapChip : styles.mapRound, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Ionicons name="compass" size={roomy ? 17 : 22} color="#FF8B5E" />
                {roomy ? <Text style={styles.backHotelText} numberOfLines={1}>{t("What's around you")}</Text> : null}
              </Pressable>
            ) : null}
          </View>
        );
      })() : null}

      {tourIdx !== null && geoStops[tourIdx] && !glance ? (() => {
        const activeStop = geoStops[tourIdx];
        const activeOdds = computeStayOdds(activeStop).greatStayOdds;
        return (
          <View
            style={[
              styles.tourCard,
              fullBleed
                ? // above Apple's Maps logo and Legal link, which stand on the shared inset over the safe area (final QA
                  // 12 Dec, iPhone: the stop card covered them during the flyover)
                  { bottom: Math.max(bottomInset + 44, IOS && mkSafe ? mkSafe.bottom + currentMapBottomInset() + 32 : 0), left: flyLeft, right: 14 + rightInset }
                : { bottom: 12, left: 12, right: 12 },
            ]}
          >
            <Pressable accessibilityRole="button" accessibilityLabel={t('Previous stop')}
              onPress={() => {
                selectionTick();
                const prev = (tourIdx - 1 + geoStops.length) % geoStops.length;
                setTourIdx(prev);
              }}
              hitSlop={8}
              style={styles.tourStepBtn}
            >
              <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
            </Pressable>
            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                if (onSelectStop) onSelectStop(activeStop);
              }}
              style={{ flex: 1 }}
            >
              <Text style={styles.tourKicker}>
                STOP {tourIdx + 1} OF {geoStops.length} · 3D FLYOVER
              </Text>
              <Text style={styles.tourTitle} numberOfLines={1}>
                {activeStop.name}
              </Text>
              <Text style={styles.tourSub} numberOfLines={1}>
                {[activeStop.location, activeStop.country].filter(Boolean).join(", ")}
              </Text>
            </Pressable>
            {activeOdds != null ? (
              <View style={styles.tourScorePill}>
                <Text style={styles.tourScoreText}>{activeOdds}%</Text>
              </View>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={t('Next stop')}
              onPress={() => {
                selectionTick();
                const next = (tourIdx + 1) % geoStops.length;
                setTourIdx(next);
              }}
              hitSlop={8}
              style={styles.tourStepBtn}
            >
              <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        );
      })() : null}

      {onOpenFullMap && !glance ? (
        <Pressable accessibilityRole="button" accessibilityLabel={t('Open map')}
          onPress={() => {
            lightImpact();
            onOpenFullMap();
          }}
          onLayout={noteBtn('full')}
          style={[
            styles.fullMapBtn,
            { backgroundColor: sc.btnBg, borderColor: sc.border },
            plain && { width: 42, height: 42, paddingHorizontal: 0, justifyContent: 'center', backgroundColor: '#FFFFFF', borderColor: 'transparent', ...(tourIdx !== null ? { opacity: 0 } : null) },
            fullBleed
              ? { top: undefined, bottom: bottomInset, right: 14 + rightInset }
              : null,
          ]}
        >
          {plain ? <Ionicons name="expand" size={19} color="#1B1A17" /> : <Text style={[styles.fullMapText, { color: sc.ink }]}>Full Map →</Text>}
        </Pressable>
      ) : null}

      {/* glance (tent view, trip-box thumbnail): pins only; the summary pill doesn't fit a small map */}
      {!fullBleed && !glance && !plain && !noFlightNote && tourIdx === null ? (
        // sits above Apple's Maps logo and Legal link (Apple Maps terms), which keep the bottom edge to themselves
        <View style={[styles.summaryStrip, { backgroundColor: sc.pillBg, borderColor: sc.border, right: 12 + coverRight }]}>
          <Text style={[styles.summaryText, { color: sc.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {summaryBits.join(' · ')}
          </Text>
        </View>
      ) : null}
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { opacity: panFade }]}>
      {(fullBleed || fillParent) && !glance && !routeOnly && !pickedJourney && upcoming.length && !flightsOpen ? (
        <FlipClock
          lt={cur.lt}
          carrier={(cur.j.leg as TransportLeg).carrier}
          toCode={cur.j.to.code}
          inAir={typeof cur.j.progress === 'number'}
          countdown={flightCountdown}
          top={flipClockTop ?? safe.top + 178}
          right={12 + rightInset}
          strip={flipClockStrip}
          startMini={clockMini}
          onHeight={(h) => {
            if (flipClockStrip) lastStripH = h;
            setClockBox((v) => (Math.abs(v - h) > 1 ? h : v));
          }}
          onOpenCard={() => setFlightsOpen(true)}
        />
      ) : null}
      {(fullBleed || fillParent) && !glance && !routeOnly && !pickedJourney && !upcoming.length && clockPending && flipClockStrip && flipClockTop != null ? (
        // the strip's place, in its own dark glass, until the trip's flights have loaded
        <View pointerEvents="none" style={{ position: 'absolute', top: flipClockTop, left: 12, right: 12 + rightInset, height: lastStripH, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: '#0E1014' }} />
      ) : null}
      {(fullBleed || fillParent) && !glance && !routeOnly && !pickedJourney && upcoming.length && flightsOpen ? (
        <Animated.View
          {...(flipClockStrip ? {} : cardDrag.panHandlers)}
          onLayout={flipClockStrip ? (e) => { const h = e.nativeEvent.layout.height; setClockBox((v) => (Math.abs(v - h) > 1 ? h : v)); } : undefined}
          accessibilityHint={flipClockStrip ? undefined : t('Drag to move it')}
          // opened from the times strip, the card opens in the strip's own place (same box, Oliver 5 Dec) instead of a
          // remembered dragged spot that could land it down behind the trip sheet
          style={[
            styles.flightCard,
            flipClockStrip && flipClockTop != null
              ? { top: flipClockTop, left: 12, right: 12 + rightInset, alignSelf: 'center', maxWidth: 520, paddingVertical: 10, backgroundColor: isDark ? dkTone('#15110F') : '#FFFFFF', borderColor: sc.border }
              : [{ top: cardTop, right: 12 + rightInset, left: undefined, width: cardW, paddingVertical: 10, backgroundColor: isDark ? dkTone('#15110F') : '#FFFFFF', borderColor: sc.border }, cardDrag.dragStyle],
          ]}
        >
          <View style={styles.dragGrip} />
          <Pressable onPress={() => setFlightsOpen((o) => !o)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityRole="button" accessibilityLabel={t(flightsOpen ? 'Hide flights' : 'Show flights')}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: isDark ? 'rgba(56,189,248,0.16)' : 'rgba(2,132,199,0.12)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="airplane" size={12} color={isDark ? '#34C76F' : '#15803D'} />
            </View>
            <Text style={{ flex: 1, color: sc.ink, fontWeight: '900', fontSize: 13 }} numberOfLines={1}>
              {typeof cur.j.progress === 'number' && !legOnlyDue(cachedLiveFlight((cur.j.leg as TransportLeg).carrier, (cur.j.leg as TransportLeg).date, legEnds(cur.j.leg as TransportLeg)), cur.j.leg as TransportLeg, cur.lt.depart?.getTime(), cur.lt.arrive?.getTime()) ? 'In the air' : flightIdx === 0 ? 'Next flight' : 'Later flight'}
              <Text style={{ color: isDark ? '#B9AFA4' : '#5B544C', fontWeight: '800', fontSize: 12 }}>
                {(() => {
                  const leg = cur.j.leg as TransportLeg;
                  const when = leg.date
                    ? new Date(`${leg.date}T12:00:00Z`).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
                    : null;
                  const bits = [leg.carrier, when].filter(Boolean).join(' · ');
                  return bits ? `  ·  ${bits}` : '';
                })()}
              </Text>
            </Text>
            {upcoming.length > 1 ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  setFlightIdx((i) => (i + 1) % upcoming.length);
                  setFlightsOpen(true);
                }}
                hitSlop={8}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)', marginRight: 6 }}
                accessibilityRole="button"
                accessibilityLabel={`Flight ${flightIdx + 1} of ${upcoming.length}. Show the next one`}
              >
                <Text style={{ color: isDark ? '#B9AFA4' : '#5B544C', fontSize: 11.5, fontWeight: '800' }}>{`${flightIdx + 1} of ${upcoming.length}`}</Text>
                <Ionicons name="chevron-forward" size={12} color={isDark ? '#B9AFA4' : '#5B544C'} />
              </Pressable>
            ) : null}
            <Ionicons name={flightsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={sc.ink} />
          </Pressable>
          {flightsOpen ? (
            <View style={{ marginTop: 4 }}>
              <FlightPassCard
                compact
                hideHeader
                isDark={isDark}
                lt={curPlanned!.lt}
                stayHotel={stayNear(cur.j.to)}
                fromHotel={stayNear(cur.j.from)}
                carrier={(cur.j.leg as TransportLeg).carrier}
                date={(cur.j.leg as TransportLeg).date}
                fromCode={cur.j.from.code}
                toCode={cur.j.to.code}
                progress={typeof cur.j.progress === 'number' ? cur.j.progress : undefined}
                onPress={() => {
                  lightImpact();
                  setPicked(cur.j.id);
                }}
              />
            </View>
          ) : null}
          {flightsOpen && hasFlights && !noteHidden ? (
            <Pressable onPress={dismissNote} style={{ marginTop: 7 }} accessibilityRole="button" accessibilityLabel={t('Dismiss note')}>
              <Text style={{ color: isDark ? '#C2B9AD' : '#4A443C', fontSize: 11 }}>
                Times come from your trip; ≈ means estimated. On the day, gate and delays show in green. Check with your airline. ✕
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
      </Animated.View>
      {pickedJourney?.leg && !glance ? (() => {
        const leg = pickedJourney.leg;
        const lt = legTimes(leg, homeZone);
        const head = [leg.carrier, `${pickedJourney.from.code || ''} → ${pickedJourney.to.code || ''}`, leg.date].filter(Boolean).join(' · ');
        return (
          <Animated.View
            {...(fullBleed || fillParent ? cardDrag.panHandlers : {})}
            style={[
              styles.flightCard,
              // full-screen trip map: the trip sheet covers the bottom, so the card sits at the top, under the trip
              // chips and search, at a readable width, and drags like the flight card (same remembered spot)
              fullBleed || fillParent
                ? [{ top: cardTop, right: 12 + rightInset, left: undefined, width: cardW }, cardDrag.dragStyle]
                : { bottom: bottomInset + 10 },
              { backgroundColor: isDark ? dkTone('#17120F') : '#FFFFFF', borderColor: sc.border },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="airplane" size={16} color="#0284C7" />
              <Text style={{ flex: 1, color: sc.ink, fontWeight: '900', fontSize: 14 }} numberOfLines={1}>
                {head}
              </Text>
              {typeof pickedJourney.progress === 'number' ? (
                <Text style={{ color: '#0284C7', fontWeight: '900', fontSize: 12 }}>{Math.round(pickedJourney.progress * 100)}%</Text>
              ) : null}
              <Pressable onPress={() => setPicked(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close flight details')}>
                <Ionicons name="close" size={20} color={sc.ink} />
              </Pressable>
            </View>
            <FlightTimesStrip
              compact
              lt={lt}
              fromCode={pickedJourney.from.code}
              toCode={pickedJourney.to.code}
              flight={leg.carrier}
              date={leg.date}
              stayHotel={stayNear(pickedJourney.to)}
              fromHotel={stayNear(pickedJourney.from)}
              colors={{ ink: sc.ink, sub: isDark ? '#C2B9AD' : '#4A443C', accent: isDark ? '#34C76F' : '#15803D', bg: isDark ? dkTone('#221E1B') : '#F7F0E3', border: sc.border }}
            />
            {[leg.terminal ? `Terminal ${leg.terminal}` : null, leg.seat ? `Seat ${leg.seat}` : null, leg.aircraft ? aircraftName(leg.aircraft) : null, leg.bookingRef ? `Ref ${leg.bookingRef}` : null].filter(Boolean).length ? (
              <Text style={{ color: sc.ink, fontSize: 12, marginTop: 6 }}>
                {[leg.terminal ? `Terminal ${leg.terminal}` : null, leg.seat ? `Seat ${leg.seat}` : null, leg.aircraft ? aircraftName(leg.aircraft) : null, leg.bookingRef ? `Ref ${leg.bookingRef}` : null].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {onEditJourney ? (
              <Pressable
                onPress={() => {
                  setPicked(null);
                  onEditJourney(pickedJourney);
                }}
                style={{ marginTop: 8, alignSelf: 'flex-start' }}
                accessibilityRole="button"
              >
                <Text style={{ color: sc.orange, fontWeight: '900', fontSize: 13 }}>Edit or update times →</Text>
              </Pressable>
            ) : null}
          </Animated.View>
        );
      })() : null}
      {/* not over the full-screen trip map: it sat on the route and the pins (Oliver 11 Dec: "so busy") */}
      {hasFlights && !glance && !noFlightNote && !noteHidden && !pickedJourney && !(fullBleed || fillParent) ? (
        <View
          style={[styles.flightNote, fullBleed || fillParent ? { top: safe.top + 178, right: 12 + rightInset } : { bottom: bottomInset + 10 }]}
          pointerEvents="box-none"
        >
          <Ionicons name="information-circle" size={16} color="#7DD3FC" />
          <Text style={styles.flightNoteText}>
            {hasLive
              ? 'The plane’s position is estimated from the scheduled times, not live tracking. Check delays with your airline.'
              : 'Flight lines and times come from the details in your trip, not live flight data. Schedules can change, so check with your airline.'}
          </Text>
          <Pressable onPress={dismissNote} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Dismiss note')}>
            <Ionicons name="close" size={16} color="rgba(255,255,255,0.8)" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backHotelBtn: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
    backgroundColor: '#E8501A',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  mapChip: { position: 'relative', height: 42, paddingHorizontal: 14, borderRadius: 21, gap: 7, flexShrink: 1 },
  mapRound: { position: 'relative', width: 46, height: 46, paddingHorizontal: 0, borderRadius: 23, justifyContent: 'center', gap: 0 },
  aroundBtn: { backgroundColor: 'rgba(13, 21, 28, 0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  backHotelText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', flexShrink: 1 },
  logoPin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 5,
    paddingRight: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 7,
  },
  logoPinNum: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  logoPinNumText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  logoPinName: { color: '#1B1A17', fontSize: 11.5, fontWeight: '900', letterSpacing: -0.2 },
  logoPinPct: { color: '#E8501A', fontSize: 15, fontWeight: '900', letterSpacing: -0.4 },
  logoPinTip: {
    position: 'absolute',
    bottom: -6,
    width: 12,
    height: 12,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
  hotelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 6,
    paddingRight: 11,
    borderRadius: 16,
    backgroundColor: '#FBF7F2',
    borderWidth: 1,
    borderColor: 'rgba(232,80,26,0.35)',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  hotelCardPhoto: { borderRadius: 11, overflow: 'hidden', backgroundColor: '#E7DCC8' },
  hotelCardKicker: { color: '#C2410C', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  hotelCardName: { color: '#1B1A17', fontWeight: '900', letterSpacing: -0.2 },
  hotelCardPct: { color: '#E8501A', fontWeight: '900', letterSpacing: -0.6 },
  hotelCardTip: {
    position: 'absolute',
    bottom: -9,
    width: 16,
    height: 16,
    backgroundColor: '#FBF7F2',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(232,80,26,0.35)',
    transform: [{ rotate: '45deg' }],
  },
  flightPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 300,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  dragGrip: {
    alignSelf: 'center',
    width: 34,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(128,120,110,0.35)',
    marginTop: -4,
    marginBottom: 6,
  },
  flightCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  flightNote: {
    position: 'absolute',
    left: 12,
    right: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(11,25,40,0.88)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    maxWidth: 520,
  },
  flightNoteText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  wrap: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  flyBtn: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  flyBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  tourCard: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: 'rgba(20, 17, 15, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tourStepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tourKicker: {
    color: '#FF8B5E',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  tourTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    marginTop: 1,
  },
  tourSub: {
    color: 'rgba(255,255,255,0.74)',
    fontSize: 11,
    fontWeight: '600',
  },
  tourScorePill: {
    backgroundColor: '#E8501A',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tourScoreText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  fullMapBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  fullMapText: {
    fontSize: 12,
    fontWeight: '800',
  },
  summaryStrip: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 34,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  summaryText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
