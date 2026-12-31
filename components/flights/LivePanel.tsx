import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, PixelRatio, Pressable, View } from 'react-native';
import { Ionicons, RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { chartColumns, gapDots, ltrClock, nearestColumn, type Heard } from '../../lib/flightChart';
import { selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { SUBJECT } from '../../lib/palette';
import type { PlaneNow } from '../../lib/planeMath';
import { compassWords, windOnNose } from '../../lib/planeOver';
import { planeFast, planeHigh, planeHighLive } from '../../lib/planeWords';
import { useReduceMotion } from '../../lib/reduceMotion';
import { fmtNum } from '../../lib/format';
import { usesMiles } from '../../lib/weatherDetail';
import Rolls, { useRolls } from './Rolls';

export type LivePal = { INK: string; SUB: string; LINE: string; CARD: string; dark?: boolean };
const WHITE = '#FFFFFF';
/** the drawings are travel's teal, on the page's own background: a big teal box was too heavy, most of all at night (Oliver, 30 Dec
 *  2026). Figures are plain ink, so the teal never argues with the green of "on time" */
const teal = (p: LivePal) => (p.dark ? '#4FB3B8' : SUBJECT.travel.bg);
/** heard this lately, the figures are live */
const LIVE_MS = 6 * 60_000; // (our own server asks every five)
export const isLive = (at: number, now: number) => now - at < LIVE_MS;

/** a dot that breathes: this is happening now */
export function LiveDot({ color, size = 9 }: { color: string; size?: number }) {
  const still = useReduceMotion();
  const [o] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return undefined;
    const run = Animated.loop(Animated.sequence([0.25, 1].map((toValue) => Animated.timing(o, { toValue, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }))));
    run.start();
    return () => run.stop();
  }, [o, still]);
  return <Animated.View style={{ width: size, height: size, borderRadius: size, backgroundColor: color, opacity: still ? 1 : o }} />;
}

/** under the countdown: there is live data further down, and one tap goes there (Oliver, 30 Dec 2026: "it may not be immediately
 *  obvious that there's live data") */
export function LivePill({ pos, onPress }: { pos: PlaneNow; onPress: () => void }) {
  const words = { color: WHITE, fontSize: 15.5, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Live data')} onPress={onPress} hitSlop={8} style={({ pressed }) => ({ alignSelf: 'center', maxWidth: '100%', minHeight: 40, marginTop: 8, paddingHorizontal: 16, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: SUBJECT.ours.bg, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <LiveDot color={WHITE} />
      <Text style={[words, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {t('Live data')}{pos.altM ? <>{'  '}<Rolls v={pos.altM} at={pos.at} show={planeHighLive} /></> : null}
      </Text>
      <Ionicons name="chevron-down" size={17} color={WHITE} />
    </Pressable>
  );
}

/** climbing, coming down or level, in words. Nothing when the plane does not say */
function climbing(pos: PlaneNow): string | null {
  const up = pos.said?.climbM, mi = usesMiles(), step = mi ? 100 : 10;
  if (up == null) return null;
  if (Math.abs(up) < 90) return t('Flying level');
  return `${up > 0 ? '↑' : '↓'} ${t(up > 0 ? 'Climbing {n} a minute' : 'Coming down {n} a minute', { n: `${fmtNum(Math.round(Math.abs(up) * (mi ? 3.28084 : 1) / step) * step)} ${mi ? 'ft' : 'm'}` })}`;
}

/** the height or speed all the way, on one line of time from take-off to landing. Slide along it to look back at any moment.
 *  Where nobody heard the plane there are only dots, never a made-up line; so are the dots of the way still to go */
function SkyBlock({ pos, p, lands, width, kind, setKind }: { pos: PlaneNow; p: LivePal; lands: number; width: number; kind: 1 | 2; setKind: (k: 1 | 2) => void }) {
  const [at, setAt] = useState<number | null>(null);
  const high = useRolls(pos.altM ?? 0, pos.at), fast = useRolls(pos.kmh ?? 0, pos.at);
  const profile = useMemo<Heard[]>(() => (pos.profile ?? []) as Heard[], [pos.profile]);
  const ink = teal(p), W = Math.max(0, width), H = 118, drawn = profile.length >= 8;
  const t0 = drawn ? profile[0][0] : 0, t1 = drawn ? profile[profile.length - 1][0] : 0, end = Math.max(t1 + 2, lands / 60_000);
  // the way flown has at least half the picture, so there is something to slide along an hour into a long flight
  const nowX = drawn ? Math.max(W * 0.5, Math.min(W - 10, (W * (t1 - t0)) / Math.max(1, end - t0))) : 0;
  const cols = useMemo(() => chartColumns(profile, Math.round(nowX), 2), [profile, nowX]);
  const top = Math.max(1, ...profile.map((x) => x[kind])) * 1.06;
  const y = (v: number) => Math.max(2, (v / top) * (H - 16));
  const picked = at == null ? null : nearestColumn(cols, at);
  const show = (k: 1 | 2, v: number, moving: boolean) => (k === 1 ? planeHighLive(v, moving) : planeFast(v));
  const big = kind === 1 ? show(1, high.v, high.moving) : show(2, fast.v, false);
  const up = pos.said?.climbM ?? 0, moving = Math.abs(up) >= 90, aimM = pos.said?.aimM;
  const aim = aimM != null && pos.altM != null && Math.abs(aimM - pos.altM) > 250 && moving && up > 0 === aimM > pos.altM ? `, ${t('to {h}', { h: planeHigh(aimM) })}` : '';
  const under = kind === 2 ? (pos.said?.airKmh ? t('{s} through the air', { s: planeFast(pos.said.airKmh) }) : ' ') : `${climbing(pos) ?? ' '}${aim}`;
  // the way left: on at this height, then down over the last half hour
  const planeY = y(kind === 1 ? high.v : fast.v), left = W - nowX, down = Math.min(left, Math.max(left * 0.4, (left * 30) / Math.max(1, end - t1)));
  const dots = Array.from({ length: Math.max(0, Math.floor((left - 16) / 9)) }, (_, i) => {
    const x = nowX + 18 + i * 9, still = W - x;
    return { x, b: Math.max(1, still > down ? planeY : (planeY * still) / Math.max(1, down)) };
  });
  // (the plane itself stands at the end of a gap that runs up to now)
  const unheard = gapDots(cols, (h) => y(h[kind])).filter((d) => d.x < nowX - 17);
  const touch = (e: { nativeEvent: { locationX: number } }) => {
    const c = nearestColumn(cols, e.nativeEvent.locationX);
    setAt((was) => { if (was == null) selectionTick(); return c ? c.x + c.w / 2 : null; });
  };
  const tab = (k: 1 | 2, word: string) => (
    <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: kind === k }} hitSlop={6} onPress={() => { if (kind === k) return; selectionTick(); setKind(k); }} style={{ minHeight: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: 'center', backgroundColor: kind === k ? p.INK : 'transparent' }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: kind === k ? p.CARD : p.INK }}>{word}</Text>
    </Pressable>
  );
  const tip = picked ? `${planeHigh(picked.heard[1])}${picked.heard[2] ? ` · ${planeFast(picked.heard[2])}` : ''}` : '';
  return (
    <View style={{ marginBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Swapped key={kind} from={70} style={{ flex: 1 }}><Text style={{ color: p.INK, fontSize: 46, lineHeight: 52, fontWeight: '900', letterSpacing: -1.2, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2}>{big}</Text></Swapped>
        {pos.altM && pos.kmh ? <View style={{ flexDirection: 'row', borderRadius: 19, padding: 2, borderWidth: 1.5, borderColor: p.LINE }}>{tab(1, t('Height'))}{tab(2, t('Speed'))}</View> : null}
      </View>
      <Text style={{ color: p.SUB, fontSize: 15.5, lineHeight: 20, fontWeight: '600' }}>{under}</Text>
      {drawn && W > 0 ? (
        <View
          accessible
          accessibilityLabel={`${t('Height')}. ${t('Highest {h}', { h: planeHigh(Math.max(...profile.map((x) => x[1]))) })}`}
          // the page can still scroll: only a finger moving sideways is kept
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => true}
          onResponderGrant={touch}
          onResponderMove={touch}
          onResponderRelease={() => setAt(null)}
          onResponderTerminate={() => setAt(null)}
          style={{ direction: 'ltr' }}
        >
          <View pointerEvents="none">
            <View style={{ height: 30, marginTop: 8, justifyContent: 'center' }}>
              {picked ? (
                <View style={{ position: 'absolute', left: Math.max(0, Math.min(W - 210, picked.x - 105)), width: 210, alignItems: 'center' }}>
                  <Text style={{ overflow: 'hidden', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: p.INK, color: p.CARD, fontSize: 14, fontWeight: '700' }} numberOfLines={1}><Text style={{ fontWeight: '900' }}>{ltrClock(picked.heard[0])}</Text>{`  ${tip}`}</Text>
                </View>
              ) : <Text style={{ color: p.SUB, fontSize: 13.5, fontWeight: '600' }}>{t('Slide along to look back')}</Text>}
            </View>
            <View style={{ height: H }}>
              {cols.map((c, k) => {
                const h = y(c.heard[kind]), before = cols[k - 1];
                if (k === cols.length - 1 && before && c.x - before.x > c.w + 0.5) return null; // one lone slice under the plane
                // steep parts get a longer piece of line, so it never breaks into dots
                const jump = before && c.x - before.x <= c.w + 0.5 ? Math.abs(h - y(before.heard[kind])) : 0;
                // (whole pixels, or a sliver of the colour behind shows between the slices)
                const at0 = PixelRatio.roundToNearestPixel(c.x), at1 = PixelRatio.roundToNearestPixel(c.x + c.w);
                return <View key={c.x} style={{ position: 'absolute', left: at0, width: at1 - at0, bottom: 0, height: h, backgroundColor: `${ink}2E`, borderTopWidth: Math.min(h, 3 + jump), borderTopColor: ink }} />;
              })}
              {[...unheard, ...dots].map((d) => <View key={d.x} style={{ position: 'absolute', left: d.x, bottom: Math.max(0, d.b - 3), width: 3, height: 3, borderRadius: 2, backgroundColor: ink, opacity: 0.6 }} />)}
              <View style={{ position: 'absolute', left: nowX - 14, bottom: planeY - 16 }}><RoutePlane size={30} color={p.INK} turn={kind === 1 && moving ? (up > 0 ? -14 : 14) : 0} /></View>
              {picked ? (
                <>
                  <View style={{ position: 'absolute', left: picked.x + picked.w / 2 - 1, width: 2, top: 0, bottom: 0, backgroundColor: SUBJECT.ours.bg }} />
                  <View style={{ position: 'absolute', left: picked.x + picked.w / 2 - 7, bottom: y(picked.heard[kind]) - 8, width: 14, height: 14, borderRadius: 7, borderWidth: 2.5, borderColor: p.CARD, backgroundColor: SUBJECT.ours.bg }} />
                </>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
              {[t0, end].map((m) => <Text key={m} style={{ color: p.INK, fontSize: 14, fontWeight: '700' }}>{ltrClock(m)}</Text>)}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const TICKS = 43, SPAN = 250, /** the dial is as tall as the compass and the figure under it */ R = 62, ROSE = 98;
/** a figure that has just changed places with the other one: it comes in from where that one stood */
function Swapped({ from, style, children }: { /** how far below (or above) it was */ from: number; style?: object; children: React.ReactNode }) {
  const still = useReduceMotion();
  const first = useContext(Settled);
  const [x] = useState(() => new Animated.Value(first && !still ? 0 : 1));
  useEffect(() => { Animated.spring(x, { toValue: 1, damping: 17, stiffness: 190, mass: 1, useNativeDriver: true }).start(); }, [x]);
  return <Animated.View style={[style, { opacity: x.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }, { scale: x.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }] }]}>{children}</Animated.View>;
}
/** nothing moves when the page first opens, only on a swap */
const Settled = createContext(false);

/** how fast or how high, as on a dashboard. For speed: over the ground, with a longer mark for its speed through the air */
function Dial({ kind, pos, p }: { kind: 1 | 2; pos: PlaneNow; p: LivePal }) {
  const { v, moving } = useRolls((kind === 1 ? pos.altM : pos.kmh) ?? 0, pos.at);
  // (the highest an airliner flies is 43,000 ft)
  const top = kind === 1 ? 13_100 : usesMiles() ? 1046 : 1050, air = kind === 2 ? pos.said?.airKmh : undefined;
  const [n, unit] = (kind === 1 ? planeHighLive(v, moving) : planeFast(v)).replace(/[\u2066\u2069]/g, '').split(' ');
  const airTick = air ? Math.round((Math.min(1, air / top)) * (TICKS - 1)) : -1;
  const color = teal(p);
  return (
    <View style={{ width: 2 * R + 16, height: 2 * R - 1, alignItems: 'center' }}>
      {Array.from({ length: TICKS }, (_, i) => {
        const on = i / (TICKS - 1) <= v / top, mark = i === airTick;
        return (
          <View key={i} style={{ position: 'absolute', left: R + 6, top: 4, width: 4, height: 2 * R, transform: [{ rotate: `${-SPAN / 2 + (SPAN * i) / (TICKS - 1)}deg` }] }}>
            <View style={{ width: 4, height: mark ? 20 : 13, borderRadius: 2, backgroundColor: mark ? p.INK : on ? color : p.LINE }} />
          </View>
        );
      })}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 * R + 8, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: p.INK, fontSize: kind === 1 ? 24 : 34, lineHeight: 38, fontWeight: '900', letterSpacing: -0.8, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.1}>{n}</Text>
        <Text style={{ color: p.SUB, fontSize: 14, lineHeight: 17, fontWeight: '700' }} maxFontSizeMultiplier={1.1}>{unit}</Text>
      </View>
    </View>
  );
}
/** the plane always flies up the page; the letters turn round it, and the wind blows in from where it comes */
function WindRose({ track, from, p }: { track: number; from?: number; p: LivePal }) {
  const size = ROSE, turned = (deg: number, inside: React.ReactNode, key?: string) => <View key={key} style={{ position: 'absolute', left: 0, top: 0, width: size - 6, height: size - 6, alignItems: 'center', transform: [{ rotate: `${deg}deg` }] }}>{inside}</View>;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: p.LINE }}>
      {(['N', 'E', 'S', 'W'] as const).map((c, k) => (from != null && Math.abs(((k * 90 - from + 540) % 360) - 180) < 32 ? null : turned(k * 90 - track, <Text style={{ marginTop: 5, color: p.SUB, fontSize: 13, lineHeight: 16, fontWeight: '800', transform: [{ rotate: `${track - k * 90}deg` }] }} maxFontSizeMultiplier={1}>{c}</Text>, c)))}
      <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><RoutePlane size={36} color={p.INK} turn={-90} /></View>
      {from != null ? turned(from - track, <Ionicons name="arrow-down" size={25} color={p.dark ? '#74B4D8' : '#2F7FAE'} style={{ marginTop: 1 }} />) : null}
    </View>
  );
}

/** what the plane is sending, as pictures (Oliver, 30 Dec 2026: "make it more data rich and look more interactive"). A figure it
 *  does not send has no picture, never a dash or a guess */
export default function LivePanel({ pos, p, width, lands }: { pos: PlaneNow; p: LivePal; width: number; /** when it is due down, in ms */ lands: number }) {
  const said = pos.said ?? {};
  const wind = said.windFrom != null && said.windKmh != null && said.track != null ? windOnNose(said.windFrom, said.windKmh, said.track) : null;
  // the big figure is one of the two and the dial has the other: tap either and they change places (Oliver, 30 Dec 2026)
  const [want, setWant] = useState<1 | 2>(1);
  const [swapped, setSwapped] = useState(false);
  const both = !!pos.altM && !!pos.kmh, kind: 1 | 2 = both ? want : pos.altM ? 1 : 2, other: 1 | 2 = kind === 1 ? 2 : 1;
  const setKind = (k: 1 | 2) => { setSwapped(true); setWant(k); };
  const swap = () => { selectionTick(); setKind(other); };
  const box = { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, alignItems: 'center' as const, gap: 6, borderWidth: 1.5, borderColor: p.LINE, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 11 };
  const tile = (word: string, picture: React.ReactNode, line: string | null, small: string | null) => (
    <View key={word} accessible style={box}>
      <Text style={{ color: p.INK, fontSize: 15, fontWeight: '800' }}>{word}</Text>
      {picture}
      {line ? <Text style={{ color: p.INK, fontSize: 15.5, lineHeight: 19, fontWeight: '800', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{line}</Text> : null}
      {small ? <Text style={{ color: p.SUB, fontSize: 13.5, lineHeight: 17, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>{small}</Text> : null}
    </View>
  );
  const tiles = [
    both ? (
      <Pressable key="dial" accessibilityRole="button" accessibilityLabel={`${t(other === 1 ? 'Height' : 'Speed')}, ${other === 1 ? planeHigh(pos.altM as number) : planeFast(pos.kmh as number)}`} onPress={swap} style={({ pressed }) => [box, pressed && { opacity: 0.7 }]}>
        <Text style={{ color: p.INK, fontSize: 15, fontWeight: '800' }}>{t(other === 1 ? 'Height' : 'Speed')}</Text>
        <Swapped key={other} from={-70}><Dial kind={other} pos={pos} p={p} /></Swapped>
        {/* always one line, so the box keeps its size when they change places */}
        <Text style={{ color: p.SUB, fontSize: 13.5, lineHeight: 17, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>{other === 2 ? (said.airKmh ? t('{s} through the air', { s: planeFast(said.airKmh) }) : ' ') : climbing(pos) ?? ' '}</Text>
      </Pressable>
    ) : null,
    said.track != null
      ? wind != null
        ? tile(t('Wind'), <WindRose track={said.track} from={said.windFrom} p={p} />, planeFast(said.windKmh as number), Math.abs(wind) < 15 ? t('From the side') : t(wind > 0 ? 'Slowing it down by {s}' : 'Pushing it along by {s}', { s: planeFast(Math.abs(wind)) }))
        : tile(t('Flying towards'), <WindRose track={said.track} p={p} />, t(compassWords(said.track)), null)
      : null,
  ].filter(Boolean);
  return (
    <Settled.Provider value={swapped}>
    <View style={{ gap: 10 }}>
      {pos.altM || pos.kmh ? <SkyBlock pos={pos} p={p} lands={lands} width={width} kind={kind} setKind={setKind} /> : null}
      {tiles.length ? <View style={{ flexDirection: 'row', gap: 10 }}>{tiles}</View> : null}
    </View>
    </Settled.Provider>
  );
}
