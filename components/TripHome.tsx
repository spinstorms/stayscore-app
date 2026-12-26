import { TipBubble } from './TipBubble';
import { useReduceMotion } from '../lib/reduceMotion';
import { widgetMakerAvailable } from './WidgetMakerScreen';
import { useFlightSoon } from '../lib/tips';
import { fmtNum, currentMonthName } from '../lib/format';
import { useRailInsets, useFoldablePosture } from '../lib/layout';
import { Ionicons } from '../lib/SystemIcon';
import { useIsFocused, useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ExpoImage } from './SafeImage';
import { I18nManager, Animated, BackHandler, Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PressableBounce } from './Motion';
import { Modal } from './FadeModal';
import { Text, TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { GlassSurface } from './GlassSurface';
import { getBestMonths } from '../lib/insights';
import { lightImpact } from '../lib/haptics';
import { InlineVideo } from './video/InlineVideo';
import { useAdaptiveLayout, useAndroidBarSpace } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { searchAreaBounds } from '../lib/searchArea';
import { suggestSearches } from '../lib/searchSuggest';
import { SearchSuggestions } from './SearchSuggestions';
import { useStayOdds } from '../lib/store';
import { Colors, Fonts, useThemeColors } from '../lib/theme';
import { matchTrip, matchTripInfo, nextSurprise, parseTripQuery, sortTripResults } from '../lib/tripQuery';
import { fixPlaceTypos, hotelsNamedIn, searchUnsure } from '../lib/onDeviceAI';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';
import { openExternalUrl } from '../lib/api';
import { BRAND } from '../lib/brand';
import { getLanguage, LANGUAGES, setLanguage, t, type Lang } from '../lib/i18n';
import { setAppearance, useAppearanceMode } from '../lib/appearance';
import { openStoreReviewPage } from '../lib/storeReview';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { hasDetailedScore } from './ScoreOfTheDay';
import { BrandPlate } from './BrandPlate';
import { DemoLiveBanner } from './DemoLiveBanner';
import { SimpleHome, SimpleHomeButton } from './SimpleHome';
import { backToSimpleHome, useHomeView } from '../lib/simpleHome';
import { DuoHomeTop, PhoneHomeTop, WideHomeTop } from './WideHome';
import { PriceDropCards } from './PriceDropCard';
import { PackingCard } from './PackingCard';
import { useRecentHotelViews } from '../lib/recentHotels';
import { openWhatsNew, WelcomeTour } from './WelcomeTour';
import { AILogoRow } from './AILogos';
import { openFeedback, openSuggestHotel } from './SupportModals';
import { FeatureTip } from './FeatureTip';
import { GuideSheet, openGuide } from './GuideSheet';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import { AskHomeCard } from './AskHomeCard';
import { AskStayOdds } from './AskStayOdds';
import { RateScoutHomeCard, RateScoutTile } from './RateScoutHomeCard';
import { useOnDeviceAI } from '../lib/onDeviceAI';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SHOWCASE_TRIP_ID } from '../lib/store';
import { CollectionsRow } from './CollectionsRow';
import { ScoreMeta } from './GapChip';
import { readTripMeta } from '../lib/demoTrip';
import { dkTone } from '../lib/appearance';

const guest = (h: Hotel) => h.verifiedGuest?.licensed?.normalized100 ?? 0;
const SHOW = 24;

const DISCOVERY_CHIPS: { label: string; query: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { label: '3 MICHELIN Keys', query: '3 MICHELIN Keys', icon: 'key-outline' },
  { label: 'Maldives Overwater', query: 'Maldives overwater villa', icon: 'water-outline' },
  { label: 'Best Value 5★', query: 'Best value luxury hotel', icon: 'pricetag-outline' },
  { label: 'Hidden Gems', query: 'Hidden Gems', icon: 'diamond-outline' },
  { label: 'Winter Sun', query: 'Winter sun in January', icon: 'sunny-outline' },
];

const DEST_SLIDES = [
  {
    key: 'dest-maldives',
    kind: 'dest' as const,
    wide: require('../assets/images/hero/maldives.jpg'),
    tall: require('../assets/images/hero/maldives-tall.jpg'),
    title: 'Maldives',
    subtitle: 'Overwater villas & atolls',
    query: 'Maldives',
    credit: 'Photo: dronepicr, CC BY 2.0',
  },
  {
    key: 'dest-bora',
    kind: 'dest' as const,
    wide: require('../assets/images/hero/bora-bora.jpg'),
    tall: require('../assets/images/hero/bora-bora-tall.jpg'),
    title: 'Bora Bora',
    subtitle: 'South Pacific lagoons',
    query: 'Bora Bora',
    credit: 'Photo: The TerraMar Project, CC BY 2.0',
  },
  {
    key: 'dest-seychelles',
    kind: 'dest' as const,
    wide: require('../assets/images/hero/seychelles.jpg'),
    tall: require('../assets/images/hero/seychelles-tall.jpg'),
    title: 'Seychelles',
    subtitle: 'Granite coves & private islands',
    query: 'Seychelles',
    credit: 'Photo: Norbert Nagel, CC BY-SA 4.0',
  },
  {
    key: 'dest-bali',
    kind: 'dest' as const,
    wide: require('../assets/images/hero/bali.jpg'),
    tall: require('../assets/images/hero/bali-tall.jpg'),
    title: 'Bali',
    subtitle: 'Clifftop resorts & jungle sanctuaries',
    query: 'Bali',
    credit: 'Photo: Vyacheslav Argenberg, CC BY 4.0',
  },
];

type BannerSlide =
  | (typeof DEST_SLIDES)[number]
  | {
      key: string;
      kind: 'hotel';
      hotel: Hotel;
      uri: string;
      title: string;
      subtitle: string;
      odds: number;
    };

const HERO_TOP_BLEED = 140;

function RotatingTopBanner({
  slides,
  height,
  captionInset,
  onPressSlide,
}: {
  slides: BannerSlide[];
  height: number;
  captionInset: { left: number; right: number; bottom: number };
  onPressSlide: (slide: BannerSlide) => void;
}) {
  const [idx, setIdx] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const safeIdx = slides.length ? idx % slides.length : 0;
  const current = slides[safeIdx] || DEST_SLIDES[0];

  // photos that change by themselves stay put with Reduce Motion on
  const stillSlides = useReduceMotion();
  useEffect(() => {
    if (slides.length <= 1 || stillSlides) return;
    const timer = setInterval(() => {
      Animated.timing(fade, { toValue: 0.35, duration: 280, useNativeDriver: true }).start(() => {
        setIdx((cur) => (cur + 1) % slides.length);
        Animated.timing(fade, { toValue: 1, duration: 480, useNativeDriver: true }).start();
      });
    }, 5200);
    return () => clearInterval(timer);
  }, [slides.length, fade, stillSlides]);

  const fullH = height + HERO_TOP_BLEED;
  const imgSource =
    current.kind === 'hotel' ? { uri: current.uri } : current.wide;

  return (
    <View style={[styles.slides, { top: -HERO_TOP_BLEED, height: fullH }]}>
      <Animated.Image
        source={imgSource}
        resizeMode="cover"
        style={[styles.slideImg, { height: fullH, opacity: fade }]}
      />
      <View style={styles.heroShade} pointerEvents="none" />
      <Pressable
        onPress={() => onPressSlide(current)}
        accessibilityRole="button"
        style={[
          styles.bannerSpotlight,
          {
            left: captionInset.left,
            right: captionInset.right,
            bottom: captionInset.bottom,
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.bannerKicker} numberOfLines={1}>
            {current.kind === 'hotel' ? 'TOP RATED STAY' : 'DESTINATION SPOTLIGHT'}
          </Text>
          <Text style={styles.bannerTitle} numberOfLines={1}>
            {current.title}
          </Text>
          <Text style={styles.bannerSub} numberOfLines={1}>
            {current.subtitle}
          </Text>
        </View>
        {current.kind === 'hotel' ? (
          <View style={styles.bannerOddsPill}>
            <Text style={styles.bannerOddsNum}>{current.odds}%</Text>
          </View>
        ) : (
          <View style={styles.bannerExplorePill}>
            <Text style={styles.bannerExploreText}>Explore →</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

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
  useScreenStatusBar(isDark ? 'light' : 'dark');
  const [langOpen, setLangOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const look = useAppearanceMode();
  const { hotels, deals, videos, tripCollections, recentSearches } = useStayOdds();
  const recentViews = useRecentHotelViews();
  const recentViewIds = useMemo(() => recentViews.map((e) => e.id), [recentViews]);
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  const params = useLocalSearchParams<{ q?: string }>();
  const initial = typeof params.q === 'string' ? params.q : '';
  const [text, setText] = useState(initial);
  // On-device AI (Apple Intelligence / Gemini Nano, N68/N69): on phones that have it, a sentence typed in the Home box
  // ("quiet beach hotel for a couple in May") opens Ask StayOdds, like Explore search. Other phones keep the trip search.
  const ai = useOnDeviceAI();
  const [askOpen, setAskOpen] = useState(false);
  const [askQuery, setAskQuery] = useState('');
  const askable = (q: string) => ai.available && q.trim().split(/\s+/).length >= 3;
  // one box for both (Oliver 17 Dec 2026: "a double use of that button"): a trip ("a week in Thailand in March",
  // "10 nights Japan and Bali") opens Plan it like Uncharted Itinerary; a hotel wish still goes to Ask StayOdds
  const tripLike = (q: string) =>
    q.trim().split(/\s+/).length >= 2 && /\b(week|weeks|fortnight|nights?|days?|trip|itinerary|route|plan|honeymoon|tour|road ?trip|holiday|getaway|then)\b/i.test(q);
  const openPlan = (q: string) => {
    lightImpact();
    router.push({ pathname: '/plan-like-oliver', params: { q: q.trim() } } as never);
  };
  // the hint is picked by the field's real width, so it's never cut to "3…" (Duo outer screen, 4 Dec)
  const [searchW, setSearchW] = useState(0);
  const [query, setQuery] = useState(initial);
  const [limit, setLimit] = useState(SHOW);
  const [homeFeedTab, setHomeFeedTab] = useState<'top' | 'filmed'>('top');

  // the search box without the phone's AI (Oliver 23 Dec 2026: "we don't want to have 0 results and we don't want to have
  // the wrong place"): a hotel named in the words is shown first; misspelt places are put right; and a place we don't
  // know gets "Did you mean" choices instead of hotels from somewhere else
  const named = useMemo(() => (query && hotels.length ? hotelsNamedIn(query, hotels, 40) : []), [query, hotels]);
  const parsed = useMemo(() => parseTripQuery(query && hotels.length ? fixPlaceTypos(query, hotels) : query), [query, hotels]);
  const placeUnsure = useMemo(() => (query && hotels.length && !named.length ? searchUnsure(query, hotels) : null), [query, hotels, named]);
  const tripMatch = useMemo(
    () => (query && !named.length && !placeUnsure ? matchTripInfo(hotels, parsed) : { list: [] as Hotel[], loose: false }),
    [hotels, parsed, query, named, placeUnsure]
  );
  const tripResults = useMemo(() => sortTripResults(tripMatch.list, parsed, guest), [tripMatch, parsed]);
  const results = named.length ? named : tripResults;
  // nothing found, or only loose typo matches ("morroko" found Morro Jable in Spain): offer what it might be
  const unsure = useMemo(
    () => placeUnsure ?? (query && hotels.length && (!results.length || tripMatch.loose) ? searchUnsure(query, hotels, true) : null),
    [placeUnsure, query, hotels, results.length, tripMatch.loose]
  );
  const understoodChips = named.length ? [`🏨 "${query}"`] : parsed.chips;
  const resultsArea = useMemo(() => (results.length ? searchAreaBounds(results) : null), [results]);
  // predictive search while typing: "sing" offers Singapore (Oliver, 6 Dec 2026)
  const suggestions = useMemo(() => (text.trim().length >= 2 && text.trim() !== query ? suggestSearches(hotels, text) : []), [hotels, text, query]);

  const ready = hotels.length > 0;
  const { height, width } = useWindowDimensions();
  const twoCol = isSplitScreen || width >= 620;
  const isTablet = isSplitScreen && Math.min(width, height) >= 700;
  // iPad-sized windows (not the unfolded Duo): the P4 Home with the live trip map
  // Duo / foldables: open (600pt+ wide, smaller than an iPad) or folded (a wider-than-iPhone outer screen)
  const fold = useFoldablePosture();
  const flightSoon = useFlightSoon(2);
  // a book-style Android foldable opened flat (Pixel Fold, Galaxy Z Fold): a near-square inner screen. It gets the
  // Duo layout (map beside Score of the Day), not the iPad one, even though it is iPad-sized (Oliver 5 Dec).
  const squareFold = Platform.OS === 'android' && Math.min(width, height) >= 600 && Math.max(width, height) / Math.min(width, height) < 1.35 && Math.max(width, height) < 1100;
  const bigTablet = Math.min(width, height) >= 740 && width >= 740 && !squareFold;
  const duoOpen = !bigTablet && (width >= 600 || fold.isUnfolded || fold.isTabletop || squareFold);
  const duoFolded = !bigTablet && !duoOpen && height > width && width / height >= 0.6;
  // the open Duo / a book foldable side by side (hinge down the middle), not the half-open or upright pose
  const duoBook = duoOpen && (squareFold || (width > height && !fold.isTabletop));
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
  const sideInset = Math.max(insets.left, insets.right);
  const [viewH, setViewH] = useState(height);
  const heroHeight = Math.max(460, viewH);
  const [heroH, setHeroH] = useState(heroHeight);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scrollRef = useRef<any>(null);
  const run = (qText: string) => {
    lightImpact();
    setText(qText);
    setQuery(qText.trim());
    setLimit(SHOW);
    // scroll to where the results really start (measured), not a fixed guess: on the folded Duo the guess landed
    // halfway down the list (Oliver, 6 Dec 2026)
    if (qText.trim()) pendingScroll.current = true;
  };
  const openAsk = (qText: string) => {
    lightImpact();
    setAskQuery(qText.trim());
    setAskOpen(true);
  };
  // the simple Home first (lib/simpleHome.ts); null for the moment before the phone's own choice is read
  const homeView = useHomeView();
  const simple = homeView === 'simple';
  // where the page rests on the screen (measured: iOS adds room for the status bar and the bar by itself), so the
  // simple Home's cards fill it exactly down to the tab bar, and coming back to it lands at the very top
  const headRef = useRef<React.ComponentRef<typeof View>>(null);
  const dragged = useRef(false);
  const [pageTop, setPageTop] = useState(0);
  const [cards, setCards] = useState({ y: 0, w: 0 });
  const androidBar = useAndroidBarSpace();
  const simpleBottom = Math.max(insets.bottom, androidBar) + 10;
  const measureTop = () => {
    // the full Home may be scrolled: only its first resting place counts
    if (dragged.current) return;
    headRef.current?.measureInWindow((_x, y) => setPageTop((was) => (Math.abs(was - y) > 1 ? Math.round(y) : was)));
  };
  const placed = () => {
    measureTop();
    // once more when the page has finished floating in
    setTimeout(measureTop, 700);
  };
  useEffect(() => {
    if (homeView !== 'simple') return;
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
  const pendingScroll = useRef(false);
  const layoutY = useRef({ wrap: 0, body: 0, section: 0 });
  const scrollToResults = () => {
    if (!pendingScroll.current) return;
    pendingScroll.current = false;
    const y = layoutY.current.wrap + layoutY.current.body + layoutY.current.section - 8;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true }), 60);
  };
  const open = (h: Hotel) => {
    lightImpact();
    router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
  };
  const renderCard = (h: Hotel, _cols: 2 | 3 = 2) => {
    const o = computeStayOdds(h);
    const odds = o.greatStayOdds ?? guest(h);
    const gapDelta = o.opinionGap.delta100;
    const best = getBestMonths(h);
    return (
      <PressableBounce scaleTo={0.97} wrapStyle={twoCol ? { flexGrow: 1, flexBasis: '45%', minWidth: 0 } : { marginBottom: 10 }}
        key={h.id}
        style={[
          styles.card,
          {
            backgroundColor: isDark ? dkTone('#251F1B') : '#FFFFFF',
            borderColor: isDark ? dkTone('#3E322A') : '#E6D6C5',
            borderRadius: 20,
            padding: 12,
          },
          { marginBottom: 0 },
          twoCol && { flex: 1 },
        ]}
        onPress={() => open(h)}
        accessibilityRole="button"
        accessibilityLabel={`${h.name}, ${h.location}. StayOdds score ${odds} percent`}
      >
        {resolveHotelPhotoSource(h.id, h.thumbnail) ? (
          <ExpoImage source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={[styles.cardImg, { borderRadius: 14 }]} contentFit="cover" cachePolicy="memory-disk" />
        ) : (
          <View style={[styles.cardImg, { borderRadius: 14 }]} />
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[styles.cardName, { color: colors.inkPrimary }]} numberOfLines={2}>
            {h.name}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.inkSecondary }]} numberOfLines={1}>
            {[h.location, h.country].filter(Boolean).join(", ")}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
            <View style={{ backgroundColor: isDark ? dkTone('#332A24') : '#FFFFFF', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.inkSecondary }}>☀ {best.shortLabel}</Text>
            </View>
            {gapDelta != null ? (
              <View
                style={{
                  backgroundColor: Math.abs(gapDelta) <= 3 ? (isDark ? dkTone('#332A24') : '#FFFFFF') : gapDelta < 0 ? '#DCFCE7' : '#FEF3C7',
                  borderRadius: 999,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: Math.abs(gapDelta) <= 3 ? '#C2410C' : gapDelta < 0 ? '#166534' : '#92400E',
                  }}
                >
                  {Math.abs(gapDelta) <= 3
                    ? 'Aligned'
                    : gapDelta < 0
                    ? `+${Math.abs(gapDelta)} Guests`
                    : `-${gapDelta} Gap`}
                </Text>
              </View>
            ) : null}
          </View>
          {h.visitedByUs ? <Text style={[styles.filmed, { color: '#C2410C', marginTop: 1 }]}>▶ {t('Filmed stay')}</Text> : null}
        </View>
        <View
          style={[
            styles.score,
            {
              backgroundColor: isDark ? dkTone('#332A24') : '#FFFFFF',
              borderRadius: 14,
              paddingHorizontal: 10,
              paddingVertical: 8,
              minWidth: 56,
            },
          ]}
        >
          <Text style={[styles.scoreNum, { color: '#E8501A', fontWeight: '900' }]}>{odds ? `${odds}%` : '—'}</Text>
          <Text style={[styles.scoreLbl, { color: '#C2410C', fontWeight: '800', fontSize: 11 }]}>ODDS</Text>
        </View>
      </PressableBounce>
    );
  };
  const filmedStays = useMemo(
    () =>
      hotels
        .filter((h) => h.visitedByUs && h.coverageType !== 'Global Directory')
        .sort((a, b) => guest(b) - guest(a))
        .slice(0, 4),
    [hotels]
  );
  const monthName = currentMonthName();
  const monthPicks = useMemo(() => {
    const q = parseTripQuery(monthName);
    const filmedIds = new Set(filmedStays.map((h) => h.id));
    return sortTripResults(matchTrip(hotels, q), q, guest)
      .filter((h) => !filmedIds.has(h.id))
      .slice(0, 4);
  }, [hotels, monthName, filmedStays]);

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
  /** plain hotels for the near-you squares' "Top pick" fill-ins (topRatedHotels holds {hotel, odds, rev}) */
  const topPickHotels = useMemo(() => topRatedHotels.map((x) => x.hotel), [topRatedHotels]);
  const topRatedIds = useMemo(() => topPickHotels.map((h) => h.id), [topPickHotels]);

  const bannerSlides: BannerSlide[] = useMemo(() => {
    // Always use bundled 2.5K local hero images (zero server bandwidth, Retina crisp)
    // and optionally pair each destination with its highest-rated hotel for 1-tap opening.
    const destKeywords: Record<string, string[]> = {
      maldives: ['maldives'],
      'bora-bora': ['bora bora', 'french polynesia'],
      seychelles: ['seychelles'],
      bali: ['bali', 'indonesia'],
    };
    return DEST_SLIDES.map((slide) => {
      const kws = destKeywords[slide.key] || [];
      const match = topRatedHotels.find(({ hotel: h }) => {
        const hay = `${h.name} ${h.location} ${h.country}`.toLowerCase();
        return kws.some((kw) => hay.includes(kw));
      });
      if (!match) return slide;
      return {
        ...slide,
        hotel: match.hotel,
        odds: match.odds,
        subtitle: `${slide.subtitle} · Top pick: ${match.hotel.name}`,
      };
    });
  }, [topRatedHotels]);

  const activeTripPreview = useMemo(() => {
    const first = tripCollections[0];
    if (!first) return null;
    const stopHotels = first.hotelIds
      .map((id) => hotels.find((h) => h.id === id))
      .filter((h): h is Hotel => Boolean(h));
    const oddsVals = stopHotels
      .map((h) => computeStayOdds(h).greatStayOdds)
      .filter((v): v is number => typeof v === 'number');
    const avg = oddsVals.length ? Math.round(oddsVals.reduce((a, b) => a + b, 0) / oddsVals.length) : null;
    return {
      name: first.name,
      count: first.hotelIds.length,
      avgOdds: avg,
    };
  }, [tripCollections, hotels]);

  // trip start dates live in the Trip Planner's saved plan; soonest trip first, example trip only when you have none
  const [tripStarts, setTripStarts] = useState<Record<string, string>>({});
  // the day each trip ends (start + its nights), so a trip you're on now comes first (Oliver 13 Dec: Japan in 301 days
  // sat above Iceland while he was in Iceland, because a trip that had started went to the back)
  const [tripEnds, setTripEnds] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!focused) return;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const meta = readTripMeta(raw) as Record<string, { startDate?: string; order?: string[]; nightsByHotel?: Record<string, number> }>;
        const out: Record<string, string> = {};
        const ends: Record<string, string> = {};
        for (const [id, m] of Object.entries(meta || {})) {
          if (!m?.startDate) continue;
          out[id] = m.startDate;
          const ids = m.order?.length ? m.order : tripCollections.find((c) => c.id === id)?.hotelIds ?? [];
          const nights = ids.reduce((n, h) => n + (m.nightsByHotel?.[h] ?? 3), 0) || 3;
          const end = new Date(`${m.startDate}T12:00:00Z`);
          end.setUTCDate(end.getUTCDate() + nights);
          ends[id] = end.toISOString().slice(0, 10);
        }
        setTripStarts(out);
        setTripEnds(ends);
      })
      .catch(() => {});
  }, [focused, tripCollections]);
  const upcomingTrips = useMemo(() => {
    const own = tripCollections.filter((tr) => tr.id !== SHOWCASE_TRIP_ID && tr.hotelIds.length > 0);
    const list = own.length ? own : tripCollections.filter((tr) => tr.hotelIds.length > 0).slice(0, 1);
    const today = new Date().toISOString().slice(0, 10);
    const key = (id: string) => {
      const d = tripStarts[id];
      if (d && d <= today && (tripEnds[id] ?? d) >= today) return `0${d}`; // under way now: first
      return d && d >= today ? `1${d}` : d ? `9${d}` : '99999';
    };
    return [...list]
      .sort((x, y) => key(x.id).localeCompare(key(y.id)))
      .map((tr) => ({ trip: tr, start: tripStarts[tr.id] }));
  }, [tripCollections, tripStarts, tripEnds]);

  const bannerHeight = Math.max(twoCol ? 236 : 214, insets.top + (twoCol ? 180 : 164));

  // iPad: logo, search and the Watch / language pills share one header row (Gemini review, Oliver 5 Dec), so the
  // trip map starts higher up the screen
  // (Android tablets too, so they match the iPad, Oliver 5 Dec)
  const headerSearch = bigTablet;
  const searchPill = (
        <View
          style={[
            styles.bentoSearchPill,
            headerSearch ? { flex: 1, maxWidth: 680, marginBottom: 0, marginHorizontal: 22 } : null,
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
              if (tripLike(typed)) openPlan(typed);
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
          {simple && !text.trim() ? null : (
          <PressableBounce scaleTo={0.94}
            style={[styles.searchPillAction, { backgroundColor: '#E8501A' }]}
            accessibilityRole="button"
            onPress={() =>
              tripLike(text) ? openPlan(text) : askable(text) ? openAsk(text) : text.trim() && text.trim() !== query ? run(text) : run(nextSurprise(query, hotels))
            }
          >
            <Text style={styles.searchPillActionText}>
              {tripLike(text) ? t('Plan') : askable(text) || (text.trim() && text.trim() !== query) ? t('Ask') : t('Surprise')}
            </Text>
          </PressableBounce>
          )}
        </View>
  );
  return (
    <View style={{ flex: 1 }}>
    <ScrollView
      ref={scrollRef}
      // iOS: back to its resting place, which is above 0
      scrollToOverflowEnabled={simple}
      onScrollBeginDrag={() => { if (!simple) dragged.current = true; }}
      style={[styles.screen, { backgroundColor: colors.sand }]}
      contentContainerStyle={{ paddingBottom: simple && !query ? simpleBottom : insets.bottom + 90 }}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      automaticallyAdjustsScrollIndicatorInsets={false}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h > 0 && Math.abs(h - viewH) > 1) setViewH(h);
      }}
    >
      <WelcomeTour />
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
            <ScrollView contentContainerStyle={styles.langGrid} showsVerticalScrollIndicator={false}>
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

      {/* Clean Airy Header (no giant hero banner squeezing the page down) */}
      <View
        ref={headRef}
        collapsable={false}
        onLayout={placed}
        style={{
          // iOS already insets this ScrollView by the safe area (status bar + the transparent nav bar's height),
          // so adding insets.top again left a ~110pt gap above the wordmark on iPhone (and ~55pt on iPad).
          paddingTop: process.env.EXPO_OS === 'ios' ? (width >= 580 ? 24 : 10) : insets.top + 10,
          paddingLeft: insets.left + leftPad + padStart,
          paddingRight: insets.right + horizontalPadding + padEnd,
          paddingBottom: 6,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.sand,
        }}
      >
        <View style={styles.bannerBrandRow}>
          <Image source={require('../assets/images/stayodds-logo.png')} style={styles.bannerLogo} />
          <Text style={[styles.bannerWordmark, { color: colors.inkPrimary, textShadowColor: 'transparent' }]} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            StayOdds<Text style={{ color: '#E8501A' }}>.</Text>
          </Text>
        </View>

        {headerSearch ? searchPill : null}

        <View style={styles.headerPillsLeft}>
          {homeView && !simple && width >= 600 ? <SimpleHomeButton dark={isDark} inHeader /> : null}
          {simple ? null : (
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
          )}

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
      </View>

      <View style={[styles.bodyWrap, { backgroundColor: colors.sand }]} onLayout={(e) => { layoutY.current.wrap = e.nativeEvent.layout.y; }}>
      <View style={[styles.body, { maxWidth: bigTablet ? 1700 : 1200, paddingLeft: insets.left + leftPad + padStart, paddingRight: insets.right + horizontalPadding + padEnd, paddingTop: 10 }]} onLayout={(e) => { layoutY.current.body = e.nativeEvent.layout.y; }}>

        {/* 1. Smart "Where to go" Search Pill (iPad: in the header row instead, Dec 2026) */}
        {homeView && !simple && width < 600 ? <SimpleHomeButton dark={isDark} /> : null}
        {headerSearch ? null : searchPill}
        {suggestions.length ? <SearchSuggestions items={suggestions} isDark={isDark} onPick={(label) => run(label)} /> : null}
        {query ? (
          <View style={styles.section} onLayout={(e) => { layoutY.current.section = e.nativeEvent.layout.y; scrollToResults(); }}>
            <View style={styles.understood}>
              <Text style={[styles.understoodLabel, { color: colors.inkSecondary }]}>{t('We understood:')}</Text>
              {understoodChips.map((c) => (
                <Text
                  key={c}
                  style={[
                    styles.chip,
                    { color: colors.inkPrimary, backgroundColor: isDark ? dkTone('#332219') : '#FFE8DD' },
                  ]}
                >
                  {c}
                </Text>
              ))}
              <Pressable accessibilityRole="button" onPress={() => run('')} hitSlop={8}>
                <Text style={[styles.clear, { color: colors.accentDark }]}>{t('Clear')}</Text>
              </Pressable>
            </View>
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
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <Text style={[styles.h2, { color: colors.inkPrimary, flexShrink: 1 }]}>
                    {results.length} hotel{results.length === 1 ? '' : 's'} match, best first
                  </Text>
                  {resultsArea ? (
                    <PressableBounce scaleTo={0.94}
                      accessibilityRole="button"
                      accessibilityLabel={t('Show {area} on the map').replace('{area}', query)}
                      onPress={() => {
                        lightImpact();
                        router.navigate({ pathname: '/map', params: { bounds: resultsArea, area: query, t: String(Date.now()) } } as never);
                      }}
                      style={({ pressed }) => ({
                        flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, height: 40, borderRadius: 20,
                        backgroundColor: isDark ? '#F5F2EC' : '#1B1A17', opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <Ionicons name="map" size={16} color={isDark ? dkTone('#1B1A17') : '#FFFFFF'} />
                      <Text style={{ color: isDark ? dkTone('#1B1A17') : '#FFFFFF', fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
                        {t('Map of {area}').replace('{area}', query.length > 22 ? `${query.slice(0, 21)}…` : query)}
                      </Text>
                    </PressableBounce>
                  ) : null}
                </View>
                <View style={twoCol ? styles.grid : undefined}>
                  {results.slice(0, limit).map((h) => renderCard(h))}
                </View>
                {results.length > limit ? (
                  <PressableBounce scaleTo={0.94} wrapStyle={{ alignSelf: 'center', marginTop: 4 }} accessibilityRole="button"
                    style={[styles.more, { borderColor: colors.sandBorder }]}
                    onPress={() => setLimit(limit + SHOW)}
                  >
                    <Text style={[styles.moreText, { color: colors.inkPrimary }]}>Show more ({results.length - limit})</Text>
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
            {cards.w ? <SimpleHome hotels={hotels} trips={tripCollections} width={cards.w} height={height - pageTop - cards.y - simpleBottom} dark={isDark} /> : null}
          </View>
        ) : (
          <>
            {/* Scores first: the highest-scoring hotels around you */}
            <DemoLiveBanner />
            {/* tent pose is a phone or foldable thing: no "stand your phone up" on an iPad or big Android tablet (Oliver 17 Dec) */}
            <TipBubble tip="tent-flight-board" when={flightSoon && !(Platform.OS === 'ios' && Platform.isPad) && Math.min(width, height) < 720} />
            {/* Price alerts the user turned on: shows only when a price falls */}
            <PriceDropCards hotels={hotels} trips={tripCollections} onOpenHotel={open} />
            {bigTablet ? (
              /* iPad (S1): trip sidebar (next flight, next hotel, small map, trip planner) beside Score of the Day, your trip and near you */
              <WideHomeTop
                hotels={hotels}
                detailedHotels={detailedHotels}
                trips={tripCollections}
                onOpenHotel={open}
                onOpenTrips={() => router.push('/my-trips' as never)}
                landscape={width > height}
                topPicks={topPickHotels}
                videos={videos}
              />
            ) : (
              <>
              {duoOpen ? (
                /* Unfolded Duo / foldables: book (side by side) or half-open / upright (map on top) */
                <DuoHomeTop
                  hotels={hotels}
                  detailedHotels={detailedHotels}
                  trips={tripCollections}
                  topPicks={topPickHotels}
                  onOpenHotel={open}
                  onOpenTrips={() => router.push('/my-trips' as never)}
                  mode={squareFold || (width > height && !fold.isTabletop) ? 'book' : 'half'}  /* a square foldable keeps the side-by-side layout when it is half-folded too: its hinge position can't be told from the screen shape */
                  gap={fold.foldGap}
                  screenH={height}
                  videos={videos}
                />
              ) : (
                /* iPhone (G): near-you squares, Score of the Day, trip box. The folded Duo's wider screen gets two rows. */
                <PhoneHomeTop
                  hotels={hotels}
                  detailedHotels={detailedHotels}
                  trips={tripCollections}
                  topPicks={topPickHotels}
                  onOpenHotel={open}
                  onOpenTrips={() => router.push('/my-trips' as never)}
                  rows={duoFolded ? 2 : 1}
                  videos={videos}
                  scoutTile={duoFolded ? undefined : <RateScoutTile hotels={hotels} trips={tripCollections} recentIds={recentViewIds} active={focused} onOpenHotel={open} />}
                />
              )}
              </>
            )}
            {/* Around you is not on Home (Oliver 11 Dec: StayOdds isn't a things-to-do app); it's on the Map tab
                while you're at a trip hotel (components/AroundHotelPanel.tsx) and on the arrival board */}
            {/* Packing list for a trip starting within a week (or the demo trip), with the weather for the dates */}
            {/* Open Duo side by side: packing keeps to the left pane, Rate Scout and Ask in the right one (Oliver 11 Dec) */}
            {duoBook ? (
              <PackingCard
                trips={tripCollections}
                hotels={hotels}
                dark={isDark}
                gap={Math.max(16, fold.foldGap)}
                side={
                  <View style={{ flex: 1 }}>
                    <RateScoutHomeCard hotels={hotels} trips={tripCollections} recentIds={recentViewIds} active={focused} onOpenHotel={open} />
                    <View style={{ height: 14 }} />
                    <AskHomeCard onAsk={openAsk} />
                  </View>
                }
                fallback={<RateScoutHomeCard hotels={hotels} trips={tripCollections} recentIds={recentViewIds} active={focused} onOpenHotel={open} side={<AskHomeCard onAsk={openAsk} />} />}
              />
            ) : (
              <PackingCard trips={tripCollections} hotels={hotels} dark={isDark} wide={bigTablet} />
            )}
            {/* Collections (overwater villas, safari lodges, ski…): every Home, one slim row (Oliver 6 Dec) */}
            {/* Rate Scout sits under the scores (Oliver, 9 Dec: the scores come first on Home), VIP perks first */}
            {/* phones show Rate Scout as a half tile beside Score of the Day; wide screens keep the card here */}
            {!duoBook && (bigTablet || duoOpen || duoFolded) ? <RateScoutHomeCard hotels={hotels} trips={tripCollections} recentIds={recentViewIds} active={focused} onOpenHotel={open} side={bigTablet || duoOpen ? <AskHomeCard onAsk={openAsk} /> : undefined}  /* Duo too: alone the card stretched across the whole screen (Oliver, 10 Dec) */ /> : null}
            <CollectionsRow hotels={hotels} fit={bigTablet || duoOpen} />
            {/* Shortcuts as slim chips (Trips, YouTube, Guide, Brands, Insights…): navigation, so the scores stay the focus */}
            {bigTablet ? null : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              // iPad (S1) keeps Home calm: the sidebar and tiles cover these
              // iPad (S1) keeps Home calm: the sidebar and tiles cover most of these, but not the Guide, What's new,
              // Suggest or Feedback, so those stay (QA 12 Dec: no way to open the Guide on a big iPad)
              style={{ marginTop: 18, marginBottom: 18, flexGrow: 0 }}
              contentContainerStyle={{ gap: 8, paddingRight: 8 }}
            >
              {[
                {
                  key: 'trips',
                  label: t('Trips'),
                  sub: tripCollections[0]?.hotelIds?.length ? `${tripCollections[0].hotelIds.length} stops` : '3D',
                  ring: '#E8501A',
                  icon: 'globe-outline' as const,
                  bg: '#1D1916',
                  iconColor: '#FFFFFF',
                  photo: require('../assets/images/hero/thumb-maldives.jpg'),
                  onPress: () => router.push(routes.trips() as never),
                },
                {
                  key: 'youtube',
                  label: 'YouTube',
                  sub: t('Filmed'),
                  ring: '#DC2626',
                  icon: 'play' as const,
                  bg: '#DC2626',
                  iconColor: '#FFFFFF',
                  photo: require('../assets/images/hero/thumb-bali.jpg'),
                  onPress: () => router.push(routes.watch() as never),
                },
                {
                  key: 'top',
                  label: t('Top Rated'),
                  sub: '95%+',
                  ring: '#0F766E',
                  icon: 'star' as const,
                  bg: '#0F766E',
                  iconColor: '#FFFFFF',
                  photo: require('../assets/images/hero/thumb-bora-bora.jpg'),
                  onPress: () => router.push('/explore' as never),
                },
                {
                  key: 'whatsnew',
                  label: t("What's new"),
                  sub: '1.4',
                  ring: '#E8501A',
                  icon: 'sparkles' as const,
                  bg: '#E8501A',
                  iconColor: '#FFFFFF',
                  photo: null,
                  onPress: () => openWhatsNew(),
                },
                // StayOdds inside ChatGPT, Claude, Gemini and Grok (Oliver 15 Dec 2026, from Tripsy's home screen)
                {
                  key: 'connectai',
                  label: t('Connect AI'),
                  sub: t('ChatGPT, Claude'),
                  ring: '#1F1A16',
                  icon: 'sparkles' as const,
                  bg: '#1F1A16',
                  iconColor: '#FFFFFF',
                  photo: null,
                  onPress: () => router.push('/connect-ai' as never),
                },
                {
                  key: 'suggest',
                  label: t('Suggest'),
                  sub: t('a hotel'),
                  ring: '#0F766E',
                  icon: 'add-circle' as const,
                  bg: '#0F766E',
                  iconColor: '#FFFFFF',
                  photo: null,
                  onPress: () => openSuggestHotel(),
                },
                {
                  key: 'feedback',
                  label: t('Feedback'),
                  sub: t('Ideas'),
                  ring: '#E8501A',
                  icon: 'chatbubble-ellipses' as const,
                  bg: '#1F1A16',
                  iconColor: '#FFFFFF',
                  photo: null,
                  onPress: () => openFeedback(),
                },
                {
                  key: 'guide',
                  label: t('Guide'),
                  sub: t('Help'),
                  ring: '#E8501A',
                  icon: 'help-circle-outline' as const,
                  bg: '#2A231E',
                  iconColor: '#FF8C5A',
                  photo: null,
                  onPress: () => openGuide(),
                },
                {
                  key: 'brands',
                  label: t('Brands'),
                  sub: '59+',
                  ring: '#E8501A',
                  icon: 'ribbon-outline' as const,
                  bg: '#2A231E',
                  iconColor: '#FF8C5A',
                  photo: null,
                  onPress: () => router.push('/brands' as never),
                },
                {
                  key: 'insights',
                  label: t('Insights'),
                  sub: t('Verdict'),
                  ring: '#B45309',
                  icon: 'bar-chart-outline' as const,
                  bg: '#2A211B',
                  iconColor: '#FF8C5A',
                  photo: null,
                  onPress: () => router.push(routes.insights() as never),
                },
                // Oliver 17 Dec (Pixel): "I don't see any way to build your own widget"; it was only in Settings
                ...(widgetMakerAvailable()
                  ? [
                      {
                        key: 'widget',
                        label: t('Make a widget'),
                        sub: t('Home Screen'),
                        ring: '#E8501A',
                        icon: 'color-wand-outline' as const,
                        bg: '#E8501A',
                        iconColor: '#FFFFFF',
                        photo: null,
                        onPress: () => router.push('/widget-maker' as never),
                      },
                    ]
                  : []),
                {
                  key: 'map',
                  label: t('Map'),
                  sub: t('Global'),
                  ring: '#0369A1',
                  icon: 'map-outline' as const,
                  bg: '#0369A1',
                  iconColor: '#FFFFFF',
                  photo: require('../assets/images/hero/thumb-seychelles.jpg'),
                  onPress: () => router.push(routes.map() as never),
                },
              ].filter((item) => !bigTablet && ['widget', 'brands', 'insights', 'connectai'].includes(item.key)).map((item) => (
                <PressableBounce scaleTo={0.94}
                  key={item.key}
                  onPress={() => {
                    lightImpact();
                    item.onPress();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  android_ripple={{ color: 'rgba(232,80,26,0.12)', borderless: false }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 7,
                    height: 38,
                    paddingLeft: 5,
                    paddingRight: 13,
                    borderRadius: 999,
                    backgroundColor: isDark ? dkTone('#221E1B') : '#FFFFFF',
                    borderWidth: 1,
                    borderColor: isDark ? dkTone('#383029') : '#E8DDD0',
                    overflow: 'hidden',
                  }}
                >
                  {item.key === 'connectai' ? (
                    // the AI marks themselves, so it reads as "works with ChatGPT, Claude..." at a glance
                    <AILogoRow size={17} style={{ gap: 5, paddingLeft: 6 }} />
                  ) : (
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: item.bg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                    {item.photo ? <ExpoImage source={item.photo} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                    {item.photo ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.3)' }]} /> : null}
                    <Ionicons name={item.icon} size={14} color={item.iconColor} />
                  </View>
                  )}
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.inkPrimary }} numberOfLines={1}>
                    {item.label}
                  </Text>
                </PressableBounce>
              ))}
            </ScrollView>
            )}
            {/* (the trip box / live map now shows off the trip planner, so the separate globe button is gone) */}
            {/* Top StayOdds right now (second on Home, after the near-you scores and the score of the day) */}
            {topRatedHotels.length ? (
              <View style={{ gap: 12, marginTop: twoCol ? 10 : 4, marginBottom: 16 }}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.h2, { color: colors.inkPrimary, marginBottom: 0 }]}>{t('Top StayOdds right now')}</Text>
                  <Pressable accessibilityRole="button"
                    onPress={() => {
                      lightImpact();
                      router.push('/explore' as never);
                    }}
                    hitSlop={8}
                  >
                    <Text style={[styles.seeAll, { color: colors.accent }]}>{t('See all')} →</Text>
                  </Pressable>
                </View>

                {twoCol ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                    {topRatedHotels.slice(0, duoOpen ? 2 : width >= 1024 ? 8 : 4).map(({ hotel: h, odds }) => (
                      <PressableBounce scaleTo={0.97} wrapStyle={{ flexGrow: 1, flexBasis: width >= 1024 ? '22%' : '45%' }} accessibilityRole="button"
                        key={h.id}
                        onPress={() => open(h)}
                        style={{
                          // grow to fill the row: fixed percentages plus the 12 pt gaps left a 45 pt right margin on iPad (QA 12 Dec); grow + basis live on the bounce wrapper
                          alignSelf: 'stretch',
                          height: 164,
                          borderRadius: 20,
                          overflow: 'hidden',
                          backgroundColor: '#1D1916',
                          padding: 12,
                          justifyContent: 'space-between',
                        }}
                      >
                        <ExpoImage
                          source={resolveHotelPhotoSource(h.id, h.thumbnail)}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                        />
                        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.34)' }]} />
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 }}>
                          <View style={{ alignSelf: 'flex-start' }}>
                            <View style={{ alignSelf: 'flex-start', backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                              <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900', letterSpacing: -0.3 }}>{odds}%</Text>
                            </View>
                            <ScoreMeta hotel={h} />
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            {h.visitedByUs ? (
                              <View style={{ backgroundColor: 'rgba(20,18,16,0.74)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                                <Text style={{ color: '#FF8C5A', fontSize: 11, fontWeight: '800' }}>▶ FILMED</Text>
                              </View>
                            ) : null}
                            <BrandPlate brand={h.brand} hotelId={h.id} height={14} maxWidth={90} />
                          </View>
                        </View>
                        <View style={{ zIndex: 2, backgroundColor: 'rgba(20,18,16,0.76)', borderRadius: 13, paddingHorizontal: 10, paddingVertical: 7 }}>
                          <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                            {h.name}
                          </Text>
                          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
                            {h.location ? `${h.location}, ${h.country}` : h.country}
                          </Text>
                        </View>
                      </PressableBounce>
                    ))}
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 8 }}>
                    {topRatedHotels.slice(0, 6).map(({ hotel: h, odds }) => (
                      <PressableBounce scaleTo={0.97} accessibilityRole="button"
                        key={h.id}
                        onPress={() => open(h)}
                        style={{
                          width: 204,
                          height: 128,
                          borderRadius: 18,
                          overflow: 'hidden',
                          backgroundColor: '#1D1916',
                          padding: 10,
                          justifyContent: 'space-between',
                        }}
                      >
                        <ExpoImage
                          source={resolveHotelPhotoSource(h.id, h.thumbnail)}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                        />
                        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.34)' }]} />
                        <View style={{ alignSelf: 'flex-start', zIndex: 2 }}>
                          <View style={{ alignSelf: 'flex-start', backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '900', letterSpacing: -0.3 }}>{odds}%</Text>
                          </View>
                          <ScoreMeta hotel={h} />
                        </View>
                        <View style={{ zIndex: 2, backgroundColor: 'rgba(20,18,16,0.72)', borderRadius: 11, paddingHorizontal: 9, paddingVertical: 5 }}>
                          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85}>
                            {h.name}
                          </Text>
                          <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
                            {h.country}
                          </Text>
                        </View>
                      </PressableBounce>
                    ))}
                  </ScrollView>
                )}
              </View>
            ) : null}

            {Platform.OS === 'ios' ? (
              <FeatureTip
                id="home_siri"
                icon="mic-outline"
                pointer="none"
                title="Ask Siri for a score"
                body={'Say "Hey Siri, what\'s a hotel\'s score in StayOdds" or "Show Bali hotels in StayOdds". More in Guide.'}
              />
            ) : Platform.OS === 'android' ? (
              <FeatureTip
                id="home_widgets"
                icon="apps-outline"
                pointer="none"
                title="Scores on your home screen"
                body="Long-press your home screen, tap Widgets and pick StayOdds, e.g. Best odds near you. More in Guide."
              />
            ) : null}


            {/* Single Calm 2-Card Spotlight Pairing (Side-by-side on Duo/Tablet, stacked on Phone) */}
            <View style={twoCol ? styles.grid : { gap: 14 }}>
              {/* your trip is at the top of Home already, so no second trip card down here (Oliver 14 Dec: "too much doubling") */}
              {/* Card 2: The Uncharted Itinerary YouTube Spotlight (clean hotel photo or destination area photo, never busy YT thumbnail).
                  The Duo shows our newest films near the top instead, so not again down here. */}
              {videos.length && !duoOpen && !duoFolded && !bigTablet ? (() => {
                const v = videos[0];
                const titleLower = (v.title || '').toLowerCase();
                let matchedHotel =
                  hotels.find((h) => h.videoId && h.videoId === v.id && h.thumbnail) ||
                  hotels.find((h) => {
                    const shortName = h.name.split(',')[0].replace(/^The\s+/i, '').trim().toLowerCase();
                    return shortName.length >= 5 && titleLower.includes(shortName) && h.thumbnail;
                  });
                if (!matchedHotel) {
                  const areaKeywords = ['bali', 'lombok', 'gili', 'maldives', 'bangkok', 'thailand', 'tokyo', 'japan', 'dubai', 'seychelles', 'greece', 'italy', 'paris', 'london', 'switzerland', 'singapore', 'vietnam', 'krabi', 'koh samui'];
                  const areaHit = areaKeywords.find((kw) => titleLower.includes(kw));
                  if (areaHit) {
                    matchedHotel =
                      hotels.find((h) => h.thumbnail && (`${h.location} ${h.country}`).toLowerCase().includes(areaHit) && h.visitedByUs) ||
                      hotels.find((h) => h.thumbnail && (`${h.location} ${h.country}`).toLowerCase().includes(areaHit));
                  }
                }
                const cleanPhoto = matchedHotel
                  ? resolveHotelPhotoSource(matchedHotel.id, matchedHotel.thumbnail)
                  : require('../assets/images/hero/bali.jpg');

                return (
                  <PressableBounce scaleTo={0.97} wrapStyle={{ width: '100%' }} accessibilityRole="button"
                    onPress={() => {
                      lightImpact();
                      openExternalUrl(v.url);
                    }}
                    style={[
                      { width: '100%' },
                      {
                        minHeight: 280,
                        borderRadius: 24,
                        overflow: 'hidden',
                        backgroundColor: '#1D1916',
                        padding: 16,
                        justifyContent: 'space-between',
                        shadowColor: '#1B1A17',
                        shadowOpacity: 0.16,
                        shadowRadius: 16,
                        shadowOffset: { width: 0, height: 8 },
                        elevation: 6,
                      },
                    ]}
                  >
                    <ExpoImage
                      source={cleanPhoto}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.42)' }]} />

                    <View style={[styles.rowBetween, { zIndex: 2 }]}>
                      <View style={{ backgroundColor: 'rgba(20,18,16,0.74)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                        <Ionicons name="logo-youtube" size={12} color="#FF4E45" />
                        <Text style={{ fontSize: 11, fontWeight: '900', letterSpacing: 0.8, color: '#FFFFFF', textTransform: 'uppercase' }}>
                          {t('THE UNCHARTED ITINERARY')}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Pressable
                          style={styles.subChipInline}
                          accessibilityRole="button"
                          accessibilityLabel={t('Subscribe on YouTube')}
                          onPress={(e) => {
                            e.stopPropagation?.();
                            openExternalUrl(`${BRAND.youtubeChannelUrl}?sub_confirmation=1`);
                          }}
                        >
                          <Text style={styles.subChipInlineText}>{t('Subscribe')}</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button"
                          onPress={(e) => {
                            e.stopPropagation?.();
                            router.push(routes.watch() as never);
                          }}
                          hitSlop={8}
                          style={{
                            backgroundColor: 'rgba(20,18,16,0.74)',
                            borderRadius: 999,
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' }}>{t('All')}</Text>
                        </Pressable>
                      </View>
                    </View>

                    <View style={{ alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
                      <View
                        style={{
                          width: 54,
                          height: 54,
                          borderRadius: 27,
                          backgroundColor: 'rgba(255,255,255,0.92)',
                          alignItems: 'center',
                          justifyContent: 'center',
                          shadowColor: '#000',
                          shadowOpacity: 0.25,
                          shadowRadius: 10,
                          shadowOffset: { width: 0, height: 4 },
                        }}
                      >
                        <Ionicons name="play" size={24} color="#1D1916" style={{ marginLeft: 3 }} />
                      </View>
                    </View>

                    <View style={{ zIndex: 2, backgroundColor: 'rgba(20,18,16,0.74)', borderRadius: 16, padding: 13, gap: 2 }}>
                      <Text style={{ color: '#FF8C5A', fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>
                        {t('Watch our latest stays')}
                      </Text>
                      <Text style={{ color: '#FFFFFF', fontSize: 15.5, fontWeight: '900', lineHeight: 20 }} numberOfLines={2}>
                        {v.title}
                      </Text>
                    </View>
                  </PressableBounce>
                );
              })() : null}
            </View>

            {/* the demo controls, the AI check, the Lock Screen switch and loyalty status are in Settings (the gear at the
                top), so Home is for hotels and your trip (Oliver 14 Dec: "some of this stuff can go into the settings") */}
          </>
        )}
      </View>
      </View>
    </ScrollView>
    {/* Android: page text scrolled up under the clock and battery (Oliver's Fold video, 21 Dec); a solid strip behind the status bar */}
    {Platform.OS === 'android' ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.sand }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.sand },
  hero: { justifyContent: 'flex-start', overflow: 'visible', backgroundColor: Colors.navy },
  heroTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(20, 18, 16, 0.72)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 10,
  },
  heroTripTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  heroTripSub: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 12,
    fontFamily: Fonts.sans,
    marginTop: 1,
  },
  heroTripGoPill: {
    backgroundColor: '#E8501A',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  heroTripGoText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  bodyWrap: { position: 'relative', zIndex: 2 },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    marginTop: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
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
  scrollHint: {
    position: 'absolute',
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 22, 30, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  scrollHintText: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  subChipInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  subChipInlineText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  topBarRow: {
    position: 'absolute',
    zIndex: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerPillsLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    overflow: 'hidden',
  },
  headerPillFallback: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
    backgroundColor: 'rgba(15, 30, 38, 0.56)',
  },
  headerPillText: { color: '#FFFFFF', fontSize: 13, fontFamily: Fonts.sansBold, fontWeight: '700' },
  discoveryRow: { gap: 8, paddingVertical: 2 },
  discoveryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 28, 36, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
  },
  discoveryChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  discoveryChipText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },
  discoveryChipTextActive: {
    color: '#0D1110',
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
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
  langRowOn: { backgroundColor: Colors.accentSoft },
  langName: { fontSize: 15.5, fontFamily: Fonts.sans, color: Colors.inkPrimary },
  slides: { position: 'absolute', top: 0, left: 0, right: 0 },
  slideImg: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%' },
  tagline: { color: '#FFFFFF', fontSize: 15.5, lineHeight: 22, fontFamily: Fonts.sansBold, fontWeight: '700', textAlign: 'center' },
  watchRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 4 },
  watchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  subBtn: { backgroundColor: '#DC2626', borderColor: '#DC2626' },
  watchBtnText: { color: '#FFFFFF', fontSize: 14, fontFamily: Fonts.sansBold, fontWeight: '700' },
  heroShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(7, 19, 35, 0.38)' },
  heroInner: { paddingVertical: 28, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  placeBox: { position: 'absolute', alignItems: 'flex-end' },
  credit: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 2 },
  place: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  genBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.accent,
    borderRadius: 16,
    paddingVertical: 16,
  },
  genBtnText: { color: '#FFFFFF', fontSize: 17.5, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: -0.2 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 2 },
  logo: { width: 32, height: 32, borderRadius: 8 },
  wordmark: { color: '#FFFFFF', fontSize: 30, fontFamily: Fonts.serifBold, fontWeight: '800', letterSpacing: -0.7 },
  byline: { color: 'rgba(255,255,255,0.8)', fontSize: 11.5, fontWeight: '600' },
  h1: { color: '#FFFFFF', fontSize: 33, fontFamily: Fonts.serifBold, fontWeight: '700', lineHeight: 39, letterSpacing: -0.6, textAlign: 'center' },
  lead: { color: 'rgba(255,255,255,0.9)', fontSize: 13.5, fontFamily: Fonts.sans, lineHeight: 19, textAlign: 'center' },
  askBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 5,
    paddingVertical: 5,
    marginTop: 8,
  },
  askInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    fontSize: 16.5,
    fontFamily: Fonts.sans,
    color: Colors.inkPrimary,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  askBtn: { backgroundColor: Colors.accent, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  askBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  example: { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.3)', borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  exampleText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600' },
  body: { maxWidth: 1200, width: '100%', alignSelf: 'center' },
  section: { marginTop: 18, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  understood: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  understoodLabel: { fontSize: 13, fontFamily: Fonts.sansBold, fontWeight: '700', color: Colors.inkSecondary },
  chip: { fontSize: 12.5, fontFamily: Fonts.sansBold, fontWeight: '700', color: Colors.inkPrimary, backgroundColor: '#FFE8DD', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  clear: { fontSize: 13, fontFamily: Fonts.sansBold, fontWeight: '700', color: Colors.accentDark, textDecorationLine: 'underline' },
  h2: { fontSize: 19, fontFamily: Fonts.serifBold, fontWeight: '700', color: Colors.inkPrimary },
  sub: { fontSize: 13.5, fontFamily: Fonts.sans, color: Colors.inkSecondary, lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    backgroundColor: Colors.sandCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.sandBorder,
    padding: 10,
    marginBottom: 10,
  },
  // two halves that meet the right edge whatever the gap (48.5% each fell 23 pt short on iPad, QA 12 Dec)
  cardHalf: { flexGrow: 1, flexBasis: '45%', minWidth: 0, marginBottom: 0 },
  cardThird: { flexBasis: 220, flexGrow: 1 },
  cardImg: { width: 76, height: 76, borderRadius: 10, backgroundColor: '#2A2724' },
  cardName: { fontSize: 15.5, fontFamily: Fonts.serifBold, fontWeight: '700', color: Colors.inkPrimary },
  cardMeta: { fontSize: 12.5, fontFamily: Fonts.sans, color: Colors.inkSecondary },
  filmed: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700', color: '#C2410C' },
  score: { alignItems: 'center', minWidth: 48 },
  scoreNum: { fontSize: 20, fontFamily: Fonts.sansExtra, fontWeight: '800', color: Colors.accent },
  scoreLbl: { fontSize: 11, fontFamily: Fonts.sansSemi, color: Colors.inkMuted },
  more: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: Colors.sandBorder, marginTop: 4 },
  moreText: { fontFamily: Fonts.sansBold, fontWeight: '700', color: Colors.inkPrimary },
  eyebrow: { fontSize: 11.5, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: 1.3, textTransform: 'uppercase', color: Colors.accent },
  step: { backgroundColor: Colors.sandCard, borderRadius: 14, borderWidth: 1, borderColor: Colors.sandBorder, padding: 14, gap: 4, marginBottom: 10 },
  stepTitle: { fontSize: 15.5, fontFamily: Fonts.serifBold, fontWeight: '700', color: Colors.inkPrimary },
  deals: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.navy,
    borderRadius: 16,
    padding: 16,
  },
  dealsEyebrow: { color: '#FDBA74', fontSize: 11.5, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  dealsTitle: { color: '#FFFFFF', fontSize: 17, fontFamily: Fonts.serifBold, fontWeight: '700' },
  dealsBody: { color: 'rgba(255,255,255,0.82)', fontSize: 13, fontFamily: Fonts.sans, lineHeight: 18 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: {
    flexGrow: 1,
    flexBasis: 140,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.sandCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.sandBorder,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  quickText: { fontSize: 13.5, fontFamily: Fonts.sansBold, fontWeight: '700', color: Colors.inkPrimary },
  tripFeatureCard: {
    marginTop: 18,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#1B1A17',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  tripFeatureTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tripFeatureTitle: {
    fontSize: 18,
    fontFamily: Fonts.serifBold,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  tripFeatureSub: {
    fontSize: 13,
    fontFamily: Fonts.sans,
    lineHeight: 18,
  },
  tripFeatureBtn: {
    backgroundColor: '#E8501A',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  tripFeatureBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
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
  bannerSpotlight: {
    position: 'absolute',
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  bannerKicker: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontFamily: Fonts.serifBold,
    fontWeight: '800',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  bannerSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },
  bannerOddsPill: {
    backgroundColor: '#FFEFE4',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  bannerOddsNum: {
    color: '#E8501A',
    fontSize: 20,
    fontFamily: Fonts.sansExtra,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  bannerExplorePill: {
    backgroundColor: 'rgba(15, 28, 36, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  bannerExploreText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  bentoSheet: {
    marginTop: -22,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    zIndex: 4,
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
  bentoRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  bentoTripTile: {
    flex: 1.32,
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    justifyContent: 'space-between',
    minHeight: 132,
    gap: 8,
  },
  bentoTripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  bentoKicker: {
    fontSize: 11,
    fontFamily: Fonts.sansExtra,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  bentoBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  bentoBadgeText: {
    fontSize: 11,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  bentoTripTitle: {
    fontSize: 16.5,
    fontFamily: Fonts.serifBold,
    fontWeight: '800',
    lineHeight: 20,
  },
  bentoTripSub: {
    fontSize: 12,
    fontFamily: Fonts.sans,
  },
  bentoActionLink: {
    color: '#E8501A',
    fontSize: 12.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  bentoRightCol: {
    flex: 1,
    gap: 10,
  },
  bentoMapTile: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    justifyContent: 'space-between',
    minHeight: 78,
  },
  bentoMapDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#E8501A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignSelf: 'flex-end',
  },
  bentoMiniTitle: {
    fontSize: 14,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  bentoMiniSub: {
    fontSize: 11.5,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
  },
  bentoCompareTile: {
    borderRadius: 16,
    backgroundColor: '#1B1A17',
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bentoCompareText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  bentoCompareArrow: {
    color: '#FF8B5E',
    fontSize: 14,
    fontWeight: '900',
  },
  bentoFilterPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 12,
  },
  bentoFilterText: {
    fontSize: 12.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
  },
  shareStrip: {
    gap: 10,
    paddingVertical: 2,
  },
  miniShareCard: {
    width: 166,
    borderRadius: 20,
    borderWidth: 1,
    padding: 11,
    gap: 6,
  },
  miniShareHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 6,
  },
  miniShareOdds: {
    color: '#E8501A',
    fontSize: 26,
    fontFamily: Fonts.sansExtra,
    fontWeight: '900',
    letterSpacing: -0.8,
    lineHeight: 28,
  },
  miniShareLoc: {
    fontSize: 11,
    fontFamily: Fonts.sansSemi,
    fontWeight: '600',
    flexShrink: 1,
  },
  miniShareName: {
    fontSize: 13.5,
    fontFamily: Fonts.serifBold,
    fontWeight: '700',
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
  seeAll: {
    fontSize: 12.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '800',
  },
  miniShareImg: {
    width: '100%',
    height: 82,
    borderRadius: 12,
    backgroundColor: '#E8DDD0',
  },
});
