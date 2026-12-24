import { AICompareVerdict } from '../../../components/AIInsightCard';
import { AwardLink } from '../../../components/AwardLink';
import { awardShortLabel } from '../../../lib/awards';
import { countryFilter } from '../../../lib/countrySearch';
import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import { Image } from '../../../components/SafeImage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildCompareInsights, type CompareInsight } from '../../../lib/compareInsights';
import { loadGuestRanks } from '../../../lib/ranks';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PressableBounce } from '../../../components/Motion';
import { Text, TextInput } from '../../../lib/TText';
import { BrandPlate } from '../../../components/BrandPlate';
import { CompareMapCard } from '../../../components/CompareMapSheet';
import { ShareCardModal } from '../../../components/ShareCardModal';
import { getHotelVideoUrl, openExternalUrl } from '../../../lib/api';
import { BRAND } from '../../../lib/brand';
import { resolveHotelPhotoSource, sharpHotelPhoto } from '../../../lib/bundledMedia';
import { sharpPhotoUri } from '../../../lib/collections';
import { useScreenStatusBar } from '../../../lib/useScreenStatusBar';
import {
  getBestMonths,
  getBrandCategories,
  getGuestProfile,
  getPartnerPrograms,
  getVerifiedRoomTip,
} from '../../../lib/insights';
import { formatPersonalScore, useAdaptiveLayout, useFoldablePosture } from '../../../lib/layout';
import { lightImpact } from '../../../lib/haptics';
import { formatCriticSlot, getPropertyStatusMeta } from '../../../lib/propertyStatus';
import { computeStayOdds, getTonePalette, getTripAdvisorUrl, isVisitedProperty } from '../../../lib/scoring';
import { buildStayOddsPick } from '../../../lib/pick';
import { useStayOdds } from '../../../lib/store';
import { Fonts, useThemeColors, type ThemePalette } from '../../../lib/theme';
import { useLocalPriceRange } from '../../../lib/localPriceRange';
import type { Hotel } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { withRailShortcuts } from '../../../components/RailShortcuts';
import { t } from '../../../lib/i18n';
import { dkTone } from '../../../lib/appearance';
import { useSheetTop } from '../../../lib/useSheetTop';

type PickerTarget = 'A' | 'B' | 'C' | null;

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
const PCT_ORANGE = '#E8501A';
const PCT_QUIET = '#DDD0C1';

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

function CompareScreen() {
  const sheetTop = useSheetTop();
  const router = useRouter();
  const params = useLocalSearchParams<{ a?: string; b?: string; c?: string }>();
  const { colors, isDark } = useThemeColors();
  // dark clock on this cream page: 'auto' follows the phone, so with the phone in Dark and StayOdds in Light it was white
  // on cream (Oliver 24 Dec 2026)
  const [mapOpen, setMapOpen] = useState(false); // light clock over the comparison map
  useScreenStatusBar(isDark || mapOpen ? 'light' : 'dark');
  // every box on Compare follows Light / Dark (QA 12 Dec 2026: white stats table with near-white text in dark mode)
  const Colors = colors;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const localPrice = useLocalPriceRange();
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
  // three hotels need the longer button row too (folded Duo: the title broke into "Compar e 3 Stays")
  const stackHeader = compareWinW < 600 && (fontScale > 1.1 || Boolean(compareC));
  // Measured width of the cards row. Cards get an explicit width when side by side, because on
  // Android a long unbroken line inside a card could stop flex from shrinking it and push the
  // second hotel off screen.
  const [gridWidth, setGridWidth] = useState(0);
  const [genInsights, setGenInsights] = useState<CompareInsight[] | null>(null);

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerScope, setPickerScope] = useState<'all' | 'visited' | 'global' | 'saved'>('all');
  const [inlineSearchA, setInlineSearchA] = useState('');
  const [inlineSearchB, setInlineSearchB] = useState('');
  const [inlineSearchC, setInlineSearchC] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showMatchups, setShowMatchups] = useState(false);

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
    if (paramA && hotels.some((h) => h.id === paramA) && paramA !== compareA) {
      setCompareA(paramA);
    }
    if (paramB && hotels.some((h) => h.id === paramB) && paramB !== compareB) {
      setCompareB(paramB);
    }
    if (paramC && hotels.some((h) => h.id === paramC) && paramC !== compareC) {
      setCompareC(paramC);
    }
  }, [params.a, params.b, params.c, hotels]);

  const hotelA = useMemo(
    () => hotels.find((h) => h.id === compareA) || hotels[0] || null,
    [hotels, compareA]
  );
  const hotelB = useMemo(
    () =>
      hotels.find((h) => h.id === compareB) ||
      hotels.find((h) => h.id !== hotelA?.id) ||
      hotels[1] ||
      null,
    [hotels, compareB, hotelA]
  );
  const hotelC = useMemo(
    () => (compareC ? hotels.find((h) => h.id === compareC) || null : null),
    [hotels, compareC]
  );
  const isThreeWay = Boolean(hotelC);
  const mapHotels = useMemo(() => [hotelA, hotelB, hotelC].filter((h): h is Hotel => Boolean(h)), [hotelA, hotelB, hotelC]);
  // new hotels picked: clear the old insights
  useEffect(() => setGenInsights(null), [hotelA?.id, hotelB?.id, hotelC?.id]);

  const oddsA = useMemo(() => (hotelA ? computeStayOdds(hotelA) : null), [hotelA]);
  const oddsB = useMemo(() => (hotelB ? computeStayOdds(hotelB) : null), [hotelB]);
  const oddsC = useMemo(() => (hotelC ? computeStayOdds(hotelC) : null), [hotelC]);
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

  const handleToggleThreeWay = () => {
    lightImpact();
    if (compareC) {
      setCompareC(null);
      setInlineSearchC('');
      return;
    }
    const candidate =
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
    if (pickerTarget === 'A') setCompareA(id);
    else if (pickerTarget === 'B') setCompareB(id);
    else if (pickerTarget === 'C') setCompareC(id);
    setPickerTarget(null);
    setPickerQuery('');
  };

  const renderMetricRow = (
    label: string,
    valA: number | null | undefined,
    valB: number | null | undefined,
    displayA: string,
    displayB: string,
    side: 'A' | 'B' | 'C',
    valC?: number | null | undefined,
    displayC?: string
  ) => {
    const entries: { s: 'A' | 'B' | 'C'; v: number }[] = [
      { s: 'A', v: valA != null && !Number.isNaN(valA) ? valA : -1 },
      { s: 'B', v: valB != null && !Number.isNaN(valB) ? valB : -1 },
    ];
    if (isThreeWay) {
      entries.push({ s: 'C', v: valC != null && !Number.isNaN(valC) ? valC : -1 });
    }
    const valid = entries.filter((e) => e.v >= 0);
    const maxV = valid.length >= 2 ? Math.max(...valid.map((e) => e.v)) : -1;
    const topCount = valid.filter((e) => e.v === maxV).length;
    const curVal = entries.find((e) => e.s === side)?.v ?? -1;
    const wins = valid.length >= 2 && topCount === 1 && curVal === maxV;
    const display = side === 'A' ? displayA : side === 'B' ? displayB : displayC || '—';

    return (
      <View style={[styles.metricRow, { borderBottomColor: sc.border }, wins && { backgroundColor: isDark ? dkTone('#32221A') : '#FFF1E8' }]}>
        <Text style={[styles.metricLabel, { color: sc.sub }]}>{label}</Text>
        <View style={styles.metricValWrap}>
          {wins && <Ionicons name="star" size={12} color={sc.orange} />}
          <Text style={[styles.metricVal, { color: sc.ink }, wins && { color: sc.deep, fontWeight: '800' }]}>{display}</Text>
        </View>
      </View>
    );
  };

  const compareOddsVals = [oddsA?.greatStayOdds, oddsB?.greatStayOdds, isThreeWay ? oddsC?.greatStayOdds : null].filter(
    (v): v is number => v != null
  );
  const topCompareOdds = compareOddsVals.length >= 2 ? Math.max(...compareOddsVals) : null;
  const topCompareTies = topCompareOdds != null ? compareOddsVals.filter((v) => v === topCompareOdds).length : 0;

  const renderSelectorBlock = (
    side: 'A' | 'B' | 'C',
    selected: Hotel | null,
    selectedOdds: ReturnType<typeof computeStayOdds> | null,
    _query: string,
    _setQuery: (v: string) => void,
    _matches: Hotel[],
    size: 'winner' | 'other' | 'even' = 'even'
  ) => {
    const isLeading =
      topCompareOdds != null &&
      topCompareTies === 1 &&
      selectedOdds?.greatStayOdds === topCompareOdds;
    const nameAbove = size === 'winner' && !isSplitScreen;
    const pctSize = size === 'winner' ? (isSplitScreen ? 84 : 68) : size === 'other' ? (isSplitScreen ? 44 : 38) : isSplitScreen ? 54 : 46;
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
          {selected ? selected.name : `Tap to pick Hotel ${side}`}
        </Text>
      </>
    );
    return (
      <PressableBounce scaleTo={0.97} wrapStyle={size === 'winner' ? { alignSelf: 'stretch' } : { flex: 1 }}
        onPress={() => {
          lightImpact();
          setPickerTarget(side);
        }}
        style={({ pressed }) => [
          {
            flex: 1,
            // stacked: the winner is the big one, so it is plain at a glance (Oliver 24 Dec 2026)
            minHeight: size === 'winner' ? (isSplitScreen ? 236 : 218) : size === 'other' ? (isSplitScreen ? 150 : 122) : isSplitScreen ? 190 : 164,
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
        accessibilityLabel={`Change Hotel ${side}`}
      >
        {selected ? (
          <Image
            // right across the screen: the full-size original from the hotel's photo host, over our 800 px copy
            {...sharpHotelPhoto(selected.id, selected.thumbnail, sharpPhotoUri(selected.id, true))}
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
            <View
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
                {isLeading ? '★ LEADER' : `HOTEL ${side} · Change`}
              </Text>
              <Ionicons name="chevron-down" size={12} color="#FFFFFF" />
            </View>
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
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {nameAbove ? null : name}
              <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12.5, lineHeight: 17, fontWeight: '600', marginTop: 2, marginBottom: nameAbove ? 8 : 0 }}>
                {selected ? `${selected.location}, ${selected.country}` : `Search ${hotels.length ? hotels.length.toLocaleString('en-GB') + ' ' : ''}luxury hotels`}
              </Text>
            </View>
            {selectedOdds?.greatStayOdds != null ? (
              <Text
                maxFontSizeMultiplier={1.2}
                accessibilityLabel={`${selectedOdds.greatStayOdds}% StayOdds`}
                style={{
                  // the same rule as the share card: orange for the best, quiet for the ones it beat (all orange when level)
                  color: topCompareTies === 1 && !isLeading ? PCT_QUIET : PCT_ORANGE,
                  fontSize: pctSize,
                  lineHeight: pctSize,
                  fontWeight: '900',
                  letterSpacing: size === 'winner' ? -3 : -1.5,
                  textShadowColor: 'rgba(0,0,0,0.55)',
                  textShadowOffset: { width: 0, height: 2 },
                  textShadowRadius: 10,
                }}
              >
                {selectedOdds.greatStayOdds}%
              </Text>
            ) : null}
          </View>
        </View>
      </PressableBounce>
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
    const isQuietContender = winnersWithMax.length === 1 && winnersWithMax[0].id !== hotel.id;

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
          isSplitScreen && !isThreeWay && styles.vsCardHalf,
          isSplitScreen && !isThreeWay && gridWidth > 0
            ? { width: (gridWidth - 2 * horizontalPadding - splitGap) / 2 }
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
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <Text
              style={{
                fontSize: 48,
                fontWeight: '900',
                color: isQuietContender ? sc.quiet : sc.orange,
                letterSpacing: -2.2,
                lineHeight: 50,
              }}
            >
              {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
            </Text>
            <View style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: sc.deep }}>{o.statusBadge}</Text>
            </View>
          </View>

          <Text style={{ fontSize: 19, fontWeight: '800', color: sc.ink, lineHeight: 23, letterSpacing: -0.3 }}>
            {hotel.name}
          </Text>
          <Text style={{ fontSize: 12.5, color: sc.sub, lineHeight: 17 }}>
            {[hotel.location, hotel.country].filter(Boolean).join(", ")}
            {hotel.priceRange ? ` · ${localPrice(hotel.priceRange)}` : ''}
            {brandInfo.primaryBrand !== 'Independent & Boutique'
              ? ` · ${brandInfo.primaryBrand}`
              : ''}
          </Text>

          {/* Crisp Pure-White Fact Pills (ShareCardV2 Signature) */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 8 }}>
            {o.verifiedGuest ? (
              <View style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: sc.ink }}>
                  <Text style={{ fontWeight: '800', color: sc.deep }}>
                    {o.verifiedGuest.rating.toFixed(1)}/{o.verifiedGuest.scale}
                  </Text>{' '}
                  Guests
                </Text>
              </View>
            ) : null}
            <View style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: sc.ink }}>
                ☀ {bestMonths.shortLabel}
              </Text>
            </View>
            {o.officialAwards[0]?.label ? (
              <AwardLink award={o.officialAwards[0]} style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: sc.deep }}>
                  {awardShortLabel(o.officialAwards[0])}
                </Text>
              </AwardLink>
            ) : null}
            {partnerInfo.preferredProgram ? (
              <View style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: sc.deep }}>✨ {partnerInfo.preferredProgram}</Text>
              </View>
            ) : null}
            {guestProfile.badgeLabel ? (
              <View style={{ backgroundColor: sc.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: sc.sub }}>{guestProfile.badgeLabel}</Text>
              </View>
            ) : null}
          </View>

          {/* Property Status & Works Strip */}
          <View style={[styles.statusBox, { backgroundColor: sc.pill, borderColor: statusBorder }]}>
            <View style={styles.statusBoxHead}>
              <Text style={[styles.statusBoxTitle, { color: statusInk }]}>PROPERTY STATUS &amp; WORKS</Text>
              <Text style={[styles.statusBoxBadge, { color: statusInk }]}>{st.badge}</Text>
            </View>
            <Text style={[styles.statusBoxText, { color: sc.sub }]}>{st.shortSummary}</Text>
            {st.sourceUrl ? (
              <Pressable accessibilityRole="button" onPress={() => openExternalUrl(st.sourceUrl)} style={{ marginTop: 4 }}>
                <Text style={styles.statusSourceLink}>Verified source ↗</Text>
              </Pressable>
            ) : null}
          </View>

          {/* Opinion Gap Callout */}
          <View style={[styles.opinionMiniBox, { backgroundColor: sc.pill, borderColor: sc.border }]}>
            <Text style={[styles.opinionMiniTitle, { color: sc.ink }]}>{o.opinionGap.title}</Text>
            <Text style={[styles.opinionMiniText, { color: sc.sub }]}>{o.opinionGap.headline}</Text>
          </View>

          <View style={[styles.metricsBox, { backgroundColor: sc.pill, borderColor: sc.border }]}>
            {renderMetricRow(
              o.scoreTrack === 'verified' ? 'StayOdds (Uncharted Verified)' : o.scoreTrackLabel,
              oddsA?.greatStayOdds,
              oddsB?.greatStayOdds,
              oddsA?.greatStayOdds != null ? `${oddsA.greatStayOdds}%` : 'Live',
              oddsB?.greatStayOdds != null ? `${oddsB.greatStayOdds}%` : 'Live',
              side,
              oddsC?.greatStayOdds,
              oddsC?.greatStayOdds != null ? `${oddsC.greatStayOdds}%` : 'Live'
            )}
            {renderMetricRow(
              'My Stay',
              oddsA?.firstHand ? oddsA.ours100 : null,
              oddsB?.firstHand ? oddsB.ours100 : null,
              oddsA?.personalScoreLabel || (oddsA?.visited ? 'Filmed (Unscored)' : 'Not Visited'),
              oddsB?.personalScoreLabel || (oddsB?.visited ? 'Filmed (Unscored)' : 'Not Visited'),
              side,
              oddsC?.firstHand ? oddsC.ours100 : null,
              oddsC?.personalScoreLabel || (oddsC?.visited ? 'Filmed (Unscored)' : 'Not Visited')
            )}
            {renderMetricRow(
              'Guest & Critic Consensus',
              oddsA?.marketOdds,
              oddsB?.marketOdds,
              oddsA?.marketOdds != null ? `${oddsA.marketOdds}%` : '—',
              oddsB?.marketOdds != null ? `${oddsB.marketOdds}%` : '—',
              side,
              oddsC?.marketOdds,
              oddsC?.marketOdds != null ? `${oddsC.marketOdds}%` : '—'
            )}
            {renderMetricRow(
              'Critics / Other Reviews',
              oddsA?.critic100,
              oddsB?.critic100,
              oddsA ? formatCriticSlot(oddsA).full : 'None listed',
              oddsB ? formatCriticSlot(oddsB).full : 'None listed',
              side,
              oddsC?.critic100,
              oddsC ? formatCriticSlot(oddsC).full : 'None listed'
            )}
            {renderMetricRow(
              'Guest Reviews',
              oddsA?.guest100,
              oddsB?.guest100,
              oddsA?.verifiedGuest
                ? `${oddsA.verifiedGuest.rating.toFixed(1)} / ${oddsA.verifiedGuest.scale}`
                : 'Live Google',
              oddsB?.verifiedGuest
                ? `${oddsB.verifiedGuest.rating.toFixed(1)} / ${oddsB.verifiedGuest.scale}`
                : 'Live Google',
              side,
              oddsC?.guest100,
              oddsC?.verifiedGuest
                ? `${oddsC.verifiedGuest.rating.toFixed(1)} / ${oddsC.verifiedGuest.scale}`
                : 'Live Google'
            )}
            {(oddsA?.firstHand || oddsB?.firstHand || (isThreeWay && oddsC?.firstHand)) ? (
              <>
                {renderMetricRow(
                  'Rooms & Villas',
                  oddsA?.firstHand ? hotelA?.scores?.rooms : null,
                  oddsB?.firstHand ? hotelB?.scores?.rooms : null,
                  oddsA?.firstHand && hotelA?.scores?.rooms != null ? `${formatPersonalScore(hotelA.scores.rooms)} / 5` : '—',
                  oddsB?.firstHand && hotelB?.scores?.rooms != null ? `${formatPersonalScore(hotelB.scores.rooms)} / 5` : '—',
                  side,
                  oddsC?.firstHand ? hotelC?.scores?.rooms : null,
                  oddsC?.firstHand && hotelC?.scores?.rooms != null ? `${formatPersonalScore(hotelC.scores.rooms)} / 5` : '—'
                )}
                {renderMetricRow(
                  'Service',
                  oddsA?.firstHand ? hotelA?.scores?.service : null,
                  oddsB?.firstHand ? hotelB?.scores?.service : null,
                  oddsA?.firstHand && hotelA?.scores?.service != null ? `${formatPersonalScore(hotelA.scores.service)} / 5` : '—',
                  oddsB?.firstHand && hotelB?.scores?.service != null ? `${formatPersonalScore(hotelB.scores.service)} / 5` : '—',
                  side,
                  oddsC?.firstHand ? hotelC?.scores?.service : null,
                  oddsC?.firstHand && hotelC?.scores?.service != null ? `${formatPersonalScore(hotelC.scores.service)} / 5` : '—'
                )}
                {renderMetricRow(
                  'Value for Money',
                  oddsA?.firstHand ? hotelA?.scores?.value : null,
                  oddsB?.firstHand ? hotelB?.scores?.value : null,
                  oddsA?.firstHand && hotelA?.scores?.value != null ? `${formatPersonalScore(hotelA.scores.value)} / 5` : '—',
                  oddsB?.firstHand && hotelB?.scores?.value != null ? `${formatPersonalScore(hotelB.scores.value)} / 5` : '—',
                  side,
                  oddsC?.firstHand ? hotelC?.scores?.value : null,
                  oddsC?.firstHand && hotelC?.scores?.value != null ? `${formatPersonalScore(hotelC.scores.value)} / 5` : '—'
                )}
              </>
            ) : null}
            <View style={[styles.metricRow, { borderBottomColor: sc.border }]}>
              <Text style={[styles.metricLabel, { color: sc.sub }]}>{t("Best Dry Months")}</Text>
              <Text style={[styles.metricVal, { color: sc.ink }]}>☀ {bestMonths.shortLabel}</Text>
            </View>
            {hotel.priceRange ? (
              <View style={[styles.metricRow, { borderBottomColor: sc.border }]}>
                <Text style={[styles.metricLabel, { color: sc.sub }]}>Indicative Price Tier</Text>
                <Text style={[styles.metricVal, { color: sc.ink }]}>{localPrice(hotel.priceRange)}</Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.noteBox, { backgroundColor: isDark ? sc.bg : Colors.bgWarm, borderColor: sc.border }]}>
            <Text style={styles.noteTitle}>How StayOdds % Is Calculated</Text>
            <Text style={styles.noteBody}>{o.equationSummary}</Text>
            {roomTip ? (
              <>
                <Text style={[styles.noteTitle, { marginTop: 8, color: sc.deep }]}>🛏️ First-Hand Room Tip</Text>
                <Text style={styles.noteBody}>{roomTip}</Text>
              </>
            ) : null}
            {/* the price already has its own row in the table above */}
            {o.keyFacts.filter((kf) => kf.label !== 'Price Tier').length > 0 ? (
              <View style={{ marginTop: 8, gap: 4 }}>
                <Text style={[styles.noteTitle, { color: sc.sub }]}>Verified Key Facts</Text>
                {o.keyFacts.filter((kf) => kf.label !== 'Price Tier').slice(0, 3).map((kf) => (
                  <Text key={kf.label} style={styles.noteBody}>
                    <Text style={{ fontWeight: '700' }}>{kf.label}: </Text>
                    {kf.value}
                  </Text>
                ))}
              </View>
            ) : null}
            {hotel.watchOut ? (
              <>
                <Text style={[styles.noteTitle, { marginTop: 8, color: Colors.amber }]}>{t("Watch-Out")}</Text>
                <Text style={styles.noteBody}>{t(hotel.watchOut)}</Text>
              </>
            ) : null}
          </View>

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
              paddingVertical: 4,
              paddingHorizontal: 9,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: sc.border,
              backgroundColor: sc.pill,
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: '600', color: sc.muted }}>TripAdvisor</Text>
            <Ionicons name="open-outline" size={11.5} color={sc.muted} />
          </PressableBounce>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.sand }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 36 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      >
        <View style={[styles.arenaHeader, { backgroundColor: colors.sand, paddingHorizontal: horizontalPadding, paddingBottom: 10 }]}>
          {/* Clean Single-Row Editorial Header */}
          {/* bigger text on a phone (Oliver 21 Dec, his mum's Pixel): the title wrapped to three lines beside the buttons, so
              the buttons move under the title instead */}
          <View style={[styles.arenaTitleRow, { alignItems: 'center', marginBottom: 14 }, stackHeader && { flexDirection: 'column', alignItems: 'flex-start', gap: 10 }]}>
            <View style={stackHeader ? { alignSelf: 'stretch' } : { flex: 1, minWidth: 0 }}>
              <Text style={[styles.arenaEyebrow, { color: sc.deep }]}>
                HEAD-TO-HEAD ARENA
              </Text>
              <Text style={[styles.arenaTitle, { color: sc.ink, fontFamily: Fonts.serifBold, marginBottom: 0 }]}>
                {isThreeWay ? 'Compare 3 Stays' : 'Compare Luxury Stays'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <PressableBounce scaleTo={0.94} accessibilityRole="button"
                onPress={handleToggleThreeWay}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: isThreeWay ? sc.bg : sc.pill,
                  borderWidth: 1,
                  borderColor: isThreeWay ? sc.orange : sc.border,
                }}
              >
                <Ionicons name={isThreeWay ? 'remove' : 'add'} size={14} color={sc.ink} />
                <Text style={{ color: sc.ink, fontSize: 12, fontWeight: '700' }}>
                  {isThreeWay ? '2 Hotels' : '3rd'}
                </Text>
              </PressableBounce>
              <Pressable hitSlop={8} accessibilityRole="button"
                onPress={handleSwap}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: sc.pill,
                  borderWidth: 1,
                  borderColor: sc.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                accessibilityLabel={t('Swap hotels')}
              >
                <Ionicons name="swap-horizontal" size={16} color={sc.ink} />
              </Pressable>
              <PressableBounce scaleTo={0.94} accessibilityRole="button"
                onPress={() => {
                  lightImpact();
                  setShowShareModal(true);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 13,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: sc.orange,
                }}
              >
                <Ionicons name="share-outline" size={14} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Share Card</Text>
              </PressableBounce>
            </View>
          </View>

          {/* Photo-First VS Stage */}
          <View style={{ position: 'relative' }}>
            {(() => {
              const slots = [
                { side: 'A' as const, h: hotelA, o: oddsA, q: inlineSearchA, set: setInlineSearchA, m: inlineMatchesA },
                { side: 'B' as const, h: hotelB, o: oddsB, q: inlineSearchB, set: setInlineSearchB, m: inlineMatchesB },
                ...(isThreeWay ? [{ side: 'C' as const, h: hotelC, o: oddsC, q: inlineSearchC, set: setInlineSearchC, m: inlineMatchesC }] : []),
              ];
              const draw = (x: (typeof slots)[number], size: 'winner' | 'other' | 'even') => (
                <React.Fragment key={x.side}>{renderSelectorBlock(x.side, x.h, x.o, x.q, x.set, x.m, size)}</React.Fragment>
              );
              const winner = topCompareTies === 1 ? slots.find((x) => x.o?.greatStayOdds === topCompareOdds) : undefined;
              // two hotels side by side stay the same size; stacked, the winner goes on top and bigger, and with room for it
              // the other two share a row, so the map and the comparison aren't pushed down the page
              if (!winner || (isSplitScreen && !isThreeWay)) {
                return (
                  <View style={[styles.selectorRow, isSplitScreen && !isThreeWay && { gap: splitGap }, (!isSplitScreen || isThreeWay) && styles.selectorCol]}>
                    {slots.map((x) => draw(x, 'even'))}
                  </View>
                );
              }
              const rest = slots.filter((x) => x !== winner);
              return (
                <View style={[styles.selectorRow, styles.selectorCol]}>
                  {draw(winner, 'winner')}
                  {isSplitScreen ? <View style={[styles.selectorRow, { gap: splitGap }]}>{rest.map((x) => draw(x, 'other'))}</View> : rest.map((x) => draw(x, 'other'))}
                </View>
              );
            })()}
            {isSplitScreen && !isThreeWay ? (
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
            ) : null}
          </View>

          {/* where they are, and which is closest to what (Oliver 24 Dec 2026) */}
          {mapHotels.length > 1 ? <CompareMapCard hotels={mapHotels} onOpenChange={setMapOpen} /> : null}

          {/* Hideable Curated Matchups Drawer */}
          <PressableBounce scaleTo={0.97} wrapStyle={{ marginTop: 12 }} accessibilityRole="button"
            onPress={() => {
              lightImpact();
              setShowMatchups((v) => !v);
            }}
            style={{
              marginTop: 0,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 15,
              backgroundColor: sc.pill,
              borderWidth: 1,
              borderColor: sc.border,
            }}
          >
            <Text style={{ color: sc.sub, fontSize: 12.5, fontWeight: '700', flex: 1 }}>
              ✨ Curated Matchups: FS Jimbaran vs St. Regis, W Maldives vs Soneva Jani and more
            </Text>
            <Text style={{ color: sc.orange, fontSize: 12, fontWeight: '800', marginLeft: 8 }}>
              {showMatchups ? 'Hide ▴' : 'Show ▾'}
            </Text>
          </PressableBounce>

          {showMatchups ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7, paddingTop: 10, paddingBottom: 2 }}
            >
              {[
                { label: 'FS Jimbaran vs St. Regis Bali', a: 'four-seasons-jimbaran', b: 'st-regis-bali' },
                { label: 'W Maldives vs Soneva Jani', a: 'w-maldives', b: 'soneva-jani' },
                { label: "The Sira vs TA'AKTANA", a: 'the-sira-lombok', b: 'taaktana-labuan-bajo' },
                { label: 'Capella Bangkok vs Aman Tokyo', a: 'capella-bangkok', b: 'aman-tokyo' },
                { label: 'Amanzoe vs FS Astir Palace', a: 'amanzoe', b: 'four-seasons-astir-palace-athens' },
              ].map((m) => (
                <PressableBounce scaleTo={0.94} accessibilityRole="button"
                  key={m.label}
                  onPress={() => {
                    lightImpact();
                    if (hotels.some((x) => x.id === m.a) && hotels.some((x) => x.id === m.b)) {
                      setCompareA(m.a);
                      setCompareB(m.b);
                      setCompareC(null);
                      setShowMatchups(false);
                    }
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: sc.bg,
                    borderWidth: 1,
                    borderColor: sc.border,
                  }}
                >
                  <Text style={{ color: sc.ink, fontSize: 12, fontFamily: Fonts.sansSemi, fontWeight: '700' }}>{m.label}</Text>
                </PressableBounce>
              ))}
            </ScrollView>
          ) : null}
        </View>

        {/* Option A Compact No-Image Winner Verdict Strip */}
        {pick ? (() => {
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
          const margin =
            isClearWin && runnerEntry?.odds.greatStayOdds != null && winEntry?.odds.greatStayOdds != null
              ? winEntry.odds.greatStayOdds - runnerEntry.odds.greatStayOdds
              : null;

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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                <View style={{ alignItems: 'flex-start' }}>
                  <Text
                    style={{
                      fontSize: 38,
                      fontWeight: '900',
                      color: sc.orange,
                      letterSpacing: -1.8,
                      lineHeight: 40,
                    }}
                  >
                    {winEntry?.odds.greatStayOdds != null ? `${winEntry.odds.greatStayOdds}%` : '—'}
                  </Text>
                  {margin != null && margin > 0 ? (
                    <View style={{ backgroundColor: sc.orange, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, marginTop: 2 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>+{margin} pts ahead</Text>
                    </View>
                  ) : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.9, color: sc.deep, textTransform: 'uppercase' }}>
                    {isClearWin ? '★ STAYODDS PICK' : '★ CLOSE CALL'}
                  </Text>
                  {/* two lines for the name and three for the reason: one line cut them to "TA'AKTANA, a Lu…" and
                      "91% for T…" (QA 12 Dec 2026) */}
                  <Text style={{ fontSize: 16, fontWeight: '800', color: sc.ink, lineHeight: 20 }}>
                    {isClearWin && winEntry ? winEntry.hotel.name : pick.title}
                  </Text>
                  {pick.why[0] ? (
                    <Text style={{ fontSize: 12.5, color: sc.sub, marginTop: 2, lineHeight: 17 }}>
                      {pick.why[0]}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* a round link button, so the pick's name and reason get the width (the "Copy Link" pill squeezed them) */}
              <Pressable accessibilityRole="button"
                accessibilityLabel={t(copiedLink ? 'Copied' : 'Copy Link')}
                onPress={handleShareVsLink}
                hitSlop={6}
                style={{
                  width: 40,
                  height: 40,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 20,
                  backgroundColor: copiedLink ? '#16A34A' : sc.pill,
                  borderWidth: 1,
                  borderColor: copiedLink ? '#16A34A' : sc.border,
                }}
              >
                <Ionicons name={copiedLink ? 'checkmark' : 'link-outline'} size={18} color={copiedLink ? '#FFFFFF' : sc.ink} />
              </Pressable>
            </View>
          );
        })() : null}

        {hotelA && hotelB ? (
          <View style={{ marginHorizontal: horizontalPadding }}>
            <AICompareVerdict a={hotelA} b={hotelB} sc={sc} />
          </View>
        ) : null}
        {hotelA && hotelB ? (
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
                <View style={{ gap: 8, marginTop: 4 }}>
                  {genInsights.map((g) => (
                    <View
                      key={g.title}
                      style={[
                        styles.genRow,
                        {
                          backgroundColor: sc.pill,
                          borderRadius: 14,
                          padding: 11,
                          marginBottom: 0,
                        },
                      ]}
                    >
                      <Text style={styles.genIcon}>{g.icon}</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.genTitle, { color: sc.ink }]}>{g.title}</Text>
                        <Text style={[styles.genText, { color: sc.sub }]}>{g.text}</Text>
                      </View>
                    </View>
                  ))}
                </View>
                <Text style={[styles.pickFoot, { color: sc.muted, marginTop: 10 }]}>Worked out from the guest reviews, critics, our stays, awards, prices and seasons on StayOdds. Nothing is estimated.</Text>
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

        {hotelA && hotelB && oddsA && oddsB ? (
          <View
            onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            style={[
              styles.vsGrid,
              isSplitScreen && !isThreeWay ? [styles.vsGridRow, { gap: splitGap }] : styles.vsGridCol,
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
      </ScrollView>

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

      <Modal
        visible={pickerTarget !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerTarget(null)}
      >
        <View style={[styles.modalWrap, Platform.OS === 'android' ? { paddingTop: sheetTop + 12 } : null]}>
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
              autoFocus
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
                ['visited', 'First-Hand'],
                ['global', 'Global'],
                ['saved', `♥ Saved (${shortlist.length})`],
              ] as const
            ).map(([key, label]) => (
              <Pressable accessibilityRole="button"
                key={key}
                style={[styles.scopeChip, pickerScope === key && styles.scopeChipActive]}
                onPress={() => setPickerScope(key)}
              >
                <Text style={[styles.scopeChipText, pickerScope === key && styles.scopeChipTextActive]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>

          <FlatList
            data={pickerList}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>
                  No hotels matched &ldquo;{pickerQuery.trim()}&rdquo;. Try clearing your search or switching tabs.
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
                      {[item.location, item.country].filter(Boolean).join(", ")} · {o.tierLabel}
                    </Text>
                  </View>
                  <View style={styles.pickerScorePill}>
                    <Text style={styles.pickerScoreText}>
                      {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                    </Text>
                  </View>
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
  pickBox: { marginTop: 4, marginBottom: 14, padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderTopWidth: 4, borderTopColor: '#0B7A7A' },
  pickEyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, color: '#0B7A7A', marginBottom: 4 },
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
    backgroundColor: Colors.accent,
    borderWidth: 1,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.accent,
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
    backgroundColor: Colors.accent,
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
  sidePillA: { backgroundColor: Colors.accent },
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
    backgroundColor: Colors.accent,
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
    paddingVertical: 10,
    backgroundColor: Colors.bgWhite,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalInput: { flex: 1, fontSize: 14, color: Colors.inkPrimary },
  modalScopeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  scopeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Colors.bgWhite,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  scopeChipActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  scopeChipText: { fontSize: 12, fontWeight: '700', color: Colors.inkSecondary },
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
  pickerThumb: { width: 52, height: 42, borderRadius: 8, backgroundColor: Colors.bgCanvas },
  pickerName: { fontSize: 14.5, fontWeight: '700', color: Colors.inkPrimary },
  pickerLoc: { fontSize: 12, color: Colors.inkMuted, marginTop: 2 },
  pickerScorePill: {
    backgroundColor: Colors.charcoal,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pickerScoreText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
});

export default lazyTab(withRailShortcuts(CompareScreen), ComparePlaceholder);
