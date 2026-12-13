import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { aircraftShort } from '../lib/aircraft';
import { airportByCode, airportTimeZone, formatInZone } from '../lib/airports';
import { isDemoLeg, readTripMeta } from '../lib/demoTrip';
import { setFlightBoardOpen } from '../lib/flightBoard';
import { FLIGHT_COLORS, flightStatusColor } from '../lib/flightColors';
import { applyLiveTimes, cachedLiveFlight, useLiveFlight, type LiveFlight } from '../lib/flightStatus';
import { legTimes, useHomeTimeZone, type LegTimes } from '../lib/homeTime';
import { lightImpact } from '../lib/haptics';
import { buildPointsMapLayout } from '../lib/staticRouteMap';
import { Text } from '../lib/TText';
import type { TransportLeg, TripPlanMeta } from '../lib/tripExport';
import { AirlineBadge } from './AirlineBadge';

/**
 * Flights (Oliver 13 Dec: "I want a flights tab ... look as much like Flighty as possible without looking like I'm
 * stealing from Flighty", free on Android and iPhone). Every flight in your trips in one place: the next one as a big
 * dark card (real map with the route, airline, status in the one flight colour, flip-style countdown, terminal, gate,
 * seat, belt), then the rest coming up and the ones you've flown, with your year in the air. Each flight leads to the
 * flight board, the Lock Screen card and Wallet. Pure JS: ships over the air.
 */

const META_KEY = 'stayodds_trip_plan_meta_v2';
const COLLECTIONS_KEYS = ['stayodds_trip_collections_v1', 'stayodds_trip_collections'];
const BG = '#0B0A09';
const CARD = '#171513';
const LINE = 'rgba(255,255,255,0.08)';
const INK = '#FFFFFF';
const SUB = '#A9A097';
const SAND = '#E9D9C4';
const TILE = 'rgba(255,255,255,0.06)';
const CORAL = '#FF8B5E';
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
  for (const [tripId, m] of Object.entries(meta)) {
    const legs: TransportLeg[] = [
      ...(m?.arrivalLeg ? [m.arrivalLeg] : []),
      ...Object.values(m?.legsByPair || {}),
      ...(m?.departureLeg ? [m.departureLeg] : []),
    ];
    for (const leg of legs) {
      if (!leg || leg.mode !== 'flight' || !leg.fromCode || !leg.toCode) continue;
      const lt = applyLiveTimes(legTimes(leg, homeZone), cachedLiveFlight(leg.carrier, leg.date));
      const dep = lt.depart?.getTime();
      if (!dep) continue;
      const arrRaw = lt.arrive?.getTime();
      const arr = arrRaw && arrRaw > dep ? arrRaw : dep + 3 * 60 * MIN;
      const key = `${(leg.carrier || '').replace(/\s/g, '')}|${leg.date}|${leg.fromCode}|${leg.toCode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, leg, tripId, tripName: names[tripId] || (isDemoLeg(leg) ? 'Example trip' : 'Your trip'), demo: isDemoLeg(leg), lt, dep, arr });
    }
  }
  const own = out.filter((f) => !f.demo);
  return (own.length ? own : out).sort((a, b) => a.dep - b.dep);
}

type Stage = 'upcoming' | 'boarding' | 'air' | 'landed' | 'past';
function stageOf(f: FlightItem, now: number, live: LiveFlight | null): Stage {
  if (live?.flightStatus === 'landed' || now >= f.arr) return now - f.arr > 6 * 60 * MIN ? 'past' : 'landed';
  if (now >= f.dep) return 'air';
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
function Flaps({ text, size = 30 }: { text: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {text.split('').map((ch, i) =>
        ch === ' ' ? (
          <View key={i} style={{ width: size * 0.28 }} />
        ) : /[0-9]/.test(ch) ? (
          <View key={i} style={[styles.flap, { width: size * 0.78, height: size * 1.2, borderRadius: size * 0.16 }]}>
            <View style={[styles.flapSeam, { top: size * 0.6 }]} />
            <Text style={{ color: SAND, fontFamily: MONO, fontWeight: '800', fontSize: size }}>{ch}</Text>
          </View>
        ) : (
          <Text key={i} style={{ color: SUB, fontFamily: MONO, fontWeight: '800', fontSize: size * 0.7, alignSelf: 'center' }}>
            {ch}
          </Text>
        )
      )}
    </View>
  );
}

/** the route on a real dark map: a curved dotted arc, airport pills and the plane where it is now */
function RouteMap({ f, width, height, progress, color }: { f: FlightItem; width: number; height: number; progress: number | null; color: string }) {
  const a = airportByCode(f.leg.fromCode);
  const b = airportByCode(f.leg.toCode);
  const layout = useMemo(
    () => (a && b ? buildPointsMapLayout([{ id: 'a', lat: a.lat, lng: a.lng }, { id: 'b', lat: b.lat, lng: b.lng }], width, height, 'dark', 0.5) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [f.key, width, height]
  );
  if (!layout || layout.points.length < 2) return <View style={{ width, height, backgroundColor: '#15181C' }} />;
  const [p, q] = layout.points;
  // a gentle arc bowed away from the equator, like a great circle on a flat map
  const mx = (p.x + q.x) / 2;
  const my = (p.y + q.y) / 2;
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const nx = -(q.y - p.y) / (len || 1);
  const ny = (q.x - p.x) / (len || 1);
  const bow = Math.min(60, len * 0.22) * (ny > 0 ? -1 : 1);
  const cx = mx + nx * bow;
  const cy = my + ny * bow;
  const at = (t: number) => ({ x: (1 - t) ** 2 * p.x + 2 * (1 - t) * t * cx + t * t * q.x, y: (1 - t) ** 2 * p.y + 2 * (1 - t) * t * cy + t * t * q.y });
  const n = Math.max(10, Math.floor(len / 9));
  const dots = Array.from({ length: n - 1 }, (_, i) => ({ t: (i + 1) / n, ...at((i + 1) / n) }));
  const plane = progress != null ? at(Math.max(0.02, Math.min(0.98, progress))) : null;
  const ahead = progress != null ? at(Math.min(1, progress + 0.01)) : null;
  const angle = plane && ahead ? (Math.atan2(ahead.y - plane.y, ahead.x - plane.x) * 180) / Math.PI : 0;
  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: '#15181C' }}>
      {layout.tiles.map((tl) => (
        <Image key={tl.key} source={{ uri: tl.url }} style={{ position: 'absolute', left: tl.left, top: tl.top, width: tl.size, height: tl.size }} />
      ))}
      {dots.map((d, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: d.x - 2,
            top: d.y - 2,
            width: 4,
            height: 4,
            borderRadius: 2,
            backgroundColor: progress != null && d.t <= progress ? color : 'rgba(255,255,255,0.75)',
          }}
        />
      ))}
      {[
        { pt: p, code: f.leg.fromCode },
        { pt: q, code: f.leg.toCode },
      ].map(({ pt, code }) => (
        <View key={code} style={{ position: 'absolute', left: pt.x - 26, top: pt.y - 30, width: 52, alignItems: 'center' }}>
          <View style={styles.mapPill}>
            <Text style={styles.mapPillText}>{code}</Text>
          </View>
          <View style={[styles.mapDot, { borderColor: color }]} />
        </View>
      ))}
      {plane ? (
        <View style={{ position: 'absolute', left: plane.x - 14, top: plane.y - 14, width: 28, height: 28, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: color }}>
          <Ionicons name="airplane" size={15} color="#111" style={{ transform: [{ rotate: `${angle}deg` }] }} />
        </View>
      ) : null}
    </View>
  );
}

function Tile({ label, value, accent }: { label: string; value?: string | null; accent?: string }) {
  if (!value) return null;
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, accent ? { color: accent } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

function HeroCard({ f, width, now }: { f: FlightItem; width: number; now: number }) {
  const live = useLiveFlight(f.leg.carrier, f.leg.date, f.lt.depart, f.lt.arrive);
  const lt = applyLiveTimes(f.lt, live);
  const dep = lt.depart?.getTime() ?? f.dep;
  const arrRaw = lt.arrive?.getTime();
  const arr = arrRaw && arrRaw > dep ? arrRaw : f.arr;
  const item = { ...f, dep, arr };
  const stage = stageOf(item, now, live);
  const delay = delayOf(live);
  const cancelled = live?.flightStatus === 'cancelled';
  const color = flightStatusColor(delay, cancelled);
  const progress = stage === 'air' ? Math.min(1, (now - dep) / (arr - dep)) : stage === 'landed' || stage === 'past' ? 1 : null;
  const from = airportByCode(f.leg.fromCode);
  const to = airportByCode(f.leg.toCode);
  const miles = flightMiles(f.leg);
  const d = dayParts(item);
  const gate = live?.depart.gate || (f.leg as TransportLeg & { gate?: string }).gate;
  const terminal = live?.depart.terminal || f.leg.terminal;
  const belt = live?.arrive.baggage;
  const goal = stage === 'air' ? arr : dep;
  const flightNo = (f.leg.carrier || '').toUpperCase();

  const openBoard = () => {
    lightImpact();
    setFlightBoardOpen(true);
  };
  const lockScreen = async () => {
    lightImpact();
    if (Platform.OS === 'ios') {
      const { flightLivePayload } = require('../lib/liveFlight') as typeof import('../lib/liveFlight');
      const { startTripLiveActivity, endTripLiveActivity, liveActivityRunningNow } = require('../lib/widgetSync') as typeof import('../lib/widgetSync');
      const { getHomeTimeZone } = require('../lib/homeTime') as typeof import('../lib/homeTime');
      if (liveActivityRunningNow() === true) await endTripLiveActivity().catch(() => false);
      const ok = await startTripLiveActivity(await flightLivePayload(f.leg, f.tripName, undefined, dep, arrRaw && arrRaw > dep ? arrRaw : undefined, await getHomeTimeZone()));
      Alert.alert(ok ? 'On your Lock Screen' : 'Live Activities are off', ok ? `${flightNo || 'Your flight'} ${f.leg.fromCode} → ${f.leg.toCode} is on your Lock Screen and in the Dynamic Island.` : 'Turn on Live Activities for StayOdds in Settings.');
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
      }).catch(() => false);
      Alert.alert(ok ? 'Live flight notification on' : 'Not available', ok ? 'Your flight is in your notifications with a live countdown.' : 'Allow notifications for StayOdds to see your flight there.');
    }
  };
  const wallet = async () => {
    lightImpact();
    const w = require('../lib/walletPass') as typeof import('../lib/walletPass');
    const r = await w.addFlightToWallet(f.leg).catch(() => 'failed' as const);
    if (r === 'error' || r === 'failed' || r === 'offline' || r === 'busy') Alert.alert('Wallet', 'The pass could not be made just now. Try again in a minute.');
  };
  const canWallet = Platform.OS === 'ios' && (require('../lib/walletPass') as typeof import('../lib/walletPass')).flightCanBePass(f.leg);

  return (
    <View style={[styles.hero, { width }]}>
      <RouteMap f={item} width={width} height={Math.round(width * 0.5)} progress={progress} color={color} />
      <View style={styles.heroBody}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
            <AirlineBadge carrier={f.leg.carrier} height={26} />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.flightNo} numberOfLines={1}>
                {flightNo || 'Flight'}
              </Text>
              <Text style={styles.small} numberOfLines={1}>
                {[d.wk, `${d.day} ${d.mon}`, f.leg.aircraft ? aircraftShort(f.leg.aircraft) : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
          <View style={[styles.statusPill, { backgroundColor: `${color}22`, borderColor: `${color}66` }]}>
            <View style={[styles.statusDot, { backgroundColor: color }]} />
            <Text style={[styles.statusText, { color }]}>{statusLabel(stage, delay, cancelled)}</Text>
          </View>
        </View>

        <View style={[styles.rowBetween, { marginTop: 18, alignItems: 'flex-end' }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.code}>{f.leg.fromCode}</Text>
            <Text style={styles.city} numberOfLines={1}>
              {lt.departPlace || from?.name || ''}
            </Text>
            <Text style={styles.time}>{lt.departLocal || clock(dep, f.leg.fromCode)}</Text>
            {live?.depart.delay && live.depart.delay >= 5 && f.leg.departTime ? <Text style={styles.was}>was {f.leg.departTime}</Text> : null}
          </View>
          <View style={{ alignItems: 'center', paddingHorizontal: 8, paddingBottom: 26 }}>
            <Ionicons name="airplane" size={18} color={color} />
            <Text style={styles.small}>{lt.durationLabel || ''}</Text>
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={styles.code}>{f.leg.toCode}</Text>
            <Text style={[styles.city, { textAlign: 'right' }]} numberOfLines={1}>
              {lt.arrivePlace || to?.name || ''}
            </Text>
            <Text style={styles.time}>{lt.arriveLocal || clock(arr, f.leg.toCode)}</Text>
          </View>
        </View>

        {progress != null ? (
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${progress * 100}%`, backgroundColor: color }]} />
          </View>
        ) : null}

        {stage !== 'past' && stage !== 'landed' ? (
          <View style={styles.countRow}>
            <Text style={styles.countLabel}>{stage === 'air' ? 'LANDS IN' : 'DEPARTS IN'}</Text>
            <Flaps text={countdown(goal - now)} size={26} />
          </View>
        ) : null}

        <View style={styles.tiles}>
          <Tile label="TERMINAL" value={terminal} />
          <Tile label="GATE" value={gate} accent={gate ? SAND : undefined} />
          <Tile label="SEAT" value={f.leg.seat} />
          <Tile label="BELT" value={belt} />
          <Tile label="DISTANCE" value={miles ? `${miles.toLocaleString('en-GB')} mi` : null} />
          <Tile label={`AT HOME (${lt.homeName})`} value={lt.arriveHome && lt.diffLabel !== 'same time' ? lt.arriveHome : null} />
        </View>

        <View style={styles.actions}>
          <Action icon="tv-outline" label="Flight board" onPress={openBoard} />
          <Action icon={Platform.OS === 'ios' ? 'phone-portrait-outline' : 'notifications-outline'} label={Platform.OS === 'ios' ? 'Lock Screen' : 'Live alert'} onPress={lockScreen} />
          {canWallet ? <Action icon="wallet-outline" label="Wallet" onPress={wallet} /> : null}
        </View>
        {f.demo ? <Text style={[styles.small, { marginTop: 10 }]}>Example flight from the example trip. Add your own flights in Trips.</Text> : null}
      </View>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={20} color={INK} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

function FlightRow({ f, now, selected, onPress }: { f: FlightItem; now: number; selected: boolean; onPress: () => void }) {
  const live = cachedLiveFlight(f.leg.carrier, f.leg.date);
  const stage = stageOf(f, now, live);
  const delay = delayOf(live);
  const cancelled = live?.flightStatus === 'cancelled';
  const color = stage === 'past' ? SUB : flightStatusColor(delay, cancelled);
  const d = dayParts(f);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, selected && { borderColor: 'rgba(255,255,255,0.28)' }, pressed && { opacity: 0.75 }, stage === 'past' && { opacity: 0.72 }]}>
      <View style={styles.date}>
        <Text style={styles.dateMon}>{d.mon}</Text>
        <Text style={styles.dateDay}>{d.day}</Text>
        <Text style={styles.dateWk}>{d.wk}</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
            <AirlineBadge carrier={f.leg.carrier} height={20} />
            <Text style={styles.rowFlight} numberOfLines={1}>
              {(f.leg.carrier || 'Flight').toUpperCase()}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={[styles.statusDot, { backgroundColor: color }]} />
            <Text style={[styles.rowStatus, { color }]}>{statusLabel(stage, delay, cancelled)}</Text>
          </View>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.rowRoute}>
            {f.leg.fromCode} <Text style={{ color: SUB }}>→</Text> {f.leg.toCode}
          </Text>
          <Text style={styles.rowTimes}>
            {f.lt.departLocal || clock(f.dep, f.leg.fromCode)} – {(f.lt.arriveLocal || clock(f.arr, f.leg.toCode)).replace(' ', ' ')}
          </Text>
        </View>
        <Text style={styles.small} numberOfLines={1}>
          {[f.tripName, f.lt.durationLabel].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}

export default function FlightsScreen() {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const home = useHomeTimeZone();
  const [flights, setFlights] = useState<FlightItem[] | null>(null);
  const [now, setNow] = useState(Date.now());
  const [pick, setPick] = useState<string | null>(null);

  const load = useCallback(() => {
    void loadAllFlights(home).then(setFlights).catch(() => setFlights([]));
  }, [home]);
  useEffect(() => {
    load();
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [load]);

  const width = Math.min(winW - 32, 620);
  const list = flights ?? [];
  const live = list.filter((f) => stageOf(f, now, cachedLiveFlight(f.leg.carrier, f.leg.date)) !== 'past');
  const past = list.filter((f) => !live.includes(f)).reverse();
  const hero = list.find((f) => f.key === pick) ?? live[0] ?? past[0] ?? null;
  const year = new Date().getFullYear();
  const flown = list.filter((f) => f.dep <= now && new Date(f.dep).getFullYear() === year);
  const miles = flown.reduce((s, f) => s + (flightMiles(f.leg) ?? 0), 0);
  const hours = flown.reduce((s, f) => s + (f.arr - f.dep) / 3600000, 0);
  const airports = new Set(flown.flatMap((f) => [f.leg.fromCode, f.leg.toCode]).filter(Boolean));

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40, alignItems: 'center' }}>
        <View style={[styles.header, { width }]}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={styles.back}>
            <Ionicons name="chevron-back" size={22} color={INK} />
          </Pressable>
          <Text style={styles.title}>Flights</Text>
          <View style={{ width: 38 }} />
        </View>

        {flights && !list.length ? (
          <View style={[styles.empty, { width }]}>
            <Ionicons name="airplane-outline" size={36} color={SAND} />
            <Text style={styles.emptyTitle}>No flights yet</Text>
            <Text style={[styles.small, { textAlign: 'center' }]}>Add a flight to a trip (or import a booking email) and it shows here with live status, gate and the flight board.</Text>
            <Pressable onPress={() => router.push('/(tabs)/(trips)' as never)} style={styles.emptyBtn} accessibilityRole="button">
              <Text style={styles.emptyBtnText}>Go to Trips</Text>
            </Pressable>
          </View>
        ) : null}

        {hero ? <HeroCard key={hero.key} f={hero} width={width} now={now} /> : null}

        {flown.length ? (
          <View style={[styles.stats, { width }]}>
            <Stat value={String(flown.length)} label={`FLIGHTS IN ${year}`} />
            <Stat value={miles.toLocaleString('en-GB')} label="MILES" />
            <Stat value={`${Math.round(hours)}h`} label="IN THE AIR" />
            {airports.size ? <Stat value={String(airports.size)} label="AIRPORTS" /> : null}
          </View>
        ) : null}

        {live.length > (hero && live.includes(hero) ? 1 : 0) ? (
          <View style={{ width, marginTop: 22, gap: 10 }}>
            <Text style={styles.section}>COMING UP</Text>
            {live.map((f) => (
              <FlightRow key={f.key} f={f} now={now} selected={hero?.key === f.key} onPress={() => setPick(f.key)} />
            ))}
          </View>
        ) : null}

        {past.length ? (
          <View style={{ width, marginTop: 22, gap: 10 }}>
            <Text style={styles.section}>FLOWN</Text>
            {past.map((f) => (
              <FlightRow key={f.key} f={f} now={now} selected={hero?.key === f.key} onPress={() => setPick(f.key)} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: TILE, alignItems: 'center', justifyContent: 'center' },
  title: { color: INK, fontSize: 30, fontWeight: '900', letterSpacing: -0.8 },
  hero: { backgroundColor: CARD, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: LINE },
  heroBody: { padding: 18 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flightNo: { color: INK, fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  small: { color: SUB, fontSize: 13, fontWeight: '600' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 13.5, fontWeight: '800' },
  code: { color: INK, fontSize: 44, fontWeight: '900', letterSpacing: -1.5 },
  city: { color: SUB, fontSize: 14, fontWeight: '700', marginTop: -2 },
  time: { color: INK, fontSize: 22, fontWeight: '800', marginTop: 6, fontVariant: ['tabular-nums'] },
  was: { color: FLIGHT_COLORS.late, fontSize: 12.5, fontWeight: '700', textDecorationLine: 'line-through' },
  bar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', marginTop: 16, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: LINE },
  countLabel: { color: SUB, fontSize: 13, fontWeight: '800', letterSpacing: 1.2 },
  flap: { backgroundColor: '#24201D', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  flapSeam: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  tile: { backgroundColor: TILE, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, minWidth: '30%', flexGrow: 1 },
  tileLabel: { color: SUB, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  tileValue: { color: INK, fontSize: 20, fontWeight: '900', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  action: { flex: 1, alignItems: 'center', gap: 5, backgroundColor: TILE, borderRadius: 16, paddingVertical: 12, borderWidth: 1, borderColor: LINE },
  actionText: { color: INK, fontSize: 12.5, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: CARD, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 10, borderWidth: 1, borderColor: LINE },
  statValue: { color: CORAL, fontSize: 24, fontWeight: '900' },
  statLabel: { color: SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, marginTop: 2 },
  section: { color: SUB, fontSize: 13, fontWeight: '900', letterSpacing: 1.4, marginLeft: 4 },
  row: { flexDirection: 'row', gap: 14, backgroundColor: CARD, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: LINE },
  date: { width: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: TILE, borderRadius: 14, paddingVertical: 8 },
  dateMon: { color: CORAL, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  dateDay: { color: INK, fontSize: 24, fontWeight: '900', lineHeight: 28 },
  dateWk: { color: SUB, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8 },
  rowFlight: { color: INK, fontSize: 15, fontWeight: '900' },
  rowStatus: { fontSize: 12.5, fontWeight: '800' },
  rowRoute: { color: INK, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  rowTimes: { color: SAND, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  mapPill: { backgroundColor: 'rgba(12,12,12,0.85)', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  mapPillText: { color: INK, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  mapDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFFFFF', borderWidth: 2, marginTop: 4 },
  mapFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 40, backgroundColor: 'rgba(23,21,19,0.35)' },
  empty: { alignItems: 'center', gap: 10, backgroundColor: CARD, borderRadius: 24, padding: 26, borderWidth: 1, borderColor: LINE },
  emptyTitle: { color: INK, fontSize: 20, fontWeight: '900' },
  emptyBtn: { marginTop: 6, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 10 },
  emptyBtnText: { color: '#1B0F08', fontWeight: '900', fontSize: 14 },
});
