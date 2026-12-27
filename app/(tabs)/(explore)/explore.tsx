import { fmtNum } from '../../../lib/format';
import { visitFullPage } from '../../../lib/simpleHome';
import { AwardLink } from '../../../components/AwardLink';
import { awardShortLabel } from '../../../lib/awards';
import { fuzzyMatch } from '../../../lib/fuzzy';
import { areaFor, inArea } from '../../../lib/placeAreas';
import { countryFilter } from '../../../lib/countrySearch';
import { pickRoadPhoto, ROAD_PHOTOS } from '../../../lib/roadPhotos';
import { Ionicons } from '../../../lib/SystemIcon';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from '../../../components/SafeImage';
import { ActivityIndicator, FlatList, Keyboard, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text, TextInput } from '../../../lib/TText';
import { useSafeAreaInsets } from '../../../lib/safeArea';
import { ExploreCardGallery } from '../../../components/ExploreCardGallery';
import { PressableBounce, Rise } from '../../../components/Motion';
import { HotelDetailContent } from '../../../components/HotelDetailContent';
import { HotelQuickActionsModal } from '../../../components/HotelQuickActionsModal';
import { lazyTab } from '../../../components/LazyTab';
import { FullPageBar, SimpleExplore, withSimple } from '../../../components/SimplePages';
import { DARK_CIRCLE, withRailShortcuts } from '../../../components/RailShortcuts';
import { ShortlistModal } from '../../../components/ShortlistModal';
import { SplitComparePane } from '../../../components/SplitComparePane';
import { RequestResortModal } from '../../../components/SupportModals';
import { StayOddsWordmark } from '../../../components/TabStack';
import { getHotelVideoUrl, openExternalUrl } from '../../../lib/api';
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
import { getBrandCategories, getMonthShortName, getPartnerPrograms, isBestInMonth } from '../../../lib/insights';
import { formatPersonalScore, useAdaptiveLayout, useAndroidBarSpace, useFoldablePosture } from '../../../lib/layout';
import { routes } from '../../../lib/nav';
import { computeStayOdds, getTripAdvisorUrl, isVisitedProperty } from '../../../lib/scoring';
import { shareTripShortlist } from '../../../lib/shareShortlist';
import { useStayOdds } from '../../../lib/store';
import { usePastTrips } from '../../../lib/usePastTrips';
import { useScreenStatusBar } from '../../../lib/useScreenStatusBar';
import { useCollections } from '../../../lib/collections';
import { resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { Colors, Fonts, useThemeColors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';
import { suggestSearches } from '../../../lib/searchSuggest';
import { SearchSuggestions } from '../../../components/SearchSuggestions';
import { AskStayOdds } from '../../../components/AskStayOdds';
import { useOnDeviceAI } from '../../../lib/onDeviceAI';
import { dkTone } from '../../../lib/appearance';
import { clearDatePrices, PRICE_LIMIT, priceable, priceHotels, priceSteps, setMaxPerNight, setPriceDates, shortMoney, underCap, useDatePrices, datesShort } from '../../../lib/datePrices';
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

type Scope = 'all' | 'visited' | 'world' | 'saved';
const IOS = process.env.EXPO_OS === 'ios';
const stripEmoji = (s: string) => s.replace(/^[^A-Za-z0-9']+\s*/, '');
const TRENDING_DESTINATIONS = ['Maldives', 'Kyoto', 'Amalfi', 'Bali', 'Bora Bora', 'Swiss Alps'];

export /**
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

/** What Explore shows while it is being built: its own dark panel and hotel cards in outline, never a blank page. */
function ExplorePlaceholder() {
  const { colors, isDark } = useThemeColors();
  const { hotels } = useStayOdds();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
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
  const card = isDark ? dkTone('#1F1B18') : '#FFFFFF';
  const line = isDark ? dkTone('#2B2521') : '#EFE5D8';
  const bar = 'rgba(255,255,255,0.12)';
  return (
    <View style={{ flex: 1, backgroundColor: colors.sand, paddingHorizontal: horizontalPadding, paddingTop: 12, gap: 14, overflow: 'hidden' }}>
      <View style={{ width: isSplitScreen ? '46%' : '100%', gap: 14 }}>
        <View style={{ backgroundColor: '#1D1916', borderRadius: 24, padding: 14, gap: 12 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: '#FF8C5A' }}>
            {hotels.length ? `EXPLORE ${fmtNum(hotels.length)} LUXURY STAYS` : 'EXPLORE'}
          </Text>
          <View style={{ height: 44, borderRadius: 16, backgroundColor: bar }} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[0, 1, 2, 3, 4].map((i) => <View key={i} style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: bar }} />)}
          </View>
        </View>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ borderRadius: 24, backgroundColor: card, borderWidth: 1, borderColor: line, overflow: 'hidden' }}>
            <View style={{ height: 180, backgroundColor: line }} />
            <View style={{ padding: 16, gap: 9 }}>
              <View style={{ height: 18, width: '68%', borderRadius: 6, backgroundColor: line }} />
              <View style={{ height: 12, width: '42%', borderRadius: 6, backgroundColor: line }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function StayOddsHomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  useScreenStatusBar(isDark ? 'light' : 'dark');
  const { isSplitScreen, isWideDesktop } = useAdaptiveLayout();
  const { isBook, foldGap, hinge, isUnfolded } = useFoldablePosture();
  const { width: winW } = useWindowDimensions();
  // where the split starts on screen (after the side menu), so the two columns can meet at the real fold
  const splitRootRef = useRef<React.ElementRef<typeof View>>(null);
  const [splitX, setSplitX] = useState(0);
  // the split's real width (onLayout), so both halves get fixed sizes instead of flex guesses (see splitLeftW below)
  const [splitW, setSplitW] = useState(0);
  // Android split: the hotel half starts level with the list's first card (under the wordmark), not up at the top
  // (Oliver 21 Dec: "it doesn't have the same shape at the top")
  const wordmarkRef = useRef<React.ElementRef<typeof View>>(null);
  const rightPaneRef = useRef<React.ElementRef<typeof View>>(null);
  const [listCardTop, setListCardTop] = useState(0);
  const [rightTop, setRightTop] = useState(0);
  const {
    hotels,
    visitedCount,
    worldCount,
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
  const collections = useCollections();

  const params = useLocalSearchParams<{ q?: string; ask?: string }>();
  const initialQ = typeof params.q === 'string' ? params.q : '';
  const [scope, setScope] = useState<Scope>('all');
  // "Filmed" in the story ring and "Verified by us" in the filters are the same choice (the hotels we filmed). It
  // shows in one place only, where it was picked: picking Verified by us lit up Filmed too (QA 12 Dec 2026)
  const [filmedBubble, setFilmedBubble] = useState(false);
  useEffect(() => {
    if (scope !== 'visited') setFilmedBubble(false);
  }, [scope]);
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
  // Ask StayOdds (on-device AI): a sentence in the search box becomes a ranked list of real StayOdds hotels
  const ai = useOnDeviceAI();
  const [askOpen, setAskOpen] = useState(false);
  const askable = ai.available && search.trim().split(/\s+/).length >= 3;
  // Siri "Ask StayOdds" (N70) opens stayodds://explore?q=…&ask=1
  useEffect(() => {
    if (params.ask === '1' && typeof params.q === 'string' && params.q.trim() && ai.available) setAskOpen(true);
  }, [params.ask, params.q, ai.available]);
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
  const foldedDuo = IOS && !isSplitScreen && (insets.left > 40 || insets.right > 40);
  const insetsKnown = insets.top > 0;
  const railFilters = IOS && insetsKnown && !foldedDuo;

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
    const set = new Set(scopedHotels.map((h) => h.region).filter(Boolean));
    const ordered = MACRO_ORDER.filter((r) => set.has(r));
    for (const r of set) {
      if (!ordered.includes(r)) ordered.push(r);
    }
    return ['All', ...ordered];
  }, [scopedHotels]);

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
    return (byWords.length || !q ? byWords : pass(true))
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
  const shownResults = useMemo(
    () => (dp.maxPerNight == null ? filtered : filtered.filter((h) => underCap(h.id, dp))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtered, dp.maxPerNight, dp.prices]
  );
  const searching = listSearch.trim().length > 0;
  const resultsPriceable = useMemo(() => filtered.filter(priceable), [filtered]);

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
    const t = setTimeout(() => {
      if (listSearch.trim() && filtered.length) {
        try {
          // iPhone: the list runs under the see-through navigation bar, so stop below it (the first result's name
          // was hidden under the bar after Return, QA 12 Dec 2026)
          listRef.current?.scrollToIndex({ index: 0, animated: false, viewPosition: 0, viewOffset: IOS ? insets.top + 58 : 8 });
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
    router.navigate({ pathname: '/map', params: { bounds: searchArea.bounds, area: searchArea.label, ...(pick ? { pick } : {}), t: String(Date.now()) } } as never);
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
        accessibilityLabel={t('Show {area} on the map').replace('{area}', searchArea.label)}
        onPress={openSearchOnMap}
        style={({ pressed }) => [styles.mapBtn, { backgroundColor: isDark ? '#F5F2EC' : '#1B1A17', opacity: pressed ? 0.85 : 1 }]}
      >
        <Ionicons name="map" size={18} color={isDark ? dkTone('#1B1A17') : '#FFFFFF'} />
        <Text style={[styles.mapBtnText, { color: isDark ? dkTone('#1B1A17') : '#FFFFFF' }]} numberOfLines={1}>
          {t('Map of {area}').replace('{area}', searchArea.label)}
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
  const listContentStyle = mapPill
    ? [styles.listContent, { paddingBottom: mapPillInline ? mapButtonBottom + 12 : mapButtonBottom + 48 + 18 }]
    : styles.listContent;

  // the detail beside the list shows the list's first hotel until one is picked here, and again whenever the search or
  // filters change: it opened on the store's default (TA'AKTANA) while The Sira topped the list (QA 12 Dec 2026, iPad)
  const [picked, setPicked] = useState(false);
  const listKey = `${listSearch}|${scope}|${region}|${feature}|${selectedMonth}|${activeCollectionId}`;
  useEffect(() => setPicked(false), [listKey]);
  const pick = (id: string) => {
    setPicked(true);
    setSelectedExploreHotelId(id);
  };
  const selectedHotel = useMemo(
    () =>
      (picked ? filtered.find((h) => h.id === selectedExploreHotelId) : undefined) ||
      filtered[0] ||
      hotels.find((h) => h.id === selectedExploreHotelId) ||
      hotels[0] ||
      null,
    [hotels, filtered, selectedExploreHotelId, picked]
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
        setCompareSecondId(h.id);
        setCompareMode('active');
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
  const renderResult = (p: { item: Hotel; index: number }) => (
    <Rise i={p.index} style={resultsStale ? { opacity: 0.35 } : undefined}>{renderCard(p)}</Rise>
  );
  const renderCard = ({ item: h, index }: { item: Hotel; index: number }) => {
    const o = computeStayOdds(h);
    const active = isSplitScreen && selectedHotel?.id === h.id;
    const isCompareSecond = isSplitScreen && compareMode === 'active' && compareSecondId === h.id;
    const topAward = o.officialAwards?.[0]?.label;
    const saved = isShortlisted(h.id);
    const isVerifiedTrack = o.scoreTrack === 'verified';
    const tripMonth = activeTripCollection?.targetMonth;
    const tripBestSeason = tripMonth ? isBestInMonth(h, tripMonth) : null;

    const sc = {
      bg: isDark ? dkTone('#1F1B18') : '#FFFFFF',
      border: isDark ? dkTone('#342B24') : '#E6D6C5',
      pill: isDark ? dkTone('#2B2521') : '#F6EFE6',
      ink: isDark ? '#F5F2EC' : '#1B1A17',
      sub: isDark ? '#C2B9AD' : '#4A443C',
      muted: isDark ? '#948B80' : '#6B6257',
      orange: '#E8501A',
      deep: isDark ? '#FF7A47' : '#C2410C',
    };

    const handleCardLongPress = () => {
      lightImpact();
      setQuickActionHotel(h);
    };

    return (
      <PressableBounce scaleTo={0.97} accessibilityRole="button"
        onPress={() => handleOpenHotel(h)}
        onLongPress={handleCardLongPress}
        delayLongPress={320}
        style={[
          styles.card,
          {
            backgroundColor: sc.bg,
            borderColor: sc.border,
            padding: 14,
            gap: 10,
          },
          active && { borderColor: isDark ? 'rgba(255,122,71,0.55)' : '#F2B89F', borderWidth: 1, backgroundColor: isDark ? dkTone('#2A201A') : '#FFF6F0' },
          isCompareSecond && { borderColor: colors.accent, borderWidth: 1 },
        ]}
      >
        {/* Top Score + Identity Row (ShareCardV2 SingleCard aesthetic) */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ alignItems: 'flex-start' }}>
            <Text
              style={{
                fontSize: Fonts.serif ? 46 : 40,
                fontWeight: '900',
                fontFamily: Fonts.serif,
                color: sc.orange,
                letterSpacing: Fonts.serif ? -1.2 : -1.8,
                lineHeight: Fonts.serif ? 48 : 42,
              }}
            >
              {o.greatStayOdds != null ? `${o.greatStayOdds}%` : topAward ? '★' : '—'}
            </Text>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '800',
                color: sc.deep,
                letterSpacing: 0.9,
                marginTop: 1,
              }}
            >
              {isVerifiedTrack ? 'VERIFIED' : o.greatStayOdds == null && topAward ? 'AWARD-WINNING' : 'STAYODDS'}
            </Text>
          </View>

          <View style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
            <Text
              style={{
                // long names a little smaller over up to three lines, not "Resort & S…" (QA 12 Dec 2026)
                fontSize: (h.name.length > 38 ? 16 : 17.5) + (Fonts.serif ? 1.5 : 0),
                fontWeight: '800',
                fontFamily: Fonts.serif,
                color: sc.ink,
                lineHeight: (h.name.length > 38 ? 19.5 : 21) + (Fonts.serif ? 1.5 : 0),
                letterSpacing: Fonts.serif ? -0.1 : -0.3,
              }}
              // five lines in the narrow list column of an unfolded phone: "Collection Res…" was cut there (Oliver 24 Dec)
              numberOfLines={5}
            >
              {h.name}
            </Text>
            <Text
              style={{
                fontSize: 12.5,
                color: sc.sub,
                marginTop: 2,
              }}
              numberOfLines={4}
            >
              {[h.location, h.country].filter(Boolean).join(", ")}
              {h.brand ? ` · ${h.brand}` : ''}
            </Text>
            {h.id in dp.prices && dp.dates ? (
              dp.prices[h.id] ? (
                <Text style={{ fontSize: 13, color: sc.ink, marginTop: 4, fontWeight: '600' }} numberOfLines={1}>
                  <Text style={{ fontWeight: '900', color: sc.deep }}>{shortMoney(dp.prices[h.id]!.perNight, dp.currency)}</Text>
                  {` ${t('a night')} · ${t('{0} total', { 0: shortMoney(dp.prices[h.id]!.total, dp.currency) })}`}
                </Text>
              ) : (
                <Text style={{ fontSize: 12.5, color: sc.muted, marginTop: 4, fontWeight: '600' }}>
                  {t('No rooms {0}', { 0: `${shortDate(dp.dates.checkin)} – ${shortDate(dp.dates.checkout)}` })}
                </Text>
              )
            ) : null}
          </View>

          <Pressable hitSlop={10} accessibilityRole="button"
            onPress={(e) => {
              e.stopPropagation?.();
              handleHeartPress(h);
            }}
            accessibilityLabel={t(saved ? 'Manage trip shortlists' : 'Save to shortlist')}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: saved ? (isDark ? dkTone('#3B1D24') : '#FFF1F2') : sc.pill,
              borderWidth: 1,
              borderColor: saved ? '#F43F5E' : sc.border,
            }}
          >
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={18}
              color={saved ? '#E11D48' : sc.sub}
            />
          </Pressable>
        </View>

        {/* Pure-White ShareCardV2 Fact Pills */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <View
            style={{
              backgroundColor: isVerifiedTrack ? sc.orange : sc.pill,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '800',
                color: isVerifiedTrack ? '#FFFFFF' : sc.ink,
              }}
            >
              #{index + 1} · {o.scoreTrackLabel}
            </Text>
          </View>

          {topAward && !tripMonth && !isCompareSecond ? (
            <AwardLink award={o.officialAwards?.[0]} style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: sc.deep }} numberOfLines={1}>
                {o.officialAwards?.[0] ? awardShortLabel(o.officialAwards[0]) : topAward}
              </Text>
            </AwardLink>
          ) : null}

          {tripMonth ? (
            <View
              style={{
                backgroundColor: tripBestSeason ? '#059669' : '#B45309',
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>
                {tripBestSeason
                  ? `Best Season ✓ ${getMonthShortName(tripMonth)}`
                  : `Off-Peak ⚠ ${getMonthShortName(tripMonth)}`}
              </Text>
            </View>
          ) : null}

          {isCompareSecond ? (
            <View
              style={{
                backgroundColor: colors.accent,
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' }}>VS B</Text>
            </View>
          ) : null}

        </View>

        {/* One quiet line of facts instead of a row of pills (Oliver 21 Dec) */}
        <Text style={{ fontSize: 12.5, color: sc.sub, lineHeight: 17 }} numberOfLines={2}>
          {o.verifiedGuest ? (
            <Text>
              <Text style={{ fontWeight: '800', color: sc.ink }}>
                {o.verifiedGuest.rating.toFixed(1)}/{o.verifiedGuest.scale}
              </Text>{' '}
              guests{o.verifiedGuest.reviewCount ? ` (${fmtNum(o.verifiedGuest.reviewCount)})` : ''}
              {'  ·  '}
            </Text>
          ) : null}
          {o.firstHand ? (
            <Text>
              <Text style={{ fontWeight: '800', color: sc.ink }}>
                {o.personalScoreLabel ? o.personalScoreLabel.replace(/ /g, '') : `${formatPersonalScore(h.overall)}/5`}
              </Text>{' '}
              our stay{'  ·  '}
            </Text>
          ) : null}
          <Text
            accessibilityRole="link"
            suppressHighlighting
            onPress={() => openExternalUrl(getTripAdvisorUrl(h))}
            style={{ fontWeight: '700', color: sc.muted, textDecorationLine: 'underline' }}
          >
            TripAdvisor
          </Text>
        </Text>

        {/* Clean Unobstructed Rounded Photo Gallery */}
        <View
          style={{
            borderRadius: 18,
            overflow: 'hidden',
            backgroundColor: isDark ? dkTone('#2A2420') : '#F6C9AD',
            position: 'relative',
          }}
        >
          <ExploreCardGallery
            thumbnail={h.thumbnail}
            gallery={h.gallery}
            height={204}
            dotsBottom={10}
            onPress={() => handleOpenHotel(h)}
            onLongPress={handleCardLongPress}
          />

          {h.videoId ? (
            <Pressable
              style={{
                position: 'absolute',
                top: 10,
                left: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: '#E62117',
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 6,
                zIndex: 5,
              }}
              onPress={(e) => {
                e.stopPropagation?.();
                lightImpact();
                const url = getHotelVideoUrl(h);
                if (url) openExternalUrl(url);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Watch our video of ${h.name}`}
            >
              <Ionicons name="play" size={12} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Watch review</Text>
            </Pressable>
          ) : null}
        </View>
      </PressableBounce>
    );
  };

  const scopeLabels: Record<Scope, string> = {
    all: `All (${hotels.length})`,
    visited: `Verified by us (${visitedCount})`,
    world: `Global directory (${worldCount})`,
    saved: `Shortlist (${savedCount})`,
  };
  const activeFilterLabels = [
    scope !== 'all' && !(scope === 'visited' && filmedBubble) ? scopeLabels[scope].replace(/ \(\d+\)$/, '') : '',
    feature !== 'all' ? stripEmoji(FEATURE_FILTERS.find((f) => f.id === feature)?.label || '') : '',
    selectedMonth ? `Best in ${getMonthShortName(selectedMonth)}` : '',
  ].filter(Boolean);
  const clearFilters = () => {
    setScope('all');
    setActiveCollectionId('all');
    setFeature('all');
    setSelectedMonth(0);
  };

  // the round glass Filters button drew a dark icon on grey glass at night (QA 12 Dec 2026): white in Dark, like the
  // shortcuts button on the left; orange while a filter is on
  const filterTint = activeFilterLabels.length ? '#E8501A' : isDark ? '#FFFFFF' : '#1B1A17';
  const iosToolbar = railFilters ? (
    <Stack.Toolbar placement="right" tintColor={filterTint}>
      <Stack.Toolbar.Menu
        icon={
          isDark
            ? 'line.3.horizontal.decrease'
            : activeFilterLabels.length
              ? 'line.3.horizontal.decrease.circle.fill'
              : 'line.3.horizontal.decrease.circle'
        }
        {...(isDark
          ? // the dark circle with a white icon (orange while filters are on), not a pale grey one (QA 12 Dec 2026)
            ({ variant: 'prominent', tintColor: activeFilterLabels.length ? '#E8501A' : DARK_CIRCLE } as const)
          : { tintColor: filterTint })}
        accessibilityLabel={t('Filters')}
      >
        <Stack.Toolbar.Menu title="Show" inline>
          {(['all', 'visited', 'world', 'saved'] as const).map((val) => (
            <Stack.Toolbar.MenuAction
              key={val}
              isOn={scope === val}
              onPress={() => {
                setScope(val);
                setFilmedBubble(false);
                setRegion('All');
              }}
            >
              {scopeLabels[val]}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu title="Awards and data" icon="trophy">
          {FEATURE_FILTERS.map((f) => (
            <Stack.Toolbar.MenuAction key={f.id} isOn={feature === f.id} onPress={() => setFeature(f.id)}>
              {stripEmoji(f.label)}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu title="Best month to go" icon="calendar">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
            <Stack.Toolbar.MenuAction key={m} isOn={selectedMonth === m} onPress={() => setSelectedMonth(m)}>
              {m === 0 ? 'Any month' : getMonthShortName(m)}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu title="More" inline>
          <Stack.Toolbar.MenuAction icon="briefcase" onPress={() => setShortlistTarget({ id: null })}>
            Trip Shortlists
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="trophy" onPress={() => router.push('/awards')}>
            {t('Award lists')}
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="plus.circle" onPress={() => setRequestOpen(true)}>
            Request a resort
          </Stack.Toolbar.MenuAction>
          {activeFilterLabels.length ? (
            <Stack.Toolbar.MenuAction icon="xmark.circle" onPress={clearFilters}>
              Clear filters
            </Stack.Toolbar.MenuAction>
          ) : null}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  ) : null;

  const listHeader = (
    <View style={[styles.navyHeaderPanel, { backgroundColor: colors.sand }]}>
      <FullPageBar page="explore" style={{ marginBottom: 10 }} />
      {!IOS && isSplitScreen ? (
        <View
          ref={wordmarkRef}
          style={{ marginTop: 6, marginBottom: 8 }}
          onLayout={() => wordmarkRef.current?.measureInWindow((_x, y, _w, h) => setListCardTop(Math.round(y + h + 8)))}
        >
          <StayOddsWordmark />
        </View>
      ) : null}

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
              : `Comparing ${selectedHotel.name} — tap another hotel to swap`}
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
            <Text style={[styles.compareCancelText, { color: colors.inkPrimary }]}>Done</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Unified Dark Espresso Passport Cockpit + Visual Storyline (Option A + Photo Story Bubbles) */}
      <View
        style={{
          backgroundColor: '#1D1916',
          borderRadius: 24,
          padding: 14,
          gap: 11,
          shadowColor: '#1B1A17',
          shadowOpacity: 0.16,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        {/* Top Row: Kicker + Compact Scope Pills */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: '800',
              letterSpacing: 1.2,
              color: '#FF8C5A',
              textTransform: 'uppercase',
            }}
          >
            EXPLORE {fmtNum(hotels.length)} LUXURY STAYS
          </Text>
          {railFilters ? null : (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(
                [
                  ['all', t('All')],
                  ['visited', `▶ ${visitedCount}`],
                  ['saved', `♥ ${savedCount}`],
                ] as const
              ).map(([val, lbl]) => {
                const on = scope === val;
                return (
                  <Pressable accessibilityRole="button"
                    key={val}
                    onPress={() => {
                      lightImpact();
                      setScope(val);
                      setFilmedBubble(false);
                      setRegion('All');
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: on ? '#E8501A' : 'rgba(255,255,255,0.12)',
                      borderWidth: 1,
                      borderColor: on ? '#E8501A' : 'rgba(255,255,255,0.16)',
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
                      {lbl}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Crisp Pure-White Search Bar with Inline Filters Pill */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: '#FFFFFF',
            borderRadius: 16,
            paddingLeft: 13,
            paddingRight: 7,
            paddingVertical: 6,
          }}
        >
          <Ionicons name="search" size={16} color={searchFocused ? '#E8501A' : '#6B6257'} />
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
            placeholderTextColor="#8B8176"
            style={[styles.searchInput, { color: '#1B1A17', paddingVertical: 4 }]}
            returnKeyType="search"
          />
          {search ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')}
              onPress={() => {
                lightImpact();
                setSearch('');
                searchInputRef.current?.clear();
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={17} color="#6B6257" />
            </Pressable>
          ) : null}
          {railFilters ? null : (
            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                setFiltersOpen((o) => !o);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 11,
                backgroundColor: filtersOpen || activeFilterLabels.length > 0 ? '#E8501A' : '#FFEFE4',
              }}
            >
              <Ionicons
                name="options-outline"
                size={14}
                color={filtersOpen || activeFilterLabels.length > 0 ? '#FFFFFF' : '#C2410C'}
              />
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '800',
                  color: filtersOpen || activeFilterLabels.length > 0 ? '#FFFFFF' : '#C2410C',
                }}
              >
                {t('Filters')}
                {activeFilterLabels.length ? ` (${activeFilterLabels.length})` : ''}
              </Text>
            </Pressable>
          )}
        </View>

        {/* Visual Storyline — Instagram / Facebook Story-style Circular Photo Bubbles (Zero Icons/Emoji) */}
        {(() => {
          const pickRegionThumb = (regionMatch: string) =>
            hotels.find((h) => h.region === regionMatch && h.thumbnail && /^https?:\/\//i.test(h.thumbnail))?.thumbnail;
          const pickAwardThumb = () =>
            hotels.find((h) => (h.officialAwards?.length ?? 0) > 0 && h.thumbnail && /^https?:\/\//i.test(h.thumbnail))?.thumbnail;
          const pickTopThumb = (nth = 0) =>
            hotels.filter((h) => h.visitedByUs && h.thumbnail && /^https?:\/\//i.test(h.thumbnail))[nth]?.thumbnail;

          type StoryBubble = {
            key: string;
            label: string;
            localSrc?: number;
            uri?: string;
            active: boolean;
            ringHot?: boolean;
            showPlay?: boolean;
            onPress: () => void;
          };

          const storyBubbles: StoryBubble[] = [
            {
              key: 'story-all',
              label: t('All'),
              localSrc: require('../../../assets/images/hero/thumb-seychelles.jpg'),
              active: scope === 'all' && region === 'All',
              onPress: () => {
                lightImpact();
                setScope('all');
                setRegion('All');
              },
            },
            {
              key: 'story-filmed',
              label: t('Filmed'),
              // one of the hotels we filmed (it shared the Maldives bubble's photo before, QA 12 Dec 2026)
              uri: pickTopThumb(),
              localSrc: require('../../../assets/images/hero/thumb-maldives.jpg'),
              active: scope === 'visited' && filmedBubble,
              // no standing orange ring: it's a filter like Maldives or Asia, and the hot ring read as still chosen
              // after clearing (QA 12 Dec 2026). The play badge marks it out.
              showPlay: true,
              onPress: () => {
                lightImpact();
                setScope('visited');
                setFilmedBubble(true);
                setRegion('All');
              },
            },
            {
              key: 'story-maldives',
              label: 'Maldives',
              localSrc: require('../../../assets/images/hero/thumb-maldives.jpg'),
              active: region === 'Maldives & Indian Ocean',
              onPress: () => {
                lightImpact();
                setScope('all');
                setRegion('Maldives & Indian Ocean');
              },
            },
            {
              key: 'story-asia',
              label: t('Asia'),
              localSrc: require('../../../assets/images/hero/thumb-bali.jpg'),
              active: region === 'Asia',
              onPress: () => {
                lightImpact();
                setScope('all');
                setRegion('Asia');
              },
            },
            {
              key: 'story-europe',
              label: t('Europe'),
              uri: pickRegionThumb('Europe'),
              localSrc: require('../../../assets/images/hero/thumb-bora-bora.jpg'),
              active: region === 'Europe',
              onPress: () => {
                lightImpact();
                setScope('all');
                setRegion('Europe');
              },
            },
            {
              key: 'story-awards',
              label: t('Awards'),
              uri: pickAwardThumb(),
              localSrc: require('../../../assets/images/hero/thumb-seychelles.jpg'),
              active: false,
              ringHot: true,
              onPress: () => {
                lightImpact();
                router.push('/awards');
              },
            },
            {
              // "Where is cheap in February?": places against their own usual price
              key: 'story-cheap',
              label: t('Cheap months'),
              uri: pickTopThumb(2),
              localSrc: require('../../../assets/images/hero/thumb-bali.jpg'),
              active: false,
              ringHot: true,
              onPress: () => {
                lightImpact();
                router.push('/where-cheap' as never);
              },
            },
            {
              key: 'story-insights',
              label: t('Insights'),
              uri: pickTopThumb(1),
              localSrc: require('../../../assets/images/hero/thumb-bali.jpg'),
              active: false,
              ringHot: true,
              onPress: () => {
                lightImpact();
                router.push(routes.insights() as never);
              },
            },
            {
              key: 'story-holidays',
              label: t('Holidays'),
              localSrc: require('../../../assets/images/hero/thumb-bora-bora.jpg'),
              active: false,
              onPress: () => {
                lightImpact();
                router.push(routes.holidays() as never);
              },
            },
            {
              // Road trip hotels: the best StayOdds hotels for every night of a drive
              key: 'story-road-trip',
              label: t('Road trip'),
              // a famous road (Route 66, Trollstigen...), the one in the searched country when we have it
              localSrc: pickRoadPhoto(countryFilter(search, hotels).country).thumb,
              active: false,
              ringHot: true,
              onPress: () => {
                lightImpact();
                router.push('/road-trip' as never);
              },
            },
          ];

          // Collections (overwater villas, safari lodges, ski...) right after Awards, each with its top hotel's photo
          {
            const at = storyBubbles.findIndex((b) => b.key === 'story-awards') + 1;
            const byIdC = new Map(hotels.map((h) => [h.id, h]));
            const colBubbles: StoryBubble[] = collections.map((c) => {
              const top = c.ids.map((id) => byIdC.get(id)).find((h) => h && (h.thumbnail || resolveHotelPhotoSource(h.id)));
              const src = top ? resolveHotelPhotoSource(top.id, top.thumbnail) : undefined;
              return {
                key: `story-col-${c.slug}`,
                label: c.short,
                localSrc: typeof src === 'number' ? src : undefined,
                uri: src && typeof src === 'object' && 'uri' in src ? (src as { uri?: string }).uri : undefined,
                active: false,
                ringHot: true,
                onPress: () => {
                  lightImpact();
                  router.push({ pathname: '/collections', params: { c: c.slug } } as never);
                },
              };
            });
            storyBubbles.splice(at, 0, ...colBubbles);
          }

          const covered = new Set(['All', 'Maldives & Indian Ocean', 'Asia', 'Europe']);
          for (const r of regions) {
            if (covered.has(r)) continue;
            storyBubbles.push({
              key: `story-reg-${r}`,
              label: t(r).split('&')[0].trim(),
              uri: pickRegionThumb(r),
              localSrc: require('../../../assets/images/hero/thumb-seychelles.jpg'),
              active: region === r,
              onPress: () => {
                lightImpact();
                setScope('all');
                setRegion(r);
              },
            });
          }

          // Never the same photo twice in the ring (QA 12 Dec 2026: Filmed and Maldives, Road trip and Americas shared
          // one). Each bubble keeps its own photo when it's free, else takes the next unused photo from its own pool
          // (another hotel in that region or collection, another famous road, another of our bundled beach photos).
          {
            const httpThumbs = (pred: (h: (typeof hotels)[number]) => boolean) =>
              hotels.filter((h) => pred(h) && h.thumbnail && /^https?:\/\//i.test(h.thumbnail)).slice(0, 40).map((h) => h.thumbnail as string);
            const heroThumbs: number[] = [
              require('../../../assets/images/hero/thumb-seychelles.jpg'),
              require('../../../assets/images/hero/thumb-bora-bora.jpg'),
              require('../../../assets/images/hero/thumb-bali.jpg'),
              require('../../../assets/images/hero/thumb-maldives.jpg'),
            ];
            const byIdD = new Map(hotels.map((h) => [h.id, h]));
            const poolFor = (b: StoryBubble): (string | number)[] => {
              if (b.key === 'story-filmed' || b.key === 'story-insights') return httpThumbs((h) => !!h.visitedByUs);
              if (b.key === 'story-awards') return httpThumbs((h) => (h.officialAwards?.length ?? 0) > 0);
              if (b.key === 'story-maldives') return httpThumbs((h) => h.region === 'Maldives & Indian Ocean');
              if (b.key === 'story-asia') return httpThumbs((h) => h.region === 'Asia');
              if (b.key === 'story-europe') return httpThumbs((h) => h.region === 'Europe');
              if (b.key === 'story-road-trip') return ROAD_PHOTOS.map((r) => r.thumb);
              if (b.key.startsWith('story-reg-')) {
                const r = b.key.slice('story-reg-'.length);
                return httpThumbs((h) => h.region === r);
              }
              if (b.key.startsWith('story-col-')) {
                const c = collections.find((x) => `story-col-${x.slug}` === b.key);
                return (c?.ids || [])
                  .map((id) => byIdD.get(id))
                  .map((h) => (h ? resolveHotelPhotoSource(h.id, h.thumbnail) : undefined))
                  .map((src) => (typeof src === 'number' ? src : src && typeof src === 'object' && 'uri' in src ? (src as { uri?: string }).uri : undefined))
                  .filter((x): x is string | number => x != null);
              }
              return [];
            };
            const keyOf = (x: string | number) => (typeof x === 'number' ? `n${x}` : `u${x}`);
            const used = new Set<string>();
            for (const b of storyBubbles) {
              const own = b.uri ?? b.localSrc;
              if (own != null && !used.has(keyOf(own))) {
                used.add(keyOf(own));
                continue;
              }
              const alt = [...poolFor(b), ...heroThumbs].find((x) => !used.has(keyOf(x)));
              if (alt == null) continue;
              used.add(keyOf(alt));
              if (typeof alt === 'number') {
                b.uri = undefined;
                b.localSrc = alt;
              } else {
                b.uri = alt;
              }
            }
          }

          return (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingTop: 2, paddingBottom: 2, paddingRight: 6, alignItems: 'flex-start' }}
            >
              {storyBubbles.map((b) => {
                const imgSource = b.uri ? { uri: b.uri } : b.localSrc!;
                const ringColor = b.active
                  ? '#E8501A'
                  : b.ringHot
                  ? '#FF7A45'
                  : 'rgba(255,255,255,0.28)';
                return (
                  <Pressable accessibilityRole="button"
                    key={b.key}
                    onPress={b.onPress}
                    style={{ alignItems: 'center', width: 70 }}
                  >
                    <View
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 29,
                        padding: 2.5,
                        borderWidth: b.active ? 2.5 : 2,
                        borderColor: ringColor,
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                      }}
                    >
                      <Image
                        source={imgSource}
                        style={{
                          width: 49,
                          height: 49,
                          borderRadius: 24.5,
                          backgroundColor: '#2E2823',
                        }}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                      {b.showPlay ? (
                        <View
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            right: 0,
                            width: 19,
                            height: 19,
                            borderRadius: 9.5,
                            backgroundColor: '#DC2626',
                            borderWidth: 2,
                            borderColor: '#1D1916',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="play" size={9} color="#FFFFFF" style={{ marginLeft: 1 }} />
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={{
                        marginTop: 5,
                        fontSize: 11,
                        lineHeight: 13,
                        fontWeight: b.active ? '800' : '600',
                        color: b.active ? '#FF8C5A' : 'rgba(255,255,255,0.88)',
                        textAlign: 'center',
                      }}
                      // two lines for "Overwater villas", "Safari lodges" (they were cut to "Overwate…", QA 12 Dec 2026)
                      numberOfLines={2}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      // the bubble is a fixed width: large text sizes split "Maldives" mid-word (17 Dec 2026)
                      maxFontSizeMultiplier={1.25}
                    >
                      {b.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          );
        })()}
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
            <Text style={[styles.chipRowLabel, { color: colors.inkMuted }]}>{t('Recent searches')}</Text>
          ) : null}
          {recentSearches.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.regionRow}>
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
                  <Ionicons name="time-outline" size={12} color={colors.inkMuted} />
                  <Text style={[styles.tripPillText, { color: colors.inkPrimary }]}>{term}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={clearRecentSearches} style={{ justifyContent: 'center', paddingHorizontal: 6 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.inkMuted }}>Clear</Text>
              </Pressable>
            </ScrollView>
          ) : null}
          <Text style={[styles.chipRowLabel, { color: colors.inkMuted }]}>{t('Popular')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.regionRow}>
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
                <Ionicons name="flame-outline" size={12} color={colors.accent} />
                <Text style={[styles.tripPillText, { color: colors.accent }]}>{dest}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Named Trip Shortlists row when viewing Saved */}
      {scope === 'saved' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.regionRow}>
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
              size={12}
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
                    backgroundColor: on ? colors.accent : colors.bgWhite,
                    borderColor: on ? colors.accent : colors.border,
                  },
                ]}
              >
                <Ionicons name="briefcase-outline" size={12} color={on ? '#FFFFFF' : colors.accent} />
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
                size={13}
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
            <Ionicons name="briefcase-outline" size={13} color="#FFFFFF" />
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
            <Ionicons name="add" size={14} color={colors.accent} />
            <Text style={[styles.tripPillText, { color: colors.accent }]}>New Trip</Text>
          </Pressable>
        </ScrollView>
      ) : null}

      {railFilters && activeFilterLabels.length ? (
        <View style={[styles.activeFilters, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}>
          <Ionicons name="funnel" size={12} color={colors.inkSecondary} />
          <Text style={[styles.activeFiltersText, { color: colors.inkSecondary }]} numberOfLines={1}>
            {activeFilterLabels.join(' · ')}
          </Text>
          <Pressable accessibilityRole="button" onPress={clearFilters} hitSlop={8}>
            <Text style={[styles.activeFiltersClear, { color: colors.uncharted }]}>{t('Clear')}</Text>
          </Pressable>
        </View>
      ) : null}

      {!railFilters && filtersOpen ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.regionRow, { paddingTop: 2 }]}
          >
            {FEATURE_FILTERS.map((f) => {
              const isActive = feature === f.id;
              return (
                <Pressable accessibilityRole="button"
                  key={f.id}
                  onPress={() => {
                    lightImpact();
                    setFeature(f.id);
                  }}
                  style={[
                    styles.regionPill,
                    {
                      borderColor: isActive ? '#38BDF8' : colors.border,
                      backgroundColor: isActive
                        ? isDark
                          ? 'rgba(56, 189, 248, 0.25)'
                          : 'rgba(56, 189, 248, 0.18)'
                        : colors.bgWhite,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.regionText,
                      {
                        color: isActive ? (isDark ? '#7DD3FC' : '#075985') : colors.inkSecondary,
                        fontSize: 11.5,
                      },
                    ]}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.regionRow, { paddingTop: 2 }]}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
              const isActive = selectedMonth === m;
              const label = m === 0 ? '☀ Any Month' : getMonthShortName(m);
              return (
                <Pressable accessibilityRole="button"
                  key={m}
                  onPress={() => {
                    lightImpact();
                    setSelectedMonth(m);
                  }}
                  style={[
                    styles.regionPill,
                    {
                      borderColor: isActive ? '#FBBF24' : colors.border,
                      backgroundColor: isActive
                        ? isDark
                          ? 'rgba(251, 191, 36, 0.25)'
                          : 'rgba(251, 191, 36, 0.22)'
                        : colors.bgWhite,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.regionText,
                      {
                        color: isActive ? (isDark ? '#FDE68A' : '#92400E') : colors.inkSecondary,
                        fontSize: 11,
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}
      {searching && resultsPriceable.length ? (() => {
        const dl = datesShort(dp.dates);
        const unpriced = resultsPriceable.filter((h) => !(h.id in dp.prices)).length;
        const priced = resultsPriceable.filter((h) => h.id in dp.prices);
        const steps = priceSteps(dp);
        const chip = (label: string, onPress: () => void, icon: React.ComponentProps<typeof Ionicons>['name'], strong = false, a11y?: string) => (
          <Pressable
            key={a11y ?? label}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={a11y ?? label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 999,
              backgroundColor: strong ? '#1B1A17' : isDark ? dkTone('#2B2521') : '#FFFFFF',
              borderWidth: 1,
              borderColor: strong ? '#1B1A17' : isDark ? dkTone('#342B24') : '#F2D7C3',
            }}
          >
            <Ionicons name={icon} size={14} color={strong ? '#FFFFFF' : '#E8501A'} />
            {label ? <Text style={{ fontSize: 13, fontWeight: '800', color: strong ? '#FFFFFF' : colors.inkPrimary }}>{label}</Text> : null}
          </Pressable>
        );
        return (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {dp.loading
              ? chip(t('Checking prices…'), () => undefined, 'hourglass-outline')
              : !priced.length
                ? dp.dates
                  ? [
                      chip(t('Prices for {0}', { 0: dl }), () => priceHotels(resultsPriceable), 'pricetag', true),
                      chip(t('Dates'), () => setPricePickerOpen(true), 'calendar-outline', false, t('Change dates')),
                    ]
                  : chip(t('Prices for your dates'), () => setPricePickerOpen(true), 'pricetag', true)
                : [
                    chip(t('{0} · {1} of {2} free', { 0: dl, 1: priced.filter((h) => dp.prices[h.id]).length, 2: priced.length }), () => setPricePickerOpen(true), 'calendar-outline', false, t('Change dates')),
                    steps.length
                      ? chip(
                          dp.maxPerNight == null ? t('Any price') : t('Under {0}', { 0: shortMoney(dp.maxPerNight, dp.currency) }),
                          () => {
                            const order: (number | null)[] = [null, ...steps];
                            setMaxPerNight(order[(order.indexOf(dp.maxPerNight) + 1) % order.length]);
                          },
                          'funnel-outline',
                          dp.maxPerNight != null,
                          t('Price a night, tap to change')
                        )
                      : null,
                    unpriced > 0 ? chip(t('Price {0} more', { 0: Math.min(unpriced, PRICE_LIMIT) }), () => priceHotels(resultsPriceable), 'refresh') : null,
                    chip('', clearDatePrices, 'close', false, t('Hide prices')),
                  ]}
            {dp.busy ? <Text style={{ width: '100%', fontSize: 12.5, color: colors.inkSecondary }}>{t('Live prices are busy right now. Try again later.')}</Text> : null}
            <DateRangePicker
              visible={pricePickerOpen}
              checkin={dp.dates?.checkin}
              checkout={dp.dates?.checkout}
              onClose={() => setPricePickerOpen(false)}
              onDone={(ci, co) => {
                setPricePickerOpen(false);
                const d = { checkin: ci, checkout: co, adults: dp.dates?.adults ?? 2 };
                setPriceDates(d);
                priceHotels(resultsPriceable, d);
              }}
            />
          </View>
        );
      })() : null}
    </View>
  );

  const emptyList = (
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
        onOpenFull={(h) => handleOpenHotel(h)}
        onCompare={(h) => {
          pushToCompare(h.id);
          visitFullPage('compare');
          router.push('/compare');
        }}
        onSaveToTrip={(h) => handleHeartPress(h)}
      />
    </>
  );

  if (isSplitScreen) {
    const showSplitCompare =
      compareMode === 'active' && selectedHotel && compareSecondHotel && selectedHotel.id !== compareSecondHotel.id;
    const creaseWidth = isBook ? foldGap : foldGap > 0 ? foldGap : 0;
    // Oliver 21 Dec (open Pixel Fold, again after 17 Dec): opening and closing the phone left one half as a narrow bar.
    // Flex sizes are worked out from the content, and a pane whose content was laid out for the folded screen kept it.
    // Both halves now get fixed widths from the split's measured width, the same every time the screen settles.
    const halfW = splitW > 0 && (isBook || !isWideDesktop) ? Math.floor((splitW - creaseWidth) / 2) : 0;
    // Oliver 21 Dec (real Pixel Fold, marked-up screenshot): halving the space after the side menu put the split well to
    // the right of the fold, so the list ran over the hinge and the hotel column was narrower. On a foldable the hinge
    // sits in the middle of the window, so the list ends just before it and the hotel column starts just after it.
    const onFold = Boolean(hinge) && isUnfolded && splitW > 0;
    const leftW = onFold ? Math.max(300, Math.floor(winW / 2 - splitX - creaseWidth / 2)) : halfW;
    const rightW = onFold ? Math.max(300, splitW - leftW - creaseWidth) : halfW;

    return (
      <View
        ref={splitRootRef}
        style={[styles.splitRoot, { backgroundColor: colors.sand }]}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          setSplitW((v) => (Math.abs(v - w) < 2 ? v : w));
          splitRootRef.current?.measureInWindow((x) => setSplitX((v) => (Math.abs(v - x) < 2 ? v : Math.round(x))));
        }}
      >
        {iosToolbar}
        <View
          style={[
            styles.splitLeft,
            { borderRightColor: colors.border },
            isBook ? styles.splitPaneEqual : !isWideDesktop && styles.splitLeftHalf,
            creaseWidth > 0 && { borderRightWidth: 0 },
            leftW > 0 && { width: leftW, minWidth: leftW, maxWidth: leftW, flexGrow: 0, flexShrink: 0, flexBasis: leftW },
          ]}
        >
          <FlatList
            ref={listRef}
            data={shownResults}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            onScrollToIndexFailed={(info) => listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })}
            keyExtractor={(item) => item.id}
            renderItem={renderResult}
            extraData={[resultsStale, dp]}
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
          {/* over the list it maps, not the middle of the screen where it covered the hotel's Ask box (QA 12 Dec 2026, iPad) */}
          {searchMapButton}
        </View>

        {/* Clear crease band on unfolded foldables / iPhone Duo book pose */}
        {creaseWidth > 0 ? (
          <View
            style={{
              width: creaseWidth,
              backgroundColor: colors.sand,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: colors.borderSoft,
            }}
          />
        ) : null}

        {/* the hotel half gets the list's margins (Oliver 21 Dec: the halves were the same width but the hotel ran to the
            screen edge while the list had margins, so it still looked squashed and uneven) */}
        <View
          ref={rightPaneRef}
          onLayout={() => rightPaneRef.current?.measureInWindow((_x, y) => setRightTop(Math.round(y)))}
          style={[styles.splitRight, { paddingLeft: onFold ? 6 : 14, paddingRight: 14, paddingTop: !IOS && listCardTop > rightTop ? listCardTop - rightTop : 12 }, rightW > 0 && { width: rightW, minWidth: rightW, maxWidth: rightW, flexGrow: 0, flexShrink: 0, flexBasis: rightW }]}>
          {activeBrandInsights ? (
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
                  <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.7, color: '#E8501A' }}>
                    BRAND INSIGHTS · {activeBrandInsights.count} {activeBrandInsights.count === 1 ? 'PROPERTY' : 'PROPERTIES'}
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }} numberOfLines={1}>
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
                  <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' }}>Brand Report →</Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.inkMuted }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>STAYODDS</Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: '#E8501A' }}>
                    {activeBrandInsights.avgOdds != null ? `${activeBrandInsights.avgOdds}%` : '—'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.inkMuted }}>GUESTS</Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }}>
                    {activeBrandInsights.avgGuest != null ? `${activeBrandInsights.avgGuest}%` : '—'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.inkMuted }}>CRITICS</Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }}>
                    {activeBrandInsights.avgCritic != null ? `${activeBrandInsights.avgCritic}%` : '—'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: isDark ? dkTone('#1A1613') : '#FFFFFF', borderRadius: 12, padding: 8 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.inkMuted }}>AWARDS</Text>
                  <Text style={{ fontSize: 16, fontWeight: '900', color: isDark ? '#F5F2EC' : '#1B1A17' }}>
                    {activeBrandInsights.awardTotal}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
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
    <View style={[styles.screen, { backgroundColor: colors.sand }]}>
      {iosToolbar}
      <FlatList
        ref={listRef}
        data={shownResults}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        onScrollToIndexFailed={(info) => listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false })}
        keyExtractor={(item) => item.id}
        renderItem={renderResult}
        extraData={[resultsStale, dp]}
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
  chipRowLabel: { fontSize: 12, fontFamily: Fonts.sansSemi, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginLeft: 4, marginTop: 2 },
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
    fontSize: 12.5,
    fontFamily: Fonts.sansBold,
    fontWeight: '700',
    lineHeight: 17,
  },
  compareCancelPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  compareCancelText: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700' },

  listContent: { paddingBottom: 34, gap: 14 },
  quickLinks: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  activeFilters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  activeFiltersText: { flex: 1, fontSize: 12.5, fontFamily: Fonts.sansSemi, fontWeight: '600' },
  activeFiltersClear: { fontSize: 12.5, fontFamily: Fonts.sansBold, fontWeight: '700' },
  quickLink: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickLinkText: { fontFamily: Fonts.sansBold, fontWeight: '700', fontSize: 12 },

  navyHeaderPanel: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 14,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 10,
    marginBottom: 4,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: Fonts.sans },

  scopeBar: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  scopeBtn: { flex: 1, paddingVertical: 7, borderRadius: 999, alignItems: 'center' },
  scopeText: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700' },

  tripPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  tripPillText: { fontSize: 12, fontFamily: Fonts.sansBold, fontWeight: '700' },

  regionRow: { gap: 8, paddingVertical: 2 },
  regionPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  regionText: { fontSize: 12, fontFamily: Fonts.sansBold, fontWeight: '700' },

  playBtn: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 54,
    height: 54,
    marginLeft: -27,
    marginTop: -60,
    borderRadius: 27,
    backgroundColor: '#E62117',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    elevation: 5,
  },
  card: {
    marginHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cardHeroWrap: {
    position: 'relative',
    height: 256,
  },
  cardHeroTop: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    zIndex: 6,
  },
  topLeftPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  rankBadge: {
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  rankBadgeText: { fontSize: 11, fontFamily: Fonts.sansExtra, fontWeight: '800', color: '#FFFFFF' },
  heroTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroTagText: { fontSize: 11, fontFamily: Fonts.sansExtra, fontWeight: '800', color: '#FFFFFF' },

  ring: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPct: { fontSize: 15, fontFamily: Fonts.sansExtra, fontWeight: '900', lineHeight: 17 },
  ringLabel: { fontSize: 11, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: 0.4 },

  cardBottomOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    gap: 6,
    zIndex: 6,
  },
  awardPill: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  awardPillText: { fontSize: 11, fontFamily: Fonts.sansExtra, fontWeight: '800', color: '#FFFFFF' },

  frostedInfoBox: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  frostedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  hotelName: { fontSize: 16.5, fontFamily: Fonts.serifBold, fontWeight: '700' },
  hotelLoc: { fontSize: 11.5, fontFamily: Fonts.sans, marginTop: 1 },
  frostedStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  statText: { fontSize: 11.5, fontFamily: Fonts.sans, fontWeight: '500' },
  statBold: { fontFamily: Fonts.sansExtra, fontWeight: '800' },
  statDot: { fontSize: 11 },

  taChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  taChipText: { fontSize: 11, fontFamily: Fonts.sansBold, fontWeight: '700' },
});

export default lazyTab(withRailShortcuts(withSimple('explore', StayOddsHomeScreen, SimpleExplore, (p) => (p.ask === '1' ? `${p.q}` : ''))), ExplorePlaceholder, 3500, 1800);
