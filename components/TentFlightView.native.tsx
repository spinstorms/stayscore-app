import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Image as ExpoImage } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { airportByCode } from '../lib/airports';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { isDemoLeg, readTripMeta } from '../lib/demoTrip';
import { alongRoute, smoothFlightPath } from '../lib/flightPath';
import { applyLiveTimes, useLiveFlight } from '../lib/flightStatus';
import { lightImpact } from '../lib/haptics';
import { legTimes, useHomeTimeZone } from '../lib/homeTime';
import { useFoldablePosture } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import type { TransportLeg } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { Tiles } from './FlipClock';
import { useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';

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

const clock = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export default function TentFlightView() {
  const { isTabletop } = useFoldablePosture();
  const homeZone = useHomeTimeZone();
  const active = useActiveFlight(homeZone);
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(HIDDEN_KEY).then((v) => setHidden(v)).catch(() => undefined);
  }, []);
  const key = active ? `${active.leg.carrier}|${active.leg.date}` : '';
  if (!isTabletop || !active || hidden === key) return null;
  return (
    <TentFlightBoard
      active={active}
      homeZone={homeZone}
      onHide={() => {
        lightImpact();
        setHidden(key);
        void AsyncStorage.setItem(HIDDEN_KEY, key).catch(() => undefined);
      }}
    />
  );
}

function TentFlightBoard({ active, homeZone, onHide }: { active: Active; homeZone: string; onHide: () => void }) {
  const { leg } = active;
  const { hotels, tripCollections } = useStayOdds();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const planned = useMemo(() => legTimes(leg, homeZone), [leg, homeZone]);
  const live = useLiveFlight(leg.carrier, leg.date, planned.depart);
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
    if (stage === 'air' && plane) return { coordinates: { latitude: plane.lat, longitude: plane.lng }, zoom: 5.2 };
    const lat = (from.lat + to.lat) / 2;
    const lng = (from.lng + to.lng) / 2;
    const span = Math.max(Math.abs(from.lat - to.lat), Math.abs(from.lng - to.lng) / 2);
    return { coordinates: { latitude: lat, longitude: lng }, zoom: Math.max(1.5, Math.min(8, Math.log2(360 / Math.max(span * 1.8, 0.5)) - 0.6)) };
  }, [from, to, stage, plane?.lat, plane?.lng]);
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
  const depClock = (lt.departLocal || '').split(' ')[0];
  const arrClock = (lt.arriveLocal || '').split(' ')[0];
  const tiles = (
    stage === 'landed'
      ? [
          live?.arrive.terminal ? { k: 'ARRIVES', v: `T${live.arrive.terminal}` } : null,
          live?.arrive.baggage ? { k: 'BELT', v: live.arrive.baggage } : null,
        ]
      : stage === 'before'
        ? [
            live?.depart.terminal || leg.terminal ? { k: 'TERMINAL', v: String(live?.depart.terminal || leg.terminal) } : null,
            { k: 'GATE', v: live?.depart.gate || leg.gate || 'TBC' },
            leg.seat ? { k: 'SEAT', v: leg.seat } : null,
          ]
        : [
            lt.durationLabel ? { k: 'FLIGHT', v: lt.durationLabel } : null,
            leg.seat ? { k: 'SEAT', v: leg.seat } : null,
            { k: 'THERE', v: `${Math.round(progress * 100)}%` },
          ]
  ).filter((x): x is { k: string; v: string } => Boolean(x));

  const wide = win.width > win.height;
  const panelW = wide ? Math.min(460, win.width * 0.46) : undefined;
  const hero =
    stage === 'before'
      ? { label: lt.departWas ? 'NEW TIME · TAKE-OFF IN' : 'TAKE-OFF IN', value: clock(dep - now) }
      : stage === 'air'
        ? { label: 'LANDS IN', value: clock(arr - now) }
        : { label: `WELCOME TO ${(lt.arrivePlace || leg.toCode || '').toUpperCase()}`, value: arrClock || '--:--' };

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
              properties={{ mapType: 'HYBRID' as never, elevation: 'REALISTIC' as never, emphasis: 'AUTOMATIC' as never } as never}
              uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
            />
          ) : (
            <GoogleMaps.View
              ref={googleRef}
              style={StyleSheet.absoluteFill}
              cameraPosition={firstCam.current}
              colorScheme={'DARK' as never}
              properties={{ mapType: 'HYBRID' as never } as never}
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

      {/* the board, StayOdds-dark like the Live Activity: bottom on a tall screen, the side on a wide one */}
      <View
        style={[
          styles.panel,
          wide
            ? { top: insets.top + 12, bottom: insets.bottom + 12, left: insets.left + 12, width: panelW }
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

        {/* route and the big countdown */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 12 }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900' }} numberOfLines={1}>{`${leg.fromCode || ''} → ${leg.toCode || ''}`}</Text>
            <Text style={{ color: SUB, fontSize: 12.5, fontWeight: '800' }} numberOfLines={1}>{[lt.departPlace, lt.arrivePlace].filter(Boolean).join(' to ')}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: stage === 'before' && lt.departWas ? AMBER : SUB, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{hero.label}</Text>
            <Tiles text={hero.value} big />
          </View>
        </View>

        {/* progress between the two airports, the plane on it */}
        <View style={{ marginTop: 14 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.14)' }}>
            <View style={{ width: `${Math.round(progress * 100)}%` as `${number}%`, height: 6, borderRadius: 3, backgroundColor: CORAL }} />
            <View style={{ position: 'absolute', left: `${Math.min(96, Math.max(0, progress * 100))}%` as `${number}%`, top: -9, marginLeft: -2 }}>
              <Ionicons name="airplane" size={22} color="#FFFFFF" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
            <View>
              <Text style={{ color: SUB, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{stage === 'before' ? 'DEPARTS' : 'LEFT'}</Text>
              <Text style={{ color: lt.departWas ? AMBER : '#FFFFFF', fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                {depClock || '--:--'}
                {lt.departWas ? <Text style={{ color: SUB, fontSize: 12, textDecorationLine: 'line-through' }}>{`  ${lt.departWas}`}</Text> : null}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: SUB, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>{stage === 'landed' ? 'LANDED' : 'LANDS'}</Text>
              <Text style={{ color: CORAL_SOFT, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{arrClock || '--:--'}</Text>
            </View>
          </View>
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2.5, borderColor: CORAL, padding: 2 }}>
              <ExpoImage source={resolveHotelPhotoSource(stay.id, stay.thumbnail)} style={{ flex: 1, borderRadius: 20 }} contentFit="cover" cachePolicy="memory-disk" />
            </View>
            <Text style={{ flex: 1 }} numberOfLines={1}>
              <Text style={{ color: SUB, fontSize: 12, fontWeight: '800' }}>{stage === 'landed' ? 'Next: ' : 'Staying at '}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{stay.name}</Text>
              {score != null ? <Text style={{ color: CORAL_SOFT, fontSize: 14, fontWeight: '900' }}>{`  ${score}%`}</Text> : null}
            </Text>
          </View>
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
