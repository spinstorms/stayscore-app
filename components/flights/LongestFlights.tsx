import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Image as RNImage, Platform, Pressable, ScrollView, Text as RawText, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { airportByCode, airportCountry } from '../../lib/airports';
import { decodeRings } from '../../lib/countryAt';
import { COUNTRY_SHAPES } from '../../lib/countryShapes';
import { coastPicture } from '../../lib/mapPicture';
import { airportTown } from '../../lib/legSlots';
import { flightLengths, hoursText, routeWindow, type LengthRow } from '../../lib/flightLengths';
import { flightRoute } from '../../lib/flightPath';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons, RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useReduceMotion } from '../../lib/reduceMotion';
import { flightMiles, useFS, type FlightItem } from '../FlightsScreen';
import { Modal } from '../SheetModal';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let ringMemo: ReturnType<typeof decodeRings> | null = null;
const DOTS = require('../../assets/flights/dot-map.png');

/** the time on flip tiles, like the departure board above it: the numbers roll and settle one after the other */
function FlipTime({ text, size = 44 }: { text: string; size?: number }) {
  const still = useReduceMotion();
  const [tick, setTick] = useState(0);
  const last = text.length * 4 + 8;
  useEffect(() => {
    if (still) return;
    const id = setInterval(() => setTick((n) => { if (n >= last) clearInterval(id); return n + 1; }), 55);
    return () => clearInterval(id);
  }, [still, last]);
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
      {[...text].map((ch, i) => {
        if (ch === ' ') return <View key={i} style={{ width: size * 0.14 }} />;
        if (!/\d/.test(ch)) return <RawText key={i} allowFontScaling={false} style={{ color: '#C9D6FF', fontSize: size * 0.42, fontWeight: '800', marginBottom: size * 0.1 }}>{ch}</RawText>;
        const shown = still || tick >= 8 + i * 4 ? ch : String((tick * 7 + i * 3) % 10);
        return (
          <View key={i} style={{ width: size * 0.72, height: size, borderRadius: size * 0.16, backgroundColor: '#0A1130', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: size / 2, backgroundColor: 'rgba(255,255,255,0.09)' }} />
            <RawText allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: MONO, fontWeight: '800', fontSize: size * 0.72, lineHeight: size }}>{shown}</RawText>
            <View style={{ position: 'absolute', left: 0, right: 0, top: size / 2 - 0.75, height: 1.5, backgroundColor: '#050919' }} />
          </View>
        );
      })}
    </View>
  );
}

/** the real route over a dotted world; the plane flies it, waits, and flies it again */
function RouteMap({ from, to, width, height, ms = 5200, closest }: { from: string; to: string; width: number; height: number; /** how long the plane takes */ ms?: number; closest?: number }) {
  const still = useReduceMotion();
  const [go] = useState(() => new Animated.Value(0));
  const a = airportByCode(from);
  const b = airportByCode(to);
  const { w, coast } = useMemo(() => {
    if (!a || !b || !width) return { w: null, coast: null };
    const route = flightRoute(a, b);
    const w = routeWindow(route, width, height, 38, closest);
    if (width / w.k > 110 || w.left < -180 || w.left + width / w.k > 180) return { w, coast: null };
    // a short hop: seen this close the dots are only blobs, so the real coasts are drawn, in their real proportions
    const squash = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
    const up = (lat: number) => lat / squash;
    const near = routeWindow(route.map((q) => ({ lat: up(q.lat), lng: q.lng })), width, height, 38, 22);
    const sharp = 1.5;
    const uri = coastPicture((ringMemo ??= decodeRings(COUNTRY_SHAPES)), { ...near, k: near.k * sharp }, width * sharp, height * sharp, up, [157, 180, 255, 66], [airportCountry(from), airportCountry(to)].filter((c): c is string => !!c), [157, 180, 255, 140]);
    return { w: near, coast: uri };
  }, [a, b, from, to, width, height, closest]);
  useEffect(() => {
    if (still) {
      go.setValue(1);
      return;
    }
    const run = Animated.loop(Animated.sequence([Animated.timing(go, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), Animated.delay(2600), Animated.timing(go, { toValue: 0, duration: 0, useNativeDriver: true })]));
    run.start();
    return () => run.stop();
  }, [go, still, ms]);
  if (!w) return <View style={{ width: '100%', height }} />;
  // 41 even steps along the line
  const pts = w.points;
  const run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = run[run.length - 1] || 1;
  const N = 40;
  let j = 1;
  const at = Array.from({ length: N + 1 }, (_, i) => {
    const d = (total * i) / N;
    while (j < pts.length - 1 && run[j] < d) j++;
    const f = Math.min(1, Math.max(0, (d - run[j - 1]) / (run[j] - run[j - 1] || 1)));
    return { x: pts[j - 1].x + (pts[j].x - pts[j - 1].x) * f, y: pts[j - 1].y + (pts[j].y - pts[j - 1].y) * f };
  });
  const range = at.map((_, i) => i / N);
  let turn = 0;
  const tilt = at.map((q, i) => {
    const n = at[Math.min(N, i + 1)];
    const m = at[Math.max(0, i - 1)];
    let deg = (Math.atan2(n.y - m.y, n.x - m.x) * 180) / Math.PI;
    while (i && deg - turn > 180) deg -= 360;
    while (i && deg - turn < -180) deg += 360;
    turn = deg;
    return `${deg}deg`;
  });
  const world = 360 * w.k;
  const label = (code: string, q: { x: number; y: number }, other: { x: number; y: number }) => (
    <RawText allowFontScaling={false} style={{ position: 'absolute', left: Math.max(2, Math.min(width - 42, q.x - 20)), top: q.y <= other.y && q.y > 24 ? q.y - 25 : Math.min(height - 18, q.y + 9), width: 40, textAlign: 'center', color: '#FFFFFF', fontSize: 13, fontWeight: '900', textShadowColor: '#0D1740', textShadowRadius: 5 }}>{code}</RawText>
  );
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height, overflow: 'hidden' }}>
      {coast ? <RNImage source={{ uri: coast }} fadeDuration={0} style={{ position: 'absolute', left: 0, top: 0, width, height }} /> : [-1, 0, 1].map((n) => {
        const left = (-180 - w.left) * w.k + n * world;
        return left > width || left + world < 0 ? null : <RNImage key={n} source={DOTS} fadeDuration={0} style={{ position: 'absolute', left, top: (w.top - 90) * w.k, width: world, height: world / 2, opacity: 0.42, tintColor: '#9DB4FF' }} />;
      })}
      {at.map((q, i) => (
        <React.Fragment key={i}>
          <View style={{ position: 'absolute', left: q.x - 1.25, top: q.y - 1.25, width: 2.5, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.4)' }} />
          <Animated.View style={{ position: 'absolute', left: q.x - 2.25, top: q.y - 2.25, width: 4.5, height: 4.5, borderRadius: 3, backgroundColor: '#FF9A62', opacity: i === 0 ? 1 : go.interpolate({ inputRange: [(i - 1) / N, i / N], outputRange: [0, 1], extrapolate: 'clamp' }) }} />
        </React.Fragment>
      ))}
      {[at[0], at[N]].map((q, i) => (
        <View key={i} style={{ position: 'absolute', left: q.x - 5.5, top: q.y - 5.5, width: 11, height: 11, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: '#E8501A' }} />
      ))}
      {label(from, at[0], at[N])}
      {label(to, at[N], at[0])}
      <Animated.View
        style={{
          position: 'absolute', left: -13, top: -13, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
          transform: [{ translateX: go.interpolate({ inputRange: range, outputRange: at.map((q) => q.x) }) }, { translateY: go.interpolate({ inputRange: range, outputRange: at.map((q) => q.y) }) }, { rotate: go.interpolate({ inputRange: range, outputRange: tilt }) }],
        }}
      >
        <RoutePlane size={15} color="#E8501A" />
      </Animated.View>
    </View>
  );
}

const sky = 'linear-gradient(to bottom left, #3F62CF 0%, #223C8C 45%, #0D1740 100%)';
const miOf = (r: LengthRow) => flightMiles({ fromCode: r.from, toCode: r.to } as never);
const dayText = (ms: number) => `${new Date(ms).getDate()} ${t(MONTHS[new Date(ms).getMonth()])} ${new Date(ms).getFullYear()}`;

export function LongestFlights({ list, year, onOpen }: { list: FlightItem[]; year: number | 'all'; onOpen: (key: string) => void }) {
  const { s, p } = useFS();
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(0);
  const legs = useMemo(
    () => list.filter((f) => !f.who && (year === 'all' || new Date(f.dep).getFullYear() === year)).map((f) => ({ key: f.key, from: (f.leg.fromCode || '').toUpperCase(), to: (f.leg.toCode || '').toUpperCase(), dep: f.dep, arr: f.arr })),
    [list, year],
  );
  const long = useMemo(() => flightLengths(legs), [legs]);
  const top = long[0];
  if (!top) return null;
  const mi = miOf(top);
  const more = long.length > 1;
  return (
    <>
      <Pressable
        onPress={() => { lightImpact(); if (more) setOpen(true); else onOpen(top.key); }}
        accessibilityRole="button"
        accessibilityLabel={`${t('Your longest flight')}, ${airportTown(top.from)} ${t('to')} ${airportTown(top.to)}, ${hoursText(top.ms)}`}
        style={({ pressed }) => [{ borderRadius: 26, overflow: 'hidden', backgroundColor: '#223C8C', backgroundImage: sky, experimental_backgroundImage: sky } as never, pressed && { opacity: 0.88 }]}
      >
        <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
          <RouteMap key={`${top.key}${width}`} from={top.from} to={top.to} width={width} height={Math.round(Math.min(230, Math.max(150, width * 0.46)))} />
        </View>
        <View style={{ padding: 18, paddingTop: 12 }}>
          <Text style={{ color: '#C9D6FF', fontSize: 14, fontWeight: '800' }}>{t('Your longest flight')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
            <FlipTime key={top.key} text={hoursText(top.ms)} />
            {mi ? <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900' }}>{mi.toLocaleString('en-GB')} mi</Text> : null}
          </View>
          <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800', marginTop: 12 }}>
            {airportTown(top.from)} {t('to')} {airportTown(top.to)}
          </Text>
          <View style={[s.longBtn, { marginTop: 14 }]}>
            <Text style={s.longBtnText}>{more ? t('Longest and shortest flights') : t('Show this flight')}</Text>
            <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
          </View>
        </View>
      </Pressable>
      {open ? <LengthsSheet legs={legs} onClose={() => setOpen(false)} onOpen={(k) => { setOpen(false); onOpen(k); }} bg={p.BG} /> : null}
    </>
  );
}

function LengthsSheet({ legs, onClose, onOpen, bg }: { legs: Parameters<typeof flightLengths>[0]; onClose: () => void; onOpen: (key: string) => void; bg: string }) {
  const { s, p } = useFS();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const [shortest, setShortest] = useState(false);
  const rows = useMemo(() => flightLengths(legs, shortest), [legs, shortest]);
  const [picked, setPicked] = useState<{ key: string; again: number } | null>(null);
  const top = rows.find((r) => r.key === picked?.key) ?? rows[0];
  const topMi = miOf(top);
  const max = Math.max(...rows.map((r) => r.ms));
  const w = Math.min(680, winW) - 32;
  const [mapW, setMapW] = useState(w);
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: bg }}>
        {/* the map stays in sight: tap any flight below and the plane flies it (Oliver, 27 Dec 2026) */}
        <ScrollView stickyHeaderIndices={[2]} contentContainerStyle={{ padding: 16, paddingTop: 16 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 40 + insets.bottom, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
          <View style={[s.rowBetween, { gap: 12 }]}>
            <Text style={[s.title, { fontSize: 24, flex: 1 }]}>{t('Flights by length')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={s.back}>
              <Ionicons name="close" size={22} color={p.INK} />
            </Pressable>
          </View>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
            {[false, true].map((v) => (
              <Pressable key={String(v)} onPress={() => { lightImpact(); setShortest(v); setPicked(null); }} accessibilityRole="tab" accessibilityState={{ selected: shortest === v }} style={[s.chip, shortest === v && s.chipOn]}>
                <Text style={[s.chipText, shortest === v && { color: p.INK }]}>{v ? t('Shortest first') : t('Longest first')}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ backgroundColor: bg, paddingTop: 14, paddingBottom: 6 }}>
            <View onLayout={(e) => setMapW(Math.round(e.nativeEvent.layout.width))} style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: '#223C8C', backgroundImage: sky, experimental_backgroundImage: sky } as never}>
              <RouteMap key={`${top.key}${mapW}${picked?.again ?? 0}`} from={top.from} to={top.to} width={mapW} height={mapW > 480 ? 250 : 184} closest={30} ms={2200 + Math.round((top.ms / max) * 3000)} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 14, paddingTop: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
                  <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900' }} numberOfLines={2} maxFontSizeMultiplier={1.4}>{airportTown(top.from)} {t('to')} {airportTown(top.to)}</Text>
                  <Text style={{ color: '#C9D6FF', fontSize: 15, fontWeight: '800', marginTop: 1 }} maxFontSizeMultiplier={1.4}>{[hoursText(top.ms), topMi ? `${topMi.toLocaleString('en-GB')} mi` : null].filter(Boolean).join(' · ')}</Text>
                </View>
                <Pressable onPress={() => { lightImpact(); onOpen(top.key); }} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)', opacity: pressed ? 0.7 : 1 })}>
                  <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{t('Show this flight')}</Text>
                  <Ionicons name="chevron-forward" size={15} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </View>
          <View style={{ marginTop: 10 }}>
            {rows.map((r, i) => {
              const mi = miOf(r);
              return (
                <Pressable key={`${r.from}${r.to}`} onPress={() => { lightImpact(); setPicked((was) => ({ key: r.key, again: (was?.again ?? 0) + 1 })); }} accessibilityRole="button" accessibilityState={{ selected: r.key === top.key }} style={({ pressed }) => [{ paddingVertical: 13, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: p.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }, pressed && { opacity: 0.6 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                    {r.key === top.key ? <View style={{ width: 26 }}><Ionicons name="airplane" size={17} color="#E8501A" /></View> : <Text style={{ width: 26, color: p.SUB, fontSize: 14, fontWeight: '800' }}>{i + 1}</Text>}
                    <Text style={{ flex: 1, color: p.INK, fontSize: 17, fontWeight: '800' }}>{airportTown(r.from)} {t('to')} {airportTown(r.to)}</Text>
                    <Text style={{ color: p.INK, fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{hoursText(r.ms)}</Text>
                  </View>
                  <View style={{ marginLeft: 36, marginTop: 8, height: 7, borderRadius: 4, backgroundColor: p.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }}>
                    <View style={{ width: `${Math.max(3, (r.ms / max) * 100)}%`, height: 7, borderRadius: 4, backgroundColor: r.key === top.key ? '#E8501A' : '#3F62CF' }} />
                  </View>
                  <Text style={{ marginLeft: 36, marginTop: 7, color: p.SUB, fontSize: 14, fontWeight: '600' }}>
                    {[mi ? `${mi.toLocaleString('en-GB')} mi` : null, r.times > 1 ? t('flown {n} times', { n: r.times }) : dayText(r.dep)].filter(Boolean).join(' · ')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
