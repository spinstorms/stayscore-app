import { HotelStrip, shortHotel } from '../../../components/CompareMapSheet';
import { SuggestMissing } from '../../../components/SuggestMissing';
import { CompareActions } from '../../../components/CompareActions';
import { ComparePen } from '../../../components/ComparePen';
import { fmtNum } from '../../../lib/format';
import { FullTop, Group, PageTabs, QuickLink } from '../../../components/FullPage';
import { useTabFrame } from '../../../components/TabStack';
import { AICompareVerdict } from '../../../components/AIInsightCard';
import { AwardLink } from '../../../components/AwardLink';
import { awardShortLabel } from '../../../lib/awards';
import { countryFilter } from '../../../lib/countrySearch';
import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import { Image } from '../../../components/SafeImage';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildCompareInsights, type CompareInsight } from '../../../lib/compareInsights';
import { loadGuestRanks } from '../../../lib/ranks';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Modal } from '../../../components/SheetModal';
import { BoxIn, PressableBounce } from '../../../components/Motion';
import { Text, TextInput } from '../../../lib/TText';
import { BrandPlate } from '../../../components/BrandPlate';
import { CompareNeighboursSheet, NeighboursButton, useNeighboursUsed } from '../../../components/CompareExamples';
import { CompareMapCard, CompareMapPage } from '../../../components/CompareMapSheet';
import { CompareBreakdown } from '../../../components/CompareBreakdown';
import { thirdHotel } from '../../../lib/thirdHotel';
import { useLaptop } from '../../../lib/laptop';
import { LaptopTop } from '../../../components/LaptopTop';
import { pickSlot } from '../../../lib/columns';
import { CompareWorth } from '../../../components/CompareWorth';
import { ComparePriceYear } from '../../../components/ComparePriceYear';
import { CompareWeatherYear } from '../../../components/CompareWeatherYear';
import { todayIso, useGuideMoney, usePriceYearFile } from '../../../lib/priceYear';
import { yearPrices } from '../../../lib/priceYearMath';
import { ShareCardModal } from '../../../components/ShareCardModal';
import { getHotelVideoUrl, openExternalUrl } from '../../../lib/api';
import { BRAND } from '../../../lib/brand';
import { resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { ScorePlate } from '../../../components/GapChip';
import { facePhoto } from '../../../lib/photoSharp';
import { useDarkFoot } from '../../../lib/navButtons';
import { useScreenStatusBar } from '../../../lib/useScreenStatusBar';
import {
  getBestMonths,
  getBrandCategories,
  getGuestProfile,
  getPartnerPrograms,
  getVerifiedRoomTip,
} from '../../../lib/insights';
import { formatPersonalScore, useAdaptiveLayout, useAndroidBarSpace, useFoldablePosture, useRailInsets } from '../../../lib/layout';
import { useSafeAreaInsets } from '../../../lib/safeArea';
import { lightImpact } from '../../../lib/haptics';
import { formatCriticSlot, getPropertyStatusMeta } from '../../../lib/propertyStatus';
import { plainFact } from '../../../lib/plainFacts';
import { computeStayOdds, getTonePalette, getTripAdvisorUrl, isVisitedProperty } from '../../../lib/scoring';
import { buildStayOddsPick } from '../../../lib/pick';
import { useStayOdds } from '../../../lib/store';
import { Fonts, useThemeColors, type ThemePalette } from '../../../lib/theme';
import { FromPrice } from '../../../lib/fromPrice';
import type { Hotel } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { SimpleCompare, withSimple } from '../../../components/SimplePages';
import { withRailShortcuts } from '../../../components/RailShortcuts';
import { t } from '../../../lib/i18n';
import { colPills, factsFor, loadShareFacts, verdictFor } from '../../../lib/shareCard';
import { dkTone } from '../../../lib/appearance';
import { useSheetTop } from '../../../lib/useSheetTop';
import { AwardMark } from '../../../components/AwardMark';

type PickerTarget = 'A' | 'B' | 'C' | null;

const IOS = Platform.OS === 'ios';
const PICKER_FILLER = new Set(['hotel', 'hotels', 'in', 'near', 'the', 'a', 'an', 'at', 'for', 'of', 'and', '&', 'best', 'top', 'florida']);

function matchesHotelQuery(h: Hotel, rawQuery: string, all?: Hotel[]): boolean {
  // a country in the search shows that country only (Oliver 10 Dec: "Oman" also found Romania)
  const cf = all ? countryFilter(rawQuery, all) : null;
  if (cf && !cf.keep(h)) return false;
  const q = (cf ? cf.rest : rawQuery).trim().toLowerCase();
  if (!q) return true;
  const brands = getBrandCategories(h).allBrands.join(' ');
  const hay = `${h.name} ${h.location} ${h.country} ${h.brand || ''} ${brands} ${h.region || ''}`.toLowerCase();
  // "hotels in Orlando" (Greg, 10 Dec): words no hotel's text has don't count
  const toks = q.split(/[\s,]+/).filter((w) => w && !PICKER_FILLER.has(w));
  return toks.length === 0 || toks.every((tok) => hay.includes(tok));
}

/** shown while Compare is first built and while the hotels load, so the tab never opens blank (QA 12 Dec 2026) */
/** the photo's own shade: a little at the top for the button, more at the bottom for the name and the % */
const SHADE = 'linear-gradient(to bottom, rgba(18,15,13,0.38) 0%, rgba(18,15,13,0.06) 34%, rgba(18,15,13,0.84) 100%)';
/** the share card's own orange, and a light version of the share card's quiet taupe */

function ComparePlaceholder() {
  const { colors, isDark } = useThemeColors();
  const card = isDark ? dkTone('#1F1B18') : '#FFFFFF';
  const line = isDark ? dkTone('#2B2521') : '#EFE5D8';
  return (
    <View style={{ flex: 1, backgroundColor: colors.sand, paddingHorizontal: 16, paddingTop: 18, gap: 14 }}>
      <View style={{ height: 12, width: 150, borderRadius: 6, backgroundColor: line }} />
      <View style={{ height: 26, width: 230, borderRadius: 8, backgroundColor: line }} />
      {[0, 1].map((i) => (
        <View key={i} style={{ height: 170, borderRadius: 24, backgroundColor: card, borderWidth: 1, borderColor: line, justifyContent: 'flex-end', padding: 18, gap: 8 }}>
          <View style={{ height: 18, width: '70%', borderRadius: 6, backgroundColor: line }} />
          <View style={{ height: 12, width: '45%', borderRadius: 6, backgroundColor: line }} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 }}>
        <ActivityIndicator color={colors.accent} />
        <Text style={{ color: colors.inkSecondary, fontSize: 15, fontWeight: '600' }}>{t('Loading luxury stays...')}</Text>
      </View>
    </View>
  );
}

/** one thing at a time (Oliver, 27 Dec 2026); what used to be one long page */
const COMPARE_TABS = [
  // first, so nobody misses it (Oliver, 28 Dec 2026: "I want people to see the map")
  { k: 'map', n: 'Map' },
  { k: 'verdict', n: 'Verdict' },
  // what a night really costs with your status and what you paid (Oliver, 2 Jan 2027)
  { k: 'worth', n: 'Worth it?' },
  // straight after the verdict (Oliver, 30 Dec 2026)
  { k: 'hotels', n: 'The hotels' },
  { k: 'prices', n: 'Prices' },
  { k: 'weather', n: 'Weather' },
  { k: 'scores', n: 'Scores' },
] as const;

function CompareScreen() {
  const sheetTop = useSheetTop();
  const router = useRouter();
  const params = useLocalSearchParams<{ a?: string; b?: string; c?: string }>();
  const { colors, isDark } = useThemeColors();
  // dark clock on this cream page: 'auto' follows the phone, so with the phone in Dark and StayOdds in Light it was white
  // on cream (Oliver 24 Dec 2026)
  // (the comparison map asks for its own clock colour while it is open)
  // every box on Compare follows Light / Dark (QA 12 Dec 2026: white stats table with near-white text in dark mode)
  const Colors = colors;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const sc = {
    bg: isDark ? dkTone('#1F1B18') : '#FFFFFF',
    border: isDark ? dkTone('#342B24') : '#E6D6C5',
    pill: isDark ? dkTone('#2B2521') : '#F6EFE6',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    muted: isDark ? '#948B80' : '#6B6257',
    orange: '#E8501A',
    deep: isDark ? '#FF7A47' : '#C2410C',
    quiet: isDark ? '#A39889' : '#B4A596',
  };
  const { foldGap } = useFoldablePosture();
  const splitGap = Math.max(12, foldGap);
  const { width: compareWinW, fontScale } = useWindowDimensions();
  // Compare reads like the share card (Oliver 24 Dec 2026, iPad: "the amount of small text hard to read"): the same facts
  // as its white pills, and one white box per thing worth knowing with a bold lead, at reading size
  const [shareRaw, setShareRaw] = useState<Awaited<ReturnType<typeof loadShareFacts>> | null>(null);
  useEffect(() => { let on = true; loadShareFacts().then((r) => { if (on) setShareRaw(r); }); return () => { on = false; }; }, []);
  const cmpWide = compareWinW >= 700;
  const bodyFs = cmpWide ? 16 : 14.5;
  const pillFs = cmpWide ? 14.5 : 13;
  // Compare keeps two equal cards: meeting at the fold made one card narrower, which looked lopsided (Oliver 21 Dec, Pixel Fold)
  const {
    hotels,
    compareA,
    compareB,
    compareC,
    setCompareA,
    setCompareB,
    setCompareC,
    shortlist,
    refreshing,
    refresh,
  } = useStayOdds();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  // on any phone the buttons go under the title: beside them it broke into "Compare / Luxury / Stays"
  const stackHeader = compareWinW < 600;
  const lap = useLaptop({ off: !hotels.length });
  const rail = useRailInsets();
  const { options: frame } = useTabFrame({ tone: 'sand' });
  const pageInsets = useSafeAreaInsets();
  const barSpace = useAndroidBarSpace();
  // Measured width of the cards row. Cards get an explicit width when side by side, because on
  // Android a long unbroken line inside a card could stop flex from shrinking it and push the
  // second hotel off screen.
  const [gridWidth, setGridWidth] = useState(0);
  const [genInsights, setGenInsights] = useState<CompareInsight[] | null>(null);

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  // two hotels near each other, in a few places: a button here until it has been used, then one in the hotel picker
  const [neighboursOpen, setNeighboursOpen] = useState(false);
  const [neighboursUsed, markNeighboursUsed] = useNeighboursUsed();
  const openNeighbours = () => {
    setNeighboursOpen(true);
    markNeighboursUsed();
  };
  const [pickerScope, setPickerScope] = useState<'all' | 'visited' | 'global' | 'saved'>('all');
  const [inlineSearchA, setInlineSearchA] = useState('');
  const [inlineSearchB, setInlineSearchB] = useState('');
  const [inlineSearchC, setInlineSearchC] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [tabPicked, setTab] = useState<(typeof COMPARE_TABS)[number]['k']>('map');

  // Support shareable deep-links (?a=slug1&b=slug2&c=slug3). Each link is applied once: the tab keeps its old
  // params, and re-applying them whenever the hotel list refreshed (live prices) put a stale hotel back over the
  // slots another screen had just set (Capella's "top 2 rivals" opened with Four Seasons, QA 12 Dec 2026)
  const appliedParams = useRef('');
  useEffect(() => {
    if (!hotels.length) return;
    const paramA = typeof params.a === 'string' ? params.a.trim() : '';
    const paramB = typeof params.b === 'string' ? params.b.trim() : '';
    const paramC = typeof params.c === 'string' ? params.c.trim() : '';
    const key = `${paramA}|${paramB}|${paramC}`;
    if (key === appliedParams.current) return;
    appliedParams.current = key;
    // taken once: hotels picked on the simple page later must not be put back to an old link's
    if (key !== '||') router.setParams({ a: undefined, b: undefined, c: undefined } as never);
    if (paramA && hotels.some((h) => h.id === paramA) && paramA !== compareA) {
      setCompareA(paramA);
    }
    if (paramB && hotels.some((h) => h.id === paramB) && paramB !== compareB) {
      setCompareB(paramB);
    }
    if (paramC && hotels.some((h) => h.id === paramC) && paramC !== compareC) {
      setCompareC(paramC);
    } else if (paramA && paramB && !paramC) {
      // a link with two hotels compares just those two
      setCompareC(null);
    }
  }, [params.a, params.b, params.c, hotels]);

  // new hotels start from the top: the tab kept its place from the last comparison
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [compareA, compareB, compareC]);

  const hotelA = useMemo(
    () => hotels.find((h) => h.id === compareA) || hotels[0] || null,
    [hotels, compareA]
  );
  const hotelB = useMemo(
    () =>
      hotels.find((h) => h.id === compareB && h.id !== hotelA?.id) ||
      hotels.find((h) => h.id !== hotelA?.id) ||
      hotels[1] ||
      null,
    [hotels, compareB, hotelA]
  );
  const hotelC = useMemo(
    () => (compareC ? hotels.find((h) => h.id === compareC && h.id !== hotelA?.id && h.id !== hotelB?.id) || null : null),
    [hotels, compareC, hotelA, hotelB]
  );
  const isThreeWay = Boolean(hotelC);
  // three cards side by side need about 250 points each
  const threeAcross = isThreeWay && isSplitScreen && compareWinW >= 860 && fontScale <= 1.3;
  const across = isSplitScreen && (!isThreeWay || threeAcross);
  const mapHotels = useMemo(() => [hotelA, hotelB, hotelC].filter((h): h is Hotel => Boolean(h)), [hotelA, hotelB, hotelC]);
  const priceHotels = useMemo(() => [hotelA, hotelB, isThreeWay ? hotelC : null].filter((h): h is Hotel => Boolean(h)), [hotelA, hotelB, hotelC, isThreeWay]);
  // no map tab when fewer than two of them have a place on the map
  const canMap = mapHotels.filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && (h.lat || h.lng)).length > 1;
  const tabs = canMap ? COMPARE_TABS : COMPARE_TABS.filter((x) => x.k !== 'map');
  const tab = tabPicked === 'map' && !canMap ? 'verdict' : tabPicked;
  // a phone, or a folding phone shut: the map fills the page
  const mapPage = tab === 'map' && !lap.on && Boolean(hotelA && hotelB) && fontScale <= 1.6;
  // an open phone or a tablet keeps the title and tabs, and the map is a rounded box under them
  const mapWide = compareWinW - rail.left - rail.right >= 600;
  // the tabs stand in one place on every one of them, above what scrolls (Oliver, 28 Dec 2026: "They should stay in the same position")
  const fixedTabs = Boolean(hotelA && hotelB) && !lap.on;
  const phoneTop = !mapWide;
  const tabTop = IOS ? Math.max(pageInsets.top, 12) + (rail.right > 40 ? 8 : 56) : pageInsets.top + 10;
  useScreenStatusBar(isDark || (mapPage && !mapWide) ? 'light' : 'dark');
  useDarkFoot(mapPage && !mapWide);
  // new hotels picked: clear the old insights
  useEffect(() => setGenInsights(null), [hotelA?.id, hotelB?.id, hotelC?.id]);

  const oddsA = useMemo(() => (hotelA ? computeStayOdds(hotelA) : null), [hotelA]);
  const oddsB = useMemo(() => (hotelB ? computeStayOdds(hotelB) : null), [hotelB]);
  const oddsC = useMemo(() => (hotelC ? computeStayOdds(hotelC) : null), [hotelC]);
  // where every hotel has a year of prices, the pills and the verdict use it, so they agree with the price card
  const { file: yearFile } = usePriceYearFile();
  const verdictMoney = useGuideMoney();
  const yearFacts = useMemo(() => {
    const l = priceHotels.map((h) => factsFor(h, computeStayOdds(h), shareRaw));
    return yearPrices(l, yearFile, todayIso());
  }, [priceHotels, shareRaw, yearFile]);
  const factOf = (h: Hotel) => yearFacts.find((x) => x.id === h.id) ?? factsFor(h, computeStayOdds(h), shareRaw);
  const pick = useMemo(() => {
    if (!hotelA || !hotelB || !oddsA || !oddsB) return null;
    const entries = [
      { hotel: hotelA, odds: oddsA },
      { hotel: hotelB, odds: oddsB },
    ];
    if (hotelC && oddsC) entries.push({ hotel: hotelC, odds: oddsC });
    return buildStayOddsPick(entries);
  }, [hotelA, hotelB, hotelC, oddsA, oddsB, oddsC]);

  const inlineMatchesA = useMemo(() => {
    if (!inlineSearchA.trim()) return [];
    return hotels.filter((h) => matchesHotelQuery(h, inlineSearchA, hotels)).slice(0, 6);
  }, [hotels, inlineSearchA]);

  const inlineMatchesB = useMemo(() => {
    if (!inlineSearchB.trim()) return [];
    return hotels.filter((h) => matchesHotelQuery(h, inlineSearchB, hotels)).slice(0, 6);
  }, [hotels, inlineSearchB]);

  const inlineMatchesC = useMemo(() => {
    if (!inlineSearchC.trim()) return [];
    return hotels.filter((h) => matchesHotelQuery(h, inlineSearchC, hotels)).slice(0, 6);
  }, [hotels, inlineSearchC]);

  const pickerList = useMemo(() => {
    // only build the full list when the picker is open
    if (!pickerTarget) return [];
    const savedSet = new Set(shortlist);
    return hotels
      .filter((h) => {
        if (pickerScope === 'visited' && !isVisitedProperty(h)) return false;
        if (pickerScope === 'global' && isVisitedProperty(h)) return false;
        if (pickerScope === 'saved' && !savedSet.has(h.id)) return false;
        return matchesHotelQuery(h, pickerQuery, hotels);
      })
      .sort((a, b) => {
        const oa = computeStayOdds(a);
        const ob = computeStayOdds(b);
        const av = oa.firstHand ? 2 : oa.visited ? 1 : 0;
        const bv = ob.firstHand ? 2 : ob.visited ? 1 : 0;
        if (bv !== av) return bv - av;
        return (ob.greatStayOdds ?? -1) - (oa.greatStayOdds ?? -1) ||
          // same StayOdds %: more guest reviews first (Oliver, 11 Dec 2026)
          (b.verifiedGuest?.licensed?.reviewCount ?? 0) - (a.verifiedGuest?.licensed?.reviewCount ?? 0) ||
          a.name.localeCompare(b.name);
      });
  }, [hotels, pickerQuery, pickerScope, shortlist, pickerTarget]);

  // the third hotel is the best rated where these two are (Oliver 26 Dec 2026), or the next best when it is already here
  const third = useMemo(() => {
    if (hotelC || !hotelA || !hotelB) return null;
    return thirdHotel(hotels, hotelA, hotelB);
  }, [hotels, hotelA, hotelB, hotelC]);

  const handleToggleThreeWay = () => {
    lightImpact();
    if (compareC) {
      setCompareC(null);
      setInlineSearchC('');
      return;
    }
    const candidate =
      third?.hotel ||
      hotels.find((h) => h.id !== hotelA?.id && h.id !== hotelB?.id && isVisitedProperty(h)) ||
      hotels.find((h) => h.id !== hotelA?.id && h.id !== hotelB?.id);
    if (candidate) setCompareC(candidate.id);
  };

  const handleSwap = () => {
    if (!hotelA || !hotelB) return;
    lightImpact();
    const prevA = hotelA.id;
    setCompareA(hotelB.id);
    setCompareB(prevA);
  };

  const handleShareVsLink = async () => {
    if (!hotelA || !hotelB) return;
    const base = `https://stayodds.com/?a=${encodeURIComponent(
      hotelA.id
    )}&b=${encodeURIComponent(hotelB.id)}`;
    const shareUrl = hotelC ? `${base}&c=${encodeURIComponent(hotelC.id)}` : base;
    const vsTitle = hotelC
      ? `${hotelA.name} vs ${hotelB.name} vs ${hotelC.name}`
      : `${hotelA.name} vs ${hotelB.name}`;
    await Clipboard.setStringAsync(shareUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2200);
    if (Platform.OS !== 'web') {
      try {
        await Share.share({
          title: `${vsTitle} — StayOdds`,
          message: `Compare ${vsTitle} on StayOdds: ${shareUrl}`,
          url: shareUrl,
        });
      } catch (_) {}
    }
  };

  const handleSelectHotel = (id: string) => {
    lightImpact();
    if (pickerTarget && hotelA && hotelB) {
      // the hotel already on the other side: the two swap places, so it is never one hotel against itself
      const next = pickSlot({ a: hotelA.id, b: hotelB.id, c: hotelC?.id ?? null }, pickerTarget, id);
      setCompareA(next.a);
      setCompareB(next.b);
      setCompareC(next.c);
    }
    setPickerTarget(null);
    setPickerQuery('');
  };

  const compareOddsVals = [oddsA?.greatStayOdds, oddsB?.greatStayOdds, isThreeWay ? oddsC?.greatStayOdds : null].filter(
    (v): v is number => v != null
  );
  const topCompareOdds = compareOddsVals.length >= 2 ? Math.max(...compareOddsVals) : null;
  const topCompareTies = topCompareOdds != null ? compareOddsVals.filter((v) => v === topCompareOdds).length : 0;

  const openHotel = (h: Hotel) => router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
  const renderSelectorBlock = (
    side: 'A' | 'B' | 'C',
    selected: Hotel | null,
    selectedOdds: ReturnType<typeof computeStayOdds> | null,
    _query: string,
    _setQuery: (v: string) => void,
    _matches: Hotel[],
    size: 'winner' | 'other' | 'even' | 'side' = 'even'
  ) => {
    const isLeading =
      topCompareOdds != null &&
      topCompareTies === 1 &&
      selectedOdds?.greatStayOdds === topCompareOdds;
    // also three side by side: beside the %, a long name broke in the middle of a word
    const nameAbove = size === 'side' || (size === 'winner' && !isSplitScreen) || (size === 'even' && isThreeWay && isSplitScreen);
    const pctSize = size === 'side' ? 40 : size === 'winner' ? (isSplitScreen ? 84 : 68) : size === 'other' ? (isSplitScreen ? 44 : 38) : isSplitScreen ? 54 : 46;
    const place = (
      <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12.5, lineHeight: 17, fontWeight: '600', marginTop: 2, marginBottom: nameAbove && size !== 'side' ? 8 : 0 }}>
        {selected ? (size === 'side' ? selected.location : `${selected.location}, ${selected.country}`) : `Search ${hotels.length ? fmtNum(hotels.length) + ' ' : ''}luxury hotels`}
      </Text>
    );
    const name = (
      <>
        {selected ? <BrandPlate brand={selected.brand} hotelId={selected.id} height={size === 'winner' ? 18 : 13} maxWidth={size === 'winner' ? 120 : 84} style={{ alignSelf: 'flex-start', marginBottom: 6 }} /> : null}
        <Text
          style={{
            color: '#FFFFFF',
            fontSize: size === 'winner' ? (isSplitScreen ? 28 : 23) : isSplitScreen ? 19 : 17.5,
            fontWeight: '800',
            fontFamily: Fonts.serifBold,
            lineHeight: size === 'winner' ? (isSplitScreen ? 33 : 27) : 22,
            textShadowColor: 'rgba(0,0,0,0.45)',
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 6,
          }}
        >
          {/* the arrow says the photo opens the hotel */ selected ? `${size === 'side' ? shortHotel(selected.name) : selected.name}\u00A0\u203A` : `Tap to pick Hotel ${side}`}
        </Text>
      </>
    );
    return (
      <View style={[size === 'side' ? { flex: 1, minWidth: 0 } : size !== 'even' && isSplitScreen ? { flex: 1, alignSelf: 'stretch' } : size === 'winner' ? { alignSelf: 'stretch' } : isSplitScreen ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, width: 0, minWidth: 0 } : { flex: 1 }]}>
      <PressableBounce scaleTo={0.97} wrapStyle={{ flexGrow: 1, flexShrink: 1 }}
        onPress={() => {
          lightImpact();
          if (selected) openHotel(selected); else setPickerTarget(side);
        }}
        style={({ pressed }) => [
          {
            flex: 1,
            // stacked: the winner is the big one, so it is plain at a glance (Oliver 24 Dec 2026)
            minHeight: size === 'side' ? 256 : size === 'winner' ? (isSplitScreen ? 268 : 240) : size === 'other' ? (isSplitScreen ? 160 : 134) : isSplitScreen ? 230 : 190,
            borderRadius: 22,
            overflow: 'hidden',
            backgroundColor: isDark ? dkTone('#26211D') : '#2C241E',
            borderWidth: isLeading ? 1.5 : 1,
            borderColor: isLeading ? '#F2B89F' : sc.border,
            position: 'relative',
            justifyContent: 'space-between',
            padding: 14,
            opacity: pressed ? 0.94 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={selected ? `${selected.name}. ${t('Details')}` : `Change Hotel ${side}`}
      >
        {selected ? (
          <Image
            // right across the screen: the full-size original from the hotel's photo host, over our 800 px copy
            {...facePhoto(selected)}
            placeholderContentFit="cover"
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            priority="high"
            transition={150}
          />
        ) : null}
        <View
          style={[
            StyleSheet.absoluteFill,
            // dark only behind the words, so the photo itself keeps its colours
            { backgroundImage: SHADE, experimental_backgroundImage: SHADE } as object,
          ]}
        />

        {/* Top Row: Frosted "Tap to change" / Winner Pill + StayOdds % Badge */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, zIndex: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
            {isLeading || !selected ? <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: isLeading ? sc.orange : 'rgba(20, 18, 16, 0.62)',
                borderWidth: 1,
                borderColor: isLeading ? sc.orange : 'rgba(255,255,255,0.28)',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                {isLeading ? '★ LEADER' : `HOTEL ${side}`}
              </Text>
            </View> : null}
            {side === 'C' ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Remove hotel')}
                onPress={(e) => {
                  e.stopPropagation?.();
                  setCompareC(null);
                }}
                hitSlop={8}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: 'rgba(20, 18, 16, 0.72)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="close" size={13} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Bottom Row: the hotel, and its StayOdds big enough to compare from arm's length. Names are never cut short
            (Oliver 24 Dec 2026): on a narrow screen the winner's gets the full width, with the % on the line below */}
        <View style={{ zIndex: 2, paddingTop: 14 }}>
          {nameAbove ? name : null}
          {/* two cards side by side on a narrow screen: the place has the whole width too, or "Lombok" broke in two beside
              the score on a folded Duo (28 Dec 2026) */}
          {size === 'side' ? <View style={{ marginBottom: 8 }}>{place}</View> : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 12 }}>
            {size === 'side' ? null : (
              <View style={{ flex: 1, minWidth: 0 }}>
                {nameAbove ? null : name}
                {place}
              </View>
            )}
            {selectedOdds?.greatStayOdds != null ? (
              // on the same white plate as everywhere else: orange straight on a dark photo was hard to read
              <ScorePlate value={selectedOdds.greatStayOdds} size={Math.round(pctSize * 0.72)} />
            ) : null}
          </View>
        </View>
      </PressableBounce>
      {selected ? <ComparePen name={selected.name} size={size === 'side' ? 36 : 42} onPress={() => setPickerTarget(side)} style={{ right: 12, top: 12 }} /> : null}
      </View>
    );
  };

  const renderHotelCard = (hotel: Hotel, side: 'A' | 'B' | 'C') => {
    const o = side === 'A' ? oddsA! : side === 'B' ? oddsB! : oddsC!;
    const palette = getTonePalette(o.statusTone);
    const videoUrl = getHotelVideoUrl(hotel);
    // our full-length film gets a YouTube button on the photo (Oliver 5 Dec); a Short keeps the small button below
    const filmUrl = videoUrl && hotel.coverageType !== 'Short Tour' ? videoUrl : null;
    const st = getPropertyStatusMeta(hotel);
    const brandInfo = getBrandCategories(hotel);
    const partnerInfo = getPartnerPrograms(hotel);
    const bestMonths = getBestMonths(hotel);
    const guestProfile = getGuestProfile(hotel);
    const roomTip = getVerifiedRoomTip(hotel);

    const statusBorder =
      st.tone === 'danger'
        ? isDark ? '#7F1D1D' : '#FCA5A5'
        : st.tone === 'warn'
        ? isDark ? '#78350F' : '#FCD34D'
        : st.tone === 'open'
        ? isDark ? '#1E524E' : '#99F6E4'
        : sc.border;
    const statusInk =
      st.tone === 'danger'
        ? isDark ? '#FCA5A5' : '#991B1B'
        : st.tone === 'warn'
        ? isDark ? '#FCD34D' : '#92400E'
        : st.tone === 'open'
        ? isDark ? '#5EEAD4' : '#0F766E'
        : sc.sub;

    const validScores = [
      { id: hotelA?.id, s: oddsA?.greatStayOdds ?? -1 },
      { id: hotelB?.id, s: oddsB?.greatStayOdds ?? -1 },
      ...(isThreeWay && hotelC ? [{ id: hotelC.id, s: oddsC?.greatStayOdds ?? -1 }] : []),
    ].filter((x) => x.s >= 0);
    const maxOdds = validScores.length >= 2 ? Math.max(...validScores.map((x) => x.s)) : -1;
    const winnersWithMax = validScores.filter((x) => x.s === maxOdds);
    const isOddsWinner = winnersWithMax.length === 1 && winnersWithMax[0].id === hotel.id;

    return (
      <View
        style={[
          styles.vsCard,
          {
            backgroundColor: sc.bg,
            borderColor: isOddsWinner ? (isDark ? 'rgba(255,122,71,0.5)' : '#F2B89F') : sc.border,
            borderWidth: 1,
            borderRadius: 24,
            padding: 14,
          },
          across && styles.vsCardHalf,
          across && gridWidth > 0
            ? { width: isThreeWay ? (gridWidth - 2 * horizontalPadding - 2 * splitGap) / 3 : (gridWidth - 2 * horizontalPadding - splitGap) / 2 }
            : null,
        ]}
      >
        {/* Badges + film (the photo is already in the A vs B picker above, so it isn't repeated here) */}
        <View style={{ gap: 10 }}>
          <View style={[styles.cardHeroTopBadges, { position: 'relative', top: 0, left: 0, right: 0 }]}>
            {isOddsWinner ? (
              <View style={{ backgroundColor: sc.orange, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Higher StayOdds</Text>
              </View>
            ) : (
              <View
                style={[
                  styles.sidePill,
                  { backgroundColor: 'rgba(27, 26, 23, 0.72)' },
                ]}
              >
                <Text style={[styles.sidePillText, { color: '#FFFFFF' }]}>HOTEL {side}</Text>
              </View>
            )}
            <View
              style={{
                backgroundColor: o.firstHand ? sc.orange : 'rgba(27, 26, 23, 0.72)',
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
              }}
            >
              <Text style={styles.scopeBadgeText}>{o.tierLabel}</Text>
            </View>
          </View>
          {filmUrl ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('Watch our film')}: ${hotel.name}`}
              onPress={() => {
                lightImpact();
                openExternalUrl(filmUrl);
              }}
              style={({ pressed }) => ({
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                backgroundColor: '#FF0000',
                borderRadius: 999,
                paddingHorizontal: 13,
                paddingVertical: 8,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View style={{ width: 22, height: 16, borderRadius: 4, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="play" size={11} color="#FF0000" />
              </View>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>{t('Watch our film')}</Text>
            </Pressable>
          ) : null}
        </View>

        {/* ShareCardV2 Oversized Score + Title + Pure-White Fact Pills */}
        <View style={{ paddingTop: 12, gap: 6 }}>
          {/* three side by side: the label goes under the score on all three, it ran off the card beside it (Oliver, 26 Dec 2026) */}
          <View style={across && isThreeWay ? { alignItems: 'flex-start', gap: 6 } : { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <Text
              style={{
                fontSize: 48,
                fontWeight: '900',
                color: sc.orange,
                letterSpacing: -2.2,
                lineHeight: 50,
              }}
            >
              {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
            </Text>
            <View style={{ flexShrink: 1, backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ fontSize: pillFs - 1, fontWeight: '800', color: sc.deep }}>{o.statusBadge}</Text>
            </View>
          </View>

          <Text style={{ fontSize: cmpWide ? 23 : 20, fontWeight: '800', color: sc.ink, lineHeight: cmpWide ? 28 : 25, letterSpacing: -0.3 }}>
            {hotel.name}
          </Text>
          <Text style={{ fontSize: pillFs, color: sc.sub, lineHeight: Math.round(pillFs * 1.4) }}>
            {[hotel.location, hotel.country].filter(Boolean).join(", ")}
            <FromPrice h={hotel} before=" · " />
            {brandInfo.primaryBrand !== 'Independent & Boutique'
              ? ` · ${brandInfo.primaryBrand}`
              : ''}
          </Text>

          {/* the share card's pills, at reading size */}
          {(() => {
            const base = factsFor(hotel, o, shareRaw);
            const F = yearFacts.find((x) => x.id === hotel.id) ?? base;
            const pill = { backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 } as const;
            const txt = { fontSize: pillFs, fontWeight: '600', color: sc.ink } as const;
            const bold = { fontWeight: '800', color: sc.deep } as const;
            const box = { backgroundColor: sc.pill, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 } as const;
            const body = { fontSize: bodyFs, lineHeight: Math.round(bodyFs * 1.4), color: sc.ink } as const;
            const pills = colPills(F, 6);
            // the Critics pill may already name the award
            const award = o.officialAwards[0]?.label ? awardShortLabel(o.officialAwards[0]) : '';
            const awardSaid = !!award && pills.some((runs) => runs.map((x) => x.t).join('').includes(award));
            const facts = o.keyFacts.filter((kf) => kf.label !== 'Price Tier').slice(0, 3);
            return (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                  {pills.map((runs, i) => (
                    <View key={i} style={pill}>
                      <Text style={txt}>{runs.map((r, k) => <Text key={k} style={r.b ? bold : undefined}>{r.t}</Text>)}</Text>
                    </View>
                  ))}
                  <View style={pill}>
                    <Text style={txt}>☀ <Text style={bold}>{bestMonths.shortLabel}</Text></Text>
                  </View>
                  {award && !awardSaid ? (
                    <AwardLink award={o.officialAwards[0]} style={[pill, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <AwardMark award={o.officialAwards[0]} height={22} />
                      <Text style={[txt, bold]}>{award}</Text>
                    </AwardLink>
                  ) : null}
                  {partnerInfo.preferredProgram ? (
                    <View style={pill}>
                      <Text style={[txt, bold]}>✨ {partnerInfo.preferredProgram}</Text>
                    </View>
                  ) : null}
                  {guestProfile.badgeLabel ? (
                    <View style={pill}>
                      <Text style={txt}>{guestProfile.badgeLabel}</Text>
                    </View>
                  ) : null}
                </View>

                {/* one white box per thing worth knowing, with a bold lead like the card's "The difference" */}
                <View style={{ gap: 8, marginTop: 10, marginBottom: 4 }}>
                  {/* only when there is something to say: "no works listed" is not news */}
                  {st.tone !== 'neutral' && !/^no confirmed/i.test(st.shortSummary || '') ? (
                    <View style={[box, { borderWidth: 1, borderColor: statusBorder }]}>
                      <Text style={body}><Text style={{ fontWeight: '800', color: statusInk }}>{st.badge}: </Text>{st.shortSummary}</Text>
                      {st.sourceUrl ? (
                        <Pressable accessibilityRole="button" onPress={() => openExternalUrl(st.sourceUrl)} style={{ marginTop: 6 }}>
                          <Text style={[styles.statusSourceLink, { fontSize: pillFs }]}>Verified source ↗</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                  {roomTip ? (
                    <View style={box}>
                      <Text style={body}><Text style={{ fontWeight: '800', color: sc.deep }}>{t('Room tip')}: </Text>{roomTip}</Text>
                    </View>
                  ) : null}
                  {facts.length ? (
                    <View style={[box, { gap: 6 }]}>
                      {facts.map((kf) => ({ k: kf.label, ...plainFact(kf.label, String(kf.value)) })).map((kf) => (
                        <Text key={kf.k} style={body}><Text style={{ fontWeight: '800' }}>{t(kf.label)}: </Text>{t(kf.value, { 0: kf.code ?? '' })}</Text>
                      ))}
                    </View>
                  ) : null}
                  {hotel.watchOut ? (
                    <View style={box}>
                      <Text style={body}><Text style={{ fontWeight: '800', color: Colors.amber }}>{t('Watch-Out')}: </Text>{t(hotel.watchOut)}</Text>
                    </View>
                  ) : null}
                </View>
              </>
            );
          })()}

          <View style={styles.ctaRow}>
            {hotel.bookingUrl ? (
              <PressableBounce scaleTo={0.95} wrapStyle={{ flex: 1 }} accessibilityRole="button"
                style={[styles.btnPrimary, { flex: 1, backgroundColor: sc.orange, borderRadius: 999 }]}
                onPress={() => openExternalUrl(hotel.bookingUrl)}
              >
                <Ionicons name="bed-outline" size={15} color="#FFFFFF" />
                <Text style={styles.btnPrimaryText}>{t('Check Live Rates')}</Text>
              </PressableBounce>
            ) : null}
            {videoUrl && !filmUrl ? (
              <PressableBounce scaleTo={0.94} accessibilityRole="button" style={[styles.btnDark, { borderRadius: 999 }]} onPress={() => openExternalUrl(videoUrl)}>
                <Ionicons name="logo-youtube" size={15} color="#FFFFFF" />
                <Text style={styles.btnDarkText}>{t('Watch')}</Text>
              </PressableBounce>
            ) : null}
          </View>

          <PressableBounce scaleTo={0.97} wrapStyle={{ marginTop: 8 }} accessibilityRole="button"
            style={[styles.btnOutline, { backgroundColor: sc.pill, borderColor: sc.border, borderRadius: 999, marginTop: 0 }]}
            onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: hotel.id } })}
          >
            <Text style={[styles.btnOutlineText, { color: sc.ink }]}>{t('Open Full Breakdown')}</Text>
            <Ionicons name="arrow-forward" size={14} color={sc.orange} />
          </PressableBounce>

          <PressableBounce scaleTo={0.94} wrapStyle={{ alignSelf: 'flex-start', marginTop: 8 }} accessibilityRole="button"
            onPress={() => openExternalUrl(getTripAdvisorUrl(hotel))}
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              marginTop: 0,
              paddingVertical: 7,
              paddingHorizontal: 13,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: sc.border,
              backgroundColor: sc.pill,
            }}
          >
            <Text style={{ fontSize: pillFs, fontWeight: '600', color: sc.sub }}>TripAdvisor</Text>
            <Ionicons name="open-outline" size={11.5} color={sc.muted} />
          </PressableBounce>
        </View>
      </View>
    );
  };

  const slots = [
    { side: 'A' as const, h: hotelA, o: oddsA, q: inlineSearchA, set: setInlineSearchA, m: inlineMatchesA },
    { side: 'B' as const, h: hotelB, o: oddsB, q: inlineSearchB, set: setInlineSearchB, m: inlineMatchesB },
    ...(isThreeWay ? [{ side: 'C' as const, h: hotelC, o: oddsC, q: inlineSearchC, set: setInlineSearchC, m: inlineMatchesC }] : []),
  ];
  const draw = (x: (typeof slots)[number], size: 'winner' | 'other' | 'even' | 'side') => (
    <React.Fragment key={x.side}>{renderSelectorBlock(x.side, x.h, x.o, x.q, x.set, x.m, size)}</React.Fragment>
  );
  const vs = (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        marginLeft: -21,
        marginTop: -21,
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#171513',
        borderWidth: 3,
        borderColor: colors.sand,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 0.5 }}>VS</Text>
    </View>
  );

  const vsActions = [
              ['swap-horizontal', 'Swap', 'Swap hotels', handleSwap],
              [isThreeWay ? 'remove' : 'add', isThreeWay ? 'Two hotels' : 'Add a third', isThreeWay ? 'Two hotels' : third ? `${t('Add a third:')} ${third.hotel.name}` : 'Add a third', handleToggleThreeWay],
              [copiedLink ? 'checkmark' : 'link-outline', copiedLink ? 'Copied' : 'Link', 'Copy Link', handleShareVsLink],
              ['share-outline', 'Share', 'Share card', () => { lightImpact(); setShowShareModal(true); }],
  ] as const;
  const actions = vsActions.map(([icon, name, says, run]) => ({ icon, name: t(name), label: t(says), run }));

  return (
    <View style={[styles.screen, { backgroundColor: colors.sand }]}>
      {/* the map runs under the header and the phone's own bars */}
      <Stack.Screen options={fixedTabs && phoneTop
        ? { title: '', headerTitle: '', headerShown: IOS, headerTransparent: true, headerStyle: { backgroundColor: 'transparent' }, contentStyle: { backgroundColor: mapPage ? '#0B0F14' : colors.sand } }
        : { ...frame, title: IOS ? '' : t('Compare'), headerTitle: IOS ? '' : t('Compare') }} />
      {fixedTabs && !phoneTop ? (
        <View style={{ paddingHorizontal: horizontalPadding, paddingTop: IOS ? 0 : 4, backgroundColor: colors.sand }}>
          <FullTop page="compare" title="Compare" noPlane tab edge={0} style={{ paddingBottom: 10 }} tabs={tabs} value={tab} onChange={setTab} />
        </View>
      ) : null}
      {fixedTabs && phoneTop && !mapPage ? (
        <View style={{ paddingTop: tabTop, paddingLeft: rail.left + 16, paddingRight: rail.right + 16, paddingBottom: 8, backgroundColor: colors.sand }}><PageTabs fit tabs={tabs} value={tab} onChange={setTab} /></View>
      ) : null}
      {mapPage ? (
        <CompareMapPage
          hotels={mapHotels}
          wide={mapWide}
          tabs={<PageTabs fit tabs={tabs} value={tab} onChange={setTab} />}
          actions={actions}
          onOpen={openHotel}
          onChange={(i) => { lightImpact(); setPickerTarget((['A', 'B', 'C'] as const)[i]); }}
          top={tabTop}
          bottom={Math.max(pageInsets.bottom + (IOS ? 0 : 12), barSpace, 10)}
          left={mapWide ? horizontalPadding : rail.left}
          right={mapWide ? horizontalPadding : rail.right}
        />
      ) : <ScrollView keyboardDismissMode="on-drag"
        ref={scrollRef}
        // under fixed tabs iPhone no longer keeps the page clear of its bars by itself: the side column on a shut Duo, the bar below
        style={[lap.body, IOS && fixedTabs ? { flex: 1, marginLeft: phoneTop ? rail.left : 0, marginRight: phoneTop ? rail.right : 0 } : null]}
        contentInsetAdjustmentBehavior={IOS && fixedTabs ? 'never' : undefined}
        contentContainerStyle={{ paddingBottom: IOS && fixedTabs ? Math.max(pageInsets.bottom, barSpace) + 24 : 36 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      >
        <View style={[styles.arenaHeader, { backgroundColor: colors.sand, paddingHorizontal: horizontalPadding, paddingBottom: 10 }]}>
          {fixedTabs ? (phoneTop ? <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 6 }}><QuickLink page="compare" /></View> : null) : <FullTop page="compare" title="Compare" noPlane tab edge={horizontalPadding} style={{ paddingBottom: 12 }} />}
          {/* Photo-First VS Stage */}
          {lap.on ? null : <View style={{ position: 'relative' }}>
            {(() => {
              // each layout has a row of its own (its key): going from three hotels to two reused the old row, and the first
              // photo kept its full width while the second was squashed to a strip (30 Dec 2026)
              if (fixedTabs && isThreeWay && mapHotels.length === 3 && tab !== 'verdict' && fontScale <= 1.3) {
                return <HotelStrip key="strip" hotels={mapHotels} photoH={isSplitScreen ? 190 : 0} low={!isSplitScreen && rail.right > 40} colours={false} onOpen={openHotel} onChange={(i) => { lightImpact(); setPickerTarget((['A', 'B', 'C'] as const)[i]); }} />;
              }
              // two on a phone stand side by side, so the tabs are on the first screen (Oliver, 27 Dec 2026); very large
              // text keeps one over the other
              if (!isSplitScreen && !isThreeWay && fontScale <= 1.3) {
                return <View key="side" style={[styles.selectorRow, { gap: 8 }]}>{slots.map((x) => draw(x, 'side'))}</View>;
              }
              const winner = topCompareTies === 1 ? slots.find((x) => x.o?.greatStayOdds === topCompareOdds) : undefined;
              // two hotels side by side stay the same size; stacked, the winner goes on top and bigger, and with room for it
              // the other two share a row, so the map and the comparison aren't pushed down the page
              // three on a wide screen with no single winner: the same size side by side (stacked, they shrank to thin strips)
              if (!winner && isThreeWay && isSplitScreen) {
                return (
                  <View key="three" style={[styles.selectorRow, { gap: splitGap }]}>
                    {slots.map((x) => draw(x, 'even'))}
                  </View>
                );
              }
              if (!winner || (isSplitScreen && !isThreeWay)) {
                return (
                  <View key={isSplitScreen && !isThreeWay ? 'pair' : 'stack'} style={[styles.selectorRow, isSplitScreen && !isThreeWay && { gap: splitGap }, (!isSplitScreen || isThreeWay) && styles.selectorCol]}>
                    {slots.map((x) => draw(x, 'even'))}
                  </View>
                );
              }
              const rest = slots.filter((x) => x !== winner);
              // wide: the winner on the left, the other two stacked beside it
              if (isSplitScreen) {
                return (
                  <View key="winner" style={[styles.selectorRow, { gap: splitGap }]}>
                    <View style={{ flex: 1.25, minWidth: 0 }}>{draw(winner, 'winner')}</View>
                    <View style={{ flex: 1, minWidth: 0, gap: splitGap }}>{rest.map((x) => draw(x, 'other'))}</View>
                  </View>
                );
              }
              return (
                <View key="tall" style={[styles.selectorRow, styles.selectorCol]}>
                  {draw(winner, 'winner')}
                  {rest.map((x) => draw(x, 'other'))}
                </View>
              );
            })()}
            {isSplitScreen && !isThreeWay ? vs : null}
          </View>}
          <View style={{ marginTop: 10, marginBottom: 10 }}><CompareActions actions={actions} /></View>
          {hotelA && hotelB && !fixedTabs ? <PageTabs tabs={tabs} value={tab} onChange={setTab} edge={horizontalPadding} /> : null}
        </View>

        {/* Option A Compact No-Image Winner Verdict Strip */}
        {pick && tab === 'verdict' ? (() => {
          const candidates = [
            hotelA && oddsA ? { hotel: hotelA, odds: oddsA } : null,
            hotelB && oddsB ? { hotel: hotelB, odds: oddsB } : null,
            isThreeWay && hotelC && oddsC ? { hotel: hotelC, odds: oddsC } : null,
          ].filter((x): x is { hotel: Hotel; odds: ReturnType<typeof computeStayOdds> } => Boolean(x));
          const sorted = [...candidates].sort((x, y) => (y.odds.greatStayOdds ?? -1) - (x.odds.greatStayOdds ?? -1));
          const winEntry = sorted[0] ?? null;
          const runnerEntry = sorted[1] ?? null;
          const isClearWin =
            winEntry &&
            winEntry.odds.greatStayOdds != null &&
            (!runnerEntry || runnerEntry.odds.greatStayOdds == null || winEntry.odds.greatStayOdds > runnerEntry.odds.greatStayOdds);

          return (
            <View
              style={{
                marginHorizontal: horizontalPadding,
                marginBottom: 14,
                backgroundColor: sc.bg,
                borderColor: isDark ? 'rgba(255,122,71,0.5)' : '#F2B89F',
                borderWidth: 1,
                borderRadius: 20,
                paddingHorizontal: 16,
                paddingVertical: 13,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              {/* very large text: the name goes under the score, so it isn't broken in the middle of a word */}
              <View style={{ flexDirection: fontScale > 1.3 && !cmpWide ? 'column' : 'row', alignItems: fontScale > 1.3 && !cmpWide ? 'stretch' : 'center', gap: 12, flex: 1, minWidth: 0 }}>
                <View style={fontScale > 1.3 && !cmpWide ? undefined : { flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: 0.6, color: sc.deep, textTransform: 'uppercase', marginBottom: 3 }}>
                    {isClearWin ? '★ STAYODDS PICK' : '★ CLOSE CALL'}
                  </Text>
                  {/* two lines for the name and three for the reason: one line cut them to "TA'AKTANA, a Lu…" and
                      "91% for T…" (QA 12 Dec 2026) */}
                  <Text style={{ fontSize: cmpWide ? 21 : 18, fontWeight: '800', color: sc.ink, lineHeight: cmpWide ? 26 : 23 }}>
                    {isClearWin && winEntry ? winEntry.hotel.name : pick.title}
                  </Text>
                  {(() => {
                    const runs = verdictFor(candidates.map((c) => factOf(c.hotel)), verdictMoney ?? undefined).runs;
                    return (
                      <Text style={{ fontSize: bodyFs, color: sc.ink, marginTop: 3, lineHeight: Math.round(bodyFs * 1.4) }}>
                        {runs.length ? runs.map((r, k) => (
                          <Text key={k} style={r.b ? { fontWeight: '800', color: r.c === 'accent' ? sc.orange : sc.ink } : undefined}>{/* the name is the line above */ isClearWin && winEntry ? r.t.replace(`${factOf(winEntry.hotel).name} leads`, 'It leads') : r.t}</Text>
                        )) : pick.why[0]}
                      </Text>
                    );
                  })()}
                </View>
              </View>
            </View>
          );
        })() : null}

        {tab === 'verdict' && priceHotels.length > 1 ? (
          <Group style={{ marginHorizontal: horizontalPadding, marginBottom: 14 }}>
            {([
              // the same guest score and review count as the sentence above: every review site together
              ['Guests', (h: Hotel) => factOf(h).guest100, (v: number) => `${Math.round(v)}%`],
              ['Reviews', (h: Hotel) => factOf(h).reviews || null, (v: number) => fmtNum(v)],
              ['Awards', (h: Hotel) => computeStayOdds(h).officialAwards.length || null, (v: number) => String(v)],
            ] as const).map(([name, of, show]) => {
              const v = priceHotels.map(of);
              const best = Math.max(...v.map((x) => x ?? -1));
              if (best < 0) return null;
              const cell = (i: number) => {
                const win = name !== 'Reviews' && v[i] === best && v.filter((x) => x === best).length === 1;
                return (
                  <View key={i} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                    <Text style={{ fontSize: 19, fontWeight: win ? '900' : '700', color: win ? sc.ink : sc.sub }} maxFontSizeMultiplier={1.4}>{v[i] != null ? show(v[i]!) : t('None')}</Text>
                    <View style={{ width: 24, height: 3, borderRadius: 2, backgroundColor: win ? sc.orange : 'transparent' }} />
                  </View>
                );
              };
              const two = priceHotels.length === 2;
              const label = <Text key="l" style={{ flex: two ? 1 : undefined, textAlign: 'center', fontSize: 15, color: sc.sub }} maxFontSizeMultiplier={1.4}>{t(name)}</Text>;
              return (
                <View key={name} accessible accessibilityLabel={`${t(name)}. ${priceHotels.map((h, i) => `${h.name}: ${v[i] != null ? show(v[i]!) : t('None')}`).join('. ')}`} style={{ paddingVertical: 11, paddingHorizontal: 10, gap: 4 }}>
                  {two ? null : label}
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>{two ? [cell(0), label, cell(1)] : v.map((_, i) => cell(i))}</View>
                </View>
              );
            })}
          </Group>
        ) : null}

        {(() => {
          // where they are, and which is closest to what (Oliver 24 Dec 2026). Above the prices: the map catches the eye
          // first (Oliver 26 Dec)
          const map = (
            <View>
              {mapHotels.length > 1 ? <CompareMapCard hotels={mapHotels} /> : null}
              {neighboursUsed === false ? <NeighboursButton onPress={openNeighbours} style={{ marginTop: 14 }} /> : null}
            </View>
          );
          const enough = priceHotels.length > 1;
          const body = {
            verdict: hotelA && hotelB ? <AICompareVerdict a={hotelA} b={hotelB} sc={sc} /> : null,
            worth: enough ? <CompareWorth hotels={priceHotels} /> : null,
            prices: enough ? <ComparePriceYear hotels={priceHotels} sc={sc} isDark={isDark} /> : null,
            weather: enough ? <CompareWeatherYear hotels={priceHotels} sc={sc} isDark={isDark} /> : null,
            map,
            scores: enough ? <CompareBreakdown hotels={priceHotels} sc={sc} /> : null,
            hotels: null,
          }[tab];
          if (!body) return null;
          const Box = tab === 'map' ? View : BoxIn;
          return <Box key={tab} style={{ paddingHorizontal: horizontalPadding, gap: 14 }}>{body}</Box>;
        })()}
        {hotelA && hotelB && tab === 'verdict' ? (
          <View style={[styles.genWrap, { marginHorizontal: horizontalPadding }]}>
            {genInsights ? (
              <View
                style={[
                  styles.genCard,
                  {
                    backgroundColor: sc.bg,
                    borderColor: sc.border,
                    borderRadius: 22,
                    padding: 16,
                  },
                ]}
              >
                <View style={styles.genHead}>
                  <Text style={[styles.pickEyebrow, { color: sc.deep }]}>INSIGHTS FOR THESE {isThreeWay && hotelC ? '3' : '2'} HOTELS</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setGenInsights(null)} hitSlop={8}>
                    <Ionicons name="close" size={18} color={sc.muted} />
                  </Pressable>
                </View>
                <View style={[{ gap: 8, marginTop: 4 }, isSplitScreen && { flexDirection: 'row', flexWrap: 'wrap' }]}>
                  {genInsights.map((g) => (
                    <View
                      key={g.title}
                      style={[
                        styles.genRow,
                        {
                          backgroundColor: sc.pill,
                          borderRadius: 16,
                          paddingHorizontal: 14,
                          paddingVertical: 12,
                          marginBottom: 0,
                          ...(isSplitScreen ? { flexBasis: '48%', flexGrow: 1 } : null),
                        },
                      ]}
                    >
                      <Text style={styles.genIcon}>{g.icon}</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={{ fontSize: bodyFs, lineHeight: Math.round(bodyFs * 1.4), color: sc.ink }}>
                          <Text style={{ fontWeight: '800' }}>{g.title}: </Text>
                          {g.text}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
                <Text style={[styles.pickFoot, { color: sc.sub, marginTop: 10, fontSize: pillFs, lineHeight: Math.round(pillFs * 1.4) }]}>Worked out from the guest reviews, critics, our stays, awards, prices and seasons on StayOdds. Nothing is estimated.</Text>
              </View>
            ) : (
              <PressableBounce scaleTo={0.97}
                style={[styles.genBtn, { backgroundColor: sc.orange, borderRadius: 999 }]}
                accessibilityRole="button"
                onPress={async () => {
                  lightImpact();
                  const r = await loadGuestRanks();
                  setGenInsights(
                    buildCompareInsights([hotelA, hotelB, ...(isThreeWay && hotelC ? [hotelC] : [])], {
                      ranks: r?.ranks,
                      extras: r?.extras,
                    })
                  );
                }}
              >
                <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                <Text style={styles.genBtnText}>{t('Generate insights for these hotels')}</Text>
              </PressableBounce>
            )}
          </View>
        ) : null}

        {hotelA && hotelB && oddsA && oddsB ? tab !== 'hotels' ? null : (
          <View
            onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            style={[
              styles.vsGrid,
              across ? [styles.vsGridRow, { gap: splitGap }] : styles.vsGridCol,
              { paddingHorizontal: horizontalPadding },
            ]}
          >
            {renderHotelCard(hotelA, 'A')}
            {renderHotelCard(hotelB, 'B')}
            {isThreeWay && hotelC && oddsC ? renderHotelCard(hotelC, 'C') : null}
          </View>
        ) : (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.inkSecondary }]}>{t('Loading luxury stays...')}</Text>
          </View>
        )}
      </ScrollView>}
      {/* half folded like a laptop: the hotels stand up side by side, everything about them lies below */}
      <LaptopTop lap={lap} bg="transparent">
        <View style={{ flex: 1, flexDirection: 'row', gap: isThreeWay ? 8 : 12 }}>{slots.map((x) => draw(x, isThreeWay ? 'side' : 'even'))}</View>
        {isThreeWay ? null : vs}
      </LaptopTop>

      {hotelA && hotelB && oddsA && oddsB ? (
        <ShareCardModal
          visible={showShareModal}
          onClose={() => setShowShareModal(false)}
          mode="vs"
          hotelA={hotelA}
          hotelB={hotelB}
          oddsA={oddsA}
          oddsB={oddsB}
          hotelC={hotelC}
          oddsC={oddsC}
        />
      ) : null}

      <CompareNeighboursSheet
        visible={neighboursOpen}
        onClose={() => setNeighboursOpen(false)}
        hotels={hotels}
        current={[compareA, compareB, compareC]}
        onPick={(a, b) => {
          setNeighboursOpen(false);
          setCompareA(a);
          setCompareB(b);
          setCompareC(null);
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        }}
      />

      <Modal
        visible={pickerTarget !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerTarget(null)}
      >
        <View style={[styles.modalWrap, Platform.OS === 'android' ? { paddingTop: sheetTop + 12 } : null]}>
          {/* a shut Duo: the clock's column lies over the sheet's top right and hid the X (30 Dec 2026) */}
          <View style={{ paddingRight: IOS ? rail.right : 0 }}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Choose Hotel {pickerTarget} ({pickerList.length})
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => setPickerTarget(null)} style={styles.modalClose}>
              <Ionicons name="close" size={22} color={Colors.inkPrimary} />
            </Pressable>
          </View>

          <View style={styles.modalSearchRow}>
            <Ionicons name="search" size={16} color={Colors.inkMuted} />
            <TextInput
              style={styles.modalInput}
              value={pickerQuery}
              onChangeText={setPickerQuery}
              placeholder={t("Search hotel, city, country, or brand...")}
              placeholderTextColor={Colors.inkMuted}
            />
            {pickerQuery ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => setPickerQuery('')}>
                <Ionicons name="close-circle" size={18} color={Colors.inkMuted} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.modalScopeRow}>
            {(
              [
                ['all', 'All'],
                ['visited', 'Our stays'],
                ['global', 'Global'],
                ['saved', `${t('Saved')} (${shortlist.length})`],
              ] as const
            ).map(([key, label]) => (
              <Pressable accessibilityRole="button"
                key={key}
                style={[styles.scopeChip, pickerScope === key && styles.scopeChipActive]}
                onPress={() => setPickerScope(key)}
              >
                {key === 'saved' ? <Ionicons name="heart" size={14} color={pickerScope === key ? Colors.accentInk : Colors.inkSecondary} /> : null}
                <Text style={[styles.scopeChipText, pickerScope === key && styles.scopeChipTextActive]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>

          </View>
          <FlatList keyboardDismissMode="on-drag"
            data={pickerList}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              neighboursUsed && !pickerQuery ? (
                <NeighboursButton
                  style={{ marginHorizontal: 16, marginBottom: 8 }}
                  onPress={() => {
                    setPickerTarget(null);
                    // one sheet at a time: iOS drops a sheet opened while another is still closing
                    setTimeout(openNeighbours, 450);
                  }}
                />
              ) : undefined
            }
            ListEmptyComponent={pickerQuery.trim() && pickerScope === 'all' ? <SuggestMissing name={pickerQuery} close={() => setPickerTarget(null)} /> :
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  {pickerQuery.trim() ? t('No hotels matched “{0}”. Try clearing your search or switching tabs.', { 0: pickerQuery.trim() }) : t('Tap the heart on a hotel and it shows here.')}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const o = computeStayOdds(item);
              const isSelected =
                (pickerTarget === 'A' && item.id === hotelA?.id) ||
                (pickerTarget === 'B' && item.id === hotelB?.id);
              return (
                <Pressable accessibilityRole="button"
                  style={[styles.pickerItem, isSelected && styles.pickerItemSelected]}
                  onPress={() => handleSelectHotel(item.id)}
                >
                  <Image
                    source={resolveHotelPhotoSource(item.id, item.thumbnail)}
                    style={styles.pickerThumb}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={120}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerName}>
                      {item.name}
                    </Text>
                    <Text style={styles.pickerLoc}>
                      {[item.location, item.country].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                  {o.greatStayOdds != null ? (
                    <Text style={[styles.pickerScoreText, { color: isDark ? '#FF8454' : '#D9480F' }]}>{`${o.greatStayOdds}%`}</Text>
                  ) : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (Colors: ThemePalette) => StyleSheet.create({
  pickBox: { marginTop: 4, marginBottom: 14, padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderTopWidth: 4, borderTopColor: '#C2410C' },
  pickEyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, color: '#C2410C', marginBottom: 4 },
  pickTitle: { fontSize: 18, fontWeight: '900', color: '#0F172A', marginBottom: 8 },
  pickLine: { fontSize: 13.5, lineHeight: 20, color: '#334155', marginBottom: 4 },
  pickConsider: { color: '#64748B' },
  pickFoot: { fontSize: 11.5, color: '#94A3B8', marginTop: 6 },
  // the choosing zone: warm sand, as on stayodds.com's compare page
  screen: { flex: 1, backgroundColor: Colors.sand },
  arenaHeader: {
    backgroundColor: Colors.sand,
    paddingTop: 18,
    paddingBottom: 14,
  },
  arenaTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  arenaEyebrow: { fontSize: 11, fontWeight: '800', color: Colors.accent, letterSpacing: 0.9 },
  arenaTitle: { fontSize: 21, fontWeight: '800', color: Colors.inkPrimary, marginTop: 2 },
  arenaSub: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 4, lineHeight: 18 },
  shareCardBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E8501A',
    borderWidth: 1,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E8501A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(11, 122, 122, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(11, 122, 122, 0.45)',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  shareBannerTxt: { color: Colors.accentDark, fontSize: 13.5, fontWeight: '700', flexShrink: 1, textAlign: 'center' },

  selectorRow: { flexDirection: 'row', gap: 10 },
  selectorCol: { flexDirection: 'column' },
  selectorCard: {
    flex: 1,
    backgroundColor: Colors.sandCard,
    borderRadius: 14,
    padding: 11,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  selectorTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selectorTag: { fontSize: 11, fontWeight: '800', color: Colors.accent, letterSpacing: 0.7 },
  selectorName: { fontSize: 15, fontWeight: '700', color: Colors.inkPrimary, marginTop: 2 },
  selectorMeta: { fontSize: 11.5, color: Colors.inkSecondary, marginTop: 2 },

  inlineSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.bgWhite,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  inlineSearchInput: { flex: 1, color: Colors.inkPrimary, fontSize: 13, paddingVertical: 0 },
  inlineResultsList: {
    backgroundColor: Colors.bgWhite,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  inlineResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148,163,184,0.14)',
  },
  inlineResultRowActive: { backgroundColor: 'rgba(20,184,166,0.12)' },
  inlineResultName: { color: Colors.inkPrimary, fontSize: 13, fontWeight: '700' },
  inlineResultSub: { color: Colors.inkMuted, fontSize: 11, marginTop: 1 },
  inlineEmptyState: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.45)',
    borderRadius: 10,
    padding: 9,
  },
  inlineEmptyText: { color: '#FDE68A', fontSize: 12, lineHeight: 16 },

  vsGrid: { paddingTop: 16, gap: 16 },
  genWrap: { marginTop: 14 },
  genBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8501A',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  genBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14.5 },
  genCard: { backgroundColor: Colors.bgWhite, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 12 },
  genHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  genRow: { flexDirection: 'row', gap: 10 },
  genIcon: { fontSize: 18, width: 24, textAlign: 'center' },
  genTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.inkPrimary },
  genText: { fontSize: 13.5, color: Colors.inkSecondary, lineHeight: 19, marginTop: 2 },
  vsGridRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  vsGridCol: { flexDirection: 'column' },

  vsCard: {
    backgroundColor: Colors.bgWhite,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  vsCardHalf: { flexGrow: 0, flexShrink: 1, minWidth: 0 },
  cardHeroWrap: { position: 'relative', height: 180, backgroundColor: Colors.charcoal },
  cardHeroImg: { width: '100%', height: '100%' },
  cardHeroTopBadges: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  sidePill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  sidePillA: { backgroundColor: '#E8501A' },
  sidePillB: { backgroundColor: Colors.teal },
  sidePillText: { fontSize: 11, fontWeight: '800', color: Colors.accentInk, letterSpacing: 0.5 },
  scopeBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  scopeVisited: { backgroundColor: 'rgba(15, 118, 110, 0.92)' },
  scopeGlobal: { backgroundColor: 'rgba(11, 14, 20, 0.84)' },
  scopeBadgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  scoreBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 16,
    borderWidth: 3,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
  },
  scoreBadgeNum: { fontSize: 19, fontWeight: '900', lineHeight: 21 },
  scoreBadgeSub: { fontSize: 11, fontWeight: '800', color: Colors.inkMuted, letterSpacing: 0.5 },

  cardBody: { padding: 14 },
  cardBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  consensusChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  consensusChipTxt: { fontSize: 11, fontWeight: '800' },
  deltaChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: Colors.navy,
  },
  deltaChipTxt: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },

  hotelName: { fontSize: 18, fontWeight: '800', color: Colors.inkPrimary },
  hotelLoc: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 2 },

  statusBox: {
    marginTop: 10,
    borderRadius: 11,
    borderWidth: 1,
    padding: 10,
  },
  statusBoxHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  statusBoxTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  statusBoxBadge: { fontSize: 11, fontWeight: '800', flexShrink: 1 },
  statusBoxText: { fontSize: 12, color: Colors.inkPrimary, lineHeight: 17 },
  statusSourceLink: { fontSize: 11.5, fontWeight: '700', color: Colors.accent, textDecorationLine: 'underline' },

  opinionMiniBox: {
    marginTop: 10,
    backgroundColor: Colors.bgCanvas,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
    padding: 9,
  },
  opinionMiniTitle: { fontSize: 11, fontWeight: '800', color: Colors.teal, textTransform: 'uppercase' },
  opinionMiniText: { fontSize: 12, color: Colors.inkPrimary, marginTop: 2, lineHeight: 17 },

  metricsBox: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
    overflow: 'hidden',
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSoft,
    backgroundColor: 'transparent',
  },
  metricRowWin: { backgroundColor: Colors.emeraldSoft },
  metricLabel: { fontSize: 12.5, color: Colors.inkSecondary, fontWeight: '600', flexShrink: 0, maxWidth: '55%' },
  // a long value (e.g. a critic's score with the publication) wraps onto more lines instead of running off the card
  metricValWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, marginLeft: 10, justifyContent: 'flex-end' },
  metricVal: { fontSize: 13, fontWeight: '800', color: Colors.inkPrimary, flexShrink: 1, textAlign: 'right' },
  metricValWin: { color: Colors.emerald },

  noteBox: {
    marginTop: 12,
    backgroundColor: Colors.bgWarm,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noteTitle: { fontSize: 11, fontWeight: '800', color: Colors.teal, textTransform: 'uppercase' },
  noteBody: { fontSize: 12.5, color: Colors.inkPrimary, marginTop: 2, lineHeight: 18 },

  ctaRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E8501A',
    paddingVertical: 11,
    borderRadius: 999,
  },
  btnPrimaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  btnDark: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.navy,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 999,
  },
  btnDarkText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  btnOutline: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.accentSoft,
    paddingVertical: 10,
    borderRadius: 999,
  },
  btnOutlineText: { color: Colors.accentDark, fontSize: 13, fontWeight: '700' },

  emptyBox: { padding: 36, alignItems: 'center' },
  emptyText: { color: Colors.inkMuted, fontSize: 14, textAlign: 'center' },

  modalWrap: { flex: 1, backgroundColor: Colors.bgCanvas, paddingTop: 14 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSoft,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: Colors.inkPrimary },
  modalClose: { padding: 4 },
  modalSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    height: 46,
    backgroundColor: Colors.bgWhite,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalInput: { flex: 1, height: 46, paddingVertical: 0, fontSize: 16, color: Colors.inkPrimary },
  modalScopeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 16, paddingVertical: 10 },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    paddingHorizontal: 10.5,
    borderRadius: 999,
    backgroundColor: Colors.bgWhite,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scopeChipActive: { backgroundColor: '#E8501A', borderColor: Colors.accent },
  scopeChipText: { fontSize: 14, fontWeight: '700', color: Colors.inkSecondary },
  scopeChipTextActive: { color: Colors.accentInk },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSoft,
  },
  pickerItemSelected: { backgroundColor: Colors.accentSoft },
  pickerThumb: { width: 72, height: 54, borderRadius: 12, backgroundColor: Colors.bgCanvas },
  pickerName: { fontSize: 16.5, fontWeight: '700', color: Colors.inkPrimary },
  pickerLoc: { fontSize: 14, color: Colors.inkSecondary, marginTop: 2 },
  // every score is a big orange number, as in the brand list on Insights
  pickerScoreText: { fontSize: 20, fontWeight: '900' },
});

export default lazyTab(withRailShortcuts(withSimple('compare', CompareScreen, SimpleCompare, (p) => (p.a && p.b ? `${p.a}|${p.b}|${p.c ?? ''}` : ''))), ComparePlaceholder);
