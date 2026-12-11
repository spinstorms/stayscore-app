import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Image as ExpoImage } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { airportByCode, airportTimeZone } from '../lib/airports';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { isDemoLeg, readTripMeta } from '../lib/demoTrip';
import { alongRoute, distKm, smoothFlightPath } from '../lib/flightPath';
import { applyLiveTimes, useLiveFlight } from '../lib/flightStatus';
import { lightImpact } from '../lib/haptics';
import { legTimes, useHomeTimeZone } from '../lib/homeTime';
import { useFoldablePosture } from '../lib/layout';
import { onFlightBoard, setFlightBoardOpen } from '../lib/flightBoard';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import type { TransportLeg } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { placesAround, whereOnTrip, fmtKm, openDirections, type AroundPlace } from '../lib/aroundYou';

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

const appleProps = (sat: boolean) =>
  ({ mapType: sat ? 'HYBRID' : 'STANDARD', elevation: 'REALISTIC', emphasis: sat ? 'AUTOMATIC' : 'MUTED', pointsOfInterest: { excluding: ['HOTEL'] } }) as never;
const googleProps = (sat: boolean) => ({ mapType: sat ? 'HYBRID' : 'NORMAL' }) as never;

/** The map-type control, top right on the map like Apple Maps' own. */
function MapTypeButton({ sat, onToggle, top, right }: { sat: boolean; onToggle: () => void; top: number; right: number }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={sat ? 'Show the standard map' : 'Show the satellite map'}
      hitSlop={8}
      style={{ position: 'absolute', top, right, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(11,10,9,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={sat ? 'map-outline' : 'globe-outline'} size={20} color="#FFFFFF" />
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
          <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900' }} numberOfLines={1}>{hotel.name}</Text>
          <Text style={{ color: SUB, fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>
            {from && km != null && mins != null ? `From ${from.code}: ≈${fmtKm(km)} · ≈${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins} min`} drive` : [hotel.location, hotel.country].filter(Boolean).join(', ')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <Pressable onPress={() => { lightImpact(); openDirections({ lat: hotel.lat, lng: hotel.lng, name: hotel.name }); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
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

type Active = { leg: TransportLeg; tripId: string };

/** The flight to follow: a real (not example) flight from 3 h before take-off until 45 min after landing. */
function useActiveFlight(homeZone: string): Active | null {
  const [active, setActive] = useState<Active | null>(null);
  useEffect(() => {
    let on = true;
    const look = () =>
      AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
        .then((raw) => {
          const meta: Record<string, any> = readTripMeta(raw);
          const now = Date.now();
          let best: (Active & { at: number }) | null = null;
          for (const [tripId, m] of Object.entries(meta || {})) {
            const legs = [m?.arrivalLeg, ...Object.values(m?.legsByPair || {}), m?.departureLeg].filter(Boolean) as TransportLeg[];
            for (const leg of legs) {
              if (leg.mode !== 'flight' || !leg.date || !leg.departTime || isDemoLeg(leg)) continue;
              const lt = legTimes(leg, homeZone);
              const dep = lt.depart?.getTime();
              if (!dep) continue;
              const arr = lt.arrive?.getTime() ?? dep + 4 * 3600000;
              // a little slack either side for delays (the live times move it later)
              if (now < dep - 3 * 3600000 || now > arr + 2 * 3600000) continue;
              if (!best || dep < best.at) best = { leg, tripId, at: dep };
            }
          }
          if (on) setActive(best ? { leg: best.leg, tripId: best.tripId } : null);
        })
        .catch(() => undefined);
    look();
    const id = setInterval(look, 60_000);
    return () => {
      on = false;
      clearInterval(id);
    };
  }, [homeZone]);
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
  return miles ? `${Math.round(km * 0.621371).toLocaleString('en-GB')} mi` : `${Math.round(km).toLocaleString('en-GB')} km`;
};

/**
 * The flight's profile like Flighty's: climb, cruise, descent drawn as a smooth curve, coral where you've been,
 * faint ahead, the plane on it at the right slope. Drawn with small rotated segments (no SVG in the app).
 */
function ProfileCurve({ progress, stage, h = 58 }: { progress: number; stage: 'before' | 'air' | 'landed'; h?: number }) {
  const [w, setW] = useState(0);
  const H = h;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const y = (t: number) => {
    const up = t < 0.16 ? smooth(t / 0.16) : t > 0.84 ? smooth((1 - t) / 0.16) : 1;
    return H - 6 - up * (H - 16);
  };
  const N = 90;
  const segs = [];
  if (w > 0) {
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const x0 = t0 * w, x1 = t1 * w, y0 = y(t0), y1 = y(t1);
      const len = Math.hypot(x1 - x0, y1 - y0);
      const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      const done = t1 <= progress;
      segs.push(
        <View
          key={i}
          style={{ position: 'absolute', left: (x0 + x1) / 2 - len / 2 - 0.5, top: (y0 + y1) / 2 - 2, width: len + 1, height: 4, borderRadius: 2, backgroundColor: done ? CORAL : 'rgba(255,255,255,0.22)', transform: [{ rotate: `${ang}deg` }] }}
        />
      );
    }
  }
  const t = Math.min(0.995, Math.max(0.005, progress));
  const px = t * w;
  const slope = (Math.atan2(y(t + 0.005) - y(t - 0.005), w * 0.01) * 180) / Math.PI;
  return (
    <View style={{ height: H, marginTop: 10 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {segs}
      {w > 0 && stage !== 'landed' ? (
        <View style={{ position: 'absolute', left: px - 15, top: y(t) - 15, width: 30, height: 30, borderRadius: 15, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#0B0A09', transform: [{ rotate: `${slope}deg` }] }}>
          <Ionicons name="airplane" size={16} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
}

export default function TentFlightView() {
  const fold = useFoldablePosture();
  // tent / tabletop, and any half-open fold or a hinge folded back past flat: iPhone Duo stood up as a tent reported
  // as "book" (landscape, hinge half open), so the board never showed (Oliver 11 Dec)
  const halfOpen = Boolean(fold.hinge && (fold.isTabletop || fold.isBook || fold.hinge.angle > 185));
  const [forced, setForced] = useState(false);
  useEffect(() => onFlightBoard((o) => setForced(o)), []);
  const win0 = useWindowDimensions();
  // a phone (or folded Duo) turned on its side on a flight day opens the board by itself, like Flighty; the Duo's tent
  // didn't always come through as half-open (Oliver 11 Dec)
  const sideways = win0.width > win0.height && Math.min(win0.width, win0.height) < 600;
  const isTabletop = halfOpen || forced || sideways;
  const homeZone = useHomeTimeZone();
  const active = useActiveFlight(homeZone);
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(HIDDEN_KEY).then((v) => setHidden(v)).catch(() => undefined);
  }, []);
  const key = active ? `${active.leg.carrier}|${active.leg.date}` : `around|${new Date().toDateString()}`;
  if (!isTabletop || (hidden === key && !forced)) return null;
  if (!active) {
    if (!halfOpen && !forced) return null;
    return (
      <TentAroundBoard
        onAside={() => setHidden(key)}
        onHide={() => {
          if (forced) return setFlightBoardOpen(false);
          lightImpact();
          setHidden(key);
          void AsyncStorage.setItem(HIDDEN_KEY, key).catch(() => undefined);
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
        if (forced) return setFlightBoardOpen(false);
        lightImpact();
        setHidden(key);
        void AsyncStorage.setItem(HIDDEN_KEY, key).catch(() => undefined);
      }}
    />
  );
}

function TentFlightBoard({ active, homeZone, onHide, onAside }: { active: Active; homeZone: string; onHide: () => void; onAside: () => void }) {
  const { leg } = active;
  const { hotels, tripCollections } = useStayOdds();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const [sat, toggleSat] = useMapType();
  const planned = useMemo(() => legTimes(leg, homeZone), [leg, homeZone]);
  const live = useLiveFlight(leg.carrier, leg.date, planned.depart, planned.arrive);
  const lt = applyLiveTimes(planned, live);
  const from = airportByCode(leg.fromCode);
  const to = airportByCode(leg.toCode);
  const dep = lt.depart?.getTime() ?? now;
  const arr = lt.arrive?.getTime() ?? dep + 3 * 3600000;
  const stage: 'before' | 'air' | 'landed' = now < dep ? 'before' : now < arr ? 'air' : 'landed';
  const progress = stage === 'before' ? 0 : stage === 'landed' ? 1 : (now - dep) / Math.max(1, arr - dep);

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
    return bd < 9 ? best : null;
  }, [tripCollections, hotels, active.tripId, to]);
  const score = stay ? computeStayOdds(stay).greatStayOdds : null;

  const path = useMemo(() => (from && to ? smoothFlightPath({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }) : []), [from, to]);
  const plane = path.length >= 2 ? alongRoute(path, progress) : null;
  // flown part coral, the rest white: split the path at the plane
  const split = useMemo(() => {
    if (!plane || path.length < 2) return { flown: [], ahead: path };
    const n = path.length - 1;
    const i = Math.min(n, Math.max(0, Math.floor(progress * n)));
    return { flown: [...path.slice(0, i + 1), plane], ahead: [plane, ...path.slice(i + 1)] };
  }, [path, plane, progress]);

  // camera: the whole route before take-off and after landing; in the air, close on the plane
  const camera = useMemo(() => {
    if (!from || !to) return null;
    if (stage === 'air' && plane) {
      // on a wide screen the board sits on the left, so the plane goes in the open map on the right
      const span = (360 * win.width) / (256 * Math.pow(2, 5.2));
      const shift = win.width > win.height ? span * 0.27 : 0;
      return { coordinates: { latitude: plane.lat, longitude: plane.lng - shift }, zoom: 5.2 };
    }
    const lat = (from.lat + to.lat) / 2;
    const lng = (from.lng + to.lng) / 2;
    const span = Math.max(Math.abs(from.lat - to.lat), Math.abs(from.lng - to.lng) / 2);
    return { coordinates: { latitude: lat, longitude: lng }, zoom: Math.max(1.5, Math.min(8, Math.log2(360 / Math.max(span * 1.8, 0.5)) - 0.6)) };
  }, [from, to, stage, plane?.lat, plane?.lng, win.width, win.height]);
  const appleRef = useRef<React.ComponentRef<typeof AppleMaps.View>>(null);
  const googleRef = useRef<React.ComponentRef<typeof GoogleMaps.View>>(null);
  const firstCam = useRef(camera);
  useEffect(() => {
    if (!camera) return;
    if (IOS) Promise.resolve((appleRef.current as any)?.setCameraPosition?.(camera)).catch(() => {});
    else Promise.resolve((googleRef.current as any)?.setCameraPosition?.({ ...camera, duration: 900 })).catch(() => {});
  }, [camera?.coordinates.latitude, camera?.coordinates.longitude, camera?.zoom]);

  // pins: airports and the plane as pills, the hotel as its logo plate (Android needs them as pictures)
  const code = (leg.carrier || '').toUpperCase().replace(/\s+/g, '').replace(/^([A-Z0-9]{2})0*/, '$1 ');
  const pillItems: LogoPinItem[] = useMemo(
    () => [
      ...(from ? [{ id: 'tent:from', name: '', pill: { text: leg.fromCode || '', bg: '#15110F' } }] : []),
      ...(to ? [{ id: 'tent:to', name: '', pill: { text: leg.toCode || '', bg: '#15110F' } }] : []),
      { id: 'tent:plane', name: '', pill: { text: `✈ ${code}`, bg: CORAL } },
    ],
    [from, to, leg.fromCode, leg.toCode, code]
  );
  const { icons: pills, factory: pillFactory } = useLogoPinIcons(pillItems, !IOS);
  const logoItems: LogoPinItem[] = useMemo(() => (stay?.brand ? [{ id: `tent:${stay.id}`, brand: stay.brand, name: stay.name, pct: score }] : []), [stay, score]);
  const { icons: logos, factory: logoFactory } = useLogoPinIcons(logoItems, Boolean(stay?.brand));
  const logo = stay ? logos[`tent:${stay.id}`] : undefined;

  const airline = AIRLINE_LOGO_ASSETS[airlineCode(leg.carrier)];
  const status = lt.cancelled
    ? { text: 'Cancelled', color: '#F87171' }
    : stage === 'air'
      ? { text: 'In the air', color: '#38BDF8' }
      : stage === 'landed'
        ? { text: 'Landed', color: '#4ADE80' }
        : lt.delayMin
          ? { text: `Delayed ${lt.delayMin}m`, color: AMBER }
          : { text: live ? 'On time' : 'Scheduled', color: '#4ADE80' };
  const toZone = airportTimeZone(leg.toCode) || null;
  const remainingKm = useMemo(() => {
    if (!plane || path.length < 2) return null;
    let km = 0;
    const n = path.length - 1;
    const i = Math.min(n, Math.max(0, Math.floor(progress * n)));
    let prev = plane;
    for (let k = i + 1; k <= n; k++) {
      km += distKm(prev, path[k]);
      prev = path[k];
    }
    return km;
  }, [plane?.lat, plane?.lng, path, progress]);
  const depClock = (lt.departLocal || '').split(' ')[0];
  const arrClock = (lt.arriveLocal || '').split(' ')[0];
  const tiles = (
    stage === 'landed'
      ? [
          { k: 'BAGGAGE BELT', v: live?.arrive.baggage || 'TBC' },
          live?.arrive.terminal ? { k: 'ARRIVED AT', v: `Terminal ${live.arrive.terminal}` } : null,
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
  const short = win.height < 560;
  const flownLine = split.flown.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const aheadLine = split.ahead.map((p) => ({ latitude: p.lat, longitude: p.lng }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0A09' }]}>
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
                ...(to ? [{ id: 'tent:to', coordinates: { latitude: to.lat, longitude: to.lng }, text: leg.toCode || '', backgroundColor: '#15110F', textColor: '#FFFFFF' }] : []),
                ...(stay && logo ? [{ id: `logo:${stay.id}`, coordinates: { latitude: stay.lat, longitude: stay.lng }, text: '', icon: logo.ref, anchor: logo.anchor }] : []),
                ...(plane && stage !== 'landed' ? [{ id: 'tent:plane', coordinates: { latitude: plane.lat, longitude: plane.lng }, text: `✈ ${code}`, backgroundColor: CORAL, textColor: '#FFFFFF' }] : []),
              ] as never}
              polylines={[
                ...(aheadLine.length >= 2 ? [{ id: 'tent:ahead', coordinates: aheadLine, color: 'rgba(255,255,255,0.75)', width: 3, contourStyle: 'GEODESIC' as never }] : []),
                ...(flownLine.length >= 2 ? [{ id: 'tent:flown', coordinates: flownLine, color: CORAL, width: 5, contourStyle: 'GEODESIC' as never }] : []),
              ]}
              properties={appleProps(sat)}
              uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
            />
          ) : (
            <GoogleMaps.View
              ref={googleRef}
              style={StyleSheet.absoluteFill}
              cameraPosition={firstCam.current}
              colorScheme={'DARK' as never}
              properties={googleProps(sat)}
              markers={[
                ...(from && pills['tent:from'] ? [{ id: 'tent:from', coordinates: { latitude: from.lat, longitude: from.lng }, icon: pills['tent:from'].ref, anchor: { x: 0.5, y: 0.5 } }] : []),
                ...(to && pills['tent:to'] ? [{ id: 'tent:to', coordinates: { latitude: to.lat, longitude: to.lng }, icon: pills['tent:to'].ref, anchor: { x: 0.5, y: 0.5 } }] : []),
                ...(stay && logo ? [{ id: `logo:${stay.id}`, coordinates: { latitude: stay.lat, longitude: stay.lng }, icon: logo.ref, anchor: logo.anchor }] : []),
                ...(plane && stage !== 'landed' && pills['tent:plane'] ? [{ id: 'tent:plane', coordinates: { latitude: plane.lat, longitude: plane.lng }, icon: pills['tent:plane'].ref, anchor: { x: 0.5, y: 0.5 }, zIndex: 30 }] : []),
              ] as never}
              polylines={[
                ...(aheadLine.length >= 2 ? [{ id: 'tent:ahead', coordinates: aheadLine, color: 'rgba(255,255,255,0.75)', width: 5, geodesic: true }] : []),
                ...(flownLine.length >= 2 ? [{ id: 'tent:flown', coordinates: flownLine, color: CORAL, width: 8, geodesic: true }] : []),
              ]}
              uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false } as never}
            />
          )
        ) : null}
      </View>

      <MapTypeButton sat={sat} onToggle={toggleSat} top={insets.top + 12} right={insets.right + 12} />
      {/* the board, StayOdds-dark like the Live Activity: bottom on a tall screen, the side on a wide one */}
      <View
        style={[
          styles.panel,
          wide
            ? { left: 12 + insets.left, bottom: insets.bottom + 10, paddingHorizontal: 18, paddingVertical: short ? 10 : 16, width: Math.min(640, (win.width - insets.left - insets.right) * (short ? 0.6 : 0.7)) }
            : { left: 12 + insets.left, right: 12 + insets.right, bottom: insets.bottom + 12 },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5 }}>
            {airline ? (
              <Image source={airline.src} style={{ height: 18, width: Math.min(18 * airline.ratio, 110) }} resizeMode="contain" />
            ) : (
              <Ionicons name="airplane" size={16} color={CORAL} />
            )}
          </View>
          <Text style={{ color: AMBER, fontSize: 12, fontWeight: '900', letterSpacing: 0.8, flex: 1 }} numberOfLines={1}>
            {code}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.color }} />
            <Text style={{ color: status.color, fontSize: 13, fontWeight: '900' }}>{status.text}</Text>
          </View>
          <Pressable onPress={onHide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide the flight tracker for this flight">
            <Ionicons name="close-circle" size={24} color="rgba(255,255,255,0.55)" />
          </Pressable>
        </View>

        {/* Flighty-style band: the flight profile (climb, cruise, descent) with the plane on it, the two airports big at
            the ends with their times, and the countdown in the middle (Oliver 11 Dec, Flighty screenshot) */}
        <ProfileCurve progress={progress} stage={stage} h={short ? 38 : 58} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 4 }}>
          <View>
            <Text style={{ color: '#FFFFFF', fontSize: short ? 26 : wide ? 40 : 30, fontWeight: '900', letterSpacing: -0.5 }}>{leg.fromCode || ''}</Text>
            <Text style={{ color: lt.departWas ? AMBER : CORAL_SOFT, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
              {depClock || '--:--'}
              {lt.departWas ? <Text style={{ color: SUB, fontSize: 12, textDecorationLine: 'line-through' }}>{`  ${lt.departWas}`}</Text> : null}
            </Text>
          </View>
          <View style={{ alignItems: 'center', flex: 1, paddingHorizontal: 8 }}>
            {stage === 'landed' ? (
              <Text style={{ color: '#FFFFFF', fontSize: wide ? 34 : 26, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>{`Welcome to ${lt.arrivePlace || leg.toCode || ''}`}</Text>
            ) : (
              <Text style={{ color: '#FFFFFF', fontSize: short ? 30 : wide ? 46 : 34, fontWeight: '900', fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
                {hm(stage === 'before' ? dep - now : arr - now)}
              </Text>
            )}
            <Text style={{ color: SUB, fontSize: 14, fontWeight: '800' }} numberOfLines={1}>
              {stage === 'before' ? `to take-off${lt.departWas ? ' (new time)' : ''}` : stage === 'air' ? `to ${lt.arrivePlace || leg.toCode || ''}` : arrClock ? `landed ${arrClock}` : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: '#FFFFFF', fontSize: short ? 26 : wide ? 40 : 30, fontWeight: '900', letterSpacing: -0.5 }}>{leg.toCode || ''}</Text>
            <Text style={{ color: CORAL_SOFT, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{arrClock || '--:--'}</Text>
          </View>
        </View>

        {/* local time where you're going (and at home, only when it's different) and the distance left */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: short ? 6 : 12, gap: 0 }}>
          {[
            { v: localNow(lt.arrivePlace ? toZone : null) , k: lt.diffLabel === 'same time' ? `${lt.arrivePlace || leg.toCode} & ${lt.homeName}` : lt.arrivePlace || leg.toCode || '' },
            ...(lt.diffLabel && lt.diffLabel !== 'same time' ? [{ v: localNow(homeZone), k: lt.homeName }] : []),
            ...(remainingKm != null && stage !== 'landed' ? [{ v: `≈${fmtDist(remainingKm)}`, k: 'Left to fly' }] : []),
          ].map((x, i) => (
            <View key={x.k} style={{ flex: 1, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: 'rgba(255,255,255,0.14)' }}>
              <Text style={{ color: '#FFFFFF', fontSize: short ? 17 : 22, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{x.v}</Text>
              <Text style={{ color: SUB, fontSize: 12, fontWeight: '800' }} numberOfLines={1}>{x.k}</Text>
            </View>
          ))}
        </View>

        {tiles.length ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {tiles.map((x) => (
              <View key={x.k} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.07)', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10 }}>
                <Text style={{ color: SUB, fontSize: 10.5, fontWeight: '900', letterSpacing: 0.7 }} numberOfLines={1}>{x.k}</Text>
                <Text style={{ color: x.v === 'TBC' ? SUB : '#FFFFFF', fontSize: 19, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{x.v}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {stay ? (
          stage === 'landed' ? (
            // landed: the journey to the hotel and the hotel itself (Oliver 11 Dec)
            <HotelPanel hotel={stay} score={score} from={to ? { lat: to.lat, lng: to.lng, code: leg.toCode || '' } : null} onOpen={() => openHotelPage(stay.id, onAside)} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: CORAL, padding: 2 }}>
                <ExpoImage source={resolveHotelPhotoSource(stay.id, stay.thumbnail)} style={{ flex: 1, borderRadius: 20 }} contentFit="cover" cachePolicy="memory-disk" />
              </View>
              <Text style={{ flex: 1 }} numberOfLines={1}>
                <Text style={{ color: SUB, fontSize: 12, fontWeight: '800' }}>Staying at </Text>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{stay.name}</Text>
                {score != null ? <Text style={{ color: CORAL_SOFT, fontSize: 14, fontWeight: '900' }}>{`  ${score}%`}</Text> : null}
              </Text>
            </View>
          )
        ) : null}
      </View>
      {pillFactory}
      {logoFactory}
    </View>
  );
}

const styles = StyleSheet.create({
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
function TentAroundBoard({ onHide, onAside }: { onHide: () => void; onAside: () => void }) {
  const { hotels, tripCollections } = useStayOdds();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [sat, toggleSat] = useMapType();
  const [data, setData] = useState<{ here: { lat: number; lng: number }; stay: Hotel; list: AroundPlace[] } | null>(null);
  const tripKey = tripCollections.map((t) => t.id + t.hotelIds.join(',')).join('|');
  useEffect(() => {
    let on = true;
    (async () => {
      const w = await whereOnTrip(tripCollections, hotels, true);
      if (!w) return on && setData(null);
      const list = await placesAround(w.here, 10);
      if (on) setData(list.length ? { here: w.here, stay: w.stay, list } : null);
    })().catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, hotels.length]);
  const pillItems: LogoPinItem[] = useMemo(() => (data ? data.list.map((p, i) => ({ id: `around:${p.id}`, name: '', pill: { text: String(i + 1), bg: CORAL } })) : []), [data]);
  const { icons: pills, factory } = useLogoPinIcons(pillItems, !IOS);
  const logoItems: LogoPinItem[] = useMemo(() => (data?.stay.brand ? [{ id: `tent:${data.stay.id}`, brand: data.stay.brand, name: data.stay.name }] : []), [data]);
  const { icons: logos, factory: logoFactory } = useLogoPinIcons(logoItems, Boolean(data?.stay.brand));
  if (!data) return null;
  const { here, stay, list } = data;
  const logo = logos[`tent:${stay.id}`];
  const far = Math.max(1, ...list.map((p) => p.km));
  const cam = { coordinates: { latitude: here.lat, longitude: here.lng }, zoom: Math.max(9, Math.min(14, 13.5 - Math.log2(far))) };
  const wide = win.width > win.height;
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0A09' }]}>
        {IOS ? (
          <AppleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={cam}
            colorScheme={'DARK' as never}
            markers={[]}
            annotations={[
              ...list.map((p, i) => ({ id: `around:${p.id}`, coordinates: { latitude: p.lat, longitude: p.lng }, text: String(i + 1), backgroundColor: CORAL, textColor: '#FFFFFF' })),
              ...(logo ? [{ id: `logo:${stay.id}`, coordinates: { latitude: stay.lat, longitude: stay.lng }, text: '', icon: logo.ref, anchor: logo.anchor }] : []),
            ] as never}
            properties={appleProps(sat)}
            uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
            {...({ onAnnotationClick: (a: { id?: string }) => { const p = list.find((x) => `around:${x.id}` === a?.id); if (p) openDirections(p); } } as object)}
          />
        ) : (
          <GoogleMaps.View
            style={StyleSheet.absoluteFill}
            cameraPosition={cam}
            colorScheme={'DARK' as never}
            properties={googleProps(sat)}
            markers={[
              ...list.filter((p) => pills[`around:${p.id}`]).map((p) => ({ id: `around:${p.id}`, coordinates: { latitude: p.lat, longitude: p.lng }, icon: pills[`around:${p.id}`].ref, anchor: { x: 0.5, y: 0.5 }, title: p.name })),
              ...(logo ? [{ id: `logo:${stay.id}`, coordinates: { latitude: stay.lat, longitude: stay.lng }, icon: logo.ref, anchor: logo.anchor }] : []),
            ] as never}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false } as never}
          />
        )}
      </View>
      <MapTypeButton sat={sat} onToggle={toggleSat} top={insets.top + 12} right={insets.right + 12} />
      <View style={[styles.panel, { left: 12 + insets.left, right: 12 + insets.right, bottom: insets.bottom + 12, paddingBottom: 6 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: CORAL, padding: 2 }}>
            <ExpoImage source={resolveHotelPhotoSource(stay.id, stay.thumbnail)} style={{ flex: 1, borderRadius: 17 }} contentFit="cover" cachePolicy="memory-disk" />
          </View>
          <Text style={{ flex: 1 }} numberOfLines={1}>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900' }}>{`Around you in ${stay.location || stay.name}`}</Text>
          </Text>
          <Pressable onPress={onHide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Hide for today">
            <Ionicons name="close-circle" size={24} color="rgba(255,255,255,0.55)" />
          </Pressable>
        </View>
        {/* the hotel stays on hand while you explore (Oliver 11 Dec) */}
        <View style={{ marginTop: -12, marginBottom: 10 }}>
          <HotelPanel hotel={stay} score={computeStayOdds(stay).greatStayOdds} from={null} onOpen={() => openHotelPage(stay.id, onAside)} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
          {list.map((p, i) => (
            <Pressable key={p.id} onPress={() => { lightImpact(); openDirections(p); }} accessibilityRole="button" accessibilityLabel={`${p.name}, ${fmtKm(p.km)}. Directions`} style={{ width: wide ? 170 : 150, height: wide ? 120 : 150, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2A221D' }}>
              <ExpoImage source={{ uri: p.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', backgroundColor: 'rgba(11,10,9,0.55)' }} />
              <View style={{ position: 'absolute', top: 8, left: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: CORAL, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>{i + 1}</Text>
              </View>
              <View style={{ position: 'absolute', left: 10, right: 10, bottom: 8 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }} numberOfLines={2}>{p.name}</Text>
                <Text style={{ color: '#FFB38F', fontSize: 12, fontWeight: '900' }}>{fmtKm(p.km)}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={{ color: SUB, fontSize: 10.5, fontWeight: '700', marginBottom: 4 }}>Places and photos from Wikipedia · tap for directions</Text>
      </View>
      {factory}
      {logoFactory}
    </View>
  );
}
