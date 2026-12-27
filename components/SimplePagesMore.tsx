/**
 * The simple Map, Flights, Watch, Deals, Holiday dates, Brands and awards, and Road trip (Oliver, 27 Dec 2026: "simpler
 * page designs for all the other pages as well ... literally every single other page"), from drawings sent first. The
 * hotel page stays full: "they are meant to have all that information". Parts and rules: components/SimplePages.tsx.
 */
import { router, Stack, useFocusEffect, useSegments } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { airportCountry } from '../lib/airports';
import { openExternalUrl } from '../lib/api';
import { AWARD_LISTS, awardList, type AwardListId } from '../lib/awards';
import { dayMonth } from '../lib/priceYear';
import { calendarDaysUntil } from '../lib/countdown';
import { countryPhotoOnline } from '../lib/countryPhotos';
import { exactDatesKey, holidayDates, type QuickDateKey } from '../lib/dates';
import { lightImpact } from '../lib/haptics';
import { homeAreaNow, loadHomeArea, type HomeArea } from '../lib/homeArea';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { t } from '../lib/i18n';
import { useAndroidBarSpace, useRailInsets, useSideInsetStyle } from '../lib/layout';
import { routes } from '../lib/nav';
import { isoForCountry } from '../lib/regionFlags';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { ROAD_PHOTOS } from '../lib/roadPhotos';
import { useSafeAreaInsets } from '../lib/safeArea';
import { computeStayOdds } from '../lib/scoring';
import { stepIn, type SimplePageKey } from '../lib/simpleHome';
import { useStayOdds, type TripCollection } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel, VideoItem } from '../lib/types';
import { onMapInsetChange, setMapBottomInset } from '../lib/widgetSync';
import { hotelsInVideo } from '../lib/videoMatch';
import { BrandPlate } from './BrandPlate';
import { DateRangePicker } from './DateRangePicker';
import { mapKitSafeArea } from './map/MapKitSafeProbe';
import { NativeHotelMap } from './map/NativeHotelMap';
import type { MapCameraState, NativeHotelMapHandle } from './map/types';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { FullButton, WatchPill } from './SimplePageBar';
import { GLOBE, NextFlightChoice, useLooseFlight } from './SimpleHome';
import { BigButton, Choice, findHotels, GAP, guest, odds, openHotel, Search, sharpFace, SimplePage } from './SimplePages';
import { noWatchHeader, watchHeader } from './WatchHeader';
import { FlightIslandCard, useNextFlight } from './WideHome';
import { YouTubeFrame } from './video/YouTubeFrame';
import { youtubeId } from './video/youtube';

const IOS = Platform.OS === 'ios';
const RED = '#DC2626';
const DAY = 24 * 3600000;

/** Opened over the tabs, not one of them: Watch, Deals and Holidays are both (Android tablets and open foldables have the tabs). */
function useOver(): boolean {
  const segments = useSegments();
  return IOS || (segments[0] as string) !== '(tabs)';
}

/** The header of a simple page opened over the tabs: Back and Watch, no title (the question under it is the title). */
export function PushedHead({ noWatch }: { noWatch?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const side = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  return (
    <Stack.Screen
      options={{
        title: '',
        headerBackTitle: 'Back',
        headerShown: true,
        headerTransparent: false,
        headerStyle: { backgroundColor: colors.sand },
        headerShadowVisible: false,
        headerTintColor: isDark ? '#FFFFFF' : colors.accent,
        contentStyle: { backgroundColor: colors.sand, ...side, ...(IOS ? null : { paddingBottom: insets.bottom }) },
        ...(noWatch ? noWatchHeader : watchHeader),
      }}
    />
  );
}

/** Puts a full page's own header back after the simple one, for pages that take theirs from app/_layout.tsx. */
export function FullHead({ title }: { title: string }) {
  const { colors } = useThemeColors();
  const side = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  return <Stack.Screen options={{ title, headerBackTitle: 'Back', headerStyle: { backgroundColor: colors.bgWhite }, contentStyle: { backgroundColor: colors.bgCanvas, ...side, ...(IOS ? null : { paddingBottom: insets.bottom }) } }} />;
}

/** Opens the full page on one thing: a page of its own over this one, or (a tab) this tab's full page. */
function go(page: SimplePageKey, params: Record<string, string>, path?: string) {
  if (path) {
    router.push({ pathname: path, params } as never);
    return;
  }
  router.setParams(params as never);
  stepIn(page);
}

export const region = (k: string) => {
  const iso = isoForCountry(k.replace(/-/g, ' '));
  return { photo: REGIONAL_PHOTO_ASSETS[k], tiny: HOME_TINY[k], backup: iso ? countryPhotoOnline(iso) : undefined };
};

/** Four photos, two by two; side by side when the screen is much wider than it is tall. */
function Four({ kids, w, room, min = 380 }: { kids: React.ReactNode[]; w: number; room: number; min?: number }) {
  const h = Math.max(w > room * 1.9 ? 300 : min, room);
  if (w > h * 1.9) return <View style={{ height: h, flexDirection: 'row', gap: GAP }}>{kids}</View>;
  return (
    <View style={{ height: h, gap: GAP }}>
      {[0, 2].map((i) => <View key={i} style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{kids.slice(i, i + 2)}</View>)}
    </View>
  );
}

// ------------------------------------------------------------------ Map

const lngGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
export function SimpleMap() {
  const { colors, isDark } = useThemeColors();
  const { hotels } = useStayOdds();
  const insets = useSafeAreaInsets();
  const rail = useRailInsets();
  const bar = useAndroidBarSpace();
  const { width, height } = useWindowDimensions();
  const map = useRef<NativeHotelMapHandle | null>(null);
  const [home, setHome] = useState<HomeArea | null | undefined>(() => homeAreaNow());
  useEffect(() => {
    if (home !== undefined || !hotels.length) return undefined;
    let on = true;
    void loadHomeArea(hotels).then((a) => on && setHome(a));
    const id = setTimeout(() => on && setHome((c) => (c === undefined ? null : c)), 600);
    return () => {
      on = false;
      clearTimeout(id);
    };
  }, [home, hotels]);
  const placed = useMemo(
    () => hotels.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (Math.abs(h.lat) > 0.01 || Math.abs(h.lng) > 0.01)).sort((a, b) => odds(b) - odds(a) || guest(b) - guest(a)),
    [hotels]
  );
  const top = Math.max(insets.top, 20) + 4;
  const bottom = IOS ? insets.bottom + (insets.left > 40 || insets.right > 40 ? 12 : 62) : bar > 0 ? bar + 2 : Math.max(insets.bottom, 12) + 8;
  const [topH, setTopH] = useState(110);
  const [cardH, setCardH] = useState(166);
  const wide = width - rail.left - rail.right >= 600;
  // on a wide screen the search and the card stand down the left side, and the rest is map from top to bottom
  const cover = wide ? { top: top + 6, bottom: bottom + 6, left: rail.left + 16 + 440, right: rail.right + 12 } : { top: top + topH, bottom: bottom + cardH, left: rail.left + 12, right: rail.right + 12 };
  // the native map keeps its middle, and Apple's Legal mark, above our card: every Apple map shares this one number, so
  // it is said again each time the page is in front
  const clear = Math.max(0, Math.round(bottom + cardH - (mapKitSafeArea()?.bottom ?? insets.bottom)));
  useFocusEffect(
    useCallback(() => {
      setMapBottomInset(clear);
      return onMapInsetChange((v) => {
        if (v !== clear) setTimeout(() => setMapBottomInset(clear), 0);
      });
    }, [clear])
  );
  const [cam, setCam] = useState<MapCameraState | null>(null);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const found = useMemo(() => (q ? findHotels(placed, q).slice(0, 40) : null), [placed, q]);
  const at = cam ?? (home ? { latitude: home.latitude, longitude: home.longitude, zoom: home.zoom } : { latitude: 25, longitude: 20, zoom: 1.6 });
  // The best of this part of the map, by where each one really is on the screen: the map knows that (Apple's own report
  // of what it shows is out by half a screen when panels cover it). Kept apart, so every name can be read and tapped.
  const [shown, setShown] = useState<Hotel[]>([]);
  const [middle, setMiddle] = useState<Hotel | undefined>();
  // the side column covers the left of a wide map: the first place is slid over to the part you can see
  const slid = useRef(false);
  const camKey = `${at.latitude},${at.longitude},${at.zoom}`;
  useEffect(() => {
    let tries = 0;
    let id: ReturnType<typeof setTimeout>;
    const pick = () => {
      const project = map.current?.project;
      if (!project?.(at.latitude, at.longitude)) {
        if (tries++ < 12) id = setTimeout(pick, 250);
        return;
      }
      if (wide && !slid.current && home) {
        slid.current = true;
        map.current?.flyToCoordinates?.(home.latitude, home.longitude, at.zoom);
        id = setTimeout(pick, 1000);
        return;
      }
      const out: { h: Hotel; x: number; y: number }[] = [];
      for (const h of found ?? placed) {
        const p = project(h.lat, h.lng);
        // its name stands above it, so it needs room over it and to both sides
        if (!p || p.x < (wide ? cover.left : rail.left) + 100 || p.x > width - rail.right - 100 || p.y < cover.top + 72 || p.y > height - cover.bottom - 14) continue;
        if (out.some((o) => Math.abs(o.y - p.y) < 66 && Math.abs(o.x - p.x) < 215)) continue;
        out.push({ h, ...p });
        if (out.length >= (found ? 24 : 12)) break;
      }
      setShown(out.map((o) => o.h));
      // nothing tapped yet: the one nearest the middle of what you can see
      const mx = (cover.left + width - cover.right) / 2;
      const my = (cover.top + height - cover.bottom) / 2;
      setMiddle([...out].sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0]?.h);
    };
    id = setTimeout(pick, 120);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, found, camKey, width, height, rail.left, rail.right, cover.top, cover.bottom]);
  const sel = shown.find((h) => h.id === picked) ?? (picked ? placed.find((h) => h.id === picked) : undefined) ?? middle ?? found?.[0];
  const pins = useMemo(() => (sel && !shown.includes(sel) ? [...shown, sel] : shown), [shown, sel]);
  const score = useMemo(() => new Map(pins.map((h) => [h.id, computeStayOdds(h).greatStayOdds ?? null])), [pins]);
  // only once the map has come to rest, so the pins do not jump about under a finger
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (rest.current) clearTimeout(rest.current); }, []);
  const moved = (c: MapCameraState) => {
    if (rest.current) clearTimeout(rest.current);
    rest.current = setTimeout(() => setCam(c), 350);
  };
  const ask = (x: string) => {
    setQ(x);
    setPicked(null);
    const list = x ? findHotels(placed, x).slice(0, 40) : [];
    if (!list.length) return;
    // most of them: one far away hotel must not zoom the map out to the world
    const mid = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
    const c = { lat: mid(list.map((h) => h.lat)), lng: mid(list.map((h) => h.lng)) };
    const near = [...list].sort((a, b) => Math.hypot(a.lat - c.lat, lngGap(a.lng, c.lng)) - Math.hypot(b.lat - c.lat, lngGap(b.lng, c.lng))).slice(0, Math.max(1, Math.ceil(list.length * 0.85)));
    const la = near.map((h) => h.lat);
    const ln = near.map((h) => h.lng);
    setPicked(list[0].id);
    map.current?.flyToBounds({ minLat: Math.min(...la) - 0.02, maxLat: Math.max(...la) + 0.02, minLng: Math.min(...ln) - 0.02, maxLng: Math.max(...ln) + 0.02 });
  };
  const o = sel ? computeStayOdds(sel).greatStayOdds : null;
  const none = Boolean(q) && !found?.length;
  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }}>
      {home === undefined ? null : (
        <View style={StyleSheet.absoluteFill}>
          <NativeHotelMap
            ref={map}
            hotels={pins}
            selectedId={sel?.id ?? null}
            onSelect={setPicked}
            colorFor={(h) => (h.id === sel?.id ? '#EA580C' : '#2B2521')}
            pinKind={(h) => (h.id === sel?.id ? 'ours' : 'global')}
            scoreFor={(h) => score.get(h.id) ?? null}
            bounds={{ minLat: -40, maxLat: 62, minLng: -120, maxLng: 150 }}
            initialCamera={home}
            onCameraMove={moved}
            mapStyle="standard"
            coverInsets={cover}
          />
        </View>
      )}
      <View pointerEvents="box-none" onLayout={(e) => setTopH(Math.round(e.nativeEvent.layout.height))} style={{ position: 'absolute', top, left: rail.left + 16, right: rail.right + 16, maxWidth: wide ? 440 : undefined, gap: 10 }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingRight: IOS && !wide ? 56 : 0 }}>
          <View style={[st.chip, { backgroundColor: colors.sand }]}>
            <Text style={{ fontSize: 25, lineHeight: 31, fontWeight: '900', letterSpacing: -0.5, color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{t('Where to?')}</Text>
          </View>
          {IOS ? null : <WatchPill />}
        </View>
        <Search key={q} start={q} placeholder={t('A place or a hotel')} onGo={ask} />
        {none ? <View style={[st.chip, { backgroundColor: colors.sand, alignSelf: 'flex-start' }]}><Text style={{ fontSize: 16, fontWeight: '700', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t('No hotels match that. Try just the place, like Bali.')}</Text></View> : null}
      </View>
      <View pointerEvents="box-none" onLayout={(e) => setCardH(Math.round(e.nativeEvent.layout.height))} style={{ position: 'absolute', bottom, left: rail.left + 16, right: rail.right + 16, maxWidth: wide ? 440 : undefined, gap: 10 }}>
        {sel ? (
          <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); openHotel(sel.id); }} accessibilityRole="button" accessibilityLabel={[sel.name, sel.location, o != null ? `${Math.round(o)}%` : ''].filter(Boolean).join('. ')} style={[st.hotel, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF' }]}>
            <HotelThumb h={sel} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ fontSize: 19, lineHeight: 23, fontWeight: '900', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} numberOfLines={2}>{sel.name}</Text>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3} numberOfLines={1}>{sel.location || sel.country}</Text>
            </View>
            {o != null ? <Text style={{ fontSize: 28, fontWeight: '900', color: isDark ? '#FF8B5E' : '#D9480F' }} maxFontSizeMultiplier={1.2}>{`${Math.round(o)}%`}</Text> : null}
          </PressableBounce>
        ) : null}
        <FullButton page="map" solid />
      </View>
    </View>
  );
}

function HotelThumb({ h }: { h: Hotel }) {
  const f = sharpFace(h.id, h.thumbnail);
  return <Image source={f.photo} placeholder={f.tiny as never} placeholderContentFit="cover" style={{ width: 84, height: 84, borderRadius: 16, backgroundColor: '#2B2521' }} contentFit="cover" cachePolicy="memory-disk" />;
}

// ------------------------------------------------------------------ Flights

export function SimpleFlights() {
  const { hotels, tripCollections } = useStayOdds();
  const trip = useNextFlight(tripCollections);
  const loose = useLooseFlight();
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => setNow(Date.now()), []));
  const mine = trip && !trip.demo ? trip : null;
  const next = mine && loose ? (loose.at < mine.at ? loose : mine) : (mine ?? loose);
  const soon = next && next.at - now < DAY ? next : null;
  const to = next ? airportCountry((next.leg.toCode || '').toUpperCase()) : null;
  const pick = (a: string, b: string) => region(isoForCountry(a.replace(/-/g, ' ')) === to ? b : a);
  const open = (params: Record<string, string>) => go('flights', params, '/flights');
  const add = () => open({ add: '1' });
  const flight = () => next && open({ carrier: next.leg.carrier || '', date: next.leg.date || '' });
  const family = <Choice key="fam" title={t("Family's flights")} sub={t('Follow someone home')} {...pick('indonesia', 'thailand')} onPress={() => open({ tab: 'family' })} />;
  const passport = <Choice key="pass" title={t('Passport')} sub={t('Everywhere you have flown')} {...pick('japan', 'greece')} onPress={() => open({ tab: 'passport' })} />;
  return (
    <>
      <PushedHead />
      <SimplePage page="flights" pushed noWatch question={next ? t('Your next flight') : t('Where are you flying?')} below={<BigButton icon="add" title={t('Add a flight')} onPress={add} />}>
        {({ w, room }) => {
          const side = w >= 600 && w > room * 1.1;
          const h = Math.max(side ? 340 : 440, room);
          const big = soon ? (
            <FlightIslandCard hotels={hotels} trip={tripCollections.find((x) => x.id === soon.tripId) ?? ({ id: '', name: '', hotelIds: [] } as unknown as TripCollection)} next={soon} onOpen={flight} fill={side} hideRing={w < 600} marginBottom={0} />
          ) : next ? (
            <NextFlightChoice f={next} big onPress={flight} />
          ) : (
            <Choice big title={t('Add your flight')} sub={t('Gate, delays and landing time')} photo={GLOBE} tiny={HOME_TINY.globe} backup={countryPhotoOnline('globe')} onPress={add} />
          );
          return (
            <View style={{ minHeight: h, height: soon && !side ? undefined : h, flexDirection: side ? 'row' : 'column', gap: GAP }}>
              <View style={soon && !side ? undefined : { flex: 1.4 }}>{big}</View>
              <View style={{ flex: 1, minHeight: side ? undefined : 170, flexDirection: side ? 'column' : 'row', gap: GAP }}>{family}{passport}</View>
            </View>
          );
        }}
      </SimplePage>
    </>
  );
}

// ------------------------------------------------------------------ Watch

/** "Cocana Resort & Spa" is "Cocana Resort" under a small picture */
const filmName = (n: string) => {
  const short = n.split(/ & |, /)[0];
  return short.length > 20 ? short.replace(/( Clifftop| Luxury| Beach)?( Resort| Hotel| Villas?)$/, '') : short;
};

export function SimpleWatch() {
  const over = useOver();
  const { videos, hotels } = useStayOdds();
  const { colors } = useThemeColors();
  const [current, setCurrent] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const films = useMemo(() => {
    const list = videos.filter((v) => youtubeId(v.url)).slice(0, 9);
    return list.map((v) => {
      const hs = hotelsInVideo(v, hotels);
      return { v, name: hs.length === 1 ? filmName(hs[0].name) : v.title };
    });
  }, [videos, hotels]);
  const big = films.find((f) => f.v.id === current) ?? films[0];
  const rest = films.filter((f) => f !== big);
  const play = (v: VideoItem) => {
    lightImpact();
    setCurrent(v.id);
    setPlaying(true);
  };
  // the whole picture, always 16 by 9, with nothing on top: the words on our thumbnails run to every edge (Oliver, 27 Dec
  // 2026: "it shows cut off thumbnails. Find a way to show full thumbnails")
  const film = (f: (typeof films)[number], large: boolean) => (
    <View key={f.v.id} style={{ gap: 6 }}>
      <View style={[st.film, { borderRadius: large ? 22 : 16 }]}>
        {large && playing ? <YouTubeFrame key={f.v.id} id={youtubeId(f.v.url) as string} /> : (
          <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={() => play(f.v)} accessibilityRole="button" accessibilityLabel={`${t('Play')}. ${f.name}`}>
            <Image source={{ uri: f.v.thumbnail }} placeholder={f.v.fallbackThumbnail ? { uri: f.v.fallbackThumbnail } : undefined} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          </PressableBounce>
        )}
      </View>
      <PressableBounce scaleTo={0.98} onPress={() => play(f.v)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: large ? 9 : 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name="play-circle" size={large ? 32 : 21} color={RED} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: large ? 20 : 15.5, lineHeight: large ? 24 : 19, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} numberOfLines={large ? 2 : 1} adjustsFontSizeToFit={!large} minimumFontScale={0.82}>{f.name}</Text>
          <Text style={{ fontSize: large ? 15.5 : 14, lineHeight: large ? 20 : 18, fontWeight: '600', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3} numberOfLines={1}>{[large ? f.v.location : f.v.location?.split(',').slice(0, 2).join(',').replace(/, Indonesia$/, ''), large && f === films[0] ? t('Our newest film') : ''].filter(Boolean).join(' · ')}</Text>
        </View>
      </PressableBounce>
    </View>
  );
  const cap = (large: boolean) => (large ? 54 : 44);
  const grid = (list: typeof films, cols: number, w: number) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {list.map((f) => <View key={f.v.id} style={{ width: Math.floor((w - GAP * (cols - 1)) / cols) }}>{film(f, false)}</View>)}
    </View>
  );
  const fits = (h: number, w: number, cols: number) => Math.max(1, Math.floor((h + GAP) / ((w - GAP * (cols - 1)) / cols / (16 / 9) + cap(false) + GAP)));
  return (
    <>
      {over ? <PushedHead noWatch /> : null}
      <SimplePage page="watch" pushed={over} noWatch question={t('Watch before you book')} below={<BigButton icon="logo-youtube" colour={RED} title={t('Subscribe on YouTube')} onPress={() => openExternalUrl('https://www.youtube.com/@TheUnchartedItinerary?sub_confirmation=1')} />}>
        {({ w, room }) => {
          if (!big) return <View style={{ height: Math.max(200, room) }} />;
          if (w >= 600 && w > room) {
            // sideways: the big film with two under it, the others down the side
            // the side films are as wide as makes a whole number of them fill the height
            const sized = [1, 2, 3, 4].map((n) => ((room + GAP) / n - GAP - 6 - cap(false)) * (16 / 9));
            const right = Math.floor(sized.find((x) => x <= w * 0.38 && x >= w * 0.24) ?? w * 0.36);
            const left = w - right - GAP;
            const under = room - left / (16 / 9) - cap(true) - GAP;
            const two = under > left / 2 / (16 / 9) + cap(false) - 20 ? 2 : 0;
            return (
              <View style={{ flexDirection: 'row', gap: GAP, minHeight: room }}>
                <View style={{ width: left, gap: GAP }}>{film(big, true)}{two ? grid(rest.slice(0, two), 2, left) : null}</View>
                <View style={{ width: right }}>{grid(rest.slice(two, two + fits(room, right, 1)), 1, right)}</View>
              </View>
            );
          }
          const cols = w >= 600 ? 3 : 2;
          // a row that is only just too tall still goes in: a short scroll is better than an empty strip
          const rows = Math.min(3, Math.max(w >= 600 ? 1 : 2, fits(room - w / (16 / 9) - cap(true) - GAP + (w >= 600 ? 60 : 0), w, cols)));
          return <View style={{ gap: GAP, minHeight: room }}>{film(big, true)}{grid(rest.slice(0, rows * cols), cols, w)}</View>;
        }}
      </SimplePage>
    </>
  );
}

// ------------------------------------------------------------------ Holiday dates

const HOLIDAY_PHOTOS: Partial<Record<QuickDateKey, string>> = { christmas: 'austria', newyear: 'australia', easter: 'italy', valentines: 'french-polynesia' };

export function SimpleHolidays() {
  const over = useOver();
  const [own, setOwn] = useState(false);
  // the soonest first
  const list = useMemo(() => holidayDates().filter((d) => HOLIDAY_PHOTOS[d.key]).sort((a, b) => a.checkin.localeCompare(b.checkin)), []);
  const open = (when: string) => go('holidays', { when }, over ? '/holiday-dates' : undefined);
  return (
    <>
      {over ? <PushedHead /> : null}
      <SimplePage page="holidays" pushed={over} noWatch={over} question={t('When are you going?')} below={<BigButton icon="calendar" title={t('Pick my own dates')} onPress={() => setOwn(true)} />}>
        {({ w, room }) => (
          <Four
            w={w}
            room={room}
            kids={list.map((d) => {
              const n = calendarDaysUntil(d.checkin);
              return (
                <Choice
                  key={d.key}
                  title={t(d.label)}
                  sub={t('{0} to {1}', { 0: dayMonth(d.checkin), 1: dayMonth(d.checkout) })}
                  badge={n == null || n > 99 ? undefined : n <= 0 ? t('Now') : n === 1 ? t('Tomorrow') : t('In {0} days', { 0: n })}
                  {...region(HOLIDAY_PHOTOS[d.key] as string)}
                  onPress={() => open(d.key)}
                />
              );
            })}
          />
        )}
      </SimplePage>
      <DateRangePicker visible={own} onClose={() => setOwn(false)} onDone={(a, b) => { setOwn(false); open(exactDatesKey(a, b)); }} />
    </>
  );
}

// ------------------------------------------------------------------ Deals

export function SimpleDeals() {
  const over = useOver();
  const open = (params: Record<string, string>) => go('deals', { shelf: '', find: '', ...params }, over ? '/offers' : undefined);
  return (
    <>
      {over ? <PushedHead /> : null}
      <SimplePage page="deals" pushed={over} noWatch={over} question={t('Things we really use')}>
        {({ w, room }) => (
          <Four
            w={w}
            room={room}
            kids={[
              <Choice key="data" title={t('Phone data')} sub={t('eSIMs, with a code')} {...region('hong-kong')} onPress={() => open({ find: 'esim' })} />,
              <Choice key="points" title={t('Points and cards')} sub={t('Money off your trip')} photo={HOME_HOTEL_PHOTOS['capella-hanoi']} tiny={HOME_TINY['capella-hanoi']} onPress={() => open({ shelf: 'getting' })} />,
              <Choice key="tours" title={t('Tours')} sub={t('Transfers and days out')} {...region('peru')} onPress={() => open({ find: 'tours' })} />,
              <Choice key="kit" title={t('Cameras and bags')} sub={t('What we film and pack with')} {...region('norway')} onPress={() => open({ shelf: 'kit,packing' })} />,
            ]}
          />
        )}
      </SimplePage>
    </>
  );
}

// ------------------------------------------------------------------ Brands and awards

// each photo is one of that brand's own hotels
const BRANDS: [name: string, face: string][] = [['Four Seasons', 'four-seasons-koh-samui'], ['Rosewood', 'rosewood-luang-prabang'], ['Six Senses', 'six-senses-yao-noi'], ['Belmond', 'belmond-caruso-amalfi']];
const faceOf = (id: string, h?: Hotel) => (HOME_HOTEL_PHOTOS[id] ? { photo: HOME_HOTEL_PHOTOS[id], tiny: HOME_TINY[id] } : sharpFace(id, h?.thumbnail));

export function SimpleBrands() {
  const { hotels } = useStayOdds();
  const { colors, isDark } = useThemeColors();
  const facts = useMemo(
    () =>
      BRANDS.map(([name, face]) => {
        const list = hotels.filter((h) => (h.brand || '').includes(name));
        const s = list.map((h) => computeStayOdds(h).greatStayOdds).filter((x): x is number => x != null).sort((a, b) => a - b);
        return { name, face, n: list.length, mid: s.length ? Math.round(s[Math.floor(s.length / 2)]) : null, hotel: hotels.find((h) => h.id === face) };
      }),
    [hotels]
  );
  const line = isDark ? '#FF8B5E' : '#E8501A';
  return (
    <>
      <PushedHead />
      <SimplePage
        page="brands"
        pushed
        noWatch
        question={t('Which hotels do you love?')}
        below={
          <PressableBounce scaleTo={0.97} style={[st.line, { borderColor: line }]} onPress={() => { lightImpact(); router.push('/awards' as never); }} accessibilityRole="button">
            <Ionicons name="trophy" size={20} color={line} />
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t('See the award winners')}</Text>
          </PressableBounce>
        }
      >
        {({ w, room }) => (
          <Four
            w={w}
            room={room}
            kids={facts.map((b) => (
              <Choice
                key={b.name}
                title={b.name}
                sub={[b.n ? t('{0} hotels', { 0: b.n }) : '', b.mid != null ? `${b.mid}%` : ''].filter(Boolean).join(' · ')}
                {...faceOf(b.face, b.hotel)}
                logo={<BrandPlate brand={b.name} height={20} maxWidth={104} />}
                onPress={() => router.push({ pathname: '/(tabs)/(explore)/explore', params: { q: b.name } } as never)}
              />
            ))}
          />
        )}
      </SimplePage>
    </>
  );
}

const AWARDS: [AwardListId, string][] = [['w50', "World's 50 Best"], ['tl100', 'Travel + Leisure'], ['laliste', 'La Liste'], ['michelin3', 'MICHELIN Keys']];

export function SimpleAwards() {
  const { hotels } = useStayOdds();
  const cards = useMemo(() => {
    const used = new Set<string>();
    return AWARDS.filter(([id]) => AWARD_LISTS.some((l) => l.id === id)).map(([id, name]) => {
      const list = awardList(hotels, id);
      const top = list[0];
      // the same hotel can win two lists: the second card shows the next one
      const face = list.find((h) => !used.has(h.id) && h.thumbnail) ?? top;
      if (face) used.add(face.id);
      return { id, name, top, face, n: list.length };
    });
  }, [hotels]);
  return (
    <>
      <PushedHead />
      <SimplePage page="brands" pushed noWatch question={t('Who won the awards?')}>
        {({ w, room }) => (
          <Four
            w={w}
            room={room}
            kids={cards.map((a) => (
              <Choice
                key={a.id}
                title={a.name}
                sub={a.id === 'michelin3' ? t('{0} hotels with three Keys', { 0: a.n }) : a.id === 'laliste' ? t('{0} hotels, scored by critics', { 0: a.n.toLocaleString('en-GB') }) : a.face && a.top && a.face.id === a.top.id ? t('First: {0}', { 0: a.top.name }) : a.face ? `${a.face.name}` : ''}
                {...(a.face ? faceOf(a.face.id, a.face) : { photo: undefined })}
                onPress={() => go('brands', { list: a.id }, '/awards')}
              />
            ))}
          />
        )}
      </SimplePage>
    </>
  );
}

// ------------------------------------------------------------------ Road trip

const DRIVES = [
  { road: 'big-sur', from: 'Los Angeles', to: 'San Francisco', sub: 'By the ocean, a hotel for every night' },
  { road: 'amalfi-coast', from: 'Rome', to: 'Positano', sub: 'Cliffs and lemons' },
  { road: 'chapmans-peak', from: 'Cape Town', to: 'Hermanus', sub: 'Mountains and whales' },
];

export function SimpleRoadTrip() {
  const { colors } = useThemeColors();
  const open = (params: Record<string, string>) => go('roadtrip', params, '/road-trip');
  const roads = DRIVES.map((d) => ({ ...d, photo: ROAD_PHOTOS.find((r) => r.id === d.road) }));
  return (
    <>
      <PushedHead />
      <SimplePage
        page="roadtrip"
        pushed
        noWatch
        question={t('Where are you driving?')}
        below={
          <View style={{ gap: 8 }}>
            {/* these photos may be used if the people who took them are named beside them */}
            <Text style={{ fontSize: 11.5, lineHeight: 15, color: colors.inkSecondary }} maxFontSizeMultiplier={1.2}>
              {roads.map((d) => d.photo?.credit.replace(/^Photo: /, '').replace(/, Wikimedia Commons$/, '')).filter(Boolean).join(' · ')} · Wikimedia Commons
            </Text>
            <BigButton icon="car-sport" title={t('Choose my own drive')} onPress={() => open({ own: '1' })} />
          </View>
        }
      >
        {({ w, room }) => {
          const card = (d: (typeof roads)[number], big?: boolean) => (
            <Choice key={d.road} big={big} title={t('{0} to {1}', { 0: t(d.from), 1: t(d.to) })} sub={t(d.sub)} photo={d.photo?.src} tiny={d.photo?.thumb} onPress={() => open({ from: d.from, to: d.to })} />
          );
          if (w >= 600 && w > room * 1.1) {
            return (
              <View style={{ height: Math.max(320, room), flexDirection: 'row', gap: GAP }}>
                <View style={{ flex: 1.35 }}>{card(roads[0], true)}</View>
                <View style={{ flex: 1, gap: GAP }}>{roads.slice(1).map((d) => card(d))}</View>
              </View>
            );
          }
          return (
            <View style={{ height: Math.max(400, room), gap: GAP }}>
              <View style={{ flex: 1.2 }}>{card(roads[0], w >= 600)}</View>
              {w >= 600 ? <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{roads.slice(1).map((d) => card(d))}</View> : roads.slice(1).map((d) => card(d))}
            </View>
          );
        }}
      </SimplePage>
    </>
  );
}

const st = StyleSheet.create({
  chip: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  hotel: { flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 24, padding: 11, paddingRight: 16, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 7 },
  film: { aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: '#1D1916' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 54, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 16 },
});
