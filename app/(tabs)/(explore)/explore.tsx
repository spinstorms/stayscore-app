import { visitFullPage } from '../../../lib/simpleHome';
import { SuggestMissing } from '../../../components/SuggestMissing';
import { fuzzyMatch } from '../../../lib/fuzzy';
import { areaFor, inArea } from '../../../lib/placeAreas';
import { countryFilter } from '../../../lib/countrySearch';
import { Ionicons } from '../../../lib/SystemIcon';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import RestingList from '../../../components/RestingList';
import { Image } from '../../../components/SafeImage';
import { ActivityIndicator, FlatList, Keyboard, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../../../lib/TText';
import { useSafeAreaInsets } from '../../../lib/safeArea';
import { BoxIn, PressableBounce } from '../../../components/Motion';
import { ExploreFilters, featureName, type ExploreOrder, type Scope } from '../../../components/ExploreFilters';
import { ExploreHotelCard } from '../../../components/ExploreHotelCard';
import { ExploreHotelRow } from '../../../components/ExploreHotelRow';
import { ExploreSpotlight } from '../../../components/ExploreSpotlight';
import { FullTop, PageTabs, type PageTab } from '../../../components/FullPage';
import { HotelDetailContent } from '../../../components/HotelDetailContent';
import { HotelQuickActionsModal } from '../../../components/HotelQuickActionsModal';
import { lazyTab } from '../../../components/LazyTab';
import { findHotels, SimpleExplore, withSimple } from '../../../components/SimplePages';
import { withRailShortcuts } from '../../../components/RailShortcuts';
import { ShortlistModal } from '../../../components/ShortlistModal';
import { SplitComparePane } from '../../../components/SplitComparePane';
import { RequestResortModal } from '../../../components/SupportModals';
import { BRAND } from '../../../lib/brand';
import {
  FEATURE_FILTERS,
  getForbesRank,
  getMichelinKeyCount,
  getW50BestRank,
  type VerifiedFeature,
} from '../../../lib/features';
import { lightImpact } from '../../../lib/haptics';
import { t } from '../../../lib/i18n';
import { placeName } from '../../../lib/format';
import { getBrandCategories, getMonthShortName, getPartnerPrograms, isBestInMonth } from '../../../lib/insights';
import { FLOAT_GAP, floatBox, floatRoom, screenCorners } from '../../../lib/floatBox';
import { useAdaptiveLayout, useAndroidBarSpace, useFoldablePosture, useRailInsets } from '../../../lib/layout';
import { routes } from '../../../lib/nav';
import { computeStayOdds, isVisitedProperty } from '../../../lib/scoring';
import { shareTripShortlist } from '../../../lib/shareShortlist';
import { useStayOdds } from '../../../lib/store';
import { usePastTrips } from '../../../lib/usePastTrips';
import { useScreenStatusBar } from '../../../lib/useScreenStatusBar';
import { Colors, Fonts, useThemeColors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';
import { suggestSearches } from '../../../lib/searchSuggest';
import { SearchSuggestions } from '../../../components/SearchSuggestions';
import { AskStayOdds } from '../../../components/AskStayOdds';
import { dkTone } from '../../../lib/appearance';
import { clearDatePrices, PRICE_LIMIT, priceable, priceHotels, setMaxPerNight, setPriceDates, shortMoney, underCap, useDatePrices, datesShort } from '../../../lib/datePrices';
import { shortDate } from '../../../lib/dates';
import { DateRangePicker } from '../../../components/DateRangePicker';

/** Words people add around a place ("hotels in Orlando") that no hotel's own text starts with. */
const SEARCH_FILLER = new Set(['hotel', 'hotels', 'in', 'near', 'the', 'a', 'an', 'at', 'for', 'of', 'to', 'and', '&', 'best', 'top', 'stay', 'stays', 'where', 'show', 'me', 'find', 'around']);
/** A US state → its cities in StayOdds (our hotels list the city, not the state). */
const US_STATE_PLACES: Record<string, string[]> = {
  florida: ['miami', 'surfside', 'bal harbour', 'fisher island', 'orlando', 'palm beach', 'naples', 'key west', 'florida keys', 'little torch key', 'fort lauderdale', 'boca raton', 'tampa', 'sarasota', 'amelia island', 'st. petersburg', 'destin', 'jupiter', 'kissimmee', 'lake buena vista', 'santa rosa beach', 'islamorada'],
  california: ['los angeles', 'beverly hills', 'santa monica', 'san francisco', 'napa', 'sonoma', 'big sur', 'carmel', 'malibu', 'san diego', 'la jolla', 'santa barbara', 'montecito', 'palm springs', 'healdsburg', 'calistoga', 'ojai', 'laguna beach', 'west hollywood'],
  'new york': ['new york', 'manhattan', 'brooklyn', 'the hamptons', 'montauk', 'hudson valley'],
  hawaii: ['maui', 'oahu', 'honolulu', 'kauai', 'big island', 'lanai', 'kona', 'wailea'],
  texas: ['austin', 'dallas', 'houston', 'san antonio', 'marfa'],
  colorado: ['aspen', 'vail', 'denver', 'telluride', 'beaver creek'],
  nevada: ['las vegas'],
  arizona: ['scottsdale', 'sedona', 'phoenix', 'tucson'],
};

const IOS = process.env.EXPO_OS === 'ios';
/** the page's side room */
const PAD = 16;
const TRENDING_DESTINATIONS = ['Maldives', 'Kyoto', 'Amalfi', 'Bali', 'Bora Bora', 'Swiss Alps'];

/**
 * Explore's opening order (our own stays first, then the highest StayOdds), worked out once per hotel list and kept
 * outside the screen. It was worked out during the first draw, for all 4,344 hotels, and again each time React started
 * that draw over, so Explore opened on a blank page (Oliver 24 Dec 2026: "a white screen for a couple of seconds").
 */
const ODDS_BY_LIST = new WeakMap<Hotel[], Map<string, ReturnType<typeof computeStayOdds>>>();
const ORDER_BY_LIST = new WeakMap<Hotel[], Hotel[]>();
function oddsCacheFor(hotels: Hotel[]) {
  let c = ODDS_BY_LIST.get(hotels);
  if (!c) ODDS_BY_LIST.set(hotels, (c = new Map()));
  return c;
}
function exploreOrder(hotels: Hotel[]): Hotel[] {
  const done = ORDER_BY_LIST.get(hotels);
  if (done) return done;
  const cache = oddsCacheFor(hotels);
  const rows = hotels.map((h) => {
    let o = cache.get(h.id);
    if (!o) cache.set(h.id, (o = computeStayOdds(h)));
    return { h, tier: o.firstHand ? 2 : o.visited ? 1 : 0, score: o.greatStayOdds ?? -1, reviews: h.verifiedGuest?.licensed?.reviewCount ?? 0 };
  });
  rows.sort((a, b) => b.tier - a.tier || b.score - a.score || b.reviews - a.reviews || a.h.name.localeCompare(b.h.name));
  const list = rows.map((r) => r.h);
  ORDER_BY_LIST.set(hotels, list);
  return list;
}

/** What Explore shows while it is being built: its title, tabs and hotel cards in outline, never a blank page. */
function ExplorePlaceholder() {
  const { colors, isDark } = useThemeColors();
  const { hotels } = useStayOdds();
  const { isSplitScreen } = useAdaptiveLayout();
  // get the order ready while another tab is showing, a few hotels at a time so nothing stutters
  useEffect(() => {
    if (!hotels.length || ORDER_BY_LIST.has(hotels)) return undefined;
    const cache = oddsCacheFor(hotels);
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const until = Date.now() + 6;
      while (i < hotels.length && Date.now() < until) {
        const h = hotels[i++];
        if (!cache.has(h.id)) cache.set(h.id, computeStayOdds(h));
      }
      if (i < hotels.length) timer = setTimeout(step, 24);
      else exploreOrder(hotels);
    };
    timer = setTimeout(step, Platform.OS === 'android' ? 100 : 1200);
    return () => clearTimeout(timer);
  }, [hotels]);
  const line = isDark ? dkTone('#2B2521') : '#EFE0D0';
  const bar = (width: number | `${number}%`, height: number, round = 6) => <View style={{ width, height, borderRadius: round, backgroundColor: line }} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.sand, overflow: 'hidden' }}>
      <View style={{ width: isSplitScreen ? '46%' : '100%', paddingHorizontal: PAD, gap: 14 }}>
        <Text style={{ fontSize: 34, lineHeight: 41, fontWeight: '800', letterSpacing: -0.8, color: colors.inkPrimary, paddingTop: 6 }}>{t('Explore')}</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[62, 88, 104, 70, 82].map((w) => <View key={w}>{bar(w, 44, 22)}</View>)}
        </View>
        {bar('100%', 54, 27)}
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ gap: 10, paddingBottom: 6 }}>
            {bar('100%', 240, 24)}
            {bar('72%', 16)}
          </View>
        ))}
      </View>
    </View>
  );
}

/** the last "Ask StayOdds" link that opened its sheet */
let askedLink = '';

function StayOddsHomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const { isSplitScreen: sideBySide, isWideDesktop } = useAdaptiveLayout();
  const { isBook, isTabletop, foldGap, hinge, isUnfolded } = useFoldablePosture();
  const { width: winW, height: winH } = useWindowDimensions();
  const rail = useRailInsets();
  // where the split starts on screen (after the side menu), so the two columns can meet at the real fold
  const splitRootRef = useRef<React.ElementRef<typeof View>>(null);
  const [splitX, setSplitX] = useState(0);
  const [splitY, setSplitY] = useState(0);
  // an open folding phone: the chosen hotel's photo fills the other half (Oliver 27 Dec 2026)
  // half folded like a laptop: the photo stands up on top and the hotels lie below (Oliver, 28 Dec 2026: "when I fold the
  // phone in like an L shape")
  const laptop = isTabletop && Math.min(winW, winH) >= 560;
  const isSplitScreen = sideBySide || laptop;
  const spot = laptop || (isSplitScreen && Boolean(hinge) && isUnfolded);
  // Android keeps its menu on the left, where Google puts it, so there the photo takes the left half and the menu floats
  // over it in frosted glass, with nothing wasted (Oliver 27 Dec 2026: "swap the images so ... we stick to their guidance")
  const photoLeft = spot && !IOS && !laptop;
  // the split's real width (onLayout), so both halves get fixed sizes instead of flex guesses (see splitLeftW below)
  const [splitW, setSplitW] = useState(0);
  // Android split: the hotel half starts level with the list's tabs (under the title), not up at the top
  // (Oliver 21 Dec: "it doesn't have the same shape at the top")
  const tabsRef = useRef<React.ElementRef<typeof View>>(null);
  const rightPaneRef = useRef<React.ElementRef<typeof View>>(null);
  const [listCardTop, setListCardTop] = useState(0);
  const [rightTop, setRightTop] = useState(0);
  // measured while the phone unfolds or the page floats in, these come out wrong and nothing asks again, so the photo stood
  // under the clock (28 Dec 2026): ask once more when everything is still
  useFocusEffect(useCallback(() => {
    if (!isSplitScreen) return;
    const again = () => {
      splitRootRef.current?.measureInWindow((x, y) => { setSplitX(Math.round(x)); setSplitY(Math.round(y)); });
      rightPaneRef.current?.measureInWindow((_x, y) => setRightTop(Math.round(y)));
    };
    const timers = [450, 1200].map((ms) => setTimeout(again, ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the window's size is what makes the numbers old
  }, [isSplitScreen, laptop, winW, winH]));
  // the phone list's real width: two cards side by side on an open foldable held upright or a phone on its side
  const [listW, setListW] = useState(winW);
  const {
    hotels,
    shortlist,
    tripCollections,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
    toggleShortlist,
    isShortlisted,
    selectedExploreHotelId,
    setSelectedExploreHotelId,
    setCompareA, setCompareC,
    setCompareB,
    pushToCompare,
    loading,
    refreshing,
    refresh,
  } = useStayOdds();
  // trips that are over come last
  const tripsByDate = usePastTrips(tripCollections);

  const params = useLocalSearchParams<{ q?: string; ask?: string; tap?: string }>();
  const initialQ = typeof params.q === 'string' ? params.q : '';
  const [scope, setScope] = useState<Scope>('all');
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');
  const [region, setRegion] = useState('All');
  const [feature, setFeature] = useState<VerifiedFeature>('all');
  const [selectedMonth, setSelectedMonth] = useState<number>(0);
  const [search, setSearch] = useState(initialQ);
  // the list, suggestions and map area follow a deferred copy of the text: filtering 4,000+ hotels on every key
  // made the screen fall behind the typing, the box and the list stopped agreeing, and a tap on the top result opened
  // the card that had been there before (QA 12 Dec, shot 11). The box itself stays instant.
  const listSearch = useDeferredValue(search);
  const searchInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (typeof params.q === 'string' && params.q.trim()) {
      setSearch(params.q.trim());
      setScope('all');
      setRegion('All');
      setFeature('all');
      setSelectedMonth(0);
    }
  }, [params.q]);
  const [searchFocused, setSearchFocused] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  }, []);
  // Ask StayOdds: a sentence in the search box becomes a ranked list of real StayOdds hotels. On every phone: with no AI of
  // its own the plain-words rules answer (most Android phones found nothing for "quiet beach hotel in the maldives", 30 Dec 2026)
  const [askOpen, setAskOpen] = useState(false);
  const askable = search.trim().split(/\s+/).length >= 3;
  // Siri "Ask StayOdds" (N70) opens stayodds://explore?q=…&ask=1
  useEffect(() => {
    const link = `${params.tap ?? ''}|${params.q ?? ''}`;
    if (params.ask !== '1' || typeof params.q !== 'string' || !params.q.trim() || askedLink === link) return;
    // each link once (+native-intent numbers them): coming back to Explore must not open it again, asking twice must
    askedLink = link;
    setAskOpen(true);
  }, [params.ask, params.q, params.tap]);
  // a notification or a link opened another page: the Ask sheet must not stay on top of it
  useFocusEffect(useCallback(() => () => setAskOpen(false), []));
  const [requestOpen, setRequestOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sharedShortlistToast, setSharedShortlistToast] = useState(false);

  // Contextual Long-Press Preview & Quick Actions sheet
  const [quickActionHotel, setQuickActionHotel] = useState<Hotel | null>(null);

  // Named Trip Shortlists sheet state
  const [shortlistTarget, setShortlistTarget] = useState<{ id: string | null; name?: string } | null>(
    null
  );

  // 1-Tap Split Compare state (dual-pane tablet / unfolded foldable)
  const [compareMode, setCompareMode] = useState<'idle' | 'picking' | 'active'>('idle');
  const [compareSecondId, setCompareSecondId] = useState<string | null>(null);

  const insets = useSafeAreaInsets();
  const savedCount = useMemo(
    () => hotels.filter((h) => shortlist.includes(h.id)).length,
    [hotels, shortlist]
  );

  const activeTripCollection = useMemo(
    () =>
      scope === 'saved' && activeCollectionId !== 'all'
        ? tripCollections.find((c) => c.id === activeCollectionId) || null
        : null,
    [scope, activeCollectionId, tripCollections]
  );

  const scopedHotels = useMemo(() => {
    if (scope === 'visited') return hotels.filter(isVisitedProperty);
    if (scope === 'world') return hotels.filter((h) => !isVisitedProperty(h));
    if (scope === 'saved') {
      if (activeTripCollection) {
        const set = new Set(activeTripCollection.hotelIds);
        return hotels.filter((h) => set.has(h.id));
      }
      const set = new Set(shortlist);
      return hotels.filter((h) => set.has(h.id));
    }
    return hotels;
  }, [hotels, scope, shortlist, activeTripCollection]);

  const regions = useMemo(() => {
    const MACRO_ORDER = [
      'Europe',
      'Asia',
      'Maldives & Indian Ocean',
      'Australia & Pacific',
      'Americas',
      'Caribbean & Mexico',
      'Middle East',
      'Africa',
    ];
    const set = new Set(hotels.map((h) => h.region).filter(Boolean));
    const ordered = MACRO_ORDER.filter((r) => set.has(r));
    for (const r of set) {
      if (!ordered.includes(r)) ordered.push(r);
    }
    return ['All', ...ordered];
  }, [hotels]);

  const oddsCache = oddsCacheFor(hotels);
  const oddsOf = (h: Hotel) => {
    let o = oddsCache.get(h.id);
    if (!o) {
      o = computeStayOdds(h);
      oddsCache.set(h.id, o);
    }
    return o;
  };

  // a search matches from the start of a word: "bali" finds Bali, never "Jabali Ridge" in Tanzania (Oliver, 6 Dec 2026);
  // "sing" still finds Singapore as you type
  const startsAWord = (text: string, q: string) => {
    const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}`, 'u').test(text);
  };
  const filtered = useMemo(() => {
    // the plain list, as Explore opens: already sorted while Home was up (see exploreOrder)
    if (scopedHotels === hotels && region === 'All' && feature === 'all' && selectedMonth <= 0 && !listSearch.trim()) return exploreOrder(hotels);
    // a country in the listSearch shows that country only (Oliver 10 Dec); the rest of the words match as before
    const cf = countryFilter(listSearch, hotels);
    const q = cf.rest.trim().toLowerCase();
    // Greg (WhataHotel) 10 Dec: "hotels in Orlando", "Orlando Florida" and "Miami Florida" found nothing (the whole
    // phrase had to match). If the phrase doesn't match, every remaining word must start a word, filler words dropped;
    // a US state matches its own cities, since our hotels list the city, not the state
    const words = q
      .split(/[\s,]+/)
      .filter((w) => w && !SEARCH_FILLER.has(w));
    const activeFeat = FEATURE_FILTERS.find((f) => f.id === feature) || FEATURE_FILTERS[0];
    const textOf = (h: Hotel) => {
      const brands = getBrandCategories(h).allBrands;
      const partner = getPartnerPrograms(h);
      return [h.name, h.location, h.country, h.region, h.brand, ...brands, partner.preferredProgram, partner.pointsProgram, h.verdict, h.standout]
        .filter(Boolean)
        .join(' ');
    };
    // a region named by no hotel ("Lapland") goes by where the hotels are, never by typo matching
    const area = q ? areaFor(q) : null;
    const pass = (fuzzy: boolean | 'words') => scopedHotels
      .filter((h) => {
        if (!cf.keep(h)) return false;
        if (region !== 'All' && h.region !== region) return false;
        if (activeFeat.id !== 'all' && !activeFeat.match(h)) return false;
        if (selectedMonth > 0 && !isBestInMonth(h, selectedMonth)) return false;
        if (!q) return true;
        if (area) return inArea(h, area);
        // exact first; if nothing matches, forgive missing hyphens and small typos ("ritc cartlon maldives")
        if (fuzzy === 'words') {
          const text = textOf(h).toLowerCase();
          const us = /united states|^usa$/i.test(h.country || '');
          return words.length > 0 && words.every((w) => {
            const state = US_STATE_PLACES[w];
            if (state) return us && (text.includes(w) || state.some((c) => startsAWord(text, c)));
            return startsAWord(text, w);
          });
        }
        return fuzzy ? fuzzyMatch(textOf(h), q) : startsAWord(textOf(h).toLowerCase(), q);
      });
    const exact = pass(false);
    // a state ('florida') always goes word by word, so its cities count too
    const hasState = words.some((w) => US_STATE_PLACES[w]);
    const byWords = !q || words.length === 0 || (exact.length && !hasState) ? exact : pass('words');
    // a hotel matched by its name, place or brand comes before one that only mentions the words in its verdict:
    // "Four Seasons" listed Collegio alla Querce (whose write-up names Four Seasons) above every Four Seasons
    // (QA 12 Dec 2026, iPhone 17)
    const coreHit = new Map<string, boolean>();
    const core = (h: Hotel) => {
      let v = coreHit.get(h.id);
      if (v === undefined) {
        const text = [h.name, h.location, h.country, h.region, h.brand, ...getBrandCategories(h).allBrands].filter(Boolean).join(' ').toLowerCase();
        v = startsAWord(text, q) || (words.length > 0 && words.every((w) => startsAWord(text, w)));
        coreHit.set(h.id, v);
      }
      return v;
    };
    const found = byWords.length || !q ? byWords : pass(true);
    // a whole sentence ("quiet beach hotel in the maldives") is read as Quick view reads it, never "No resorts matched" (30 Dec 2026)
    if (!found.length && listSearch.trim().split(/\s+/).length >= 3) {
      const ok = new Set(scopedHotels.filter((h) => (region === 'All' || h.region === region) && activeFeat.match(h) && (selectedMonth <= 0 || isBestInMonth(h, selectedMonth))).map((h) => h.id));
      return findHotels(hotels, listSearch).filter((h) => ok.has(h.id));
    }
    return found
      .sort((a, b) => {
        if (q) {
          const ca = core(a), cb = core(b);
          if (ca !== cb) return ca ? -1 : 1;
        }
        if (feature === '50best_50' || feature === '50best_100') {
          const ra = getW50BestRank(a) ?? 9999;
          const rb = getW50BestRank(b) ?? 9999;
          if (ra !== rb) return ra - rb;
        }
        if (feature.startsWith('michelin')) {
          const ka = getMichelinKeyCount(a) ?? -1;
          const kb = getMichelinKeyCount(b) ?? -1;
          if (kb !== ka) return kb - ka;
        }
        if (feature === 'forbes') {
          const fa = getForbesRank(a) ?? -1;
          const fb = getForbesRank(b) ?? -1;
          if (fb !== fa) return fb - fa;
        }
        const oa = oddsOf(a);
        const ob = oddsOf(b);
        const tierRank = (o: ReturnType<typeof computeStayOdds>) =>
          o.firstHand ? 2 : o.visited ? 1 : 0;
        // searching a place ("Singapore"): highest StayOdds first, nothing else (Oliver, 6 Dec 2026)
        if (!q && tierRank(ob) !== tierRank(oa)) return tierRank(ob) - tierRank(oa);
        return (ob.greatStayOdds ?? -1) - (oa.greatStayOdds ?? -1) ||
          // same StayOdds %: more guest reviews first (Oliver, 11 Dec 2026)
          (b.verifiedGuest?.licensed?.reviewCount ?? 0) - (a.verifiedGuest?.licensed?.reviewCount ?? 0) ||
          a.name.localeCompare(b.name);
      });
  }, [scopedHotels, region, feature, selectedMonth, listSearch]);

  // Prices for your dates on search results (Oliver 17 Dec, Rovaniemi): the first PRICE_LIMIT results priced on a tap,
  // the price a night on each card, and a price cap that hides hotels over it
  const dp = useDatePrices();
  const [pricePickerOpen, setPricePickerOpen] = useState(false);
  const [order, setOrder] = useState<ExploreOrder>('score');
  const shownResults = useMemo(() => {
    const list = dp.maxPerNight == null ? filtered : filtered.filter((h) => underCap(h.id, dp));
    if (order === 'score') return list;
    const by: Record<Exclude<ExploreOrder, 'score'>, (h: Hotel) => number | string> = {
      guests: (h) => -(oddsOf(h).guest100 ?? -1),
      reviews: (h) => -(oddsOf(h).verifiedGuest?.reviewCount ?? -1),
      price: (h) => dp.prices[h.id]?.perNight ?? Infinity,
      name: (h) => h.name,
    };
    const rows = list.map((h) => ({ h, v: by[order](h) }));
    // the same: the list's own order, highest score first
    rows.sort((a, b) => (typeof a.v === 'string' ? a.v.localeCompare(String(b.v)) : a.v === b.v ? 0 : a.v - Number(b.v)));
    return rows.map((r) => r.h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, order, dp.maxPerNight, dp.prices]);
  const searching = listSearch.trim().length > 0;
  const resultsPriceable = useMemo(() => filtered.filter(priceable), [filtered]);
  const pricedHere = useMemo(() => resultsPriceable.filter((h) => h.id in dp.prices), [resultsPriceable, dp.prices]);

  // a new search starts at the top of the list (it used to stay wherever you had scrolled to)
  const listRef = useRef<FlatList<Hotel>>(null);
  const lastScrolledSearch = useRef<string | null>(null);
  const submittedRef = useRef(false);
  useEffect(() => {
    // searching: bring the first (highest-scoring) result to the top of the screen, past the banner and filters
    // (Dec 2026: going to offset 0 left the results starting halfway down)
    // (also once the suggestions have folded away, which moves the results up; not just for tapping into the box)
    const searchChanged = lastScrolledSearch.current !== listSearch;
    lastScrolledSearch.current = listSearch;
    const submitted = submittedRef.current;
    submittedRef.current = false;
    // a drag that dismisses the keyboard keeps its place in the list
    if (!searchChanged && !submitted) return;
    // still typing: the box and its suggestions stay where they are. They used to slide off the top a second after the
    // last letter, with the keyboard still up (31 Dec 2026)
    if (searchFocused && !submitted) return;
    const t = setTimeout(() => {
      if (listSearch.trim() && filtered.length) {
        try {
          // iPhone: the list runs under the see-through navigation bar, so stop below it (the first result's name
          // was hidden under the bar after Return, QA 12 Dec 2026)
          listRef.current?.scrollToIndex({ index: 0, animated: false, viewPosition: 0, viewOffset: IOS ? insets.top + 86 : 8 });
        } catch {
          listRef.current?.scrollToOffset({ offset: 0, animated: false });
        }
      } else {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
      }
    }, searchFocused ? 120 : 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listSearch, searchFocused]);

  // predictive search: "sing" offers Singapore (Oliver, 6 Dec 2026)
  const suggestions = useMemo(() => (searchFocused ? suggestSearches(hotels, listSearch) : []), [hotels, listSearch, searchFocused]);

  // "Map of Singapore": the area the current search covers, so the map can open straight on it (Oliver, 6 Dec 2026)
  const androidBarSpace = useAndroidBarSpace();
  const searchArea = useMemo(() => {
    const q = listSearch.trim();
    if (q.length < 2) return null;
    let pts = filtered.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat !== 0 || h.lng !== 0));
    if (!pts.length) return null;
    if (pts.length > 4) {
      // leave out the odd far-away match (a "Singapore" hotel brand elsewhere) so the map isn't zoomed out to the world
      const med = (a: number[]) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
      const mLat = med(pts.map((h) => h.lat));
      const mLng = med(pts.map((h) => h.lng));
      const near = pts.filter((h) => Math.abs(h.lat - mLat) < 12 && Math.abs(h.lng - mLng) < 18);
      if (near.length >= Math.ceil(pts.length * 0.6)) pts = near;
    }
    const lats = pts.map((h) => h.lat);
    const lngs = pts.map((h) => h.lng);
    return { label: q, bounds: [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)].map((x) => x.toFixed(4)).join(',') };
  }, [listSearch, filtered]);
  const openSearchOnMap = () => {
    if (!searchArea) return;
    lightImpact();
    // the top result comes along so the map opens on its card, not whichever hotel was picked before (QA 12 Dec, final)
    // a hotel the map can plot (a missing position comes through as 0,0: Beana Laponia, Oliver 17 Dec, opened the map
    // on the Four Seasons Koh Samui card instead)
    const pick = filtered.find((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (Math.abs(h.lat) > 0.01 || Math.abs(h.lng) > 0.01))?.id;
    router.navigate({ pathname: routes.mapPath, params: { bounds: searchArea.bounds, area: searchArea.label, ...(pick ? { pick } : {}), t: String(Date.now()) } } as never);
  };
  const mapButtonBottom =
    // at least the home-indicator height: the first frame can measure a zero inset, and the pill then opened under
    // the floating tab bar until a scroll re-laid it out (QA 12 Dec 2026, iPhone 17)
    process.env.EXPO_OS === 'ios' ? Math.max(insets.bottom, 34) + 64 : androidBarSpace > 0 ? androidBarSpace + 10 : Math.max(insets.bottom, 12) + 12;
  // one or two results don't scroll, so a floating pill sat on the last hotel's photo and its dots (QA 12 Dec 2026,
  // iPhone 17: "Map of Capella Bangkok"): then it goes under the results instead. Longer lists keep it floating, with
  // room under the last card to scroll it clear.
  const mapPillInline = Boolean(searchArea) && filtered.length <= 2;
  const mapPill = searchArea ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Show {area} on the map').replace('{area}', placeName(searchArea.label))}
        onPress={openSearchOnMap}
        style={({ pressed }) => [styles.mapBtn, { backgroundColor: isDark ? '#F5F2EC' : '#1B1A17', opacity: pressed ? 0.85 : 1 }]}
      >
        <Ionicons name="map" size={18} color={isDark ? dkTone('#1B1A17') : '#FFFFFF'} />
        <Text style={[styles.mapBtnText, { color: isDark ? dkTone('#1B1A17') : '#FFFFFF' }]} numberOfLines={1}>
          {searchArea.label.split(/\s+/).length >= 4 ? t('Show on the map') : t('Map of {area}').replace('{area}', placeName(searchArea.label))}
        </Text>
      </Pressable>
  ) : null;
  const searchMapButton =
    mapPill && !mapPillInline ? (
      <View pointerEvents="box-none" style={[styles.mapBtnWrap, { bottom: mapButtonBottom }]}>
        {mapPill}
      </View>
    ) : null;
  const listFooter = mapPill && mapPillInline ? <View style={{ alignItems: 'center', paddingTop: 2 }}>{mapPill}</View> : undefined;
  // under the list, the pill still needs to clear the floating tab bar (QA 12 Dec 2026, iPhone 17: its lower half
  // tucked under it)
  // iPhone Duo: the clock sits on the photo
  useScreenStatusBar(isDark || (IOS && spot && !laptop && compareMode !== 'active') ? 'light' : 'dark');
  const listContentStyle = mapPill
    ? [styles.listContent, { paddingBottom: mapPillInline ? mapButtonBottom + 12 : mapButtonBottom + 48 + 18 }]
    : styles.listContent;

  // the detail beside the list shows the list's first hotel until one is picked here, and again whenever the search or
  // filters change: it opened on the store's default (TA'AKTANA) while The Sira topped the list (QA 12 Dec 2026, iPad)
  const [picked, setPicked] = useState(false);
  const listKey = `${listSearch}|${scope}|${region}|${feature}|${selectedMonth}|${activeCollectionId}|${order}`;
  useEffect(() => setPicked(false), [listKey]);
  const pick = (id: string) => {
    setPicked(true);
    setSelectedExploreHotelId(id);
  };
  const selectedHotel = useMemo(
    () =>
      (picked ? filtered.find((h) => h.id === selectedExploreHotelId) : undefined) ||
      shownResults[0] ||
      filtered[0] ||
      hotels.find((h) => h.id === selectedExploreHotelId) ||
      hotels[0] ||
      null,
    [hotels, filtered, shownResults, selectedExploreHotelId, picked]
  );

  // When a brand is selected/searched on unfolded Duo/Foldable screens, compute live Brand Insights
  // for the right pane so both halves reflect the chosen brand cleanly.
  const activeBrandInsights = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q || filtered.length === 0) return null;
    const brandCounts = new Map<string, number>();
    for (const h of filtered) {
      const b = (h.brand || '').trim();
      if (b) brandCounts.set(b, (brandCounts.get(b) || 0) + 1);
    }
    let dominantBrand: string | null = null;
    let dominantCount = 0;
    for (const [b, c] of brandCounts.entries()) {
      if (c > dominantCount) {
        dominantBrand = b;
        dominantCount = c;
      }
    }
    const matchesBrandQuery =
      dominantBrand &&
      (dominantBrand.toLowerCase().includes(q) ||
        q.includes(dominantBrand.toLowerCase()) ||
        dominantCount / filtered.length >= 0.75);
    if (!matchesBrandQuery || !dominantBrand) return null;

    let oddsSum = 0;
    let oddsN = 0;
    let guestSum = 0;
    let guestN = 0;
    let criticSum = 0;
    let criticN = 0;
    let awardTotal = 0;
    for (const h of filtered) {
      const o = oddsOf(h);
      if (o.greatStayOdds != null) {
        oddsSum += o.greatStayOdds;
        oddsN += 1;
      }
      if (o.guest100 != null) {
        guestSum += o.guest100;
        guestN += 1;
      }
      if (o.critic100 != null) {
        criticSum += o.critic100;
        criticN += 1;
      }
      awardTotal += o.officialAwards.length;
    }
    return {
      brandName: dominantBrand,
      count: filtered.length,
      avgOdds: oddsN ? Math.round(oddsSum / oddsN) : null,
      avgGuest: guestN ? Math.round(guestSum / guestN) : null,
      avgCritic: criticN ? Math.round(criticSum / criticN) : null,
      awardTotal,
      slug: dominantBrand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    };
  }, [listSearch, filtered]);

  // Prefetch top visible Explore thumbnails so first-load cards render crisply without blank stalls
  useEffect(() => {
    const urls = filtered
      .slice(0, 16)
      .map((h) => h.thumbnail)
      .filter((u): u is string => typeof u === 'string' && u.startsWith('http'));
    if (urls.length > 0) {
      Image.prefetch(urls, 'memory-disk').catch(() => {});
    }
  }, [filtered]);

  const compareSecondHotel = useMemo(
    () => (compareSecondId ? hotels.find((h) => h.id === compareSecondId) || null : null),
    [hotels, compareSecondId]
  );

  const openFullCompare = () => {
    if (!selectedHotel || !compareSecondHotel) return;
    setCompareA(selectedHotel.id);
    setCompareB(compareSecondHotel.id);
    // just these two: a third hotel from an earlier comparison stayed on (26 Dec 2026)
    setCompareC(null);
    visitFullPage('compare');
    router.push('/compare');
  };

  const handleOpenHotel = (h: Hotel) => {
    // the results are still catching up with the box: this card is from the last search, so don't open it
    if (listSearch !== search) return;
    lightImpact();
    if (isSplitScreen) {
      if (compareMode === 'picking' || compareMode === 'active') {
        // a hotel already in the quick compare: the comparison takes the whole screen, and Back returns to it here
        if (compareMode === 'active' && compareSecondId && (h.id === selectedHotel?.id || h.id === compareSecondId)) {
          openFullCompare();
          return;
        }
        if (selectedHotel && h.id === selectedHotel.id) {
          setCompareMode('idle');
          setCompareSecondId(null);
          return;
        }
        if (laptop && selectedHotel) {
          // no room for the short comparison here: straight to the full one
          setCompareMode('idle');
          setCompareA(selectedHotel.id);
          setCompareB(h.id);
          setCompareC(null);
          visitFullPage('compare');
          router.push('/compare');
          return;
        }
        setCompareSecondId(h.id);
        setCompareMode('active');
        return;
      }
      // open folding phone: the photo beside the list changes to it; the photo, or tapping it here again, opens it full screen
      if (spot) {
        if (selectedHotel?.id === h.id) router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
        else pick(h.id);
        return;
      }
      // one tap opens it full screen, as on a phone; Back returns to this list (Oliver 26 Dec 2026: "I don't like that you
      // have to tap it once and then tap it again"). The panel here moves to it once it is covered, ready for Back
      router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
      if (selectedHotel?.id !== h.id) setTimeout(() => pick(h.id), 700);
    } else {
      pick(h.id);
      router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
    }
  };

  const handleHeartPress = (h: Hotel) => {
    if (!isShortlisted(h.id)) {
      toggleShortlist(h.id);
    } else {
      lightImpact();
    }
    setShortlistTarget({ id: h.id, name: h.name });
  };

  // the cards still show the last search for a moment while the new results are worked out: fade them, so they don't
  // look ready to tap (a tap on one does nothing, see handleOpenHotel)
  const resultsStale = listSearch !== search;
  // the cards are memoised, so what they call must stay the same function from one draw to the next
  const latest = useRef({ open: handleOpenHotel, heart: handleHeartPress });
  // eslint-disable-next-line react-hooks/refs
  latest.current = { open: handleOpenHotel, heart: handleHeartPress };
  const onOpen = useCallback((h: Hotel) => latest.current.open(h), []);
  const onHeart = useCallback((h: Hotel) => latest.current.heart(h), []);
  const noRooms = dp.dates ? `${shortDate(dp.dates.checkin)} – ${shortDate(dp.dates.checkout)}` : '';
  const comparing = compareMode === 'active' ? compareSecondId : null;
  const besideId = isSplitScreen ? selectedHotel?.id : undefined;
  const cols = !isSplitScreen && listW >= 600 ? 2 : 1;
  const cardW = (listW - PAD * 2 - 16 * (cols - 1)) / cols;
  const photoH = Math.round(Math.max(224, Math.min(310, cardW * 0.65)));
  const renderResult = ({ item: h, index }: { item: Hotel; index: number }) => {
    // the ones in sight open again every time you come back; further down the list they are simply there
    const Box = index < 6 ? BoxIn : View;
    return (
    <Box style={[cols > 1 ? { width: cardW } : { marginHorizontal: PAD }]}>
    <View style={resultsStale ? { opacity: 0.35 } : null}>
      {spot ? (
        <ExploreHotelRow
          h={h}
          active={besideId === h.id}
          second={comparing === h.id}
          saved={isShortlisted(h.id)}
          rate={dp.dates ? dp.prices[h.id] : undefined}
          noRooms={noRooms}
          currency={dp.currency}
          tripMonth={activeTripCollection?.targetMonth}
          onOpen={onOpen}
          onMore={setQuickActionHotel}
          onHeart={onHeart}
        />
      ) : (
      <ExploreHotelCard
        h={h}
        height={photoH}
        active={besideId === h.id}
        second={isSplitScreen && comparing === h.id}
        saved={isShortlisted(h.id)}
        rate={dp.dates ? dp.prices[h.id] : undefined}
        noRooms={noRooms}
        currency={dp.currency}
        tripMonth={activeTripCollection?.targetMonth}
        onOpen={onOpen}
        onMore={setQuickActionHotel}
        onHeart={onHeart}
      />
      )}
    </View>
    </Box>
    );
  };
  const rowData = [spot, resultsStale, dp, shortlist, besideId, comparing, cardW, activeTripCollection];

  // what is on besides the tab, each with its own cross under the search box
  const chosen: { k: string; label: string; off: () => void }[] = [
    scope === 'world' ? { k: 'scope', label: t('Global directory'), off: () => setScope('all') } : null,
    // the tab says it already unless a place is chosen too
    region !== 'All' && scope === 'visited' ? { k: 'scope', label: t('Filmed'), off: () => setScope('all') } : null,
    region !== 'All' && scope === 'saved' ? { k: 'scope', label: t('Shortlist'), off: () => setScope('all') } : null,
    feature !== 'all' ? { k: 'feature', label: featureName(feature), off: () => setFeature('all') } : null,
    selectedMonth ? { k: 'month', label: `${t('Best month to go')}: ${getMonthShortName(selectedMonth)}`, off: () => setSelectedMonth(0) } : null,
    dp.maxPerNight != null ? { k: 'cap', label: t('Under {0}', { 0: shortMoney(dp.maxPerNight, dp.currency) }), off: () => setMaxPerNight(null) } : null,
  ].filter((x): x is { k: string; label: string; off: () => void } => x != null);
  const anyFilter = scope !== 'all' || region !== 'All' || order !== 'score' || chosen.length > 0;
  const clearAll = () => {
    setScope('all');
    setRegion('All');
    setActiveCollectionId('all');
    setFeature('all');
    setSelectedMonth(0);
    setOrder('score');
    setMaxPerNight(null);
  };

  // the quick groups (they were round photos): one tap each, and the tab always says what the list shows
  const tab = region !== 'All' ? `r:${region}` : scope === 'visited' ? 'filmed' : scope === 'saved' ? 'saved' : 'all';
  const tabs: PageTab[] = [
    { k: 'all', n: 'All' },
    // Michelin, 50 Best, La Liste, StayOdds Gold… (Oliver, 28 Dec 2026: "make it easy to find them")
    { k: 'awards', n: 'Awards', i: 'trophy' },
    { k: 'filmed', n: 'Filmed' },
    ...(savedCount > 0 || scope === 'saved' ? [{ k: 'saved', n: 'Saved', badge: String(savedCount) }] : []),
    ...['Maldives & Indian Ocean', 'Asia', 'Europe', ...regions.filter((r) => !['All', 'Maldives & Indian Ocean', 'Asia', 'Europe'].includes(r))]
      .filter((r) => regions.includes(r))
      .map((r) => ({ k: `r:${r}`, n: r === 'Maldives & Indian Ocean' ? 'Maldives' : t(r).split('&')[0].trim() })),
  ];
  const openTab = (k: string) => {
    if (k === 'awards') {
      router.push('/awards' as never);
      return;
    }
    setScope(k === 'filmed' ? 'visited' : k === 'saved' ? 'saved' : 'all');
    setRegion(k.startsWith('r:') ? k.slice(2) : 'All');
  };

  // one calendar, drawn inside whichever is in front: the page, or the filters sheet
  const calendar = (here: boolean) => (
    <DateRangePicker
      visible={pricePickerOpen && here}
      checkin={dp.dates?.checkin}
      checkout={dp.dates?.checkout}
      onClose={() => setPricePickerOpen(false)}
      onDone={(ci, co) => {
        setPricePickerOpen(false);
        const d = { checkin: ci, checkout: co, adults: dp.dates?.adults ?? 2 };
        setPriceDates(d);
        void priceHotels(resultsPriceable, d);
      }}
    />
  );
  const chip = (label: string, onPress: () => void, icon: React.ComponentProps<typeof Ionicons>['name'], strong = false, a11y?: string, iconLast = false) => {
    const ink = strong ? (isDark ? '#1B1A17' : '#FFFFFF') : colors.inkPrimary;
    const pic = <Ionicons name={icon} size={16} color={strong ? ink : isDark ? '#FF8B5E' : '#C2410C'} />;
    return (
      <PressableBounce
        key={a11y ?? label}
        scaleTo={0.95}
        onPress={() => {
          lightImpact();
          onPress();
        }}
        hitSlop={3}
        accessibilityRole="button"
        accessibilityLabel={a11y ?? label}
        style={[styles.chip, strong ? { backgroundColor: isDark ? '#F5F2EC' : '#1B1A17', borderColor: 'transparent' } : { backgroundColor: isDark ? '#26211D' : '#FFFFFF', borderColor: isDark ? '#4A4038' : '#E0CDB8' }]}
      >
        {iconLast ? null : pic}
        {label ? <Text style={{ fontSize: 15, fontWeight: '700', color: ink, flexShrink: 1 }} maxFontSizeMultiplier={1.4}>{label}</Text> : null}
        {iconLast ? pic : null}
      </PressableBounce>
    );
  };
  const priceChips = () => {
    if (dp.loading) return chip(t('Checking prices…'), () => undefined, 'hourglass-outline');
    if (!pricedHere.length) {
      if (!searching || !resultsPriceable.length) return null;
      return dp.dates ? chip(t('Prices for {0}', { 0: datesShort(dp.dates) }), () => void priceHotels(resultsPriceable), 'pricetag', true) : chip(t('Prices for your dates'), () => setPricePickerOpen(true), 'pricetag', true);
    }
    const more = resultsPriceable.length - pricedHere.length;
    return (
      <>
        {chip(t('{0} · {1} of {2} free', { 0: datesShort(dp.dates), 1: pricedHere.filter((h) => dp.prices[h.id]).length, 2: pricedHere.length }), () => setPricePickerOpen(true), 'calendar-outline', false, t('Change dates'))}
        {more > 0 ? chip(t('Price {0} more', { 0: Math.min(more, PRICE_LIMIT) }), () => void priceHotels(resultsPriceable), 'refresh') : null}
        {chip('', clearDatePrices, 'close', false, t('Hide prices'))}
      </>
    );
  };
  const priceNow = priceChips();

  const listHeader = (
    <View style={styles.header}>
      <View>
        <FullTop page="explore" title="Explore" noPlane tab edge={PAD} bg={IOS && spot ? 'transparent' : undefined} style={{ paddingBottom: IOS || isSplitScreen ? 12 : 0 }} />
        <View ref={tabsRef} collapsable={false} onLayout={() => tabsRef.current?.measureInWindow((_x, y) => setListCardTop(Math.round(y)))}>
          <PageTabs tabs={tabs} value={tab} onChange={openTab} edge={PAD} />
        </View>
      </View>

      {/* 1-Tap Split Compare Picking Banner */}
      {isSplitScreen && compareMode !== 'idle' && selectedHotel ? (
        <View
          style={[
            styles.compareBanner,
            {
              backgroundColor: isDark ? dkTone('#2B1B14') : '#FFF5EE',
              borderColor: colors.uncharted,
            },
          ]}
        >
          <Ionicons name="git-compare" size={16} color={colors.uncharted} />
          <Text style={[styles.compareBannerText, { color: colors.inkPrimary }]} numberOfLines={2}>
            {compareMode === 'picking'
              ? `Tap any hotel below to compare with ${selectedHotel.name}`
              : `Comparing ${selectedHotel.name}: tap another hotel to swap`}
          </Text>
          <Pressable accessibilityRole="button"
            onPress={() => {
              lightImpact();
              setCompareMode('idle');
              setCompareSecondId(null);
            }}
            hitSlop={8}
            style={[styles.compareCancelPill, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}
          >
            <Text style={[styles.compareCancelText, { color: colors.inkPrimary }]}>{t('Done')}</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.search, { backgroundColor: isDark ? '#26211D' : '#FFFFFF', borderColor: searchFocused ? '#E8501A' : isDark ? '#4A4038' : '#E6D6C5' }]}>
        <Ionicons name="search" size={20} color={searchFocused ? '#E8501A' : colors.inkSecondary} />
        <TextInput
          ref={searchInputRef}
          value={search}
          onChangeText={setSearch}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => {
            // a moment's grace so a tap on a suggestion lands before the suggestions go (not after Return: see below)
            if (blurTimer.current) clearTimeout(blurTimer.current);
            blurTimer.current = setTimeout(() => setSearchFocused(false), 180);
          }}
          onSubmitEditing={(e) => {
            // the box's own text is the truth on Return, even if a change event is still on its way
            const typed = e?.nativeEvent?.text ?? search;
            if (typed !== search) setSearch(typed);
            // Return: put the list in its final place at once. The suggestions used to fold away 180 ms later and the
            // results scroll 120 ms after that, so the first tap on the top result landed while the list was still
            // moving and opened the card that had been under the finger (QA 12 Dec, shot 11).
            if (blurTimer.current) clearTimeout(blurTimer.current);
            blurTimer.current = null;
            submittedRef.current = true;
            setSearchFocused(false);
            Keyboard.dismiss();
            if (typed.trim()) addRecentSearch(typed);
            if (askable) setAskOpen(true);
          }}
          placeholder={isSplitScreen && winW < 900 ? t('Search {0}luxury hotels', { 0: '' }) : t('Search Maldives, Bali, Aman')}
          placeholderTextColor={isDark ? '#A79C8D' : '#6B6257'}
          style={[styles.searchInput, { color: colors.inkPrimary }]}
          returnKeyType="search"
        />
        {search ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')}
            onPress={() => {
              lightImpact();
              setSearch('');
              searchInputRef.current?.clear();
            }}
            hitSlop={12}
          >
            <Ionicons name="close-circle" size={20} color={colors.inkSecondary} />
          </Pressable>
        ) : null}
        <View style={{ width: StyleSheet.hairlineWidth, height: 26, backgroundColor: isDark ? '#5A5048' : '#D9C7B4' }} />
        <PressableBounce
          scaleTo={0.92}
          onPress={() => {
            lightImpact();
            Keyboard.dismiss();
            setFiltersOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={chosen.length ? `${t('Filters')}, ${chosen.length}` : t('Filters')}
          style={styles.filterBtn}
        >
          <Ionicons name="options-outline" size={22} color={chosen.length || order !== 'score' ? '#E8501A' : colors.inkPrimary} />
          {chosen.length ? <Text style={{ fontSize: 15, fontWeight: '800', color: isDark ? '#FF8B5E' : '#C2410C' }} maxFontSizeMultiplier={1.2}>{chosen.length}</Text> : null}
        </PressableBounce>
      </View>

      {askable ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            lightImpact();
            setAskOpen(true);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: isDark ? '#2A1A12' : '#FFF1E9', borderWidth: 1, borderColor: isDark ? '#5A2E18' : '#F6C9AE' }}
        >
          <Ionicons name="sparkles" size={18} color="#C2410C" />
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: isDark ? '#F5E6DC' : '#7A2E0C' }} numberOfLines={2}>
            {t('Ask StayOdds')}: “{search.trim()}”
          </Text>
          <Ionicons name="chevron-forward" size={17} color="#C2410C" />
        </Pressable>
      ) : null}
      <AskStayOdds query={search} visible={askOpen} onClose={() => setAskOpen(false)} />
      {searchFocused && search.trim().length >= 2 && suggestions.length ? (
        <SearchSuggestions
          items={suggestions}
          isDark={isDark}
          onPick={(label) => {
            setSearch(label);
            addRecentSearch(label);
          }}
          onClear={() => {
            setSearch('');
            searchInputRef.current?.clear();
          }}
        />
      ) : null}
      {/* Quick-Switch Recent & Trending Destinations when search is focused */}
      {searchFocused && !search.trim() ? (
        <View style={{ gap: 6 }}>
          {recentSearches.length > 0 ? (
            <Text style={[styles.chipRowLabel, { color: colors.inkSecondary }]}>{t('Recent searches')}</Text>
          ) : null}
          {recentSearches.length > 0 ? (
            <View style={[styles.regionRow, { flexDirection: 'row', flexWrap: 'wrap' }]}>
              {recentSearches.map((term) => (
                <Pressable accessibilityRole="button"
                  key={`rec-${term}`}
                  onPress={() => {
                    lightImpact();
                    setSearch(term);
                    addRecentSearch(term);
                  }}
                  style={[styles.tripPill, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}
                >
                  <Ionicons name="time-outline" size={16} color={colors.inkMuted} />
                  <Text style={[styles.tripPillText, { color: colors.inkPrimary }]}>{term}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={clearRecentSearches} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.inkSecondary }}>{t('Clear')}</Text>
              </Pressable>
            </View>
          ) : null}
          <Text style={[styles.chipRowLabel, { color: colors.inkSecondary }]}>{t('Popular')}</Text>
          <View style={[styles.regionRow, { flexDirection: 'row', flexWrap: 'wrap' }]}>
            {TRENDING_DESTINATIONS.map((dest) => (
              <Pressable accessibilityRole="button"
                key={`tr-${dest}`}
                onPress={() => {
                  lightImpact();
                  setSearch(dest);
                  addRecentSearch(dest);
                }}
                style={[styles.tripPill, { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder }]}
              >
                <Ionicons name="flame-outline" size={16} color={colors.accent} />
                <Text style={[styles.tripPillText, { color: colors.accent }]}>{dest}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* Named Trip Shortlists row when viewing Saved */}
      {scope === 'saved' ? (
        <View style={[styles.regionRow, { flexDirection: 'row', flexWrap: 'wrap' }]}>
          <Pressable accessibilityRole="button"
            onPress={() => {
              lightImpact();
              setActiveCollectionId('all');
            }}
            style={[
              styles.tripPill,
              {
                backgroundColor: activeCollectionId === 'all' ? '#E11D48' : colors.bgWhite,
                borderColor: activeCollectionId === 'all' ? '#E11D48' : colors.border,
              },
            ]}
          >
            <Ionicons
              name="heart"
              size={16}
              color={activeCollectionId === 'all' ? '#FFFFFF' : '#E11D48'}
            />
            <Text
              style={[
                styles.tripPillText,
                { color: activeCollectionId === 'all' ? '#FFFFFF' : colors.inkPrimary },
              ]}
            >
              All Saved ({savedCount})
            </Text>
          </Pressable>

          {[...tripsByDate.ahead, ...tripsByDate.past].map((col) => {
            const on = activeCollectionId === col.id;
            return (
              <Pressable accessibilityRole="button"
                key={col.id}
                onPress={() => {
                  lightImpact();
                  setActiveCollectionId(col.id);
                }}
                style={[
                  styles.tripPill,
                  {
                    backgroundColor: on ? '#E8501A' : colors.bgWhite,
                    borderColor: on ? colors.accent : colors.border,
                  },
                ]}
              >
                <Ionicons name="briefcase-outline" size={16} color={on ? '#FFFFFF' : colors.accent} />
                <Text style={[styles.tripPillText, { color: on ? '#FFFFFF' : colors.inkPrimary }]}>
                  {col.name}
                  {col.targetMonth ? ` · ${getMonthShortName(col.targetMonth)}` : ''} ({col.hotelIds.length})
                </Text>
              </Pressable>
            );
          })}

          {scopedHotels.length > 0 ? (
            <Pressable accessibilityRole="button"
              onPress={async () => {
                await shareTripShortlist({
                  tripName: activeTripCollection ? activeTripCollection.name : 'My StayOdds Shortlist',
                  hotels: scopedHotels,
                  targetMonth: activeTripCollection?.targetMonth,
                });
                setSharedShortlistToast(true);
                setTimeout(() => setSharedShortlistToast(false), 2000);
              }}
              style={[
                styles.tripPill,
                {
                  backgroundColor: sharedShortlistToast ? '#E8501A' : colors.bgWhite,
                  borderColor: sharedShortlistToast ? '#E8501A' : colors.border,
                },
              ]}
            >
              <Ionicons
                name={sharedShortlistToast ? 'checkmark' : 'share-outline'}
                size={16}
                color={sharedShortlistToast ? '#FFFFFF' : colors.inkPrimary}
              />
              <Text
                style={[
                  styles.tripPillText,
                  { color: sharedShortlistToast ? '#FFFFFF' : colors.inkPrimary },
                ]}
              >
                {sharedShortlistToast ? 'Link Copied!' : 'Share Trip'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable accessibilityRole="button"
            onPress={() => {
              lightImpact();
              router.push(routes.trips() as never);
            }}
            style={[
              styles.tripPill,
              { backgroundColor: '#E8501A', borderColor: '#E8501A' },
            ]}
          >
            <Ionicons name="briefcase-outline" size={16} color="#FFFFFF" />
            <Text style={[styles.tripPillText, { color: '#FFFFFF' }]}>Trip Builder →</Text>
          </Pressable>

          <Pressable accessibilityRole="button"
            onPress={() => {
              lightImpact();
              setShortlistTarget({ id: null });
            }}
            style={[
              styles.tripPill,
              { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
            ]}
          >
            <Ionicons name="add" size={18} color={colors.accent} />
            <Text style={[styles.tripPillText, { color: colors.accent }]}>New Trip</Text>
          </Pressable>
        </View>
      ) : null}

      {chosen.length || priceNow ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chosen.map((c) => chip(c.label, c.off, 'close', false, `${t('Clear')}: ${c.label}`, true))}
          {priceNow}
        </View>
      ) : null}
      {dp.busy ? <Text style={{ fontSize: 14, lineHeight: 19, color: colors.inkSecondary }}>{t('Live prices are busy right now. Try again later.')}</Text> : null}
    </View>
  );

  const emptyList = search.trim() && scope !== 'saved' ? <View style={{ padding: 16 }}><SuggestMissing name={search} /></View> : (
    <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
      <Ionicons
        name={scope === 'saved' ? 'heart-outline' : 'search-outline'}
        size={34}
        color={colors.inkMuted}
      />
      <Text style={{ fontSize: 15, fontFamily: Fonts.sansBold, fontWeight: '700', color: colors.inkPrimary, textAlign: 'center' }}>
        {scope === 'saved' && savedCount === 0
          ? 'Your Shortlist is empty'
          : 'No resorts matched these filters'}
      </Text>
      <Text style={{ fontSize: 13, fontFamily: Fonts.sans, color: colors.inkSecondary, textAlign: 'center', lineHeight: 19 }}>
        {scope === 'saved' && savedCount === 0
          ? 'Tap the heart icon on any hotel card or breakdown page to organize trips right on your device.'
          : 'Try switching back to All or clearing a filter pill.'}
      </Text>
    </View>
  );

  if (loading && !hotels.length) {
    return (
      <View style={[styles.center, { backgroundColor: colors.sand }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[styles.loadingText, { color: colors.inkSecondary }]}>
          Loading {BRAND.name} directory…
        </Text>
      </View>
    );
  }

  const modals = (
    <>
      <RequestResortModal visible={requestOpen} onClose={() => setRequestOpen(false)} />
      <ShortlistModal
        visible={Boolean(shortlistTarget)}
        hotelId={shortlistTarget?.id ?? null}
        hotelName={shortlistTarget?.name}
        onClose={() => setShortlistTarget(null)}
      />
      <HotelQuickActionsModal
        hotel={quickActionHotel}
        saved={quickActionHotel ? isShortlisted(quickActionHotel.id) : false}
        onClose={() => setQuickActionHotel(null)}
        onOpenFull={(h) => (spot ? router.push({ pathname: '/hotel/[id]', params: { id: h.id } }) : handleOpenHotel(h))}
        onCompare={(h) => {
          pushToCompare(h.id);
          visitFullPage('compare');
          router.push('/compare');
        }}
        onSaveToTrip={(h) => handleHeartPress(h)}
      />
      <ExploreFilters
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        count={shownResults.length}
        scope={scope}
        setScope={setScope}
        region={region}
        setRegion={setRegion}
        regions={regions}
        feature={feature}
        setFeature={setFeature}
        month={selectedMonth}
        setMonth={setSelectedMonth}
        order={order}
        setOrder={setOrder}
        onClear={anyFilter ? clearAll : undefined}
        priceableHotels={resultsPriceable}
        onDates={() => setPricePickerOpen(true)}
        onShortlists={() => setShortlistTarget({ id: null })}
        onRequest={() => setRequestOpen(true)}
      >
        {calendar(filtersOpen)}
      </ExploreFilters>
      {calendar(!filtersOpen)}
    </>
  );

  if (isSplitScreen) {
    const showSplitCompare =
      compareMode === 'active' && selectedHotel && compareSecondHotel && selectedHotel.id !== compareSecondHotel.id;
    // no strip beside the photo: it doubled the list's margin on that side, so the list looked off centre (Oliver 28 Dec 2026)
    const creaseWidth = spot ? 0 : isBook ? foldGap : foldGap > 0 ? foldGap : 0;
    // Oliver 21 Dec (open Pixel Fold, again after 17 Dec): opening and closing the phone left one half as a narrow bar.
    // Flex sizes are worked out from the content, and a pane whose content was laid out for the folded screen kept it.
    // Both halves now get fixed widths from the split's measured width, the same every time the screen settles.
    const halfW = splitW > 0 && (isBook || !isWideDesktop) ? Math.floor((splitW - creaseWidth) / 2) : 0;
    // Oliver 21 Dec (real Pixel Fold, marked-up screenshot): halving the space after the side menu put the split well to
    // the right of the fold, so the list ran over the hinge and the hotel column was narrower. On a foldable the hinge
    // sits in the middle of the window, so the list ends just before it and the hotel column starts just after it.
    const onFold = Boolean(hinge) && isUnfolded && splitW > 0;
    // iPhone Duo: the clock and buttons take the photo's right edge, so an exact half looked too wide on the cream side. Two
    // millimetres back (Oliver 27 Dec 2026); the same on Android, where the menu floats over the photo (28 Dec)
    const leftW = onFold ? Math.max(300, Math.floor(winW / 2 - splitX - creaseWidth / 2) - (spot ? (IOS ? 6 : 20) : 0)) : halfW;
    const rightW = onFold ? Math.max(300, splitW - leftW - creaseWidth) : halfW;
    // the photo runs to the screen's own edges, under the clock and the buttons
    const onPhoto = spot && onFold && !showSplitCompare && Boolean(selectedHotel);
    const photoW = Math.max(300, winW - splitX - leftW - creaseWidth);
    // a rounded box in that half; Android's menu stands beside it, on the page
    const box = floatRoom(insets);
    const spotW = photoLeft ? photoW - rail.left - 4 - 6 : photoW - 6 - FLOAT_GAP;
    const spotH = winH - box.top - box.bottom;
    const brandBox = activeBrandInsights ? (
            <View
              style={{
                marginHorizontal: 14,
                marginTop: 12,
                marginBottom: 4,
                padding: 12,
                borderRadius: 18,
                backgroundColor: isDark ? dkTone('#231D19') : '#FFF4EC',
                borderWidth: 1,
                borderColor: isDark ? dkTone('#3D2E25') : '#F2D7C3',
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: 0.5, color: isDark ? '#FF8B5E' : '#C2410C' }}>
                    BRAND INSIGHTS · {activeBrandInsights.count} {activeBrandInsights.count === 1 ? 'PROPERTY' : 'PROPERTIES'}
                  </Text>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }} numberOfLines={1}>
                    {activeBrandInsights.brandName}
                  </Text>
                </View>
                <Pressable accessibilityRole="button"
                  onPress={() => {
                    lightImpact();
                    router.push(`${routes.insights()}?brand=${encodeURIComponent(activeBrandInsights.slug)}` as never);
                  }}
                  style={{
                    backgroundColor: '#E8501A',
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: 999,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>Brand Report →</Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSecondary }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>STAYODDS</Text>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: '#E8501A' }}>
                    {activeBrandInsights.avgOdds != null ? `${activeBrandInsights.avgOdds}%` : '—'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSecondary }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>GUESTS</Text>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }}>
                    {activeBrandInsights.avgGuest != null ? `${activeBrandInsights.avgGuest}%` : '—'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSecondary }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>CRITICS</Text>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }}>
                    {activeBrandInsights.avgCritic != null ? `${activeBrandInsights.avgCritic}%` : '—'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSecondary }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>AWARDS</Text>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }}>
                    {activeBrandInsights.awardTotal}
                  </Text>
                </View>
              </View>
            </View>
          ) : null;

    const splitList = (
          <RestingList
            ref={listRef}
            data={shownResults}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            onScrollToIndexFailed={(info) => listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })}
            keyExtractor={(item) => item.id}
            renderItem={renderResult}
            extraData={rowData}
            ListHeaderComponent={(onPhoto || laptop) && brandBox ? <>{listHeader}{brandBox}</> : listHeader}
            ListEmptyComponent={emptyList}
            ListFooterComponent={listFooter}
            contentContainerStyle={[listContentStyle, spot && { gap: 10 }]}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
            removeClippedSubviews={process.env.EXPO_OS === 'android'}
            initialNumToRender={spot ? 7 : 5}
            maxToRenderPerBatch={3}
            windowSize={9}
            updateCellsBatchingPeriod={30}
          />
    );
    const spotlight = (sh: Hotel, w: number, h: number, railR: number) => (
            <ExploreSpotlight
              hotel={sh}
              width={w}
              height={h}
              railRight={railR}
              top={0}
              bottom={0}
              saved={isShortlisted(sh.id)}
              comparing={compareMode !== 'idle'}
              onHeart={() => handleHeartPress(sh)}
              onCompare={() => {
                setCompareSecondId(null);
                setCompareMode(compareMode === 'idle' ? 'picking' : 'idle');
              }}
              onOpen={() => router.push({ pathname: '/hotel/[id]', params: { id: sh.id } })}
            />
    );

    if (laptop) {
      const top = Math.max(2, (IOS ? insets.top + 4 : box.top) - splitY);
      const boxL = rail.left ? rail.left + 4 : FLOAT_GAP;
      const w = winW - boxL - rail.right - FLOAT_GAP;
      // the hinge runs across the middle: 14 clear of it on both sides
      const h = Math.max(200, winH / 2 - 14 - splitY - top);
      return (
        <View
          ref={splitRootRef}
          style={{ flex: 1, backgroundColor: colors.sand }}
          onLayout={() => splitRootRef.current?.measureInWindow((x, y) => { setSplitX(Math.round(x)); setSplitY(Math.round(y)); })}
        >
          {IOS ? <Stack.Screen options={{ headerTransparent: true }} /> : null}
          <View style={{ position: 'absolute', top, left: boxL - splitX, width: w, height: h, backgroundColor: '#1E1B18', ...floatBox }}>
            {selectedHotel ? spotlight(selectedHotel, w, h, 0) : null}
          </View>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: top + h + 28 }} onLayout={(e) => setListW(Math.round(e.nativeEvent.layout.width))}>
            {splitList}
            {searchMapButton}
          </View>
          {modals}
        </View>
      );
    }

    return (
      <View
        ref={splitRootRef}
        style={[styles.splitRoot, { backgroundColor: colors.sand }, IOS && spot && { paddingTop: Math.max(insets.top, 22) }, photoLeft && { flexDirection: 'row-reverse', marginLeft: -rail.left }]}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          setSplitW((v) => (Math.abs(v - w) < 2 ? v : w));
          splitRootRef.current?.measureInWindow((x, y) => {
            setSplitX((v) => (Math.abs(v - x) < 2 ? v : Math.round(x)));
            setSplitY((v) => (Math.abs(v - y) < 2 ? v : Math.round(y)));
          });
        }}
      >
        {/* iPhone Duo: the bar along the top is see-through, so the photo reaches the screen's edge */}
        {IOS ? <Stack.Screen options={{ headerTransparent: spot }} /> : null}
        <View
          onLayout={(e) => setListW(Math.round(e.nativeEvent.layout.width))}
          style={[
            styles.splitLeft,
            { borderRightColor: colors.border },
            isBook ? styles.splitPaneEqual : !isWideDesktop && styles.splitLeftHalf,
            (creaseWidth > 0 || spot) && { borderRightWidth: 0 },
            leftW > 0 && { width: leftW, minWidth: leftW, maxWidth: leftW, flexGrow: 0, flexShrink: 0, flexBasis: leftW },
          ]}
        >
          {splitList}
          {/* over the list it maps, not the middle of the screen where it covered the hotel's Ask box (QA 12 Dec 2026, iPad) */}
          {searchMapButton}
        </View>

        {/* Clear crease band on unfolded foldables / iPhone Duo book pose */}
        {creaseWidth > 0 ? (
          <View
            style={{
              width: creaseWidth,
              backgroundColor: colors.sand,
              borderLeftWidth: photoLeft ? 0 : 1,
              borderRightWidth: photoLeft ? 0 : 1,
              borderColor: colors.borderSoft,
            }}
          />
        ) : null}

        {/* the hotel half gets the list's margins (Oliver 21 Dec: the halves were the same width but the hotel ran to the
            screen edge while the list had margins, so it still looked squashed and uneven) */}
        <View
          ref={rightPaneRef}
          onLayout={() => rightPaneRef.current?.measureInWindow((_x, y) => setRightTop(Math.round(y)))}
          style={[styles.splitRight, { paddingLeft: photoLeft ? rail.left + 6 : onFold ? 6 : 14, paddingRight: 14, paddingTop: !IOS && listCardTop > rightTop ? listCardTop - rightTop : 12 }, rightW > 0 && { width: rightW, minWidth: rightW, maxWidth: rightW, flexGrow: 0, flexShrink: 0, flexBasis: rightW }, onPhoto && { width: photoW, minWidth: photoW, maxWidth: photoW, flexBasis: photoW, height: winH, marginTop: -splitY - (IOS ? Math.max(insets.top, 22) : 0), paddingLeft: 0, paddingRight: 0, paddingTop: 0 }]}>
          {onPhoto ? null : brandBox}
          {showSplitCompare ? (
            <SplitComparePane
              hotelA={selectedHotel}
              hotelB={compareSecondHotel}
              onSwap={() => {
                const prevA = selectedHotel.id;
                pick(compareSecondHotel.id);
                setCompareSecondId(prevA);
              }}
              onOpenFullCompare={openFullCompare}
              onExitCompare={() => {
                setCompareMode('idle');
                setCompareSecondId(null);
              }}
            />
          ) : selectedHotel && onPhoto ? (
            <View style={{ position: 'absolute', top: IOS ? box.top : box.top - rightTop, left: photoLeft ? rail.left + 4 : 6, width: spotW, height: spotH, ...floatBox, ...screenCorners('topRight', 'bottomRight') }}>
              {spotlight(selectedHotel, spotW, spotH, Math.max(0, rail.right - FLOAT_GAP))}
            </View>
          ) : selectedHotel ? (
            <HotelDetailContent
              hotel={selectedHotel}
              isSidePane
              onFullScreen={() => {
                lightImpact();
                router.push({ pathname: '/hotel/[id]', params: { id: selectedHotel.id } });
              }}
              comparingActive={compareMode !== 'idle'}
              onStartCompare={() => {
                lightImpact();
                if (compareMode === 'idle') {
                  setCompareMode('picking');
                } else {
                  setCompareMode('idle');
                  setCompareSecondId(null);
                }
              }}
            />
          ) : null}
        </View>
        {modals}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.sand }]} onLayout={(e) => setListW(Math.round(e.nativeEvent.layout.width))}>
      <RestingList
        // the number of columns can only change with a new list
        key={cols}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 16, paddingHorizontal: PAD } : undefined}
        ref={listRef}
        data={shownResults}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        onScrollToIndexFailed={(info) => listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })}
        keyExtractor={(item) => item.id}
        renderItem={renderResult}
        extraData={rowData}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyList}
        ListFooterComponent={listFooter}
        contentContainerStyle={listContentStyle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
        removeClippedSubviews={process.env.EXPO_OS === 'android'}
        initialNumToRender={5}
        maxToRenderPerBatch={3}
        windowSize={9}
        updateCellsBatchingPeriod={30}
      />
      {searchMapButton}
      {modals}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.sand },
  chipRowLabel: { fontSize: 13, fontFamily: Fonts.sansSemi, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginLeft: 4, marginTop: 2 },
  mapBtnWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 30 },
  mapBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, height: 48, borderRadius: 24, maxWidth: '86%',
    shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  mapBtnText: { fontSize: 16, fontFamily: Fonts.sansSemi, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: Colors.sand },
  loadingText: { color: Colors.inkSecondary, fontSize: 14, fontFamily: Fonts.sansSemi, fontWeight: '600' },
  splitRoot: { flex: 1, flexDirection: 'row', backgroundColor: Colors.sand },
  splitLeft: { width: '42%', minWidth: 320, borderRightWidth: 1, borderRightColor: Colors.border, overflow: 'hidden' },
  splitLeftHalf: { width: '50%', minWidth: 0, flexGrow: 0, flexShrink: 0 },
  // flexBasis 0 on both halves (Oliver 17 Dec, open Pixel: the hotel half was squeezed to a sliver, one letter a line):
  // Yoga's flex: 1 keeps the list's 42% width as its starting size and the hotel half started from its content
  splitPaneEqual: { flex: 1, flexBasis: 0, flexShrink: 1, minWidth: 0 },
  splitRight: { flex: 1, flexBasis: 0, flexShrink: 1, minWidth: 0, overflow: 'hidden' },
  compareBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  compareBannerText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
    lineHeight: 19,
  },
  compareCancelPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  compareCancelText: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700' },
  listContent: { paddingBottom: 34, gap: 20 },
  header: { paddingHorizontal: PAD, paddingBottom: 4, gap: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 27, borderWidth: 1.5, paddingLeft: 17, paddingRight: 5 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 17, fontFamily: Fonts.sans, paddingVertical: 12 },
  filterBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minWidth: 46, minHeight: 46, paddingHorizontal: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, maxWidth: '100%', paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  tripPill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 22, borderWidth: 1 },
  tripPillText: { fontSize: 15, fontFamily: Fonts.sansBold, fontWeight: '700' },
  regionRow: { gap: 8, paddingVertical: 2 },
});

export default lazyTab(withRailShortcuts(withSimple('explore', StayOddsHomeScreen, SimpleExplore, (p) => (p.ask === '1' ? `${p.q}` : ''))), ExplorePlaceholder, 3500, 1800);
