import { MapSizeButton } from './map/FullMap';
import { Ionicons } from '../lib/SystemIcon';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Modal } from './SheetModal';
import { useSafeAreaInsets } from '../lib/safeArea';
import { openDirections } from '../lib/directions';
import { cancelDirections, canShowTransit, fetchDirections, fmtClock, fmtDistance, fmtDuration, type DirectionsRoute, type RouteStep, type StepIcon, type TransitLeg, type TravelMode } from '../lib/directionsRoute';
import { onDirections, type DirectionsTarget } from '../lib/directionsSheet';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getCurrentLocation, getLastLocation, getLocationStatus, requestLocation } from '../lib/nearby';
import type { LatLng as Pt } from '../lib/roadTrip';
import { haversineKm, type LatLng } from '../lib/roadTrip';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { BrandPlate } from './BrandPlate';
import DirectionsMap from './DirectionsMap';
import { Image } from './SafeImage';
import { brandLogoSource } from '../lib/widgetSync';
import { airportTimeZone, deviceTimeZone, formatInZone, nearestAirport, zoneOffsetMinutes, zonePlaceName } from '../lib/airports';

const CORAL = '#E8501A';
/** further than this and a road route makes no sense (another country, across the sea): we say so instead */
const TOO_FAR_KM = 1200;

const MODES: { mode: TravelMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { mode: 'drive', label: 'Drive', icon: 'car-sport' },
  { mode: 'walk', label: 'Walk', icon: 'walk' },
  { mode: 'transit', label: 'Transit', icon: 'train' },
];

const STEP_ICON: Record<StepIcon, keyof typeof Ionicons.glyphMap> = {
  depart: 'navigate',
  left: 'arrow-back',
  right: 'arrow-forward',
  straight: 'arrow-up',
  uturn: 'return-down-back',
  roundabout: 'sync',
  merge: 'git-merge',
  arrive: 'flag',
};

type Loc = { state: 'finding' } | { state: 'ok'; at: LatLng } | { state: 'off' };
type RouteState = { state: 'loading' } | { state: 'ok'; route: DirectionsRoute } | { state: 'none' };

/** keep the screen on while live directions run (Apple Maps does the same); quietly nothing on a build without it */
function keepAwake(on: boolean) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const k = require('expo-keep-awake') as { activateKeepAwakeAsync?: (tag?: string) => Promise<void>; deactivateKeepAwake?: (tag?: string) => Promise<void> };
    if (on) void k.activateKeepAwakeAsync?.('stayodds-directions').catch(() => {});
    else void k.deactivateKeepAwake?.('stayodds-directions')?.catch?.(() => {});
  } catch {
    // no keep-awake on this build
  }
}

type Track = { offBy: number; along: number; total: number; remaining: number; lineIdx: number; nextIdx: number; toNext: number };

/**
 * Where you are along the route: the nearest point on the line, how far you've come and have left, how far off the
 * line you are, and the next turn with the distance to it (each step starts where the steps before it add up to).
 */
function trackRoute(route: DirectionsRoute, p: Pt): Track | null {
  const L = route.line;
  if (L.length < 2) return null;
  const M = 111320;
  const cos = Math.cos((p.lat * Math.PI) / 180);
  const xy = (q: Pt) => [(q.lng - p.lng) * M * cos, (q.lat - p.lat) * M];
  let best = Infinity;
  let along = 0;
  let lineIdx = 0;
  let cum = 0;
  for (let i = 0; i < L.length - 1; i++) {
    const [ax, ay] = xy(L[i]);
    const [bx, by] = xy(L[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const len = Math.sqrt(len2);
    const tt = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const d = Math.hypot(ax + tt * dx, ay + tt * dy);
    if (d < best) {
      best = d;
      along = cum + tt * len;
      lineIdx = i;
    }
    cum += len;
  }
  const total = cum;
  const stepSum = route.steps.reduce((a, st) => a + (st.meters || 0), 0);
  const scale = stepSum > 0 ? total / stepSum : 1;
  let start = 0;
  let nextIdx = -1;
  let toNext = 0;
  for (let i = 0; i < route.steps.length; i++) {
    const at = start * scale;
    if (i > 0 && at > along + 8) {
      nextIdx = i;
      toNext = at - along;
      break;
    }
    start += route.steps[i].meters || 0;
  }
  if (nextIdx < 0) toNext = Math.max(0, total - along);
  return { offBy: best, along, total, remaining: Math.max(0, total - along), lineIdx, nextIdx, toNext };
}

/** Mounted once at the app root (app/_layout.tsx); opened with showDirections() from lib/directionsSheet.ts. */
export function DirectionsHost() {
  const [open, setOpen] = useState<{ target: DirectionsTarget | null; n: number }>({ target: null, n: 0 });
  // every opening is a fresh sheet (key), so a route or location from the last hotel never flashes up
  useEffect(() => onDirections((target) => setOpen((o) => ({ target, n: target ? o.n + 1 : o.n }))), []);
  return <DirectionsSheet key={open.n} target={open.target} onClose={() => setOpen((o) => ({ target: null, n: o.n }))} />;
}

/**
 * Directions inside StayOdds (Oliver approved for 1.3.6): a real map with the route, the hotel's own logo at the
 * end, Drive / Walk / Transit, the time and distance big, every turn listed, and a small "Start in Maps" for real
 * turn-by-turn (Apple Maps / Google Maps, so CarPlay and Android Auto still work). Routes: Apple Maps on iPhone
 * 1.3.6+, the free OSRM router elsewhere (lib/directionsRoute.ts).
 */
export function DirectionsSheet({ target, onClose }: { target: DirectionsTarget | null; onClose: () => void }) {
  const { isDark, colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [loc, setLoc] = useState<Loc>({ state: 'finding' });
  const [mode, setMode] = useState<TravelMode>('drive');
  // the footer's real height, so the last line of the route can always scroll clear of it (Oliver 11 Dec: "24 mi ·
  // Arrive 23:18" sat under Start in Maps)
  const [footerH, setFooterH] = useState(0);
  const [routes, setRoutes] = useState<Partial<Record<TravelMode, RouteState>>>({});
  // live directions inside StayOdds (Oliver 18 Dec 2026 in Tromsø: the sheet was only a preview and didn't move with
  // him): Go follows you, shows the next turn and how far to it, the time left, and finds a new way if you leave it
  const [going, setGoing] = useState(false);
  const [liveAt, setLive] = useState<Pt | null>(null);
  const [arrived, setArrived] = useState(false);
  const offCount = useRef(0);
  const key = target ? `${target.lat},${target.lng}` : '';
  const live = useRef(key);
  live.current = key;

  // where the phone is: a fresh fix, asking once if needed, else the last one we had
  useEffect(() => {
    if (!target) return;
    setRoutes({});
    setLoc({ state: 'finding' });
    let on = true;
    (async () => {
      // ask about permission first: with location off, asking for a fix spun "Finding where you are" for 15 to 20 s
      // before "Turn on location" (QA 12 Dec 2026). Off: straight to the last spot we saw or the message. Not asked
      // yet: the system question first. A fix that takes over 3 s falls back too: with Location Services off for the
      // whole phone the permission still reads as allowed, and the 8 s wait was still too long (QA 12 Dec 2026 retest).
      // A services-off check needs a native call (none in the bridge yet), so the short wait stands in for it.
      const fix = () =>
        Promise.race([getCurrentLocation(), new Promise<null>((done) => setTimeout(() => done(null), 3000))]);
      let st = await getLocationStatus();
      if (st === 'notDetermined') st = await requestLocation();
      let at = st === 'denied' || st === 'restricted' || st === 'notDetermined' ? null : await fix();
      if (!at) at = await getLastLocation();
      if (!on) return;
      if (!at) {
        setLoc({ state: 'off' });
        return;
      }
      setLoc({ state: 'ok', at });
      // a short hop on foot, anything longer by car
      setMode(haversineKm(at, target) < 1.5 ? 'walk' : 'drive');
    })();
    return () => {
      on = false;
      cancelDirections();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const from = loc.state === 'ok' ? loc.at : null;
  const tooFar = Boolean(from && target && haversineKm(from, target) > TOO_FAR_KM);

  // the route for the chosen mode, fetched once per mode
  useEffect(() => {
    if (!target || !from || tooFar || routes[mode]) return;
    if (mode === 'transit' && !canShowTransit()) return;
    const k = key;
    setRoutes((r) => ({ ...r, [mode]: { state: 'loading' } }));
    fetchDirections(from, target, mode, target.name)
      .then((route) => {
        if (live.current !== k) return;
        setRoutes((r) => ({ ...r, [mode]: route ? { state: 'ok', route } : { state: 'none' } }));
      })
      .catch(() => {
        if (live.current === k) setRoutes((r) => ({ ...r, [mode]: { state: 'none' } }));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, from?.lat, from?.lng, mode, tooFar]);

  const pick = useCallback((m: TravelMode) => {
    selectionTick();
    setMode(m);
  }, []);

  const startInMaps = useCallback(() => {
    if (!target) return;
    lightImpact();
    void openDirections(target.lat, target.lng, target.name, mode);
  }, [target, mode]);

  const cur = routes[mode];
  const route = cur?.state === 'ok' ? cur.route : null;
  const line = useMemo(() => route?.line ?? [], [route]);

  // where you are, every 3 s while going (screen kept on)
  useEffect(() => {
    if (!going || !target) return;
    let on = true;
    keepAwake(true);
    const tick = async () => {
      const at = await getCurrentLocation();
      if (on && at) setLive(at);
    };
    void tick();
    const id = setInterval(tick, 3000);
    return () => {
      on = false;
      clearInterval(id);
      keepAwake(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going, key]);
  const track = useMemo(() => (going && route && liveAt ? trackRoute(route, liveAt) : null), [going, route, liveAt]);
  useEffect(() => {
    if (!going || !liveAt || !target) return;
    if (haversineKm(liveAt, target) * 1000 < 35) {
      setArrived(true);
      return;
    }
    // off the line twice running (60 m, more for a long drive's rough line): a new way from here
    if (!track || mode === 'transit') return;
    if (track.offBy > (mode === 'drive' ? 90 : 60)) offCount.current += 1;
    else offCount.current = 0;
    if (offCount.current >= 2) {
      offCount.current = 0;
      setLoc({ state: 'ok', at: liveAt });
      setRoutes((r) => ({ ...r, [mode]: undefined }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveAt, track]);
  const startGo = useCallback(() => {
    lightImpact();
    setArrived(false);
    offCount.current = 0;
    setGoing(true);
  }, []);
  const endGo = useCallback(() => {
    selectionTick();
    setGoing(false);
    setLive(null);
    setArrived(false);
  }, []);
  // the line still ahead of you, from where you are
  const shownLine = useMemo(() => (going && track && liveAt ? [liveAt, ...line.slice(track.lineIdx + 1)] : line), [going, track, liveAt, line]);
  const [mapFull, setMapFull] = useState(false);
  useEffect(() => { if (!target) setMapFull(false); }, [target]);
  const mapH = Math.round(mapFull ? win.height : going ? Math.max(300, win.height * 0.5) : Math.min(460, Math.max(240, win.height * 0.42)));
  const hasLogo = Boolean(target && brandLogoSource(target.brand, target.hotelId));
  const wide = win.width >= 600;
  const transitHere = canShowTransit();

  const arrive = route ? (route.arriveAt && route.arriveAt > Date.now() ? route.arriveAt : Date.now() + route.seconds * 1000) : null;
  // the arrival time on the hotel's clock, named when it isn't the phone's (Oliver 11 Dec)
  const destZone = target ? airportTimeZone(nearestAirport(target.lat, target.lng, 400)?.code) : null;
  const arriveLabel = (() => {
    if (!arrive) return '';
    const here = deviceTimeZone();
    const at = new Date(arrive);
    if (destZone && zoneOffsetMinutes(destZone, at) !== zoneOffsetMinutes(here, at)) {
      const time = formatInZone(at, destZone);
      if (time) return t('Arrive {time}', { time: `${time} ${t('{place} time', { place: zonePlaceName(destZone) })}` });
    }
    return t('Arrive {time}', { time: fmtClock(arrive) });
  })();

  // public transport times on the place's own clock (a phone still on home time showed "Leave 18:06" for a 17:06 bus)
  const placeClock = (ms: number) => {
    if (destZone && zoneOffsetMinutes(destZone, new Date(ms)) !== zoneOffsetMinutes(deviceTimeZone(), new Date(ms))) return formatInZone(new Date(ms), destZone) || fmtClock(ms);
    return fmtClock(ms);
  };

  let status: React.ReactNode = null;
  if (loc.state === 'finding' || cur?.state === 'loading' || (from && !tooFar && !cur && !(mode === 'transit' && !transitHere))) {
    status = (
      <View style={styles.statusRow}>
        <ActivityIndicator color={CORAL} />
        <Text style={[styles.statusText, { color: colors.inkSecondary }]}>{loc.state === 'finding' ? t('Finding where you are') : t('Finding the way')}</Text>
      </View>
    );
  } else if (loc.state === 'off') {
    status = <Note icon="location-outline" text={t('Turn on location to see the way from where you are. Start in Maps still works.')} colors={colors} />;
  } else if (tooFar) {
    status = <Note icon="airplane-outline" text={t("You're a long way from here. The route shows when you're nearer, or Start in Maps to plan it now.")} colors={colors} />;
  } else if (mode === 'transit' && (!transitHere || cur?.state === 'none')) {
    // no times in the app (Android, older builds, or Apple has none for this trip): a clean way into Maps instead
    const drive = routes.drive?.state === 'ok' ? routes.drive.route : null;
    status = (
      <TransitCard
        onOpen={() => {
          lightImpact();
          void openDirections(target!.lat, target!.lng, target!.name, 'transit');
        }}
        driveLine={drive ? t('By car it takes about {time}.', { time: fmtDuration(drive.seconds) }) : null}
        isDark={isDark}
        colors={colors}
      />
    );
  } else if (cur?.state === 'none') {
    status = <Note icon="map-outline" text={mode === 'walk' ? t('No walking route found from here. Try Drive, or Start in Maps.') : t('No route found from here. Start in Maps to try there.')} colors={colors} />;
  }

  return (
    <Modal
      visible={Boolean(target)}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      // Android: the satellite picture runs under the clock, day and night
      bar={Platform.OS === 'android' ? 'light' : undefined}
      // Android's Back makes a full-screen map small again first
      onRequestClose={() => { if (Platform.OS === 'android' && mapFull) setMapFull(false); else onClose(); }}
      // a swipe down closes the page sheet; without this React Native never hears about it, so the sheet's map stayed
      // mounted (and kept the trip map's Legal inset cleared) after it had gone
      {...({ allowSwipeDismissal: true } as object)}
      onDismiss={onClose}
      statusBarTranslucent={Platform.OS === 'android'}
    >
      {target ? (
        <View style={[styles.root, { backgroundColor: colors.bgCanvas }]}>
          <View style={{ height: mapH + (Platform.OS === 'android' ? insets.top : 0), overflow: 'hidden' }}>
            <DirectionsMap
              from={going && liveAt ? liveAt : from}
              to={target}
              line={shownLine}
              follow={going ? (liveAt ?? from) : null}
              destId={target.hotelId || `place:${target.name}`}
              destBrand={target.brand}
              destName={target.name}
              destPct={target.pct}
              walking={mode === 'walk'}
              isDark={isDark}
              coverTop={Platform.OS === 'android' ? insets.top : 0}
            />
            {Platform.OS === 'ios' ? <View style={styles.grabber} /> : null}
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('Close')}
              // top LEFT: the iPhone Duo keeps its clock and wifi pill down the right edge, right over a top-right ✕
              style={[styles.close, { top: (Platform.OS === 'android' ? insets.top : 0) + 14, left: 14 + insets.left }]}
            >
              <Ionicons name="close" size={22} color="#1B1A17" />
            </Pressable>
            <MapSizeButton full={mapFull} onPress={() => setMapFull((v) => !v)} style={{ position: 'absolute', top: (Platform.OS === 'android' ? insets.top : 0) + 12, left: 70 + insets.left }} />
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={[styles.body, wide && styles.bodyWide, { paddingBottom: Math.max(110 + insets.bottom, footerH + 28) }]}
            showsVerticalScrollIndicator={false}
          >
            {going ? (
              <GoPanel
                route={route}
                track={track}
                live={liveAt}
                arrived={arrived}
                name={target.name}
                status={status}
                arriveLabel={arriveLabel}
                isDark={isDark}
                colors={colors}
              />
            ) : (
              <>
            {/* where you're going: the hotel's own logo, or the place's photo */}
            <View style={styles.headRow}>
              {!hasLogo && target.photo ? <Image source={{ uri: target.photo }} style={styles.photo} contentFit="cover" transition={150} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                {hasLogo ? <BrandPlate brand={target.brand} hotelId={target.hotelId} height={26} maxWidth={150} style={styles.plate} /> : null}
                <Text style={[styles.kicker, { color: colors.inkMuted }]}>{t('Directions to')}</Text>
                <Text style={[styles.name, { color: colors.inkPrimary }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {target.name}
                </Text>
                {target.subtitle ? (
                  <Text style={[styles.sub, { color: colors.inkSecondary }]} numberOfLines={1}>
                    {target.subtitle}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.chips}>
              {MODES.map((m) => {
                const on = m.mode === mode;
                const r = routes[m.mode];
                const time = r?.state === 'ok' ? fmtDuration(r.route.seconds) : null;
                return (
                  <Pressable
                    key={m.mode}
                    onPress={() => pick(m.mode)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, { backgroundColor: on ? CORAL : isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF', borderColor: on ? CORAL : colors.border }]}
                  >
                    <Ionicons name={m.icon} size={20} color={on ? '#FFFFFF' : colors.inkPrimary} />
                    <Text style={[styles.chipText, { color: on ? '#FFFFFF' : colors.inkPrimary }]} numberOfLines={1}>
                      {time && !on ? time : t(m.label)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {route ? (
              <View style={styles.summary}>
                <Text style={[styles.time, { color: colors.inkPrimary }]} numberOfLines={1} adjustsFontSizeToFit>
                  {route.estimate ? t('About {time}', { time: fmtDuration(route.seconds) }) : fmtDuration(route.seconds)}
                </Text>
                <View style={styles.summaryLine}>
                  {route.meters ? <Text style={[styles.dist, { color: colors.inkSecondary }]}>{fmtDistance(route.meters)}</Text> : null}
                  {arrive ? (
                    <Text style={[styles.dist, { color: colors.inkSecondary }]}>
                      {route.meters ? '  ·  ' : ''}
                      {arriveLabel}
                    </Text>
                  ) : null}
                </View>
                {route.estimate ? (
                  <Text style={[styles.sub, { color: colors.inkSecondary, marginTop: 6 }]}>
                    {t("There's no footpath right from where you are, so this is the nearest way on foot. Start in Maps for the exact way.")}
                  </Text>
                ) : null}
                {route.mode === 'transit' && route.departAt ? (
                  <Text style={[styles.sub, { color: colors.inkSecondary, marginTop: 6 }]}>
                    {route.legs?.length
                      ? t('Leave {time}', { time: placeClock(route.departAt) })
                      : t('Leave {time} by public transport. Start in Maps for the lines and stops.', { time: fmtClock(route.departAt) })}
                  </Text>
                ) : null}
              </View>
            ) : (
              status
            )}

            {route && route.steps.length ? (
              <View style={[styles.steps, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF', borderColor: colors.borderSoft }]}>
                {route.steps.map((s, i) => (
                  <StepRow key={i} step={s} last={i === route.steps.length - 1} colors={colors} />
                ))}
              </View>
            ) : null}

            {/* public transport inside the app: every walk and ride, the line in its own colour, its stops and live times
                (Oliver 18 Dec 2026 in Tromsø: Transit wanted to take him out to Maps) */}
            {route?.legs?.length ? (
              <View style={[styles.steps, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF', borderColor: colors.borderSoft }]}>
                {route.legs.map((l, i) => (
                  <LegRow key={i} leg={l} last={i === route.legs!.length - 1} clock={placeClock} isDark={isDark} colors={colors} />
                ))}
              </View>
            ) : null}

              </>
            )}

            {route ? (
              <Text style={[styles.credit, { color: colors.inkMuted }]}>
                {route.source === 'apple' ? t('Route from Apple Maps') : route.source === 'transitous' ? t('Times from Transitous (open timetables, live where available)') : t('Route from OpenStreetMap (OSRM)')}
              </Text>
            ) : null}
          </ScrollView>

          {/* the small way out to real turn-by-turn (CarPlay, Android Auto, live traffic) */}
          <View
            onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setFooterH((v) => (Math.abs(v - h) < 2 ? v : h)); }}
            style={[styles.footer, { paddingBottom: Math.max(16, insets.bottom + 8), backgroundColor: colors.bgCanvas, borderTopColor: colors.borderSoft }]}
          >
            {going ? (
              <Pressable onPress={endGo} accessibilityRole="button" style={[styles.startBtn, { backgroundColor: '#1B1A17' }]}>
                <Ionicons name="stop" size={18} color="#FFFFFF" />
                <Text style={styles.startText}>{t('End')}</Text>
              </Pressable>
            ) : route && !tooFar ? (
              <Pressable onPress={startGo} accessibilityRole="button" accessibilityLabel={t('Go: live directions here')} style={[styles.startBtn, { paddingHorizontal: 26 }]}>
                <Ionicons name="navigate" size={18} color="#FFFFFF" />
                <Text style={styles.startText}>{t('Go')}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={startInMaps} accessibilityRole="button" style={route && !tooFar ? styles.mapsBtn : styles.startBtn}>
              {route && !tooFar ? null : <Ionicons name="navigate" size={18} color="#FFFFFF" />}
              <Text style={route && !tooFar ? styles.mapsText : styles.startText}>{t('Start in Maps')}</Text>
            </Pressable>
            {/* no line cap: on a 6.3-inch iPhone it needs three lines and was cut at two (QA 12 Dec 2026); the footer
                measures itself, so the list above keeps clear of the taller note */}
            <Text style={[styles.footNote, { color: colors.inkMuted }]}>
              {route && !tooFar
                ? Platform.OS === 'ios'
                  ? t('Go follows you here. Maps adds voice and CarPlay.')
                  : t('Go follows you here. Maps adds voice and Android Auto.')
                : Platform.OS === 'ios'
                  ? t('Opens Apple Maps for spoken turn-by-turn and CarPlay')
                  : t('Opens Google Maps for spoken turn-by-turn and Android Auto')}
            </Text>
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

type Palette = ReturnType<typeof useThemeColors>['colors'];

function Note({ icon, text, colors }: { icon: keyof typeof Ionicons.glyphMap; text: string; colors: Palette }) {
  return (
    <View style={styles.note}>
      <Ionicons name={icon} size={26} color={CORAL} />
      <Text style={[styles.noteText, { color: colors.inkSecondary }]}>{text}</Text>
    </View>
  );
}

function TransitCard({ onOpen, driveLine, isDark, colors }: { onOpen: () => void; driveLine: string | null; isDark: boolean; colors: Palette }) {
  return (
    <View style={[styles.transit, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF', borderColor: colors.borderSoft }]}>
      <View style={styles.transitTop}>
        <View style={styles.transitIcon}>
          <Ionicons name="train" size={24} color={CORAL} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.transitTitle, { color: colors.inkPrimary }]}>{t('Trains and buses')}</Text>
          <Text style={[styles.transitText, { color: colors.inkSecondary }]}>
            {Platform.OS === 'ios' ? t('Apple Maps has every line, stop and time for this trip.') : t('Google Maps has every line, stop and time for this trip.')}
            {driveLine ? ` ${driveLine}` : ''}
          </Text>
        </View>
      </View>
      <Pressable onPress={onOpen} accessibilityRole="button" style={styles.transitBtn}>
        <Ionicons name="train-outline" size={18} color={CORAL} />
        <Text style={styles.transitBtnText}>{t('Open in Maps for trains and buses')}</Text>
      </Pressable>
    </View>
  );
}

function GoPanel({ route, track, live, arrived, name, status, arriveLabel, isDark, colors }: { route: DirectionsRoute | null; track: Track | null; live: Pt | null; arrived: boolean; name: string; status: React.ReactNode; arriveLabel: string; isDark: boolean; colors: Palette }) {
  const card = { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF', borderColor: colors.borderSoft };
  if (arrived) {
    return (
      <View style={[styles.goCard, card]}>
        <View style={[styles.goIcon, { backgroundColor: CORAL }]}>
          <Ionicons name="flag" size={30} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.goBig, { color: colors.inkPrimary }]}>{t("You've arrived")}</Text>
          <Text style={[styles.goText, { color: colors.inkSecondary }]} numberOfLines={2}>{name}</Text>
        </View>
      </View>
    );
  }
  if (!route) return <>{status}</>;
  if (!live) {
    return (
      <View style={styles.statusRow}>
        <ActivityIndicator color={CORAL} />
        <Text style={[styles.statusText, { color: colors.inkSecondary }]}>{t('Finding where you are')}</Text>
      </View>
    );
  }
  const left = track && track.total > 0 ? route.seconds * (track.remaining / track.total) : route.seconds;
  const summary = (
    <Text style={[styles.goSummary, { color: colors.inkSecondary }]}>
      {t('{time} left', { time: fmtDuration(left) })}
      {track ? `  ·  ${fmtDistance(track.remaining)}` : ''}
      {route.mode === 'transit' && arriveLabel ? `  ·  ${arriveLabel}` : ''}
    </Text>
  );
  if (route.mode === 'transit' && route.legs?.length) {
    const now = Date.now();
    const leg = route.legs.find((l) => l.arriveAt > now) ?? route.legs[route.legs.length - 1];
    return (
      <View style={{ gap: 12 }}>
        <Text style={[styles.kicker, { color: CORAL }]}>{t('Now')}</Text>
        <View style={[styles.steps, card]}>
          <LegRow leg={leg} last clock={fmtClock} isDark={isDark} colors={colors} />
        </View>
        {summary}
      </View>
    );
  }
  const next = track && track.nextIdx >= 0 ? route.steps[track.nextIdx] : null;
  const then = track && track.nextIdx >= 0 ? route.steps[track.nextIdx + 1] : null;
  const icon = next ? STEP_ICON[next.icon] : 'flag';
  return (
    <View style={{ gap: 12 }}>
      <View style={[styles.goCard, card]}>
        <View style={[styles.goIcon, !next && { backgroundColor: CORAL }]}>
          <Ionicons name={icon} size={32} color={next ? CORAL : '#FFFFFF'} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.goBig, { color: colors.inkPrimary }]}>{track ? fmtDistance(track.toNext) : ''}</Text>
          <Text style={[styles.goText, { color: colors.inkPrimary }]} numberOfLines={3}>
            {next ? next.text : t('Arrive at {place}', { place: name })}
          </Text>
          {next?.road ? <Text style={[styles.stepRoad, { color: colors.inkSecondary }]} numberOfLines={1}>{next.road}</Text> : null}
        </View>
      </View>
      {then ? (
        <Text style={[styles.goThen, { color: colors.inkSecondary }]} numberOfLines={2}>
          {t('Then')}: {then.text}
        </Text>
      ) : null}
      {summary}
    </View>
  );
}

const RIDE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  BUS: 'bus',
  COACH: 'bus',
  TRAM: 'train',
  SUBWAY: 'subway',
  METRO: 'subway',
  RAIL: 'train',
  REGIONAL_RAIL: 'train',
  HIGHSPEED_RAIL: 'train',
  LONG_DISTANCE: 'train',
  NIGHT_RAIL: 'train',
  SUBURBAN: 'train',
  FERRY: 'boat',
  AIRPLANE: 'airplane',
  FUNICULAR: 'train',
  AERIAL_LIFT: 'swap-vertical',
};

function LegRow({ leg, last, clock, isDark, colors }: { leg: TransitLeg; last: boolean; clock: (ms: number) => string; isDark: boolean; colors: Palette }) {
  const border = !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border };
  if (leg.kind === 'walk') {
    const mins = Math.max(1, Math.round((leg.arriveAt - leg.departAt) / 60000));
    const where = leg.toName ? t('Walk to {place}', { place: leg.toName }) : t('Walk to the door');
    return (
      <View style={[styles.step, border]}>
        <View style={styles.stepIcon}>
          <Ionicons name="walk" size={20} color={CORAL} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.stepText, { color: colors.inkPrimary }]}>{where}</Text>
          <Text style={[styles.stepRoad, { color: colors.inkSecondary }]}>
            {t('{m} min', { m: mins })}
            {leg.meters > 0 ? ` · ${fmtDistance(leg.meters)}` : ''}
          </Text>
        </View>
      </View>
    );
  }
  const bg = leg.color && leg.color.length === 7 ? leg.color : CORAL;
  const fg = leg.textColor && leg.textColor.length === 7 ? leg.textColor : '#FFFFFF';
  const late = leg.lateMin;
  return (
    <View style={[styles.step, border, { alignItems: 'flex-start' }]}>
      <View style={[styles.stepIcon, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(232,80,26,0.12)' }]}>
        <Ionicons name={RIDE_ICON[leg.mode] ?? 'bus'} size={20} color={CORAL} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {leg.line ? (
            <View style={[styles.lineBadge, { backgroundColor: bg }]}>
              <Text style={[styles.lineBadgeText, { color: fg }]} numberOfLines={1}>
                {leg.line}
              </Text>
            </View>
          ) : null}
          {leg.headsign ? (
            <Text style={[styles.stepText, { color: colors.inkPrimary, flexShrink: 1 }]} numberOfLines={2}>
              {t('towards {place}', { place: leg.headsign })}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.stepRoad, { color: colors.inkPrimary }]}>
          {clock(leg.departAt)}  {t('from {place}', { place: leg.fromName })}
        </Text>
        <Text style={[styles.stepRoad, { color: colors.inkSecondary }]}>
          {clock(leg.arriveAt)}  {t('get off at {place}', { place: leg.toName })}
          {leg.stops > 0 ? ` · ${leg.stops === 1 ? t('1 stop') : t('{n} stops', { n: leg.stops })}` : ''}
        </Text>
        {late != null && late !== 0 ? (
          <Text style={[styles.stepRoad, { color: late > 0 ? colors.amber : '#1F8A4C', fontWeight: '800' }]}>
            {late > 0 ? t('Live: {m} min late', { m: late }) : t('Live: {m} min early', { m: -late })}
          </Text>
        ) : late === 0 ? (
          <Text style={[styles.stepRoad, { color: '#1F8A4C', fontWeight: '800' }]}>{t('Live: on time')}</Text>
        ) : null}
      </View>
    </View>
  );
}

function StepRow({ step, last, colors }: { step: RouteStep; last: boolean; colors: Palette }) {
  return (
    <View style={[styles.step, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <View style={[styles.stepIcon, step.icon === 'arrive' && { backgroundColor: CORAL }]}>
        <Ionicons name={STEP_ICON[step.icon]} size={20} color={step.icon === 'arrive' ? '#FFFFFF' : CORAL} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.stepText, { color: colors.inkPrimary }]}>{step.text}</Text>
        {step.road ? (
          <Text style={[styles.stepRoad, { color: colors.inkSecondary }]} numberOfLines={2}>
            {step.road}
          </Text>
        ) : null}
        {step.note ? <Text style={[styles.stepRoad, { color: colors.amber }]}>{step.note}</Text> : null}
      </View>
      {step.meters > 0 ? <Text style={[styles.stepDist, { color: colors.inkMuted }]}>{fmtDistance(step.meters)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grabber: { position: 'absolute', top: 7, alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.25)' },
  close: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  body: { paddingHorizontal: 20, paddingTop: 24, gap: 16 },
  bodyWide: { maxWidth: 640, width: '100%', alignSelf: 'center' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photo: { width: 64, height: 64, borderRadius: 14 },
  plate: { marginBottom: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.08)' },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  name: { fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -0.4 },
  sub: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 10 },
  chip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 48, borderRadius: 24, borderWidth: 1, paddingHorizontal: 8 },
  chipText: { fontSize: 16, fontWeight: '800' },
  summary: { paddingVertical: 2 },
  time: { fontSize: 46, lineHeight: 52, fontWeight: '900', letterSpacing: -1.2 },
  summaryLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  dist: { fontSize: 19, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18 },
  statusText: { fontSize: 17, fontWeight: '700' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  noteText: { flex: 1, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  transit: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 14 },
  transitTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  transitIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(232,80,26,0.12)', alignItems: 'center', justifyContent: 'center' },
  transitTitle: { fontSize: 19, fontWeight: '900', marginBottom: 3 },
  transitText: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  transitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: CORAL },
  transitBtnText: { color: CORAL, fontSize: 16, fontWeight: '800' },
  steps: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 14 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  stepIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(232,80,26,0.12)', alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  stepRoad: { fontSize: 15, lineHeight: 20, fontWeight: '600', marginTop: 2 },
  stepDist: { fontSize: 15, fontWeight: '700' },
  lineBadge: { minWidth: 34, height: 28, borderRadius: 8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  lineBadgeText: { fontSize: 16, fontWeight: '900' },
  credit: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 20, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 14 },
  startBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: CORAL, borderRadius: 999, paddingHorizontal: 18, height: 46 },
  startText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  mapsBtn: { height: 46, borderRadius: 999, paddingHorizontal: 14, borderWidth: 1.5, borderColor: CORAL, alignItems: 'center', justifyContent: 'center' },
  mapsText: { color: CORAL, fontSize: 15, fontWeight: '800' },
  goCard: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 20, borderWidth: 1, padding: 16 },
  goIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: 'rgba(232,80,26,0.12)', alignItems: 'center', justifyContent: 'center' },
  goBig: { fontSize: 34, lineHeight: 40, fontWeight: '900', letterSpacing: -0.8 },
  goText: { fontSize: 19, lineHeight: 25, fontWeight: '800' },
  goThen: { fontSize: 16, lineHeight: 21, fontWeight: '700', paddingHorizontal: 4 },
  goSummary: { fontSize: 18, fontWeight: '800', paddingHorizontal: 4 },
  footNote: { flex: 1, fontSize: 13, lineHeight: 17, fontWeight: '600' },
});
