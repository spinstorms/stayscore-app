/**
 * The simple Flights, Watch, Deals, Holiday dates, Brands and awards, and Road trip (Oliver, 27 Dec 2026: "simpler
 * page designs for all the other pages as well ... literally every single other page"), from drawings sent first. The
 * hotel page stays full ("they are meant to have all that information"), and so does the map. Parts and rules: components/SimplePages.tsx.
 */
import { router, Stack, useFocusEffect, useSegments } from 'expo-router';
import { fmtNum } from '../lib/format';
import React, { useCallback, useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { airportCountry } from '../lib/airports';
import { openExternalUrl } from '../lib/api';
import { logoTier, TIER_NAME } from '../lib/scoreLogo';
import { ScoreLogo } from './ScoreLogo';
import { useCollections } from '../lib/collections';
import { AWARD_LISTS, awardList, type AwardListId } from '../lib/awards';
import { dayMonth } from '../lib/priceYear';
import { calendarDaysUntil, inTime } from '../lib/countdown';
import { countryPhotoOnline } from '../lib/countryPhotos';
import { exactDatesKey, holidayDates, type QuickDateKey } from '../lib/dates';
import { lightImpact } from '../lib/haptics';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { t } from '../lib/i18n';
import { useSideInsetStyle } from '../lib/layout';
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
import { hotelsInVideo } from '../lib/videoMatch';
import { BrandPlate } from './BrandPlate';
import { DateRangePicker } from './DateRangePicker';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { useDeleteFlight } from './FlightHold';
import { FlightSwipe } from './FlightSwipe';
import { homeFlightsChanged } from '../lib/homeArchive';
import { flightLegKey } from '../lib/tripExport';
import { AirlinesPhoto } from './flights/AirlinesPhoto';
import { GLOBE, NextFlightChoice, useLooseFlight } from './SimpleHome';
import { asTop, BigButton, Choice, FootPair, GAP, SeeAllButton, sharpFace, SimplePage } from './SimplePages';
import { noWatchHeader } from './WatchHeader';
import { FlightIslandCard, useTripFlights } from './WideHome';
import { YouTubeFrame } from './video/YouTubeFrame';
import { youtubeId } from './video/youtube';
import { AwardMark } from './AwardMark';

const IOS = Platform.OS === 'ios';
const RED = '#DC2626';
const DAY = 24 * 3600000;

/** Opened over the tabs, not one of them: Watch, Deals and Holidays are both (Android tablets and open foldables have the tabs). */
function useOver(): boolean {
  const segments = useSegments();
  return IOS || (segments[0] as string) !== '(tabs)';
}

/** The header of a simple page opened over the tabs: Back alone, no title (the question under it is the title). */
export function PushedHead() {
  const { colors, isDark } = useThemeColors();
  const side = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  return (
    <Stack.Screen
      options={{
        title: '',
        headerTitle: '',
        headerBackTitle: t('Back'),
        headerShown: true,
        headerTransparent: false,
        headerStyle: { backgroundColor: colors.sand },
        headerShadowVisible: false,
        headerTintColor: isDark ? '#FFFFFF' : colors.accent,
        contentStyle: { backgroundColor: colors.sand, ...side, ...(IOS ? null : { paddingBottom: insets.bottom }) },
        ...noWatchHeader,
      }}
    />
  );
}

/** Puts a full page's own header back after the simple one, for pages that take theirs from app/_layout.tsx. */
export function FullHead({ title }: { title: string }) {
  const { colors } = useThemeColors();
  const side = useSideInsetStyle();
  const insets = useSafeAreaInsets();
  return <Stack.Screen options={{ title, headerBackTitle: t('Back'), headerStyle: { backgroundColor: colors.bgCanvas }, contentStyle: { backgroundColor: colors.bgCanvas, ...side, ...(IOS ? null : { paddingBottom: insets.bottom }) } }} />;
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
function Four({ kids, w, room, lap, min = 380 }: { kids: React.ReactNode[]; w: number; room: number; /** the first one stands in the top half: the other three in a row */ lap?: boolean; min?: number }) {
  if (lap) return <View style={{ height: Math.max(180, room), flexDirection: 'row', gap: GAP }}>{kids.slice(1)}</View>;
  const h = Math.max(w > room * 1.9 ? 300 : min, room);
  // two by two, so every picture is wide: four in a row were tall slices on an open Duo (29 Dec 2026)
  if (w > h * 4) return <View style={{ height: h, flexDirection: 'row', gap: GAP }}>{kids}</View>;
  return (
    <View style={{ height: h, gap: GAP }}>
      {[0, 2].map((i) => <View key={i} style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{kids.slice(i, i + 2)}</View>)}
    </View>
  );
}

// ------------------------------------------------------------------ Flights

export function SimpleFlights() {
  const { hotels, allCollections: tripCollections } = useStayOdds();
  const { best: trip, coming } = useTripFlights(tripCollections, true);
  const loose = useLooseFlight(true);
  const { fontScale } = useWindowDimensions();
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => setNow(Date.now()), []));
  const mine = trip && !trip.demo ? trip : null;
  const next = mine && loose ? (loose.at < mine.at ? loose : mine) : (mine ?? loose);
  const soon = next && next.at - now < DAY ? next : null;
  const to = next ? airportCountry((next.leg.toCode || '').toUpperCase()) : null;
  const pick = (a: string, b: string) => region(isoForCountry(a.replace(/-/g, ' ')) === to ? b : a);
  // in its own tab the page changes in place, so the bar stays; opened over another page, the flight opens over that
  const inTab = (useSegments()[0] as string) === '(tabs)';
  const open = (params: Record<string, string>) => (inTab ? router.setParams({ add: undefined, tab: undefined, carrier: undefined, date: undefined, ...params, tap: String(Date.now()) } as never) : go('flights', params, '/flights'));
  const add = () => open({ add: '1' });
  const flight = () => next && open({ carrier: next.leg.carrier || '', date: next.leg.date || '' });
  const family = <Choice key="fam" title={t("Family's flights")} sub={t('Follow someone home')} {...pick('indonesia', 'thailand')} onPress={() => open({ tab: 'family' })} />;
  const passport = <Choice key="pass" title={t('Passport')} sub={t('Everywhere you have flown')} {...pick('japan', 'greece')} onPress={() => open({ tab: 'passport' })} />;
  const boards = <Choice key="boards" title={t('Airport boards')} sub={t('See every flight leaving and landing')} {...region('norway')} onPress={() => router.push('/airport-board' as never)} />;
  const airlines = <AirlinesPhoto />;
  const plain = (/** as tall as its room */ fill: boolean, w: number) => soon ? (
    <FlightIslandCard hotels={hotels} trip={tripCollections.find((x) => x.id === soon.tripId) ?? ({ id: '', name: '', hotelIds: [] } as unknown as TripCollection)} next={soon} onOpen={flight} fill={fill} hideRing={w < 600} marginBottom={0} />
  ) : next ? (
    <NextFlightChoice f={next} big onPress={flight} />
  ) : (
    <Choice big title={t('Add your flight')} sub={t('Gate, delays and landing time')} photo={GLOBE} tiny={HOME_TINY.globe} backup={countryPhotoOnline('globe')} onPress={add} />
  );
  const remove = useDeleteFlight();
  /** it slides left for Delete, as on the full page (Oliver, 1 Jan 2027) */
  const card = (fill: boolean, w: number) => next && !next.demo ? (
    <FlightSwipe label={(next.leg.carrier || '').toUpperCase()} round={26} fill={fill || !soon /* a flight further off is a photo as tall as its room */} onDelete={() => void remove({ key: flightLegKey(next.leg), leg: next.leg, tripId: next.tripId, tripName: tripCollections.find((x) => x.id === next.tripId)?.name ?? '', logId: next.tripId ? undefined : (next.leg as { id?: string }).id ?? flightLegKey(next.leg) }, homeFlightsChanged)}>
      {plain(fill, w)}
    </FlightSwipe>
  ) : plain(fill, w);
  return (
    <>
      {inTab ? null : <PushedHead />}
      <SimplePage page="flights" pushed={!inTab} noWatch question={next ? t('Your next flight') : t('Where are you flying?')} lapQuestion={t('Your flights')} hero={({ w }) => (soon ? <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#000000' }}>{card(false, w)}</View> : card(true, w))} below={(wide) => (
        // only the next flight stands here, and one on its own is not under Trips: the others are one tap away (1 Jan 2027)
        <FootPair wide={wide} first={coming > 1 ? <SeeAllButton icon="list" title={t('See all {0} flights', { 0: coming })} onPress={() => open({ tab: 'list' })} /> : null}><BigButton icon="add" title={t('Add a flight')} onPress={add} /></FootPair>
      )}>
        {({ w, room, lap }) => {
          // half folded like a laptop: the flight stands in the top half, these four side by side in the lower one
          if (lap) return <View style={{ height: Math.max(180, room), flexDirection: 'row', gap: GAP }}><View style={{ flex: 1 }}>{airlines}</View><View style={{ flex: 1 }}>{boards}</View><View style={{ flex: 1 }}>{family}</View><View style={{ flex: 1 }}>{passport}</View></View>;
          const side = w >= 600 && w > room * 1.1;
          // large text needs taller photos: the titles touched the top edge (2 Jan 2027)
          const h = Math.max((side ? 440 : 740) * Math.max(1, Math.min(fontScale, 1.5)), room);
          const big = card(side, w);
          return (
            <View style={{ minHeight: h, height: soon && !side ? undefined : h, flexDirection: side ? 'row' : 'column', gap: GAP }}>
              <View style={soon && !side ? undefined : { flex: 1.3 }}>{big}</View>
              {/* one above the other, so both photos stay wide */}
              <View style={{ flex: side ? 1 : 2.7, minHeight: soon && !side ? Math.round(430 * Math.max(1, Math.min(fontScale, 1.5))) : undefined, gap: GAP }}>{airlines}{boards}{family}{passport}</View>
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
  const film = (f: (typeof films)[number], large: boolean, /** over the whole top half */ top?: boolean) => top ? (
    playing ? <YouTubeFrame key={f.v.id} id={youtubeId(f.v.url) as string} /> : (
      <PressableBounce key={f.v.id} scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={() => play(f.v)} accessibilityRole="button" accessibilityLabel={`${t('Play')}. ${f.name}`}>
        <Image source={{ uri: f.v.thumbnail }} placeholder={f.v.fallbackThumbnail ? { uri: f.v.fallbackThumbnail } : undefined} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        <View style={{ position: 'absolute', left: 16, bottom: 14 }}><Ionicons name="play-circle" size={54} color={RED} /></View>
      </PressableBounce>
    )
  ) : (
    <View key={f.v.id} style={{ gap: 6 }}>
      <View style={[st.film, { borderRadius: large ? 22 : 16 }]}>
        {large && playing && f === big ? <YouTubeFrame key={f.v.id} id={youtubeId(f.v.url) as string} /> : (
          <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1 }} onPress={() => play(f.v)} accessibilityRole="button" accessibilityLabel={`${t('Play')}. ${f.name}`}>
            <Image source={{ uri: f.v.thumbnail }} placeholder={f.v.fallbackThumbnail ? { uri: f.v.fallbackThumbnail } : undefined} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          </PressableBounce>
        )}
      </View>
      <PressableBounce scaleTo={0.98} onPress={() => play(f.v)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: large ? 9 : 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name="play-circle" size={large ? 32 : 21} color={RED} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: large ? 20 : 15.5, lineHeight: large ? 24 : 19, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} numberOfLines={large ? 2 : 1} adjustsFontSizeToFit={IOS && !large} minimumFontScale={0.82}>{f.name}</Text>
          <Text style={{ fontSize: large ? 15.5 : 14, lineHeight: large ? 20 : 18, fontWeight: '600', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3} numberOfLines={1}>{[large ? f.v.location : f.v.location?.split(',').slice(0, 2).join(',').replace(/, Indonesia$/, ''), large && f === films[0] ? t('Our newest film') : ''].filter(Boolean).join(' · ')}</Text>
        </View>
      </PressableBounce>
    </View>
  );
  const cap = (large: boolean) => (large ? 54 : 44);
  const grid = (list: typeof films, cols: number, w: number) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
      {list.map((f) => <View key={f.v.id} style={{ width: Math.floor((w - GAP * (cols - 1)) / cols) - 1 }}>{film(f, false)}</View>)}
    </View>
  );
  const fits = (h: number, w: number, cols: number) => Math.max(1, Math.floor((h + GAP) / ((w - GAP * (cols - 1)) / cols / (16 / 9) + cap(false) + GAP)));
  return (
    <>
      {over ? <PushedHead /> : null}
      <SimplePage page="watch" pushed={over} noWatch question={t('Watch before you book')} hero={big ? film(big, true, true) : undefined} below={<BigButton icon="logo-youtube" colour={RED} title={t('Subscribe on YouTube')} onPress={() => openExternalUrl('https://www.youtube.com/@TheUnchartedItinerary?sub_confirmation=1')} />}>
        {({ w, room, lap }) => {
          if (!big) return <View style={{ height: Math.max(200, room) }} />;
          if (lap) return grid(rest, 3, w);
          if (w >= 600 && w > room) {
            // sideways: the big film with two under it, the others down the side
            // the side films are as wide as makes a whole number of them fill the height
            const sized = [1, 2, 3, 4].map((n) => ((room + GAP) / n - GAP - 6 - cap(false)) * (16 / 9));
            const right = Math.floor(sized.find((x) => x <= w * 0.38 && x >= w * 0.24) ?? w * 0.36);
            const left = w - right - GAP;
            const under = room - left / (16 / 9) - cap(true) - GAP;
            const two = under > left / 2 / (16 / 9) + cap(false) - 20 ? 2 : 0;
            // a nearly square screen (an open foldable): the big film with two beside it, just as tall, and a row under both, so
            // no blank is left under the big one (Oliver, 27 Dec 2026: "quite a lot of empty space or wasted space")
            const tall = (width: number, large: boolean) => width / (16 / 9) + 6 + cap(large);
            const across = (n: number) => (w - GAP * (n - 1)) / n;
            const r2 = Math.floor((w - GAP - (2 * (6 + cap(false)) + GAP - 6 - cap(true)) * (16 / 9)) / 3);
            // [big and two beside it | two big ones, side by side] and how many go in the row under them (0: none)
            const ways = [true, false].flatMap((one) => [0, 2, 3, 4].map((n) => ({ one, n, h: (one ? tall(w - GAP - r2, true) : tall(across(2), true)) + (n ? GAP + tall(across(n), false) : 0) })));
            const best = r2 < 150 ? undefined : ways.filter((x) => x.h <= room + 28).sort((x, y) => y.h - x.h)[0];
            const empty = two ? under - tall(across(2) * (left / w), false) : under;
            if (best && Math.abs(room - best.h) < Math.abs(empty)) {
              const top = best.one ? 2 : 1;
              return (
                <View style={{ gap: GAP, minHeight: room }}>
                  <View style={{ flexDirection: 'row', gap: GAP }}>
                    <View style={best.one ? { width: w - GAP - r2 } : { flex: 1 }}>{film(big, true)}</View>
                    <View style={best.one ? { width: r2 } : { flex: 1 }}>{best.one ? grid(rest.slice(0, 2), 1, r2) : rest[0] ? film(rest[0], true) : null}</View>
                  </View>
                  {best.n ? grid(rest.slice(top, top + best.n), best.n, w) : null}
                </View>
              );
            }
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

export const HOLIDAY_PHOTOS: Partial<Record<QuickDateKey, string>> = { christmas: 'austria', newyear: 'australia', lunar: 'singapore', easter: 'italy', valentines: 'french-polynesia' };

export function SimpleHolidays() {
  const over = useOver();
  const [own, setOwn] = useState(false);
  // the soonest first
  const list = useMemo(() => holidayDates().filter((d) => HOLIDAY_PHOTOS[d.key]).sort((a, b) => a.checkin.localeCompare(b.checkin)).slice(0, 4), []);
  const open = (when: string) => go('holidays', { when }, over ? '/holiday-dates' : undefined);
  const kids = list.map((d) => {
    const n = calendarDaysUntil(d.checkin);
    return (
      <Choice
        key={d.key}
        title={t(d.label)}
        sub={t('{0} to {1}', { 0: dayMonth(d.checkin), 1: dayMonth(d.checkout) })}
        badge={n == null || n > 99 ? undefined : n <= 0 ? t('Now') : inTime(n)}
        {...region(HOLIDAY_PHOTOS[d.key] as string)}
        onPress={() => open(d.key)}
      />
    );
  });
  return (
    <>
      {over ? <PushedHead /> : null}
      <SimplePage page="holidays" pushed={over} noWatch={over} question={t('When are you going?')} hero={kids[0] ? asTop(kids[0]) : undefined} below={<BigButton icon="calendar" title={t('Pick my own dates')} onPress={() => setOwn(true)} />}>
        {({ w, room, lap }) => <Four w={w} room={room} lap={lap} kids={kids} />}
      </SimplePage>
      <DateRangePicker visible={own} onClose={() => setOwn(false)} onDone={(a, b) => { setOwn(false); open(exactDatesKey(a, b)); }} />
    </>
  );
}

// ------------------------------------------------------------------ Deals

export function SimpleDeals() {
  const over = useOver();
  const open = (params: Record<string, string>) => go('deals', { shelf: '', find: '', ...params }, over ? '/offers' : undefined);
  const kids = [
    <Choice key="data" title={t('Phone data')} sub={t('eSIMs, with a code')} {...region('hong-kong')} onPress={() => open({ find: 'esim' })} />,
    <Choice key="points" title={t('Points and cards')} sub={t('Money off your trip')} photo={HOME_HOTEL_PHOTOS['hotel-d-angleterre-geneva']} tiny={HOME_TINY['hotel-d-angleterre-geneva']} onPress={() => open({ shelf: 'getting' })} />,
    <Choice key="tours" title={t('Tours')} sub={t('Transfers and days out')} {...region('peru')} onPress={() => open({ find: 'tours' })} />,
    <Choice key="kit" title={t('Cameras and bags')} sub={t('What we film and pack with')} {...region('norway')} onPress={() => open({ shelf: 'kit,packing' })} />,
  ];
  return (
    <>
      {over ? <PushedHead /> : null}
      <SimplePage page="deals" pushed={over} noWatch={over} question={t('Things we really use')} hero={asTop(kids[0])}>
        {({ w, room, lap }) => <Four w={w} room={room} lap={lap} kids={kids} />}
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
  const kids = facts.map((b) => (
    <Choice
      key={b.name}
      title={b.name}
      sub={[b.n ? t('{0} hotels', { 0: b.n }) : '', b.mid != null ? `${b.mid}%` : ''].filter(Boolean).join(' · ')}
      {...faceOf(b.face, b.hotel)}
      logo={<BrandPlate brand={b.name} height={20} maxWidth={104} />}
      onPress={() => router.push({ pathname: '/(tabs)/(explore)/explore', params: { q: b.name } } as never)}
    />
  ));
  return (
    <>
      <PushedHead />
      <SimplePage
        page="brands"
        pushed
        noWatch
        question={t('Which hotels do you love?')}
        hero={asTop(kids[0])}
        below={
          <PressableBounce scaleTo={0.97} style={[st.line, { borderColor: line }]} onPress={() => { lightImpact(); router.push('/awards' as never); }} accessibilityRole="button">
            <Ionicons name="trophy" size={20} color={line} />
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t('See the award winners')}</Text>
          </PressableBounce>
        }
      >
        {({ w, room, lap }) => <Four w={w} room={room} lap={lap} kids={kids} />}
      </SimplePage>
    </>
  );
}

/** the best known first, ours under them */
const AWARDS: [AwardListId, string][] = [['michelin3', 'MICHELIN Keys'], ['w50', "World's 50 Best"], ['tl100', 'Travel + Leisure'], ['laliste', 'La Liste']];

const MARKS: Partial<Record<AwardListId, { awardBody: string; label: string }>> = {
  w50: { awardBody: "The World's 50 Best Hotels", label: 'No. 1' },
  tl100: { awardBody: 'Travel + Leisure', label: 'No. 1' },
  laliste: { awardBody: 'LaListe', label: 'LaListe' },
  michelin3: { awardBody: 'MICHELIN Guide', label: '3 MICHELIN Keys' },
};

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
  const kids = cards.map((a) => (
    <Choice
      key={a.id}
      logo={<View style={{ alignSelf: 'flex-start' }}><AwardMark award={MARKS[a.id] as never} height={34} /></View>}
      title={a.name}
      sub={a.id === 'michelin3' ? t('{0} hotels with three Keys', { 0: a.n }) : a.id === 'laliste' ? t('{0} hotels, scored by critics', { 0: fmtNum(a.n) }) : a.face && a.top && a.face.id === a.top.id ? t('First: {0}', { 0: a.top.name }) : a.face ? `${a.face.name}` : ''}
      {...(a.face ? faceOf(a.face.id, a.face) : { photo: undefined })}
      onPress={() => go('brands', { list: a.id }, '/awards')}
    />
  ));
  const ten = useCollections().find((c) => c.slug === 'top-10')?.ids;
  const first = useMemo(() => ten?.map((id) => hotels.find((h) => h.id === id)).find((h) => h?.thumbnail), [ten, hotels]);
  // ours after the famous ones, as pictures with our own marks rather than two more orange buttons
  const own = useMemo(() => {
    const used = new Set(cards.map((c) => c.face?.id));
    const all = hotels.map((h) => ({ h, v: computeStayOdds(h).greatStayOdds ?? 0 })).map((x) => ({ ...x, tier: logoTier(x.v, x.h) })).sort((a, b) => b.v - a.v);
    return (['gold', 'ours'] as const).map((k) => {
      const list = all.filter((x) => x.tier === k || x.tier === 'goldOurs');
      const face = list.find((x) => !used.has(x.h.id) && x.h.thumbnail)?.h ?? list[0]?.h;
      if (face) used.add(face.id);
      return { k, n: list.length, face };
    });
  }, [hotels, cards]).filter((x) => x.face).map(({ k, n, face }) => (
    <Choice
      key={k}
      logo={<View style={{ alignSelf: 'flex-start' }}><ScoreLogo tier={k} size={40} /></View>}
      title={t(TIER_NAME[k])}
      sub={t('{0} hotels', { 0: n })}
      {...faceOf(face!.id, face!)}
      onPress={() => go('brands', { list: k }, '/awards')}
    />
  ));
  return (
    <>
      <PushedHead />
      <SimplePage page="brands" pushed noWatch question={t('Who won the awards?')} hero={kids[0] ? asTop(kids[0]) : undefined} below={<BigButton icon="restaurant" title={t('MICHELIN-starred restaurants')} onPress={() => go('brands', { list: 'stars' }, '/awards')} />}>
        {({ w, room, lap }) => {
          if (lap) return <Four w={w} room={room} lap={lap} kids={kids} />;
          const topTen = first ? <Choice key="ten" logo={<View style={{ alignSelf: 'flex-start' }}><ScoreLogo tier="plain" size={40} /></View>} title={t('StayOdds Top 10')} sub={t('First: {0}', { 0: first.name })} {...faceOf(first.id, first)} onPress={() => go('brands', { list: 'top10' }, '/awards')} /> : null;
          // a wide screen: our three side by side under the famous four; a phone: two, then the Top 10 across
          return w > 560 ? (
            <View style={{ gap: GAP }}>
              <Four w={w} room={Math.max(230, room - 200 - GAP)} min={230} kids={kids} />
              <View style={{ height: 200, flexDirection: 'row', gap: GAP }}>{own}{topTen}</View>
            </View>
          ) : (
            <View style={{ gap: GAP }}>
              <Four w={w} room={380} kids={kids} />
              <View style={{ height: 200, flexDirection: 'row', gap: GAP }}>{own}</View>
              {topTen ? <View style={{ height: 170, flexDirection: 'row' }}>{topTen}</View> : null}
            </View>
          );
        }}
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
  const card = (d: (typeof roads)[number], big?: boolean) => (
    <Choice key={d.road} big={big} title={t('{0} to {1}', { 0: t(d.from), 1: t(d.to) })} sub={t(d.sub)} photo={d.photo?.src} tiny={d.photo?.thumb} onPress={() => open({ from: d.from, to: d.to })} />
  );
  return (
    <>
      <PushedHead />
      <SimplePage
        page="roadtrip"
        pushed
        noWatch
        question={t('Where are you driving?')}
        hero={card(roads[0], true)}
        below={
          <View style={{ gap: 8 }}>
            <BigButton icon="car-sport" title={t('Choose my own drive')} onPress={() => open({ own: '1' })} />
          </View>
        }
      >
        {({ w, room, lap }) => {
          if (lap) return <View style={{ height: Math.max(180, room), flexDirection: 'row', gap: GAP }}>{roads.slice(1).map((d) => card(d))}</View>;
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
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 54, borderRadius: 27, borderWidth: 1.5, paddingHorizontal: 16 },
});
