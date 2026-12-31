import { Image as ExpoImage } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text as PlainText, View, type GestureResponderEvent } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { boxOf, drawMap, fitBox, onFloor, placeLabels, spotAt, type AirportMap, type Box, type Camera, type Label, type MapPaint, type Spot, type SpotKind } from '../../lib/airportMapShape';
import { withAppFont } from '../../lib/fonts';
import { selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { shade } from '../../lib/palette';
import { useReduceMotion } from '../../lib/reduceMotion';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';

/** pale versions of the subjects' colours (lib/palette.ts), for the floor plan under the labels */
const PAINT: { light: MapPaint; dark: MapPaint } = {
  light: { ground: '#DCE9EC', apron: '#E9F1F2', hall: '#FFFFFF', edge: '#B4C4C8', room: '#F0E9DC', food: '#F1D9DF', shop: '#E7DCC8', lounge: '#BFE0DF', toilets: '#CDE5F2', check: '#BFE0DF' },
  dark: { ground: '#10191C', apron: '#18252A', hall: '#36302B', edge: '#5B524A', room: '#443D37', food: '#5B2A3E', shop: '#544A40', lounge: '#12484C', toilets: '#164566', check: '#12484C' },
};
export const mapGround = (dark: boolean) => (dark ? PAINT.dark.ground : PAINT.light.ground);
/** the colour and picture of each kind: food is wine, water blue for toilets, teal for getting to the plane, plain for shops */
export const KIND_LOOK: Record<SpotKind, { icon: React.ComponentProps<typeof Ionicons>['name']; look: (dark: boolean) => { bg: string; ink: string } }> = {
  g: { icon: 'airplane', look: (d) => (d ? { bg: '#F5F2EC', ink: '#0F2B33' } : { bg: '#0F2B33', ink: '#FFFFFF' }) },
  f: { icon: 'restaurant', look: (d) => shade('food', d) },
  p: { icon: 'bag-handle', look: (d) => (d ? { bg: '#26211D', ink: '#F5F2EC' } : { bg: '#FFFFFF', ink: '#0F2B33' }) },
  l: { icon: 'cafe', look: (d) => shade('travel', d) },
  w: { icon: 'water', look: (d) => shade('water', d) },
  i: { icon: 'document-text', look: (d) => shade('travel', d) },
  s: { icon: 'shield-checkmark', look: (d) => shade('travel', d) },
  t: { icon: 'train', look: (d) => shade('travel', d) },
};
/** a name from the map is never translated: Next is a shop, not "Siguiente" */
export function Name({ style, children, lines = 1, scale = 1, fit }: { style: object; children: string; lines?: number; scale?: number; fit?: boolean }) {
  return <PlainText style={withAppFont(style)} numberOfLines={lines} maxFontSizeMultiplier={scale} adjustsFontSizeToFit={fit} minimumFontScale={fit ? 0.6 : undefined}>{children}</PlainText>;
}

export type Cover = { top: number; bottom: number; left: number; right: number };
/** where the map should go; a new `n` goes there again */
export type Trip = { n: number; to: Camera };
const NEAREST = 9; // screen points to a metre
const EDGE = Platform.OS === 'ios' ? 1.4 : 1.3; // each sharp picture is this much bigger than the box, so a small move shows no edge

type Live = { x: SharedValue<number>; y: SharedValue<number>; s: SharedValue<number> };

type Now = { map: AirportMap; w: number; h: number; floor: number | null; want: SpotKind; onPick: (s: Spot | null) => void; onMoved: () => void; go: (to: Camera, ms: number) => void; tame: (q: Camera) => Camera; measure: () => void };
/** one finger drags, two zoom round the spot between them, two quick taps go closer, one tap asks what is there */
class Hand {
  corner = { x: 0, y: 0 };
  private v: Now | null = null;
  private n = 0;
  private cam: Camera = { x: 0, y: 0, s: 1 };
  private mid = { x: 0, y: 0 };
  private far = 1;
  private moved = false;
  private downAt = 0;
  private tapAt = 0;
  private tapped = { x: 0, y: 0 };
  readonly pan;

  constructor(private readonly live: Live) {
    this.pan = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // a finger that starts on a gate and then moves is moving the map
      onMoveShouldSetPanResponderCapture: (_e, g) => g.numberActiveTouches > 1 || Math.abs(g.dx) + Math.abs(g.dy) > 7,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => this.down(e),
      onPanResponderMove: (e, g) => this.move(e, Math.abs(g.dx) + Math.abs(g.dy)),
      onPanResponderRelease: (_e, g) => this.up(g.vx, g.vy),
    });
  }
  now(v: Now) { this.v = v; }

  private where(): Camera { return { x: this.live.x.get(), y: this.live.y.get(), s: this.live.s.get() }; }
  private read(e: GestureResponderEvent) {
    const ts = e.nativeEvent.touches.length ? e.nativeEvent.touches : [e.nativeEvent];
    const p = ts.slice(0, 2).map((q) => ({ x: q.pageX - this.corner.x, y: q.pageY - this.corner.y }));
    return { n: p.length, mid: { x: p.reduce((a, q) => a + q.x, 0) / p.length, y: p.reduce((a, q) => a + q.y, 0) / p.length }, far: p.length > 1 ? Math.max(20, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) : 1 };
  }
  private take(e: GestureResponderEvent) {
    const r = this.read(e);
    this.n = r.n; this.mid = r.mid; this.far = r.far; this.cam = this.where();
  }
  private down(e: GestureResponderEvent) {
    this.v?.measure();
    cancelAnimation(this.live.x); cancelAnimation(this.live.y); cancelAnimation(this.live.s);
    this.take(e);
    this.moved = false;
    this.downAt = Date.now();
  }
  private move(e: GestureResponderEvent, gone: number) {
    const v = this.v, r = this.read(e), o = this.cam;
    if (!v) return;
    if (r.n !== this.n) { this.take(e); return; }
    if (!this.moved && r.n < 2 && gone < 7) return;
    if (!this.moved) { this.moved = true; v.onMoved(); }
    // the spot under the fingers stays under them
    const k = v.tame({ ...o, s: (o.s * r.far) / this.far }).s;
    const q = v.tame({ s: k, x: o.x + (this.mid.x - v.w / 2) / o.s - (r.mid.x - v.w / 2) / k, y: o.y + (this.mid.y - v.h / 2) / o.s - (r.mid.y - v.h / 2) / k });
    this.live.x.set(q.x); this.live.y.set(q.y); this.live.s.set(q.s);
  }
  private up(vx: number, vy: number) {
    const v = this.v, cam = this.where(), at = this.mid;
    if (!v) return;
    if (this.moved) {
      const slide = this.n < 2 && Math.hypot(vx, vy) > 0.15 ? 170 : 0;
      v.go({ s: cam.s, x: cam.x - (vx * slide) / cam.s, y: cam.y - (vy * slide) / cam.s }, slide ? 420 : 0);
      return;
    }
    const mx = cam.x + (at.x - v.w / 2) / cam.s, my = cam.y + (at.y - v.h / 2) / cam.s, t0 = Date.now();
    const twice = t0 - this.tapAt < 300 && Math.hypot(at.x - this.tapped.x, at.y - this.tapped.y) < 40;
    this.tapAt = twice ? 0 : t0;
    this.tapped = at;
    if (twice) {
      const k = Math.min(NEAREST, cam.s * 2.2);
      v.go({ s: k, x: mx - (at.x - v.w / 2) / k, y: my - (at.y - v.h / 2) / k }, 320);
      return;
    }
    if (t0 - this.downAt < 600) {
      const hit = spotAt(v.map, mx, my, v.floor, v.want, 26 / cam.s);
      if (hit) selectionTick();
      v.onPick(hit);
    }
    v.go(cam, 0);
  }
}

/**
 * An airport drawn by us. The building is one picture (made at this distance, so always sharp) that moves with your fingers; the
 * words lie over it at their own size. When you let go, the words are laid out again and a sharp picture replaces the stretched one.
 */
export function AirportMapView({ map, w, h, cover, floor, want, picked, mine, trip, dark, busy, onPick, onMoved }: {
  map: AirportMap; w: number; h: number; cover: Cover; floor: number | null; want: SpotKind; picked: Spot | null; /** your own gate */ mine: Spot | null; trip: Trip | null; dark: boolean; /** where buttons lie over the map */ busy: Box[];
  onPick: (s: Spot | null) => void; onMoved: () => void;
}) {
  const calm = useReduceMotion();
  const c = dark ? PAINT.dark : PAINT.light;
  const whole = useMemo(() => fitBox(map.box, w, h, { top: cover.top + 16, bottom: cover.bottom + 16, left: cover.left + 14, right: cover.right + 14 }), [map, w, h, cover.top, cover.bottom, cover.left, cover.right]);
  const start = trip?.to ?? whole;
  const [still, setStill] = useState<Camera>(start);
  const x = useSharedValue(start.x), y = useSharedValue(start.y), s = useSharedValue(start.s);
  const live = useMemo<Live>(() => ({ x, y, s }), [x, y, s]);
  const least = whole.s * 0.6;

  const tame = useCallback((q: Camera): Camera => {
    const k = Math.max(least, Math.min(NEAREST, q.s)), b = map.box;
    return { s: k, x: Math.max(b[0], Math.min(b[2], q.x)), y: Math.max(b[1], Math.min(b[3], q.y)) };
  }, [least, map]);
  const go = useCallback((to: Camera, ms: number) => {
    const q = tame(to), how = { duration: calm ? 0 : ms, easing: Easing.out(Easing.cubic) };
    x.set(withTiming(q.x, how)); y.set(withTiming(q.y, how)); s.set(withTiming(q.s, how));
    setStill(q);
  }, [calm, s, tame, x, y]);
  // asked to go somewhere: a terminal, a gate, a search
  const gone = useRef(trip?.n ?? 0);
  useEffect(() => {
    if (!trip || trip.n === gone.current) return;
    gone.current = trip.n;
    go(trip.to, 650);
  }, [trip, go]);

  // another kind chosen and none of them in sight: step back until the closest one is
  const kind = useRef(want);
  useEffect(() => {
    if (kind.current === want) return;
    kind.current = want;
    const l = (want === 'g' ? map.gates : map.places).filter((q) => q.k === want && (want === 'g' || onFloor(q, floor)));
    if (!l.length) return;
    const open = { l: still.x - (w / 2 - cover.left) / still.s, r: still.x + (w / 2 - cover.right) / still.s, t: still.y - (h / 2 - cover.top) / still.s, b: still.y + (h / 2 - cover.bottom) / still.s };
    if (l.some((q) => q.x > open.l && q.x < open.r && q.y > open.t && q.y < open.b)) return;
    const mx = (open.l + open.r) / 2, my = (open.t + open.b) / 2;
    const q = l.reduce((a, b) => (Math.hypot(a.x - mx, a.y - my) < Math.hypot(b.x - mx, b.y - my) ? a : b));
    const to = fitBox([Math.min(mx, q.x), Math.min(my, q.y), Math.max(mx, q.x), Math.max(my, q.y)], w, h, { top: cover.top + 60, bottom: cover.bottom + 50, left: cover.left + 70, right: cover.right + 70 });
    requestAnimationFrame(() => go({ ...to, s: Math.min(to.s, still.s) }, 600));
  }, [want, map, floor, still, w, h, cover, go]);

  // --- fingers
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const [hand] = useState(() => new Hand(live));
  const measure = useCallback(() => box.current?.measureInWindow((px, py) => { if (Number.isFinite(px)) hand.corner = { x: px, y: py }; }), [hand]);
  useEffect(() => { hand.now({ map, w, h, floor, want, onPick, onMoved, go, tame, measure }); });

  // --- pictures: the whole airport underneath, and a sharp one of where you are
  const under = useMemo(() => ({ cam: { ...whole, x: (map.box[0] + map.box[2]) / 2, y: (map.box[1] + map.box[3]) / 2 }, w: Math.round(w * 1.25), h: Math.round(h * 1.25) }), [whole, map, w, h]);
  const lw = Math.round(w * EDGE), lh = Math.round(h * EDGE);
  const sharp = useMemo(() => ({ id: `${still.x.toFixed(1)}|${still.y.toFixed(1)}|${still.s.toFixed(4)}|${floor}|${lw}|${lh}|${dark}`, cam: still, w: lw, h: lh, uri: picture(drawMap(map, still, lw, lh, floor, c)) }), [map, still, floor, lw, lh, dark, c]);
  const [shown, setShown] = useState<(typeof sharp)[]>([]);
  // the one before stays until the new one is drawn, so nothing blinks
  const stack = shown.some((q) => q.id === sharp.id) ? shown : [...shown.slice(-1), sharp];
  const ready = (q: typeof sharp) => setShown((o) => (o.length === 1 && o[0].id === q.id ? o : [q]));

  // --- words
  const spot = (q: { x: number; y: number }) => ({ x: (q.x - still.x) * still.s + w / 2, y: (q.y - still.y) * still.s + h / 2 });
  const labels = useMemo(() => {
    const at = (q: { x: number; y: number }) => ({ x: (q.x - still.x) * still.s + w / 2, y: (q.y - still.y) * still.s + h / 2 });
    // our own buttons and the map makers' line come first
    const taken: Box[] = [[cover.left, h - cover.bottom - 28, cover.left + 190, h - cover.bottom], ...busy];
    for (const q of [mine, picked]) if (q) { const p = at(q); taken.push([p.x - 58, p.y - 66, p.x + 58, p.y + 8]); }
    // the parts of the airport by name, while you see it from far away
    const parts: { name: string; x: number; y: number }[] = [];
    if (still.s < 0.55 && map.tabs.length > 1) {
      for (const tab of map.tabs) {
        const hs = map.halls.filter((q) => tab.halls.includes(q.hall));
        if (!hs.length) continue;
        const big = hs.reduce((a, b) => (size(b.box) > size(a.box) ? b : a)), b = boxOf(big.rings), m = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }, p = at(m), half = (tab.name.length * 9.6 + 24) / 2;
        const r: Box = [p.x - half, p.y - 16, p.x + half, p.y + 16];
        if ((r[0] < 3 && r[2] > 0) || (r[2] > w - 3 && r[0] < w)) continue; // never cut by the edge
        if (taken.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue;
        taken.push(r);
        parts.push({ name: tab.name, ...m });
      }
    }
    return { parts, list: placeLabels(map, still, w, h, floor, want, taken).filter((q) => q.spot.id !== mine?.id && q.spot.id !== picked?.id) };
  }, [map, still, w, h, floor, want, mine, picked, cover, busy]);
  const pick = (q: Spot) => { selectionTick(); onPick(q); };
  const off = (q: Spot) => { const p = spot(q); return p.x < -900 || p.x > w + 900 || p.y < -1200 || p.y > h + 1200; };

  return (
    <View ref={box} onLayout={measure} {...hand.pan.panHandlers} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: c.ground }}>
      <Layer live={live} cam={under.cam} w={under.w} h={under.h} boxW={w} boxH={h} uri={useMemo(() => picture(drawMap(map, under.cam, under.w, under.h, floor, c)), [map, under, floor, c])} />
      {stack.map((q) => <Layer key={q.id} live={live} cam={q.cam} w={q.w} h={q.h} boxW={w} boxH={h} uri={q.uri} onReady={() => ready(q)} />)}
      {labels.list.map((q) => <Mark key={q.spot.id} live={live} w={w} h={h} label={q} dark={dark} onPress={pick} />)}
      {labels.parts.map((q) => (
        <Pin key={q.name} live={live} at={q} w={w} h={h}>
          <View pointerEvents="none" style={{ backgroundColor: dark ? 'rgba(38,33,29,0.94)' : 'rgba(255,255,255,0.94)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 4 }}>
            <Name style={{ fontSize: 17, lineHeight: 23, fontWeight: '900', color: dark ? '#F5F2EC' : '#0F2B33' }}>{partName(q.name)}</Name>
          </View>
        </Pin>
      ))}
      {mine && !off(mine) ? <Flag live={live} at={mine} w={w} h={h} top={t('Your gate')} name={mine.name} big onPress={() => pick(mine)} /> : null}
      {picked && picked.id !== mine?.id && !off(picked) ? <Flag live={live} at={picked} w={w} h={h} top={picked.k === 'g' ? t('Gate') : null} name={picked.name} icon={picked.name ? undefined : KIND_LOOK[picked.k].icon} onPress={() => pick(picked)} /> : null}
      {/* the map makers' own condition: always on the map, never covered */}
      <View pointerEvents="none" style={{ position: 'absolute', left: cover.left + 10, bottom: cover.bottom + 6, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: dark ? 'rgba(16,25,28,0.8)' : 'rgba(255,255,255,0.8)' }}>
        <PlainText style={withAppFont({ fontSize: 11.5, fontWeight: '600', color: dark ? '#C4B9AD' : '#4A443C' })} maxFontSizeMultiplier={1.2}>© OpenStreetMap contributors</PlainText>
      </View>
    </View>
  );
}
const size = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
// Android's picture loader only reads base64; the drawing is plain letters and numbers, so btoa is enough
const picture = (svg: string) => (Platform.OS === 'android' ? `data:image/svg+xml;base64,${btoa(svg)}` : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
/** "Terminal 1" in your language; a concourse, a pier or Jewel as the signs write it */
export const partName = (n: string) => { const m = /^Terminal (\w{1,2})$/.exec(n); return m ? t('Terminal {n}', { n: m[1] }) : n; };

/** a picture of the map drawn at `cam`, carried along with the fingers */
const Layer = React.memo(function Layer({ live, cam, w, h, boxW, boxH, uri, onReady }: { live: Live; cam: Camera; w: number; h: number; boxW: number; boxH: number; uri: string; onReady?: () => void }) {
  const { x: cx, y: cy, s: cs } = cam;
  const a = useAnimatedStyle(() => { const s = live.s.get(); return { transform: [{ translateX: (cx - live.x.get()) * s }, { translateY: (cy - live.y.get()) * s }, { scale: s / cs }] }; }, [cx, cy, cs]);
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (boxW - w) / 2, top: (boxH - h) / 2, width: w, height: h }, a]}>
      <ExpoImage source={{ uri }} style={StyleSheet.absoluteFill} contentFit="fill" cachePolicy="none" transition={0} onLoad={onReady} onError={onReady} accessible={false} />
    </Animated.View>
  );
}, (a, b) => a.uri === b.uri && a.boxW === b.boxW && a.boxH === b.boxH && a.cam === b.cam);

const ROOM = 240, TALL = 90;
/** something at a place on the map, at its own size however far you zoom */
function Pin({ live, at, w, h, up, children }: { live: Live; at: { x: number; y: number }; w: number; h: number; /** stands on the place instead of lying over it */ up?: boolean; children: React.ReactNode }) {
  const { x: ax, y: ay } = at;
  const a = useAnimatedStyle(() => { const s = live.s.get(); return { transform: [{ translateX: (ax - live.x.get()) * s + w / 2 - ROOM / 2 }, { translateY: (ay - live.y.get()) * s + h / 2 - (up ? TALL : TALL / 2) }] }; }, [ax, ay, w, h, up]);
  return <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, top: 0, width: ROOM, height: TALL, alignItems: 'center', justifyContent: up ? 'flex-end' : 'center' }, a]}>{children}</Animated.View>;
}

const Mark = React.memo(function Mark({ live, w, h, label, dark, onPress }: { live: Live; w: number; h: number; label: Label; dark: boolean; onPress: (s: Spot) => void }) {
  const { spot: q, as, text } = label, k = KIND_LOOK[q.k], l = k.look(dark);
  return (
    <Pin live={live} at={q} w={w} h={h}>
      {as === 'dot' ? <View pointerEvents="none" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: q.k === 'p' && !dark ? '#8A7B66' : q.k === 'p' ? '#C4B9AD' : l.bg, borderWidth: 1, borderColor: dark ? '#36302B' : '#FFFFFF' }} /> : (
        <Pressable onPress={() => onPress(q)} hitSlop={7} accessibilityRole="button" accessibilityLabel={spotName(q)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, backgroundColor: l.bg, alignItems: 'center', justifyContent: 'center', borderRadius: as === 'sign' ? 9 : 15, height: as === 'mark' ? 28 : 26, width: as === 'mark' ? 28 : undefined, paddingHorizontal: as === 'mark' ? 0 : as === 'sign' ? 7 : 10, boxShadow: '0 1px 3px rgba(0,0,0,0.22)' })}>
          {as === 'mark' ? (q.k === 'w' ? <Name style={{ fontSize: 11.5, fontWeight: '900', color: l.ink }}>WC</Name> : <Ionicons name={k.icon} size={16} color={l.ink} />) : <Name style={{ fontSize: as === 'sign' ? 15 : 14, fontWeight: '800', color: l.ink }}>{text}</Name>}
        </Pressable>
      )}
    </Pin>
  );
});

/** the orange flag: your gate, or what you tapped */
function Flag({ live, at, w, h, top, name, icon, big, onPress }: { live: Live; at: Spot; w: number; h: number; top: string | null; name: string; icon?: React.ComponentProps<typeof Ionicons>['name']; big?: boolean; onPress: () => void }) {
  return (
    <Pin live={live} at={at} w={w} h={h} up>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[top, name || spotName(at)].filter(Boolean).join(' ')} style={{ alignItems: 'center', maxWidth: ROOM }}>
        <View style={{ backgroundColor: '#E8501A', borderRadius: 17, paddingHorizontal: 14, paddingTop: 5, paddingBottom: 6, alignItems: 'center', boxShadow: '0 3px 10px rgba(0,0,0,0.3)' }}>
          {top ? <Text style={{ color: '#FFFFFF', fontSize: 13, lineHeight: 16, fontWeight: '700' }} maxFontSizeMultiplier={1}>{top}</Text> : null}
          {icon ? <Ionicons name={icon} size={20} color="#FFFFFF" /> : <Name style={{ color: '#FFFFFF', fontSize: big ? 26 : at.k === 'g' ? 21 : 16, lineHeight: big ? 29 : at.k === 'g' ? 25 : 21, fontWeight: '900' }}>{name}</Name>}
        </View>
        <View style={{ width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#E8501A' }} />
      </Pressable>
    </Pin>
  );
}

/** what a thing is called when it has no name of its own */
export const kindName = (k: SpotKind): string => (k === 'g' ? t('Gate') : k === 'f' ? t('Food and drink') : k === 'p' ? t('Shop') : k === 'l' ? t('Lounge') : k === 'w' ? t('Toilets') : k === 'i' ? t('Passport control') : k === 's' ? t('Security') : t('Trains'));
export const spotName = (q: Spot): string => (q.k === 'g' ? `${t('Gate')} ${q.name}` : q.name || kindName(q.k));
