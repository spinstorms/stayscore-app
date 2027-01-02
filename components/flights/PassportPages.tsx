import React, { useEffect, useMemo, useState } from 'react';
import { Image as RNImage, Platform, Pressable, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { airportByCode } from '../../lib/airports';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { compassLayout, HUB, LABEL, wordsWidth } from '../../lib/compassLayout';
import type { Ring } from '../../lib/countryAt';
import { countryPhoto, countryPhotoOnline } from '../../lib/countryPhotos';
import { fmtNum } from '../../lib/format';
import { lightImpact, selectionTick } from '../../lib/haptics';
import { getLanguage, t } from '../../lib/i18n';
import { airportTown } from '../../lib/legSlots';
import { PAGE, SUBJECT } from '../../lib/palette';
import { arcPicture, dotsPicture, globePicture, globeSide, loopGap, starPicture, THREAD, threadMarks, threadPicture } from '../../lib/passportArt';
import type { Book, BookExtra } from '../../lib/passportBook';
import { bearing, printRows, type Best, type Extras, type Measure, type YearRow } from '../../lib/passportPages';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { Ionicons, RoutePlane } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { BrandPlate } from '../BrandPlate';
import { ScorePlate } from '../GapChip';
import { GrowFill, PressableBounce, useCardOpening } from '../Motion';
import { Image } from '../SafeImage';

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const NAVY = '#14224A', GOLD = '#E2BE78', INK = '#1D1A16', SOFT = '#6A5F51', PAPER = '#F8F1E2', NUMBER = '#C2410C', ORANGE = '#E8501A', BROWN = '#9C7B42', RULE = 'rgba(120,90,40,0.22)';
const INK_NAVY: [number, number, number, number] = [20, 34, 74, 255], INK_ORANGE: [number, number, number, number] = [232, 80, 26, 255], INK_BROWN: [number, number, number, number] = [156, 123, 66, 255];

export interface ExtraCtx {
  W: number; H: number; /** one point of the drawing, which is 350 wide or 520 tall */ u: number;
  year: number | 'all'; book: Book; extras: Extras; byId: Map<string, Hotel>;
  /** this page lies open now: it plays its entrance each time it does */
  live: boolean;
  rings: () => Ring[];
  /** the airports you can choose as home, most used first */
  airports: { code: string; n: number }[]; setHome: (code: string) => void;
  openHotel: (id: string) => void; openFlight: (key: string) => void;
}

/** the size at which these words fit in the room there is, on one line or two */
function fit(words: string, room: number, size: number, min: number, rows = 1): number {
  const space = rows > 1 ? room * rows * 0.84 : room;
  return Math.max(min, Math.min(size, (size * space) / Math.max(1, wordsWidth(words, size))));
}
/** one line, or two when it would become too small to read */
const rowsFor = (words: string, room: number, size: number) => (wordsWidth(words, size) > room * 1.12 ? 2 : 1);

/** a piece of the page that floats into place when the page lies open */
function Piece({ live, style, children }: { live: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { card } = useCardOpening(live, false, true);
  return <Animated.View pointerEvents="box-none" style={[style, card]}>{children}</Animated.View>;
}

/** a picture drawn after the page has turned, so the turn itself stays smooth */
function useDrawn<T>(draw: () => T, deps: React.DependencyList): T | null {
  const [pic, setPic] = useState<T | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setPic(draw()), 40);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return pic;
}
let globeMemo: { side: number; uri: string } | null = null;
const globeOf = (rings: Ring[], side: number) => (globeMemo?.side === side ? globeMemo : (globeMemo = { side, uri: globePicture(rings, side, 560) })).uri;
let starMemo: string | null = null;
const star = () => (starMemo ??= starPicture(480));
const DOTS = 64;
let dotsMemo: string | null = null;
const dots = () => (dotsMemo ??= dotsPicture(DOTS, 21, 9, INK_BROWN));

function Title({ x, children }: { x: ExtraCtx; children: string }) {
  const { u, W } = x;
  const words = t(children), wide = W / u - 32;
  return <Text allowFontScaling={false} accessibilityRole="header" numberOfLines={1} style={{ position: 'absolute', left: 16 * u, top: 18 * u, color: INK, fontSize: fit(words, wide, 25, 17) * u, lineHeight: 30 * u, fontWeight: '900', letterSpacing: -0.6 }}>{words}</Text>;
}
function Warm({ x, children, aside = 0 }: { x: ExtraCtx; children: string | null; /** room kept for a button beside it */ aside?: number }) {
  const { u, W } = x;
  if (!children) return null;
  return <Text allowFontScaling={false} numberOfLines={1} style={{ position: 'absolute', left: 16 * u, right: (16 + aside) * u, bottom: 15 * u, color: SOFT, fontSize: fit(children, W / u - 32 - aside, 14.5, 11) * u, lineHeight: 19 * u, fontWeight: '700' }}>{children}</Text>;
}
/** one big number with what it counts beside it */
function Count({ x, value, words, sub, bottom }: { x: ExtraCtx; value: string; words: string; sub?: string; bottom: number }) {
  const { u, W } = x;
  const size = value.length <= 3 ? 80 : value.length === 4 ? 66 : 52;
  const room = W / u - 32 - wordsWidth(value, size) * 0.92 - 14;
  const rows = Math.min(2, rowsFor(words, room, 19));
  return (
    <View style={{ position: 'absolute', left: 16 * u, right: 16 * u, bottom: bottom * u, minHeight: 76 * u, flexDirection: 'row', alignItems: 'center', gap: 14 * u }}>
      <Text allowFontScaling={false} numberOfLines={1} style={{ color: NUMBER, fontSize: size * u, lineHeight: size * 1.06 * u, fontWeight: '900', letterSpacing: -size * 0.045 * u }}>{value}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text allowFontScaling={false} numberOfLines={rows} style={{ color: INK, fontSize: fit(words, room, 19, 13, rows) * u, lineHeight: 23 * u, fontWeight: '800', letterSpacing: -0.2 }}>{words}</Text>
        {sub ? <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: fit(sub, room, 14, 11) * u, lineHeight: 18 * u, fontWeight: '700', marginTop: 3 * u }}>{sub}</Text> : null}
      </View>
    </View>
  );
}

// ---------- 1 laps of the world ----------

function LapsPage({ x }: { x: ExtraCtx }) {
  const { u, W, H, live, rings, extras, year, airports } = x;
  const laps = extras.laps!;
  const w = W / u, h = H / u;
  const r = Math.min((w - 40) / 2 / 1.2, (h - 196) / 2 / 1.04), cx = w / 2, cy = (56 + (h - 130)) / 2 + 2;
  const gap = loopGap(laps.turns) * r, line = Math.min(3.6, gap * 0.42);
  // every loop has its number while there is room, then every second, fifth or tenth
  const every = [1, 2, 5, 10].find((n) => gap * n >= 25) ?? 10;
  const side = globeSide(airportByCode(extras.home?.code ?? airports[0]?.code)?.lng ?? null);
  const pw = r * (THREAD + 0.04) * 2, ph = r * (THREAD + 0.02) * 2;
  const pic = useDrawn(() => { const k = 680 / pw; return { globe: globeOf(rings(), side), thread: threadPicture(laps.turns, 680, Math.round(ph * k), r * k, line * k) }; }, [laps.turns, side, Math.round(r), Math.round(line * 10)]);
  const { marks, plane } = useMemo(() => threadMarks(laps.turns, every), [laps.turns, every]);
  const free = marks.filter((m) => Math.hypot(m.x - plane.x, m.y - plane.y) * r > 26);
  const words = laps.n === 1 ? t('time round the world') : t('times round the world');
  const miles = year === 'all' ? t('{n} miles', { n: fmtNum(laps.miles) }) : t('{n} miles in {year}', { n: fmtNum(laps.miles), year });
  return (
    <>
      <Title x={x}>Laps of the world</Title>
      <React.Fragment key={live ? 'on' : 'off'}>
        <Piece live={live && !!pic} style={{ ...FILL, direction: 'ltr' }}>
          <View accessible accessibilityRole="image" accessibilityLabel={`${fmtNum(laps.n)} ${words}`} style={{ position: 'absolute', left: (cx - r) * u, top: (cy - r) * u, width: 2 * r * u, height: 2 * r * u, borderRadius: r * u, overflow: 'hidden', backgroundColor: '#17265A', experimental_backgroundImage: 'radial-gradient(circle at 36% 30%, #2C4183 0%, #17265A 55%, #0B1430 100%)' } as never}>
            {pic ? <RNImage source={{ uri: pic.globe }} style={FILL} fadeDuration={0} /> : null}
            <View style={{ ...FILL, borderRadius: r * u, borderWidth: 1.6 * u, borderColor: GOLD }} />
          </View>
          {pic ? <RNImage source={{ uri: pic.thread }} style={{ position: 'absolute', left: (cx - pw / 2) * u, top: (cy - ph / 2) * u, width: pw * u, height: ph * u }} fadeDuration={0} /> : null}
          {free.map((m) => (
            <View key={m.k} style={{ position: 'absolute', left: (cx + m.x * r - 11.5) * u, top: (cy + m.y * r - 11.5) * u, width: 23 * u, height: 23 * u, borderRadius: 12 * u, borderWidth: 2 * u, borderColor: ORANGE, backgroundColor: PAPER, alignItems: 'center', justifyContent: 'center' }}>
              <Text allowFontScaling={false} style={{ color: INK, fontSize: (m.k > 9 ? 12 : 14) * u, lineHeight: 17 * u, fontWeight: '900' }}>{m.k}</Text>
            </View>
          ))}
          {[[40, PAPER], [31, ORANGE]].map(([s, c]) => <View key={String(s)} style={{ position: 'absolute', left: (cx + plane.x * r - Number(s) / 2) * u, top: (cy + plane.y * r - Number(s) / 2) * u }}><RoutePlane size={Number(s) * u} color={String(c)} turn={plane.turn} /></View>)}
        </Piece>
        <Piece live={live && !!pic} style={FILL}><Count x={x} value={fmtNum(laps.n)} words={words} sub={miles} bottom={46} /></Piece>
      </React.Fragment>
      <Warm x={x}>{laps.back && laps.n >= 1 ? t('And you still found your way home.') : null}</Warm>
    </>
  );
}

// ---------- 2 this year and last ----------

const UNIT: Record<Measure, [string, string]> = { flights: ['flight', 'flights'], countries: ['country', 'countries'], nights: ['night in a hotel', 'nights in hotels'], hotels: ['hotel', 'hotels'], miles: ['miles', 'miles'] };
const unit = (r: YearRow) => t(UNIT[r.key][r.now === 1 ? 0 : 1]);

/** this year's line over last year's dotted one, to the same scale */
function TwoLines({ x, row, top, i }: { x: ExtraCtx; row: YearRow; top: number; i: number }) {
  const { u, W } = x;
  const long = W / u - 34, most = Math.max(row.now, row.before, 1);
  const now = 8 + ((long - 24) * row.now) / most, was = 8 + ((long - 24) * row.before) / most;
  return (
    <View style={{ position: 'absolute', left: 16 * u, top: top * u, width: (long + 2) * u, height: 34 * u, direction: 'ltr' }}>
      <GrowFill i={i * 2} style={{ position: 'absolute', left: 3 * u, top: 6.5 * u, width: now * u, height: 5 * u, borderRadius: 3 * u, backgroundColor: NAVY }} />
      <View style={{ position: 'absolute', left: (now - 4) * u, top: -2 * u }}><RoutePlane size={22 * u} color={NAVY} /></View>
      <View style={{ position: 'absolute', left: 3 * u, top: 24.5 * u, width: Math.max(0, was - 1) * u, height: 3 * u, overflow: 'hidden' }}>
        <RNImage source={{ uri: dots() }} style={{ width: DOTS * 7 * u, height: 3 * u }} fadeDuration={0} />
      </View>
      <View style={{ position: 'absolute', left: (was + 1) * u, top: 20.3 * u, width: 11.4 * u, height: 11.4 * u, borderRadius: 6 * u, borderWidth: 2.4 * u, borderColor: BROWN, backgroundColor: PAPER }} />
    </View>
  );
}

function YearsPage({ x }: { x: ExtraCtx }) {
  const { u, W, H, live } = x;
  const { rows, year, over, line } = x.extras.years!;
  const [first, ...rest] = rows;
  const w = W / u, h = H / u;
  const big = fmtNum(first.now), size = big.length < 3 ? 90 : big.length === 3 ? 74 : 58;
  const beside = w - 32 - wordsWidth(big, size) * 0.92 - 14;
  const step = Math.min(150, (h - 202 - 66) / rest.length);
  const apart = (r: YearRow) => Math.abs(r.now - r.before);
  const long = first.now === first.before ? t('Same as last year') : first.now > first.before ? t('{n} more than last year', { n: fmtNum(apart(first)) }) : over ? t('{n} fewer than last year', { n: fmtNum(apart(first)) }) : t('{n} fewer so far', { n: fmtNum(apart(first)) });
  const short = (r: YearRow) => (r.now === r.before ? t('the same') : r.now > r.before ? t('{n} more', { n: fmtNum(apart(r)) }) : over ? t('{n} fewer', { n: fmtNum(apart(r)) }) : t('{n} fewer so far', { n: fmtNum(apart(r)) }));
  const key = (label: number, old: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * u }}>
      <View style={{ width: 22 * u, height: 5 * u, justifyContent: 'center', overflow: 'hidden' }}>
        {old ? <RNImage source={{ uri: dots() }} style={{ width: DOTS * 7 * u, height: 3 * u }} fadeDuration={0} /> : <View style={{ height: 5 * u, borderRadius: 3 * u, backgroundColor: NAVY }} />}
      </View>
      <Text allowFontScaling={false} style={{ color: INK, fontSize: 15 * u, lineHeight: 19 * u, fontWeight: '700' }}>{label}</Text>
    </View>
  );
  const rowsLong = Math.min(2, rowsFor(long, beside, 16));
  return (
    <>
      <Title x={x}>This year and last</Title>
      <React.Fragment key={live ? 'on' : 'off'}>
        <Piece live={live} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 190 * u }}>
          <View style={{ position: 'absolute', left: 16 * u, right: 16 * u, top: 56 * u, height: 92 * u, flexDirection: 'row', alignItems: 'center', gap: 14 * u }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ color: NUMBER, fontSize: size * u, lineHeight: size * 1.06 * u, fontWeight: '900', letterSpacing: -size * 0.045 * u }}>{big}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: INK, fontSize: fit(unit(first), beside, 23, 14) * u, lineHeight: 27 * u, fontWeight: '800', letterSpacing: -0.3 }}>{unit(first)}</Text>
              <Text allowFontScaling={false} numberOfLines={rowsLong} style={{ color: SOFT, fontSize: fit(long, beside, rowsLong > 1 ? 14.5 : 16, 11.5, rowsLong) * u, lineHeight: (rowsLong > 1 ? 17 : 21) * u, fontWeight: '700' }}>{long}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 * u, marginTop: 4 * u }}>{key(year, false)}{key(year - 1, true)}</View>
            </View>
          </View>
          {live ? <TwoLines x={x} row={first} top={152} i={0} /> : null}
        </Piece>
        {rest.map((r, i) => {
          const n = fmtNum(r.now), side = short(r), name = unit(r);
          const room = w - 32 - wordsWidth(n, 27) * 0.95 - wordsWidth(side, 14) - 14;
          return (
            <Piece key={r.key} live={live} style={{ position: 'absolute', left: 0, right: 0, top: (202 + i * step) * u, height: 78 * u }}>
              <View accessible accessibilityLabel={`${n} ${name}, ${side}`} style={{ position: 'absolute', left: 16 * u, right: 16 * u, top: 0, borderTopWidth: 1, borderTopColor: RULE, paddingTop: 8 * u, flexDirection: 'row', alignItems: 'baseline', gap: 6 * u }}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: NUMBER, fontSize: 27 * u, lineHeight: 31 * u, fontWeight: '900', letterSpacing: -0.8 }}>{n}</Text>
                <Text allowFontScaling={false} numberOfLines={1} style={{ flex: 1, minWidth: 0, color: INK, fontSize: fit(name, room, 16, 11.5) * u, lineHeight: 21 * u, fontWeight: '800' }}>{name}</Text>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: 14 * u, lineHeight: 18 * u, fontWeight: '700' }}>{side}</Text>
              </View>
              {live ? <TwoLines x={x} row={r} top={42} i={i + 1} /> : null}
            </Piece>
          );
        })}
      </React.Fragment>
      <Warm x={x}>{line ? t(line) : null}</Warm>
    </>
  );
}

// ---------- 3 your home airport ----------

const COUNTED = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

function HomePage({ x }: { x: ExtraCtx }) {
  const { u, W, H, live, airports, setHome } = x;
  const home = x.extras.home!;
  const [asking, setAsking] = useState(false);
  const w = W / u, h = H / u;
  const r = Math.min((w - 42) / 2, (h - 212) / 2), cx = w / 2, cy = (59 + (h - 126)) / 2;
  const town = t(airportTown(home.code));
  const { spokes, left } = useMemo(() => {
    const from = airportByCode(home.code);
    const routes = from ? home.routes.flatMap((v) => { const a = airportByCode(v.code); return a ? [{ ...v, name: t(airportTown(v.code)), deg: bearing(from, a) }] : []; }) : [];
    return compassLayout(routes, { w, cx, cy, r });
  }, [home, w, cx, cy, r]);
  const most = Math.max(3, ...spokes.map((s) => s.n));
  const ways = home.routes.length;
  const warm = ways === 1 ? t('One way out, one way home.') : t('{n} ways out, one way home.', { n: getLanguage() === 'en' ? (COUNTED[ways] ?? ways) : ways });
  const swap = airports.length > 1;
  const swapW = swap ? wordsWidth(t('Change'), 15) + 28 : 0;
  const ring = (rad: number, width: number) => <View style={{ position: 'absolute', left: (cx - rad) * u, top: (cy - rad) * u, width: 2 * rad * u, height: 2 * rad * u, borderRadius: rad * u, borderWidth: width * u, borderColor: NAVY }} />;
  const starR = (122 * r) / 154;
  return (
    <>
      <Title x={x}>Your home airport</Title>
      <React.Fragment key={live ? 'on' : 'off'}>
        <Piece live={live} style={{ ...FILL, direction: 'ltr' }}>
          {ring(r + 1, 2.2)}
          {ring(r - 4.6, 0.8)}
          {Array.from({ length: 72 }, (_, i) => {
            const long = i % 9 === 0 ? 17 : i % 3 === 0 ? 13 : 9, thick = i % 3 === 0 ? 1.5 : 0.8;
            return <View key={i} style={{ position: 'absolute', left: (cx - thick / 2) * u, top: (cy - r) * u, width: thick * u, height: 2 * r * u, transform: [{ rotate: `${i * 5}deg` }] }}><View style={{ marginTop: 5 * u, height: (long - 5) * u, backgroundColor: NAVY }} /></View>;
          })}
          <RNImage source={{ uri: star() }} style={{ position: 'absolute', left: (cx - starR) * u, top: (cy - starR) * u, width: 2 * starR * u, height: 2 * starR * u }} fadeDuration={0} />
          {(['N', 'E', 'S', 'W'] as const).map((l, i) => {
            const a = (i * Math.PI) / 2;
            return (
              <View key={l} style={{ position: 'absolute', left: (cx + Math.sin(a) * (r + 1) - 13) * u, top: (cy - Math.cos(a) * (r + 1) - 13) * u, width: 26 * u, height: 26 * u, borderRadius: 13 * u, borderWidth: 1.6 * u, borderColor: NAVY, backgroundColor: PAPER, alignItems: 'center', justifyContent: 'center' }}>
                <Text allowFontScaling={false} style={{ color: NAVY, fontSize: 15 * u, lineHeight: 18 * u, fontWeight: '900' }}>{l}</Text>
              </View>
            );
          })}
          {spokes.map((s, i) => {
            const long = Math.hypot(s.x - cx, s.y - cy), thick = 2.3 + (3.7 * (s.n - 1)) / (most - 1);
            return (
              <View key={s.code} style={{ position: 'absolute', left: cx * u, top: (cy - thick / 2) * u, width: long * u, height: thick * u, transformOrigin: 'left center', transform: [{ rotate: `${s.drawn - 90}deg` }] }}>
                {live ? <GrowFill i={i} style={{ flex: 1, borderRadius: 3 * u, backgroundColor: ORANGE }} /> : null}
              </View>
            );
          })}
          {spokes.map((s) => (
            <React.Fragment key={s.code}>
              <View style={{ position: 'absolute', left: (s.x - 6.5) * u, top: (s.y - 6.5) * u, width: 13 * u, height: 13 * u, borderRadius: 7 * u, backgroundColor: NAVY, borderWidth: 2 * u, borderColor: '#FFFFFF' }} />
              <View style={{ position: 'absolute', left: (s.label.x - (s.label.x > s.x ? 0 : s.label.x + s.label.w < s.x ? 24 : 12)) * u, top: s.label.y * u, width: (s.label.w + 24) * u, height: s.label.h * u, alignItems: s.label.x > s.x ? 'flex-start' : s.label.x + s.label.w < s.x ? 'flex-end' : 'center', justifyContent: 'center' }}>
                <Text allowFontScaling={false} numberOfLines={1} style={{ color: INK, fontSize: LABEL * u, lineHeight: 18 * u, fontWeight: '800', textShadowColor: PAPER, textShadowRadius: 4 * u, textShadowOffset: { width: 0, height: 0 } }}>{s.name}{s.n > 1 ? <Text allowFontScaling={false} style={{ color: NUMBER, fontWeight: '900' }}>{` ×${s.n}`}</Text> : null}</Text>
              </View>
            </React.Fragment>
          ))}
          <View style={{ position: 'absolute', left: (cx - HUB) * u, top: (cy - HUB) * u, width: 2 * HUB * u, height: 2 * HUB * u, borderRadius: HUB * u, borderWidth: 2 * u, borderColor: GOLD, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' }}>
            <Text allowFontScaling={false} style={{ color: GOLD, fontSize: 14 * u, lineHeight: 18 * u, fontWeight: '900' }}>{home.code}</Text>
          </View>
        </Piece>
        <Piece live={live} style={FILL}>
          <Count x={x} value={fmtNum(home.takeOffs)} words={t('take-offs from {town}', { town })} sub={left ? (left === 1 ? t('and 1 more place') : t('and {n} more places', { n: left })) : undefined} bottom={38} />
        </Piece>
      </React.Fragment>
      <Warm x={x} aside={swapW}>{warm}</Warm>
      {/* at the foot: in full screen the top right corner has the button that leaves it */}
      {swap ? (
        <Pressable onPress={() => { lightImpact(); setAsking(true); }} accessibilityRole="button" accessibilityLabel={t('Choose another home airport')} hitSlop={10} style={({ pressed }) => ({ position: 'absolute', right: 5 * u, bottom: 7.5 * u, height: 34 * u, borderRadius: 17 * u, paddingHorizontal: 11 * u, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Text allowFontScaling={false} style={{ color: NUMBER, fontSize: 15 * u, lineHeight: 19 * u, fontWeight: '800' }}>{t('Change')}</Text>
        </Pressable>
      ) : null}
      {asking && live ? (
        <View style={{ ...FILL, backgroundColor: PAPER, paddingHorizontal: 16 * u, paddingTop: 18 * u }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * u, marginBottom: 10 * u }}>
            <Pressable onPress={() => setAsking(false)} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={{ width: 36 * u, height: 36 * u, borderRadius: 18 * u, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={20 * u} color={INK} /></Pressable>
            <Text allowFontScaling={false} numberOfLines={2} style={{ flex: 1, color: INK, fontSize: fit(t('Which airport is home?'), w - 86, 25, 16) * u, lineHeight: 30 * u, fontWeight: '900', letterSpacing: -0.5 }}>{t('Which airport is home?')}</Text>
          </View>
          {airports.slice(0, 8).map((a) => {
            const on = a.code === home.code;
            const name = t(airportByCode(a.code)?.name ?? a.code);
            return (
              <PressableBounce key={a.code} scaleTo={0.98} onPress={() => { selectionTick(); setHome(a.code); setAsking(false); }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={name} style={{ height: 46 * u, marginBottom: 6 * u, borderRadius: 14 * u, paddingHorizontal: 12 * u, flexDirection: 'row', alignItems: 'center', gap: 10 * u, backgroundColor: on ? NAVY : '#FFFFFF' }}>
                <Text allowFontScaling={false} style={{ width: 42 * u, color: on ? GOLD : NAVY, fontSize: 16 * u, fontWeight: '900' }}>{a.code}</Text>
                <Text allowFontScaling={false} numberOfLines={1} style={{ flex: 1, color: on ? '#FFFFFF' : INK, fontSize: fit(name, w - 170, 15.5, 11) * u, fontWeight: '800' }}>{name}</Text>
                {on ? <Ionicons name="checkmark" size={20 * u} color={GOLD} /> : null}
              </PressableBounce>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

// ---------- 4 longest and shortest ----------

/** words on the left and a number on the right; long words take a second line, never three dots */
function Facts({ x, left, top, words, side, rows, onPress }: { x: ExtraCtx; left: number; top: number; words: string; side: string; rows: number; onPress: () => void }) {
  const { u, W } = x;
  const room = W / u - left - 16 - wordsWidth(side, 14) - 12;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${words}, ${side}`} hitSlop={{ top: 6, bottom: 6 }} style={({ pressed }) => ({ position: 'absolute', left: left * u, right: 16 * u, top: top * u, minHeight: (rows > 1 ? 36 : 20) * u, flexDirection: 'row', alignItems: 'center', gap: 12 * u, opacity: pressed ? 0.6 : 1 })}>
      <Text allowFontScaling={false} numberOfLines={rows} style={{ flex: 1, minWidth: 0, color: INK, fontSize: fit(words, room, rows > 1 ? 14 : 15, rows > 1 ? 10.5 : 12, rows) * u, lineHeight: (rows > 1 ? 17.5 : 20) * u, fontWeight: '800' }}>{words}</Text>
      <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: 14 * u, lineHeight: 18 * u, fontWeight: '700' }}>{side}</Text>
    </Pressable>
  );
}
const factRows = (x: ExtraCtx, left: number, words: string, side: string) => rowsFor(words, x.W / x.u - left - 16 - wordsWidth(side, 14) - 12, 15);

/** a hotel's photo with a fine line between the nights: as long as the stay was */
function NightStrip({ x, h, nights, width, height, left, top, plate }: { x: ExtraCtx; h: Hotel; nights: number; width: number; height: number; left: number; top: number; plate: boolean }) {
  const { u } = x;
  return (
    <Pressable onPress={() => x.openHotel(h.id)} accessibilityRole="button" accessibilityLabel={h.name} style={{ position: 'absolute', left: left * u, top: top * u, width: width * u, height: height * u, borderRadius: 9 * u, overflow: 'hidden', backgroundColor: '#D8CCB6' }}>
      <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />
      {width / nights > 5 ? Array.from({ length: nights - 1 }, (_, i) => <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: `${((i + 1) * 100) / nights}%`, width: 1.5 * u, backgroundColor: 'rgba(255,255,255,0.75)' }} />) : null}
      {plate ? <BrandPlate brand={h.brand} hotelId={h.id} height={13 * u} maxWidth={84 * u} style={{ position: 'absolute', top: 7 * u, left: 7 * u }} /> : null}
    </Pressable>
  );
}

function FlightEnds({ x, bottom }: { x: ExtraCtx; /** where it has to end, or null beside the stays */ bottom: number | null }) {
  const { u, W, live } = x;
  const { long, short, times } = x.extras.ends!.flights!;
  const m = flightEndsSize(x, bottom);
  const line = m.w - 8;
  const pic = useDrawn(() => ({ long: arcPicture(Math.round(line * 2), Math.round(m.arc * 2), 6.8, INK_NAVY), short: arcPicture(Math.round(Math.max(9, m.sw) * 3), Math.round(m.sh * 3), 10.2, INK_ORANGE) }), [Math.round(line), Math.round(m.arc), Math.round(m.sw)]);
  const k = Math.min(1.5, m.arc / 98), cx = W / u / 2;
  const dot = (left: number) => <View style={{ position: 'absolute', left: left * u, top: (m.base - 7) * u, width: 14 * u, height: 14 * u, borderRadius: 7 * u, backgroundColor: NAVY, borderWidth: 2 * u, borderColor: '#FFFFFF' }} />;
  return (
    <Piece live={live && !!pic} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: (m.end + 2) * u }}>
      <View style={{ ...FILL, direction: 'ltr' }} pointerEvents="none">
        {pic ? <RNImage source={{ uri: pic.long }} style={{ position: 'absolute', left: 20 * u, top: (m.base - m.arc) * u, width: line * u, height: m.arc * u }} fadeDuration={0} /> : null}
        <View style={{ position: 'absolute', left: (cx - 24) * u, top: (m.base - m.arc - 10) * u, width: 48 * u, height: 24 * u, backgroundColor: PAPER }} />
        <View style={{ position: 'absolute', left: (cx - 18) * u, top: (m.base - m.arc - 16) * u }}><RoutePlane size={36 * u} color={NAVY} /></View>
        {dot(17)}
        {dot(W / u - 31)}
        {pic ? <RNImage source={{ uri: pic.short }} style={{ position: 'absolute', left: 16 * u, top: m.arc2 * u, width: Math.max(9, m.sw) * u, height: m.sh * u }} fadeDuration={0} /> : null}
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: (m.base - 74 * k) * u, alignItems: 'center' }}>
        <Text allowFontScaling={false} style={{ color: NUMBER, fontSize: 58 * k * u, lineHeight: 58 * k * u, fontWeight: '900', letterSpacing: -2.4 * k * u }}>{fmtNum(times)}</Text>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: INK, fontSize: fit(t('times as far'), m.w * 0.52, 17, 11) * u, lineHeight: 20 * u, fontWeight: '800' }}>{t('times as far')}</Text>
      </View>
      <Facts x={x} left={16} top={m.row1} words={routeName(long)} side={t('{n} miles', { n: fmtNum(long.miles) })} rows={m.rows1} onPress={() => x.openFlight(long.key)} />
      <Facts x={x} left={m.left2} top={m.row2} words={routeName(short)} side={t('{n} miles', { n: fmtNum(short.miles) })} rows={m.rows2} onPress={() => x.openFlight(short.key)} />
    </Piece>
  );
}
const routeName = (f: { from: string; to: string }) => t('{a} to {b}', { a: t(airportTown(f.from)), b: t(airportTown(f.to)) });
function flightEndsSize(x: ExtraCtx, bottom: number | null) {
  const { long, short } = x.extras.ends!.flights!;
  const w = x.W / x.u - 32, more = x.H / x.u - 520;
  const sw = ((w - 8) * short.miles) / long.miles;
  // a very short hop stands in front of its name; a longer one has a line of its own
  const inline = sw <= 60;
  const left2 = inline ? 16 + Math.max(9, sw) + 10 : 16;
  const miles = (f: { miles: number }) => t('{n} miles', { n: fmtNum(f.miles) });
  const rows1 = factRows(x, 16, routeName(long), miles(long)), rows2 = factRows(x, left2, routeName(short), miles(short));
  const under = 14 + (rows1 > 1 ? 38 : 22) + 9 + (inline ? 0 : 18) + (rows2 > 1 ? 38 : 22);
  const arc = bottom == null ? 98 + more * 0.3 : Math.min(w * 0.62, bottom - 84 - under - 10);
  const top = bottom == null ? 80 : 84 + Math.max(0, (bottom - 84 - under - 10 - arc) / 2);
  const base = top + 16 + arc, row1 = base + 14;
  const next = row1 + (rows1 > 1 ? 38 : 22) + 9;
  const sh = inline ? Math.max(8, Math.min(16, sw * 0.5)) : 15;
  const row2 = inline ? next : next + 18;
  return { w, arc, base, row1, rows1, row2, rows2, sw, sh, left2, arc2: inline ? next + (rows2 > 1 ? 18 : 10) - sh / 2 : next - 3, end: row2 + (rows2 > 1 ? 38 : 22) };
}

function StayEnds({ x, top, bottom }: { x: ExtraCtx; top: number; bottom: number }) {
  const { u, W, live } = x;
  const { long, short } = x.extras.ends!.stays!;
  const a = x.byId.get(long.id)!, b = x.byId.get(short.id)!;
  const w = W / u - 32, nights = (n: number) => (n === 1 ? t('1 night') : t('{n} nights', { n: fmtNum(n) }));
  const rowsA = factRows(x, 16, a.name, nights(long.nights)), rowA = rowsA > 1 ? 38 : 22;
  const sw = Math.max(34, (w * short.nights) / long.nights), beside = w - sw - 11;
  const aside = beside >= 120, rowsB = factRows(x, 16, b.name, nights(short.nights)), rowB = aside ? 0 : (rowsB > 1 ? 38 : 22) + 5;
  const room = bottom - top - rowA - rowB - 5 - 9;
  const h1 = room * 0.525, h2 = room - h1, y2 = top + h1 + 5 + rowA + 9;
  const side = nights(short.nights), oneLine = wordsWidth(b.name, 15) + wordsWidth(side, 14) + 10 <= beside;
  const nameRows = Math.min(3, Math.ceil(wordsWidth(b.name, 14) / (beside * 0.84)));
  return (
    <>
      <Piece live={live} style={{ position: 'absolute', left: 0, right: 0, top: top * u, height: (h1 + 5 + rowA) * u }}>
        <NightStrip x={x} h={a} nights={long.nights} width={w} height={h1} left={16} top={0} plate />
        <Facts x={x} left={16} top={h1 + 5} words={a.name} side={nights(long.nights)} rows={rowsA} onPress={() => x.openHotel(a.id)} />
      </Piece>
      <Piece live={live} style={{ position: 'absolute', left: 0, right: 0, top: y2 * u, height: (h2 + rowB) * u }}>
        <NightStrip x={x} h={b} nights={short.nights} width={sw} height={h2} left={16} top={0} plate={!aside} />
        {aside ? (
          <Pressable onPress={() => x.openHotel(b.id)} accessibilityRole="button" accessibilityLabel={`${b.name}, ${side}`} style={{ position: 'absolute', left: (16 + sw + 11) * u, right: 16 * u, top: 0, height: h2 * u, justifyContent: 'center' }}>
            {nameRows < 3 || h2 > 90 ? <BrandPlate bare onLight brand={b.brand} hotelId={b.id} height={Math.min(24, h2 * 0.3) * u} maxWidth={Math.min(110, beside) * u} style={{ marginBottom: 3 * u }} /> : null}
            <View style={{ flexDirection: oneLine ? 'row' : 'column', alignItems: oneLine ? 'baseline' : 'flex-start', justifyContent: 'space-between' }}>
              <Text allowFontScaling={false} numberOfLines={oneLine ? 1 : nameRows} style={{ color: INK, fontSize: (oneLine ? 15 : fit(b.name, beside, 14, 10.5, nameRows)) * u, lineHeight: (oneLine ? 20 : 17) * u, fontWeight: '800' }}>{b.name}</Text>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: 14 * u, lineHeight: 18 * u, fontWeight: '700' }}>{side}</Text>
            </View>
          </Pressable>
        ) : <Facts x={x} left={16} top={h2 + 5} words={b.name} side={side} rows={rowsB} onPress={() => x.openHotel(b.id)} />}
      </Piece>
    </>
  );
}

function EndsPage({ x }: { x: ExtraCtx }) {
  const { u, H, live } = x;
  const { flights, stays } = x.extras.ends!;
  const foot = H / u - 45;
  const end = flights && stays ? flightEndsSize(x, null).end : 0;
  const far = (flights?.times ?? 1) >= 4 || (stays ? stays.long.nights / stays.short.nights >= 4 : false);
  return (
    <>
      <Title x={x}>Longest and shortest</Title>
      <React.Fragment key={live ? 'on' : 'off'}>
        {flights ? <FlightEnds x={x} bottom={stays ? null : foot} /> : null}
        {flights && stays ? <View style={{ position: 'absolute', left: 16 * u, right: 16 * u, top: (end + 7) * u, height: 1, backgroundColor: RULE }} /> : null}
        {stays ? <StayEnds x={x} top={flights ? end + 17 : 64} bottom={foot} /> : null}
      </React.Fragment>
      <Warm x={x}>{far ? t('Same scale, very different days.') : null}</Warm>
    </>
  );
}

// ---------- 5 your best hotels ----------

function BestPrint({ x, v, left, top, width, height, tilt, big }: { x: ExtraCtx; v: Best; left: number; top: number; width: number; height: number; tilt: number; big: boolean }) {
  const { u } = x;
  const h = x.byId.get(v.id)!;
  const nights = !v.nights ? '' : v.nights === 1 ? t('1 night') : t('{n} nights', { n: fmtNum(v.nights) });
  const town = (h.location || '').split(',')[0].trim();
  const room = width - 14, size = big ? 15.5 : 13;
  const beside = big && !!nights && wordsWidth(h.name, size) + wordsWidth(nights, 13.5) + 12 <= room;
  const rows = rowsFor(h.name, room, size);
  const sub = beside ? '' : [town && !h.name.includes(town) ? town : big ? '' : town, nights].filter(Boolean).join(', ');
  // under a name of two lines the photo is too low for the logo and the score in one corner each on the left
  const low = height - 16 - rows * 19 - (sub ? 16 : 0) < 112;
  return (
    <Pressable onPress={() => x.openHotel(v.id)} accessibilityRole="button" accessibilityLabel={[h.name, `${v.score}%`, town, nights].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ position: 'absolute', left: left * u, top: top * u, width: width * u, height: height * u, backgroundColor: '#FFFFFF', borderRadius: 5 * u, padding: 6 * u, transform: [{ rotate: `${tilt}deg` }, { scale: pressed ? 0.98 : 1 }], shadowColor: '#3A2A10', shadowOpacity: 0.24, shadowRadius: 7 * u, shadowOffset: { width: 0, height: 3 * u }, elevation: 4 })}>
      <View style={{ flex: 1, borderRadius: 3 * u, overflow: 'hidden', backgroundColor: '#D8CCB6' }}>
        <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />
        <BrandPlate brand={h.brand} hotelId={h.id} height={(big ? 18 : 14) * u} maxWidth={(big ? 96 : rows > 1 ? 54 : 66) * u} style={{ position: 'absolute', top: (big ? 8 : 5) * u, left: (big ? 8 : 5) * u }} />
        <View style={{ position: 'absolute', bottom: (big ? 8 : 5) * u, ...(big && !low ? { left: 8 * u } : { right: (big ? 8 : 5) * u }) }}><ScorePlate value={v.score} size={(big ? 40 : 21) * u} logoFor={h} /></View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 * u }}>
        <Text allowFontScaling={false} numberOfLines={rows} style={{ flex: 1, color: INK, fontSize: fit(h.name, room, rows > 1 ? size - 0.5 : size, 9.5, rows) * u, lineHeight: (big ? 19 : 15.5) * u, fontWeight: '800', letterSpacing: -0.2 }}>{h.name}</Text>
        {beside ? <Text allowFontScaling={false} style={{ color: SOFT, fontSize: 13.5 * u, lineHeight: 18 * u, fontWeight: '600' }}>{nights}</Text> : null}
      </View>
      {sub ? <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: fit(sub, room, 13, 10) * u, lineHeight: 16 * u, fontWeight: '600' }}>{sub}</Text> : null}
    </Pressable>
  );
}

function BestPage({ x }: { x: ExtraCtx }) {
  const { u, W, H, live, year } = x;
  const list = x.extras.best!;
  const w = W / u, h = H / u, pad = 14, gap = 12, top = 77;
  const plan = printRows(list.length);
  const each = plan.map((n, i) => (n === 2 ? 0.3 : i ? 0.34 : 0.4)), all = each.reduce((a, b) => a + b, 0), room = h - top - pad - gap * (plan.length - 1);
  const tilts = [-0.6, 1.1, -0.9, -0.9, 0.9];
  const good = list.every((v) => v.score >= 90);
  const order = year === 'all' ? t('Best first.') : t('{year}, best first.', { year });
  const both = `${order} ${t('You have good taste in beds.')}`;
  const sub = good && wordsWidth(both, 11.5) <= w - 32 ? both : order;
  const before = (a: number[], i: number) => a.slice(0, i).reduce((m, v) => m + v, 0);
  return (
    <>
      <Title x={x}>Your best hotels</Title>
      <Text allowFontScaling={false} numberOfLines={1} style={{ position: 'absolute', left: 16 * u, right: 16 * u, top: 49 * u, color: SOFT, fontSize: fit(sub, w - 32, 14, 10.5) * u, lineHeight: 18 * u, fontWeight: '700' }}>{sub}</Text>
      <React.Fragment key={live ? 'on' : 'off'}>
        {plan.map((n, i) => {
          const height = (room * each[i]) / all, width = (w - 2 * pad - gap * (n - 1)) / n, from = before(plan, i), here = top + gap * i + (room * before(each, i)) / all;
          return (
            <Piece key={i} live={live} style={{ position: 'absolute', left: 0, right: 0, top: here * u, height: height * u }}>
              {list.slice(from, from + n).map((v, k) => <BestPrint key={v.id} x={x} v={v} big={n === 1} left={pad + k * (width + gap)} top={0} width={width} height={height} tilt={tilts[(from + k) % 5]} />)}
            </Piece>
          );
        })}
      </React.Fragment>
    </>
  );
}

export function ExtraPage({ kind, x }: { kind: BookExtra; x: ExtraCtx }) {
  if (!x.extras[kind]) return null;
  switch (kind) {
    case 'laps': return <LapsPage x={x} />;
    case 'years': return <YearsPage x={x} />;
    case 'home': return <HomePage x={x} />;
    case 'ends': return <EndsPage x={x} />;
    default: return <BestPage x={x} />;
  }
}

// ---------- 6 the January invitation ----------

function SnapShot({ of, left, top, tilt, a }: { of: Hotel | string; left: number; top: number; tilt: number; a: number }) {
  const [noFile, setNoFile] = useState(false);
  const photo = typeof of === 'string' ? (noFile ? countryPhotoOnline(of) : countryPhoto(of)) : resolveHotelPhotoSource(of.id, of.thumbnail);
  return (
    <View style={{ position: 'absolute', left: left * a, top: top * a, width: 178 * a, height: 134 * a, padding: 6 * a, borderRadius: 5 * a, backgroundColor: '#FFFFFF', transform: [{ rotate: `${tilt}deg` }], shadowColor: '#3A2A10', shadowOpacity: 0.24, shadowRadius: 9 * a, shadowOffset: { width: 0, height: 3 * a }, elevation: 4 }}>
      <View style={{ flex: 1, borderRadius: 3 * a, overflow: 'hidden', backgroundColor: '#D8CCB6' }}><Image source={photo ?? undefined} onError={() => setNoFile(true)} style={FILL} contentFit="cover" cachePolicy="memory-disk" /></View>
    </View>
  );
}

/** "Your 2026 passport is ready": the closed book on two of the year's photos, and one button */
export function InvitePage({ year, line, photos, paper, cover, isDark, onOpen, onClose }: { year: number; line: string; /** a hotel, or a country's landmark */ photos: (Hotel | string)[]; paper: string; cover: (w: number, h: number) => React.ReactNode; isDark: boolean; onOpen: () => void; onClose: () => void }) {
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const p = PAGE[isDark ? 'dark' : 'light'];
  const top = Math.max(insets.top, 12), foot = Math.max(insets.bottom, 12) + 12;
  const W = win.width - insets.left - insets.right, H = win.height - top - foot;
  const beside = H < 620 && W > H;
  const scale = Math.min(win.fontScale, 1.3);
  const words = 82 + 82 * scale + 58 + 24;
  const artW = beside ? W * 0.5 : W, artH = beside ? H - 8 : H - 52 - words;
  // the drawing is 390 by 462
  const a = Math.max(0.35, Math.min(1.6, artW / 390, artH / 462));
  const sheet = (x: number, y: number, tilt: number) => <View style={{ position: 'absolute', left: x * a, top: y * a, width: 238 * a, height: 367 * a, borderRadius: 11 * a, overflow: 'hidden', backgroundColor: PAPER, transform: [{ rotate: `${tilt}deg` }], borderWidth: 1, borderColor: 'rgba(58,42,16,0.14)' }}><RNImage source={{ uri: paper }} style={FILL} resizeMode="cover" fadeDuration={0} /></View>;
  const art = (
    <Piece live style={{ width: 390 * a, height: 462 * a, direction: 'ltr' }}>
      {photos[0] ? <SnapShot of={photos[0]} left={34} top={10} tilt={-9} a={a} /> : null}
      {photos[1] ? <SnapShot of={photos[1]} left={184} top={6} tilt={8} a={a} /> : null}
      {sheet(89, 86, 7)}
      {sheet(82, 84, 2.5)}
      <View style={{ position: 'absolute', left: 76 * a, top: 83 * a, width: 238 * a, height: 367 * a, transform: [{ rotate: '-3deg' }], borderRadius: 13 * a, backgroundColor: NAVY, shadowColor: '#14224A', shadowOpacity: 0.38, shadowRadius: 22 * a, shadowOffset: { width: 0, height: 14 * a }, elevation: 12 }}>
        <View style={{ flex: 1, borderTopLeftRadius: 5 * a, borderBottomLeftRadius: 5 * a, borderTopRightRadius: 13 * a, borderBottomRightRadius: 13 * a, overflow: 'hidden' }}>{cover(238 * a, 367 * a)}</View>
      </View>
    </Piece>
  );
  const text = (
    <View style={{ width: '100%', maxWidth: 460, paddingHorizontal: 20, alignItems: 'center' }}>
      <Piece live style={{ alignItems: 'center' }}>
        <Text accessibilityRole="header" numberOfLines={3} maxFontSizeMultiplier={1.3} style={{ color: p.ink, fontSize: 33, lineHeight: 38, fontWeight: '900', letterSpacing: -0.9, textAlign: 'center', maxWidth: 330 }}>{t('Your {year} passport is ready', { year })}</Text>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ color: p.soft, fontSize: 17, lineHeight: 23, fontWeight: '600', textAlign: 'center', marginTop: 10 }}>{line}</Text>
      </Piece>
      <Piece live style={{ alignSelf: 'stretch', marginTop: 24 }}>
        <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); onOpen(); }} accessibilityRole="button" style={{ minHeight: 58, borderRadius: 29, backgroundColor: SUBJECT.ours.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 10 }}>
          <Text maxFontSizeMultiplier={1.3} style={{ color: '#FFFFFF', fontSize: 19, fontWeight: '800', textAlign: 'center' }}>{t('Open it')}</Text>
        </PressableBounce>
      </Piece>
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: p.page, paddingTop: top, paddingBottom: foot, paddingLeft: insets.left, paddingRight: insets.right }}>
      <View style={{ flex: 1, flexDirection: beside ? 'row' : 'column', alignItems: 'center', justifyContent: beside ? 'center' : 'space-evenly', paddingTop: beside ? 0 : 40 }}>
        {beside ? <View style={{ width: '50%', alignItems: 'center' }}>{art}</View> : art}
        {beside ? <View style={{ width: '50%', alignItems: 'center' }}>{text}</View> : text}
      </View>
      <PressableBounce scaleTo={0.9} onPress={() => { lightImpact(); onClose(); }} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={8} wrapStyle={{ position: 'absolute', ...(beside ? { right: insets.right + 16 } : { left: insets.left + 16 }), top: top + (Platform.OS === 'android' ? 4 : 0) }} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: p.box, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={23} color={p.ink} />
      </PressableBounce>
    </View>
  );
}
