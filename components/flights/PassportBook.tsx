import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { fmtNum } from '../../lib/format';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image as RNImage, PanResponder, Platform, Pressable, ScrollView, StatusBar as RNStatusBar, Text as RawText, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from '../../lib/safeArea';
import ViewShot from 'react-native-view-shot';
import { airportByCode, airportCountry, airportTimeZone, zoneOffsetMinutes } from '../../lib/airports';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { decodeRings, makeCountryAt } from '../../lib/countryAt';
import { countryPhoto, countryPhotoOnline } from '../../lib/countryPhotos';
import { COUNTRY_SHAPES } from '../../lib/countryShapes';
import { calendarDaysUntil, inTime } from '../../lib/countdown';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { lightImpact, selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { countryPicture, countryWindow, placeAt, wavesPicture, WHOLE, WORLD_RATIO, worldPicture, type MapPicture, type WorldWindow } from '../../lib/mapPicture';
import { bookPages, bookYears, buildBook, type Book, type BookCountry, type BookFlight, type BookMode, type BookPage, type BookStay, type Stamp } from '../../lib/passportBook';
import { usePassportHome } from '../../lib/passportHome';
import { readyYear } from '../../lib/passportInvite';
import { airportsLeft, bestHotels, busiestMonth, endsOf, extraPages, homeAirport, lapsOf, recordRows, twoYears, type Extras } from '../../lib/passportPages';
import { usePastPlaces } from '../../lib/pastPlaces';
import { useReduceMotion } from '../../lib/reduceMotion';
import { countryName, flagEmoji, isoForCountry } from '../../lib/regionFlags';
import { computeStayOdds } from '../../lib/scoring';
import { shareImageFile } from '../../lib/shareImage';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { useThemeColors } from '../../lib/theme';
import { useOverlayStatusBar } from '../../lib/useScreenStatusBar';
import { useStays } from '../../lib/useStays';
import { AirlineBadge } from '../AirlineBadge';
import { BrandPlate } from '../BrandPlate';
import { flightMiles, type FlightItem } from '../FlightsScreen';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';
import { ExtraPage, InvitePage } from './PassportPages';

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const KEY = require('../../assets/images/splash-icon.png');
const GOLD = '#E2BE78', NAVY = '#14224A', INK = '#1D1A16', SOFT = '#6A5F51', PAPER = '#F8F1E2';
const dayText = (d: string, year = true) => { const [y, m, n] = d.split('-').map(Number); return `${n} ${t(MONTHS[m - 1])}${year ? ` ${y}` : ''}`; };
const lines = (list: string[]) => list.filter(Boolean).join(' · ');
const count = (n: number, one: string, many: string) => (n === 1 ? t(one) : t(many, { n: fmtNum(n) }));
const seed = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

let ringMemo: ReturnType<typeof decodeRings> | null = null;
const rings = () => (ringMemo ??= decodeRings(COUNTRY_SHAPES));
let paperMemo: string | null = null;
const paperLines = () => (paperMemo ??= wavesPicture(360, 580, [150, 112, 60, 30]));

function Flag({ iso, size }: { iso: string; size: number }) {
  return FLAG_IMAGES[iso] ? (
    <RNImage source={{ uri: FLAG_IMAGES[iso] }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: 'rgba(0,0,0,0.15)' }} />
  ) : (
    <Text allowFontScaling={false} style={{ fontSize: size * 0.8 }}>{flagEmoji(iso)}</Text>
  );
}

/** the landmark photo, from the phone or else the website */
function Landmark({ iso }: { iso: string }) {
  const [noFile, setNoFile] = useState(false);
  return <Image source={noFile ? countryPhotoOnline(iso) : countryPhoto(iso)} onError={() => setNoFile(true)} style={FILL} contentFit="cover" cachePolicy="memory-disk" />;
}

/** an ink stamp, a little crooked, each its own shape and colour but always the same one for the same trip */
function InkStamp({ s, iso, size, hotel, onPress }: { s: Stamp; iso: string; size: number; hotel?: Hotel; onPress?: () => void }) {
  const h = seed(s.key);
  const ink = ['#1F4396', '#A82A2E', '#1B6E4C', '#5C2F87', '#0F6B7A'][h % 5];
  const shape = (h >> 3) % 3;
  const top = s.kind === 'transit' ? t('Transit') : s.kind === 'stay' ? t('Checked in') : t('Arrived');
  const big = s.code ?? (s.kind === 'stay' ? count(s.nights ?? 0, '1 night', '{n} nights') : iso);
  const small = s.flight ?? (hotel ? hotel.location : t(countryName(iso)));
  const u = size / 104;
  const word = (v: string, px: number, extra: object = {}) => <RawText allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: ink, fontSize: px * u, lineHeight: px * u * 1.22, fontWeight: '800', textAlign: 'center', ...extra }}>{v}</RawText>;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={lines([top, big, dayText(s.day), small])}
      style={{ width: size, height: shape === 1 ? size * 0.74 : size, transform: [{ rotate: `${((h >> 5) % 23) - 11}deg` }], opacity: 0.86, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[FILL, { borderWidth: 2.4 * u, borderColor: ink, borderRadius: shape === 0 ? size / 2 : shape === 1 ? 9 * u : 26 * u }]} />
      <View style={{ position: 'absolute', top: 4.5 * u, left: 4.5 * u, right: 4.5 * u, bottom: 4.5 * u, borderWidth: u, borderColor: ink, borderRadius: shape === 0 ? size / 2 : shape === 1 ? 6 * u : 22 * u }} />
      <View style={{ width: size * 0.74, alignItems: 'center' }}>
        {word(top.toLocaleUpperCase(), 10.5, { letterSpacing: 0.6 })}
        {word(big, 21, { fontFamily: MONO, fontWeight: '900' })}
        {word(dayText(s.day).toLocaleUpperCase(), 11.5)}
        {word(small, 10.5, { fontWeight: '700' })}
      </View>
    </Pressable>
  );
}

function Pin({ x, y, u, colour }: { x: number; y: number; u: number; colour: string }) {
  const d = 13 * u;
  return <View style={{ position: 'absolute', left: x - d / 2, top: y - d / 2, width: d, height: d, borderRadius: d, backgroundColor: colour, borderWidth: 2.2 * u, borderColor: '#FFFFFF' }} />;
}

/** a hotel as a print stuck on the page */
function Print({ h, stay, w, height, u, onPress }: { h: Hotel; stay: BookCountry['hotels'][number]; w: number; height: number; u: number; onPress: () => void }) {
  const tilt = ((seed(h.id) % 9) - 4) * 0.45;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${h.name}, ${dayText(stay.from)}`} style={({ pressed }) => ({ width: w, height, backgroundColor: '#FFFFFF', borderRadius: 5 * u, padding: 6 * u, transform: [{ rotate: `${tilt}deg` }, { scale: pressed ? 0.97 : 1 }], shadowColor: '#3A2A10', shadowOpacity: 0.22, shadowRadius: 6 * u, shadowOffset: { width: 0, height: 3 * u }, elevation: 4 })}>
      <View style={{ flex: 1, borderRadius: 3 * u, overflow: 'hidden', backgroundColor: '#D8CCB6' }}>
        <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />
        <BrandPlate brand={h.brand} hotelId={h.id} height={11 * u} maxWidth={60 * u} style={{ position: 'absolute', top: 5 * u, left: 5 * u }} />
      </View>
      <Text allowFontScaling={false} numberOfLines={w > 200 * u ? 1 : 2} style={{ color: INK, fontSize: 13 * u, lineHeight: 15.5 * u, fontWeight: '800', marginTop: 5 * u }}>{h.name}</Text>
      <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: 12 * u, lineHeight: 15 * u, fontWeight: '600' }}>{stay.times > 1 ? t('{n} stays', { n: stay.times }) : dayText(stay.from)}</Text>
    </Pressable>
  );
}

type Ctx = { W: number; H: number; u: number; book: Book; year: number | 'all'; mode: BookMode; byId: Map<string, Hotel>; next: { iso: string; at: number } | null; now: number; home: string | null; openHotel: (id: string) => void; openFlight: (key: string) => void; go: (iso: string) => void; extras: Extras; airports: { code: string; n: number }[]; setHome: (code: string) => void };

function Paper({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: PAPER, overflow: 'hidden' }}>
      <RNImage source={{ uri: paperLines() }} style={FILL} resizeMode="cover" fadeDuration={0} />
      {children}
    </View>
  );
}

function Cover({ x, back, shut }: { x: Pick<Ctx, 'u' | 'W' | 'H' | 'year'>; back?: boolean; /** on the January invitation: the year larger, and nothing to tap */ shut?: boolean }) {
  const { u, W, H } = x;
  const map = useMemo(() => worldPicture(rings(), [], 520, [226, 190, 120, 255], [226, 190, 120, 255]), []);
  const w = W * 0.72;
  return (
    <View style={{ flex: 1, backgroundColor: NAVY, experimental_backgroundImage: 'linear-gradient(135deg, #22356F 0%, #14224A 45%, #0B1430 100%)' } as never}>
      <View style={{ position: 'absolute', top: 12 * u, left: 12 * u, right: 12 * u, bottom: 12 * u, borderWidth: 1.5 * u, borderColor: 'rgba(226,190,120,0.55)', borderRadius: 14 * u }} />
      {back ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><RNImage source={KEY} style={{ width: 74 * u, height: 74 * u, tintColor: GOLD }} resizeMode="contain" /></View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: Math.min(46 * u, H * 0.08), paddingHorizontal: 26 * u }}>
          <RawText allowFontScaling={false} style={{ color: GOLD, fontSize: 23 * u, fontWeight: '900', letterSpacing: 0.4 }}>StayOdds</RawText>
          <View style={{ alignItems: 'center' }}>
            <RNImage source={{ uri: map.uri }} style={{ width: w, height: w * WORLD_RATIO }} fadeDuration={0} />
            <RNImage source={KEY} style={{ width: 60 * u, height: 60 * u, marginTop: 14 * u, tintColor: GOLD }} resizeMode="contain" />
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: GOLD, fontSize: 33 * u, fontWeight: '900', letterSpacing: 5 * u }}>{t('Passport').toLocaleUpperCase()}</Text>
            <Text allowFontScaling={false} style={{ color: GOLD, fontSize: (shut ? 30 : 20) * u, fontWeight: shut ? '800' : '700', marginTop: 3 * u }}>{x.year === 'all' ? t('Lifetime') : x.year}</Text>
            {shut ? null : <Text allowFontScaling={false} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14.5 * u, fontWeight: '600', marginTop: 12 * u }}>{t('Tap to open')}</Text>}
          </View>
        </View>
      )}
    </View>
  );
}

const LAND: [number, number, number, number] = [186, 164, 122, 150], BEEN: [number, number, number, number] = [232, 80, 26, 255];
let whereMemo: ReturnType<typeof makeCountryAt> | null = null;
const countryUnder = (p: { lat: number; lng: number }) => (whereMemo ??= makeCountryAt(COUNTRY_SHAPES))(p.lat, p.lng);
type Dot = { lat: number; lng: number; iso: string; hotel?: Hotel };

/** the world with your countries lit up: tap one and the map flies in to it (Oliver, 27 Dec 2026), tap again for its page */
function WorldMap({ x, w, list, dots }: { x: Ctx; w: number; list: string; dots: Dot[] }) {
  const { u } = x;
  const h = w * WORLD_RATIO;
  const still = useReduceMotion();
  const been = useMemo(() => (list ? list.split(',') : []), [list]);
  const map = useMemo(() => worldPicture(rings(), been, 720, LAND, BEEN), [been]);
  const [zoom] = useState(() => new Animated.Value(0));
  const [on, setOn] = useState<{ iso: string; win: WorldWindow } | null>(null);
  const near = useMemo(() => (on ? worldPicture(rings(), been, 720, LAND, BEEN, on.win) : null), [on, been]);
  const fly = (to: number, then?: () => void) => Animated.timing(zoom, { toValue: to, duration: still ? 0 : 620, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => then?.());
  const show = (iso: string) => { selectionTick(); zoom.setValue(0); setOn({ iso, win: countryWindow(rings(), iso, dots.filter((d) => d.iso === iso)) }); fly(1); };
  const out = () => { lightImpact(); fly(0, () => setOn(null)); };
  const tap = (px: number, py: number) => {
    const win = on?.win ?? WHOLE;
    // just outside a border counts as well: a fingertip is wide and Spain is small here
    const spots = [[0, 0], ...[7, 13].flatMap((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)]))];
    let under: string | null = null;
    for (const [dx, dy] of spots) { const c = countryUnder(placeAt(win, (px + dx) / w, (py + dy) / h)); if (c && been.includes(c)) { under = c; break; } }
    const at = on ? near : map;
    // Singapore, the Maldives: too small to hit, so the nearest place within a fingertip counts
    const close = dots.map((d) => { const q = at!.at(d); return { iso: d.iso, far: Math.hypot(q.x * w - px, q.y * h - py) }; }).sort((a, b) => a.far - b.far)[0];
    const iso = close && close.far < 16 ? close.iso : under ? under : close && close.far < 30 ? close.iso : null;
    if (iso && iso === on?.iso) x.go(iso);
    else if (iso) show(iso);
    else if (on) out();
  };
  const s = on?.win.s ?? 1;
  const cx = on ? on.win.x + s / 2 : 0.5, cy = on ? on.win.y + s / 2 : 0.5;
  const small = 3 * u;
  return (
    <Pressable onPress={(e) => tap(e.nativeEvent.locationX, e.nativeEvent.locationY)} accessibilityRole="button" accessibilityLabel={on ? t(countryName(on.iso)) : t('Tap a country to zoom in')} style={{ width: w, height: h, marginTop: 8 * u, borderRadius: 14 * u, overflow: 'hidden' }}>
      <Animated.View pointerEvents="none" style={[FILL, { transform: [{ translateX: zoom.interpolate({ inputRange: [0, 1], outputRange: [0, ((0.5 - cx) * w) / s] }) }, { translateY: zoom.interpolate({ inputRange: [0, 1], outputRange: [0, ((0.5 - cy) * h) / s] }) }, { scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1, 1 / s] }) }], opacity: on ? zoom.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 1, 0] }) : 1 }]}>
        <RNImage source={{ uri: map.uri }} style={FILL} fadeDuration={0} />
        <Animated.View style={[FILL, { opacity: zoom.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
          {dots.map((d, i) => { const a = map.at(d); return <View key={i} style={{ position: 'absolute', left: a.x * w - small, top: a.y * h - small, width: small * 2, height: small * 2, borderRadius: small, backgroundColor: NAVY, borderWidth: u, borderColor: '#FFFFFF' }} />; })}
        </Animated.View>
      </Animated.View>
      {on && near ? (
        <Animated.View pointerEvents="box-none" style={[FILL, { opacity: zoom.interpolate({ inputRange: [0.7, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
          <View pointerEvents="none" style={FILL}><RNImage source={{ uri: near.uri }} style={FILL} fadeDuration={0} /></View>
          {dots.map((d, i) => {
            const a = near.at(d);
            if (a.x < 0 || a.x > 1 || a.y < 0 || a.y > 1) return null;
            const size = 12 * u;
            return <Pressable key={i} disabled={!d.hotel} onPress={() => x.openHotel(d.hotel!.id)} hitSlop={9} accessibilityRole="button" accessibilityLabel={d.hotel?.name} pointerEvents={d.hotel ? 'auto' : 'none'} style={{ position: 'absolute', left: a.x * w - size / 2, top: a.y * h - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: NAVY, borderWidth: 2 * u, borderColor: '#FFFFFF' }} />;
          })}
          <Pressable onPress={() => x.go(on.iso)} accessibilityRole="button" accessibilityLabel={`${t(countryName(on.iso))}, ${t('Open')}`} style={({ pressed }) => ({ position: 'absolute', left: 7 * u, bottom: 7 * u, maxWidth: w - 14 * u, flexDirection: 'row', alignItems: 'center', gap: 7 * u, backgroundColor: NAVY, borderRadius: 20 * u, padding: 5 * u, paddingRight: 11 * u, opacity: pressed ? 0.8 : 1 })}>
            <Flag iso={on.iso} size={25 * u} />
            <Text allowFontScaling={false} numberOfLines={1} style={{ flexShrink: 1, color: '#FFFFFF', fontSize: 15.5 * u, fontWeight: '900' }}>{t(countryName(on.iso))}</Text>
            <Ionicons name="chevron-forward" size={15 * u} color={GOLD} />
          </Pressable>
          <Pressable onPress={out} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Show the whole world')} style={{ position: 'absolute', right: 7 * u, top: 7 * u, width: 32 * u, height: 32 * u, borderRadius: 16 * u, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="earth" size={18 * u} color="#FFFFFF" />
          </Pressable>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

function World({ x }: { x: Ctx }) {
  const { u, W, H, book, mode } = x;
  const w = W - 28 * u;
  const been = book.countries.map((c) => c.iso);
  const list = been.join();
  const dots = useMemo<Dot[]>(() => book.countries.flatMap((c) => {
    const hotels = mode === 'flights' ? [] : c.hotels.map((h) => x.byId.get(h.id)).filter((h): h is Hotel => !!h && Number.isFinite(Number(h.lat)) && !!Number(h.lat));
    if (hotels.length) return hotels.map((h) => ({ lat: Number(h.lat), lng: Number(h.lng), iso: c.iso, hotel: h }));
    const a = airportByCode(c.airports[0]);
    return a ? [{ lat: a.lat, lng: a.lng, iso: c.iso }] : [];
  }), [book, mode, x.byId]);
  const nums: [string, string][] = ([
    [String(book.been), book.been === 1 ? t('Country') : t('Countries')],
    mode !== 'flights' && book.hotels ? [String(book.hotels), book.hotels === 1 ? t('Hotel') : t('Hotels')] : null,
    mode !== 'flights' && book.nights ? [String(book.nights), book.nights === 1 ? t('Night') : t('Nights')] : null,
    mode !== 'hotels' && book.flights ? [String(book.flights), book.flights === 1 ? t('Flight') : t('Flights')] : null,
    mode !== 'hotels' && book.miles ? [fmtNum(book.miles), t('Miles flown')] : null,
    mode !== 'hotels' && book.airports ? [String(book.airports), t('Airports')] : null,
  ] as ([string, string] | null)[]).filter((v): v is [string, string] => !!v);
  const cols = nums.length === 4 ? 2 : Math.min(3, nums.length);
  // the flags as big as the page has room for
  const roomFor = (px: number) => Math.max(1, Math.floor((H - 107 * u - w * WORLD_RATIO - Math.ceil(nums.length / cols) * 58 * u) / (px + 8 * u))) * Math.floor((w + 8 * u) / (px + 8 * u));
  const f = ([56, 48, 40].find((v) => roomFor(v * u) >= been.length) ?? 34) * u;
  const room = roomFor(f);
  const shown = been.length > room ? been.slice(0, room - 1) : been;
  return (
    <Paper>
      <View style={{ padding: 14 * u, paddingTop: 20 * u, flex: 1 }}>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: INK, fontSize: 25 * u, fontWeight: '900', letterSpacing: -0.6 }}>{x.year === 'all' ? t('Everywhere you have been') : t('Your {year}', { year: x.year })}</Text>
        <WorldMap key={list} x={x} w={w} list={list} dots={dots} />
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: SOFT, fontSize: 13.5 * u, lineHeight: 18 * u, fontWeight: '700', marginTop: 5 * u }}>{t('Tap a country to zoom in')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 * u }}>
          {nums.map(([v, l]) => (
            <View key={l} style={{ width: `${100 / cols}%`, height: 58 * u, paddingRight: 6 * u }}>
              <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: '#C2410C', fontSize: 28 * u, lineHeight: 33 * u, fontWeight: '900', letterSpacing: -0.8 }}>{v}</Text>
              <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: SOFT, fontSize: 13.5 * u, fontWeight: '700' }}>{l}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 * u, marginTop: 6 * u }}>
          {shown.map((iso) => (
            <Pressable key={iso} onPress={() => x.go(iso)} accessibilityRole="button" accessibilityLabel={t(countryName(iso))} hitSlop={4} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}><Flag iso={iso} size={f} /></Pressable>
          ))}
          {been.length > shown.length ? <View style={{ height: f, justifyContent: 'center', paddingHorizontal: 4 * u }}><RawText allowFontScaling={false} style={{ color: SOFT, fontSize: 16 * u, fontWeight: '800' }}>+{been.length - shown.length}</RawText></View> : null}
        </View>
      </View>
    </Paper>
  );
}

function Row({ u, tall, label, title, sub, left, onPress }: { u: number; /** how much room a row has */ tall: number; label: string; title: string; sub?: string; left: React.ReactNode; onPress?: () => void }) {
  const pic = Math.min(tall - 24 * u, 112 * u);
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : 'text'} style={{ height: tall, flexDirection: 'row', alignItems: 'center', gap: 15 * u, borderBottomWidth: 1, borderBottomColor: 'rgba(120,90,40,0.18)' }}>
      <View style={{ width: 118 * u, height: pic, borderRadius: 14 * u, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text allowFontScaling={false} numberOfLines={2} style={{ color: '#C2410C', fontSize: 15 * u, lineHeight: 19 * u, fontWeight: '800' }}>{label}</Text>
        <Text allowFontScaling={false} numberOfLines={3} style={{ color: INK, fontSize: 20 * u, lineHeight: 24 * u, fontWeight: '900', letterSpacing: -0.3 }}>{title}</Text>
        {sub ? <Text allowFontScaling={false} numberOfLines={1} style={{ color: SOFT, fontSize: 15 * u, lineHeight: 20 * u, fontWeight: '700' }}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/** a leaf off a calendar: the month, and how many flights */
function Leaf({ u, month, n }: { u: number; month: string; n: number }) {
  return (
    <View style={{ width: 84 * u, height: 84 * u, borderRadius: 14 * u, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(120,90,40,0.25)' }}>
      <View style={{ height: 30 * u, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }}>
        <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 16 * u, fontWeight: '900' }}>{month}</Text>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 * u }}>
        <Text allowFontScaling={false} style={{ color: NAVY, fontSize: 32 * u, lineHeight: 38 * u, fontWeight: '900' }}>{fmtNum(n)}</Text>
        <Ionicons name="airplane" size={16 * u} color={NAVY} />
      </View>
    </View>
  );
}

/** the best stay, the longest flight and the laps of the world have pages of their own (PassportPages.tsx) */
function Records({ x }: { x: Ctx }) {
  const { u, book, byId, W, H } = x;
  const again = book.countries.flatMap((c) => c.hotels).reduce<{ times: number; h: Hotel } | null>((a, s) => { const h = byId.get(s.id); return h && s.times > (a?.times ?? 1) ? { times: s.times, h } : a; }, null);
  const tall = Math.min(215 * u, (H - 74 * u) / Math.max(3, recordRows(book).length));
  const busy = busiestMonth(book);
  return (
    <Paper>
      <View style={{ padding: 16 * u, paddingTop: 20 * u, width: W }}>
        <Text allowFontScaling={false} style={{ color: INK, fontSize: 25 * u, fontWeight: '900', letterSpacing: -0.6, marginBottom: 4 * u }}>{t('Your records')}</Text>
        {again ? <Row u={u} tall={tall} label={t('You keep going back')} title={again.h.name} sub={t('{n} stays', { n: again.times })} left={<Image source={resolveHotelPhotoSource(again.h.id, again.h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />} onPress={() => x.openHotel(again.h.id)} /> : null}
        {book.most ? <Row u={u} tall={tall} label={t('Most visited')} title={t(countryName(book.most.iso))} sub={t('{n} visits', { n: book.most.n })} left={<Flag iso={book.most.iso} size={84 * u} />} onPress={() => x.go(book.most!.iso)} /> : null}
        {book.airline && book.airline.n > 1 ? <Row u={u} tall={tall} label={t('Airline you fly most')} title={t('{n} flights', { n: book.airline.n })} left={<AirlineBadge carrier={`${book.airline.code} 1`} height={20 * u} orCode />} /> : null}
        {busy ? <Row u={u} tall={tall} label={t('Busiest month')} title={`${t(MONTH_NAMES[busy.month - 1])}${book.flown.some((f) => !f.day.startsWith(String(busy.year))) ? ` ${busy.year}` : ''}`} sub={t('{n} flights', { n: busy.n })} left={<Leaf u={u} month={t(MONTHS[busy.month - 1])} n={busy.n} />} /> : null}
      </View>
    </Paper>
  );
}

function Country({ x, c, hotels, part }: { x: Ctx; c: BookCountry; hotels: BookCountry['hotels']; part: number }) {
  const { u, W, H, byId, mode } = x;
  const top = part ? 62 * u : Math.min(164 * u, H * 0.3);
  const got = hotels.map((s) => ({ s, h: byId.get(s.id)! })).filter((v) => v.h);
  const pad = 14 * u, gap = 12 * u;
  // prints take what they need, the map and stamps get the rest. A page of its own for the last few hotels shows them bigger
  const one = part ? got.length <= 3 : got.length === 1;
  const rows = one ? got.length : Math.ceil(got.length / 2);
  const full = H - top - pad * 2;
  const printH = !got.length ? 0 : part ? Math.min(one ? 300 * u : 210 * u, (full - gap * (rows - 1)) / rows) : rows === 1 ? full * 0.54 : full * 0.335;
  const boxTop = top + pad + (got.length ? rows * (printH + gap) : 0);
  const boxH = Math.max(0, H - boxTop - pad), boxW = W - pad * 2;
  // the map and the stamps side by side, or one above the other on a page with no hotels: never on top of each other
  const beside = boxH < boxW * 0.85;
  const mapW = beside ? boxW * 0.4 : boxW, mapH = beside ? boxH : boxH * 0.46;
  const pts = useMemo(() => [
    ...got.map(({ h }) => ({ lat: Number(h.lat), lng: Number(h.lng), hotel: true })),
    ...(mode === 'hotels' ? [] : c.airports.map((a) => airportByCode(a)).filter((a) => !!a).map((a) => ({ lat: a!.lat, lng: a!.lng, hotel: false }))),
  ].filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat || p.lng)), [c, mode, hotels]); // eslint-disable-line react-hooks/exhaustive-deps
  const map: MapPicture | null = useMemo(() => {
    const k = Math.min(700, mapW * 2) / mapW;
    return !part && mapH > 50 * u ? countryPicture(rings(), c.iso, pts, mapW * k, Math.min(700, mapH * k), [170, 138, 84, 170]) : null;
  }, [c.iso, pts, mapW, mapH, part, u]);
  // as many stamps as fit, the newest ones
  const inkW = map && beside ? boxW - mapW - 6 * u : boxW, inkH = beside || !map ? boxH : boxH - mapH;
  const size = Math.min((got.length ? 100 : 136) * u, inkW / 2, inkH);
  const fit = Math.max(1, Math.floor(inkW / size)) * Math.max(1, Math.floor(inkH / (size * 0.96)));
  const stamps = part || size < 60 * u ? [] : c.stamps.slice(-fit);
  const more = c.stamps.length - stamps.length;
  const sub = lines([c.nights ? count(c.nights, '1 night', '{n} nights') : '', c.hotels.length ? count(c.hotels.length, '1 hotel', '{n} hotels') : '', c.flights ? count(c.flights, '1 flight', '{n} flights') : '']) || (c.first ? dayText(c.first) : '');
  return (
    <Paper>
      <View style={{ height: top, backgroundColor: NAVY, justifyContent: 'flex-end' }}>
        <Landmark iso={c.iso} />
        <View style={[FILL, { experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.04) 20%, rgba(0,0,0,0.78) 100%)' } as never]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 * u, padding: 13 * u, paddingVertical: part ? 9 * u : 13 * u }}>
          <Flag iso={c.iso} size={(part ? 32 : 44) * u} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: '#FFFFFF', fontSize: (part ? 20 : 27) * u, fontWeight: '900', letterSpacing: -0.5 }}>{t(countryName(c.iso))}</Text>
            {part ? null : <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFFFFF', fontSize: 14.5 * u, fontWeight: '700' }}>{sub}</Text>}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, padding: pad }}>
        {got.map(({ s, h }) => <Print key={h.id} h={h} stay={s} u={u} w={one ? W - pad * 2 : (W - pad * 2 - gap) / 2} height={printH} onPress={() => x.openHotel(h.id)} />)}
      </View>
      {map ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: pad, top: boxTop, width: mapW, height: mapH }}>
          <RNImage source={{ uri: map.uri }} style={FILL} fadeDuration={0} />
          {pts.map((p, i) => { const a = map.at(p); return <Pin key={i} x={a.x * mapW} y={a.y * mapH} u={u} colour={p.hotel ? '#E8501A' : NAVY} />; })}
        </View>
      ) : null}
      {stamps.length ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', right: pad, bottom: pad, width: inkW, height: inkH, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', alignContent: 'space-evenly', alignItems: 'center' }}>
          {stamps.map((s) => <InkStamp key={s.key} s={s} iso={c.iso} size={size * 0.94} hotel={s.hotelId ? byId.get(s.hotelId) : undefined} onPress={s.kind === 'flight' || s.kind === 'transit' ? () => x.openFlight(s.key) : s.hotelId ? () => x.openHotel(s.hotelId!) : undefined} />)}
        </View>
      ) : null}
      {more > 0 && !part ? <Text allowFontScaling={false} style={{ position: 'absolute', right: 14 * u, bottom: 8 * u, color: SOFT, fontSize: 13 * u, fontWeight: '800' }}>{t('+{n} more stamps', { n: more })}</Text> : null}
    </Paper>
  );
}

function NextStamp({ x }: { x: Ctx }) {
  const { u, next } = x;
  const days = next ? Math.max(0, calendarDaysUntil(next.at) ?? 0) : 0;
  return (
    <Paper>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 26 * u }}>
        <View style={{ width: 210 * u, height: 210 * u, borderRadius: 105 * u, borderWidth: 3 * u, borderStyle: 'dashed', borderColor: '#B59A6A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {next ? <View style={{ width: 184 * u, height: 184 * u, borderRadius: 92 * u, overflow: 'hidden', backgroundColor: NAVY }}><Landmark iso={next.iso} /></View> : <Ionicons name="airplane-outline" size={70 * u} color="#B59A6A" />}
        </View>
        <Text allowFontScaling={false} style={{ color: '#C2410C', fontSize: 15 * u, fontWeight: '800', marginTop: 20 * u }}>{t('Your next stamp')}</Text>
        <Text allowFontScaling={false} style={{ color: INK, fontSize: 28 * u, fontWeight: '900', textAlign: 'center', letterSpacing: -0.6 }}>{next ? t(countryName(next.iso)) : t('Where to?')}</Text>
        {next ? <Text allowFontScaling={false} style={{ color: SOFT, fontSize: 16 * u, fontWeight: '700', marginTop: 3 * u }}>{inTime(days)}</Text> : null}
      </View>
    </Paper>
  );
}

function PageView({ page, x, live }: { page: BookPage | undefined; x: Ctx; live: boolean }) {
  if (!page) return null;
  switch (page.kind) {
    case 'laps': case 'years': case 'home': case 'ends': case 'best': return <Paper><ExtraPage kind={page.kind} x={{ ...x, live, rings }} /></Paper>;
    case 'cover': return <Cover x={x} />;
    case 'back': return <Cover x={x} back />;
    case 'world': return <World x={x} />;
    case 'records': return <Records x={x} />;
    case 'next': return <NextStamp x={x} />;
    case 'country': return <Country x={x} c={page.c} hotels={page.hotels} part={page.part} />;
    default: return <Paper>{null}</Paper>;
  }
}

function Round({ icon, label, onPress, off = false, solid = false }: { icon: 'close' | 'share-outline' | 'expand' | 'contract' | 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void; off?: boolean; solid?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? 'rgba(10,16,36,0.72)' : 'rgba(255,255,255,0.12)', opacity: off ? 0.3 : pressed ? 0.6 : 1 })}>
      <Ionicons name={icon} size={22} color="#FFFFFF" />
    </Pressable>
  );
}

type BookData = { flights: BookFlight[]; stays: BookStay[]; visits: { iso: string; from: string; to: string }[]; next: Ctx['next'] };
type ModalProps = BookData & { home: string | null; first: number | 'all'; /** the page it falls open at */ page?: string; onClose: () => void; onOpen: (key: string) => void };

/** the book in its window. With `invite` the January invitation comes first, in the same window, so nothing closes and opens in between */
export function BookModal({ invite, onShow, ...book }: ModalProps & { invite?: boolean; onShow?: () => void }) {
  const { isDark } = useThemeColors();
  const [asking, setAsking] = useState(!!invite && book.first !== 'all');
  const back = useRef<() => void>(book.onClose);
  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" bar={asking && !isDark ? 'dark' : 'light'} supportedOrientations={['portrait', 'landscape']} onShow={onShow} onRequestClose={() => (asking ? book.onClose() : back.current())}>
      {asking ? <Invite book={book} year={book.first as number} onOpen={() => setAsking(false)} /> : <OpenBook {...book} backRef={back} />}
    </Modal>
  );
}

function Invite({ book: b, year, onOpen }: { book: ModalProps; year: number; onOpen: () => void }) {
  const { isDark } = useThemeColors();
  const { hotels } = useStayOdds();
  const [now] = useState(() => Date.now());
  const book = useMemo(() => buildBook({ flights: b.flights, stays: b.stays, visits: b.visits, home: b.home, mode: 'all', year, now }), [b.flights, b.stays, b.visits, b.home, year, now]);
  const photos = useMemo(() => {
    const byId = new Map(hotels.map((h) => [h.id, h]));
    const best = (bestHotels(book, (id) => { const h = byId.get(id); return h ? computeStayOdds(h).greatStayOdds ?? 0 : 0; }, 2) ?? []).map((v) => byId.get(v.id)!);
    return [...best, ...book.countries.filter((c) => !c.through && c.iso !== b.home && !best.some((h) => isoForCountry(h.country) === c.iso)).map((c) => c.iso)].slice(0, 2);
  }, [book, hotels, b.home]);
  const facts = [count(book.been, '1 country', '{n} countries'), book.nights ? count(book.nights, '1 night', '{n} nights') : count(book.flights, '1 flight', '{n} flights')];
  return <InvitePage year={year} line={t('{a}, {b}, one good year.', { a: facts[0], b: facts[1] })} photos={photos} paper={paperLines()} isDark={isDark} onOpen={onOpen} onClose={b.onClose} cover={(w, h) => <Cover shut x={{ W: w, H: h, u: w / 350, year }} />} />;
}

/** your passport, to leaf through: a cover, the world, then a page or more for every country (Oliver, 26 Dec 2026) */
function OpenBook({ flights, stays, visits, home, first, page, next, onClose, onOpen, backRef }: ModalProps & { backRef: React.RefObject<() => void> }) {
  useOverlayStatusBar(true, 'light');
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const still = useReduceMotion();
  const { hotels } = useStayOdds();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  const [now] = useState(() => Date.now());
  const years = useMemo(() => bookYears(flights, stays, visits, now), [flights, stays, visits, now]);
  const [year, setYear] = useState<number | 'all'>(first !== 'all' && years.includes(first) ? first : 'all');
  const both = stays.length > 0 && flights.some((f) => f.arr <= now);
  const [mode, setMode] = useState<BookMode>('all');
  const book = useMemo(() => buildBook({ flights, stays, visits, home, mode, year, now }), [flights, stays, visits, home, mode, year, now]);
  const before = useMemo(() => (year === 'all' ? null : buildBook({ flights, stays, visits, home, mode, year: year - 1, now })), [flights, stays, visits, home, mode, year, now]);
  const airports = useMemo(() => airportsLeft(buildBook({ flights, stays: [], visits: [], home, mode: 'flights', year: 'all', now }).flown, home), [flights, home, now]);
  const [chosen, setHome] = usePassportHome();
  const extras = useMemo<Extras>(() => ({
    laps: lapsOf(book, home),
    years: twoYears({ year, now, mode, book, before }),
    // an airport chosen once and no longer in the history is forgotten, or its page would be gone for good
    home: homeAirport(book.flown, home, chosen && airports.some((a) => a.code === chosen) ? chosen : null),
    ends: endsOf(book, (id) => byId.has(id)),
    best: bestHotels(book, (id) => { const h = byId.get(id); return h ? computeStayOdds(h).greatStayOdds ?? 0 : 0; }),
  }), [book, before, year, now, mode, home, chosen, airports, byId]);

  // the book alone, as big as the screen (Oliver, 27 Dec 2026): a tap on the paper or the button, and back again
  const [full, setFull] = useState(false);
  // on an open Duo, a tablet or an open foldable the pages run to every edge, under the clock too, so it is a real open
  // book (Oliver, 27 Dec 2026: "full screen even over the iOS rails"; the screen's round corner was cutting the page's)
  const edge = full && win.width >= 700;
  useEffect(() => {
    if (!edge) return undefined;
    RNStatusBar.setHidden(true, 'fade');
    return () => RNStatusBar.setHidden(false, 'fade');
  }, [edge]);
  const areaW = edge ? win.width : win.width - insets.left - insets.right - (full ? 12 : 28);
  const areaH = edge ? win.height : full ? win.height - Math.max(insets.top, 8) - Math.max(insets.bottom, 8) : win.height - Math.max(insets.top, 12) - Math.max(insets.bottom, 12) - (both ? 108 : 60) - (years.length > 1 ? 104 : 60);
  // full screen on an upright iPad: one tall page fills it, two side by side left empty bands above and below
  const spread = areaW >= 700 && (!full || areaW > areaH);
  const H0 = Math.max(260, areaH);
  const W = edge ? Math.ceil(spread ? areaW / 2 : areaW) : Math.floor(Math.min(spread ? areaW / 2 : areaW, H0 * (spread ? 0.8 : 0.86), full ? 1000 : 560));
  const H = edge ? Math.ceil(areaH) : Math.floor(Math.min(H0, W * (full ? (spread ? 1.72 : 2.1) : spread ? 1.72 : 1.62)));
  const u = Math.min(W / 350, H / 520);
  // it grows out of the size it had
  const [grow] = useState(() => new Animated.Value(1));
  const across = spread ? W * 2 : W;
  const size = useRef({ full, across });
  useLayoutEffect(() => {
    if (size.current.full !== full && !still) {
      grow.setValue(size.current.across / across);
      Animated.spring(grow, { toValue: 1, speed: 14, bounciness: 3, useNativeDriver: true }).start();
    }
    size.current = { full, across };
  }, [full, across, still, grow]);
  const swap = () => { lightImpact(); setFull((v) => !v); };
  // Android's Back leaves full screen first, then closes the book. It reports one press twice, so the echo is ignored
  const leftFull = useRef(0);
  const back = () => {
    if (full) { leftFull.current = Date.now(); setFull(false); } else if (Date.now() - leftFull.current > 500) onClose();
  };
  useEffect(() => { backRef.current = back; });
  const pages = useMemo(() => bookPages(book, spread, extraPages(extras), recordRows(book).length), [book, spread, extras]);
  const max = spread ? pages.length / 2 : pages.length - 1;

  // pos: how many sheets are turned. Whole numbers are pages lying flat, so everything on them can be tapped
  const [pos] = useState(() => new Animated.Value(0));
  const [at, setAt] = useState(0);
  const live = useRef({ at: 0, max, W, busy: false });
  useLayoutEffect(() => { Object.assign(live.current, { at, max, W }); }, [at, max, W]);
  const settle = (n: number, ms = 560) => {
    const to = Math.max(0, Math.min(live.current.max, n));
    if (to !== live.current.at) selectionTick();
    live.current.busy = true;
    Animated.timing(pos, { toValue: to, duration: still ? 0 : ms, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => { live.current.busy = false; setAt(to); });
  };
  const turn = (by: number) => { if (!live.current.busy) settle(live.current.at + by); };
  // far away: the book falls open one sheet before it, then turns the last one
  const jump = (n: number) => {
    const to = Math.max(0, Math.min(max, n));
    if (Math.abs(to - at) > 1) { const by = to > at ? to - 1 : to + 1; pos.setValue(by); setAt(by); live.current.at = by; requestAnimationFrame(() => settle(to)); } else settle(to);
  };
  const go = (iso: string) => { const i = pages.findIndex((p) => p.kind === 'country' && p.c.iso === iso); if (i > 0) jump(spread ? Math.ceil(i / 2) : i); };
  // the cover opens by itself once the book is on the table
  useEffect(() => { const id = setTimeout(() => { if (live.current.at !== 0 || live.current.busy) return; const i = page ? pages.findIndex((p) => p.kind === page) : 0; if (i > 1) jump(spread ? Math.ceil(i / 2) : i); else settle(1, 900); }, 1100); return () => clearTimeout(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // another year or another width: the world page of the new book
  const shape = `${year}${mode}`;
  const was = useRef({ shape, spread });
  useLayoutEffect(() => {
    const before = was.current;
    if (before.shape === shape && before.spread === spread) return;
    was.current = { shape, spread };
    pos.stopAnimation();
    live.current.busy = false;
    // one page at a time or two: the same page stays open
    const n = live.current.at;
    const to = before.shape !== shape ? 1 : spread ? Math.ceil(n / 2) : Math.min(live.current.max, Math.max(0, n * 2 - 1));
    pos.setValue(to);
    live.current.at = to;
    setAt(to);
  }, [shape, spread, pos]);

  const drag = useRef(settle);
  useLayoutEffect(() => { drag.current = settle; });
  const [pan, setPan] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  useEffect(() => {
    let from = 0;
    setPan(PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => !live.current.busy && Math.abs(g.dx) > 9 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderGrant: () => { from = live.current.at; },
      onPanResponderMove: (_, g) => pos.setValue(Math.max(0, from - 1, Math.min(live.current.max, from + 1, from - g.dx / (live.current.W * 1.15)))),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => drag.current(from + (g.dx < -live.current.W * 0.22 || g.vx < -0.35 ? 1 : g.dx > live.current.W * 0.22 || g.vx > 0.35 ? -1 : 0), 300),
      onPanResponderTerminate: () => drag.current(from, 200),
    }));
  }, [pos]);

  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const share = async () => {
    lightImpact();
    try {
      const uri = await shot.current?.capture?.();
      if (uri) await shareImageFile(uri, { title: t('My passport'), mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      // nothing to share
    }
  };
  const x: Ctx = {
    W, H, u, book, year, mode, byId, next, now, home, go, extras, airports, setHome,
    openHotel: (id) => { lightImpact(); onClose(); router.push({ pathname: '/hotel/[id]', params: { id } } as never); },
    openFlight: (key) => { lightImpact(); onClose(); onOpen(key); },
  };
  const left = spread ? W : 0;
  const base = { position: 'absolute', top: 0, width: W, height: H, overflow: 'hidden' } as const;
  const leaf = (i: number) => {
    const front = pages[spread ? i * 2 : i];
    const back = spread ? pages[i * 2 + 1] : undefined;
    const r = edge ? 0 : 13 * u;
    return (
      <React.Fragment key={i}>
        {front ? (
          <Animated.View pointerEvents={i === at ? 'auto' : 'none'} accessibilityElementsHidden={i !== at} importantForAccessibility={i === at ? 'auto' : 'no-hide-descendants'}
            style={[base, { left, zIndex: 500 - i, borderTopRightRadius: r, borderBottomRightRadius: r, borderTopLeftRadius: spread ? 2 : 5, borderBottomLeftRadius: spread ? 2 : 5, transformOrigin: 'left center', opacity: pos.interpolate({ inputRange: [i, i + 0.499, i + 0.5, i + 1], outputRange: [1, 1, 0, 0], extrapolate: 'clamp' }), transform: [{ perspective: 1600 }, { rotateY: pos.interpolate({ inputRange: [i, i + 1], outputRange: ['0deg', '-180deg'], extrapolate: 'clamp' }) }] }]}>
            <PageView page={front} x={x} live={i === at} />
            {/* the fold, and the shade of the sheet above while it turns */}
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 18 * u, experimental_backgroundImage: 'linear-gradient(to right, rgba(0,0,0,0.22), rgba(0,0,0,0))' } as never} />
            <Animated.View pointerEvents="none" style={[FILL, { backgroundColor: '#000000', opacity: pos.interpolate({ inputRange: [i - 1, i, i + 0.5], outputRange: [0.34, 0, 0.18], extrapolate: 'clamp' }) }]} />
          </Animated.View>
        ) : null}
        {back ? (
          <Animated.View pointerEvents={i === at - 1 ? 'auto' : 'none'} accessibilityElementsHidden={i !== at - 1} importantForAccessibility={i === at - 1 ? 'auto' : 'no-hide-descendants'}
            style={[base, { left: 0, zIndex: 600 + i, borderTopLeftRadius: r, borderBottomLeftRadius: r, borderTopRightRadius: 2, borderBottomRightRadius: 2, transformOrigin: 'right center', opacity: pos.interpolate({ inputRange: [i, i + 0.499, i + 0.5, i + 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' }), transform: [{ perspective: 1600 }, { rotateY: pos.interpolate({ inputRange: [i, i + 1], outputRange: ['180deg', '0deg'], extrapolate: 'clamp' }) }] }]}>
            <PageView page={back} x={x} live={i === at - 1} />
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: 18 * u, experimental_backgroundImage: 'linear-gradient(to left, rgba(0,0,0,0.22), rgba(0,0,0,0))' } as never} />
          </Animated.View>
        ) : null}
      </React.Fragment>
    );
  };
  const near = [at - 2, at - 1, at, at + 1].filter((i) => i >= 0 && i < (spread ? pages.length / 2 : pages.length));
  const chip = (key: string, label: string, on: boolean, press: () => void, icon?: 'bed-outline' | 'airplane' | 'earth') => (
    <Pressable key={key} onPress={() => { lightImpact(); press(); }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} style={{ minHeight: 40, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: on ? GOLD : 'rgba(255,255,255,0.12)' }}>
      {icon ? <Ionicons name={icon} size={16} color={on ? NAVY : '#FFFFFF'} /> : null}
      <Text maxFontSizeMultiplier={1.2} style={{ color: on ? NAVY : '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
  const showing = pages[spread ? Math.min(pages.length - 1, at * 2) : at];
  const title = !showing || showing.kind === 'cover' || showing.kind === 'back' ? t('My passport') : showing.kind === 'country' ? t(countryName(showing.c.iso)) : showing.kind === 'world' ? t('The world') : showing.kind === 'records' ? t('Your records') : showing.kind === 'next' || showing.kind === 'blank' ? t('Your next stamp') : t('My passport');
  return (
      <View style={{ flex: 1, backgroundColor: '#0A1024', experimental_backgroundImage: 'radial-gradient(circle at 50% 42%, #2A3C78 0%, #101A3C 48%, #070B1A 100%)', ...(edge ? null : { paddingTop: Math.max(insets.top, full ? 8 : 12), paddingBottom: Math.max(insets.bottom, full ? 8 : 12), paddingLeft: insets.left, paddingRight: insets.right }) } as never}>
        <StatusBar style="light" />
        {full ? null : <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14 }}>
          <Round icon="close" label={t('Close')} onPress={onClose} />
          <View style={{ width: 44 }} />
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginHorizontal: 8 }}>{title}</Text>
          <Round icon="expand" label={t('Full screen')} onPress={swap} />
          <Round icon="share-outline" label={t('Share this page')} onPress={share} />
        </View>}
        {both && !full ? <View style={{ height: 48, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' }}>{chip('all', t('Everything'), mode === 'all', () => setMode('all'), 'earth')}{chip('hotels', t('Hotels'), mode === 'hotels', () => setMode('hotels'), 'bed-outline')}{chip('flights', t('Flights'), mode === 'flights', () => setMode('flights'), 'airplane')}</View> : null}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} {...pan?.panHandlers}>
          <Animated.View style={{ transform: [{ scale: grow }, { translateX: spread ? pos.interpolate({ inputRange: max > 1 ? [0, 1, max - 1, max] : [0, 1], outputRange: max > 1 ? [-W / 2, 0, 0, W / 2] : [-W / 2, 0], extrapolate: 'clamp' }) : 0 }] }}>
            <ViewShot ref={shot} options={{ format: 'png', quality: 1 }}>
              <Pressable accessible={false} onPress={swap} style={{ width: spread ? W * 2 : W, height: H }}>
                {near.map(leaf)}
                {at === 0 ? <Pressable onPress={() => turn(1)} accessibilityRole="button" accessibilityLabel={t('Open your passport')} style={[FILL, { left, zIndex: 900 }]} /> : null}
              </Pressable>
            </ViewShot>
          </Animated.View>
        </View>
        {full ? null : <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
          <Round icon="chevron-back" label={t('Back a page')} onPress={() => turn(-1)} off={at === 0} />
          <RawText allowFontScaling={false} style={{ minWidth: 74, textAlign: 'center', color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{Math.min(at + 1, max + 1)} / {max + 1}</RawText>
          <Round icon="chevron-forward" label={t('Next page')} onPress={() => turn(1)} off={at >= max} />
        </View>}
        {years.length > 1 && !full ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, height: 48 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}>
            {chip('life', t('Lifetime'), year === 'all', () => setYear('all'))}
            {years.map((y) => chip(String(y), String(y), y === year, () => setYear(y)))}
          </ScrollView>
        ) : null}
        {full ? <View style={{ position: 'absolute', top: edge ? 24 : Math.max(insets.top, 8) + 10, right: edge ? 24 : insets.right + 14 }}><Round icon="contract" label={t('Leave full screen')} onPress={swap} solid /></View> : null}
      </View>
  );
}

/** a country's ink stamp on the Passport tab: its name and the last day there */
function CountryStamp({ c, i, width }: { c: BookCountry; i: number; width: number }) {
  const ink = ['#1B7A66', '#B3313A', '#96601A', '#2450C4', '#6B2F96', '#0F6B7A'][i % 6];
  const tilt = ((seed(c.iso) % 11) - 5) || 3;
  return (
    <View style={{ width, borderWidth: 2.5, borderColor: ink, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', transform: [{ rotate: `${tilt}deg` }] }}>
      <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55} style={{ color: ink, fontSize: 19, lineHeight: 24, fontWeight: '900', letterSpacing: 0.4 }}>{t(countryName(c.iso)).toLocaleUpperCase()}</Text>
      <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontSize: 13.5, lineHeight: 18, fontWeight: '800' }}>{dayText(c.last || c.first).toLocaleUpperCase()}</Text>
    </View>
  );
}

/** everything the book is made of, from the flights, the stays and the photo trips kept on this phone */
export function useBookData(list: FlightItem[], now: number, home: string | null): BookData {
  const { hotels } = useStayOdds();
  const past = useStays();
  const places = usePastPlaces();
  const { flights, next } = useMemo(() => {
    const flights: BookFlight[] = [];
    for (const f of list) {
      const from = f.leg.fromCode?.toUpperCase(), to = f.leg.toCode?.toUpperCase();
      if (f.who || f.demo || !from || !to) continue;
      const tz = airportTimeZone(to);
      const day = new Date(f.arr + (tz ? zoneOffsetMinutes(tz, new Date(f.arr)) : 0) * 60000).toISOString().slice(0, 10);
      const flight = (f.leg.carrier || '').toUpperCase().trim();
      flights.push({ key: f.key, from, to, fromIso: airportCountry(from), toIso: airportCountry(to), dep: f.dep, arr: f.arr, day, miles: flightMiles(f.leg) ?? 0, airline: flight.match(/^[A-Z0-9]{2}(?=\s?\d)/)?.[0] ?? '', flight });
    }
    const to = flights.filter((f) => f.dep > now && f.toIso && f.toIso !== home && f.toIso !== f.fromIso).sort((a, b) => a.dep - b.dep)[0];
    return { flights, next: to ? { iso: to.toIso!, at: to.dep } : null };
  }, [list, now, home]);
  const stays = useMemo<BookStay[]>(() => {
    const by = new Map(hotels.map((h) => [h.id, h]));
    const sharing = new Map<string, number>();
    for (const s of past) { const k = `${s.trip}|${s.from}|${s.to}`; sharing.set(k, (sharing.get(k) ?? 0) + 1); }
    return past.flatMap((s) => { const iso = isoForCountry(by.get(s.hotelId)?.country); return iso ? [{ hotelId: s.hotelId, iso, from: s.from, to: s.to, shared: sharing.get(`${s.trip}|${s.from}|${s.to}`)! > 1 }] : []; });
  }, [past, hotels]);
  const visits = useMemo(() => places.map((v) => ({ iso: v.country, from: v.from, to: v.to })), [places]);
  return { flights, stays, visits, next };
}

/** the closed passport on the Passport tab: a tap opens it */
export function PassportBook({ list, year, now, home, onOpen }: { list: FlightItem[]; year: number | 'all'; now: number; home: string | null; onOpen: (key: string) => void }) {
  const [open, setOpen] = useState<{ year?: number | 'all'; page?: string; invite?: boolean } | null>(null);
  const { flights, stays, visits, next } = useBookData(list, now, home);
  const all = useMemo(() => buildBook({ flights, stays, visits, home, mode: 'all', year: 'all', now }), [flights, stays, visits, home, now]);
  const inYear = useMemo(() => (year === 'all' ? all : buildBook({ flights, stays, visits, home, mode: 'all', year, now })), [all, flights, stays, visits, home, now, year]);
  const [w, setW] = useState(0);
  // a link can open the book at one page: flights?tab=passport&book=2026&page=home, and the invitation with invite=1
  const link = useLocalSearchParams<{ book?: string; page?: string; invite?: string; tap?: string }>();
  const focused = useIsFocused();
  const asked = link.invite === '1' || link.book ? `${link.book}|${link.page}|${link.invite}|${link.tap}` : '';
  const answered = useRef('');
  const has = all.countries.length > 0;
  useEffect(() => {
    if (!asked || !has || !focused || answered.current === asked) return undefined;
    // after the page has slid in: a window opened during the push is dropped on iPhone
    const id = setTimeout(() => {
      answered.current = asked;
      const years = bookYears(flights, stays, visits, Date.now());
      const wanted = Number(link.book) || (readyYear(new Date()) ?? new Date().getFullYear());
      setOpen(link.invite === '1' ? { year: years.includes(wanted) ? wanted : years[0], invite: true } : { year: Number(link.book) || 'all', page: link.page });
    }, 900);
    return () => clearTimeout(id);
  }, [asked, has, focused, flights, stays, visits, link.book, link.page, link.invite]);
  if (!has) return null;
  // nothing in that year: the whole book, never an empty page
  const b = inYear.countries.length ? inYear : all;
  const wide = w >= 560;
  const shown = [...b.countries].filter((c) => c.last || c.first).sort((x, y) => (y.last || y.first).localeCompare(x.last || x.first)).slice(0, wide ? 9 : 6);
  const numbers: [number, string][] = [
    [b.been, b.been === 1 ? t('Country') : t('Countries')],
    [b.flights, b.flights === 1 ? t('Flight') : t('Flights')],
    [b.hotels, b.hotels === 1 ? t('Hotel') : t('Hotels')],
  ];
  return (
    <>
      {/* the open book (Oliver, 27 Dec 2026, chosen from three drawings): a page of stamps on the navy cover */}
      <Pressable onLayout={(e) => setW(e.nativeEvent.layout.width)} onPress={() => { lightImpact(); setOpen({}); }} accessibilityRole="button" accessibilityLabel={`${t('Open your passport')}. ${numbers.map(([k, l]) => `${k} ${l}`).join(', ')}`} style={({ pressed }) => ({ padding: 18, borderRadius: 28, overflow: 'hidden', backgroundColor: NAVY, experimental_backgroundImage: 'linear-gradient(150deg, #2A3F82 0%, #17265A 50%, #0B1430 100%)', opacity: pressed ? 0.93 : 1 }) as never}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={1.3} style={{ color: GOLD, fontSize: 26, lineHeight: 32, fontWeight: '900', letterSpacing: -0.4 }}>{t('Your passport')}</Text>
            <Text maxFontSizeMultiplier={1.3} style={{ color: 'rgba(255,255,255,0.9)', fontSize: 15.5, lineHeight: 21, fontWeight: '600' }}>{t('Tap to open the book')}</Text>
          </View>
          <RNImage source={KEY} style={{ width: 54, height: 54, tintColor: GOLD }} resizeMode="contain" />
        </View>
        <View style={{ marginTop: 14, borderRadius: 18, overflow: 'hidden', backgroundColor: PAPER }}>
          <RNImage source={{ uri: paperLines() }} style={FILL} resizeMode="cover" fadeDuration={0} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', alignItems: 'center', rowGap: 14, columnGap: 8, paddingHorizontal: 10, paddingVertical: 20 }}>
            {shown.map((c, k) => <CountryStamp key={c.iso} c={c} i={k} width={Math.min(178, Math.floor((w - 36 - 20 - (wide ? 40 : 14)) / (wide ? 3 : 2)))} />)}
          </View>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 14 }}>
          {numbers.map(([k, l]) => (
            <View key={l} style={{ flex: 1, alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.3} style={{ color: GOLD, fontSize: 30, lineHeight: 36, fontWeight: '900' }}>{k}</Text>
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={{ color: '#F1DDB0', fontSize: 15, fontWeight: '700' }}>{l}</Text>
            </View>
          ))}
        </View>
      </Pressable>
      {open ? <BookModal flights={flights} stays={stays} visits={visits} home={home} first={open.year ?? year} page={open.page} invite={open.invite} next={next} onClose={() => setOpen(null)} onOpen={onOpen} /> : null}
    </>
  );
}
