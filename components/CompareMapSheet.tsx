import { useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { FullMap, MapSizeButton } from './map/FullMap';
import { ScorePlate } from './GapChip';
import { CompareActions, type CompareAction } from './CompareActions';
import { ComparePen } from './ComparePen';
import { facePhoto } from '../lib/photoSharp';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import { StatusBar } from 'expo-status-bar';
import { flightBetween, hotelsTogether, instantRows, nearbyRows, type NearKind, type NearRow } from '../lib/compareNearby';
import { lightImpact, selectionTick } from '../lib/haptics';
import { greatCircle } from '../lib/satelliteCorridor';
import { t } from '../lib/i18n';
import { distanceKm, type LatLng } from '../lib/nearby';
import { shade, type SubjectKey } from '../lib/palette';
import { computeStayOdds } from '../lib/scoring';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { useAndroidBack } from '../lib/useAndroidBack';
import { useFoldablePosture } from '../lib/layout';
import { useOverlayStatusBar } from '../lib/useScreenStatusBar';
import type { Hotel } from '../lib/types';
import { fmtNearKm, fmtRoadKm } from '../lib/units';
import { brandLogoSource, setMapBottomInset } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import CompareMap from './CompareMap';
import type { CompareMapHotel, CompareMapPlace } from './CompareMap.types';
import { BoxIn, SlideIn, PressableBounce } from './Motion';
import { Image } from './SafeImage';

/** each hotel keeps one colour on the map lines and in the table */
const HOTEL_COLORS = ['#E8501A', '#0B7A7A', '#6D4BC3'];
/** the same three as words on a dark box */
const HOTEL_NIGHT = ['#FF8B5E', '#4FC4C0', '#B9A3F5'];
export const KIND: Record<NearKind, { icon: keyof typeof Ionicons.glyphMap; about: SubjectKey; label: string }> = {
  flight: { icon: 'time', about: 'travel', label: 'Flight from home' },
  airport: { icon: 'airplane', about: 'travel', label: 'Airport' },
  centre: { icon: 'business', about: 'plain', label: 'Town centre' },
  shopping: { icon: 'bag-handle', about: 'plain', label: 'Shopping' },
  beach: { icon: 'umbrella', about: 'water', label: 'Nearest beach' },
  sight: { icon: 'camera', about: 'plain', label: 'Worth seeing' },
  island: { icon: 'boat', about: 'travel', label: 'Private island' },
};
/** the round-cornered icon in front of a place, in the colour of what it is (lib/palette.ts) */
export function KindIcon({ kind, size, style }: { kind: NearKind; size: number; style: StyleProp<ViewStyle> }) {
  const { isDark } = useThemeColors();
  const c = shade(KIND[kind].about, isDark);
  // white on a white row: a thin line keeps its shape
  return <View style={[style, { backgroundColor: c.bg }, KIND[kind].about === 'plain' ? { borderWidth: 1, borderColor: isDark ? '#4A4038' : '#E3D8C6' } : null]}><Ionicons name={KIND[kind].icon} size={size} color={c.ink} /></View>;
}
export const dist = (km: number) => (km < 1 ? fmtNearKm(km) : fmtRoadKm(km));
const flightTime = (m: number) => (m % 60 ? t('about {h}h {m}m', { h: Math.floor(m / 60), m: m % 60 }) : t('about {h}h', { h: m / 60 }));
/** "Vana Belle, a Luxury Collection Resort, Koh Samui" reads "Vana Belle" */
export const shortHotel = (n: string) => n.split(/,|\s[-–—|]\s/)[0].trim();

export function useRows(hotels: Hotel[], ask: boolean): { rows: NearRow[]; loading: boolean; failed: boolean; retry: () => void } {
  const key = hotels.map((h) => h.id).join('|');
  const instant = useMemo(() => instantRows(hotels), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [got, setGot] = useState<{ key: string; rows: NearRow[]; complete: boolean; done: boolean } | null>(null);
  const [go, setGo] = useState(0);
  useEffect(() => {
    if (!ask) return undefined;
    let on = true;
    nearbyRows(hotels, (rows) => on && setGot({ key, rows, complete: true, done: false }))
      .then((r) => on && setGot({ key, ...r, done: true }))
      .catch(() => on && setGot({ key, rows: [], complete: false, done: true }));
    return () => { on = false; };
  }, [key, ask, go]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = got?.key === key ? got : null;
  return {
    rows: [...instant, ...(mine?.rows ?? [])],
    loading: ask && !mine?.done,
    failed: Boolean(mine?.done && !mine.complete),
    retry: () => { setGot(null); setGo((n) => n + 1); },
  };
}

function mapHotels(hotels: Hotel[]): CompareMapHotel[] {
  return hotels.map((h, i) => ({ id: h.id, name: shortHotel(h.name), brand: brandLogoSource(h.brand, h.id, false) ? h.brand ?? h.name : null, pct: computeStayOdds(h).greatStayOdds, lat: h.lat, lng: h.lng, color: HOTEL_COLORS[i] }));
}

/** "Vana Belle is closest to the airport, 6 mi away" */
function closestLine(placed: Hotel[], first: NearRow | null): string {
  const win = first && first.closest.length === 1 ? first.closest[0] : null;
  return first && win != null
    ? first.minutes
      ? t(placed.length > 2 ? '{hotel} is the shortest flight from home, {time}' : '{hotel} is the shorter flight from home, {time}', { hotel: shortHotel(placed[win].name), time: flightTime(first.minutes[win]!) })
      : t('{hotel} is closest to the airport, {distance} away', { hotel: shortHotel(placed[win].name), distance: dist(first.km[win]!) })
    : t('How far each one is from the airport, town, shops and sights');
}

/** The card on the Compare page: a small live map of the hotels that opens the full one. */
export function CompareMapCard({ hotels }: { hotels: Hotel[] }) {
  const { colors, isDark } = useThemeColors();
  const { height: winH } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const inner = useRef<Inner>(null);
  const [show, setShow] = useState(false);
  // the page and its photos first, the little map just after
  useEffect(() => {
    const id = setTimeout(() => setShow(true), 700);
    return () => clearTimeout(id);
  }, []);
  const placed = useMemo(() => hotels.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat || h.lng)), [hotels]);
  const pins = useMemo(() => mapHotels(placed), [placed]);
  const arcs = useMemo(() => (hotelsTogether(pins) ? [] : pins.slice(1).map((h, i) => ({ id: `way:${i}`, path: greatCircle(pins[i], h) as LatLng[], color: '#FFFFFF' }))), [pins]);
  const first = useMemo(() => (placed.length > 1 ? instantRows(placed)[0] ?? null : null), [placed]);
  if (placed.length < 2) return null;
  const line = closestLine(placed, first);
  return (
    <>
      {/* one rounded box like every other map, its words floating on it (Oliver, 28 Dec 2026: "doesn't match your other maps") */}
      <View style={[styles.cardMap, { borderRadius: 26, height: Math.min(560, Math.max(300, Math.round(winH * 0.52))) }]}>
        {show && !open ? <CompareMap key={pins.map((p) => p.id).join('|')} hotels={pins} places={[]} lines={arcs} fit={pins} isDark={isDark} still coverBottom={86} /> : null}
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('See these hotels on the map')} onPress={() => { lightImpact(); setOpen(true); }} />
        <MapSizeButton onPress={() => setOpen(true)} style={{ position: 'absolute', top: 12, right: 12 }} />
        <View pointerEvents="none" style={[styles.cardFoot, styles.floatBox, { left: 12, right: 12, bottom: 12, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }]}>
          <Ionicons name="airplane" size={18} color="#E8501A" />
          <Text style={{ flex: 1, fontSize: 16, lineHeight: 21, fontWeight: '700', color: colors.inkPrimary }}>{line}</Text>
        </View>
      </View>
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent={Platform.OS === 'android'} navigationBarTranslucent={Platform.OS === 'android'} onRequestClose={() => { if (!inner.current?.()) setOpen(false); }} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}>
        <SafeAreaProvider>{open ? <Sheet hotels={placed} pins={pins} onClose={() => setOpen(false)} inner={inner} /> : null}</SafeAreaProvider>
      </Modal>
    </>
  );
}

/** the hotels in one row of photos: the photo opens the hotel, the pen changes it. On the Map page, and over the other pages when
 * there are three (stacked, they filled a phone and a tapped tab looked as if nothing had happened, 30 Dec 2026) */
export function HotelStrip({ hotels, photoH = 0, low = false, colours = true, onOpen, onChange }: {
  hotels: Hotel[];
  /** how tall, on an open phone or a tablet; 0 on a phone */
  photoH?: number;
  /** a short screen */
  low?: boolean;
  /** each hotel's colour on the map's lines */
  colours?: boolean;
  onOpen: (h: Hotel) => void;
  onChange: (i: number) => void;
}) {
  // three across a phone: the pen stands under the name, not beside it
  const three = !photoH && hotels.length > 2;
  const pen = photoH > 170 ? 44 : three ? 28 : 36;
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {hotels.map((h, i) => (
        <View key={h.id} style={{ flex: 1, minWidth: 0, gap: low ? 5 : 7 }}>
        <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); onOpen(h); }} accessibilityRole="button" accessibilityLabel={`${h.name}. ${t('Details')}`} style={{ height: photoH ? photoH : low ? (three ? 122 : 108) : three ? 136 : 128, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2C241E', justifyContent: 'space-between', padding: 8 }}>
          <Image {...facePhoto(h)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
          <View style={[StyleSheet.absoluteFill, { backgroundImage: PHOTO_SHADE, experimental_backgroundImage: PHOTO_SHADE } as object]} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <BrandPlate brand={h.brand} hotelId={h.id} height={photoH > 170 ? 24 : 15} maxWidth={photoH > 170 ? (hotels.length > 2 ? 78 : 110) : hotels.length > 2 ? 30 : 66} />
            <ScorePlate value={computeStayOdds(h).greatStayOdds ?? 0} size={photoH > 170 ? 28 : hotels.length > 2 ? 15 : 20} />
          </View>
          <View style={{ gap: 5 }}>
            {/* the arrow says the photo opens the hotel */}
            <Text style={{ paddingRight: three ? 0 : pen + 4, color: '#FFFFFF', fontSize: photoH > 170 ? 21 : hotels.length > 2 ? 14 : 16, lineHeight: photoH > 170 ? 25 : three ? 17 : 19, fontWeight: '800' }} numberOfLines={hotels.length > 2 ? 3 : 2} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{`${shortHotel(h.name)}\u00A0\u203A`}</Text>
            {/* its colour in the list and on the map's lines */}
            {colours || three ? <View style={{ height: three ? pen : 4, justifyContent: 'flex-end' }}>{colours ? <View style={{ width: 34, height: 4, borderRadius: 2, backgroundColor: HOTEL_COLORS[i] }} /> : null}</View> : null}
          </View>
        </PressableBounce>
        <ComparePen name={h.name} size={pen} onPress={() => onChange(i)} style={{ right: 8, bottom: 8 }} />
        </View>
      ))}
    </View>
  );
}

/**
 * Compare's Map. A phone, or a folding phone shut: the map is the page, the tabs float on top and the hotels stand in a box over its
 * foot, which opens upwards into the distances. An open phone or a tablet: the hotels and the distances stand beside the map (above
 * it on a square screen), and the map is a rounded box. All the places are on this one map (Oliver, 28 Dec 2026).
 */
export function CompareMapPage({ hotels, wide, tabs, actions, onOpen, onChange, top, bottom, left, right }: {
  /** an open phone or a tablet; the page draws its title and tabs above this */
  wide?: boolean;
  hotels: Hotel[];
  tabs: React.ReactNode;
  actions: CompareAction[];
  /** everything about this hotel */
  onOpen: (h: Hotel) => void;
  /** change the hotel in this place */
  onChange: (i: number) => void;
  /** what the screen's own bars cover */
  top: number; bottom: number; left: number; right: number;
}) {
  const { colors, isDark } = useThemeColors();
  const { height: winH } = useWindowDimensions();
  // phones: the box is open on the distances
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  // Android's Back makes the map small again first: it left Compare for Home (31 Dec 2026)
  const onScreen = useIsFocused();
  useAndroidBack(() => setFull(false), full && onScreen);
  // small again once another tab is opened: Compare came back as a bare map, with no hotels on it. A hotel opened from it keeps it.
  const navigation = useNavigation();
  useEffect(() => navigation.getParent()?.addListener('blur' as never, (() => setFull(false)) as never), [navigation]);
  const [boxH, setBoxH] = useState(0);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const placed = useMemo(() => hotels.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat || h.lng)), [hotels]);
  const pins = useMemo(() => mapHotels(placed), [placed]);
  const first = useMemo(() => (placed.length > 1 ? instantRows(placed)[0] ?? null : null), [placed]);
  const beside = Boolean(wide && area && (area.w >= 860 || area.w > area.h * 1.15));
  // half and half with the map, like Home's two columns (Oliver, 29 Dec 2026, his iPad: "the hotels are too small ... maybe even half
  // screen on the compare"): it was a quarter of an iPad on its side
  const listW = beside ? Math.min(760, Math.round(((area?.w ?? 0) - 12) * 0.5)) : 0;
  const photoH = !wide ? 0 : Math.round(Math.max(170, Math.min(276, ((listW || area?.w || 0) / Math.max(1, hotels.length)) * 0.78)));
  const { title, body, places, lines, fit, together, strip, named } = useDistances({ lead: true, hotels: placed, pins, names: Boolean(wide && area && area.w - listW >= 520 && (beside ? area.h : area.h * 0.46) >= 480), heads: false });
  const [fullH, setFullH] = useState(0);
  const insets = useSafeAreaInsets();
  const fullFoot = Math.max(insets.bottom, 12) + 4;
  const cover = full ? (placed.length > 1 ? (wide ? fullFoot : bottom + 8) + fullH + 8 : bottom) : wide ? bottom : bottom + boxH + 8;
  useFocusEffect(
    React.useCallback(() => {
      // Apple's mark and Legal link stay in sight, above the box
      setMapBottomInset(Platform.OS === 'ios' ? Math.max(0, cover - insets.bottom) : 0);
      return () => setMapBottomInset(0);
    }, [cover, insets.bottom])
  );
  const tap = isDark ? '#FF8B5E' : '#C2410C';
  const mapKey = pins.map((p) => p.id).join('|');
  // a shut Duo: the map needs the room more than the box does
  const low = !wide && winH < 740;
  const photos = <HotelStrip hotels={hotels} photoH={photoH} low={low} onOpen={onOpen} onChange={onChange} />;
  const doing = <CompareActions actions={actions} inBox={!wide} low={low} />;
  // the map on its own keeps the distances: a box over its foot, one tile a place, and a tap moves the lines there (Oliver, 28 Dec
  // 2026: "why can't we still see the distances for the places?")
  const fullBox = placed.length > 1 ? (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: (wide ? insets.left : left) + 12, right: (wide ? insets.right : right) + 12, bottom: wide ? fullFoot : bottom + 8, alignItems: 'center' }}>
    <View
      onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setFullH((o) => (Math.abs(o - h) < 2 ? o : h)); }}
      style={[styles.floatBox, { position: 'relative', width: '100%', maxWidth: 640, padding: 10, gap: 8, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }]}
    >
      {named ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, paddingHorizontal: 4 }}>
            {pins.map((h, i) => (
              <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: isDark ? HOTEL_NIGHT[i] : h.color }} />
                <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '700', color: colors.inkPrimary }} maxFontSizeMultiplier={1.2}>{shortHotel(h.name)}</Text>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row' }}>{named}</View>
        </>
      ) : <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.inkPrimary, textAlign: 'center' }} maxFontSizeMultiplier={1.3}>{closestLine(placed, first)}</Text>}
    </View>
    </View>
  ) : null;
  if (wide) {
    const list = (
      <ScrollView style={beside ? { width: listW, flexGrow: 0 } : { flex: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: beside ? 12 : bottom + 12 }} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false}>
        <BoxIn>{photos}</BoxIn>
        <BoxIn>{doing}</BoxIn>
        {body ? <BoxIn>{body}</BoxIn> : null}
      </ScrollView>
    );
    return (
      <View
        style={{ flex: 1, flexDirection: beside ? 'row' : 'column-reverse', gap: 12, backgroundColor: colors.sand, paddingLeft: left, paddingRight: right, paddingBottom: beside ? bottom : 0 }}
        onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width - left - right), h = Math.round(e.nativeEvent.layout.height); setArea((o) => (o && Math.abs(o.w - w) < 2 && Math.abs(o.h - h) < 2 ? o : { w, h })); }}
      >
        {area ? list : null}
        <View key={beside ? 'beside' : 'above'} style={[{ borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: isDark ? '#141312' : '#F7F0E3' }, beside ? { flex: 1 } : { height: Math.round((area?.h ?? 0) * 0.46) }]}>
          {area && !full ? <CompareMap key={mapKey} hotels={pins} places={places} lines={lines} fit={fit} isDark={isDark} coverTop={0} coverBottom={0} coverLeft={0} onTap={() => setFull(true)} /> : null}
          <MapSizeButton onPress={() => setFull(true)} style={{ position: 'absolute', top: 12, right: 12 }} />
        </View>
        <FullMap open={full} onClose={() => setFull(false)}>
          {() => <><CompareMap key={`full:${mapKey}`} hotels={pins} places={places} lines={lines} fit={fit} isDark={isDark} coverTop={70} coverBottom={fullBox ? fullFoot + fullH : 0} coverLeft={0} />{fullBox}</>}
        </FullMap>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#141312' : '#F7F0E3', overflow: 'hidden' }}>
      {boxH ? <CompareMap key={mapKey} hotels={pins} places={places} lines={lines} fit={fit} isDark={isDark} coverTop={top + (together ? 60 : 130)} coverBottom={full ? bottom + 8 + fullH : bottom + boxH} coverLeft={left} coverRight={right + 40} onTap={() => { if (open) setOpen(false); else setFull((v) => !v); }} /> : null}
      <SlideIn from="top" pointerEvents={full ? 'none' : 'auto'} style={{ position: 'absolute', top, left: left + 16, right: right + 16, opacity: full ? 0 : 1 }}>{tabs}</SlideIn>
      <MapSizeButton full={full} onPress={() => setFull((v) => !v)} style={{ position: 'absolute', top: full ? top : top + 56, right: right + 14, width: 44, height: 44, borderRadius: 22 }} />
      {full ? fullBox : null}
      <SlideIn
        from="bottom"
        pointerEvents={full ? 'none' : 'auto'}
        onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setBoxH((o) => (Math.abs(o - h) < 2 ? o : h)); }}
        style={[styles.floatBox, { left: left + 12, right: right + 12, bottom: bottom + 8, padding: low ? 8 : 10, gap: low ? 7 : 10, opacity: full ? 0 : 1, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }]}
      >
        {open ? null : photos}
        {!open && strip ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {strip}
            {/* every place and the distance between the hotels */}
            <PressableBounce scaleTo={0.93} onPress={() => { lightImpact(); setOpen(true); }} accessibilityRole="button" accessibilityLabel={t('How far each one is from the airport, town, shops and sights')} style={{ width: 38, flex: 1, borderRadius: 16, backgroundColor: isDark ? '#1B1714' : '#F6EFE6', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="chevron-up" size={19} color={tap} />
            </PressableBounce>
          </View>
        ) : <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); setOpen((v) => !v); }} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 40, paddingHorizontal: 4 }}>
          <Ionicons name={open ? 'location' : 'airplane'} size={18} color="#E8501A" />
          <Text style={{ flex: 1, fontSize: open ? 17 : 15, lineHeight: open ? 22 : 20, fontWeight: open ? '800' : '700', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{open ? title : closestLine(placed, first)}</Text>
          <Ionicons name={open ? 'chevron-down' : 'chevron-up'} size={18} color={tap} />
        </PressableBounce>}
        {open ? (
          <ScrollView style={{ maxHeight: Math.round(winH * 0.4) }} contentContainerStyle={{ gap: 10, paddingBottom: 4 }} contentInsetAdjustmentBehavior="never" nestedScrollEnabled>
            {placed.length > 1 && together ? (
              <View style={styles.cols}>
                {pins.map((h, i) => (
                  <View key={h.id} style={[styles.head, { borderTopColor: h.color, backgroundColor: isDark ? '#2B2521' : '#F6EFE6' }]}>
                    <BrandPlate brand={placed[i].brand} hotelId={h.id} height={16} maxWidth={78} />
                    <Text style={[styles.headName, { color: colors.inkPrimary }]}>{h.name}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {body}
          </ScrollView>
        ) : doing}
      </SlideIn>
    </View>
  );
}
const PHOTO_SHADE = 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.72) 100%)';

/** The same map for one hotel: everything round it (Oliver, 27 Dec 2026: "maybe that opens the compare tab map"). */
export function AroundHotelMap({ hotel, open, onClose, pick }: { hotel: Hotel; open: boolean; onClose: () => void; /** the place tapped, shown first */ pick?: string | null }) {
  const one = useMemo(() => [hotel], [hotel]);
  const pins = useMemo(() => mapHotels(one), [one]);
  const inner = useRef<Inner>(null);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent={Platform.OS === 'android'} navigationBarTranslucent={Platform.OS === 'android'} onRequestClose={() => { if (!inner.current?.()) onClose(); }} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}>
      <SafeAreaProvider>{open ? <Sheet hotels={one} pins={pins} onClose={onClose} pick={pick} inner={inner} /> : null}</SafeAreaProvider>
    </Modal>
  );
}

/** Everything the distances need, once: the places and lines for the map, and the list with a cell for each hotel. The sheet, the
 *  page beside the map and the phone's box all draw this (Oliver, 28 Dec 2026: "that map showing the locations should include
 *  everything in the compare... We shouldn't need to click on it to go into another map"). */
function useDistances({ hotels, pins, pick = null, names, heads = true, lead = false }: { hotels: Hotel[]; pins: CompareMapHotel[]; pick?: string | null; /** room on the map for the places' names; else their icons */ names: boolean; /** the hotels' own boxes on top of the list; not where their photos are already there */ heads?: boolean; /** the Compare page: there is always a place with its lines and miles on the map, the airport to begin with */ lead?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const { rows, loading, failed, retry } = useRows(hotels, true);
  const together = hotelsTogether(hotels);
  const [picked, setPicked] = useState<string | null>(pick);
  const solo = hotels.length === 1;
  // far apart: the hotel the map has flown to
  const [nearAt, setNear] = useState<{ i: number | null; of: string }>({ i: null, of: '' });
  // only while the same hotels are compared: with the third one gone its map had nothing to show and the page crashed (1 Jan 2027)
  const these = pins.map((h) => h.id).join('|');
  const near = nearAt.of === these && nearAt.i != null && nearAt.i < pins.length ? nearAt.i : null;
  const row = rows.find((r) => r.id === picked) ?? null;
  // the Compare page opens on the distances (Oliver, 28 Dec 2026: "that's a cool feature and it's kind of hidden")
  const led = lead && together && !solo ? (row ?? rows.find((r) => r.place && r.kind !== 'flight') ?? null) : null;

  const pinColour = (k: NearKind) => { const c = shade(KIND[k].about, isDark); return { bg: c.bg, ink: c.ink }; };
  const pin = (r: NearRow, p: LatLng & { name: string }, i: number): CompareMapPlace => ({ id: `${r.id}:${i}`, name: r.kind === 'airport' || r.kind === 'flight' ? `✈ ${p.name}` : p.name.replace(/(\S{3,}) Shopping (Cent(re|er)|Mall|Plaza|Complex)$/i, '$1'), lat: p.lat, lng: p.lng, ...pinColour(r.kind), icon: KIND[r.kind].icon });
  const placesOf = (r: NearRow): CompareMapPlace[] => {
    const seen = new Set<string>();
    return (r.place ? [r.place] : r.own ?? []).flatMap((p, i) => (p && !seen.has(p.name) && seen.add(p.name) ? [pin(r, p, i)] : []));
  };
  const rowIds = rows.map((r) => r.id).join('|');
  // everything on the map to begin with; one place and its lines once a row is tapped
  const { places, lines, fit } = useMemo((): { places: CompareMapPlace[]; lines: { id: string; path: LatLng[]; color: string }[]; fit: LatLng[] } => {
    if (near != null) {
      // one of two hotels far apart: its own surroundings, with a line to the place tapped
      const mine = rows.flatMap((r) => (r.own?.[near] ? [{ r, p: r.own[near]! }] : []));
      const to = mine.find((m) => m.r.id === picked);
      const shown = to ? [to] : mine;
      return { places: shown.map(({ r, p }) => pin(r, p, near)), lines: to ? [{ id: 'own', path: [pins[near], to.p], color: pins[near].color }] : [], fit: [pins[near], ...shown.map((m) => m.p)] };
    }
    if (led?.place) {
      const to = led.place;
      const reach = Math.max(...pins.flatMap((a) => pins.map((b) => distanceKm(a, b))), ...pins.map((h) => distanceKm(h, to)));
      // the miles stand on their line; the map moves them to where no plate or name covers them
      const miles = pins.flatMap((h, i): CompareMapPlace[] => (led.km[i] != null ? [{ id: `mi:${h.id}`, name: dist(led.km[i]!), lat: h.lat + (to.lat - h.lat) * 0.5, lng: h.lng + (to.lng - h.lng) * 0.5, bg: h.color, ink: '#FFFFFF', mid: { from: h, to } }] : []));
      // the other places keep their round pictures where they cover nothing
      const rest = rows.filter((r) => r.id !== led.id && r.kind !== 'beach').flatMap(placesOf).filter((p) => [...pins, to, ...miles].every((h) => distanceKm(h, p) > reach * 0.16)).map((p) => ({ ...p, dot: true }));
      return {
        places: [...rest, ...placesOf(led), ...miles],
        lines: pins.map((h) => ({ id: h.id, path: [h, to], color: h.color })),
        fit: [...pins, to],
      };
    }
    if (!row) {
      // a narrow map has no room for the names too: there each place is its round picture from the list, and its name comes
      // when its box is tapped (Oliver, 27 Dec 2026: "so you can see where they are compared to the hotel")
      // (nor one right behind a hotel's plate, where only half of it could be read)
      const reach = Math.max(...pins.flatMap((a) => pins.map((b) => distanceKm(a, b))));
      const all = together ? rows.filter((r) => solo || r.kind !== 'beach').flatMap(placesOf).filter((p) => pins.every((h) => distanceKm(h, p) > reach * 0.1)).map((p) => (names ? p : { ...p, dot: true })) : [];
      // far apart: the way between them, with how far it is on the line
      const ways = together ? [] : pins.slice(1).map((h, i) => ({ id: `way:${i}`, path: greatCircle(pins[i], h) as LatLng[], color: '#FFFFFF', km: distanceKm(pins[i], h) }));
      const far = ways.map(({ id, path, km }): CompareMapPlace => {
        const from = path[Math.floor((path.length - 1) * 0.3)], to = path[Math.ceil((path.length - 1) * 0.7)], mid = path[Math.floor(path.length / 2)];
        return { id: `mi:${id}`, name: dist(km), lat: mid.lat, lng: mid.lng, bg: '#FFFFFF', ink: '#0F2B33', mid: { from, to } };
      });
      return {
        places: [...all, ...far],
        lines: ways.map(({ id, path, color }) => ({ id, path, color })),
        fit: [...pins, ...all.filter((p) => solo ? !p.id.startsWith('airport') : !p.id.startsWith('sight'))],
      };
    }
    const to = pins.map((_, i) => row.place ?? row.own?.[i] ?? null);
    return {
      places: placesOf(row),
      lines: pins.flatMap((h, i) => (to[i] ? [{ id: h.id, path: row.kind === 'flight' ? (greatCircle(to[i]!, h) as LatLng[]) : [h, to[i]!], color: h.color }] : [])),
      fit: [...pins, ...to.flatMap((p) => (p ? [p] : []))],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, led, near, picked, rowIds, pins, together, names, isDark]);
  const goTo = (i: number | null, id: string | null) => { selectionTick(); setNear({ i, of: these }); setPicked(id); };

  const ink = colors.inkPrimary;
  const sub = colors.inkSecondary;
  const line = isDark ? '#342B24' : '#E9DDCF';
  const pairs = pins.flatMap((a, i) => pins.slice(i + 1).map((b) => ({ a, b, km: distanceKm(a, b), fly: together ? null : flightBetween(a, b) })));
  const title = solo ? t('Around {hotel}', { hotel: pins[0].name }) : pins.length === 3 ? t('Where the three hotels are') : t('Where the two hotels are');
  const body = (
    <>
      {/* the hotels, in the colours of their lines */}
      {solo || (!heads && together) ? null : <View style={styles.cols}>
        {pins.map((h, i) => (
          <Pressable
            key={h.id}
            disabled={together}
            accessibilityRole={together ? undefined : 'button'}
            accessibilityLabel={together ? h.name : t('Show {hotel} on the map', { hotel: h.name })}
            onPress={() => goTo(near === i ? null : i, null)}
            style={[styles.head, { borderTopColor: h.color, backgroundColor: near === i ? (isDark ? '#3A2F26' : '#FFE9DC') : colors.bgWhite }]}
          >
            <BrandPlate brand={hotels[i].brand} hotelId={h.id} height={16} maxWidth={78} />
            <Text style={[styles.headName, { color: ink }]}>{h.name}</Text>
            {together ? null : <Text style={{ color: sub, fontSize: 12.5, lineHeight: 16 }}>{[hotels[i].location, hotels[i].country].filter((x, n, l) => x && l.indexOf(x) === n).join(', ')}</Text>}
          </Pressable>
        ))}
      </View>}
      {together ? null : (
        <Text style={{ color: sub, fontSize: 14, lineHeight: 19 }}>
          {near != null ? t('Tap {hotel} again to see them all.', { hotel: pins[near].name }) : t('These are far apart, so each one is measured to its own airport, town, shops and beach. Tap a hotel to fly to it.')}
        </Text>
      )}
      {rows.filter((r) => !solo || r.km[0] != null).map((r) => {
        const k = KIND[r.kind];
        // far apart, a row has a place for each hotel, so it is the cells that go to the map
        const byCell = !together && !r.place;
        const on = r.id === (led?.id ?? picked) && !byCell;
        const name = r.kind === 'flight' ? t('Flight from {place}', { place: r.place!.name }) : r.place?.name ?? null;
        return (
          <PressableBounce
            key={r.id}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${name ?? t(k.label)}. ${pins.map((h, i) => (r.km[i] != null ? `${h.name} ${dist(r.km[i]!)}` : '')).join(', ')}`}
            disabled={byCell}
            onPress={() => goTo(null, on && !led ? null : r.id)}
            style={[styles.row, { backgroundColor: colors.bgWhite, borderColor: on ? '#E8501A' : line, borderWidth: on ? 2 : 1, padding: on ? 11 : 12 }]}
          >
            <View style={styles.rowTop}>
              {r.photo ? <Image source={{ uri: r.photo }} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" /> : <KindIcon kind={r.kind} size={17} style={styles.icon} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.rowName, { color: ink }]}>{name ?? t(k.label)}</Text>
                {solo ? <Text style={[styles.rowKind, { color: sub, fontSize: 15 }]}>{[r.place ? t(k.label) : r.own?.[0]?.name, r.km[0] != null ? dist(r.km[0]) : null].filter(Boolean).join(' · ')}</Text> : name && r.kind !== 'flight' ? <Text style={[styles.rowKind, { color: sub }]}>{t(k.label)}</Text> : null}
              </View>
              {byCell ? null : (
                <View style={[styles.show, { backgroundColor: on ? '#E8501A' : isDark ? '#3A2F26' : '#FFE9DC' }]}>
                  <Ionicons name={on ? (led ? 'checkmark' : 'close') : 'location'} size={14} color={on ? '#FFFFFF' : isDark ? '#FFB08F' : '#B93A0C'} />
                  <Text style={{ color: on ? '#FFFFFF' : isDark ? '#FFB08F' : '#B93A0C', fontSize: 14, fontWeight: '800' }}>{on ? (led ? t('On the map') : t('Show all')) : t('Show on map')}</Text>
                </View>
              )}
            </View>
            {solo ? null : <View style={styles.cols}>
              {pins.map((h, i) => {
                const win = r.closest.includes(i);
                const value = r.minutes ? (r.minutes[i] != null ? flightTime(r.minutes[i]!) : t('None')) : r.km[i] != null ? dist(r.km[i]!) : t('None near');
                const at = byCell && near === i && picked === r.id;
                return (
                  <Pressable key={h.id} disabled={!byCell || r.km[i] == null} onPress={() => goTo(i, at ? null : r.id)} accessibilityRole={byCell ? 'button' : undefined} style={[styles.cell, { borderWidth: 2, borderColor: at ? ink : 'transparent', backgroundColor: win ? h.color : isDark ? '#2B2521' : '#F6EFE6' }]}>
                    {byCell && r.km[i] != null ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' }}>
                        <Ionicons name={at ? 'close' : 'location'} size={15} color={win ? '#FFFFFF' : isDark ? '#FFB08F' : '#B93A0C'} />
                        <Text style={[styles.km, { color: win ? '#FFFFFF' : ink, flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
                      </View>
                    ) : <Text style={[styles.km, { color: win ? '#FFFFFF' : ink }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>}
                    {!r.place && r.own?.[i] ? <Text style={[styles.own, { color: win ? '#FFFFFF' : sub }]}>{r.own[i]!.name}</Text> : null}
                    {win ? <Text style={styles.closest}>{r.minutes ? t('Shortest') : r.closest.length > 1 ? t('Joint closest') : t('Closest')}</Text> : null}
                  </Pressable>
                );
              })}
            </View>}
          </PressableBounce>
        );
      })}
      {loading ? (
        <View style={styles.wait}><ActivityIndicator color={colors.accent} /><Text style={{ color: sub, fontSize: 14 }}>{t('Finding the town, shops and sights')}</Text></View>
      ) : null}
      {failed ? (
        <Pressable accessibilityRole="button" onPress={retry} style={[styles.wait, { borderRadius: 14, backgroundColor: colors.bgWhite }]}>
          <Ionicons name="refresh" size={17} color={colors.accent} />
          <Text style={{ color: ink, fontSize: 14, fontWeight: '700', flexShrink: 1 }}>{t("Some places didn't load. Tap to try again")}</Text>
        </Pressable>
      ) : null}
      {solo ? null : <View style={[styles.row, { backgroundColor: colors.bgWhite, borderColor: line, borderWidth: 1, padding: 12, gap: 8 }]}>
        <Text style={[styles.rowName, { color: ink }]}>{t('From one hotel to another')}</Text>
        {pairs.map((p) => (
          <View key={p.a.id + p.b.id} style={styles.pair}>
            <Text style={{ flex: 1, color: sub, fontSize: 14, lineHeight: 19 }}>{t('{a} to {b}', { a: p.a.name, b: p.b.name })}</Text>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: ink, fontSize: 15, fontWeight: '800' }}>{dist(p.km)}</Text>
              {p.fly ? <Text style={{ color: sub, fontSize: 12.5 }}>{t('{time} flight', { time: flightTime(p.fly) })}</Text> : null}
            </View>
          </View>
        ))}
      </View>}
      <Text style={{ color: sub, fontSize: 12.5, lineHeight: 17 }}>{together ? t('Distances are in a straight line, so the drive is a little longer. Places from OpenStreetMap and Wikipedia.') : t('Distances are in a straight line. Flight times are estimates for a direct flight; many routes need a change. Places from OpenStreetMap.')}</Text>
    </>
  );
  // one box a place: its picture and each hotel's miles in the colour of its line. A tap moves the lines there
  const spots = rows.filter((r) => r.place && r.kind !== 'flight' && r.kind !== 'beach').filter((r, i, l) => l.findIndex((q) => q.kind === r.kind) === i).slice(0, 4);
  const stripOf = (named: boolean) => !led ? null : (
    <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
      {spots.map((r) => {
        const on = r.id === led.id;
        return (
          <PressableBounce key={r.id} scaleTo={0.95} wrapStyle={{ flex: 1, minWidth: 0 }} onPress={() => goTo(null, r.id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${r.place!.name}. ${pins.map((h, i) => (r.km[i] != null ? `${h.name} ${dist(r.km[i]!)}` : '')).join(', ')}`} style={{ flexGrow: 1, borderRadius: 16, borderWidth: 2, borderColor: on ? '#E8501A' : 'transparent', backgroundColor: isDark ? '#1B1714' : '#F6EFE6', paddingVertical: 7, alignItems: 'center', gap: 2 }}>
            <Ionicons name={KIND[r.kind].icon} size={18} color={ink} />
            {named ? <Text style={{ flexGrow: 1, fontSize: 13.5, lineHeight: 17, fontWeight: '700', color: ink, textAlign: 'center' }} numberOfLines={3} maxFontSizeMultiplier={1.1}>{r.place!.name}</Text> : null}
            {pins.map((h, i) => <Text key={h.id} style={{ fontSize: 14, lineHeight: 18, fontWeight: '800', color: isDark ? HOTEL_NIGHT[i] : h.color }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{r.km[i] != null ? dist(r.km[i]!) : '–'}</Text>)}
          </PressableBounce>
        );
      })}
    </View>
  );
  return { title, body, places, lines, fit, together, picked, near, strip: stripOf(false), named: stripOf(true) };
}

/** Android's Back inside the sheet: true when there was a full-screen map to make small again */
type Inner = (() => boolean) | null;

function Sheet({ hotels, pins, onClose, pick = null, inner }: { hotels: Hotel[]; pins: CompareMapHotel[]; onClose: () => void; pick?: string | null; inner: React.RefObject<Inner> }) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  // Measured here, not asked of the system: on Oliver's open iPhone Duo this sheet was given the size of a narrow screen
  // (27 Dec 2026), so it drew the phone layout and left the places off the map.
  const [mapFull, setMapFull] = useState(false);
  useImperativeHandle(inner, () => () => {
    if (Platform.OS !== 'android' || !mapFull) return false;
    setMapFull(false);
    return true;
  }, [mapFull]);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const { width, height } = box ?? { width: 0, height: 0 };
  const wide = width >= 640 && width > height;
  // wide: the clock stands on the list, a light page by day, so it is dark there and the map starts under it (it was white on
  // white). Upright the map is behind it, and that is always the satellite picture. A folded Duo keeps its clock at the side.
  const clock = wide && !isDark ? 'dark' : 'light';
  useOverlayStatusBar(true, clock);
  const { hinge } = useFoldablePosture();
  const barAtSide = hinge != null && insets.right > 40 ? insets.right : 0;
  const { title, body, places, lines, fit } = useDistances({ hotels, pins, pick, names: wide });
  const mapTop = wide ? 0 : insets.top;

  const panel = (
    <ScrollView
      style={{ flex: 1 }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ padding: 16, paddingTop: wide ? Math.max(insets.top, 14) + 54 : 16, paddingLeft: 16 + insets.left, paddingRight: 16 + (wide ? 0 : insets.right), paddingBottom: insets.bottom + 24, gap: 12 }}
    >
      <Text style={[styles.title, { color: colors.inkPrimary }]}>{title}</Text>
      {body}
    </ScrollView>
  );
  const map = (
    <View style={mapFull ? { flex: 1 } : wide ? { flex: 1, marginTop: insets.top, marginRight: barAtSide } : { height: Math.round(height * 0.44) }}>
      <CompareMap hotels={pins} places={places} lines={lines} fit={fit} isDark={isDark} coverTop={mapTop} />
    </View>
  );
  return (
    <View
      style={{ flex: 1, backgroundColor: colors.sand, flexDirection: wide ? 'row' : 'column' }}
      onLayout={(e) => {
        const l = e.nativeEvent.layout;
        setBox((o) => (o && Math.abs(o.width - l.width) < 1 && Math.abs(o.height - l.height) < 1 ? o : { width: l.width, height: l.height }));
      }}
    >
      <StatusBar style={clock} />
      {wide && !mapFull ? <View style={{ width: Math.min(430, Math.round(width * 0.46)) + insets.left }}>{panel}</View> : null}
      {box ? map : null}
      {wide || !box || mapFull ? null : panel}
      <MapSizeButton full={mapFull} onPress={() => setMapFull((v) => !v)} style={{ position: 'absolute', top: Math.max(insets.top, 14) - 2, left: 70 + insets.left }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose} hitSlop={10} style={[styles.close, { top: Math.max(insets.top, 14), left: 14 + insets.left }]}>
        <Ionicons name="close" size={22} color="#1B1A17" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', borderWidth: 1 },
  cardMap: { height: 220, overflow: 'hidden', backgroundColor: '#2C4A3E' },
  floatBox: { position: 'absolute', borderRadius: 22, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  cardTitle: { fontSize: 17, fontWeight: '800' },
  cardSub: { fontSize: 13.5, lineHeight: 18, marginTop: 2 },
  cardGo: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800' },
  cols: { flexDirection: 'row', gap: 8 },
  head: { flex: 1, borderTopWidth: 5, borderRadius: 14, padding: 10, gap: 6, justifyContent: 'space-between' },
  headName: { fontSize: 13.5, fontWeight: '800', lineHeight: 17 },
  row: { borderRadius: 18, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  show: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32, paddingHorizontal: 11, borderRadius: 16 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 52, height: 44, borderRadius: 12 },
  rowName: { fontSize: 16, fontWeight: '800', lineHeight: 20 },
  rowKind: { fontSize: 13, marginTop: 1 },
  cell: { flex: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  km: { fontSize: 17, fontWeight: '900' },
  own: { fontSize: 11.5, textAlign: 'center', lineHeight: 14, marginTop: 2 },
  closest: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', marginTop: 1 },
  wait: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 14 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  close: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 6 },
});
