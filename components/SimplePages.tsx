/**
 * The simple version of Trips, Explore, Compare and Insights (Oliver, 27 Dec 2026: "make the calmer ones", from drawings
 * sent first). One question, big photos, and "Get the full experience" for today's page. lib/simpleHome.ts remembers the
 * choice for each page; Settings has a switch for each. The Watch button is on top of every one ("we want people to
 * know about that").
 */
import { SuggestMissing } from './SuggestMissing';
import { routes } from '../lib/nav';
import { ChipRow } from './FitRow';
import { findByWeather, HEAT, type Extra, type Heat } from '../lib/weatherFinder';
import { fmtNum } from '../lib/format';
import { isKind } from '../lib/hotelKinds';
import { router, Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, FlatList, Keyboard, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { facePhoto } from '../lib/photoSharp';
import { hotelClimate } from '../lib/climateMath';
import { useClimateFile } from '../lib/climateYear';
import { calendarDaysUntil, inTime } from '../lib/countdown';
import { countryPhotoOnline } from '../lib/countryPhotos';
import { isoForCountry } from '../lib/regionFlags';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { lightImpact, selectionTick } from '../lib/haptics';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { t } from '../lib/i18n';
import { useAndroidBarSpace, useRailInsets, useTabSideInsetStyle } from '../lib/layout';
import { airportTown } from '../lib/legSlots';
import { useFromPrice } from '../lib/fromPrice';
import { asksForOurs, fixPlaceTypos, hotelsNamedIn } from '../lib/onDeviceAI';
import { weStayed } from '../lib/scoreLogo';
import { dayMonth, monthLong, monthShort, num1 } from '../lib/priceYear';
import { useSafeAreaInsets } from '../lib/safeArea';
import { computeStayOdds, isVisitedProperty } from '../lib/scoring';
import { suggestSearches } from '../lib/searchSuggest';
import { backToSimplePage, hasStepped, stepIn, usePageView, visitFullPage, type SimplePageKey } from '../lib/simpleHome';
import { loadSiteInsights, SITE_URL, type SiteInsights } from '../lib/siteInsights';
import { useStayOdds, type TripCollection } from '../lib/store';
import { shade, type SubjectKey } from '../lib/palette';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp, useTempUnit } from '../lib/temperature';
import { Fonts, useThemeColors } from '../lib/theme';
import { thirdFallback, thirdHotel } from '../lib/thirdHotel';
import { matchTripInfo, parseTripQuery, sortTripResults } from '../lib/tripQuery';
import { Text, TextInput } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { tripEnd, tripLeaves, tripStart } from '../lib/pastTrips';
import { usePastTrips } from '../lib/usePastTrips';
import { planeBelongs, watchBelongs } from '../lib/watchPlaces';
import { ScorePlate } from './GapChip';
import { BrandPlate } from './BrandPlate';
import { ComparePen } from './ComparePen';
import { shortHotel } from './CompareMapSheet';
import { FloatIn, PressableBounce } from './Motion';
import { SearchSuggestions } from './SearchSuggestions';
import { FlightsRound, FullButton, FullPageBar, SimpleAgain, WatchPill } from './SimplePageBar';
import { Modal } from './SheetModal';
import { InsightBox } from './InsightBox';
import { FlightFact } from './flights/FlightInsights';
import { withBuiltIn } from './YearInsights';
import { Choice as PhotoChoice } from './SimpleHome';
import { askTripCover, queueTripsCommand } from './TripsBuilderScreen';
import { coverFirst } from '../lib/coverFirst';
import { StayOddsWordmark } from './TabStack';
import { LaptopHotel, LaptopTop } from './LaptopTop';
import { useLaptop } from '../lib/laptop';
import { noWatchHeader } from './WatchHeader';
import { useNextFlight } from './WideHome';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { goesTo, hotelsNearPlace } from '../lib/tripPlace';

export { FullPageBar };

export const Choice = (p: React.ComponentProps<typeof PhotoChoice>) => <PhotoChoice dim {...p} />;
export const GAP = 12;
// our own map: Natural Earth land with every StayOdds hotel on it (scripts/hotel-map.py)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MAP = require('../assets/images/hotel-map.webp') as number;
const mapCard = (sub: string, onPress: () => void) => <Choice key="map" title={t('Map')} sub={sub} photo={MAP} onPress={onPress} />;
const SHOWCASE = 'trip_showcase_asia_maldives';
export const guest = (h: Hotel) => h.verifiedGuest?.licensed?.normalized100 ?? 0;
export const odds = (h: Hotel) => computeStayOdds(h).greatStayOdds ?? -1;
/** a hotel's photo at full size, over the smaller copy that is there at once (and stays with no internet). The 800 px copy
 *  alone was blurry across a phone (Oliver 27 Dec 2026, the Koh Samui comparison) */
export const sharpFace = (id: string, thumbnail?: string | null) => {
  const p = facePhoto({ id, thumbnail: thumbnail ?? '' });
  return p.placeholder != null ? { photo: p.source, tiny: p.placeholder, backup: p.placeholder } : { photo: p.source };
};
export const openHotel = (id: string) => router.push({ pathname: '/hotel/[id]', params: { id } });

/** The simple page or the full one. `asked`: a link that wants something only the full page has, taken once. */
export function withSimple<P extends object>(page: SimplePageKey, Full: React.ComponentType<P>, Simple: React.ComponentType, asked: (p: Record<string, string | undefined>) => string = () => '', /** a page opened over the tabs: a link that wants one thing opens the full page for that visit alone, and Back is the simple page again */ pushed = false) {
  function SimpleOrFull(props: P) {
    const mine = usePageView(page);
    const [done, setDone] = useState('');
    const { colors } = useThemeColors();
    const focused = useIsFocused();
    const want = asked(useLocalSearchParams() as Record<string, string | undefined>);
    const one = pushed && Boolean(want) && done !== want;
    const view = one ? 'visit' : mine;
    useEffect(() => {
      if (want && !pushed) visitFullPage(page);
    }, [want]);
    useEffect(() => {
      // Android's Back goes to the simple page first, not out of the tab
      if (pushed || view !== 'visit' || !focused || Platform.OS !== 'android' || (want && !hasStepped(page))) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        backToSimplePage(page);
        return true;
      });
      return () => sub.remove();
    }, [view, focused, want]);
    if (!view) return <View style={{ flex: 1, backgroundColor: colors.sand }} />;
    return view === 'simple' ? <Simple /> : <SimpleAgain.Provider value={one ? () => setDone(want) : null}><Full {...props} /></SimpleAgain.Provider>;
  }
  SimpleOrFull.displayName = `Simple(${page})`;
  return SimpleOrFull;
}

type Size = { w: number; /** room for the photos, so the page fills the screen */ room: number; wide: boolean; /** half folded like a laptop: the first card stands in the top half, so these are the rest */ lap: boolean };

/** a card for the top half: the same one, with the bigger words */
export const asTop = (card: React.ReactElement<{ big?: boolean }>) => React.cloneElement(card, { key: 'top', big: true });

/** The question, the Watch button, whatever goes between, photos that fill the room, and the way to the full page. */
/** a full page changes its tab's header (components/FullPage.tsx): these put it back */
const TAB_HEADS: Partial<Record<SimplePageKey, string>> = { compare: 'Compare', flights: 'Flights', insights: 'Insights', explore: 'StayOdds' };
/** the Duo keeps its clock and buttons down one side */
export const duoColumn = (i: { left: number; right: number }) => i.left > 40 || i.right > 40;
/** no header of its own: the same rule as the results page (app/(tabs)/(compare)/compare.tsx, mapWide) */
const bareTop = (page: SimplePageKey, width: number, i: { left: number; right: number }) => Platform.OS === 'android' && page === 'compare' && width - i.left - i.right < 600;
function TabHead({ page }: { page: SimplePageKey }) {
  const { colors } = useThemeColors();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const name = TAB_HEADS[page];
  if (!name) return null;
  // iPhone and iPad: the page's own big words say it ("Your next flight"), so not "Flights" above them as well. On the Duo
  // the buttons are in the side column, so the empty line goes too, as on Trips (30 Dec 2026)
  if (Platform.OS === 'ios' && (page === 'flights' || page === 'compare'))
    return <Stack.Screen options={{ title: '', headerTitle: '', headerTransparent: duoColumn(insets), ...noWatchHeader }} />;
  // Android phones: Compare's results hide the header, and Android does not always bring one back, so the question stood under the
  // clock (30 Dec 2026). None here either: the page starts with its question, as Trips and the iPhone do
  if (bareTop(page, width, insets)) return <Stack.Screen options={{ title: '', headerTitle: '', headerShown: false, contentStyle: { backgroundColor: colors.sand } }} />;
  return (
    <Stack.Screen
      options={{
        title: t(name),
        headerTitle: page === 'explore' ? () => <StayOddsWordmark /> : t(name),
        headerTitleStyle: { fontWeight: '700', color: colors.inkPrimary, fontFamily: Fonts.sansBold, fontSize: undefined },
        ...noWatchHeader,
      }}
    />
  );
}

/** A height that moved by one point is the same height. Android rounds every box to whole pixels by where it starts, so the
 *  buttons under the photos measured 1 more or less each time the photos changed, which changed the photos again: about 15
 *  times a second, and Android loads both photos anew each time (Oliver's Pixel, 29 Dec 2026: Compare flickered to black). */
const steady = (v: number) => (was: number) => (Math.abs(was - v) > 1 ? v : was);

export function SimplePage({ page, question, lapQuestion, back, own, pushed, noWatch, noFull, about, above, extra, below: foot, hero, children }: { /** the card that stands in the top half while the phone is folded like a laptop */ hero?: React.ComponentProps<typeof LaptopTop>['children']; /** one wide button of its own line over the others */ extra?: React.ReactNode; /** the place the page is about: its fact is about there too */ about?: { location?: string | null; country?: string | null }; /** a page with no longer version of itself */ noFull?: boolean; page: SimplePageKey; /** the heading while the first card stands in the top half of a phone folded like a laptop: it must name what is under it */ lapQuestion?: string; question: string; back?: () => void; /** opened over the tabs: its Back is in the header, and no tab bar covers its foot */ pushed?: boolean; /** Watch is in the header, or this is Watch */ noWatch?: boolean; /** the page has no side room of its own (Trips) */ own?: boolean; above?: React.ReactNode; below?: React.ReactNode | ((wide: boolean) => React.ReactNode); children: (s: Size) => React.ReactNode }) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const side = useTabSideInsetStyle();
  const tabBar = useAndroidBarSpace();
  const bar = pushed ? 0 : tabBar;
  const { height, width } = useWindowDimensions();
  const mark = useRef<React.ComponentRef<typeof View>>(null);
  const pageRef = useRef<React.ComponentRef<typeof View>>(null);
  const pageAt = useRef({ w: 0, h: 0 });
  // the cards wait for a size worked out with the page on the screen: opened with the one worked out in the background,
  // they jumped to a smaller size a moment later (Oliver, 27 Dec 2026)
  const [sized, setSized] = useState(false);
  const [top, setTop] = useState(0);
  const [aboveH, setAboveH] = useState(0);
  const [belowH, setBelowH] = useState(0);
  const [w, setW] = useState(0);
  // one fact from Insights on every page (Oliver, 27 Dec 2026: "they should pop up all over the place"): beside the buttons
  // on a wide screen, over them on a phone. Where the photos would shrink too far for it: at the very foot of a page without a tab bar, and
  // not at all behind one
  const fact = page !== 'insights' && page !== 'features' && page !== 'settings';
  const [factH, setFactH] = useState(78 + GAP);
  const dragged = useRef(false);
  const lap = useLaptop({ off: !hero });
  // measured against the page itself, so it is right while the page is still floating in
  const measure = () => {
    if (dragged.current || !pageAt.current.w) return;
    pageRef.current?.measureInWindow((_px, py, pw) => {
      mark.current?.measureInWindow((_x, y) => {
        const scale = pw / pageAt.current.w;
        if (!Number.isFinite(y) || !(scale > 0.5)) return;
        const v = Math.round(height - pageAt.current.h + (y - py) / scale);
        setTop(steady(v));
      });
    });
  };
  // (when the tab opens: it is made in the background, where nothing has a place on the screen yet)
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return undefined;
    const ids = [16, 60, 700].map((ms) => setTimeout(measure, ms));
    ids.push(setTimeout(() => setSized(true), 90));
    return () => ids.forEach(clearTimeout);
  }, [width, height, focused, lap.on]);
  const wide = w >= 600;
  const bare = !pushed && bareTop(page, width, insets);
  const below = typeof foot === 'function' ? foot(wide) : foot;
  // Android: the page already ends above the gesture line, and above the tab bar where there is one, so neither is taken off
  // again (Oliver's Fold, 27 Dec 2026: an empty strip under every page; 29 Dec: still there folded, as tall as the tab bar)
  const under = Platform.OS === 'android' && !own && !bare ? 0 : Math.max(insets.bottom, bar);
  const free = (lap.on ? lap.room - 8 : height - top) - aboveH - belowH - under - 22;
  const factOver = fact && !wide && (page === 'explore' || free - factH >= 360);
  const room = factOver ? free - factH : free;
  const factBox = fact ? page === 'flights' ? <FlightFact fill={wide} style={wide ? { flex: 1 } : undefined} /> : <InsightBox page={`${page}${question}`} hotel={about} fill={wide} style={wide ? { flex: 1 } : undefined} /> : null;
  return (
    <View
      ref={pageRef}
      collapsable={false}
      onLayout={(e) => { pageAt.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; measure(); }}
      style={[{ flex: 1, backgroundColor: colors.sand }, own ? side : null]}
    >
      {pushed ? null : <TabHead page={page} />}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScrollBeginDrag={() => { if (!lap.on) dragged.current = true; }}
        style={lap.body}
        contentContainerStyle={{ paddingHorizontal: width >= 700 ? 26 : 18, paddingTop: (own && Platform.OS === 'android' && !lap.on) || bare ? insets.top + 10 : 8, paddingBottom: 14 + (own || bare ? bar : 0), ...lap.edges }}
      >
        <View ref={mark} collapsable={false} style={{ zIndex: 40 }} onLayout={(e) => { setW(Math.floor(e.nativeEvent.layout.width)); measure(); }}>
          <View style={{ gap: GAP, paddingBottom: GAP }} onLayout={(e) => setAboveH(steady(Math.round(e.nativeEvent.layout.height)))}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
              {back ? (
                <PressableBounce onPress={() => { lightImpact(); back(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Back')} style={[st.round, { backgroundColor: isDark ? '#2B2521' : '#FFFFFF' }]}>
                  <Ionicons name="chevron-back" size={20} color={colors.inkPrimary} />
                </PressableBounce>
              ) : null}
              <Text style={{ flex: 1, fontSize: w >= 600 ? 34 : 28, lineHeight: w >= 600 ? 40 : 33, fontWeight: '900', letterSpacing: -0.6, color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{(lap.on && lapQuestion) || question}</Text>
              {noWatch ? null : <>{pushed && !planeBelongs(page) ? null : <FlightsRound tab={!pushed} page={page} />}{watchBelongs(page) ? <WatchPill /> : null}</>}
            </View>
            {above}
          </View>
        </View>
        {w && aboveH && belowH && sized ? children({ w, room, wide, lap: lap.on }) : null}
        {factOver ? <View style={{ paddingTop: GAP, opacity: sized ? 1 : 0 }} onLayout={(e) => { const n = Math.round(e.nativeEvent.layout.height); if (n > GAP + 2) setFactH(steady(n)); }}>{factBox}</View> : null}
        <View style={{ paddingTop: GAP, gap: GAP, opacity: sized ? 1 : 0 }} onLayout={(e) => setBelowH(steady(Math.round(e.nativeEvent.layout.height)))}>
          {extra}
          <View style={wide ? { flexDirection: 'row', alignItems: 'stretch', gap: GAP } : null}>
          {/* the same two columns as the photos above, so every edge lines up (Oliver, 28 Dec 2026: "that's what bothers me") */}
          {wide && factBox ? <View style={{ width: below || !noFull ? Math.round((w - GAP) * (1.3 / 2.3)) : w }}>{factBox}</View> : null}
          {below || !noFull ? (
            <View style={wide ? (factBox ? { width: w - GAP - Math.round((w - GAP) * (1.3 / 2.3)) } : { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 54 }) : null}>
              <FloatIn style={{ gap: GAP, justifyContent: 'center', flexGrow: 1 }}>
                {below}
                {noFull ? null : <FullButton page={page} fill />}
              </FloatIn>
            </View>
          ) : null}
          </View>
        </View>
        {fact && pushed && !wide && !factOver ? <View style={{ paddingTop: GAP, opacity: sized ? 1 : 0 }}>{factBox}</View> : null}
      </ScrollView>
      <LaptopTop lap={lap}>{hero}</LaptopTop>
    </View>
  );
}

export function Search({ placeholder, start = '', onGo }: { placeholder: string; start?: string; onGo: (q: string) => void }) {
  const { colors, isDark } = useThemeColors();
  const { hotels } = useStayOdds();
  const [text, setText] = useState(start);
  const items = useMemo(() => (text.trim().length >= 2 && text.trim() !== start ? suggestSearches(hotels, text, 5, true) : []), [hotels, text, start]);
  const go = (q: string) => {
    if (!q.trim()) return;
    Keyboard.dismiss();
    onGo(q.trim());
  };
  return (
    <View style={{ gap: 8, zIndex: 40 }}>
      <View style={[st.search, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#E4D6C6' }]}>
        <Ionicons name="search" size={19} color={colors.inkSecondary} />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => go(text)}
          placeholder={placeholder}
          placeholderTextColor={colors.inkSecondary}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={placeholder}
          style={{ flex: 1, fontSize: 17, fontWeight: '600', color: colors.inkPrimary, paddingVertical: 12 }}
        />
        {text ? (
          <PressableBounce onPress={() => setText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Clear search')}>
            <Ionicons name="close-circle" size={20} color={colors.inkSecondary} />
          </PressableBounce>
        ) : null}
      </View>
      {items.length ? <SearchSuggestions over items={items} isDark={isDark} onPick={go} onClear={() => setText('')} /> : null}
    </View>
  );
}

/** the outlined button beside or above the page's big one: "See all 3 trips", "See all 3 flights" */
export function SeeAllButton({ icon, title, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; onPress: () => void }) {
  const { colors, isDark } = useThemeColors();
  const tap = isDark ? '#FF8B5E' : '#E8501A';
  return (
    <PressableBounce scaleTo={0.97} style={[st.third, { borderColor: tap, justifyContent: 'center', gap: 8, paddingHorizontal: 10 }]} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}>
      <Ionicons name={icon} size={20} color={tap} />
      <Text style={{ fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{title}</Text>
    </PressableBounce>
  );
}

/** two buttons at a page's foot: side by side when it is wide, else one above the other */
export function FootPair({ wide, first, children }: { wide: boolean; first: React.ReactNode; children: React.ReactNode }) {
  return <View style={wide && first ? { flexDirection: 'row', gap: 12 } : { gap: 10 }}>{wide && first ? <View style={st.even}>{first}</View> : first}<View style={wide && first ? st.even : null}>{children}</View></View>;
}

export function BigButton({ icon, title, colour, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; colour?: string; onPress: () => void }) {
  return (
    <PressableBounce scaleTo={0.97} style={[st.big, colour ? { backgroundColor: colour } : null]} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}>
      <Ionicons name={icon} size={20} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{title}</Text>
    </PressableBounce>
  );
}

function useSite(): SiteInsights | null {
  const [d, setD] = useState<SiteInsights | null>(null);
  useEffect(() => {
    let on = true;
    loadSiteInsights().then((x) => on && setD(x)).catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  return d;
}
function usePhotoFor(d?: SiteInsights | null) {
  const { hotels } = useStayOdds();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  return {
    byId,
    faceFor: (id?: string) => {
      if (!id) return { photo: undefined };
      const site = d?.photos?.[id];
      const face = sharpFace(id, byId.get(id)?.thumbnail || (site ? (site.startsWith('http') ? site : SITE_URL + site) : undefined));
      return { tiny: packed(id), ...face };
    },
  };
}
/** the photo packed in the app, there at once and with no internet; the sharp one comes over it */
const packed = (id?: string): string | undefined => {
  if (!id) return undefined;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return HOME_TINY[id] ?? (require('../lib/placePhotos') as typeof import('../lib/placePhotos')).PLACE_PHOTOS[id];
};
const toPlace = (place: string) => router.push({ pathname: '/explore', params: { q: place } } as never);

// ------------------------------------------------------------------ Trips

const useTripMeta = (trips: TripCollection[]) => usePastTrips(trips);

export function SimpleTrips() {
  const { colors, isDark } = useThemeColors();
  const { hotels, tripCollections, allCollections } = useStayOdds();
  const d = useSite();
  const { byId, faceFor } = usePhotoFor(d);
  const inches = useTempUnit() === 'F';
  const climate = useClimateFile();
  const { ahead, meta } = useTripMeta(tripCollections);
  const flight = useNextFlight(allCollections, true);
  const covers = useTripCovers();
  // from the middle of the month, people look at the next one
  const [first] = useState(() => new Date(Date.now() + 14 * 24 * 3600000).getMonth());
  const [month, setMonth] = useState(first);
  const [nowMonth] = useState(() => new Date().getMonth());
  const mine = useMemo(() => {
    const start = (c: TripCollection) => tripLeaves(meta[c.id]);
    return ahead
      .filter((c) => c.id !== SHOWCASE && (c.hotelIds.length || start(c)))
      .sort((a, b) => (start(a) || '9999').localeCompare(start(b) || '9999'));
  }, [ahead, meta]);
  const places = (d?.year?.months[month] ?? []).filter((x) => !x.ramadan);
  const rain = (mm: number) => (inches ? `${num1(mm / 25.4)} ${t('inches of rain')}` : `${mm} ${t('mm of rain')}`);
  const placeCard = (x: (typeof places)[number], short?: boolean) => (
    <Choice
      key={x.place}
      title={t(x.place)}
      sub={short ? `${showTemp(x.t)} · ${t('in {0}', { 0: monthLong(month) })}` : `${showTemp(x.t)} · ${rain(x.r)}`}
      badge={x.p < 0 ? t('{0}% below usual', { 0: -x.p }) : x.p > 0 ? t('{0}% above usual', { 0: x.p }) : t('Usual price')}
      badgeColor={x.p < 0 ? '#15803D' : x.p > 0 ? '#8A4B0A' : '#1D1916'}
      {...faceFor(x.id)}
      onPress={() => toPlace(x.place)}
    />
  );
  const row = (kids: React.ReactNode) => <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{kids}</View>;

  const worldMap = mapCard(t('Every hotel on one map'), () => router.push(routes.mapPath as never));

  if (!mine.length) {
    return (
      <SimplePage
        page="trips"
        own
        question={t('Where do you want to go?')}
        hero={places[0] ? asTop(placeCard(places[0])) : undefined}
        above={
          <>
            <Search placeholder={t('A place, a hotel or a mood')} onGo={toPlace} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip on={false} icon="partly-sunny" label={t('By weather')} name={t('Find a place by its weather')} onPress={() => router.push('/by-weather' as never)} />
              <ChipRow inOrder style={{ flex: 1 }} value={String(month)} onPick={(k) => setMonth(Number(k))} items={Array.from({ length: 12 }, (_, i) => (first + i) % 12).map((m) => ({ k: String(m), name: monthShort(m), long: monthLong(m) }))} />
            </View>
          </>
        }
        below={<BigButton icon="add" title={t('I have a trip booked')} onPress={() => { queueTripsCommand('import'); visitFullPage('trips'); }} />}
      >
        {({ room, wide, w, lap }) => {
          if (lap) return <View style={{ height: Math.max(170, room), flexDirection: 'row', gap: GAP }}>{places.slice(1, 3).map((x) => placeCard(x, true))}{worldMap}</View>;
          const h = Math.max(wide ? 340 : 335, room);
          if (!places.length) return <View style={{ height: h }} />;
          if (wide && w > h * 1.1) {
            return (
              <View style={{ height: h, flexDirection: 'row', gap: GAP }}>
                <View style={{ flex: 1.3 }}>{placeCard(places[0])}</View>
                {/* wide pictures one over the other, never tall slices side by side (Oliver, 28 Dec 2026) */}
                <View style={{ flex: 1, gap: GAP }}>{places.slice(1, 2).map((x) => placeCard(x))}{worldMap}</View>
              </View>
            );
          }
          return (
            <View style={{ height: h, gap: GAP }}>
              <View style={{ flex: 1.15 }}>{placeCard(places[0])}</View>
              {row(<>{places.slice(1, wide ? 3 : 2).map((x) => placeCard(x))}{worldMap}</>)}
            </View>
          );
        }}
      </SimplePage>
    );
  }

  const next = mine[0];
  const open = (id: string, plan?: boolean) => {
    const c = mine.find((x) => x.id === id);
    if (!plan && c && coverFirst()) askTripCover(id, photo(c).photo);
    router.setParams({ trip: id } as never);
    stepIn('trips'); // Android's Back comes back here
  };
  const dates = (c: TripCollection) => {
    const a = tripLeaves(meta[c.id]);
    const b = tripEnd(c, meta[c.id]);
    return a ? (b && b !== a ? t('{0} to {1}', { 0: dayMonth(a), 1: dayMonth(b) }) : dayMonth(a)) : t('No dates yet');
  };
  const inDays = (c: TripCollection) => {
    const n = calendarDaysUntil(tripLeaves(meta[c.id]));
    return n == null ? undefined : n < 0 ? t('Now') : inTime(n);
  };
  const stays = (c: TripCollection) => c.hotelIds.map((id) => byId.get(id) ?? byId.get(id.split('#')[0])).filter((h): h is Hotel => !!h);
  // two trips to the same hotel: the second shows its next hotel, or the country (Oliver: never the same thing twice)
  const photo = (c: TripCollection, not?: string) => {
    const list = stays(c);
    // the photo somebody chose, or a flight with no hotels yet: where it goes
    const place = list.length ? null : goesTo(meta[c.id], c.name);
    // the very cover the trip has on its own page (Thailand's boats, not an office block across the road from its hotel), and
    // another one for a second trip to the same place
    const cover = (x: string, l: Hotel[], pl: typeof place, skip?: Set<string>) => tripCover(covers[x], l.length ? l : hotelsNearPlace(hotels, pl), skip, pl);
    const main = next.id !== c.id ? cover(next.id, stays(next), stays(next).length ? null : goesTo(meta[next.id], next.name))?.k : undefined;
    const own1 = cover(c.id, list, place, main ? new Set([main]) : undefined);
    if (own1?.source) return { photo: own1.source, ...(own1.placeholder != null ? { tiny: own1.placeholder, backup: own1.placeholder } : null) } as ReturnType<typeof faceFor>;
    const h = list.find((x) => x.id !== not) ?? undefined;
    if (h || !list[0]) return faceFor(h?.id);
    const iso = isoForCountry(list[0].country);
    const own = REGIONAL_PHOTO_ASSETS[list[0].country.toLowerCase().replace(/ /g, '-')];
    return own || iso ? { photo: own, backup: iso ? countryPhotoOnline(iso) : undefined } : faceFor(list[0].id);
  };
  const stop = next.hotelIds.map((id) => byId.get(id) ?? byId.get(id.split('#')[0])).find(Boolean);
  const start = tripStart(meta[next.id]);
  // under way, the month it is now: a trip from 29 December said "Mexico City in December" on 1 January
  const m = !start ? -1 : (calendarDaysUntil(start) ?? 0) < 0 ? nowMonth : Number(start.slice(5, 7)) - 1;
  const w0 = stop && m >= 0 ? hotelClimate(climate, stop.id) : null;
  const leg = flight && !flight.demo && flight.tripId === next.id ? flight.leg : null;
  const others = mine.slice(1, 2);
  // when the next trip is over, people look at the months after it
  const later = (d?.year?.months[m >= 0 ? m : first] ?? []).filter((x) => !x.ramadan && x.p <= 0 && x.country !== stop?.country).slice(0, 1);
  const facts = [
    leg ? { about: 'travel' as SubjectKey, icon: 'airplane', big: leg.departTime?.split(' ')[0] || dayMonth(leg.date || start), small: t('{0} to {1}', { 0: airportTown(leg.fromCode), 1: airportTown(leg.toCode) }), go: () => router.navigate(routes.flights(leg) as never) } : null,
    w0 ? { ...(w0.rain[m] >= 100 ? { about: 'water' as SubjectKey, icon: 'rainy' } : { about: 'sun' as SubjectKey, icon: 'sunny' }), big: showTemp(w0.high[m]), small: t('{0} in {1}', { 0: stop?.location?.split(/[,/]/).pop()?.trim() || next.name, 1: monthLong(m) }), go: () => { queueTripsCommand('weather'); open(next.id); } } : null,
  ].filter((x): x is { about: SubjectKey; icon: string; big: string; small: string; go: () => void } => !!x);
  const trip = <Choice big title={next.name} sub={dates(next)} badge={inDays(next)} {...photo(next)} onPress={() => open(next.id)} />;
  return (
    <SimplePage
      page="trips"
      own
      question={t('Your next trip')}
      lapQuestion={t('Your trips')}
      hero={trip}
      about={stop}
      below={(wide) => (
        // two trips have their own photo; the rest are one tap away (Oliver, 27 Dec 2026: "what happens if there's multiple trips?")
        <FootPair wide={wide} first={mine.length > 2 ? <SeeAllButton icon="albums" title={t('See all {0} trips', { 0: mine.length })} onPress={() => { queueTripsCommand('trips'); visitFullPage('trips'); }} /> : null}>
          <BigButton icon="add" title={t('Add a trip')} onPress={() => { queueTripsCommand('new'); visitFullPage('trips'); }} />
        </FootPair>
      )}
    >
      {({ room, wide, w, lap }) => {
        const h = Math.max(wide ? 340 : 335, room);
        const fact = facts.length ? (
          <View style={{ flexDirection: 'row', gap: GAP }}>
            {facts.map((f) => {
              // each in the colour of what it is about, and always as tall as the one beside it (Oliver, 29 Dec 2026)
              const k = shade(f.about, isDark);
              return (
              <PressableBounce key={f.small} scaleTo={0.97} wrapStyle={{ flex: 1 }} style={[st.fact, { backgroundColor: k.bg }, facts.length === 1 ? { flexDirection: 'row', alignItems: 'center', gap: 10 } : null]} onPress={() => { lightImpact(); f.go(); }} accessibilityRole="button" accessibilityLabel={`${f.big}, ${f.small}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Ionicons name={f.icon as never} size={21} color={k.ink} />
                  <Text style={{ fontSize: 23, fontWeight: '900', color: k.ink }} maxFontSizeMultiplier={1.3}>{f.big}</Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '600', color: k.ink, ...(facts.length === 1 ? { flex: 1 } : null) }} maxFontSizeMultiplier={1.3} numberOfLines={2}>{f.small}</Text>
                {facts.length === 1 ? <Ionicons name="chevron-forward" size={18} color={k.ink} /> : null}
              </PressableBounce>
              );
            })}
          </View>
        ) : null;
        // beside the big trip: wide pictures one over the other, never tall slices side by side (Oliver, 28 Dec 2026: "it looks a bit ugly")
        const stacked = !lap && wide && w > h * 1.1;
        const more = (
          <View style={{ flex: 1, flexDirection: stacked ? 'column' : 'row', gap: GAP }}>
            {others.length
              ? others.map((c) => <Choice key={c.id} title={c.name} sub={dates(c)} badge={inDays(c)} {...photo(c, stop?.id)} onPress={() => open(c.id)} />)
              : later.map((x) => <Choice key={x.place} title={t(x.place)} sub={t('{0} in {1}', { 0: showTemp(x.t), 1: monthLong(m >= 0 ? m : first) })} badge={t('Where next?')} badgeColor="#1D1916" {...faceFor(x.id)} onPress={() => toPlace(x.place)} />)}
            {mapCard(t('Your stops and route'), () => open(next.id, true))}
          </View>
        );
        if (lap) return <View style={{ height: Math.max(fact ? 250 : 170, room), gap: GAP }}>{fact}{more}</View>;
        if (stacked) {
          return (
            <View style={{ height: h, flexDirection: 'row', gap: GAP }}>
              <View style={{ flex: 1.3 }}>{trip}</View>
              <View style={{ flex: 1, gap: GAP }}>{fact}{more}</View>
            </View>
          );
        }
        return (
          <View style={{ height: h, gap: GAP }}>
            <View style={{ flex: 1.35 }}>{trip}</View>
            {fact}
            {more}
          </View>
        );
      }}
    </SimplePage>
  );
}

function Chip({ on, label, name, icon, tight, half, onPress }: { /** two to a line, in equal columns (a folded Duo) */ half?: boolean; /** on a phone: less space inside, and the line is filled to its edge, so no button sits alone */ tight?: boolean; icon?: React.ComponentProps<typeof Ionicons>['name']; on: boolean; label: string; name?: string; onPress: () => void }) {
  const { colors, isDark } = useThemeColors();
  return (
    <PressableBounce
      scaleTo={0.95}
      wrapStyle={half ? { flexGrow: 1, flexShrink: 1, flexBasis: 0 } : tight ? { flexGrow: 1 } : undefined}
      onPress={() => { selectionTick(); onPress(); }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={name}
      style={[st.chip, { backgroundColor: on ? '#E8501A' : isDark ? '#1F1B18' : '#FFFFFF', borderColor: on ? '#E8501A' : isDark ? '#3A322B' : '#E4D6C6' }, tight ? { paddingHorizontal: 10, gap: 5 } : null]}
    >
      {icon ? <Ionicons name={icon} size={17} color={on ? '#FFFFFF' : isDark ? '#FF9D6B' : '#C2410C'} /> : null}
      <Text style={{ fontSize: 16, fontWeight: '800', color: on ? '#FFFFFF' : colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{label}</Text>
    </PressableBounce>
  );
}

// ------------------------------------------------------------------ Explore

const VIEWS = /\b(?:views?|clifftop|cliffside|overlook(?:s|ing)?|panoram\w*)\b/i;
type Kind = 'beach' | 'city' | 'views' | 'ours';

export function findHotels(hotels: Hotel[], q: string): Hotel[] {
  const named = hotelsNamedIn(q, hotels, 40);
  if (named.length) return named;
  const p = parseTripQuery(fixPlaceTypos(q, hotels));
  // "hotels you filmed in the Maldives": only our own stays, as Ask StayOdds answers it
  return sortTripResults(matchTripInfo(asksForOurs(q) ? hotels.filter(weStayed) : hotels, p).list, p, guest);
}

/** a hotel as one big photo: its logo, name, place, score and price */
function HotelCard({ h, height, calm, onPress }: { h: Hotel; height: number; calm?: boolean; onPress: () => void }) {
  const price = useFromPrice(h);
  const o = computeStayOdds(h).greatStayOdds;
  return (
    <View style={{ height, flex: 1 }}>
      <Choice
        calm={calm}
        title={h.name}
        sub={[h.location || h.country, price].filter(Boolean).join(' · ')}
        score={o != null ? <ScorePlate value={Math.round(o)} size={22} logoFor={h} /> : null}
        {...sharpFace(h.id, h.thumbnail)}
        logo={<BrandPlate brand={h.brand} hotelId={h.id} height={18} maxWidth={96} />}
        onPress={onPress}
      />
    </View>
  );
}

export function SimpleExplore() {
  const { faceFor } = usePhotoFor();
  const { colors } = useThemeColors();
  const { hotels } = useStayOdds();
  const params = useLocalSearchParams<{ q?: string }>();
  const [kind, setKind] = useState<Kind | null>(null);
  const [q, setQ] = useState('');
  const [more, setMore] = useState(12);
  // a place asked for by another page (Trips' photos, a link), taken once
  const asked = typeof params.q === 'string' ? params.q.trim() : '';
  const [seen, setSeen] = useState('');
  if (asked !== seen) {
    setSeen(asked);
    if (asked) {
      setKind(null);
      setQ(asked);
      setMore(12);
    }
  }
  // so the same place can be asked for again
  const forget = () => {
    if (asked) router.setParams({ q: undefined } as never);
  };
  const list = useMemo(() => {
    if (q) return findHotels(hotels, q);
    if (!kind) return [];
    if (kind === 'ours') return hotels.filter(isVisitedProperty).sort((a, b) => odds(b) - odds(a));
    if (kind === 'views') return hotels.filter((h) => VIEWS.test(`${h.standout ?? ''} ${h.verdict ?? ''}`)).sort((a, b) => odds(b) - odds(a) || guest(b) - guest(a));
    return hotels.filter((h) => isKind(h, kind === 'beach' ? 'b' : 'c')).sort((x, y) => odds(y) - odds(x) || guest(y) - guest(x));
  }, [hotels, q, kind]);
  const pick = (k: Kind) => {
    forget();
    setQ('');
    setMore(12);
    setKind(k);
  };
  const names: Record<Kind, string> = { beach: t('Beach'), city: t('City'), views: t('Views'), ours: t('Our own stays') };
  const clear = () => {
    forget();
    setQ('');
    setKind(null);
  };
  const focused = useIsFocused();
  const inList = Boolean(q || kind);
  useEffect(() => {
    if (!inList || !focused || Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      clear();
      return true;
    });
    return () => sub.remove();
  }, [inList, focused]);
  const count = hotels.length >= 1000 ? `${fmtNum(Math.floor(hotels.length / 1000) * 1000)}+` : `${fmtNum(4000)}+`;
  const search = <Search key={q} start={q} placeholder={t('Search {count} hotels').replace('{count}', count)} onGo={(x) => { forget(); setKind(null); setMore(12); setQ(x); }} />;
  if (inList) {
    return (
      <SimplePage
        key="list"
        page="explore"
        // a whole sentence stood twice, once as a three-line heading and again in the box (30 Dec 2026)
        question={q.split(/\s+/).length >= 4 && list.length ? (list.length === 1 ? t('1 hotel') : t('{0} hotels', { 0: fmtNum(list.length) })) : q || names[kind as Kind]}
        back={clear}
        above={search}
        hero={list[0] ? <LaptopHotel h={list[0]} onPress={() => openHotel(list[0].id)} /> : undefined}
        below={list.length > more ? <BigButton icon="chevron-down" title={t('See more')} onPress={() => setMore((n) => n + 12)} /> : null}
      >
        {({ w, lap }) => {
          const cols = w >= 1000 ? 3 : w >= 600 ? 2 : 1;
          const shown = list.slice(lap ? 1 : 0, lap ? more + 1 : more);
          if (lap && list.length === 1) return null;
          if (!shown.length) return <SuggestMissing name={q} />;
          const rows = Array.from({ length: Math.ceil(shown.length / cols) }, (_, i) => shown.slice(i * cols, i * cols + cols));
          return (
            <View style={{ gap: GAP }}>
              {rows.map((r) => (
                <View key={r[0].id} style={{ flexDirection: 'row', gap: GAP }}>
                  {r.map((h) => <HotelCard key={h.id} h={h} height={cols === 1 ? 210 : 230} onPress={() => openHotel(h.id)} />)}
                </View>
              ))}
            </View>
          );
        }}
      </SimplePage>
    );
  }
  const card = (k: Kind, id: string, sub: string, face?: ReturnType<typeof sharpFace>) => (
    <Choice key={k} title={names[k]} sub={sub} photo={HOME_HOTEL_PHOTOS[id]} tiny={HOME_TINY[id]} {...face} onPress={() => pick(k)} />
  );
  return (
    <SimplePage key="kinds" page="explore" question={t('What kind of stay?')} above={search} hero={asTop(card('beach', 'st-regis-maldives', t('Sand, reef and warm sea')))}>
      {({ room, wide, w, lap }) => {
        const map = mapCard('', () => router.push(routes.mapPath as never));
        const weather = <Choice title={t('Weather')} sub="" {...faceFor('banyan-tree-samui')} onPress={() => router.push('/by-weather' as never)} />;
        const awards = <Choice title={t('Awards')} sub="" {...faceFor('il-san-pietro-positano')} onPress={() => router.push('/awards' as never)} />;
        const city = card('city', 'hotel-d-angleterre-geneva', t('In the middle of it all'));
        const views = card('views', 'belmond-caruso-amalfi', t('Hills, cliffs and sea views'));
        const ours = card('ours', '', t('Filmed and scored by us'), sharpFace('the-sira-lombok', hotels.find((h) => h.id === 'the-sira-lombok')?.thumbnail));
        if (lap) {
          return (
            <View style={{ height: Math.max(332, room), gap: GAP }}>
              <View style={{ flex: 1.3, flexDirection: 'row', gap: GAP }}>{city}{views}{ours}</View>
              <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{map}{weather}{awards}</View>
            </View>
          );
        }
        // sideways screens (the open Duo, an iPad on its side): the map is a tall card down the side, the shape the world map
        // was drawn for, not a thin strip along the bottom (Oliver, 27 Dec 2026)
        const side = wide && w > room;
        return (
        <View style={{ height: Math.max(side ? 340 : 440, room), gap: GAP, flexDirection: side ? 'row' : 'column' }}>
          <View style={{ flex: side ? 2.1 : 2, gap: GAP }}>
          <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>
            {card('beach', 'st-regis-maldives', t('Sand, reef and warm sea'))}
            {city}
          </View>
          <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>
            {views}
            {ours}
          </View>
          </View>
          <View style={{ flex: 0.9, flexDirection: side ? 'column' : 'row', gap: GAP }}>
            {map}
            {weather}
            {awards}
          </View>
        </View>
        );
      }}
    </SimplePage>
  );
}

// ------------------------------------------------------------------ Compare

/** A long name without its brand and town ("Vana Belle, a Luxury Collection Resort, Koh Samui"): the card shows both already, and the whole name was half the size of the others. */
const cardName = (n: string) => (n.length > 32 ? shortHotel(n) : n);

export function SimpleCompare() {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  // a shut Duo: the clock's column lies over the sheet's top right
  const rail = useRailInsets();
  const { hotels, compareA, compareB, compareC, setCompareA, setCompareB, setCompareC } = useStayOdds();
  const a = useMemo(() => hotels.find((h) => h.id === compareA) ?? hotels[0], [hotels, compareA]);
  const b = useMemo(() => hotels.find((h) => h.id === compareB && h.id !== a?.id) ?? hotels.find((h) => h.id !== a?.id), [hotels, compareB, a]);
  const c = useMemo(() => (compareC && compareC !== a?.id && compareC !== b?.id ? hotels.find((h) => h.id === compareC) : undefined), [hotels, compareC, a, b]);
  // the best rated where these two are, or the next best: the same rule as the full page
  const third = useMemo(() => (a && b && !c ? thirdHotel(hotels, a, b) : null), [hotels, a, b, c]);
  const [side, setSide] = useState<'a' | 'b' | 'c' | null>(null);
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    if (!side) return [];
    const others = [side === 'a' ? null : a?.id, side === 'b' ? null : b?.id, side === 'c' ? null : c?.id];
    const base = q ? findHotels(hotels, q) : hotels.filter(isVisitedProperty).sort((x, y) => odds(y) - odds(x));
    return base.filter((h) => !others.includes(h.id)).slice(0, 40);
  }, [side, q, hotels, a, b, c]);
  const card = (h: Hotel | undefined, s: 'a' | 'b' | 'c') =>
    h ? (
      // the photo opens the hotel and the pen changes it, as on the full page (Oliver, 30 Dec 2026)
      <View key={s} style={{ flex: 1 }}>
        <Choice big={!c} clear={s === 'c' ? 66 : undefined} title={cardName(h.name)} sub={h.location || h.country} {...sharpFace(h.id, h.thumbnail)} logo={<BrandPlate brand={h.brand} hotelId={h.id} height={20} maxWidth={110} />} onPress={() => openHotel(h.id)} />
        <ComparePen name={h.name} size={42} onPress={() => { setQ(''); setSide(s); }} style={{ right: 12, top: 12 }} />
      </View>
    ) : null;
  // side by side when there is more width than height, else one over the other
  const cards = (w: number, h: number, flat?: boolean) => {
    const row = flat || w > h * 1.1;
    return (
      <View style={{ height: h, gap: GAP, flexDirection: row ? 'row' : 'column' }}>
        {card(a, 'a')}
        {card(b, 'b')}
        {c ? (
          <View style={{ flex: 1 }}>
            {card(c, 'c')}
            {/* half way down, clear of the VS on the card's edge */}
            <View pointerEvents="box-none" style={{ position: 'absolute', right: 14, top: 0, bottom: 0, justifyContent: 'center' }}>
              <PressableBounce onPress={() => { lightImpact(); setCompareC(null); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Remove this hotel')} style={[st.round, { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(20,16,13,0.82)', borderWidth: 1.5, borderColor: '#FFFFFF' }]}>
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </PressableBounce>
            </View>
          </View>
        ) : null}
        {(c ? [1 / 3, 2 / 3] : [1 / 2]).map((at) => {
          const size = c ? 48 : 62;
          return (
            <View key={at} pointerEvents="none" style={[st.vs, { width: size, height: size, borderRadius: size / 2, position: 'absolute' }, row ? { left: w * at - size / 2, top: h / 2 - size / 2 } : { right: 84, top: h * at - size / 2 }]}>
              <Text style={{ color: '#C2410C', fontSize: c ? 16 : 20, fontWeight: '900' }} maxFontSizeMultiplier={1.1}>VS</Text>
            </View>
          );
        })}
      </View>
    );
  };
  return (
    <>
      <SimplePage
        page="compare"
        question={t('Which one is better?')}
        hero={a && b ? ({ w, h }) => cards(w, h, true) : undefined}
        extra={!c && a && b ? (
              <PressableBounce
                scaleTo={0.97}
                style={[st.third, { borderColor: isDark ? '#FF8B5E' : '#E8501A' }]}
                onPress={() => { lightImpact(); const add = third?.hotel ?? thirdFallback(hotels, a, b); if (add) setCompareC(add.id); }}
                accessibilityRole="button"
                accessibilityLabel={third ? `${t('Add a third hotel')}, ${third.hotel.name}` : t('Add a third hotel')}
              >
                <Ionicons name="add-circle" size={24} color={isDark ? '#FF8B5E' : '#E8501A'} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3} numberOfLines={1}>{t('Add a third hotel')}</Text>
                  {third ? (
                    <Text style={{ fontSize: 15, fontWeight: '600', color: colors.inkSecondary }} maxFontSizeMultiplier={1.3} numberOfLines={2}>
                      {`${third.hotel.name}, ${t(third.next ? (third.near ? 'next best rated near {0}' : 'next best rated in {0}') : third.near ? 'best rated near {0}' : 'best rated in {0}', { 0: third.place })}`}
                    </Text>
                  ) : null}
                </View>
              </PressableBounce>
            ) : null}
        below={
            <BigButton icon="git-compare" title={t('Compare them')} onPress={() => { if (a) setCompareA(a.id); if (b) setCompareB(b.id); setCompareC(c?.id ?? null); visitFullPage('compare'); }} />
        }
      >
        {({ room, w, lap }) => (lap ? null : cards(w, Math.max(360, room)))}
      </SimplePage>
      <Modal visible={side !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSide(null)}>
        <View style={{ flex: 1, backgroundColor: colors.sand, paddingHorizontal: 18, paddingTop: Platform.OS === 'android' ? insets.top + 14 : 18, gap: GAP }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: Platform.OS === 'ios' ? rail.right : 0 }}>
            <Text style={{ flex: 1, fontSize: 26, fontWeight: '900', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t('Choose a hotel')}</Text>
            <PressableBounce onPress={() => setSide(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')} style={[st.round, { backgroundColor: isDark ? '#2B2521' : '#FFFFFF' }]}>
              <Ionicons name="close" size={20} color={colors.inkPrimary} />
            </PressableBounce>
          </View>
          <Search key={q} start={q} placeholder={t('A hotel, a brand or a place')} onGo={setQ} />
          <FlatList
            data={list}
            keyExtractor={(h) => h.id}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={{ gap: GAP, paddingBottom: insets.bottom + 20 }}
            initialNumToRender={6}
            ListEmptyComponent={<SuggestMissing name={q} close={() => setSide(null)} />}
            renderItem={({ item }) => (
              <HotelCard
                h={item}
                height={170}
                calm
                onPress={() => {
                  (side === 'a' ? setCompareA : side === 'b' ? setCompareB : setCompareC)(item.id);
                  setSide(null);
                }}
              />
            )}
          />
        </View>
      </Modal>
    </>
  );
}

// ------------------------------------------------------------------ Find by weather

const HEATS: { k: Heat; n: string; i: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { k: 'hot', n: 'Hot', i: 'flame' },
  { k: 'warm', n: 'Warm', i: 'sunny' },
  { k: 'mild', n: 'Mild', i: 'leaf' },
  { k: 'cold', n: 'Cold', i: 'snow' },
];
const WISHES: { k: Extra; n: string; i: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { k: 'dry', n: 'Little rain', i: 'umbrella' },
  { k: 'sea', n: 'Warm sea', i: 'water' },
  { k: 'sky', n: 'Blue skies', i: 'partly-sunny' },
  { k: 'air', n: 'Not humid', i: 'thermometer' },
  { k: 'price', n: 'Cheaper than usual', i: 'pricetag' },
];

/**
 * Where to go for the weather you want, in the month you can go (Oliver, 27 Dec 2026: "maybe in the trip planning we should
 * have a tab for based on weather ... having it just in Insights seems like a shame").
 */
export function SimpleByWeather() {
  const winW = useWindowDimensions().width;
  const phone = winW < 600;
  // an open fold has room for all five wishes on one line when they stand a little closer (29 Dec 2026)
  const snug = winW < 900;
  const { colors } = useThemeColors();
  const d = useSite();
  const { faceFor } = usePhotoFor(d);
  const inches = useTempUnit() === 'F';
  const [first] = useState(() => new Date(Date.now() + 14 * 24 * 3600000).getMonth());
  const [month, setMonth] = useState(first);
  const [heat, setHeat] = useState<Heat | null>('warm');
  const [extras, setExtras] = useState<Extra[]>(['dry']);
  const [more, setMore] = useState(12);
  const [wraps, setWraps] = useState(false);
  const narrow = phone && wraps;
  const wx = useMemo(() => (d?.year ? withBuiltIn(d.year).wx ?? [] : []), [d]);
  const list = useMemo(() => findByWeather(wx, month, heat, extras), [wx, month, heat, extras]);
  const rain = (mm: number) => (inches ? `${num1(mm / 25.4)} ${t('inches of rain')}` : `${mm} ${t('mm of rain')}`);
  const range = (k: Heat) => (k === 'hot' ? `${showTemp(HEAT.hot[0])}+` : k === 'cold' ? `< ${showTemp(HEAT.cold[1] + 1)}` : t('{0} to {1}', { 0: showTemp(HEAT[k][0]), 1: showTemp(HEAT[k][1]) }));
  const placeCard = (x: (typeof list)[number]) => (
    <Choice
      key={x.place}
      title={t(x.place)}
      sub={[showTemp(x.t), rain(x.mm), x.warmSea != null ? t('Sea {0}', { 0: showTemp(x.warmSea) }) : ''].filter(Boolean).join(' · ')}
      badge={x.price == null ? undefined : x.price < 0 ? t('{0}% below usual', { 0: -x.price }) : x.price > 0 ? t('{0}% above usual', { 0: x.price }) : t('Usual price')}
      badgeColor={(x.price ?? 0) < 0 ? '#15803D' : (x.price ?? 0) > 0 ? '#8A4B0A' : '#1D1916'}
      {...faceFor(x.id)}
      onPress={() => toPlace(x.place)}
    />
  );
  return (
    <SimplePage
      page="trips"
      pushed
      noWatch
      noFull
      question={t('What weather do you want?')}
      hero={list[0] ? asTop(placeCard(list[0])) : undefined}
      above={
        <>
          <ChipRow inOrder value={String(month)} onPick={(k) => { setMore(12); setMonth(Number(k)); }} items={Array.from({ length: 12 }, (_, i) => (first + i) % 12).map((m) => ({ k: String(m), name: monthShort(m), long: monthLong(m) }))} />
          {/* four that do not fit on one line go two and two, never three with "Cold" alone across the page (folded Duo, 29 Dec 2026) */}
          <View onLayout={(e) => { if (phone && !narrow && e.nativeEvent.layout.height > 75) setWraps(true); }} style={{ gap: 8 }}>
            {(narrow ? [HEATS.slice(0, 2), HEATS.slice(2)] : [HEATS]).map((line) => (
              <View key={line.map((x) => x.k).join()} style={{ flexDirection: 'row', flexWrap: narrow ? 'nowrap' : 'wrap', gap: 8 }}>
                {line.map((x) => (
                  <Chip key={x.k} tight={phone} half={narrow} on={heat === x.k} icon={x.i} label={t(x.n)} name={`${t(x.n)}, ${range(x.k)}`} onPress={() => { setMore(12); setHeat((h) => (h === x.k ? null : x.k)); }} />
                ))}
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {WISHES.map((x) => (
              <Chip key={x.k} tight={snug} on={extras.includes(x.k)} icon={x.i} label={t(x.n)} onPress={() => { setMore(12); setExtras((e) => (e.includes(x.k) ? e.filter((y) => y !== x.k) : [...e, x.k])); }} />
            ))}
          </View>
          <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '700', color: colors.inkSecondary }} accessibilityLiveRegion="polite">
            {[t('{0} places in {1}', { 0: list.length, 1: monthLong(month) }), heat ? range(heat) : ''].filter(Boolean).join(' · ')}
          </Text>
        </>
      }
      below={list.length > more ? <BigButton icon="chevron-down" title={t('See more')} onPress={() => setMore((n) => n + 12)} /> : null}
    >
      {({ w, lap }) => {
        if (!wx.length) return <View style={{ height: 300 }} />;
        if (!list.length) return <Text style={{ fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.inkSecondary, paddingVertical: 20 }}>{t('Nowhere fits all of that in {0}. Take one wish away, or try another month.', { 0: monthLong(month) })}</Text>;
        const cols = w >= 1000 ? 3 : w >= 600 ? 2 : 1;
        const shown = list.slice(lap ? 1 : 0, lap ? more + 1 : more);
        return (
          <View style={{ gap: GAP }}>
            {Array.from({ length: Math.ceil(shown.length / cols) }, (_, i) => shown.slice(i * cols, i * cols + cols)).map((r) => (
              <View key={r[0].place} style={{ flexDirection: 'row', gap: GAP, height: 196 }}>
                {r.map((x) => placeCard(x))}
                {Array.from({ length: cols - r.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
              </View>
            ))}
          </View>
        );
      }}
    </SimplePage>
  );
}

// ------------------------------------------------------------------ Insights

export function SimpleInsights() {
  const d = useSite();
  const { faceFor } = usePhotoFor(d);
  const go = (tab: string) => {
    router.setParams({ tab } as never);
    stepIn('insights');
  };
  const ny = d?.year?.ny[0];
  const sun = d?.year?.sun[0];
  const wow = d?.disappoint[0];
  const prices = <Choice title={t('Prices')} sub={ny ? t('{0} costs {1} times its usual price at New Year', { 0: t(ny.place), 1: num1(ny.x) }) : ''} {...faceFor(ny?.id)} onPress={() => go('prices')} />;
  return (
    <SimplePage page="insights" question={t('Good to know before you book')} hero={asTop(prices)}>
      {({ room, w, lap }) => {
        const h = Math.max(lap ? 180 : 390, room);
        const weather = <Choice title={t('Weather')} sub={t('Sun, sea, snow and rain, month by month')} {...faceFor(sun?.id)} onPress={() => go('weather')} />;
        const guests = <Choice title={t('Guest scores')} sub={t('Award winners that guests do not love')} {...faceFor(wow?.id)} onPress={() => go('guests')} />;
        // a big one and two beside it, as on Road trip: three in a row were tall slices on an open Duo (29 Dec 2026)
        if (!lap && w > h * 1.25) {
          return (
            <View style={{ height: h, gap: GAP, flexDirection: 'row' }}>
              <View style={{ width: Math.round((w - GAP) * (1.3 / 2.3)) }}>{prices}</View>
              <View style={{ flex: 1, gap: GAP }}>{weather}{guests}</View>
            </View>
          );
        }
        return (
          <View style={{ height: h, gap: GAP, flexDirection: lap ? 'row' : 'column' }}>
            {lap ? null : prices}
            {weather}
            {guests}
          </View>
        );
      }}
    </SimplePage>
  );
}

const st = StyleSheet.create({
  // side by side with every word on one line, or one under the other where half a page is too narrow for that
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  even: { width: 0, flexGrow: 1 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  third: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 27, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 8 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1.5 },
  big: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, borderRadius: 27, backgroundColor: '#C2410C', paddingHorizontal: 14 },
  chip: { flexDirection: 'row', gap: 7, minHeight: 42, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  fact: { flexGrow: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  vs: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
});
