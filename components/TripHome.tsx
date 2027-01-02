import { useFlightSoon, useIsFoldable } from '../lib/tips';
import { useRailInsets, useFoldablePosture } from '../lib/layout';
import { Ionicons } from '../lib/SystemIcon';
import { Stack, useIsFocused, useLocalSearchParams, useNavigation, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, I18nManager, BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PressableBounce } from './Motion';
import { Modal } from './FadeModal';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { lightImpact } from '../lib/haptics';
import { useAdaptiveLayout, useAndroidBarSpace } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { searchAreaBounds } from '../lib/searchArea';
import { suggestSearches } from '../lib/searchSuggest';
import { SearchSuggestions } from './SearchSuggestions';
import { useStayOdds } from '../lib/store';
import { Colors, Fonts, useThemeColors } from '../lib/theme';
import { matchTripInfo, nextSurprise, parseTripQuery, sortTripResults, tripChips } from '../lib/tripQuery';
import { asksForOurs, fixPlaceTypos, hotelsNamedIn, searchUnsure } from '../lib/onDeviceAI';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';
import { getLanguage, LANGUAGES, setLanguage, t, type Lang } from '../lib/i18n';
import { setAppearance, useAppearanceMode } from '../lib/appearance';
import { openStoreReviewPage } from '../lib/storeReview';
import { hasDetailedScore } from './ScoreOfTheDay';
import { ShortHotels } from './ShortHotels';
import { HotelPhotoCard } from './HotelPhotoCard';
import { SearchHeader } from './SearchHeader';
import { SwipeAway } from './SwipeAway';
import { SimpleHome, SimpleHomeTop } from './SimpleHome';
import { LaptopHotel, LaptopTop } from './LaptopTop';
import { useLaptop } from '../lib/laptop';
import { FlightsRound } from './SimplePageBar';
import { backToSimpleHome, useHomeView } from '../lib/simpleHome';
import { FullTop, PageTabs } from './FullPage';
import { HOME_TABS, HomeFull, HomeFullTop, HomeHero, SotdTop, type HomeTab } from './HomeFull';
import { topPhotoHeight } from './PhotoTop';
import { WatchRound, watchIconHeader } from './WatchHeader';
import { noWatchHeader } from './WatchHeader';
import { useRecentHotelViews } from '../lib/recentHotels';
import { HomeWalk } from './HomeWalk';
import { PassportInvitation } from './flights/PassportInvitation';
import { walkRef } from '../lib/homeWalk';
import { WelcomeTour } from './WelcomeTour';
import { GuideSheet } from './GuideSheet';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import { AskStayOdds } from './AskStayOdds';
import { FlightPeek } from './FlightsScreen';
import { onlyFlight } from '../lib/flightText';
import { useOnDeviceAI } from '../lib/onDeviceAI';
import { weStayed } from '../lib/scoreLogo';
import { dkTone } from '../lib/appearance';

const guest = (h: Hotel) => h.verifiedGuest?.licensed?.normalized100 ?? 0;
const SHOW = 24;

/**
 * Home: shows instantly (everything above the results is built into the app, no data needed).
 * Describe a trip in plain English, like stayodds.com's trip finder, or jump to the other parts.
 */
export function TripHome() {
  const router = useRouter();
  const focused = useIsFocused();
  // the status bar only while Home itself is on screen: with native tabs Home stayed "focused" under the Trips tab,
  // so its dark status bar beat the trip page's light one on the black globe (QA 12 Dec, iPad light mode)
  const pathname = usePathname();
  const homeOnScreen = focused && (pathname === '/' || pathname === '' || pathname === '/index');
  const { colors, isDark } = useThemeColors();
  // and natively, which is what iOS reads with native tabs (lib/useScreenStatusBar.ts)
  const [langOpen, setLangOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const look = useAppearanceMode();
  const { hotels, videos, allCollections: tripCollections } = useStayOdds();
  const recentViews = useRecentHotelViews();
  const recentViewIds = useMemo(() => recentViews.map((e) => e.id), [recentViews]);
  const { horizontalPadding } = useAdaptiveLayout();
  const params = useLocalSearchParams<{ q?: string }>();
  const initial = typeof params.q === 'string' ? params.q : '';
  const [text, setText] = useState(initial);
  // On-device AI (Apple Intelligence / Gemini Nano, N68/N69): on phones that have it, a sentence typed in the Home box
  // ("quiet beach hotel for a couple in May") opens Ask StayOdds, like Explore search. Other phones keep the trip search.
  const ai = useOnDeviceAI();
  const [askOpen, setAskOpen] = useState(false);
  // a notification or a link opened another page: the Ask sheet must not stay on top of it
  useEffect(() => { if (!focused) setAskOpen(false); }, [focused]);
  const [askQuery, setAskQuery] = useState('');
  const askable = (q: string) => ai.available && q.trim().split(/\s+/).length >= 3;
  // one box for both (Oliver 17 Dec 2026: "a double use of that button"): a trip ("a week in Thailand in March",
  // "10 nights Japan and Bali") opens Plan it like Uncharted Itinerary; a hotel wish still goes to Ask StayOdds
  const tripLike = (q: string) =>
    q.trim().split(/\s+/).length >= 2 && /\b(week|weeks|fortnight|nights?|days?|trip|itinerary|route|plan|honeymoon|tour|road ?trip|holiday|getaway|then)\b/i.test(q);
  // a flight number ("BA277", "tg 607") shows that flight, live, under the box (Oliver, 30 Dec 2026). Only a code and a number, and
  // a hotel with that very name goes first
  const flightLike = (q: string) => !!onlyFlight(q) && !hotels.some((h) => h.name.toLowerCase() === q.trim().toLowerCase());
  const openPlan = (q: string) => {
    lightImpact();
    router.push({ pathname: '/plan-like-oliver', params: { q: q.trim() } } as never);
  };
  // the hint is picked by the field's real width, so it's never cut to "3…" (Duo outer screen, 4 Dec)
  const [searchW, setSearchW] = useState(0);
  const [query, setQuery] = useState(initial);
  const [peekW, setPeekW] = useState(0);
  const [limit, setLimit] = useState(SHOW);

  // the search box without the phone's AI (Oliver 23 Dec 2026: "we don't want to have 0 results and we don't want to have
  // the wrong place"): a hotel named in the words is shown first; misspelt places are put right; and a place we don't
  // know gets "Did you mean" choices instead of hotels from somewhere else
  const named = useMemo(() => (query && hotels.length ? hotelsNamedIn(query, hotels, 40) : []), [query, hotels]);
  const parsed = useMemo(() => parseTripQuery(query && hotels.length ? fixPlaceTypos(query, hotels) : query), [query, hotels]);
  const placeUnsure = useMemo(() => (query && hotels.length && !named.length ? searchUnsure(query, hotels) : null), [query, hotels, named]);
  const tripMatch = useMemo(
    () => (query && !named.length && !placeUnsure ? matchTripInfo(asksForOurs(query) ? hotels.filter(weStayed) : hotels, parsed) : { list: [] as Hotel[], loose: false }),
    [hotels, parsed, query, named, placeUnsure]
  );
  const tripResults = useMemo(() => sortTripResults(tripMatch.list, parsed, guest), [tripMatch, parsed]);
  const results = named.length ? named : tripResults;
  // nothing found, or only loose typo matches ("morroko" found Morro Jable in Spain): offer what it might be
  const unsure = useMemo(
    () => placeUnsure ?? (query && hotels.length && (!results.length || tripMatch.loose) ? searchUnsure(query, hotels, true) : null),
    [placeUnsure, query, hotels, results.length, tripMatch.loose]
  );
  const understoodChips = named.length ? [`🏨 "${query}"`] : tripChips(hotels, parsed);
  const resultsArea = useMemo(() => (results.length ? searchAreaBounds(results) : null), [results]);
  // predictive search while typing: "sing" offers Singapore (Oliver, 6 Dec 2026)
  const counts = useRef(new Map<string, number>());
  useEffect(() => counts.current.clear(), [hotels]);
  const countOf = (label: string) => {
    const had = counts.current.get(label);
    if (had != null) return had;
    const n = hotelsNamedIn(label, hotels, 40).length || matchTripInfo(hotels, parseTripQuery(label)).list.length;
    counts.current.set(label, n);
    return n;
  };
  const offered = useMemo(() => (text.trim().length >= 2 && text.trim() !== query ? suggestSearches(hotels, text, 8, true) : []), [hotels, text, query]);
  // "Bali" and "East Bali" find the same hotels: the shorter name says it once
  const suggestions = offered
    .filter((s) => s.kind !== 'place' || !offered.some((o) => o !== s && o.kind === 'place' && o.label.length < s.label.length && s.label.toLowerCase().includes(o.label.toLowerCase()) && countOf(o.label) === countOf(s.label)))
    .slice(0, 5);

  const ready = hotels.length > 0;
  const { height, width } = useWindowDimensions();
  // iPad-sized windows (not the unfolded Duo): the P4 Home with the live trip map
  // Duo / foldables: open (600pt+ wide, smaller than an iPad) or folded (a wider-than-iPhone outer screen)
  const fold = useFoldablePosture();
  const flightSoon = useFlightSoon(2);
  const foldable = useIsFoldable(); // an iPhone 17 was told to half fold itself (29 Dec 2026)
  // a book-style Android foldable opened flat (Pixel Fold, Galaxy Z Fold): a near-square inner screen. It gets the
  // Duo layout (map beside Score of the Day), not the iPad one, even though it is iPad-sized (Oliver 5 Dec).
  const squareFold = Platform.OS === 'android' && Math.min(width, height) >= 600 && Math.max(width, height) / Math.min(width, height) < 1.35 && Math.max(width, height) < 1100;
  const bigTablet = Math.min(width, height) >= 740 && width >= 740 && !squareFold;
  const duoOpen = !bigTablet && (width >= 600 || fold.isUnfolded || fold.isTabletop || squareFold);
  const safe = useSafeAreaInsets();
  const rail = useRailInsets();
  const insets = { ...safe, left: rail.left, right: rail.right };
  // next to the Android rail the content starts 16dp from the pill (Material 3), not 26 (Oliver, Pixel Fold 9 Dec)
  const leftPad = rail.left > safe.left ? 10 : horizontalPadding;
  // The open Duo's tab rail floats over the right edge. Turned one way the Duo gives no right inset for it, so the
  // whole page (every row, not only the top ones) keeps clear of it; the other way its own inset already clears it.
  // One value for the whole page, so every row ends at the same right edge (Oliver 12 Dec).
  // Oliver's real Duo (12 Dec, 15:45): with a right inset of its own smaller than the rail (or none) the right column
  // ran under the rail and off the edge ("Mandapa, a Ritz-Carlton Reserv", Near you tiles cut). The rail (about 50 pt
  // wide, 24 pt from the edge) is only there when the open Duo is landscape; upright it has a bottom tab bar, and the
  // old fixed 72 pt left an empty strip down the right. So: room for the rail plus a gap, less what the inset gives.
  const DUO_RAIL_CLEAR = 96;
  const duoRailPad = process.env.EXPO_OS === 'ios' && duoOpen && !bigTablet && width > height ? Math.max(0, DUO_RAIL_CLEAR - (I18nManager.isRTL ? safe.left : safe.right) - horizontalPadding) : 0;
  // Arabic and Farsi: the rail is still on the real right, which styles call left there
  const padStart = I18nManager.isRTL ? duoRailPad : 0;
  const padEnd = I18nManager.isRTL ? 0 : duoRailPad;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scrollRef = useRef<any>(null);
  const run = (qText: string) => {
    lightImpact();
    setText(qText);
    setQuery(qText.trim());
    setLimit(SHOW);
    // scroll to where the results really start (measured), not a fixed guess: on the folded Duo the guess landed
    // halfway down the list (Oliver, 6 Dec 2026)
    if (qText.trim()) {
      pendingScroll.current = true;
      // the keyboard covered the hotels it had just found (26 Dec 2026)
      Keyboard.dismiss();
    }
  };
  // a link with words in it, opened while Home is already there
  const asked = useRef(initial);
  useEffect(() => {
    if (!initial || asked.current === initial) return;
    asked.current = initial;
    run(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);
  // the results swiped away, closed, or Android's Back: Home again, at its top
  const closeSearch = () => {
    lightImpact();
    setText('');
    setQuery('');
    setLimit(SHOW);
    setTimeout(() => scrollRef.current?.scrollTo({ y: Platform.OS === 'ios' ? -pageTop : 0, animated: false }), 30);
  };
  const closeRef = useRef(closeSearch);
  closeRef.current = closeSearch;
  const openAsk = (qText: string) => {
    lightImpact();
    setAskQuery(qText.trim());
    setAskOpen(true);
  };
  // the simple Home first (lib/simpleHome.ts); null for the moment before the phone's own choice is read
  const homeView = useHomeView();
  const simple = homeView === 'simple';
  // the draft short Hotels page: "See more" opens the rest until Hotels is tapped again
  const [more, setMore] = useState(false);
  const full = Boolean(homeView) && !simple;
  // the short Hotels page has no tabs: it is one screen by itself
  const tabbed = full && (homeView === 'full' || more);
  const [tab, setTab] = useState<HomeTab>('today');
  // the full page puts Watch in the phone's own header: the simple Home has its own, so it goes again
  const navigation = useNavigation();
  useEffect(() => {
    if (homeView === 'simple' && Platform.OS === 'ios') navigation.setOptions(noWatchHeader as never);
  }, [homeView, navigation]);
  // where the page rests on the screen (measured: iOS adds room for the status bar and the bar by itself), so the
  // simple Home's cards fill it exactly down to the tab bar, and coming back to it lands at the very top
  const headRef = useRef<React.ComponentRef<typeof View>>(null);
  const dragged = useRef(false);
  const [openTop, setPageTop] = useState(0);
  // half folded like a laptop the page begins under the fold, so it rests at 0
  const lap = useLaptop({ off: !homeView || !hotels.length });
  // the full page makes its own room for the clock and our logo, as Trips and Flights do. Left to the phone, a Duo made the room and then put the page
  // above it without a word, and only the photo showed (Oliver, 2 Jan 2027: "The top bar is not shown ... I had to pull it down")
  const ownRoom = Platform.OS === 'ios' && Boolean(homeView) && !simple && !lap.on;
  const pageTop = lap.on || ownRoom ? 0 : openTop;
  const [cards, setCards] = useState({ y: 0, w: 0 });
  const androidBar = useAndroidBarSpace();
  const simpleBottom = Math.max(insets.bottom, androidBar) + 10;
  const lapOn = useRef(false);
  const scrollY = useRef(0);
  const barRef = useRef(0);
  useEffect(() => { barRef.current = simple ? openTop || safe.top : 0; }, [openTop, safe.top, simple]);
  useLayoutEffect(() => {
    if (lapOn.current === lap.on) return undefined;
    lapOn.current = lap.on;
    if (Platform.OS !== 'ios') return undefined;
    const at = scrollY.current;
    // iOS puts a page at rest back by itself
    if (!lap.on && at <= 4) return undefined;
    // the same words stay at the top: the open page begins under the phone's bar, the folded one does not. The bar's
    // height is read once the phone has settled: during the change it is still the other pose's
    const id = setTimeout(() => {
      const bar = barRef.current;
      scrollRef.current?.scrollTo({ y: lap.on ? (at > 0 ? at + bar : 0) : at - bar, animated: true });
    }, 450);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lap.on]);
  // the full page opens with our logo and a photo in a box, like Trips and Flights (Oliver, 2 Jan 2027)
  const photoTop = tabbed && !lap.on;
  const column = Platform.OS === 'ios' && Math.max(safe.left, safe.right) > 40;
  const heroTop = Math.max(safe.top, 12) + 54;
  const heroH = topPhotoHeight(width, height);
  // natively too, which is what iOS reads with native tabs (lib/useScreenStatusBar.ts)
  useScreenStatusBar(isDark ? 'light' : 'dark');
  const measureTop = () => {
    // the full Home may be scrolled: only its first resting place counts
    if (ownRoom || dragged.current || lapOn.current || scrollY.current > 4) return;
    headRef.current?.measureInWindow((_x, y) => setPageTop((was) => (Math.abs(was - y) > 1 ? Math.round(y) : was)));
  };
  useEffect(() => { if (homeOnScreen) { measureTop(); const id = setTimeout(measureTop, 500); return () => clearTimeout(id); } return undefined; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [homeOnScreen]);
  const placed = () => {
    measureTop();
    // once more when the page has finished floating in
    setTimeout(measureTop, 700);
    // measured while the opening picture was still leaving, it came out 7 points short and the page's colour showed over the photo
    setTimeout(measureTop, 2200);
  };
  useEffect(() => {
    if (homeView !== 'simple') return;
    setMore(false);
    scrollRef.current?.scrollTo({ y: -pageTop, animated: false });
    dragged.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeView]);
  useEffect(() => {
    // Android's Back goes from the hotels to the simple Home, not out of the app
    if (homeView !== 'visit' || !homeOnScreen || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backToSimpleHome();
      return true;
    });
    return () => sub.remove();
  }, [homeView, homeOnScreen]);
  useEffect(() => {
    if (!query || !homeOnScreen || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [query, homeOnScreen]);
  const pendingScroll = useRef(false);
  const layoutY = useRef({ wrap: 0, body: 0, section: 0, pill: 0 });
  const scrollToResults = () => {
    if (!pendingScroll.current) return;
    pendingScroll.current = false;
    const y = layoutY.current.wrap + layoutY.current.body + (headerSearch ? layoutY.current.section : layoutY.current.pill) - 8;
    // (on an iPhone the page rests above 0)
    // clear of the bar at the top, with the search box in full above its results
    const under = Platform.OS === 'ios' ? pageTop || heroTop : safe.top;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(Platform.OS === 'ios' ? -pageTop : 0, y - under), animated: true }), 60);
  };
  const open = (h: Hotel) => {
    lightImpact();
    router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
  };
  // Search results are big photos with the score on top (Oliver, 26 Dec 2026: "bigger pictures of the hotels with the
  // scores"): one a row on a phone, two on an open Duo or an upright iPad, three on a wide iPad. Fixed widths, so a
  // last card on its own keeps its size.
  const [gridW, setGridW] = useState(0);
  const gridCols = gridW >= 1000 ? 3 : gridW >= 560 ? 2 : 1;
  const cardW = gridW ? Math.floor((gridW - 14 * (gridCols - 1)) / gridCols) : 0;
  const renderCard = (h: Hotel) => <HotelPhotoCard key={h.id} h={h} width={cardW} ratio={gridCols === 1 ? 0.66 : 0.72} onPress={() => open(h)} />;
  // Home only shows scores backed by at least two guest sources, so every card has the full detail behind it
  const detailedHotels = useMemo(() => hotels.filter(hasDetailedScore), [hotels]);
  const topRatedHotels = useMemo(() => {
    return detailedHotels
      .filter((h) => Boolean(h.thumbnail && /^https?:\/\//i.test(h.thumbnail)))
      .map((h) => ({ hotel: h, odds: computeStayOdds(h).greatStayOdds ?? 0, rev: h.verifiedGuest?.licensed?.reviewCount ?? 0 }))
      .filter((x) => x.odds >= 93)
      .sort((a, b) => b.odds - a.odds || b.rev - a.rev)
      .slice(0, 8);
  }, [detailedHotels]);
  // half folded like a laptop: a photo stands in the top half, and everything else is under the fold
  const searched = query && !flightLike(query) ? results[0] : undefined;
  const lapTop = searched ? <LaptopHotel h={searched} onPress={() => open(searched)} />
    : simple ? <SimpleHomeTop hotels={hotels} trips={tripCollections} />
    : homeView === 'visit' && !more ? <SotdTop hotels={detailedHotels.length ? detailedHotels : hotels} onOpen={open} />
    : <HomeFullTop tab={tab} hotels={hotels} detailed={detailedHotels} trips={tripCollections} videos={videos} top={topRatedHotels} onOpen={open} />;
  // iPad: logo, search and the Watch / language pills share one header row (Gemini review, Oliver 5 Dec), so the
  // trip map starts higher up the screen
  // (Android tablets too, so they match the iPad, Oliver 5 Dec). The full Home has it under its tabs.
  const headerSearch = bigTablet && !full;
  const searchPill = (
        <View
          onLayout={headerSearch ? undefined : (e) => { layoutY.current.pill = e.nativeEvent.layout.y; }}
          style={[
            styles.bentoSearchPill,
            headerSearch ? { flex: 1, maxWidth: 680, marginBottom: 0, marginHorizontal: 22 } : full ? { marginBottom: 12 } : null,
            {
              backgroundColor: isDark ? dkTone('#221E1B') : '#FFFFFF',
              borderColor: isDark ? dkTone('#383029') : '#E6D6C5',
            },
          ]}
        >
          <Ionicons name={ai.available ? 'sparkles' : 'search'} size={18} color={ai.available ? '#E8501A' : isDark ? '#A39A8E' : '#8A7D70'} style={{ marginLeft: 4 }} />
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={(e) => {
              // the box's own text on Return: the state can trail fast typing, and Ask opened with "quiet beach h" for
              // "quiet beach hotel for two" (QA 12 Dec 2026, iPad)
              const typed = e?.nativeEvent?.text ?? text;
              if (typed !== text) setText(typed);
              if (flightLike(typed)) run(typed);
              else if (tripLike(typed)) openPlan(typed);
              else if (askable(typed)) openAsk(typed);
              else run(typed);
            }}
            onLayout={(e) => setSearchW(e.nativeEvent.layout.width)}
            placeholder={
              simple ? t('Where do you want to go?') : ai.available ? (searchW >= 300 || (searchW === 0 && width >= 430) ? t('Plan a trip: a week in Thailand in March') : t('A week in Thailand in March'))
                : searchW === 0 ? (width < 430 ? t('Maldives in Jan, Bulgari, 3 Keys') : t('Maldives in Jan, Bulgari, 3 MICHELIN Keys'))
                : searchW >= 345 ? t('Maldives in Jan, Bulgari, 3 MICHELIN Keys')
                : searchW >= 280 ? t('Maldives in Jan, Bulgari, 3 Keys')
                : t('Maldives in Jan, Bulgari')
            }
            placeholderTextColor={isDark ? '#9A9084' : '#7D7166'}
            style={[styles.searchPillInput, { color: colors.inkPrimary }]}
            returnKeyType="go"
            // no iOS "AutoFill" bubble over Top picks when the box is tapped (QA 12 Dec 2026, iPhone 17)
            textContentType="none"
            autoComplete="off"
            accessibilityLabel="Describe your trip in plain English"
          />
          {text ? (
            <Pressable onPress={() => { if (query) closeSearch(); else setText(''); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Clear search')} style={{ paddingHorizontal: 6 }}>
              <Ionicons name="close-circle" size={21} color={isDark ? '#A39A8E' : '#7D7166'} />
            </Pressable>
          ) : null}
          {simple && !text.trim() ? null : (
          <PressableBounce scaleTo={0.94}
            // empty, it finds a surprise: two crossing arrows, so the hint has the room
            style={[styles.searchPillAction, text.trim() ? { backgroundColor: '#E8501A' } : { width: 44, height: 40, paddingHorizontal: 0, justifyContent: 'center' }]}
            accessibilityLabel={text.trim() ? undefined : t('Surprise me')}
            accessibilityRole="button"
            onPress={() =>
              flightLike(text) ? run(text) : tripLike(text) ? openPlan(text) : askable(text) ? openAsk(text) : text.trim() && text.trim() !== query ? run(text) : run(nextSurprise(query, hotels))
            }
          >
            {text.trim() ? (
              <Text style={styles.searchPillActionText}>
                {flightLike(text) ? t('Find') : tripLike(text) ? t('Plan') : askable(text) || text.trim() !== query ? t('Ask') : t('Surprise')}
              </Text>
            ) : <Ionicons name="shuffle" size={22} color={colors.inkPrimary} />}
          </PressableBounce>
          )}
        </View>
  );
  return (
    <View style={{ flex: 1 }}>
    {/* not the first thing in the tab: the phone gives its own room to a page that is, whatever that page asks for */}
    <View collapsable={false} style={{ height: 0 }} />
    <ScrollView
      ref={scrollRef}
      // iOS: back to its resting place, which is above 0
      scrollToOverflowEnabled
      onScroll={(e) => {
        scrollY.current = e.nativeEvent.contentOffset.y;
        // the phone makes the room for its bar when it likes, also long after this page was drawn: at rest, where the page lies says how much
        if (Platform.OS === 'ios' && !ownRoom && !dragged.current && scrollY.current < -20 && !lapOn.current) { const rest = Math.round(-scrollY.current); setPageTop((was) => (Math.abs(was - rest) > 1 ? rest : was)); }
      }}
      scrollEventThrottle={32}
      onScrollBeginDrag={() => { if (!simple) dragged.current = true; }}
      style={[styles.screen, { backgroundColor: colors.sand }, lap.body]}
      // iOS adds the menu bar's height to this page by itself, so counting it here too left a third of the screen empty
      // under the last card (29 Dec 2026); the simple page is built to its own height
      contentContainerStyle={{ paddingBottom: simple && !query ? simpleBottom : ownRoom ? insets.bottom + 64 : Platform.OS === 'ios' ? 14 : simpleBottom + 14 }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior={Platform.OS === 'ios' && !ownRoom ? 'automatic' : 'never'}
      automaticallyAdjustContentInsets={false}
      automaticallyAdjustsScrollIndicatorInsets={false}
    >
      <WelcomeTour />
      <HomeWalk ready={simple && homeOnScreen && !langOpen && !query} />
      {/* January: "Your 2026 passport is ready", once. Not while somebody has stepped into the full page for a moment */}
      <PassportInvitation ready={(simple || homeView === 'full') && homeOnScreen && !langOpen && !lookOpen && !askOpen && !query && !text} />
      <GuideSheet />
      <AskStayOdds query={askQuery} visible={askOpen} onClose={() => setAskOpen(false)} />
      <Modal
        visible={langOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setLangOpen(false)}
      >
        <View style={styles.sheetWrap}>
          <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={() => setLangOpen(false)} accessibilityLabel={t('Close')} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.bgWhite,
                paddingBottom: insets.bottom + 16,
                maxHeight: Math.round(height * 0.82),
              },
            ]}
          >
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: colors.inkPrimary }]}>{t('Language')}</Text>
              <Pressable onPress={() => setLangOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')}>
                <Ionicons name="close" size={22} color={colors.inkPrimary} />
              </Pressable>
            </View>
            <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={styles.langGrid} showsVerticalScrollIndicator={false}>
              {LANGUAGES.map((l) => {
                const on = l.code === getLanguage();
                return (
                  <Pressable
                    key={l.code}
                    style={[
                      styles.langRow,
                      { borderColor: colors.sandBorder },
                      on && { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      lightImpact();
                      setLangOpen(false);
                      setLanguage(l.code as Lang);
                    }}
                  >
                    <Text style={[styles.langName, { color: colors.inkPrimary }, on && { fontWeight: '800' }]} numberOfLines={1}>
                      {l.name}
                    </Text>
                    {on ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={lookOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setLookOpen(false)}
      >
        <View style={styles.sheetWrap}>
          <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={() => setLookOpen(false)} accessibilityLabel={t('Close')} />
          <View style={[styles.sheet, { backgroundColor: colors.bgWhite, paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: colors.inkPrimary }]}>{t('Appearance')}</Text>
              <Pressable onPress={() => setLookOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')}>
                <Ionicons name="close" size={22} color={colors.inkPrimary} />
              </Pressable>
            </View>
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              {(
                [
                  { m: 'system', icon: 'contrast-outline', label: t('Automatic'), sub: t('Follows your phone') },
                  { m: 'light', icon: 'sunny', label: t('Light'), sub: t('Always light') },
                  { m: 'dark', icon: 'moon', label: t('Dark'), sub: t('Always dark') },
                  { m: 'midnight', icon: 'moon-outline', label: t('Midnight'), sub: t('True black, easy on the eyes at night') },
                  { m: 'sunset', icon: 'partly-sunny-outline', label: t('Sunset'), sub: t('Deep warm brown with amber') },
                ] as const
              ).map((o) => {
                const on = look === o.m;
                return (
                  <Pressable
                    key={o.m}
                    style={[styles.langRow, { borderColor: colors.sandBorder, gap: 12, flexBasis: 'auto', flexGrow: 0, minHeight: 60, paddingVertical: 10, justifyContent: 'flex-start' }, on && { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      lightImpact();
                      setLookOpen(false);
                      setAppearance(o.m);
                    }}
                  >
                    <Ionicons name={o.icon} size={18} color={on ? colors.accent : colors.inkPrimary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.langName, { color: colors.inkPrimary }, on && { fontWeight: '800' }]}>{o.label}</Text>
                      <Text style={{ fontSize: 13, color: colors.inkMuted, marginTop: 2 }}>{o.sub}</Text>
                    </View>
                    {on ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                  </Pressable>
                );
              })}
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.sandBorder, marginVertical: 6 }} />
              <Pressable
                style={[styles.langRow, { borderColor: colors.sandBorder, gap: 12, flexBasis: 'auto', flexGrow: 0, minHeight: 56, paddingVertical: 10, justifyContent: 'flex-start' }]}
                accessibilityRole="link"
                accessibilityLabel={t('Rate StayOdds')}
                onPress={() => {
                  lightImpact();
                  setLookOpen(false);
                  void openStoreReviewPage();
                }}
              >
                <Ionicons name="star" size={18} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.langName, { color: colors.inkPrimary }]}>{t('Rate StayOdds')}</Text>
                  <Text style={{ fontSize: 13, color: colors.inkMuted, marginTop: 2 }}>
                    {Platform.OS === 'android' ? t('Opens Google Play') : t('Opens the App Store')}
                  </Text>
                </View>
                <Ionicons name="open-outline" size={16} color={colors.inkMuted} />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {homeOnScreen ? <StatusBar style={isDark ? 'light' : 'dark'} /> : null}

      {photoTop ? (
        <>
          {/* the phone's own room for its bar lies above this page: the photo goes up into it */}
          <View ref={headRef} collapsable={false} onLayout={placed} style={{ height: 0 }} />
          {Platform.OS === 'ios' ? <Stack.Screen options={{ title: '', headerTitle: '', headerStyle: { backgroundColor: 'transparent' }, ...(column ? noWatchHeader : watchIconHeader(isDark, true)) } as never} /> : null}
          <View style={{ marginTop: Platform.OS === 'ios' ? -pageTop : 0 }}>
            <HomeHero
              trips={tripCollections}
              hotels={detailedHotels.length ? detailedHotels : hotels}
              onOpen={open}
              top={heroTop}
              left={insets.left + leftPad + padStart}
              right={insets.right + horizontalPadding + padEnd}
              minHeight={heroH}
              actions={Platform.OS === 'ios' ? column ? <WatchRound size={38} /> : undefined : (
                <>
                  <FlightsRound tab page="home" />
                  <WatchRound size={38} />
                  <Pressable hitSlop={6} onPress={() => { lightImpact(); router.push('/settings' as never); }} accessibilityRole="button" accessibilityLabel={t('Settings')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#2B2521' : '#FFFFFF' }}>
                    <Ionicons name="settings-outline" size={19} color={colors.inkPrimary} />
                  </Pressable>
                </>
              )}
            />
          </View>
        </>
      ) : (
      <View
        ref={headRef}
        collapsable={false}
        onLayout={placed}
        style={{
          // iOS already insets this ScrollView by the safe area (status bar + the transparent nav bar's height),
          // so adding insets.top again left a ~110pt gap above the wordmark on iPhone (and ~55pt on iPad).
          // the pages that make their own room (ownRoom): past the clock, and past the header's buttons where they are not in the Duo's column. Without it
          // the short Hotels page cut our logo in half on a folded Duo (Oliver, 2 Jan 2027)
          paddingTop: lap.on ? 4 : ownRoom ? Math.max(safe.top, 12) + (column ? 12 : Platform.OS === 'ios' && Platform.isPad ? 64 : 54) : process.env.EXPO_OS === 'ios' ? (width >= 580 ? 24 : 10) : insets.top + 10,
          paddingLeft: insets.left + leftPad + padStart,
          paddingRight: insets.right + horizontalPadding + padEnd,
          paddingBottom: 6,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.sand,
        }}
      >
        {full ? (
          <FullTop
            page="home"
            title="Home"
            brand
            tab
            noPlane
            // Android has no header on this tab: the plane, Watch and Settings sit beside the title
            header={Platform.OS === 'ios'}
            style={{ flex: 1, paddingBottom: 2 }}
            right={Platform.OS === 'ios' ? null : (
              <Pressable hitSlop={6} onPress={() => { lightImpact(); router.push('/settings' as never); }} accessibilityRole="button" accessibilityLabel={t('Settings')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#E4D6C6' }}>
                <Ionicons name="settings-outline" size={19} color={colors.inkPrimary} />
              </Pressable>
            )}
          />
        ) : (
        <>
        <View style={styles.bannerBrandRow}>
          <Image source={require('../assets/images/stayodds-logo.png')} style={styles.bannerLogo} />
          <Text style={[styles.bannerWordmark, { color: colors.inkPrimary, textShadowColor: 'transparent' }]} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            StayOdds<Text style={{ color: '#E8501A' }}>.</Text>
          </Text>
        </View>

        {headerSearch ? searchPill : null}

        <View style={styles.headerPillsLeft}>
          <FlightsRound tab />
          <View ref={walkRef('watch')} collapsable={false}>
          <PressableBounce scaleTo={0.94}
            onPress={() => {
              lightImpact();
              router.push(routes.watch() as never);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Watch our YouTube hotel reviews')}
            style={styles.ytTopPill}
          >
            <Ionicons name="logo-youtube" size={16} color="#FFFFFF" />
            <Text style={styles.ytTopPillText}>{t('Watch')}</Text>
          </PressableBounce>
          </View>

          {/* one Settings gear instead of separate appearance and language buttons (Oliver 14 Dec: "put it all in one place") */}
          <Pressable hitSlop={8}
            onPress={() => {
              lightImpact();
              router.push('/settings' as never);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Settings')}
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              width: 34,
              height: 32,
              borderRadius: 999,
              backgroundColor: isDark ? dkTone('#251F1B') : '#FFFFFF',
              borderWidth: 1,
              borderColor: isDark ? dkTone('#3A312B') : '#E5D6C6',
            }}
          >
            <Ionicons name="settings-outline" size={16} color={colors.inkPrimary} />
          </Pressable>
        </View>
        </>
        )}
      </View>
      )}

      <View style={[styles.bodyWrap, { backgroundColor: colors.sand }]} onLayout={(e) => { layoutY.current.wrap = e.nativeEvent.layout.y; }}>
      <View style={[styles.body, { maxWidth: bigTablet ? 1700 : 1200, paddingLeft: insets.left + leftPad + padStart, paddingRight: insets.right + horizontalPadding + padEnd, paddingTop: 10 }]} onLayout={(e) => { layoutY.current.body = e.nativeEvent.layout.y; }}>

        {/* 1. Smart "Where to go" Search Pill (the simple Home on an iPad: in the header row instead, Dec 2026) */}
        {tabbed && !query ? <PageTabs tabs={HOME_TABS} value={tab} onChange={setTab} edge={Math.min(leftPad, horizontalPadding)} style={{ marginBottom: 14 }} /> : null}
        {/* on Today, and wherever words are already in it */}
        {headerSearch || (tabbed && tab !== 'today' && !query && !text) ? null : searchPill}
        {suggestions.length ? <SearchSuggestions over countOf={countOf} items={suggestions} isDark={isDark} onPick={(label) => run(label)} onClear={() => setText('')} /> : null}
        {query ? (
          <View onLayout={(e) => { layoutY.current.section = e.nativeEvent.layout.y; scrollToResults(); }}>
          <SwipeAway key={query} onGone={closeSearch} style={styles.section}>
            {flightLike(query) ? (
              <View onLayout={(e) => setPeekW(Math.floor(e.nativeEvent.layout.width))}>
                {peekW ? <FlightPeek key={query} text={query} width={peekW} scroll={scrollRef} under={Platform.OS === 'ios' ? pageTop || heroTop : safe.top} /> : null}
              </View>
            ) : (
            <>
            <SearchHeader
              query={query}
              chips={understoodChips}
              count={ready && results.length ? results.length : null}
              spare={results[limit]}
              onMap={ready && resultsArea ? () => router.navigate({ pathname: routes.mapPath, params: { bounds: resultsArea, area: query, t: String(Date.now()) } } as never) : undefined}
              onClose={closeSearch}
            />
            {!ready ? (
              <Text style={[styles.sub, { color: colors.inkSecondary }]}>{t('Getting the latest hotels…')}</Text>
            ) : results.length ? (
              <>
                {unsure && unsure.options.length ? (
                  <View style={{ gap: 10, marginBottom: 8 }}>
                    <Text style={[styles.sub, { color: colors.inkPrimary }]}>{t('Did you mean:')}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      {unsure.options.map((o) => (
                        <PressableBounce
                          scaleTo={0.94}
                          key={o}
                          accessibilityRole="button"
                          onPress={() => {
                            const re = new RegExp(unsure.asked.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                            run(re.test(query) ? query.replace(re, o) : o);
                          }}
                          style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: '#E8501A', opacity: pressed ? 0.85 : 1 })}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{o}</Text>
                        </PressableBounce>
                      ))}
                    </View>
                  </View>
                ) : null}
                <View style={[styles.grid, { gap: 14 }]} onLayout={(e) => setGridW(Math.floor(e.nativeEvent.layout.width))}>
                  {gridW ? results.slice(lap.on ? 1 : 0, limit).map((h) => renderCard(h)) : null}
                </View>
                {results.length > limit ? (
                  <PressableBounce scaleTo={0.94} wrapStyle={{ alignSelf: 'center', marginTop: 4 }} accessibilityRole="button"
                    style={[styles.more, { borderColor: colors.sandBorder }]}
                    onPress={() => setLimit(limit + SHOW)}
                  >
                    <Text style={[styles.moreText, { color: colors.inkPrimary }]}>{t('Show more ({0})', { 0: results.length - limit })}</Text>
                  </PressableBounce>
                ) : null}
              </>
            ) : unsure ? (
              <View style={{ gap: 12 }}>
                <Text style={[styles.sub, { color: colors.inkPrimary }]}>
                  {unsure.options.length
                    ? t('Not sure where “{0}” is. Did you mean:', { 0: unsure.asked })
                    : t('StayOdds doesn’t have hotels in “{0}” yet. Try a nearby town or the country.', { 0: unsure.asked })}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {unsure.options.map((o) => (
                    <PressableBounce
                      scaleTo={0.94}
                      key={o}
                      accessibilityRole="button"
                      onPress={() => {
                        const re = new RegExp(unsure.asked.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
                        run(re.test(query) ? query.replace(re, o) : o);
                      }}
                      style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: '#E8501A', opacity: pressed ? 0.85 : 1 })}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{o}</Text>
                    </PressableBounce>
                  ))}
                </View>
              </View>
            ) : (
              <Text style={[styles.sub, { color: colors.inkSecondary }]}>
                {t('No hotels match all of that. Try fewer details, e.g. just the place and month.')}
              </Text>
            )}
            </>
            )}
          </SwipeAway>
          </View>
        ) : !homeView ? null : simple ? (
          <View
            style={headerSearch ? undefined : { marginTop: 12 }}
            onLayout={(e) => {
              const { y, width: w } = e.nativeEvent.layout;
              // after the boxes around it have reported where they are
              requestAnimationFrame(() => setCards({ y: Math.round(layoutY.current.wrap + layoutY.current.body + y), w: Math.round(w) }));
              placed();
            }}
          >
            {cards.w ? <SimpleHome hotels={hotels} trips={tripCollections} width={cards.w} height={(lap.on ? lap.room : height - pageTop) - cards.y - simpleBottom} dark={isDark} lap={lap.on} /> : null}
          </View>
        ) : homeView === 'visit' && !more ? (
          <ShortHotels hotels={detailedHotels.length ? detailedHotels : hotels} onOpen={open} onPlace={run} onMore={() => setMore(true)} lap={lap.on} />
        ) : (
          <HomeFull
            tab={tab}
            hotels={hotels}
            detailed={detailedHotels}
            trips={tripCollections}
            videos={videos}
            top={topRatedHotels}
            recentIds={recentViewIds}
            focused={focused}
            // tent pose is a phone or foldable thing: no "stand your phone up" on an iPad or big Android tablet (Oliver 17 Dec)
            tentTip={flightSoon && foldable && !(Platform.OS === 'ios' && Platform.isPad) && Math.min(width, height) < 720}
            foldGap={fold.foldGap}
            onOpen={open}
            onAsk={openAsk}
            lap={lap.on}
            hero={photoTop}
          />
        )}
      </View>
      </View>
    </ScrollView>
    <LaptopTop lap={lap}>{lapTop}</LaptopTop>
    {/* Android: page text scrolled up under the clock and battery (Oliver's Fold video, 21 Dec); a solid strip behind the status bar */}
    {Platform.OS === 'android' ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.sand }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.sand },
  bodyWrap: { position: 'relative', zIndex: 2 },
  searchPillInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    fontFamily: Fonts.sans,
    color: Colors.inkPrimary,
    paddingVertical: 9,
  },
  searchPillAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 999,
  },
  searchPillActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  headerPillsLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.48)' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, marginBottom: 8 },
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sheet: {
    backgroundColor: Colors.bgWhite,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 16,
    paddingHorizontal: 14,
    gap: 2,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetTitle: { fontSize: 18, fontFamily: Fonts.serifBold, fontWeight: '700', color: Colors.inkPrimary },
  langRow: {
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 48,
    borderWidth: 1,
    borderColor: Colors.sandBorder,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  langName: { fontSize: 15.5, fontFamily: Fonts.sans, color: Colors.inkPrimary },
  body: { maxWidth: 1200, width: '100%', alignSelf: 'center' },
  section: { marginTop: 18, gap: 10 },
  sub: { fontSize: 13.5, fontFamily: Fonts.sans, color: Colors.inkSecondary, lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  more: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: Colors.sandBorder, marginTop: 4 },
  moreText: { fontFamily: Fonts.sansBold, fontWeight: '700', color: Colors.inkPrimary },
  bannerBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bannerLogo: {
    width: 26,
    height: 26,
    borderRadius: 7,
  },
  bannerWordmark: {
    color: '#FFFFFF',
    fontSize: 21,
    fontFamily: Fonts.serifBold,
    fontWeight: '800',
    letterSpacing: -0.5,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  bentoSearchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    shadowColor: '#1B1A17',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  ytTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: '#DC2626',
    shadowColor: '#000',
    shadowOpacity: 0.24,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  ytTopPillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
});
