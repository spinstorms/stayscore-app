import { GoogleMapView } from './map/GoogleMap';
import { flightNow } from '../lib/flightNow';
import { plannedStart } from '../lib/pastTrips';
import { gapDays, tripDays } from '../lib/tripGaps';
import { followView, gpsOnBoard } from '../lib/planeMath';
import { placeName, planeOver } from '../lib/planeOver';
import { countryName, flagEmoji } from '../lib/regionFlags';
import { loadPastFlights } from '../lib/pastFlights';
import { planeFast, planeHighLive } from '../lib/planeWords';
import { isLive, LiveDot } from './flights/LivePanel';
import { WayLeft } from './flights/MapPlanePanel';
import Rolls from './flights/Rolls';
import { legOnlyDue, planeLastHeard, useLivePlane, usePlanePosition } from '../lib/planePosition';
import { useDarkFootOver } from '../lib/navButtons';
import { useBoardStatusBar } from '../lib/useScreenStatusBar';
import { Ionicons, RoutePlane } from '../lib/SystemIcon';
import { fmtNum } from '../lib/format';
import { showTemp } from '../lib/temperature';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Image as ExpoImage } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, type GestureResponderEvent, Image, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { router, usePathname } from 'expo-router';
import { getJournalChoice, setJournalChoice, useJournalChoice } from '../lib/journalMode';
import { calendarDaysUntil, timeLength } from '../lib/countdown';
import { getLanguage, t } from '../lib/i18n';
import { MapRail, railLayout, railWidth, type RailButton } from './MapRail';
import { FoldHelp } from './FoldHelp';
import { BoardsJournalSwitch, SWITCH_H, SWITCH_W, useFoldedNow, useHingeFolded, useTravelBoardsOpen } from './BoardsJournalSwitch';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { airportByCode, airportTimeZone } from '../lib/airports';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { demoFlightState, demoLiveKind, demoNextStage, isDemoLeg, onDemoLiveChange, readTripMeta, setDemoScore, SHOWCASE_DEMO_META, SHOWCASE_ID, type DemoFlightState } from '../lib/demoTrip';
import type { LiveFlight } from '../lib/flightStatus';
import { in180 } from '../lib/dateLimits';
import { alongRoute, distKm, flightLine, smoothFlightPath } from '../lib/flightPath';
import { applyLiveTimes, useLiveFlight, legEnds } from '../lib/flightStatus';
import { lightImpact } from '../lib/haptics';
import { homeLanding, legTimes, useHomeTimeZone } from '../lib/homeTime';
import { useLiveHinge, useFoldablePosture, useRailInsets, hingeIsShut } from '../lib/layout';
import { useScreenReader } from '../lib/screenReader';
import { boardFlight, onBoardFlight, onFlightBoard, onFlightBoardPreview, onTryBoardFeature, setBoardCovers, setFlightBoardOpen, setTravelBoardsOpen } from '../lib/flightBoard';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import { flightLegKey, allTripLegs, type TransportLeg } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { BrandPlate } from './BrandPlate';
import { BedsideClock } from './BedsideClock';
import { SmoothShade } from './SmoothShade';
import { TaxiCard } from './TaxiCard';
import { PhrasesPill, PhrasesSheet, phrasesLang } from './PhrasesSheet';
import { useAndroidBack } from '../lib/useAndroidBack';
import { PartnerSheet } from './PartnerSheet';
import { partnerOptions, type PartnerTopic } from '../lib/tripPartners';
import { arrivalInfo, jetLagFirstDayTip, jetLagPlan, overPlace } from '../lib/travelExtras';
import { formatInZone, localTimeToDate, nearestAirport } from '../lib/airports';
import { placesAround, whereOnTrip, fmtKm, type AroundPlace } from '../lib/aroundYou';
import { directionsToHotel, directionsToPlace } from '../lib/directionsSheet';
import { FLIGHT_COLORS, flightStatusColor } from '../lib/flightColors';
import { osmAround, weatherAround, type AroundWeather, type OsmPlace } from '../lib/aroundExtras';
import { hasLeftAirport } from '../lib/nearby';
import { terminalPoint } from '../lib/airportTerminals';
import { appleCameraForView, applePart, cameraForView, cameraHeldAt, mx, my, tileZoomOfApple, tileZoomOfSpan } from './map/types';
import { useMapSafeArea } from './map/useMapSafeArea';
import { useClearMapInset } from './map/useClearMapInset';
import { setHeldMapInset, rearDisplayAvailable, startRearDisplay, stopRearDisplay } from '../lib/widgetSync';
import { useKeepScreenOn } from '../lib/screenBrightness';
import { useOnline } from '../lib/network';
import { OfflineRouteMap } from './OfflineRouteMap';
import { prepareSatelliteForRoute } from '../lib/satelliteCorridor';

/**
 * Tent mode flight tracker (Oliver 11 Dec, "like Flighty"): stand the iPhone Duo / a foldable up half-folded on the
 * day of a flight and the screen becomes a live flight board on a real map. The camera follows the plane along the
 * flown path (coral behind, white ahead), with the airline, a big flip-clock countdown (to take-off, then to
 * landing), a progress bar between the two airports, terminal / gate / belt, and the hotel you're flying to with its
 * StayOdds score. Shows from 3 h before take-off until 45 min after landing; ✕ hides it for that flight.
 * The plane's place comes from the (live-adjusted) times, so it keeps moving with no signal in the air.
 */

const IOS = Platform.OS === 'ios';
const CORAL = '#E8501A';
const CORAL_SOFT = '#FF8B5E';
const AMBER = '#FFB547';
const SUB = '#C9BFB3';
const HIDDEN_KEY = 'stayodds_tent_flight_hidden_v1';
const MAPTYPE_KEY = 'stayodds_tent_maptype_v1';

/** Standard or Satellite, remembered (Apple HIG Maps: let people choose the map type with a control on the map). */

function useMapType(): [boolean, () => void] {
  const [sat, setSat] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(MAPTYPE_KEY).then((v) => v && setSat(v !== 'standard')).catch(() => undefined);
  }, []);
  return [
    sat,
    () => {
      lightImpact();
      setSat((v) => {
        void AsyncStorage.setItem(MAPTYPE_KEY, v ? 'standard' : 'satellite').catch(() => undefined);
        return !v;
      });
    },
  ];
}

// `airport` (landed, at the arrival airport): Apple's 3D buildings and full map detail, Google's indoor floor plans
// and 3D buildings. Neither shows indoor detail on satellite, so the Airport map pill uses the standard map.
// landed, only the places that help you out of the airport (taxis, trains, car hire, parking): at the terminal every
// shop and lounge crowded under the flight pill (final QA 12 Dec, Duo tent: Gucci, MCM, Balenciaga...)
const appleProps = (sat: boolean, airport = false) =>
  ({ mapType: sat ? 'HYBRID' : 'STANDARD', elevation: airport ? 'REALISTIC' : 'FLAT', emphasis: sat || airport ? 'AUTOMATIC' : 'MUTED', pointsOfInterest: airport ? { including: ['AIRPORT', 'PUBLIC_TRANSPORT', 'CAR_RENTAL', 'PARKING'] } : { excluding: ['HOTEL'] } }) as never;
const googleProps = (sat: boolean, airport = false) =>
  ({ mapType: sat ? 'HYBRID' : 'NORMAL', ...(airport ? { isIndoorEnabled: true, isBuildingEnabled: true } : null) }) as never;

/** The map-type control, top right on the map like Apple Maps' own. */
function MapTypeButton({ sat, onToggle, top, right }: { sat: boolean; onToggle: () => void; top: number; right: number }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={t(sat ? 'Show the standard map' : 'Show the satellite map')}
      hitSlop={8}
      style={{ position: 'absolute', top, right, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(11,10,9,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={sat ? 'map-outline' : 'globe-outline'} size={20} color="#FFFFFF" />
    </Pressable>
  );
}

/** the Around board's action buttons: labelled, icon-only, and the gap between them */
const ACT_W = 84;
const ACT_H = 62;
const ACT_ICON = 54;
const ACT_GAP = 8;
/** how far the Around board's fade rises above its solid black band */
const FADE_RISE = 100;

/** After landing: zoom to the arrival terminal with indoor levels (Google) and 3D buildings (Apple), and back. */
function AirportMapPill({ on, terminal, onPress }: { on: boolean; terminal: string | null; onPress: () => void }) {
  const tm = terminal ? ` · T${terminal.replace(/^(Terminal\s*|T)/i, '')}` : '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? t('Show the whole trip map') : t('Show the airport map') + (terminal ? `, ${t('Terminal')} ${terminal}` : '')}
      // one look either way, and the words say what a tap does: a cream "Trip map" read as the map already showing, so
      // tapping it to "stay" there swapped to the satellite trip map (final check 12 Dec, Duo tent)
      style={{ flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(11,10,9,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}
    >
      <Ionicons name={on ? 'arrow-back' : 'business'} size={16} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{on ? t('Back to the trip map') : t('Show the airport') + tm}</Text>
    </Pressable>
  );
}

/** Opens the hotel page: the tent board steps aside for this session so the page is visible. */
function openHotelPage(id: string, hide: () => void) {
  lightImpact();
  hide();
  try {
    router.push({ pathname: '/hotel/[id]', params: { id } } as never);
  } catch {
    // fine
  }
}

/**
 * The hotel after landing and at the hotel: photo, score, where it is, and (from the airport) how far and a rough
 * drive time, with directions and the full hotel page one tap away.
 */
function HotelPanel({ hotel, score, from, onOpen }: { hotel: Hotel; score: number | null; from: { lat: number; lng: number; code: string } | null; onOpen: () => void }) {
  const km = from ? distKm({ lat: from.lat, lng: from.lng }, { lat: hotel.lat, lng: hotel.lng }) * 1.25 : null;
  // a rough road time: 25% more than the straight line, at about 60 km/h; always marked ≈
  const mins = km != null ? Math.max(5, Math.round((km / 60) * 60 / 5) * 5) : null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 18, padding: 10 }}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${hotel.name}. Open the hotel page`} style={{ width: 92, height: 92, borderRadius: 14, overflow: 'hidden', backgroundColor: '#2A221D' }}>
        <ExpoImage source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        {score != null ? (
          <View style={{ position: 'absolute', left: 6, bottom: 6, backgroundColor: CORAL, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>{`${score}%`}</Text>
          </View>
        ) : null}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: SUB, fontSize: 10.5, fontWeight: '900', letterSpacing: 0.7 }}>{from ? 'YOUR HOTEL' : 'YOU ARE STAYING AT'}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{hotel.name}</Text>
          <Text style={{ color: SUB, fontSize: 12.5, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {from && km != null && mins != null ? `From ${from.code}: ≈${fmtKm(km)} · ≈${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`} drive` : [hotel.location, hotel.country].filter(Boolean).join(', ')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <Pressable onPress={() => { lightImpact(); directionsToHotel(hotel, score); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Ionicons name="navigate" size={13} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>Directions</Text>
          </Pressable>
          <Pressable onPress={onOpen} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Ionicons name="bed-outline" size={13} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>Hotel</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

type Active = { leg: TransportLeg; tripId: string; preview?: boolean; /** what the pill says for a preview */ previewText?: string; demo?: DemoFlightState };

/** The flight to follow: a real (not example) flight from 3 h before take-off until 45 min after landing. */
/** the most recent real flight (finished within a week), for "Preview the flight board" */
let lastFlightLeg: Active | null = null;
/** the demo trip's flight, for the preview when there's no real flight yet */
let demoFlightLeg: Active | null = null;
/** the next real flight still to come, for the tent's "next trip" board when nothing is under way (12 Dec) */
let nextFlightLeg: Active | null = null;
/** flights that land back where the trip started: no "get an eSIM" or welcome card for those (Oliver 13 Dec, KEF→LHR) */
const homewardLegs = new WeakSet<TransportLeg>();

function useActiveFlight(homeZone: string, /** opened by its button: a flight days away can be the one too */ byButton: boolean): Active | null {
  const [active, setActive] = useState<Active | null>(null);
  useEffect(() => {
    let on = true;
    const look = () =>
      AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
        .then(async (raw) => {
          const meta: Record<string, any> = readTripMeta(raw);
          const now = Date.now();
          const near: (Active & { at: number; lands: number })[] = [];
          let next: (Active & { at: number }) | null = null;
          let tapped: (Active & { at: number }) | null = null;
          const wanted = boardFlight();
          // and the flights kept on their own on the Flights page, in no trip: the board played an example instead of the next
          // one (seen 28 Dec 2026). The trip's copy of the same flight comes first
          const since = new Date(now - 9 * 86400000).toISOString().slice(0, 10);
          const alone = (await loadPastFlights().catch(() => [])).filter((l) => (l.date ?? '') >= since);
          for (const [tripId, m] of [...Object.entries(meta || {}), ['', null] as const]) {
            const legs: TransportLeg[] = m ? allTripLegs(m) : alone;
            const startCode = !m ? '' : String(legs.find((l) => l.mode === 'flight' && l.fromCode)?.fromCode || '').toUpperCase();
            for (const leg of legs) {
              if (startCode && String(leg.toCode || '').toUpperCase() === startCode) homewardLegs.add(leg);
              if (leg.mode === 'flight' && leg.departTime && isDemoLeg(leg) && !demoFlightLeg) demoFlightLeg = { leg, tripId };
              if (leg.mode !== 'flight' || !leg.date || !leg.departTime || isDemoLeg(leg)) continue;
              const lt = legTimes(leg, homeZone);
              const dep = lt.depart?.getTime();
              if (!dep) continue;
              const arr = lt.arrive?.getTime() ?? dep + 4 * 3600000;
              if (arr < now && now - arr < 7 * 86400000) lastFlightLeg = { leg, tripId };
              if (dep > now && (!next || dep < next.at)) next = { leg, tripId, at: dep };
              if (wanted && flightLegKey(leg) === wanted && now <= arr + 2 * 3600000 && (byButton || now >= dep - 3 * 3600000)) tapped = { leg, tripId, at: dep };
              // a little slack either side for delays (the live times move it later)
              if (now < dep - 3 * 3600000 || now > arr + 2 * 3600000) continue;
              near.push({ leg, tripId, at: dep, lands: arr });
            }
          }
          let best: (Active & { at: number }) | null = tapped ?? flightNow(near, now);
          nextFlightLeg = next ? { leg: next.leg, tripId: next.tripId } : null;
          // landed and away from the airport: the board moves on to the hotel (Around you near it) (Oliver 11 Dec)
          if (best) {
            const lt = legTimes(best.leg, homeZone);
            const arr = lt.arrive?.getTime() ?? best.at + 4 * 3600000;
            if (now > arr && (await hasLeftAirport(best.leg.toCode))) best = null;
          }
          if (on) setActive(best ? { leg: best.leg, tripId: best.tripId } : null);
        })
        .catch(() => undefined);
    look();
    const id = setInterval(look, 60_000);
    const off = onBoardFlight(look);
    return () => {
      on = false;
      off();
      clearInterval(id);
    };
  }, [homeZone, byButton]);
  return active;
}


const hm = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
};
const localNow = (zone: string | null) => {
  try {
    return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(zone ? { timeZone: zone } : {}) });
  } catch {
    return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
};
/** miles for UK/US English phones, else km */
const fmtDist = (km: number) => {
  const miles = /^en-(GB|US)/.test(Intl.DateTimeFormat().resolvedOptions().locale || '');
  return miles ? `${fmtNum(Math.round(km * 0.621371))} mi` : `${fmtNum(Math.round(km))} km`;
};

/**
 * The flight's profile exactly like Flighty's: a thick smooth line from the bottom-left corner, up through the climb,
 * along the cruise and down to the bottom-right, bright where you've been and dimmer ahead, with a small plane marker
 * riding on it. Drawn with overlapping rotated segments (there's no SVG in the app).
 */
/** A smooth fade from clear to black above the bottom strip (and the Around you panel). */
function Fade({ height, to = 1, color = '5,5,6' }: { height: number; to?: number; color?: string }) {
  // one real gradient drawn by React Native (0.88 has CSS gradients built in): no slices, so no visible steps.
  // Eased stops so the map melts into black rather than fading at an even rate (Oliver 11 Dec: "20 or 30 lines")
  const stops = [0, 0.2, 0.4, 0.6, 0.8, 1]
    .map((x) => `rgba(${color},${(x * x * (3 - 2 * x) * to).toFixed(3)}) ${Math.round(x * 100)}%`)
    .join(', ');
  return <View pointerEvents="none" style={{ height, experimental_backgroundImage: `linear-gradient(to bottom, ${stops})` } as never} />;
}

function ProfileCurve({ progress, stage, h, color }: { progress: number; stage: 'before' | 'air' | 'landed'; h: number; color: string }) {
  const [w, setW] = useState(0);
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const top = 9, low = h - 3;
  const y = (t: number) => {
    const up = t < 0.28 ? smooth(t / 0.28) : t > 0.72 ? smooth((1 - t) / 0.28) : 1;
    return low - up * (low - top);
  };
  // Flighty's profile line: one thin smooth stroke, bright for the part flown and dim grey ahead. Built from short
  // butt-ended pieces of solid colour (translucent rounded pieces overlapped into dots: "looks like a child drew it")
  const N = 220;
  const segs = [];
  if (w > 0) {
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const x0 = t0 * w, x1 = t1 * w, y0 = y(t0), y1 = y(t1);
      const len = Math.hypot(x1 - x0, y1 - y0) + 1.5;
      const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      const flown = (t0 + t1) / 2 <= progress;
      // Flighty: one thick line, bright where flown and a deeper shade of the same colour ahead
      const th = flown ? 3.5 : 2.5;
      segs.push(
        <View
          key={i}
          style={{ position: 'absolute', left: (x0 + x1) / 2 - len / 2, top: (y0 + y1) / 2 - th / 2, width: len, height: th, backgroundColor: flown ? color : FLIGHT_COLORS.ahead, transform: [{ rotate: `${ang}deg` }] }}
        />
      );
    }
  }
  const t = Math.min(0.995, Math.max(0.005, progress));
  return (
    <View style={{ height: h, width: '100%' }} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none">
      {segs}
      {w > 0 && stage !== 'landed' ? (
        <View style={{ position: 'absolute', left: t * w - 10, top: y(t) - 10, width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
          <RoutePlane size={12} color={color} />
        </View>
      ) : null}
    </View>
  );
}

/** "🇭🇺 Over Hungary", "Over the Black Sea" */
function overNow(at: { lat: number; lng: number }): string {
  const o = planeOver(at.lat, at.lng);
  return `${'iso' in o ? `${flagEmoji(o.iso)} ` : ''}${t('Over {place}', { place: placeName(at, t, countryName) })}`;
}

/** The plane's heading on a north-up Mercator map, as a compass bearing (0 north, 90 east), from a point just behind
 * to just ahead on the route. Rounded to 10 degrees so the marker picture is only redrawn when the turn shows. */
function planeHeading(path: { lat: number; lng: number }[], progress: number): number {
  if (path.length < 2) return 90;
  const a = alongRoute(path, Math.max(0, progress - 0.01));
  const b = alongRoute(path, Math.min(1, progress + 0.01));
  const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
  let dLng = b.lng - a.lng;
  if (dLng > 180) dLng -= 360;
  if (dLng < -180) dLng += 360;
  const dx = (dLng * Math.PI) / 180, dy = merc(b.lat) - merc(a.lat);
  if (Math.abs(dx) + Math.abs(dy) < 1e-9) return 90;
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return ((Math.round(deg / 10) * 10) % 360 + 360) % 360;
}

/** The phone's GPS fix every 30 s while in the air, if location is allowed (no internet needed; a fix can take a few
 * minutes by a window). Null until there is one. */
type Fix = { lat: number; lng: number; at: number };
function useGpsFix(on: boolean): (Fix & { before?: Fix }) | null {
  const [fix, setFix] = useState<(Fix & { before?: Fix }) | null>(null);
  useEffect(() => {
    if (!on) return;
    let stop = false;
    const nearby = require('../lib/nearby') as typeof import('../lib/nearby');
    const look = async () => {
      const st = await nearby.getLocationStatus().catch(() => 'unavailable');
      if (st !== 'whenInUse' && st !== 'always') return;
      const loc = await Promise.race([nearby.getCurrentLocation(), new Promise<null>((r) => setTimeout(() => r(null), 25000))]).catch(() => null);
      if (!stop && loc) setFix((b) => ({ lat: loc.lat, lng: loc.lng, at: Date.now(), before: b ? { lat: b.lat, lng: b.lng, at: b.at } : undefined }));
    };
    void look();
    const id = setInterval(() => void look(), 30000);
    return () => { stop = true; clearInterval(id); };
  }, [on]);
  return on ? fix : null;
}

/** The last flight replayed as if it were in the air now (70 min flown), with no live lookups. */
function previewOf(a: Active, landed = false): Active {
  const fmt = (ms: number, code?: string) => {
    const tz = airportTimeZone(code) || undefined;
    const d = new Date(ms);
    const date = d.toLocaleDateString('en-CA', { timeZone: tz });
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
    return { date, time };
  };
  const lt = legTimes(a.leg, 'Europe/London');
  const dur = lt.depart && lt.arrive ? lt.arrive.getTime() - lt.depart.getTime() : 3 * 3600000;
  const dep = landed ? Date.now() - dur - 12 * 60000 : Date.now() - Math.min(70 * 60000, dur * 0.4);
  const d = fmt(dep, a.leg.fromCode);
  const r = fmt(dep + dur, a.leg.toCode);
  return { tripId: a.tripId, leg: { ...a.leg, date: d.date, departTime: d.time, arriveTime: r.time, gate: a.leg.gate }, preview: true };
}

/** the demo flight's leg (TG917 London → Bangkok), timed to the demo's current stage */
function demoActive(st: DemoFlightState): Active {
  const fmt = (ms: number, code?: string) => {
    const tz = airportTimeZone(code) || undefined;
    const d = new Date(ms);
    return {
      date: d.toLocaleDateString('en-CA', { timeZone: tz }),
      time: d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }),
    };
  };
  const base: TransportLeg = demoFlightLeg?.leg ?? { mode: 'flight', carrier: 'TG 917', fromCode: 'LHR', toCode: 'BKK', seat: '11A', terminal: '2', aircraft: '777-300ER' };
  // a delayed demo gives the original time; the delay then moves it (and shows the old time crossed out)
  const d = fmt(st.departAtMs - (st.delayMinutes || 0) * 60000, base.fromCode);
  const r = fmt(st.arriveAtMs, base.toCode);
  return { tripId: demoFlightLeg?.tripId ?? SHOWCASE_ID, leg: { ...base, date: d.date, departTime: d.time, arriveTime: r.time, gate: st.gate ?? base.gate }, demo: st };
}

/** Oliver 11 Dec: the demo flight drives the tent board like a real flight (follows Next stage), so it can be tested
 *  without flying. A playing demo comes before the real trip; stopping it hands back to the real trip. */
function useDemoFlight(): DemoFlightState | null {
  const [st, setSt] = useState<DemoFlightState | null>(null);
  useEffect(() => {
    let on = true;
    const look = () => demoFlightState().then((x) => on && setSt(x)).catch(() => undefined);
    look();
    const off = onDemoLiveChange(look);
    const id = setInterval(look, 20_000);
    return () => {
      on = false;
      off();
      clearInterval(id);
    };
  }, []);
  return st;
}

/** the demo hotel check-in: Around you as if you were at Capella Bangkok */
function useDemoHotel(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    const look = () => demoLiveKind().then((k) => live && setOn(k === 'hotel')).catch(() => undefined);
    look();
    const off = onDemoLiveChange(look);
    return () => {
      live = false;
      off();
    };
  }, []);
  return on;
}

/** The boards, and once ever on the first fold, how folding works (Oliver's Duo 12 Dec: "I'm a bit unsure of how we
 *  swap between the different modes, and when it does one thing and when it does another"). */
export default function TentFlightView() {
  return (
    <>
      <TentFlightViewInner />
      <FoldHelp />
    </>
  );
}

function TentFlightViewInner() {
  const fold = useFoldablePosture();
  // tent / tabletop, and any half-open fold or a hinge folded back past flat: iPhone Duo stood up as a tent reported
  // as "book" (landscape, hinge half open), so the board never showed (Oliver 11 Dec)
  // Oliver 11 Dec (2): "they should open automatically when it's in tent mode", not from a button. Any hinge that
  // isn't shut or flat counts: half open either way (15-170°) or folded back past flat (over 190°, the tent itself).
  const hg = fold.hinge;
  // Oliver 11 Dec (3): folding the open Duo inwards like a book went to the bedside clock and then the city board and
  // never reached the trip journal. Held like a book (screens facing you, hinge folded in) belongs to the journal on the
  // trip page; the boards are for the tent (folded back past flat) and the laptop-style tabletop.
  // Oliver 12 Dec (real Duo): a tent reports exactly like a book fold (partially open, under 180, window landscape; with
  // rotation lock the window never turns), so that rule never opened the boards on his phone. Gravity now tells them
  // apart in useFoldablePosture (hinge level = tent / tabletop, upright = book). With no gravity reading on a real phone
  // (a build before 1.3.9, or the first moment) any fold opens the boards again, as on 11 Dec when it worked for him; the
  // journal is still on the trip page under the board's ✕. The simulator has no motion sensor and keeps the window rule.
  // (no sensor at all, as in the simulator, is the same: a fold opens the boards and the switch is there for the journal;
  // before, a simulator fold showed the plain trip page with no switch anywhere)
  // any fold at all (book, tent or tabletop); the journal / boards choice (lib/journalMode) holds while it lasts
  const folded = Boolean(hg && !hingeIsShut(hg) && (fold.isTabletop || fold.isBook || hg.angle > 190));
  const pick = useJournalChoice();
  const win0 = useWindowDimensions();
  const path = usePathname();
  const onFlights = path.startsWith('/flights');
  const tent = Boolean(hg && (hg.angle > 190 || (Math.min(win0.width, win0.height) < 560 && fold.hingeAxis !== 'upright')));
  const wasFolded = useRef(folded);
  useEffect(() => {
    // opened flat or shut: forget the choice, the next fold starts fresh (a journal opened from ⋯ on a flat screen stays)
    if (wasFolded.current && !folded && getJournalChoice() !== null) setJournalChoice(null);
    wasFolded.current = folded;
  }, [folded]);
  // with a gravity reading, turning a tent into a book (or back) follows the rule again: tent = boards, book = journal
  const shape = folded && fold.hingeAxis ? (fold.isBook ? 'book' : 'tent') : null;
  const lastShape = useRef(shape);
  useEffect(() => {
    if (lastShape.current && shape && lastShape.current !== shape && getJournalChoice() !== null) setJournalChoice(null);
    lastShape.current = shape;
  }, [shape]);
  const halfOpen =
    pick === 'journal'
      ? false
      : pick === 'boards'
        ? folded
        : // 28 Dec 2026 (Oliver: "I don't expect it to always open the flight map"): the board opens by itself as a tent
          // (front screen on, or folded back past flat), and as a laptop only on the Flights page. Every other page keeps
          // its own laptop layout.
          // 29 Dec 2026 (Oliver, his Pixel like a laptop: "The flights automatically opens the map view ... I don't want that"):
          // Flights has its own split too, so half folding never opens the board there. The tent does, and the button on Flights.
          folded && tent;
  const [forced, setForced] = useState(false);
  useEffect(() => onFlightBoard((o) => setForced(o)), []);
  // a phone (or folded Duo) turned on its side on a flight day opens the board by itself, like Flighty; the Duo's tent
  // didn't always come through as half-open (Oliver 11 Dec)
  const sideways = win0.width > win0.height && Math.min(win0.width, win0.height) < 600;
  // 28 Dec 2026 (Oliver, on the hinge being touch and go: "That's why I suggested maybe a button"): on a foldable the board
  // opens by folding or by the button on Flights; only turning it on its side does not count there
  const hinged = hg != null;
  // the Travel boards opened by hand (Trips ⋯, Home's trip card) on any device, folded or not
  const travel = useTravelBoardsOpen();
  const isTabletop = travel || halfOpen || forced || (!hinged && sideways);
  // (a preview shows in any posture)
  const homeZone = useHomeTimeZone();
  const realActive = useActiveFlight(homeZone, forced);
  const [preview, setPreview] = useState<Active | null>(null);
  // the Demo card's "Flight board · Preview" (works with a real trip running too, Oliver 11 Dec)
  useEffect(
    () =>
      onFlightBoardPreview(() => {
        const src = lastFlightLeg ?? demoFlightLeg;
        if (src) setPreview(previewOf(src));
      }),
    []
  );
  // Home's "Try it" buttons
  const [aroundTry, setAroundTry] = useState<'taxi' | 'bedside' | null>(null);
  useEffect(
    () =>
      onTryBoardFeature((k) => {
        const src = lastFlightLeg ?? demoFlightLeg;
        if (k === 'taxi' || k === 'bedside') {
          setPreview(null);
          return setAroundTry(k);
        }
        setAroundTry(null);
        if (src) setPreview(previewOf(src, k === 'landed'));
      }),
    []
  );
  // a board opened by hand is over the page it was opened from: going to another page (a tapped notification, a widget, a
  // shared link) puts it away, or the page you asked for opened out of sight underneath (Android, 29 Dec 2026). The board's
  // own opening may change page just before it, so a moment's grace.
  const byHand = Boolean(preview || aroundTry || travel || forced);
  const openedAt = useRef<number | null>(null);
  const lastPath = useRef(path);
  useEffect(() => {
    openedAt.current = byHand ? Date.now() : null;
  }, [byHand]);
  useEffect(() => {
    if (lastPath.current === path) return;
    lastPath.current = path;
    if (openedAt.current === null || Date.now() - openedAt.current < 1000) return;
    setPreview(null);
    setAroundTry(null);
    setTravelBoardsOpen(false);
    setFlightBoardOpen(false);
  }, [path]);
  const demoSt = useDemoFlight();
  const demoHotel = useDemoHotel();
  const { hotels: allHotels } = useStayOdds();
  useEffect(() => {
    const h = allHotels.find((x) => x.id === 'capella-bangkok');
    if (h) setDemoScore(computeStayOdds(h).greatStayOdds);
  }, [allHotels]);
  const demo = useMemo(() => (demoSt ? demoActive(demoSt) : null), [demoSt]);
  const active = preview ?? demo ?? realActive;
  // ✕ closes the board only until the phone is folded or turned again: standing it up as a tent opens it every time
  // (it used to stay hidden for the whole flight or day after one tap, so it looked like it needed a button)
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    if (!isTabletop) setHidden(null);
    // the board covers the screen: put away a keyboard left up by a search box underneath (it sat over the board
    // when an iPhone was turned sideways mid-search; QA 12 Dec 2026, iPhone 17)
    else Keyboard.dismiss();
  }, [isTabletop]);
  useEffect(() => {
    AsyncStorage.removeItem(HIDDEN_KEY).catch(() => undefined);
  }, []);
  const key = active ? `${active.demo ? `demo:${active.demo.stage}|` : ''}${active.leg.carrier}|${active.leg.date}` : `around|${demoHotel ? 'demo|' : ''}${new Date().toDateString()}`;
  // Android's Back puts the board away, the same as its cross; a sheet open on the board (phrases, taxi card) goes first
  useAndroidBack(() => {
    if (aroundTry) return setAroundTry(null);
    if (preview) return setPreview(null);
    if (travel) return setTravelBoardsOpen(false);
    if (forced) return setFlightBoardOpen(false);
    setHidden(key);
  }, Boolean(aroundTry || preview || travel || forced || (active && isTabletop && hidden !== key && pick !== 'journal')));
  const covers = !(pick === 'journal' && !forced) && Boolean(aroundTry || ((isTabletop || preview) && !(hidden === key && !forced && !preview && !travel)));
  useEffect(() => {
    setBoardCovers(covers);
    return () => setBoardCovers(false);
  }, [covers]);
  if (pick === 'journal' && !forced) return null;
  if (aroundTry) {
    return <TentAroundBoard demoHotel startMode={aroundTry} onAside={() => setAroundTry(null)} onHide={() => setAroundTry(null)} />;
  }
  if ((!isTabletop && !preview) || (hidden === key && !forced && !preview && !travel)) return null;
  // from the Flights page (its button, or folding the phone there): the next flight, never the bedside clock or the taxi card of
  // where you are now
  if (!active && hinged && (forced || (onFlights && !tent && !travel && pick !== 'boards'))) {
    const off = () => {
      if (forced) setFlightBoardOpen(false);
      if (halfOpen) setHidden(key);
    };
    return <TentNextTripBoard homeZone={homeZone} onHide={() => { lightImpact(); off(); }} onAside={off} />;
  }
  if (!active) {
    return (
      <TentAroundBoard
        demoHotel={demoHotel}
        whenEmpty={isTabletop && !forced ? <TentNextTripBoard homeZone={homeZone} onHide={() => { lightImpact(); if (travel) setTravelBoardsOpen(false); else setHidden(key); }} onAside={() => setHidden(key)} /> : null}
        onPreview={lastFlightLeg ?? demoFlightLeg ? () => { lightImpact(); setPreview(previewOf((lastFlightLeg ?? demoFlightLeg)!)); } : undefined}
        onAside={() => setHidden(key)}
        onHide={() => {
          if (travel) return setTravelBoardsOpen(false);
          if (forced) return setFlightBoardOpen(false);
          lightImpact();
          setHidden(key);
        }}
      />
    );
  }
  return (
    <TentFlightBoard
      active={active}
      homeZone={homeZone}
      onAside={() => setHidden(key)}
      onHide={() => {
        if (preview) return setPreview(null);
        if (travel) return setTravelBoardsOpen(false);
        if (forced) return setFlightBoardOpen(false);
        lightImpact();
        setHidden(key);
      }}
    />
  );
}

/** The trip you're on now (start ≤ today ≤ start + its nights), else your soonest trip still to come; the demo trip
 *  never counts. hotelId is tonight's stop (or the first stop of a trip still to come). */
function useOwnTripNow(trips: { id: string; hotelIds: string[] }[]): { tripId: string; hotelId: string | null; under: boolean } | null {
  const [own, setOwn] = useState<{ tripId: string; hotelId: string | null; under: boolean } | null>(null);
  const sig = trips.map((t) => `${t.id}:${t.hotelIds.length}`).join(',');
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const meta = readTripMeta(raw);
        const today = new Date().toLocaleDateString('en-CA');
        const dayMs = 86400000;
        let best: { tripId: string; hotelId: string | null; under: boolean; at: string } | null = null;
        for (const tr of trips) {
          if (tr.id === SHOWCASE_ID || !tr.hotelIds.length) continue;
          const m = meta[tr.id];
          const start = plannedStart(m);
          if (!start) continue;
          const order = m.order?.length ? m.order : tr.hotelIds;
          const nights = order.map((h) => m.nightsByHotel?.[h] ?? 3);
          const total = tripDays(m, order) || 3;
          const day = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / dayMs);
          if (day > total) continue; // over (the day you fly home still counts)
          let hotelId: string | null = order[0] ?? null;
          if (day >= 0) {
            let n = 0;
            for (let i = 0; i < order.length; i++) {
              if (i) {
                n += gapDays(m, order[i]);
                if (day < n) break; // between two hotels: the one just left
              }
              n += nights[i];
              hotelId = order[i];
              if (day < n) break;
            }
          }
          const cand = { tripId: tr.id, hotelId, under: day >= 0, at: day >= 0 ? `0${start}` : `1${start}` };
          if (!best || cand.at < best.at) best = cand;
        }
        if (on) setOwn(best ? { tripId: best.tripId, hotelId: best.hotelId, under: best.under } : null);
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return own;
}

/** Tent with no flight under way and not near a trip hotel (coordinator 12 Dec: "a tent should never show nothing"): the
 *  flight board previewing the next flight (or the demo trip's), with a row to switch to Around the next hotel, its taxi
 *  card or the bedside clock. ✕ closes it like the other boards. */
/** more than this before take-off counts in days */
const FAR_MS = 48 * 3600000;
function TentNextTripBoard({ homeZone, onHide, onAside }: { homeZone: string; onHide: () => void; onAside: () => void }) {
  const { hotels, allCollections: tripCollections } = useStayOdds();
  const [mode, setModeRaw] = useState<'flight' | 'around' | 'taxi' | 'bedside'>('flight');
  // a fresh board on every tap, so tapping Taxi card again after it fell back to the flight board tries again
  const [nonce, setNonce] = useState(0);
  const setMode = (m: 'flight' | 'around' | 'taxi' | 'bedside') => {
    setNonce((n) => n + 1);
    setModeRaw(m);
  };
  // your own trip comes before the demo (Oliver 13 Dec, Pixel in Iceland: the board showed the demo LHR→BKK flight and
  // Japan's hotel, because the Iceland trip had no flight saved and Japan was first in the list)
  const own = useOwnTripNow(tripCollections);
  const ownFlight = own && [nextFlightLeg, lastFlightLeg].find((f) => f && f.tripId === own.tripId);
  const src = own ? ownFlight || (!own.under ? nextFlightLeg : null) || null : nextFlightLeg ?? lastFlightLeg ?? demoFlightLeg;
  // no flight on the trip you're on: open on Around its hotel (once), not a demo flight
  const startedAround = useRef(false);
  useEffect(() => {
    if (own && !src && !startedAround.current) {
      startedAround.current = true;
      setModeRaw('around');
    }
  }, [own?.tripId, src]);
  // a flight still to come shows its own day and a countdown, never as if it had taken off (Oliver 26 Dec, his Duo: a
  // Bangkok flight three weeks away "automatically starts the flight" in tent mode); "See the flight" plays it
  const toCome = Boolean(src && src === nextFlightLeg);
  const [replay, setReplay] = useState(false);
  // on the Duo's front screen a long hotel name pushed the pills to three rows, over the hotel's score on the map
  const winT = useWindowDimensions();
  // (and on the open one the row at the foot is one line, 29 Dec 2026)
  const small = Math.min(winT.width, winT.height) < 1000;
  const active = useMemo<Active>(() => {
    if (src && toCome && !replay) return { tripId: src.tripId, leg: src.leg };
    if (src) return { ...previewOf(src), previewText: toCome ? 'Preview of your next flight' : src === demoFlightLeg ? 'Example flight' : undefined };
    // no trip with a flight at all: the demo trip's flight
    const today = new Date().toLocaleDateString('en-CA');
    const leg = { mode: 'flight', carrier: 'TG 917', fromCode: 'LHR', toCode: 'BKK', seat: '11A', terminal: '2', aircraft: '777-300ER', date: today, departTime: '10:00' } as TransportLeg;
    return { ...previewOf({ tripId: SHOWCASE_ID, leg }), previewText: 'Example flight' };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src?.tripId, src?.leg.carrier, src?.leg.date, toCome, replay]);
  // the next trip's hotel: the next flight's trip, else the first trip with hotels, else the demo hotel
  const hotel = useMemo(() => {
    const trip = (own && tripCollections.find((t) => t.id === own.tripId)) || (src && tripCollections.find((t) => t.id === src.tripId)) || tripCollections.find((t) => t.hotelIds.length);
    for (const id of [...(own?.hotelId ? [own.hotelId] : []), ...(trip?.hotelIds ?? []), 'capella-bangkok']) {
      const h = hotels.find((x) => x.id === id.split('~')[0]);
      if (h) return h;
    }
    return null;
  }, [own?.tripId, own?.hotelId, src, tripCollections, hotels]);
  const board = (
    <TentFlightBoard
      active={active}
      homeZone={homeZone}
      onHide={onHide}
      onAside={onAside}
      switchRow={[
        ...(toCome ? [{ k: 'replay', icon: replay ? 'calendar' : 'play', label: replay ? t('Back to the countdown') : t('Try the flight demo'), main: !replay, on: () => setReplay((v) => !v) } as SwitchItem] : []),
        ...(hotel
          ? ([
              { k: 'around', icon: 'compass', label: small ? t('Around the hotel') : `Around ${hotel.name.replace(/^The\s+/i, '')}`, on: () => setMode('around') },
              { k: 'taxi', icon: 'car', label: 'Taxi card', on: () => setMode('taxi') },
              { k: 'bed', icon: 'moon', label: 'Bedside clock', on: () => setMode('bedside') },
            ] as SwitchItem[])
          : []),
      ]}
    />
  );
  if (mode === 'flight' || !hotel) return board;
  // Around / taxi / bedside at the next hotel; its "Flight board" action comes back here, and with no places
  // there it falls back to the flight board rather than a blank screen
  return (
    <TentAroundBoard
      key={`${mode}${nonce}`}
      atHotelId={hotel.id}
      startMode={mode === 'around' ? undefined : mode}
      onPreview={() => {
        lightImpact();
        setMode('flight');
      }}
      onAside={onAside}
      onHide={onHide}
      whenEmpty={board}
    />
  );
}

type SwitchItem = { k: string; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; on: () => void; /** coral, and it stays when the board goes calm */ main?: boolean };

function TentFlightBoard({ active, homeZone, onHide, onAside, switchRow: rowIn }: { active: Active; homeZone: string; onHide: () => void; onAside: () => void; switchRow?: SwitchItem[] }) {
  const switchRow: SwitchItem[] = rowIn ?? [];
  // folded: the Boards | Journal switch top left, the controls under it (lib/journalMode)
  const foldedNow = useFoldedNow();
  const swOff = foldedNow ? SWITCH_H + 8 : 0;
  const winB = useWindowDimensions();
  const ownRow = foldedNow && winB.width < 700;
  const { leg } = active;
  const { hotels, allCollections: tripCollections } = useStayOdds();
  const insets = useSafeAreaInsets();
  // clear of the app's menu bar on an open Android foldable
  const toolsLeft = useRailInsets().left;
  // beside the app's own menu bar there were two columns of buttons together: there the map's own go to the other side
  // (Oliver, 29 Dec 2026: "that should be the other side of the screen")
  const toolsOver = toolsLeft - insets.left > 40;
  useBoardStatusBar('light');
  useDarkFootOver();
  const win = useWindowDimensions();
  // the board stays on for the flight, like a seat-back screen, instead of locking with Auto-Lock. Keeping the screen on
  // drains the battery (Oliver 13 Dec), so every 45 minutes a card asks; with no answer in 2 minutes the screen goes
  // back to the phone's own Auto-Lock. A rail button turns it on and off any time.
  const [keepOn, setKeepOn] = useState(true);
  const [askSleep, setAskSleep] = useState(false);
  const lastAsk = useRef(Date.now());
  useKeepScreenOn(keepOn);
  useEffect(() => {
    const id = setInterval(() => {
      if (keepOn && !askSleep && Date.now() - lastAsk.current > 45 * 60000) setAskSleep(true);
    }, 30000);
    return () => clearInterval(id);
  }, [keepOn, askSleep]);
  useEffect(() => {
    if (!askSleep) return;
    const id = setTimeout(() => { setAskSleep(false); setKeepOn(false); lastAsk.current = Date.now(); }, 120000);
    return () => clearTimeout(id);
  }, [askSleep]);
  const answerSleep = (stayOn: boolean) => { lightImpact(); setAskSleep(false); setKeepOn(stayOn); lastAsk.current = Date.now(); };
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const [sat, toggleSat] = useMapType();
  // null: by itself, close on the plane while it is really heard, else the whole route; the button settles it by hand
  const [followSet, setFollow] = useState<boolean | null>(null);
  // the saved map (components/OfflineRouteMap): shown by itself with no internet, or picked with the rail button when
  // the plane's messaging Wi-Fi counts as online but won't load map tiles (Oliver 13 Dec)
  const online = useOnline();
  const [savedPick, setSavedPick] = useState<boolean | null>(null);
  const savedMap = savedPick ?? !online;
  const planned = useMemo(() => legTimes(leg, homeZone), [leg, homeZone]);
  const realLive = useLiveFlight(active.preview || active.demo || (planned.depart && planned.depart.getTime() - now > FAR_MS) ? undefined : leg.carrier, leg.date, planned.depart, planned.arrive, legEnds(leg));
  const live: LiveFlight | null = active.demo
    ? {
        flightStatus: active.demo.stage,
        fetchedAt: new Date().toISOString(),
        depart: { terminal: leg.terminal ?? '2', gate: active.demo.gate ?? null, delay: active.demo.delayMinutes ?? null, scheduled: null, estimated: null, actual: null },
        // the demo's belt and terminal even when it landed by the clock rather than by Next stage (Oliver 11 Dec: the
        // landed demo board said Baggage belt TBC)
        arrive: { terminal: active.demo.stage === 'landed' || active.demo.arriveAtMs <= Date.now() ? '1' : null, gate: null, baggage: active.demo.baggage ?? (active.demo.arriveAtMs <= Date.now() ? '7' : null), delay: active.demo.stage === 'landed' ? 0 : null, scheduled: null, estimated: null },
      }
    : realLive;
  const lt = applyLiveTimes(planned, live);
  // one flight colour everywhere: green on time, amber 15+ min late, red 45+ or cancelled (lib/flightStatus.ts)
  const flightColor = flightStatusColor(Math.max(live?.arrive.delay ?? 0, lt.delayMin ?? 0, active.demo?.stage === 'delayed' ? active.demo.delayMinutes ?? 45 : 0), Boolean(lt.cancelled));
  const from = airportByCode(leg.fromCode);
  const to = airportByCode(leg.toCode);
  const dep = lt.depart?.getTime() ?? now;
  const arr = lt.arrive?.getTime() ?? dep + 3 * 3600000;
  const stage: 'before' | 'air' | 'landed' = now < dep ? 'before' : now < arr ? 'air' : 'landed';
  // days away: a countdown in days, no gate yet, and the controls fade as they do in the air
  const far = stage === 'before' && !active.demo && dep - now > FAR_MS;
  const roomy = stage === 'air' || far;
  // the satellite strip for the saved map, fetched on Wi-Fi before take-off (lib/satelliteCorridor)
  useEffect(() => {
    if ((stage === 'before' || stage === 'air') && !far && !active.demo && !active.preview) void prepareSatelliteForRoute(from, to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, far, leg.fromCode, leg.toCode]);
  // the hinge as a time dial (Oliver 11 Dec): in the air, open the phone wider and the plane runs ahead along the route
  // (fold it back and it goes back towards take-off); the angle when the board opened is "now". About 50° of hinge
  // covers the rest of the flight. "Now" puts it back.
  const foldNow = useFoldablePosture();
  const hingeAngle = useLiveHinge()?.angle ?? null; // the live angle: useFoldablePosture only follows the layout limits
  // N139 (Oliver 13 Dec, Pixel Fold): in a tent the board can move to the outer screen (Android's rear display mode). Only
  // from its button: asked by itself, "Switch screens?" covered the board every time the phone was folded like a laptop
  const [rearOk, setRearOk] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let on = true;
    void rearDisplayAvailable().then((x) => { if (on) setRearOk(x); });
    return () => { on = false; };
  }, [foldNow.posture]);
  useEffect(() => () => { if (Platform.OS === 'android') stopRearDisplay(); }, []);
  const baseAngle = useRef<number | null>(null);
  const [, bumpBase] = useState(0);
  // "now" is the hinge angle once the phone has settled into its stand, not the first reading while it was still
  // being opened: the board opened some way into the flight and only folding back or Now reset it (Oliver 13 Dec,
  // BA803). For 2.5 s after the board opens or the flight takes off, the base follows the hinge.
  const settleUntil = useRef(Date.now() + 2500);
  useEffect(() => {
    if (stage === 'air') settleUntil.current = Date.now() + 2500;
  }, [stage]);
  useEffect(() => {
    if (stage !== 'air') baseAngle.current = null;
    else if (hingeAngle != null && (baseAngle.current == null || Date.now() < settleUntil.current)) {
      baseAngle.current = hingeAngle;
      bumpBase((x) => x + 1);
    }
  }, [stage, hingeAngle]);
  // the phone swapped its screens (or was turned): it is being stood up again, so wherever the hinge comes to rest is "now".
  // Folding a Duo further to get the front screen sent the plane hours along the route (Oliver 26 Dec)
  const innerOn = win.width >= 600 && win.height >= 600;
  useEffect(() => {
    settleUntil.current = Date.now() + 2500;
    baseAngle.current = null;
    bumpBase((x) => x + 1);
  }, [innerOn, win.width > win.height]); // eslint-disable-line react-hooks/exhaustive-deps
  // iPhone Duo: the phone itself picks the screen, and an app can't ask for the front one. Folded down from flat with a
  // pause on the way it keeps the INSIDE lit (Apple's Settings does the same: 26 Dec, simulator, 105 then 65 then 45
  // degrees); opened from closed, or folded in one go, the front stays lit up to about 120. So the pill says how.
  const [foldTip, setFoldTip] = useState(false);
  const insideLit = Platform.OS === 'ios' && hingeAngle != null && innerOn && foldNow.isTabletop;
  useEffect(() => {
    if (!insideLit) return setFoldTip(false);
    setFoldTip(true);
    const id = setTimeout(() => setFoldTip(false), 8000);
    return () => clearTimeout(id);
  }, [insideLit]);
  const dAng = stage === 'air' && hingeAngle != null && baseAngle.current != null ? hingeAngle - baseAngle.current : 0;
  const lookFrac = Math.abs(dAng) < 5 ? 0 : Math.max(-1, Math.min(1, (dAng - Math.sign(dAng) * 5) / 45));
  // + and - buttons do the same in half-hour steps, for when the hinge is fiddly (Oliver 11 Dec)
  const [stepMs, setStepMs] = useState(0);
  const hingeLook = lookFrac > 0 ? lookFrac * Math.max(0, arr - now) : lookFrac * Math.max(0, now - dep);
  const lookMs = stage === 'air' ? Math.max(-Math.max(0, now - dep), Math.min(Math.max(0, arr - now), hingeLook + stepMs)) : 0;
  const shownNow = now + lookMs;
  const progress = stage === 'before' ? 0 : stage === 'landed' ? 1 : Math.max(0, Math.min(1, (shownNow - dep) / Math.max(1, arr - dep)));
  const backToNow = () => {
    lightImpact();
    baseAngle.current = hingeAngle;
    setStepMs(0);
    bumpBase((x) => x + 1);
  };
  const step = (dir: 1 | -1) => {
    lightImpact();
    setStepMs((x) => x + dir * 30 * 60000);
  };
  // jet lag, from the two time zones alone
  const destZone = airportTimeZone(leg.toCode);
  const jet = useMemo(() => {
    if (!destZone) return null;
    const arrH = lt.arrive ? parseInt(formatInZone(lt.arrive, destZone).slice(0, 2), 10) : NaN;
    // on the flight's own date: the demo plays today (December, GMT) a flight booked for July (BST), and the line said
    // "7h ahead" beside clocks 6 h apart (final check 12 Dec, z-duo-02)
    // the demo leg is moved to today, so take the zones on the trip's own flight date (the Home card's clocks do too)
    const tripDate = active.demo ? demoFlightLeg?.leg.date : null;
    const zoneAt = tripDate && /^\d{4}-\d{2}-\d{2}$/.test(tripDate) ? new Date(`${tripDate}T12:00:00Z`) : lt.depart ?? new Date(dep);
    return jetLagPlan(homeZone, destZone, zoneAt, Number.isFinite(arrH) ? arrH : null);
  }, [destZone, homeZone, dep, lt.depart?.getTime(), lt.arrive?.getTime(), active.demo]);
  const [taxi, setTaxi] = useState(false);
  // calm board in the air (Oliver 23 Dec, his Duo in tent mode: "way too much going on ... can barely see the map"; "on a
  // flight we don't need the extra info, but I do want it on the ground"): like Apple's own tent flight board, the
  // buttons, the Boards | Journal switch, the shortcut pills and the time dial go after a few seconds without a touch and
  // the strip and the hotel stay; any tap brings everything back. Before take-off and after landing nothing hides.
  const [calm, setCalm] = useState(false);
  // with VoiceOver or TalkBack on nothing hides: a screen reader can't tap a button that has gone, Close included
  const reader = useScreenReader();
  const calmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = () => {
    setCalm(false);
    if (calmTimer.current) clearTimeout(calmTimer.current);
    calmTimer.current = setTimeout(() => setCalm(true), 6000);
  };
  // while it is calm only a tap brings the controls back; moving the map with a finger leaves it calm
  const touch = useRef<{ x: number; y: number; at: number } | null>(null);
  const onTouchStart = (e: GestureResponderEvent) => {
    if (!calm) wake();
    const n = e.nativeEvent;
    touch.current = n.touches.length > 1 ? null : { x: n.pageX, y: n.pageY, at: Date.now() };
  };
  const onTouchEnd = (e: GestureResponderEvent) => {
    const from0 = touch.current;
    touch.current = null;
    const n = e.nativeEvent;
    if (from0 && Date.now() - from0.at < 500 && Math.hypot(n.pageX - from0.x, n.pageY - from0.y) < 12) wake();
  };
  useEffect(() => {
    wake();
    return () => {
      if (calmTimer.current) clearTimeout(calmTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Airport map (after landing): close on the arrival terminal, standard map, indoor levels where the map has them.
  // Where we know the terminal (lib/airportTerminals) the landed board opens straight onto it at indoor zoom (Oliver
  // 11 Dec: "it should zoom right into the airport map"); the pill then toggles back to the airport and hotel.
  const [airportPick, setAirportPick] = useState<boolean | null>(null);
  useEffect(() => {
    if (stage !== 'landed') setAirportPick(null);
  }, [stage]);
  const arrTerminal = live?.arrive.terminal ?? null;
  const knownTerminal = useMemo(() => (to ? terminalPoint(leg.toCode, arrTerminal) : null), [to, leg.toCode, arrTerminal]);
  const terminalAt = useMemo(() => knownTerminal ?? (to ? { lat: to.lat, lng: to.lng } : null), [knownTerminal, to]);
  const airportMap = airportPick ?? knownTerminal != null;
  const setAirportMap = (f: (v: boolean) => boolean) => setAirportPick(f(airportMap));
  // the demo and "Preview of your last flight" show the landing too: in to the arrival terminal, then out to the airport
  // and the hotel (Oliver 12 Dec: "I can't see the map zooming into the airport at all when we do the demo")
  const isShow = Boolean(active.preview || active.demo);
  useEffect(() => {
    if (!isShow || stage !== 'landed' || airportPick !== null || !knownTerminal) return;
    const tm = setTimeout(() => setAirportPick(false), 6500);
    return () => clearTimeout(tm);
  }, [isShow, stage, airportPick, knownTerminal]);
  const showAirportMap = stage === 'landed' && airportMap && terminalAt != null;
  const { deals } = useStayOdds();
  const [sheet, setSheet] = useState<PartnerTopic | null>(null);

  // the hotel this flight takes you to: the trip's stop nearest the arrival airport
  const stay: Hotel | null = useMemo(() => {
    const trip = tripCollections.find((t) => t.id === active.tripId);
    if (!trip || !to) return null;
    const byId = new Map(hotels.map((h) => [h.id, h]));
    let best: Hotel | null = null;
    let bd = Infinity;
    for (const id of trip.hotelIds) {
      const h = byId.get(id);
      if (!h || typeof h.lat !== 'number') continue;
      const d = (h.lat - to.lat) ** 2 + (h.lng - to.lng) ** 2;
      if (d < bd) { bd = d; best = h; }
    }
    if (best && bd < 9) return best;
    // the demo flight lands at Capella Bangkok, like the Around you demo, so the hotel shows when testing
    return active.demo ? hotels.find((h) => h.id === 'capella-bangkok') ?? null : null;
  }, [tripCollections, hotels, active.tripId, active.demo, to]);
  const score = stay ? computeStayOdds(stay).greatStayOdds : null;

  const path = useMemo(() => (from && to ? smoothFlightPath({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }) : []), [from, to]);
  // the phone's own GPS, which works on a plane without internet, puts the plane where it really is when it gets a fix
  // near the route (Oliver 19 Dec on LO 1285); otherwise, or while looking back or ahead in time, the timetable does
  const gps = useGpsFix(stage === 'air' && !active.demo && !active.preview);
  const gpsOn = useMemo(() => {
    if (!gps || lookMs !== 0 || path.length < 2 || now - gps.at > 3 * 60000) return null;
    const legs = path.slice(1).map((p, k) => distKm(path[k], p));
    const total = legs.reduce((a, x) => a + x, 0);
    let best = Infinity, bestAt = 0, run = 0;
    path.forEach((p, k) => {
      const d = distKm(p, gps);
      if (d < best) { best = d; bestAt = run; }
      if (k < legs.length) run += legs[k];
    });
    // a fix far off the route, or still at the departure airport (a cached ground fix), isn't the plane
    if (best > 250 || (from && distKm(gps, from) < 25 && now - dep > 20 * 60000)) return null;
    // and a phone at home by the airport isn't on the plane either
    if (!gpsOnBoard({ flownKm: bestAt, dueKm: progress * total, minutes: (now - dep) / 60000, before: gps.before, here: gps })) return null;
    return { at: { lat: gps.lat, lng: gps.lng }, progress: Math.max(0, Math.min(1, bestAt / Math.max(1, total))) };
  }, [gps, lookMs, path, now, from, dep, progress]);
  // then where it was really heard (lib/planePosition.ts), as on the Flights page; looking back or ahead in time goes by the timetable
  const heard = usePlanePosition(leg.carrier, from, to, stage === 'air' && !active.demo && !active.preview && lookMs === 0, now, progress, { dep, arr });
  useLivePlane(leg.carrier, from, to, !!heard);
  // its speed and height as it last said them, under the time left: the code on the right already says where it is going (Oliver, 30 Dec 2026)
  const said = stage === 'air' && !active.demo && !active.preview && lookMs === 0 ? planeLastHeard(leg.carrier, from, to) : null;
  const really = gpsOn?.at ?? (heard ? { lat: heard.lat, lng: heard.lng } : null);
  const follow = followSet ?? !!really;
  const routeProgress = gpsOn?.progress ?? heard?.part ?? progress;
  const plane = really ? really : path.length >= 2 ? alongRoute(path, progress) : null;
  // the plane faces along the route where it is now (Oliver 11 Dec: it always pointed east on a north-west to south-east line)
  const heardWay = gpsOn ? null : heard?.said.track ?? null;
  const heading = useMemo(() => heardWay ?? planeHeading(path, routeProgress), [heardWay, path, routeProgress]);
  // flown part coral, the rest white: split the path at the plane
  // the path point just behind the plane, by distance (as alongRoute places it), not by point count
  const planeSeg = useMemo(() => {
    if (path.length < 2) return 0;
    const legs = path.slice(1).map((p, k) => distKm(path[k], p));
    let want = Math.min(1, Math.max(0, routeProgress)) * legs.reduce((a, x) => a + x, 0);
    for (let k = 0; k < legs.length; k++) {
      if (want <= legs[k]) return k;
      want -= legs[k];
    }
    return legs.length - 1;
  }, [path, routeProgress]);
  const split = useMemo(() => {
    if (!plane || path.length < 2) return { flown: [], ahead: path };
    // where it was really heard, the line bends to it, as on the Flights map
    const bent = really ? flightLine(path, plane, gpsOn ? undefined : heard?.trail) : null;
    if (bent) return { flown: bent.path.slice(0, bent.cut + 1), ahead: bent.path.slice(bent.cut) };
    return { flown: [...path.slice(0, planeSeg + 1), plane], ahead: [plane, ...path.slice(planeSeg + 1)] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, plane?.lat, plane?.lng, planeSeg, !!really]);

  // camera: the whole route before take-off and after landing; in the air, close on the plane
  // camera (Oliver 11 Dec: "the plane is always in the top corner"; "when you land shouldn't it zoom into the airport"):
  // everything is framed inside the OPEN map, between the status pill at the top and the strip at the bottom, in
  // either orientation. Before take-off the whole route; in the air the plane in the middle with the way ahead in view;
  // after landing close on the airport and the hotel.
  const [stripH, setStripH] = useState(0);
  // looking along the flight (the hinge, or - and +) keeps the board calm too: the pill at the top says where you'll be
  // (Oliver 23 Dec, his Duo: "when you start scrolling ... the information comes back up, taking up all the space")
  const looking = Math.abs(lookMs) >= 60000;
  // say that the hinge moves the plane (Oliver 26 Dec: "we should make it clear that you can demo it and try it out"): on a
  // demo or preview until it has been tried once, on a real flight only while the controls are up
  const [tilted, setTilted] = useState(false);
  const hingeLooks = Math.abs(lookFrac) > 0.02;
  if (hingeLooks && !tilted) setTilted(true);
  const quiet = calm && !reader && roomy && !taxi && !sheet && !askSleep;
  const tiltHint = stage === 'air' && hingeAngle != null && !tilted && !looking && (isShow || !quiet);
  const hintShown = tiltHint && !foldTip;
  const rowShown = quiet ? switchRow.filter((x) => x.main) : switchRow;
  // a big screen has room for the shortcuts at the foot, in one row, so the map's top stays clear (Oliver, 29 Dec 2026)
  const footRow = Math.min(win.width, win.height) >= 600;
  // in the air the map is framed for the calm board and stays put when the controls come and go over it (his Bangkok pin
  // was under the strip: room was kept for buttons that had faded)
  const calmStrip = useRef(0);
  if (quiet && stripH) calmStrip.current = stripH;
  const camStripH = roomy && calmStrip.current ? calmStrip.current : stripH;
  const camTop = roomy ? 58 : (stage === 'landed' || switchRow?.length ? 108 : 62) + (ownRow ? SWITCH_H + 8 : 0);
  // the map's real size (Oliver 11 Dec: on the half-open Duo the fit used the whole window, so the destination ran off
  // the right edge); the map is drawn only once this is known, so its first camera already fits
  const [mapSize, setMapSize] = useState({ w: 0, h: 0 });
  // nothing covers this map's bottom edge for MapKit: drop the inset the trip page leaves for its sheet
  useClearMapInset();
  // Apple's map centres inside its safe area: the Duo's clock column on the right pushed the plane under the buttons
  const { ref: frameRef, onLayout: measureFrame, safe, safeKey } = useMapSafeArea();
  const chipRoom = roomy ? 30 : stage === 'before' ? 58 : stage === 'landed' ? 52 : 0;
  // the furthest out the map really goes here, once it has shown it will not go as far as it was asked (Google's and
  // Apple's both stop); it goes with the size of the map, so a turned or folded phone finds its own again
  const [held, setHeld] = useState({ zoom: 0, w: 0, h: 0 });
  const heldZoom = held.w === mapSize.w && held.h === mapSize.h ? held.zoom : 0;
  const baseCamera = useMemo(() => {
    if (!from || !to || !(mapSize.w > 0 && mapSize.h > 0) || (IOS && !safe)) return null;
    const W = mapSize.w;
    const H = mapSize.h;
    // the open part of the map: under the flight pill (and the landed pills), right of the control column, above the
    // bottom band and the chip that sits on it
    const cover = {
      top: insets.top + camTop,
      left: toolsLeft + (toolsOver || roomy ? 20 : 74),
      // (the switch sits over the column's top on a fold; the column itself is no wider)
      right: insets.right + (toolsOver && stage !== 'air' ? 74 : 20),
      bottom: Math.min(H * 0.62, (camStripH || H * (H < 560 ? 0.45 : 0.3)) + chipRoom),
    };
    // a phone on its side: the band and chip took all but ~100 pt, too short for London → Bangkok, so Apple's map (which
    // won't zoom out past one world across) threw the fit away and the plane ran off-screen (Oliver 11 Dec). Keep at
    // least 40% of the height open; the route may then touch the top of the band
    cover.bottom = Math.max(0, Math.min(cover.bottom, H - cover.top - Math.max(140, H * 0.4)));
    // the fit frames points, but the pins drawn on them have size: the hotel's logo plate (about 110 pt wide) at the
    // destination end and the plane and airport pills (about 30 pt tall). QA 12 Dec: the Capella plate was cut by the
    // right edge in portrait and the plane sat on the top edge in landscape. Keep room for them inside the open map.
    if (!(showAirportMap && terminalAt)) {
      const east = to.lng >= from.lng;
      const plate = stay ? 60 : 26;
      cover.top += 24;
      // the Duo's clock and Wi-Fi hang down the right edge over the map: the airport tag at that end sat behind them (30 Dec 2026)
      if (IOS && (safe?.right ?? 0) >= 50 && H > 500) cover.top += 44;
      cover.bottom += 10;
      // the origin's pill (e.g. "London  LHR", centred on the airport) needs about half its width clear of the control
      // column on the left as well (coordinator QA 12 Dec: LHR sat under the column and hit the minus button)
      const pill = 48;
      cover.right += east ? plate : pill;
      cover.left += east ? pill : plate;
      // never squeeze the open map below about a third of either side
      const minW = W * 0.34;
      if (W - cover.left - cover.right < minW) {
        const k = (W - minW) / Math.max(1, cover.left + cover.right);
        cover.left = Math.max(toolsLeft + (toolsOver || roomy ? 20 : 74), cover.left * k);
        cover.right *= k;
      }
    }
    type P = { lat: number; lng: number };
    const fit = (pts: P[], maxZoom: number, minSpan = 0.02, centre?: P) => {
      let lats = pts.map((p) => p.lat);
      let lngs = pts.map((p) => p.lng);
      if (centre) {
        // keep `centre` in the middle: mirror the box round it
        const dLat = Math.max(...lats.map((x) => Math.abs(x - centre.lat)));
        const dLng = Math.max(...lngs.map((x) => Math.abs(x - centre.lng)));
        lats = [centre.lat - dLat, centre.lat + dLat];
        lngs = [centre.lng - dLng, centre.lng + dLng];
      }
      let minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
      if (maxLat - minLat < minSpan) { const m = (minLat + maxLat) / 2; minLat = m - minSpan / 2; maxLat = m + minSpan / 2; }
      if (maxLng - minLng < minSpan) { const m = (minLng + maxLng) / 2; minLng = m - minSpan / 2; maxLng = m + minSpan / 2; }
      const box = { minLat, maxLat, minLng, maxLng };
      const keep = stage === 'air' && plane ? plane : from;
      if (IOS) return appleCameraForView(box, W, H, cover, maxZoom, safe, heldZoom ? { zoom: heldZoom, pts, keep, to } : null);
      const cam = cameraForView(box, W, H, cover, maxZoom);
      return heldZoom && cam.zoom < heldZoom ? cameraHeldAt(pts, keep, to, heldZoom, W, H, cover) : cam;
    };
    if (showAirportMap && terminalAt) {
      // the terminal about 250 m across: all the way in, where Apple draws the terminal's inside and Google its indoor
      // floor plans (18+); only `+` used to get there
      // (calmer than all the way in: the terminal and its kerb, about 500 m across, final QA 12 Dec)
      const d = 0.0022;
      return fit([{ lat: terminalAt.lat + d, lng: terminalAt.lng + d * 1.6 }, { lat: terminalAt.lat - d, lng: terminalAt.lng - d * 1.6 }], 17.3, 0.0015, terminalAt);
    }
    if (stage === 'landed') {
      // the arrival airport and the hotel you're heading to (or just the airport, close up)
      return stay ? fit([{ lat: to.lat, lng: to.lng }, { lat: stay.lat, lng: stay.lng }], 12.5, 0.04) : fit([{ lat: to.lat + 0.04, lng: to.lng + 0.06 }, { lat: to.lat - 0.04, lng: to.lng - 0.06 }], 12);
    }
    if (stage === 'air' && plane) {
      const span = Math.max(Math.abs(from.lat - to.lat), Math.abs(from.lng - to.lng) * Math.cos((to.lat * Math.PI) / 180));
      if (follow) {
        // close on the plane, in the middle of the open map: a few hundred km across on a long haul, less on a hop
        // coming in to land: the plane and the airport together, closer and closer
        const near = really ? followView(plane, to) : null;
        if (near && near.kmAcross < 600) {
          const half = near.kmAcross / 2 / 111.2;
          return fit([{ lat: near.lat + half * 0.6, lng: near.lng + half }, { lat: near.lat - half * 0.6, lng: near.lng - half }], 12, 0.1, { lat: near.lat, lng: near.lng });
        }
        const pad = Math.max(0.6, Math.min(3, span * 0.07));
        return fit([{ lat: plane.lat + pad * 0.6, lng: plane.lng + pad }, { lat: plane.lat - pad * 0.6, lng: plane.lng - pad }], 9, 0.5, { lat: plane.lat, lng: plane.lng });
      }
      // the plane and the whole way ahead to the destination
      const ahead = path.slice(planeSeg + 1).filter((_, k, all) => k % 4 === 0 || k === all.length - 1);
      const hotelPt = stay ? [{ lat: stay.lat, lng: stay.lng }] : [];
      // the origin too, so where you left from is on the board beside the controls, not under them
      return fit([{ lat: from.lat, lng: from.lng }, { lat: plane.lat, lng: plane.lng }, ...ahead, { lat: to.lat, lng: to.lng }, ...hotelPt], 9, 0.5);
    }
    return fit([{ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }, ...(stay ? [{ lat: stay.lat, lng: stay.lng }] : []), ...path.filter((_, k) => k % 6 === 0)], 9, 0.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, stage, follow, plane?.lat, plane?.lng, planeSeg, mapSize.w, mapSize.h, camStripH, camTop, chipRoom, insets.top, toolsLeft, insets.right, stay?.id, showAirportMap, terminalAt?.lat, terminalAt?.lng, safeKey, ownRow, heldZoom]);
  const appleRef = useRef<React.ComponentRef<typeof AppleMaps.View>>(null);
  const googleRef = useRef<React.ComponentRef<typeof GoogleMaps.View>>(null);
  // + and − on the controls nudge the framing closer or further out; a new stage starts from the automatic framing
  const [zoomBias, setZoomBias] = useState(0);
  // (and so does switching between the airport and the trip map: a + on the terminal kept the trip map too close)
  useEffect(() => setZoomBias(0), [stage, showAirportMap]);
  const camera = useMemo(() => (baseCamera ? { ...baseCamera, zoom: Math.max(0.5, Math.min(18, baseCamera.zoom + zoomBias)) } : null), [baseCamera, zoomBias]);
  const asked = useRef({ zoom: 0, at: 0 });
  const onGoogleCamera = (e: { zoom: number }) => {
    const z = e?.zoom;
    if (typeof z === 'number') mapWentTo(z, asked.current.zoom);
  };
  const mapWentTo = (z: number, wanted: number) => {
    if (!Number.isFinite(z) || !(z > wanted + 0.25) || z > 3.6 || Date.now() - asked.current.at > 6000) return;
    const { w, h } = mapSize;
    setHeld((o) => (o.zoom && o.w === w && o.h === h && o.zoom <= z + 0.02 ? o : { zoom: z, w, h }));
  };
  const onAppleCamera = (e: { longitudeDelta?: number; coordinates?: { latitude?: number } }) => {
    if (!e?.longitudeDelta || !camera || !(mapSize.w > 0)) return;
    const part = applePart(mapSize.w, mapSize.h, safe);
    mapWentTo(tileZoomOfSpan(e.longitudeDelta, part.w), tileZoomOfApple(asked.current.zoom, part.w, part.h, camera.coordinates.latitude ?? 0));
  };
  // the first camera the map is made with (set once, when the map's size is first known)
  const firstCam = useRef(camera);
  if (!firstCam.current && camera) firstCam.current = camera;
  useEffect(() => {
    if (!camera) return;
    asked.current = { zoom: camera.zoom, at: Date.now() };
    const move = () => {
      if (IOS) Promise.resolve((appleRef.current as any)?.setCameraPosition?.(camera)).catch(() => {});
      else Promise.resolve((googleRef.current as any)?.setCameraPosition?.({ ...camera, duration: 900 })).catch(() => {});
    };
    move();
    // again once the map has settled: a move sent while MapKit is still loading tiles or changing map type is dropped
    // (the Airport map pill switches the map type, and its zoom to the terminal was lost at 500 ms, Oliver 11 Dec)
    const ids = [500, 1200, 2200, 3600].map((ms) => setTimeout(move, ms));
    return () => ids.forEach(clearTimeout);
  }, [camera?.coordinates.latitude, camera?.coordinates.longitude, camera?.zoom, sat, showAirportMap]);

  // pins: airports and the plane as pills, the hotel as its logo plate (Android needs them as pictures)
  const code = (leg.carrier || '').toUpperCase().replace(/\s+/g, '').replace(/^([A-Z0-9]{2})0*/, '$1 ');
  const pillItems: LogoPinItem[] = useMemo(
    () => [
      ...(from ? [{ id: 'tent:from', name: '', pill: { text: `${lt.departPlace ? `${lt.departPlace}  ` : ''}${leg.fromCode || ''}`, bg: '#15110F' } }] : []),
      ...(to ? [{ id: 'tent:to', name: '', pill: { text: `${lt.arrivePlace ? `${lt.arrivePlace}  ` : ''}${leg.toCode || ''}`, bg: '#15110F' } }] : []),
    ],
    [from, to, leg.fromCode, leg.toCode, code, flightColor]
  );
  const { icons: pills, factory: pillFactory } = useLogoPinIcons(pillItems, !IOS);
  // the white plane of every other map (Oliver, 30 Dec 2026: "you could just use the white plane like on the other screens")
  const turn = (((Math.round(heading / 5) * 5) % 360) + 360) % 360;
  const jetItems: LogoPinItem[] = useMemo(() => [{ id: 'tent:plane', name: '', jet: { turn } }], [turn]);
  const { icons: jets, factory: planeFactory } = useLogoPinIcons(jetItems);
  const planeMark = jets['tent:plane'];
  const logoItems: LogoPinItem[] = useMemo(() => (stay?.brand ? [{ id: `tent:${stay.id}`, brand: stay.brand, name: stay.name, pct: score }] : []), [stay, score]);
  const { icons: logos, factory: logoFactory } = useLogoPinIcons(logoItems, Boolean(stay?.brand));
  const logo0 = stay ? logos[`tent:${stay.id}`] : undefined;
  // the plane coming in to land sat under the hotel's plate (final QA 12 Dec, Duo tent: "near Yangon", no plane in
  // sight): when the plane is within a plate's reach of the hotel on screen, the plate steps to the side away from it
  const logo = (() => {
    if (!logo0 || !stay || !plane || stage === 'landed' || !camera || !(mapSize.w > 0)) return logo0;
    const span = 360 / Math.pow(2, camera.zoom);
    const ppd = Math.min(mapSize.w, mapSize.h) / Math.max(1e-6, span);
    const dx = (plane.lng - stay.lng) * ppd * Math.cos((stay.lat * Math.PI) / 180);
    const dy = (stay.lat - plane.lat) * ppd; // screen y grows downwards
    if (Math.abs(dx) > 90 || dy < -70 || dy > 30) return logo0;
    // the plane west of the hotel: the plate drops below the point, mostly to its left, so it stays on screen at the
    // right edge (final test 12 Dec: stepping east cut Capella's plate at the edge); the plane east: the plate goes west
    return { ...logo0, anchor: dx <= 0 ? { x: 0.75, y: -0.35 } : { x: 1.06, y: 0.5 } };
  })();

  const airline = AIRLINE_LOGO_ASSETS[airlineCode(leg.carrier)];
  const status = active.preview
    ? { text: t(active.previewText ?? 'Preview of your last flight'), color: AMBER }
    : active.demo
    ? { text: `Demo · ${active.demo.stage === 'air' ? 'In the air' : active.demo.stage === 'landed' ? 'Landed' : active.demo.stage === 'boarding' ? `Boarding · Gate ${active.demo.gate || 'B32'}` : active.demo.stage === 'delayed' ? `Delayed ${active.demo.delayMinutes || 45}m` : 'On time'}`, color: flightColor }
    : lt.cancelled
    ? { text: 'Cancelled', color: flightColor }
    : stage === 'air'
      // where it really is, as on the Flights page (Oliver, 30 Dec 2026); only while the plane is heard, never a guess
      // (no news since it was due to leave: the card's and the widgets' words, not "In the air" by the clock alone)
      ? { text: heard && !looking ? overNow(heard) : legOnlyDue(live, leg, dep, arr, now) && lt.arriveLocal ? t('Due to land {time}', { time: lt.arriveLocal.split(' ')[0] }) : t('In the air'), color: flightColor }
      : stage === 'landed'
        ? { text: 'Landed', color: flightColor }
        : lt.delayMin
          ? { text: `Delayed ${lt.delayMin}m`, color: flightColor }
          : { text: live ? 'On time' : 'Scheduled', color: flightColor };
  const toZone = airportTimeZone(leg.toCode) || null;
  // the plane sits at `progress` of the path's LENGTH (alongRoute), so what's left is the rest of that length. Counting
  // from the point at progress × the number of points made it climb while the plane moved (5,707 then 5,709, 5,711 mi)
  const pathKm = useMemo(() => path.slice(1).reduce((km, p, k) => km + distKm(path[k], p), 0), [path]);
  // heard: the real distance, the same number as the flight card (the share of the way stops at 98.5%, so it said 59 mi at 42)
  const remainingKm = heard && !gpsOn ? heard.left : plane && path.length >= 2 ? Math.max(0, pathKm * (1 - routeProgress)) : null;
  // the demo shows the trip's own TG917 clocks (21:35 to 15:00, moved by a delay) at every stage, like its Lock Screen
  // card and widget: worked out from each stage's replayed times they changed every stage (retest 12 Dec)
  const demoLeg = active.demo ? SHOWCASE_DEMO_META.arrivalLeg : null;
  const addClk = (c?: string, m = 0) => {
    const x = /^(\d{1,2}):(\d{2})/.exec(c || '');
    if (!x) return undefined;
    const t = (((+x[1] * 60 + +x[2] + m) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };
  const demoLate = active.demo?.delayMinutes || 0;
  const depClock = (demoLeg ? addClk(demoLeg.departTime, demoLate) : undefined) ?? (lt.departLocal || '').split(' ')[0];
  const arrClock = (demoLeg ? addClk(demoLeg.arriveTime, demoLate) : undefined) ?? (lt.arriveLocal || '').split(' ')[0];
  const arrHome = demoLate ? addClk(homeLanding(planned) ?? undefined, demoLate) : homeLanding(demoLeg ? planned : lt);
  const departWas = demoLeg ? (demoLate ? demoLeg.departTime : undefined) : lt.departWas;
  const tiles = (
    stage === 'landed'
      ? [
          { k: 'BAGGAGE BELT', v: live?.arrive.baggage || 'TBC' },
          live?.arrive.terminal ? { k: 'ARRIVED AT', v: `Terminal ${live.arrive.terminal}` } : null,
          // the belt alone left most of the row empty (Oliver 11 Dec): how the landing went fills it
          typeof live?.arrive.delay === 'number'
            ? { k: 'LANDED', v: live.arrive.delay >= 5 ? `${live.arrive.delay} min late` : live.arrive.delay <= -5 ? `${-live.arrive.delay} min early` : 'On time' }
            : null,
        ]
      : stage === 'before'
        ? [
            live?.depart.terminal || leg.terminal ? { k: 'TERMINAL', v: String(live?.depart.terminal || leg.terminal) } : null,
            { k: 'GATE', v: live?.depart.gate || leg.gate || 'TBC' },
            leg.seat ? { k: 'SEAT', v: leg.seat } : null,
          ]
        : [
            leg.seat ? { k: 'SEAT', v: leg.seat } : null,
          ]
  ).filter((x): x is { k: string; v: string } => Boolean(x));

  const wide = win.width > win.height;
  // folded Duo / phone on its side: about 460 pt tall, so the board stays compact and the map shows (Oliver 11 Dec)
  // tent and any sideways screen under ~1000 pt tall: the band is compact so the map keeps well over half (Oliver's Duo
  // 12 Dec: "it's too much in the bottom part and you can't see the map")
  const short = win.height < 560 || (wide && win.height < 1000);
  const sameClock = lt.diffLabel === 'same time';
  // the demo keeps its own clock (final test 12 Dec: "Bangkok 11:49" beside "1h 30m to Bangkok, lands 15:00"): the
  // demo's now, on TG917's real July dates, shown in each zone, so the tiles agree with the countdown
  const demoNowAt = (() => {
    if (!demoLeg?.date || !demoLeg.departTime) return null;
    const d0 = localTimeToDate(demoLeg.date, demoLeg.departTime, airportTimeZone(demoLeg.fromCode) || 'Europe/London');
    return d0 ? new Date(d0.getTime() + demoLate * 60000 + (shownNow - dep)) : null;
  })();
  const zoneNow = (zone: string | null) => (demoNowAt && zone ? formatInZone(demoNowAt, zone) : localNow(zone));
  const destNow = zoneNow(toZone);
  const H = win.height;
  // compact like Flighty (Oliver 11 Dec: "not take up lots of space"): the map gets about two thirds
  const codeSize = short ? 26 : 40;
  const timeSize = short ? 15 : 22;
  const heroSize = short ? 30 : 46;
  const factSize = short ? 17 : 26;
  const fadeH = short ? 70 : 110;
  // the shared rail (components/MapRail): its buttons, and how much of the top left it takes, so the pills sit beside it
  const everyTool: RailButton[] = [
    { k: 'sat', icon: sat ? 'map' : 'globe', label: sat ? 'Show the standard map' : 'Show the satellite map', done: sat ? 'Standard map' : 'Satellite map (needs internet)', onPress: toggleSat },
    { k: 'saved', icon: savedMap ? 'cloud-done-outline' : 'cloud-offline-outline', label: savedMap ? 'Show the live map' : 'Show the saved map (works without internet)', done: savedMap ? 'Live map (needs internet)' : 'Saved map: works without internet', onPress: () => setSavedPick(!savedMap) },
    ...(rearOk ? [{ k: 'rear', icon: 'phone-portrait-outline', label: 'Show the board on the outer screen', onPress: () => { void startRearDisplay(); } }] : []),
    { k: 'awake', icon: keepOn ? 'sunny' : 'moon', label: keepOn ? 'Let the screen sleep (saves battery)' : 'Keep the screen on', done: keepOn ? 'Screen can sleep (saves battery)' : 'Screen stays on', optional: true, onPress: () => { lightImpact(); setKeepOn((v) => !v); lastAsk.current = Date.now(); } },
    { k: 'follow', icon: follow ? 'contract' : 'locate', label: follow ? 'Show the whole route' : 'Follow the plane', done: follow ? 'Whole route' : 'Following the plane', onPress: () => setFollow(!follow) },
    { k: 'in', icon: 'add', size: 24, label: 'Zoom in', optional: true, onPress: () => setZoomBias((z) => Math.min(8, z + 1)) },
    { k: 'out', icon: 'remove', size: 24, label: 'Zoom out', optional: true, onPress: () => setZoomBias((z) => Math.max(-6, z - 1)) },
    { k: 'close', icon: 'close', label: 'Close the flight board', onPress: onHide },
  ];
  // the ones you use, the rest one tap away (Oliver, 29 Dec 2026: "there's too many bars on top of each other")
  const [allTools, setAllTools] = useState(false);
  const flightRail: RailButton[] = [
    ...everyTool.filter((b) => b.k !== 'close' && (allTools || b.k === 'sat' || b.k === 'follow')),
    { k: 'more', icon: allTools ? 'chevron-up' : 'ellipsis-horizontal', label: allTools ? 'Fewer buttons' : 'More buttons', onPress: () => setAllTools((v) => !v) },
    ...everyTool.filter((b) => b.k === 'close'),
  ];
  const railTop = insets.top + 10 + swOff;
  const railBottom = win.height - (stripH || win.height * 0.3) - fadeH - 40;
  const railW = railWidth(flightRail, railTop, railBottom) + 10;
  const railRight = toolsLeft + 10 + (toolsOver ? 0 : railW);
  // the Duo's clock column only takes the top of its edge, so the strip along the foot runs under it to the corner; everywhere
  // else (a phone on its side: camera one end, Android's navigation buttons the other) each end keeps its own space
  // (beside the app's own menu bar on an open Android foldable the words stop short of it: it covered "LHR 19:06", 29 Dec 2026)
  const sidePad = toolsOver ? toolsLeft + 10 : Math.max(18, insets.left + 14);
  const sidePadR = Platform.OS === 'ios' && insets.left < 20 ? 18 : Math.max(18, insets.right + 14);
  // the iPhone Duo's front screen lying on its side has its camera in the bottom right corner, over the last fact
  // ("Remaining dista...", 26 Dec): the row of facts stops short of it
  const factsPadR = Platform.OS === 'ios' && foldedNow && win.width > win.height ? Math.max(sidePadR, 76) : sidePadR;
  const driveMin = stay && to ? Math.max(5, Math.round(((distKm({ lat: to.lat, lng: to.lng }, { lat: stay.lat, lng: stay.lng }) * 1.25) / 60) * 12) * 5) : null;
  const farDays = calendarDaysUntil(leg.date) ?? Math.round((dep - now) / 86400000);
  const farDay = new Date(`${leg.date}T12:00:00`).toLocaleDateString(getLanguage() === 'en' ? 'en-GB' : getLanguage(), { weekday: 'short', day: 'numeric', month: 'short' });
  type Fact = { k: string; v: React.ReactNode; dim?: boolean; hl?: boolean; hotel?: Hotel; onPress?: () => void };
  // the hotel you're flying to, with its logo and StayOdds %, first in the row at every stage: StayOdds' own touch
  // on the board (Oliver 11 Dec: "so it's not just a rip-off of Flighty"); after landing it also says how far it is
  const driveLabel = driveMin != null ? `${driveMin >= 60 ? `${Math.floor(driveMin / 60)}h ${driveMin % 60}m` : `${driveMin} min`} drive` : null;
  const hotelFact: Fact | null = stay
    ? { k: stage === 'landed' && driveLabel ? driveLabel : stay.name.replace(/^The\s+/i, ''), v: score != null ? `${score}%` : '', hotel: stay, onPress: () => openHotelPage(stay.id, onAside) }
    : null;
  const factsRaw: (Fact | null)[] =
    far
      ? [
          hotelFact,
          leg.terminal ? { k: 'Terminal', v: String(leg.terminal) } : null,
          leg.seat ? { k: 'Seat', v: leg.seat } : null,
          { k: lt.arrivePlace || leg.toCode || 'Arrival', v: destNow },
        ]
      : stage === 'before'
      ? [
          hotelFact,
          { k: 'Terminal', v: String(live?.depart.terminal || leg.terminal || '—') },
          { k: 'Gate', v: live?.depart.gate || leg.gate || 'TBC', dim: !(live?.depart.gate || leg.gate) },
          leg.seat ? { k: 'Seat', v: leg.seat } : { k: lt.arrivePlace || 'Arrival', v: destNow },
        ]
      : stage === 'air'
        ? [
            hotelFact,
            // one name when the destination and home share the clock and the name ("UK & UK", 19 Dec on LO 1285)
            { k: sameClock && (lt.arrivePlace || leg.toCode) !== lt.homeName ? `${lt.arrivePlace || leg.toCode} & ${lt.homeName}` : lt.arrivePlace || leg.toCode || '', v: destNow },
            sameClock ? null : { k: lt.homeName || 'Home', v: zoneNow(homeZone) },
            remainingKm != null ? { k: 'Remaining distance', v: heard && !gpsOn ? <WayLeft pos={heard} now={now} /> : fmtDist(remainingKm) } : null,
          ]
        : [
            // after landing the bags come first, in the brand colour with a suitcase (Oliver 11 Dec)
            { k: 'Baggage belt', v: live?.arrive.baggage || 'TBC', dim: !live?.arrive.baggage, hl: Boolean(live?.arrive.baggage) },
            { k: lt.arrivePlace || 'Local time', v: destNow },
            hotelFact,
          ];
  // the same moving figures as the Flights page: they run from one look to the next (Oliver, 30 Dec 2026: "it doesn't look like the
  // speed and time are updating")
  const saidBits: React.ReactNode[] = !said || !(said.kmh || said.altM) ? [] : [
    said.kmh ? <Rolls key="fast" v={said.kmh} at={said.at} show={planeFast} /> : null,
    said.altM ? <Rolls key="high" v={said.altM} at={said.at} show={planeHighLive} /> : null,
    now - said.at > 10 * 60_000 ? t('at {time}', { time: new Date(said.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }) : null,
  ].filter(Boolean);
  const factsAll = factsRaw.filter((x): x is Fact => Boolean(x));
  // after landing, the tip for the time it is there now (it said "no coffee after 14:00" at 15:08, final test 12 Dec)
  const landedHour = parseInt((zoneNow(toZone) || '').slice(0, 2), 10);
  const jetLine = jet ? `Jet lag, ${jet.shiftHours}h ${jet.direction === 'east' ? 'ahead' : 'behind'}: ${stage === 'landed' ? jetLagFirstDayTip(jet.direction, Number.isFinite(landedHour) ? landedHour : null) : jet.onBoard}` : null;
  // the arrival card: plugs, money, tipping, emergency number, SIM, for the country you've just landed in
  // flying back to where the trip started, or landing in your own time zone: you're going home, so no eSIM or welcome card
  const goingHome = homewardLegs.has(leg) || (!!destZone && destZone === homeZone);
  const arrivalAny = goingHome ? null : arrivalInfo(stay?.country, destZone);
  const arrival = stage === 'landed' ? arrivalAny : null;
  const partnerPlace = { country: stay?.country ?? arrivalAny?.country ?? null, city: lt.arrivePlace || stay?.location || null };
  // the strip keeps every figure, calm or not: the hotel's logo and score stay on the flight screen (Oliver 23 Dec)
  const facts = factsAll;
  const lookChip = stage === 'air' && plane ? (looking ? `${lookMs > 0 ? `In ${hm(lookMs)}` : `${hm(-lookMs)} ago`} · ${overPlace(plane.lat, plane.lng)}` : `Now · ${overPlace(plane.lat, plane.lng)}`) : null;
  const at180 = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: Platform.OS === 'ios' ? in180(p.lng) : p.lng });
  const flownLine = split.flown.map(at180);
  // a new id whenever the plane has moved: the maps keep an overlay with the same id as it was, so the line stood still
  // while the plane moved (Oliver 13 Dec). By the plane's own place, not the timetable's: once it is really heard the plane
  // steps to where it is and the line went on past it (Oliver, 30 Dec 2026, BA277)
  const mv = plane ? `${plane.lat.toFixed(2)},${plane.lng.toFixed(2)}` : 'all';
  const aheadLine = split.ahead.map(at180);

  const sleepCard = askSleep ? (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 70, alignItems: 'center', zIndex: 50 }}>
      <View style={{ maxWidth: 420, marginHorizontal: 16, backgroundColor: 'rgba(20,19,17,0.94)', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="battery-half" size={20} color={CORAL} />
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900', flexShrink: 1 }}>{t('Keep the screen on?')}</Text>
        </View>
        <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 14, marginTop: 4 }}>{t('The flight board keeps your screen on, which uses battery. With no answer, it lets the screen sleep in 2 minutes.')}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Pressable onPress={() => answerSleep(false)} accessibilityRole="button" style={{ flex: 1, backgroundColor: CORAL, borderRadius: 999, paddingVertical: 10, alignItems: 'center' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }}>{t('Let it sleep')}</Text>
          </Pressable>
          <Pressable onPress={() => answerSleep(true)} accessibilityRole="button" style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, paddingVertical: 10, alignItems: 'center' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{t('Keep it on')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  ) : null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <View
        ref={frameRef}
        style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0A09' }]}
        onLayout={(e) => {
          measureFrame();
          const { width, height } = e.nativeEvent.layout;
          setMapSize((m) => (Math.abs(m.w - width) < 1 && Math.abs(m.h - height) < 1 ? m : { w: width, h: height }));
        }}
      >
        {firstCam.current ? (
          IOS ? (
            <AppleMaps.View
              ref={appleRef}
              style={StyleSheet.absoluteFill}
              cameraPosition={firstCam.current}
              colorScheme={'DARK' as never}
              markers={[]}
              annotations={[
                ...(from ? [{ id: 'tent:from', coordinates: { latitude: from.lat, longitude: from.lng }, text: leg.fromCode || '', backgroundColor: '#15110F', textColor: '#FFFFFF' }] : []),
                ...(to ? [{ id: 'tent:to', coordinates: { latitude: to.lat, longitude: to.lng }, text: leg.toCode || '', backgroundColor: CORAL, textColor: '#FFFFFF' }] : []),
                ...(stay && logo ? [{ id: `logo:${stay.id}`, coordinates: { latitude: stay.lat, longitude: stay.lng }, text: '', icon: logo.ref, anchor: logo.anchor }] : []),
                ...(plane && stage === 'air' ? [planeMark ? { id: 'tent:plane', coordinates: { latitude: plane.lat, longitude: plane.lng }, text: '', icon: planeMark.ref, anchor: planeMark.anchor } : { id: 'tent:plane', coordinates: { latitude: plane.lat, longitude: plane.lng }, text: '✈', backgroundColor: '#FFFFFF', textColor: '#1B1A17' }] : []),
              ] as never}
              polylines={[
                ...(aheadLine.length >= 2 ? [{ id: `tent:ahead:${mv}`, coordinates: aheadLine, color: '#FFFFFF', width: 4, contourStyle: 'GEODESIC' as never }] : []),
                ...(flownLine.length >= 2 ? [{ id: `tent:flown:${mv}`, coordinates: flownLine, color: flightColor, width: 5, contourStyle: 'GEODESIC' as never }] : []),
              ]}
              onCameraMove={onAppleCamera}
              properties={appleProps(sat && !showAirportMap, stage === 'landed')}
              uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
            />
          ) : (
            <GoogleMapView
              ref={googleRef}
              style={StyleSheet.absoluteFill}
              cameraPosition={firstCam.current}
              onCameraMove={onGoogleCamera as never}
              colorScheme={'DARK' as never}
              properties={googleProps(sat && !showAirportMap, stage === 'landed')}
              markers={[
                ...(from && pills['tent:from'] ? [{ id: 'tent:from', coordinates: { latitude: from.lat, longitude: from.lng }, icon: pills['tent:from'].ref, anchor: { x: 0.5, y: 0.5 } }] : []),
                ...(to && pills['tent:to'] ? [{ id: 'tent:to', coordinates: { latitude: to.lat, longitude: to.lng }, icon: pills['tent:to'].ref, anchor: { x: 0.5, y: 0.5 } }] : []),
                ...(stay && logo ? [{ id: `logo:${stay.id}`, coordinates: { latitude: stay.lat, longitude: stay.lng }, icon: logo.ref, anchor: logo.anchor }] : []),
                ...(plane && stage === 'air' && planeMark ? [{ id: 'tent:plane', coordinates: { latitude: plane.lat, longitude: plane.lng }, icon: planeMark.ref, anchor: planeMark.anchor, zIndex: 30 }] : []),
              ] as never}
              polylines={[
                ...(aheadLine.length >= 2 ? [{ id: `tent:ahead:${mv}`, coordinates: aheadLine, color: '#FFFFFF', width: 4 * PixelRatio.get(), geodesic: true }] : []),
                ...(flownLine.length >= 2 ? [{ id: `tent:flown:${mv}`, coordinates: flownLine, color: flightColor, width: 5 * PixelRatio.get(), geodesic: true }] : []),
              ]}
              uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, indoorLevelPickerEnabled: showAirportMap } as never}
            />
          )
        ) : null}
        {savedMap && from && to && mapSize.w > 0 && path.length >= 2 ? (
          <OfflineRouteMap
            width={mapSize.w}
            height={mapSize.h}
            cover={{
              top: insets.top + camTop,
              left: toolsLeft + (toolsOver || roomy ? 20 : 74),
              right: insets.right + (toolsOver && stage !== 'air' ? 74 : 20),
              bottom: Math.max(0, Math.min(mapSize.h * 0.62, (camStripH || mapSize.h * 0.3) + chipRoom, mapSize.h - 140)),
            }}
            path={path}
            flown={stage === 'air' ? split.flown : []}
            ahead={stage === 'air' && plane ? split.ahead : path}
            plane={stage === 'air' ? plane : null}
            heading={heading}
            from={{ lat: from.lat, lng: from.lng }}
            to={{ lat: to.lat, lng: to.lng }}
            fromCode={String(leg.fromCode || '').toUpperCase()}
            toCode={String(leg.toCode || '').toUpperCase()}
            flightColor={flightColor}
            zoom={zoomBias}
            follow={follow}
          />
        ) : null}
      </View>

      {/* Flighty layout (Oliver 11 Dec): the map fills the screen, controls in one glass column on the right, the flight
          as a little pill at the top, and a full-width dark band at the bottom with the profile curve edge to edge */}
      {/* beside the switch on a wide screen; on a narrow one (an iPhone upright) the row under it, right of the rail */}
      <View style={{ position: 'absolute', top: insets.top + 10 + (ownRow && !quiet ? SWITCH_H + 8 : 0), left: quiet ? toolsLeft + 10 : foldedNow && !ownRow ? Math.max(insets.left + 20 + SWITCH_W, railRight) : railRight, right: insets.right + 10 + (toolsOver && !quiet ? railW : 0), alignItems: 'center' }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(245,240,232,0.92)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          {hintShown ? <Ionicons name="swap-horizontal" size={16} color={CORAL} /> : airline ? <Image source={airline.src} style={{ height: 16, width: Math.min(16 * airline.ratio, 100) }} resizeMode="contain" /> : <Ionicons name="airplane" size={15} color={CORAL} />}
          {hintShown ? null : <Text style={{ color: '#1B1A17', fontSize: 15, fontWeight: '900' }}>{code}</Text>}
          {hintShown ? null : <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.color }} />}
          <Text style={{ color: '#1B1A17', fontSize: 14, fontWeight: '800', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{foldTip ? t('Front screen: close it, then open it as a tent') : quiet && looking && lookChip ? lookChip : hintShown ? t('Tilt the phone to move the plane') : status.text}</Text>
          {/* demo only: step the demo flight on without leaving the board (Oliver 11 Dec) */}
          {active.demo && !quiet ? (
            <Pressable onPress={() => { lightImpact(); void demoNextStage(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Next stage of the demo flight')} style={{ marginLeft: 2, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#1B1A17', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900' }}>Next</Text>
              <Ionicons name="play-skip-forward" size={13} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>
        {/* the tent's "next trip" board: switch to Around the next hotel, its taxi card or the bedside clock (12 Dec) */}
        {rowShown.length && !footRow ? (
          <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
            {rowShown.map((it) => (
              <Pressable key={it.k} onPress={() => { lightImpact(); it.on(); }} accessibilityRole="button" accessibilityLabel={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: it.main ? CORAL : 'rgba(11,10,9,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Ionicons name={it.icon} size={15} color="#FFFFFF" />
                <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800', maxWidth: 220 }}>{it.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {stage === 'landed' ? (
          <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
            {stay ? (
              <Pressable onPress={() => { lightImpact(); setTaxi(true); }} accessibilityRole="button" accessibilityLabel={`Show the taxi driver ${stay.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
                <Ionicons name="car" size={16} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>Show the driver</Text>
              </Pressable>
            ) : null}
            {terminalAt ? <AirportMapPill on={airportMap} terminal={arrTerminal} onPress={() => { lightImpact(); setAirportMap((v) => !v); }} /> : null}
          </View>
        ) : null}
      </View>
      {/* top LEFT: the Duo keeps its clock and wifi pill on the right edge, which the controls kept running into (Oliver 11 Dec) */}
      {foldedNow && !quiet ? (
        <View style={{ position: 'absolute', top: insets.top + 10, left: insets.left + 10 }}>
          <BoardsJournalSwitch value="boards" />
        </View>
      ) : null}
      {/* the shared rail rule (components/MapRail): ends above the fade over the band, + and - go first when short */}
      {quiet ? null : <MapRail top={toolsOver ? insets.top + 10 : railTop} {...(toolsOver ? { right: insets.right + 10 } : { left: toolsLeft + 10 })} bottom={railBottom} buttons={flightRail} />}

      {/* the band, as Flighty: a fade from the map into black, the curve edge to edge, the airport codes inside its ends
          with their times just under, the time left in the middle, and three facts along the bottom */}
      {/* Flighty layout, stacked from the bottom up and as short as it can be (Oliver 11 Dec: "too big ... should be
          right at the bottom"): codes, times and the time left on one row, a slim flight line under them, the facts
          last. A smooth fade above it into solid black, so nothing on the map shows behind the text. */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 4, paddingBottom: insets.bottom + (short ? 8 : 14) }} pointerEvents="box-none" onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setStripH((v) => (Math.abs(v - h) < 4 ? v : h)); }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -fadeH }}>
          <Fade height={fadeH + 4} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 4, bottom: 0, backgroundColor: 'rgb(5,5,6)' }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingLeft: sidePad, paddingRight: sidePadR }} pointerEvents="none">
          <View style={{ minWidth: 80 }}>
            <Text style={{ color: '#FFFFFF', fontSize: codeSize, fontWeight: '800', letterSpacing: -0.5 }}>{leg.fromCode || ''}</Text>
            <Text style={{ fontSize: timeSize, fontWeight: '700', fontVariant: ['tabular-nums'], color: flightColor }}>{depClock || '--:--'}</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ color: stage === 'landed' ? '#FFFFFF' : flightColor, fontSize: heroSize, fontWeight: '700', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {/* in the air it follows the time dial: look 1 h ahead and 1 h less is left (Oliver 11 Dec) */}
              {stage === 'landed' ? 'Landed' : far ? timeLength(farDays) : hm(stage === 'before' ? dep - now : Math.max(0, arr - shownNow))}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '100%' }}>
              {saidBits.length && said && isLive(said.at, now) ? <LiveDot color="#4FB3B8" size={8} /> : null}
              <Text style={{ color: SUB, fontSize: heroSize * 0.4, fontWeight: '600', fontVariant: ['tabular-nums'], flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {saidBits.length ? saidBits.map((x, i) => <React.Fragment key={i}>{i ? ' · ' : ''}{x}</React.Fragment>) : stage === 'before' ? (departWas ? `to take-off · was ${departWas}` : far ? `${t('to take-off')} · ${farDay}` : 'to take-off') : `${stage === 'air' ? 'to' : 'in'} ${lt.arrivePlace || leg.toCode || ''}`}
              </Text>
            </View>
          </View>
          <View style={{ minWidth: 80, alignItems: 'flex-end' }}>
            <Text style={{ color: '#FFFFFF', fontSize: codeSize, fontWeight: '800', letterSpacing: -0.5 }}>{leg.toCode || ''}</Text>
            <Text style={{ fontSize: timeSize, fontWeight: '700', fontVariant: ['tabular-nums'], color: flightColor }}>{arrClock || '--:--'}</Text>
            {arrHome ? <Text style={{ fontSize: Math.max(13, timeSize * 0.62), fontWeight: '800', fontVariant: ['tabular-nums'], color: '#FFFFFF' }}>{t('{time} at home', { time: arrHome })}</Text> : null}
          </View>
        </View>
        <View style={{ marginLeft: sidePad, marginRight: sidePadR, marginTop: short ? 4 : 10, marginBottom: short ? 6 : 14 }} pointerEvents="none">
          <ProfileCurve progress={progress} stage={stage} h={short ? 18 : 34} color={flightColor} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', paddingLeft: sidePad, paddingRight: factsPadR }}>
          {facts.map((x, i) => (
            <Pressable
              key={x.k}
              disabled={!x.onPress}
              onPress={x.onPress}
              // equal shares of the row, so three or four facts always fit between the edges (Oliver 11 Dec, iPhone
              // upright: the row ran off both sides and "Remaining distance" was cut to "Remaining…")
              style={{ flex: 1, flexBasis: 0, maxWidth: facts.length <= 2 ? 220 : undefined, alignItems: 'center', paddingHorizontal: short ? 6 : 10, borderLeftWidth: i ? 1 : 0, borderLeftColor: 'rgba(255,255,255,0.22)' }}
            >
              {/* a narrow front screen: the logo stands over the score instead of running off the edge */}
              <View style={{ flexDirection: 'row', flexWrap: x.hotel ? 'wrap' : 'nowrap', justifyContent: 'center', maxWidth: '100%', alignItems: 'center', columnGap: 6, rowGap: 2 }}>
                {x.hotel ? (
                  <View style={{ backgroundColor: '#FFFFFF', borderRadius: 7, paddingHorizontal: 6, height: factSize * 1.15, justifyContent: 'center' }}>
                    {x.hotel.brand ? <BrandPlate brand={x.hotel.brand} hotelId={x.hotel.id} height={factSize * 0.7} maxWidth={factSize * 3.4} bare onLight /> : <Ionicons name="bed" size={factSize * 0.7} color="#1B1A17" />}
                  </View>
                ) : null}
                {x.hl ? <Ionicons name="briefcase" size={factSize * 0.75} color={CORAL_SOFT} /> : null}
                <Text style={{ color: x.hl || x.hotel ? CORAL_SOFT : x.dim ? SUB : '#FFFFFF', fontSize: x.hl ? factSize * 1.15 : factSize, fontWeight: '700', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{x.v}</Text>
              </View>
              <Text style={{ color: '#FFFFFF', fontSize: Math.max(11, factSize * 0.6), fontWeight: '500', textAlign: 'center', lineHeight: Math.max(13, factSize * 0.7) }} numberOfLines={short ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.7}>{x.k}</Text>
            </Pressable>
          ))}
        </View>
        {footRow && rowShown.length ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 14, paddingLeft: sidePad, paddingRight: sidePadR }}>
            {rowShown.map((it) => (
              <Pressable key={it.k} onPress={() => { lightImpact(); it.on(); }} accessibilityRole="button" accessibilityLabel={it.label} style={{ flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: it.main ? CORAL : 'rgba(255,255,255,0.14)', borderRadius: 999, paddingHorizontal: 16 }}>
                <Ionicons name={it.icon} size={17} color="#FFFFFF" />
                <Text numberOfLines={1} style={{ flexShrink: 1, color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{it.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {jetLine && !quiet ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: short ? 5 : 10, paddingLeft: sidePad, paddingRight: sidePadR }} pointerEvents="none">
            {/* two lines at a readable size rather than one line shrunk to nothing (Oliver 11 Dec, iPhone 17 Pro Max) */}
            <Ionicons name="moon" size={Math.max(15, factSize * 0.55)} color={SUB} />
            <Text style={{ color: SUB, fontSize: Math.max(14, factSize * 0.55), lineHeight: Math.max(14, factSize * 0.55) * 1.3, fontWeight: '600', flexShrink: 1, textAlign: 'center' }} numberOfLines={short ? 1 : 2} adjustsFontSizeToFit={short} minimumFontScale={0.85}>{jetLine}</Text>
          </View>
        ) : null}
      </View>
      {/* above the strip: the time dial's "where you'll be", or after landing the arrival card */}
      {quiet ? null : lookChip ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: stripH + 10, alignItems: 'center' }} pointerEvents="box-none">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(11,10,9,0.88)', borderRadius: 999, paddingLeft: 6, paddingRight: 6, paddingVertical: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
            <Pressable onPress={() => step(-1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Half an hour back')} style={styles.step}>
              <Ionicons name="remove" size={18} color="#FFFFFF" />
            </Pressable>
            <Ionicons name="time" size={18} color={flightColor} />
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{lookChip}</Text>
            <Pressable onPress={() => step(1)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Half an hour ahead')} style={styles.step}>
              <Ionicons name="add" size={18} color="#FFFFFF" />
            </Pressable>
            {looking ? (
              <Pressable onPress={backToNow} accessibilityRole="button" accessibilityLabel={t('Back to now')} style={{ backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
                <Text style={{ color: '#1B1A17', fontSize: 14, fontWeight: '900' }}>Now</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : stage === 'before' && !goingHome && partnerOptions('esim', deals, partnerPlace).length ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: stripH + 10, alignItems: 'center' }} pointerEvents="box-none">
          <Pressable onPress={() => { lightImpact(); setSheet('esim'); }} accessibilityRole="button" accessibilityLabel={t('Get an eSIM before you fly')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
            <Ionicons name="cellular" size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }}>{`Get an eSIM${partnerPlace.country ? ` for ${partnerPlace.country}` : ''} before you fly`}</Text>
          </Pressable>
        </View>
      ) : arrival ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: stripH + 10 }} pointerEvents="box-none">
          {/* the row starts right of the control column, which it ran under ("Type C, F" cut at the edge, Oliver's Duo 12 Dec) */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingLeft: Math.max(insets.left + 72, sidePad), paddingRight: sidePadR, flexGrow: 1, justifyContent: 'center' }}>
            {([
              { i: 'flag', t: `Welcome to ${arrival.country}` },
              { i: 'cellular', t: `eSIM, or ${arrival.sim}`, k: 'esim' },
              { i: 'car', t: 'Airport transfer', k: 'transfer' },
              { i: 'flash', t: arrival.plugs, k: 'plugs' },
              { i: 'cash', t: arrival.currency, k: 'money' },
              { i: 'restaurant', t: `Tip: ${arrival.tipping}` },
              { i: 'medkit', t: `Emergency ${arrival.emergency}` },
            ] as { i: string; t: string; k?: PartnerTopic }[]).map((c, i) => {
              const tap = c.k && partnerOptions(c.k, deals, partnerPlace).length ? c.k : null;
              return (
                <Pressable key={c.i} disabled={!tap} onPress={() => { if (tap) { lightImpact(); setSheet(tap); } }} accessibilityRole={tap ? 'button' : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: i ? 'rgba(11,10,9,0.85)' : CORAL, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, borderWidth: i ? 1 : 0, borderColor: tap ? 'rgba(255,138,92,0.7)' : 'rgba(255,255,255,0.14)' }}>
                  <Ionicons name={c.i as never} size={15} color={i ? CORAL_SOFT : '#FFFFFF'} />
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }} numberOfLines={1}>{c.t}</Text>
                  {tap ? <Ionicons name="chevron-forward" size={13} color={CORAL_SOFT} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      {taxi && stay ? <TaxiCard hotel={stay} onClose={() => setTaxi(false)} modeSwitch={foldedNow} /> : null}
      {sheet ? <PartnerSheet topic={sheet} options={partnerOptions(sheet, deals, partnerPlace)} onClose={() => setSheet(null)} /> : null}
      {/* on top of the board: it sat under the board's opaque frame, so nobody saw it and the screen just slept (QA 13 Dec 2026) */}
      {sleepCard}
      {pillFactory}
      {planeFactory}
      {logoFactory}
    </View>
  );
}

const styles = StyleSheet.create({
  ctl: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  step: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  code: { position: 'absolute', color: '#FFFFFF', fontWeight: '800', letterSpacing: -0.5 },
  time: { position: 'absolute', fontWeight: '700', fontVariant: ['tabular-nums'] },
  panel: {
    position: 'absolute',
    backgroundColor: 'rgba(11,10,9,0.9)',
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
});

/**
 * Tent mode on a trip day with no flight (Oliver 11 Dec): you're at one of your trip's places, so the stood-up
 * screen shows where you are on the map, with the places around you pinned and as photo cards to tap for directions.
 * Nothing shows when you're not near a trip hotel.
 */
/** The town itself out ("Reykjavík · Capital and most populous city of Iceland"), one card per building ("Althing" and
 *  "Alþingishúsið", 30 m apart), drawings and logos out (a line drawing of the Althing on card 3), nearest first. */
function cleanPlaces(list: AroundPlace[], stay: { location?: string | null; country?: string | null }): AroundPlace[] {
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const town = norm(String(stay.location || '').split(',').pop() || '');
  const towns = new Set([town, ...String(stay.location || '').split(',').map((x) => norm(x)), norm(String(stay.country || ''))].filter((x) => x.length > 2));
  const TOWNY = /\b(capital|most populous|largest city|city (in|of)|town (in|of)|village (in|of)|municipality|country in|district (in|of)|neighbou?rhood (in|of)|region (in|of)|suburb|county (in|of))\b/i;
  const DRAWING = /\.svg|drawing|diagram|logo|coat_of_arms|flag_of|_map|plan\.|locator|seal_of/i;
  const out: AroundPlace[] = [];
  for (const p of [...list].sort((a, b) => a.km - b.km)) {
    if (towns.has(norm(p.name)) || TOWNY.test(`${p.about ?? ''}`)) continue;
    if (DRAWING.test(decodeURIComponent(String(p.photo || '')))) continue;
    const n = norm(p.name);
    const dup = out.some((q) => distKm({ lat: q.lat, lng: q.lng }, { lat: p.lat, lng: p.lng }) < 0.08 || (n.length > 4 && (norm(q.name).includes(n) || n.includes(norm(q.name)))));
    if (!dup) out.push(p);
  }
  return out;
}

/** "Buddhist temple in Bangkok, Thailand" → "Buddhist temple" (the board already says where you are) */
function shortAbout(about?: string | null): string {
  const a = (about || '').trim();
  let cut = a.replace(/\s+in\s+[^,]+(,\s*[^,]+)*$/i, '').trim();
  // a long one keeps its first words: "Cathedral of the Catholic Archdiocese of Bangkok" → "Cathedral" (it was cut to
  // "…of Bangk…" on the Around board)
  if (cut.length > 30) cut = cut.split(/\s+(?:of|in|on|at|for|and|with|from)\s+|,|;|\(/i)[0].trim();
  return cut.length >= 4 ? cut : a;
}

/** Hotels aren't "places around you" (Oliver 11 Dec: Mandarin Oriental was card 5 next to Capella) */
const LODGING = /\b(hotels?|resorts?|hostels?|motels?|inns?|lodges?|suites|guest ?houses?|serviced apartments?|ryokan|boutique hotel)\b/i;
function isLodging(p: { name: string; about?: string | null; detail?: string | null }, ourNames: Set<string>): boolean {
  const n = p.name.toLowerCase();
  if (ourNames.has(n)) return true;
  for (const o of ourNames) if (o.length > 8 && (n.startsWith(o) || o.startsWith(n))) return true;
  return LODGING.test(p.name) || LODGING.test(p.about ?? '') || LODGING.test(p.detail ?? '');
}

function TentAroundBoard({ onHide, onAside, onPreview, demoHotel, startMode, atHotelId, whenEmpty }: { onHide: () => void; onAside: () => void; onPreview?: () => void; demoHotel?: boolean; startMode?: 'taxi' | 'bedside'; atHotelId?: string; whenEmpty?: React.ReactNode }) {
  const { hotels, allCollections: tripCollections } = useStayOdds();
  const insets = useSafeAreaInsets();
  // clear of the app's menu bar on an open Android foldable
  const toolsLeft = useRailInsets().left;
  // beside the app's own menu bar there were two columns of buttons together: there the map's own go to the other side
  // (Oliver, 29 Dec 2026: "that should be the other side of the screen")
  const toolsOver = toolsLeft - insets.left > 40;
  useBoardStatusBar('light');
  useDarkFootOver();
  const win = useWindowDimensions();
  const [mapSize, setMapSize] = useState({ w: 0, h: 0 });
  const [bandH, setBandH] = useState(0);
  // the map controls column's height, so the actions column below it knows where it starts

  const [sat, toggleSat] = useMapType();
  // folded: the Boards | Journal switch top left, the controls under it (lib/journalMode)
  const foldedNow = useFoldedNow();
  const swOff = foldedNow ? SWITCH_H + 8 : 0;
  const ownRow = foldedNow && win.width < 700;
  const [data, setData] = useState<{ here: { lat: number; lng: number }; stay: Hotel; list: AroundPlace[]; food: OsmPlace[]; wx: AroundWeather | null; away?: boolean } | null>(null);
  // looked and found nothing (not near a trip hotel, or no places there): show `whenEmpty` instead of a blank screen
  const [empty, setEmpty] = useState(false);
  const tripKey = tripCollections.map((t) => t.id + t.hotelIds.join(',')).join('|');
  // only while the board is actually showing (it stays mounted, empty, when you're not near a trip hotel)
  useClearMapInset(Boolean(data));
  // Apple's Maps logo and Legal must stay visible: keep them just above the black band (final test 12 Dec, iPhone:
  // hidden under the panel). Declared after the hold above, so it runs once the inset is held.
  // bandH is the solid black part; its fade rises FADE_RISE above it. Apple's logo and Legal go above the whole fade, on
  // the clear map (Oliver's Duo 12 Dec: "Maps" and Legal sat in the fade, half hidden by the taxi button)
  // ...and never beside the control rail: the rail (components/MapRail) ends 40 pt above the fade, leaving the logo its row
  const legalInset = bandH ? Math.round(bandH + FADE_RISE) : 0;
  useEffect(() => {
    if (data && legalInset) setHeldMapInset(legalInset);
  }, [data, legalInset]);
  const { ref: frameRef, onLayout: measureFrame, safe } = useMapSafeArea();
  useEffect(() => {
    let on = true;
    (async () => {
      // the demo hotel check-in puts you at Capella Bangkok, so Around you can be tried anywhere (Oliver 11 Dec)
      const pinnedId = atHotelId ?? (demoHotel ? 'capella-bangkok' : undefined);
      const demoStay = pinnedId ? hotels.find((h) => h.id === pinnedId) : undefined;
      const w = demoStay ? { here: { lat: demoStay.lat, lng: demoStay.lng }, stay: demoStay } : await whereOnTrip(tripCollections, hotels, true);
      if (!w) {
        if (on) {
          setData(null);
          setEmpty(true);
        }
        return;
      }
      // Wikipedia landmarks + the weather first, then OpenStreetMap (sights with photos, food and drink) as soon as it
      // answers: the public map server can be slow, and the board mustn't wait for it (Oliver 11 Dec: "more")
      const ourNames = new Set(hotels.map((h) => h.name.toLowerCase()));
      // more than 3 km from the hotel: the places around the HOTEL (Oliver's Duo 12 Dec, 4 mi out of Reykjavík: one
      // card, Bessastaðir, and a map of empty lava field); and fewer than five: the hotel's area as well
      const hotelPt = { lat: w.stay.lat, lng: w.stay.lng };
      const awayKm = distKm(w.here, hotelPt);
      const centre = awayKm > 3 ? hotelPt : w.here;
      const [wikiAll, wxNow] = await Promise.all([placesAround(centre, 10), weatherAround(w.here)]);
      let wiki = wikiAll.filter((p) => !isLodging(p, ourNames));
      if (wiki.length < 5 && awayKm > 0.3 && centre !== hotelPt) {
        const more = (await placesAround(hotelPt, 10).catch(() => [] as AroundPlace[])).filter((p) => !isLodging(p, ourNames) && !wiki.some((q) => q.name === p.name));
        wiki = [...wiki, ...more];
      }
      // distances from where the board is about: you when you're by the hotel, else the hotel (Oliver's Duo 12 Dec:
      // "13 mi" on every card, 13 mi out of Reykjavík); never the town itself, one card per building, real photos only
      wiki = cleanPlaces(wiki.map((p) => ({ ...p, km: distKm(centre, { lat: p.lat, lng: p.lng }) })), w.stay).slice(0, 10);
      if (on) setData(wiki.length ? { here: centre, stay: w.stay, list: wiki, food: [], wx: wxNow, away: centre === hotelPt } : null);
      const osm = await osmAround(centre);
      if (on && !wiki.length && !osm.length) setEmpty(true);
      if (!on || !osm.length) return;
      const names = new Set(wiki.map((p) => p.name.toLowerCase()));
      const osmSights: AroundPlace[] = osm
        .filter((p) => (p.kind === 'sight' || p.kind === 'nature') && p.photo && !names.has(p.name.toLowerCase()) && !isLodging(p, ourNames))
        .slice(0, 8)
        .map((p) => ({ id: p.id, name: p.name, about: p.detail, photo: p.photo!, lat: p.lat, lng: p.lng, km: distKm(centre, { lat: p.lat, lng: p.lng }), url: '' }));
      const list = cleanPlaces([...wiki, ...osmSights], w.stay).slice(0, 12);
      // food and drink: open ones first, then nearest
      const food = osm
        .filter((p) => p.kind === 'food' || p.kind === 'cafe' || p.kind === 'drink')
        .sort((a, b) => (a.openNow === b.openNow ? a.km - b.km : a.openNow ? -1 : b.openNow ? 1 : a.km - b.km))
        .slice(0, 10);
      if (list.length || food.length) {
        setEmpty(false);
        setData({ here: centre, stay: w.stay, list, food, wx: wxNow, away: centre === hotelPt });
      } else if (!wiki.length) setEmpty(true);
    })().catch(() => {
      if (on) setEmpty(true);
    });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, hotels.length, demoHotel, atHotelId]);
  const pillItems: LogoPinItem[] = useMemo(() => (data ? data.list.map((p, i) => ({ id: `around:${p.id}`, name: '', pill: { text: String(i + 1), bg: CORAL } })) : []), [data]);
  const { icons: pills, factory } = useLogoPinIcons(pillItems, !IOS);
  const logoItems: LogoPinItem[] = useMemo(() => (data?.stay.brand ? [{ id: `tent:${data.stay.id}`, brand: data.stay.brand, name: data.stay.name }] : []), [data]);
  const { icons: logos, factory: logoFactory } = useLogoPinIcons(logoItems, Boolean(data?.stay.brand));
  // taxi card back to the hotel, and the bedside clock: on by itself at night (21:00 to 06:00 hotel time) when you're
  // at the hotel, or from the moon button any time; tap the clock to come back here
  const [taxi, setTaxi] = useState(startMode === 'taxi');
  const { deals } = useStayOdds();
  const [sheet, setSheet] = useState<PartnerTopic | null>(null);
  const [bed, setBed] = useState<boolean | null>(startMode === 'bedside' ? true : startMode ? false : null);
  const [phrases, setPhrases] = useState(false);
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  if (!data) return empty && whenEmpty ? <>{whenEmpty}</> : null;
  const { here, stay, list, food, wx } = data;
  const logo = logos[`tent:${stay.id}`];
  const hotelZone = airportTimeZone(nearestAirport(stay.lat, stay.lng, 400)?.code) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const hotelHour = parseInt(formatInZone(new Date(tick), hotelZone).slice(0, 2), 10);
  const atHotel = distKm(here, { lat: stay.lat, lng: stay.lng }) < 1.5;
  const bedOn = bed ?? (atHotel && Number.isFinite(hotelHour) && (hotelHour >= 21 || hotelHour < 6));
  if (bedOn) return <BedsideClock hotel={stay} zone={hotelZone} onClose={() => setBed(false)} modeSwitch={foldedNow} />;
  // you, the hotel and the nearest places, inside the open map: under the pills, right of the controls, above the band
  const near = [...list].sort((a, b) => a.km - b.km).slice(0, 8);
  // away from the hotel the map frames the hotel and its places, not the empty ground between (Reykjavík, 12 Dec)
  const pts = [...(distKm(here, { lat: stay.lat, lng: stay.lng }) > 3 ? [] : [here]), { lat: stay.lat, lng: stay.lng }, ...near];
  const W = mapSize.w || win.width;
  const Hm = mapSize.h || win.height;
  const aroundRail: RailButton[] = [
    { k: 'sat', icon: sat ? 'map' : 'globe', label: sat ? 'Show the standard map' : 'Show the satellite map', done: sat ? 'Standard map' : 'Satellite map (needs internet)', onPress: toggleSat },
    { k: 'nav', icon: 'navigate', label: 'Directions to your hotel', onPress: () => directionsToHotel(stay) },
    { k: 'close', icon: 'close', label: 'Close for today', onPress: onHide },
  ];
  const aroundRailW = railWidth(aroundRail, insets.top + 10 + (toolsOver ? 0 : swOff), Hm - (bandH ? bandH + FADE_RISE : Hm * 0.4) - 40) + 10;
  const aroundRailRight = toolsLeft + 10 + (toolsOver ? 0 : aroundRailW);
  const ctlH = railLayout(aroundRail, insets.top + 10 + swOff, Hm - (bandH ? bandH + FADE_RISE : Hm * 0.4) - 40).height;
  const actions = [
    { k: 'taxi', icon: 'car', label: 'Taxi card', on: () => setTaxi(true) },
    { k: 'tours', icon: 'ticket', label: 'Tours', on: () => setSheet('tours') },
    { k: 'bed', icon: 'moon', label: 'Bedside clock', on: () => setBed(true) },
    ...(onPreview ? [{ k: 'flight', icon: 'airplane', label: 'Flight board', on: onPreview }] : []),
  ];
  // the room between the controls column and the top of the black band (bandH is the band below its fade)
  const actionsTop = insets.top + 10 + swOff + ctlH + 12;
  // ...and the column ends above the fade AND above Apple's logo + Legal (about 30 pt over the inset), never on them
  const actionsRoom = Math.max(0, Hm - legalInset - 34 - actionsTop);
  const need = (h: number) => actions.length * h + (actions.length - 1) * ACT_GAP;
  // no room down the side for even two (a short tent): the actions go in the band as pills instead of vanishing
  const actionsMode: 'labelled' | 'icons' | 'scroll' | 'band' = foldedNow ? 'band' : need(ACT_H) <= actionsRoom ? 'labelled' : need(ACT_ICON) <= actionsRoom ? 'icons' : actionsRoom >= 2 * ACT_ICON + ACT_GAP ? 'scroll' : 'band';
  const aroundBox = { minLat: Math.min(...pts.map((p) => p.lat)), maxLat: Math.max(...pts.map((p) => p.lat)), minLng: Math.min(...pts.map((p) => p.lng)), maxLng: Math.max(...pts.map((p) => p.lng)) };
  const aroundCover = { top: insets.top + 74 + (foldedNow ? 0 : 0), left: toolsLeft + (actionsMode === 'labelled' ? ACT_W + 22 : 74), right: insets.right + (toolsOver ? 74 : 20), bottom: Math.min(Hm * 0.7, (bandH ? bandH + FADE_RISE : Hm * 0.35) + 34) };
  // Apple's map fits inside its safe area (the Duo's clock column), Google's uses the whole view
  const camSafe = safe && legalInset ? { ...safe, bottom: Math.max(safe.bottom, legalInset) } : safe;
  const cam = IOS ? appleCameraForView(aroundBox, W, Hm, aroundCover, 15.5, camSafe) : cameraForView(aroundBox, W, Hm, aroundCover, 15.5);
  // close places drew their numbered pins on top of each other ("2", "3", "5" in one clipped stack on Oliver's Duo,
  // 12 Dec): at the camera's scale, places under ~34 pt apart share one pin numbered "2–3" (or "2, 5")
  const pinGroups = (() => {
    const camSafeB = camSafe ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const tz = cameraForView(aroundBox, Math.max(120, W - camSafeB.left - camSafeB.right), Math.max(120, Hm - camSafeB.top - camSafeB.bottom), aroundCover, 15.5).zoom;
    const world = 256 * Math.pow(2, tz);
    const groups: { ids: number[]; x: number; y: number; lat: number; lng: number }[] = [];
    list.forEach((p, i) => {
      const x = mx(p.lng) * world;
      const y = my(p.lat) * world;
      // a pin is about 44 pt wide with "3–4" on it and 30 tall: closer than that, they share one ("3–4" and "5" still
      // touched at 34 pt, Oliver's Duo 12 Dec)
      const g = groups.find((q) => Math.abs(q.x - x) < 48 && Math.abs(q.y - y) < 36);
      if (g) g.ids.push(i);
      else groups.push({ ids: [i], x, y, lat: p.lat, lng: p.lng });
    });
    return groups.map((g) => {
      const n = g.ids.map((i) => i + 1);
      const run = n.every((v, k) => k === 0 || v === n[k - 1] + 1);
      return { ...g, label: n.length === 1 ? String(n[0]) : run ? `${n[0]}–${n[n.length - 1]}` : n.join(', '), first: list[g.ids[0]] };
    });
  })();
  const fromHotelKm = distKm(here, { lat: stay.lat, lng: stay.lng });
  // (more than 3 km away, here is the hotel itself and the board is about the hotel's area)
  const atHotelArea = !data.away;
  const wide = win.width > win.height;
  // the place cards share the whole width when they fit (iPad landscape: five small cards filled only the left half)
  const placeW = (() => {
    const base = wide ? 150 : 128;
    const n = Math.max(1, list.length);
    const room = win.width - Math.max(18, insets.left + 14) - Math.max(18, insets.right + 14) - 8 * (n - 1);
    const share = Math.floor(room / n);
    // one or two places: bigger cards across the band instead of one small card and empty black
    return share > base ? Math.min(n <= 2 ? 380 : 300, share) : base;
  })();
  // each end its own margin, as on the flight strip
  const padX = toolsOver ? toolsLeft + 10 : Math.max(18, insets.left + 14);
  const padR = Platform.OS === 'ios' && insets.left < 20 ? 18 : Math.max(18, insets.right + 14);
  // a short screen (the Duo's tent is ~460 pt a half) keeps the cards low so the map gets well over half
  const placeH = Math.round(Math.max(wide ? 92 : 100, Math.min(Hm < 1000 && wide ? 104 : 150, placeW * 0.6)));
  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        ref={frameRef}
        style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0A09' }]}
        onLayout={(e) => {
          measureFrame();
          const { width, height } = e.nativeEvent.layout;
          setMapSize((m) => (Math.abs(m.w - width) < 1 && Math.abs(m.h - height) < 1 ? m : { w: width, h: height }));
        }}
      >
        {!mapSize.w || !bandH || (IOS && !safe) ? null : IOS ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={cam}
            colorScheme={'DARK' as never}
            markers={[]}
            annotations={[
              ...pinGroups.map((g) => ({ id: `around:${g.first.id}`, coordinates: { latitude: g.lat, longitude: g.lng }, text: g.label, backgroundColor: CORAL, textColor: '#FFFFFF' })),
            ] as never}
            // not read by the map: a new value redraws it so it picks up the Legal inset above the bottom panel
            properties={{ ...(appleProps(sat) as object), stayoddsLegalInset: legalInset } as never}
            uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
            {...({ onAnnotationClick: (a: { id?: string }) => { const p = list.find((x) => `around:${x.id}` === a?.id); if (p) directionsToPlace(p); } } as object)}
          />
        ) : (
          <GoogleMapView
            style={StyleSheet.absoluteFill}
            cameraPosition={cam}
            colorScheme={'DARK' as never}
            properties={googleProps(sat)}
            markers={[
              ...list.filter((p) => pills[`around:${p.id}`]).map((p) => ({ id: `around:${p.id}`, coordinates: { latitude: p.lat, longitude: p.lng }, icon: pills[`around:${p.id}`].ref, anchor: { x: 0.5, y: 0.5 }, title: p.name })),
            ] as never}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false } as never}
          />
        )}
      </View>
      {/* same Flighty style as the flight board (Oliver 11 Dec): map full screen, hotel pill at the top, glass controls
          on the right, a black fade band at the bottom with the hotel line and small place cards */}
      {/* beside the switch on a wide screen; on a narrow one (an iPhone upright) the row under it, right of the rail */}
      <View style={{ position: 'absolute', top: insets.top + 10 + (ownRow ? SWITCH_H + 8 : 0), left: foldedNow && !ownRow ? Math.max(insets.left + 20 + SWITCH_W, aroundRailRight) : aroundRailRight, right: insets.right + 10 + (toolsOver ? aroundRailW : 0), alignItems: 'center' }} pointerEvents="box-none">
        <Pressable onPress={() => openHotelPage(stay.id, onAside)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(245,240,232,0.92)', borderRadius: 999, paddingLeft: 5, paddingRight: 12, paddingVertical: 5 }}>
          {/* the hotel once: its logo, name and score in this one plate (the map's logo pin under it repeated it, Oliver 12 Dec) */}
          {stay.brand ? (
            <BrandPlate brand={stay.brand} hotelId={stay.id} height={18} maxWidth={90} bare onLight style={{ marginLeft: 7 }} />
          ) : (
            <ExpoImage source={resolveHotelPhotoSource(stay.id, stay.thumbnail)} style={{ width: 26, height: 26, borderRadius: 13 }} contentFit="cover" cachePolicy="memory-disk" />
          )}
          <Text style={{ color: '#1B1A17', fontSize: 15, fontWeight: '900', flexShrink: 1 }} numberOfLines={1}>{stay.name}</Text>
          <Text style={{ color: '#C2410C', fontSize: 15, fontWeight: '900' }}>{`${computeStayOdds(stay).greatStayOdds}%`}</Text>
        </Pressable>
      </View>
      {/* top LEFT: the Duo keeps its clock and wifi pill on the right edge, which the controls kept running into (Oliver 11 Dec) */}
      {foldedNow ? (
        <View style={{ position: 'absolute', top: insets.top + 10, left: insets.left + 10 }}>
          <BoardsJournalSwitch value="boards" />
        </View>
      ) : null}
      <MapRail top={insets.top + 10 + (toolsOver ? 0 : swOff)} {...(toolsOver ? { right: insets.right + 10 } : { left: toolsLeft + 10 })} bottom={Hm - (bandH ? bandH + FADE_RISE : Hm * 0.4) - 40} buttons={aroundRail} />
      {/* the board's actions down the left side again, big and labelled (Oliver 11 Dec: "a bit bigger ... I liked how it
          was down the side before, but then it overlapped"). The column is sized from the measured room between the
          map controls and the top of the bottom band, so it can never go under the band: labelled buttons when they
          fit, big icon-only buttons when they don't, and a scrolling column as the last resort. */}
      {ctlH > 0 && bandH > 0 && actionsMode !== 'band' ? (
        <View style={{ position: 'absolute', top: actionsTop, left: toolsLeft + 10, maxHeight: actionsRoom }}>
          <ScrollView scrollEnabled={actionsMode === 'scroll'} showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={{ gap: ACT_GAP }}>
            {actions.map((a) => (
              <Pressable
                key={a.k}
                onPress={() => { lightImpact(); a.on(); }}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                style={({ pressed }) => ({ width: actionsMode === 'labelled' ? ACT_W : ACT_ICON, height: actionsMode === 'labelled' ? ACT_H : ACT_ICON, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: pressed ? 'rgba(40,34,30,0.92)' : 'rgba(11,10,9,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' })}
              >
                <Ionicons name={a.icon as never} size={actionsMode === 'labelled' ? 22 : 24} color="#FFB066" />
                {actionsMode === 'labelled' ? (
                  <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800', textAlign: 'center' }} numberOfLines={2}>
                    {a.label}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <View
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 40, paddingBottom: insets.bottom + 8 }}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height) - 40;
          setBandH((v) => (Math.abs(v - h) < 4 ? v : h));
        }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -60 }}>
          <Fade height={100} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 40, bottom: 0, backgroundColor: 'rgb(5,5,6)' }} />
        {/* compact, so the map keeps most of the tent (Oliver 12 Dec: "the bottom panel takes too much of the screen"):
            the title on one line, then ONE sideways row of chips (phrases, weather, the board's actions), then the cards */}
        <Text style={{ color: '#FFFFFF', fontSize: 21, fontWeight: '800', paddingLeft: padX, paddingRight: padR, marginBottom: 8 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {atHotelArea ? `Around you in ${stay.location || 'town'}` : `Around your hotel in ${stay.location || 'town'}`}
          {atHotelArea ? <Text style={{ color: SUB, fontSize: 14, fontWeight: '600' }}>{fromHotelKm < 0.05 ? '  ·  At your hotel' : `  ·  ${fmtKm(fromHotelKm)} from your hotel`}</Text> : null}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 10 }} contentContainerStyle={{ alignItems: 'center', gap: 10, paddingLeft: padX, paddingRight: padR }}>
          {phrasesLang(stay.country) ? <PhrasesPill lang={phrasesLang(stay.country)!} onPress={() => setPhrases(true)} /> : null}
          {wx ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name={wx.icon} size={18} color="#FFD27A" />
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{showTemp(wx.tempC)}</Text>
              <Text style={{ color: SUB, fontSize: 13, fontWeight: '600' }}>{wx.label}</Text>
              {wx.sunset ? (
                <>
                  <Ionicons name="sunny-outline" size={14} color="#FF9E6B" style={{ marginLeft: 6 }} />
                  <Text style={{ color: SUB, fontSize: 13, fontWeight: '600' }}>{`Sunset ${wx.sunset}`}</Text>
                </>
              ) : null}
            </View>
          ) : null}
          {actionsMode === 'band'
            ? actions.map((a) => (
                <Pressable key={a.k} onPress={() => { lightImpact(); a.on(); }} accessibilityRole="button" accessibilityLabel={a.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
                  <Ionicons name={a.icon as never} size={16} color="#FFB066" />
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{a.label}</Text>
                </Pressable>
              ))
            : null}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingLeft: padX, paddingRight: padR }}>
          {list.map((p, i) => (
            <Pressable key={p.id} onPress={() => { lightImpact(); directionsToPlace(p); }} accessibilityRole="button" accessibilityLabel={`${p.name}, ${fmtKm(p.km)}. Directions`} style={{ width: placeW, height: placeH, borderRadius: 14, overflow: 'hidden', backgroundColor: '#0B6E73' }}>
              <ExpoImage source={{ uri: p.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
              {/* a fade, not a flat band: the band left a hard line across every photo (29 Dec 2026) */}
              <SmoothShade stops={[[0, 0], [0.02, 0], [1, 1]]} />
              <View style={{ position: 'absolute', top: 6, left: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>{i + 1}</Text>
              </View>
              <View style={{ position: 'absolute', left: 8, right: 8, bottom: 6 }}>
                {/* two lines each (final test 12 Dec: "0.3 mi · Buddhis…") */}
                <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }} numberOfLines={2}>{p.name.includes(',') ? p.name.replace(/,\s*[^,]+$/, '') : p.name}</Text>
                {/* without the place it's in ("Buddhist temple in Bangkok, Thailand" on a Bangkok board was cut to
                    "Buddhist temple in Bangkok,…", Oliver's Duo 12 Dec) */}
                <Text style={{ color: '#FFB38F', fontSize: 11.5, fontWeight: '800' }} numberOfLines={3}>{(() => { const ab = shortAbout(p.about); return ab ? `${fmtKm(p.km)} · ${ab}` : fmtKm(p.km); })()}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
        {food.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingLeft: padX, paddingRight: padR }}>
            {food.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => { lightImpact(); directionsToPlace(p); }}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, ${p.detail ?? ''}, ${fmtKm(p.km)}${p.openNow ? ', open now' : ''}. Directions`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 6, maxWidth: 260 }}
              >
                <Ionicons name={p.kind === 'cafe' ? 'cafe' : p.kind === 'drink' ? 'wine' : 'restaurant'} size={16} color={CORAL_SOFT} />
                <View style={{ minWidth: 0, flexShrink: 1 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>{p.name}</Text>
                  <Text style={{ color: SUB, fontSize: 11.5, fontWeight: '600' }} numberOfLines={1}>
                    {[p.detail, fmtKm(p.km)].filter(Boolean).join(' · ')}
                    {p.openNow === true ? <Text style={{ color: '#4ADE80', fontWeight: '800' }}>{'  Open now'}</Text> : p.openNow === false ? <Text style={{ color: '#9CA3AF' }}>{'  Closed'}</Text> : null}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>
      {taxi ? <TaxiCard hotel={stay} onClose={() => setTaxi(false)} modeSwitch={foldedNow} /> : null}
      {phrases && phrasesLang(stay.country) ? <PhrasesSheet lang={phrasesLang(stay.country)!} hotel={stay} onClose={() => setPhrases(false)} /> : null}
      {sheet ? <PartnerSheet topic={sheet} options={partnerOptions(sheet, deals, { country: stay.country, city: stay.location })} onClose={() => setSheet(null)} /> : null}
      {factory}
      {logoFactory}
    </View>
  );
}
