import { galleryWithoutHero } from '../lib/heroPhotos';
import { visitFullPage } from '../lib/simpleHome';
import { TwoColumns } from './TwoColumns';
import { useHotelYear } from '../lib/priceYear';
import { AwardLink } from './AwardLink';
import { awardListHref, awardListIdOf, awardShortLabel } from '../lib/awards';
import { fmtNum } from '../lib/format';
import { TipBubble } from './TipBubble';
import { useIsFoldable } from '../lib/tips';
import { FeatureTip } from './FeatureTip';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from './SafeImage';
import { useIsFocused, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { recordHotelView } from '../lib/recentHotels';
import { Alert, BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PressableBounce } from './Motion';
import { Text } from '../lib/TText';
import { pinHotelToWidget, pinnedWidgetHotels, unpinHotelFromWidget } from '../lib/widgetSync';
import { ScoreRing } from './ScoreRing';
import { useSafeAreaInsets } from '../lib/safeArea';
import { showDirections } from '../lib/directionsSheet';
import { fetchLiveGoogleRating, getHotelVideoUrl, LiveGoogleRating, openExternalUrl } from '../lib/api';
import { BRAND } from '../lib/brand';
import { resolveHotelPhotoSource, sharpHotelPhoto } from '../lib/bundledMedia';
import { sharpPhotoUri } from '../lib/collections';
import {
  getBestMonths,
  getBrandCategories,
  getGuestProfile,
  getPartnerPrograms,
  getRoomTipInfo,
} from '../lib/insights';
import { formatPersonalScore, FOLD_DIVISION_BAND, useFoldablePosture } from '../lib/layout';
import { lightImpact } from '../lib/haptics';
import { makeHotelPostcard, postcardAvailable } from '../lib/postcard';
import { routes } from '../lib/nav';
import { Alternative, HotelExtras, HotelRanks, NearbyHotel, loadGuestRanks, ordinal, RankEntry } from '../lib/ranks';
import { getPropertyStatusMeta } from '../lib/propertyStatus';
import { computeStayOdds, getTonePalette, getTripAdvisorUrl, isScoreUnverified } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Colors, Fonts, useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { ShareCardModal } from './ShareCardModal';
import { ShortlistModal } from './ShortlistModal';
import { InlineVideo } from './video/InlineVideo';
import { ShortsShelf } from './video/ShortsShelf';
import { shortsForHotel } from '../lib/hotelShorts';
import { StayedHere } from './StayedHere';
import { WhenBox } from './WhenBox';
import { PerksYearCard } from './PerksYearCard';
import { PriceYearCard } from './PriceYearCard';
import { WeatherYearCard } from './WeatherYearCard';
import { InsightBox } from './InsightBox';
import { VisitNowBar } from './VisitNowBar';
import { GapPanel, gapInfo } from './GapChip';
import { BrandPlate } from './BrandPlate';
import { brandLogoSource } from '../lib/widgetSync';
import { LookAroundCard } from './LookAroundCard';
import { dkBg, dkBorder, dkFg, darkStylesFor } from '../lib/darkStyles';
import { BarRow, Group, GuestRatings, ScoreTiles, LinkRow, TakeawayRow, TextRow, type GuestSite, type SectionColors } from './HotelSections';
import { t } from '../lib/i18n';
import { exactDatesKey, shortDate } from '../lib/dates';
import { RankListModal, rankListFor } from './RankListModal';
import { awayText, NearbyPlaces, useTopSights } from './NearbyPlaces';
import { ToolGrid } from './FullPage';
import { HotelPhotoWall, HotelWallBand, HotelWallStrip, type Photo, type WallTopic } from './HotelPhotoWall';
import { monthLong, todayIso, useGuideMoney, weekSpan } from '../lib/priceYear';
import { addDays, extremes } from '../lib/priceYearMath';
import { showTemp } from '../lib/temperature';
import { useHotelClimate } from '../lib/climateYear';
import { PhotoViewerModal } from './PhotoViewerModal';
import { getTripadvisor } from '../lib/tripadvisor';
import { dkTone } from '../lib/appearance';
import { noteGoodMoment } from '../lib/nearby';
import { AIInsightCard } from './AIInsightCard';
import { WhyThisScore } from './WhyThisScore';

const formatTaDate = (d: string) => {
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** the page's tabs on an open folding phone */
type SpreadTab = 'stay' | 'prices' | 'weather' | 'reviews' | 'nearby';

interface Props {
  hotel: Hotel;
  isSidePane?: boolean;
  /** beside a list: opens the same hotel on the whole screen */
  onFullScreen?: () => void;
  /** quick-date key to preselect, e.g. 'christmas' (from the Holidays screen) */
  when?: string;
  /** 1-Tap Split Compare trigger rendered in the dual-pane Explore detail header */
  onStartCompare?: () => void;
  comparingActive?: boolean;
  /** open folding phone: how to get from a tapped photo back to the wall of photos, or null on the wall itself */
  onInside?: (back: (() => void) | null) => void;
}

function ScoreBar({
  label,
  value,
  max,
  suffix,
  color,
  whole,
}: {
  label: string;
  value: number;
  max: number;
  suffix: string;
  color: string;
  whole?: boolean;
}) {
  const styles = useThemeColors().isDark ? darkStylesFor('hotel', lightStyles) : lightStyles;
  const pct = Math.max(4, Math.min(100, Math.round((value / max) * 100)));
  return (
    <View style={styles.barRow}>
      <View style={styles.barTop}>
        <Text style={styles.barLabel}>{label}</Text>
        <Text style={styles.barVal}>
          {whole ? formatPersonalScore(value) : value.toFixed(1)}
          {suffix}
        </Text>
      </View>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

// a short name for a rival in a button: its brand when the name carries it and the other rival isn't the same
// brand ("Four Seasons", "Kempinski"), otherwise the full name
function rivalShort(h: Hotel, other: Hotel): string {
  const b = (h.brand || '').trim();
  if (b && b.length > 2 && h.name.toLowerCase().includes(b.toLowerCase()) && (other.brand || '').trim().toLowerCase() !== b.toLowerCase()) return b;
  return h.name;
}

function RankScale({ title, r, onPress }: { title: string; r: RankEntry; onPress?: () => void }) {
  const dark = useThemeColors().isDark;
  const styles = dark ? darkStylesFor('hotel', lightStyles) : lightStyles;
  const pos = r.of <= 1 ? 0 : Math.round(((r.rank - 1) / (r.of - 1)) * 100);
  return (
    <Pressable style={{ marginTop: 12 }} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}>
      <Text style={styles.rankTitle}>
        {title} {/* brighter teal at night: the day teal was hard to read on the dark card (QA 12 Dec 2026) */}<Text style={{ color: dark ? '#2DD4BF' : Colors.accent }}>{ordinal(r.rank)} of {r.of}</Text>
        {onPress ? <Text style={styles.rankMore}>{`  ${t('See all')} ${r.of} ›`}</Text> : null}
      </Text>
      <View style={styles.rankTrack}>
        <View style={[styles.rankDot, { left: `${pos}%` }]} />
      </View>
      <View style={styles.rankFoot}>
        {/* two lines for a long name, and "Lowest" kept whole (it was "Namia River Retreat - Wellness Inclusive Resor…" over
            "Lowest:" / "87"; QA 12 Dec 2026, iPhone 17) */}
        <Text style={[styles.rankFootText, { flex: 1 }]} numberOfLines={2}>
          Top: {r.top} ({r.topScore})
        </Text>
        <Text style={[styles.rankFootText, { flexShrink: 0 }]}>Lowest: {r.low}</Text>
      </View>
    </Pressable>
  );
}

const DETAIL_TABS = [
  { key: 'scores', label: 'Scores', icon: 'stats-chart-outline', sub: 'Our stay, guests and critics', tip: 'Our filmed stay, guests and critics side by side, and how it ranks against hotels nearby' },
  { key: 'guests', label: 'What guests say', icon: 'chatbubble-outline', sub: 'What guests love and warn about', tip: 'What guests love, what to know, and every review source with how we weigh it' },
  { key: 'before', label: 'Before you book', icon: 'calendar-outline', sub: 'Best months, room tips and good to know', tip: 'Best months to go, the room to book, tips and similar hotels to compare' },
  { key: 'prices', label: 'Prices', icon: 'pricetag-outline', sub: 'Pick dates for live prices', tip: 'Live prices for your dates, holiday dates and partner sites' },
] as const;
const TAB_ORANGE = '#E8501A';
type DetailTab = (typeof DETAIL_TABS)[number]['key'];

/** hold any photo of a hotel: put it on the Hotel Score widget */
export async function pinHotelPhoto(hotel: Hotel) {
  if (Platform.OS === 'web') return;
  lightImpact();
  const pinned = await pinnedWidgetHotels();
  const already = pinned.includes(hotel.id);
  const how =
    Platform.OS === 'ios'
      ? t('Add a Hotel Score widget for each hotel, then hold it › Edit Widget › Hotel to choose which one it shows.')
      : t('Add the StayOdds hotel widget from your Home Screen; tap its arrows to switch between pinned hotels.');
  Alert.alert(
    already ? t('Pinned to your widgets') : t('Pin to widget'),
    already
      ? `${hotel.name} ${t('is pinned.')} ${how}`
      : `${t('Pin')} ${hotel.name} ${t('so it can have its own Hotel Score widget (up to 5 hotels).')} ${how}`,
    already
      ? [
          { text: t('Unpin'), style: 'destructive', onPress: () => void unpinHotelFromWidget(hotel.id) },
          { text: t('OK'), style: 'cancel' },
        ]
      : [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Pin to widget'), onPress: () => void pinHotelToWidget(hotel.id) },
        ]
  );
}

export function HotelDetailContent({
  hotel,
  isSidePane = false,
  onFullScreen,
  when,
  onStartCompare,
  comparingActive = false,
  onInside,
}: Props) {
  // "You looked at" on Home
  useEffect(() => {
    void recordHotelView(hotel.id);
  }, [hotel.id]);
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const styles = isDark ? darkStylesFor('hotel', lightStyles) : lightStyles;
  const fgc = isDark ? dkFg : (v: string) => v;
  const bgc = isDark ? dkBg : (v: string) => v;
  const bdc = isDark ? dkBorder : (v: string) => v;
  const { isTabletop } = useFoldablePosture();
  const isFoldable = useIsFoldable();
  const {
    hotels,
    setCompareA,
    setCompareB,
    setCompareC,
    pushToCompare,
    toggleShortlist,
    isShortlisted,
    getCollectionsForHotel,
    hotels: allHotels,
    shorts: channelShorts,
  } = useStayOdds();
  // every Short of ours from this hotel, newest first (Oliver 14 Dec: 13 on the channel, one on the page)
  const hotelShorts = useMemo(() => shortsForHotel(hotel, channelShorts, allHotels), [hotel, channelShorts, allHotels]);
  const isShortTour = hotel.coverageType === 'Short Tour';
  const [liveGoogle, setLiveGoogle] = useState<LiveGoogleRating | null>(null);
  const ta = getTripadvisor(hotel.id);
  // "Full details below": jumps past the booking buttons to the StayOdds breakdown
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [detailsY, setDetailsY] = useState(0);
  // the tab bar sits inside the white sheet, so its own y is relative to that sheet; add the sheet's offset in the scroll view
  const [sheetY, setSheetY] = useState(0);
  // the first screen of the folded / phone page should end with the Directions, Map, Saved and Share tiles in view,
  // not under the "Pick your dates" bar (Oliver 11 Dec, folded Duo): the photo gives up the height they need
  const [fitBox, setFitBox] = useState({ scrollH: 0, sheetH: 0, barH: 0 });
  const setFit = (k: 'scrollH' | 'sheetH' | 'barH', v: number) =>
    setFitBox((b) => (Math.abs(b[k] - v) < 2 ? b : { ...b, [k]: Math.round(v) }));
  // open Duo / tablets: the tabs sit in the details section under the two-page spread, not in the photo sheet
  const [bodyY, setBodyY] = useState(0);
  const [tabsH, setTabsH] = useState(0);
  const [pricesY, setPricesY] = useState(0);
  const priceYear = useHotelYear(hotel.id);
  const [datesY, setDatesY] = useState(0); // the dates box, inside Prices
  // a trip stop opens straight on Prices with its exact dates (when=YYYY-MM-DD_YYYY-MM-DD)
  const [tab, setTab] = useState<DetailTab>(() => (when && when.includes('_') ? 'prices' : 'scores'));
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  // open folding phone: a wall of photos, or the subject whose photo was tapped (Oliver 27 Dec 2026, "photos you tap")
  const [spreadTab, setSpreadTab] = useState<SpreadTab | null>(() => (when && when.includes('_') ? 'prices' : null));
  const guideMoney = useGuideMoney();
  const climate = useHotelClimate(hotel.id);
  const focused = useIsFocused();
  // hold any hotel photo: put this hotel on the Hotel Score widget (Home Screen, Lock Screen, StandBy, Watch), no trip needed
  const pinToWidget = () => pinHotelPhoto(hotel);

  const jumpToDetails = () => scrollRef.current?.scrollTo({ y: Math.max(0, (duoSpread ? bodyY : sheetY) + detailsY - 8), animated: true });
  const [showExplainer, setShowExplainer] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showShortlistModal, setShowShortlistModal] = useState(false);
  const saved = isShortlisted(hotel.id);
  const savedTrips = getCollectionsForHotel(hotel.id);
  const [ranks, setRanks] = useState<HotelRanks | null>(null);
  const [alts, setAlts] = useState<Alternative[]>([]);
  const [extras, setExtras] = useState<HotelExtras | null>(null);
  const [nearby, setNearby] = useState<NearbyHotel[]>([]);

  useEffect(() => {
    let active = true;
    setRanks(null);
    setExtras(null);
    setNearby([]);
    setAlts([]);
    loadGuestRanks().then((d) => {
      if (!active || !d) return;
      setRanks(d.ranks[hotel.id] || null);
      setAlts((d.alternatives[hotel.id] || []).filter((a) => hotels.some((h) => h.id === a.id)));
      setExtras((d.extras || {})[hotel.id] || null);
      setNearby(((d.nearby || {})[hotel.id] || []).filter((a) => hotels.some((h) => h.id === a.id)));
    });
    return () => {
      active = false;
    };
  }, [hotel.id, hotels]);

  useEffect(() => {
    let active = true;
    setLiveGoogle(null);
    // Saved guest scores already include Google; only ask Google live when we have nothing saved
    if (hotel.googlePlaceId && !hotel.verifiedGuest?.licensed) {
      fetchLiveGoogleRating(hotel.googlePlaceId).then((res) => {
        if (active && res) setLiveGoogle(res);
      });
    }
    return () => {
      active = false;
    };
  }, [hotel.id, hotel.googlePlaceId, hotel.verifiedGuest]);

  // Only feed live Google into scoring when status === 'ok' and rating is a real number
  const validLiveGoogle =
    liveGoogle && liveGoogle.status === 'ok' && typeof liveGoogle.rating === 'number'
      ? {
          rating: liveGoogle.rating,
          reviewCount: liveGoogle.reviewCount,
          googleMapsUri: liveGoogle.googleMapsUri,
          fetchedAt: liveGoogle.fetchedAt,
        }
      : null;

  // If Nuitée licensed guest score exists, keep it in main calculation or merge live Google cleanly
  const o = computeStayOdds(hotel, !hotel.verifiedGuest?.licensed ? validLiveGoogle : null);
  const palette = getTonePalette(o.statusTone);
  const gap = o.opinionGap;
  const odds = o.greatStayOdds;
  const band = odds == null ? 'Guest scores still coming in' : odds >= 90 ? 'A great stay' : odds >= 82 ? 'A very good stay' : odds >= 74 ? 'A good stay, with caveats' : 'Mixed reviews';
  // the guests-vs-critics/our-stay comparison is in the panel on the photo, so the verdict doesn't repeat it
  const verdict = `${band}.`;
  const videoUrl = getHotelVideoUrl(hotel);
  const s = hotel.scores;
  const propStatus = getPropertyStatusMeta(hotel);
  const brandInfo = getBrandCategories(hotel);
  const partnerInfo = getPartnerPrograms(hotel);
  const bestMonths = getBestMonths(hotel);
  // the full list behind each "Nth of N" (same lists as the website)
  const [rankList, setRankList] = useState<string | null>(null);
  const openRankList = (kind: 'area' | 'price') => {
    rankListFor(hotel.id, kind).then((k) => k && setRankList(k));
  };
  // Headline number on each tab card (same as the website)
  const { width: winW, height: winH } = useWindowDimensions();
  const tabsInRow = !isSidePane && winW >= 700;
  const priceFrom = (hotel.priceRange || '').match(/[£$€][\d,]+/)?.[0] ?? '';
  const tabNums: Record<DetailTab, string> = {
    scores: o.greatStayOdds != null ? `${o.greatStayOdds}%` : '',
    guests: o.verifiedGuest?.reviewCount ? fmtNum(o.verifiedGuest.reviewCount) : '',
    before: bestMonths?.shortLabel && bestMonths.shortLabel.length <= 12 ? bestMonths.shortLabel : '',
    prices: priceFrom,
  };
  const guestProfile = getGuestProfile(hotel);
  // never the hero again: any size of the same URL, or the gallery photo our card photo was cut from (QA 12 Dec 2026,
  // Capella Bangkok and The Sira showed the hero as the first thumbnail)
  const galleryRest = galleryWithoutHero(hotel.id, hotel.thumbnail, hotel.gallery);
  // the small list cover (assets/thumbs/…) is a copy of a gallery photo: with a gallery, show the full-size originals only
  const thumbIsCopy = !!hotel.thumbnail && /\/assets\/thumbs\//.test(hotel.thumbnail) && galleryRest.length > 0;
  const allPhotos = (thumbIsCopy ? galleryRest : [hotel.thumbnail, ...galleryRest]).filter(Boolean) as string[];
  // the photos after the hero: with a thumbs copy the hero IS the first gallery photo, so the strip starts at the second
  // (it repeated the hero as its first thumbnail, QA 12 Dec 2026)
  const stripPhotos = allPhotos.slice(1);
  const hasBrandLogo = !!brandLogoSource(hotel.brand, hotel.id);
  const [stripW, setStripW] = useState(0);
  const thumbFill = (() => {
    const n = Math.min(stripPhotos.length, 6);
    if (!stripW || n < 2) return null;
    const w = Math.floor((stripW - 8 * (n - 1)) / n);
    return w > 96 ? { width: w, height: Math.min(120, Math.round(w * 0.7)) } : null;
  })();
  const roomTip = getRoomTipInfo(hotel);

  // ShareCardV2 warm editorial palette (Light & Dark)
  const sc = isDark
    ? {
        bg: '#1F1B18',
        border: '#342B24',
        card: '#26211D',
        pill: '#2D2722',
        ink: '#F5F2EC',
        sub: '#C4B9AD',
        muted: '#9A8E82',
        orange: '#FF6B35',
        deep: '#FF8A5C',
        pageBg: '#141210',
      }
    : {
        bg: '#FFFFFF',
        border: '#E6D6C5',
        card: '#F6EFE6',
        pill: '#F6EFE6',
        ink: '#1B1A17',
        sub: '#4A443C',
        muted: '#6B6257',
        orange: '#E8501A',
        deep: '#C2410C',
        pageBg: '#FAF6F0',
      };

  const secC: SectionColors = { card: sc.card, ink: sc.ink, sub: sc.sub, muted: sc.muted, border: sc.border, orange: sc.orange, isDark };
  const tabletopSplit = isTabletop && !isSidePane;
  // Concept C: unfolded iPhone Duo / Galaxy Z Fold / iPad wide 2-column Magazine Spread
  const insets = useSafeAreaInsets();
  const railL = !isSidePane ? insets.left : 0;
  const railR = !isSidePane ? insets.right : 0;
  const duoSpread = !isSidePane && !tabletopSplit && winW - railL - railR >= 740;
  const tabbed = duoSpread && isFoldable;
  const tabsTop = () => (duoSpread ? bodyY + detailsY : sheetY + detailsY);
  // dates picked in the Prices section (WhenBox), shown in the bottom bar
  const [barDates, setBarDates] = useState<{ checkin: string; checkout: string; nights: number; total?: string } | null>(null);
  // dates picked on the year of prices go into the dates box above it; '' hands the box back to the saved dates, so
  // picking the same dates again after changing them still works
  const [pickedWhen, setPickedWhen] = useState<string | null>(null);
  const pickDates = (checkin: string, checkout: string) => {
    setPickedWhen(exactDatesKey(checkin, checkout));
    setTimeout(() => setPickedWhen(''), 400);
  };
  const openPricesTab = () => {
    lightImpact();
    setSpreadTab('prices');
    setTab('prices');
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true }), 80);
  };
  // Opened with travel dates: go straight to the prices section once it has been laid out
  const pricesJumped = useRef(0);
  useEffect(() => {
    if (!(when && when.includes('_')) || !pricesY || !bodyY || !datesY) return;
    // the street view and the chart above can arrive a moment later and push the box down: follow it, but only at first
    if (pricesJumped.current && Date.now() - pricesJumped.current > 2500) return;
    pricesJumped.current ||= Date.now();
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: false }), 60);
  }, [when, pricesY, bodyY, datesY]);

  // Compact ShareCardV2 stat pills (pure white rounded badges with burnt orange values)
  const statPills = (
    <View style={styles.scPillWrap}>
      {o.verifiedGuest ? (
        <View style={[styles.scStatPill, { backgroundColor: sc.pill }]}>
          <Text style={[styles.scStatBig, { color: sc.deep }]}>
            {o.verifiedGuest.rating.toFixed(1)}/{o.verifiedGuest.scale}
          </Text>
          <Text style={[styles.scStatSub, { color: sc.sub }]} numberOfLines={1}>
            {o.verifiedGuest.reviewCount
              ? `${fmtNum(o.verifiedGuest.reviewCount)} guests`
              : t('Guests')}
          </Text>
        </View>
      ) : null}
      {o.officialAwards[0]?.label ? (
        <AwardLink award={o.officialAwards[0]} style={[styles.scStatPill, { backgroundColor: sc.pill }]}>
          <Text style={[styles.scStatBig, { color: sc.deep }]} numberOfLines={1}>
            {awardShortLabel(o.officialAwards[0])}
          </Text>
          <Text style={[styles.scStatSub, { color: sc.sub }]} numberOfLines={1}>
            {awardListIdOf(o.officialAwards[0]) ? `${t('Official Award')} ›` : t('Official Award')}
          </Text>
        </AwardLink>
      ) : null}
      <View style={[styles.scStatPill, { backgroundColor: sc.pill }]}>
        <Text style={[styles.scStatBig, { color: sc.deep }]} numberOfLines={1}>
          {bestMonths.shortLabel}
        </Text>
        <Text style={[styles.scStatSub, { color: sc.sub }]} numberOfLines={1}>
          {t('Best months')}
        </Text>
      </View>
      {videoUrl ? (
        <PressableBounce scaleTo={0.97} wrapStyle={{ flexGrow: 1, minWidth: 92 }}
          onPress={() => {
            lightImpact();
            if (duoSpread) {
              openExternalUrl(videoUrl);
            } else {
              setTab('guests');
              setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, sheetY + detailsY - 12), animated: true }), 80);
            }
          }}
          style={[styles.scStatPill, { backgroundColor: sc.pill }]}
          accessibilityRole="button"
        >
          <Text style={[styles.scStatBig, { color: fgc('#DC2626') }]} numberOfLines={1}>
            ▶ {t('Watch')}
          </Text>
          <Text style={[styles.scStatSub, { color: sc.sub }]} numberOfLines={1}>
            {t('Filmed stay')}
          </Text>
        </PressableBounce>
      ) : null}
    </View>
  );

  // Compact white segmented pill bar (Concept B & C)
  const segmentedTabs = (
    <View
      style={[styles.segTrack, { backgroundColor: isDark ? dkTone('#2B2521') : 'rgba(255,255,255,0.78)', borderColor: sc.border }]}
      onLayout={(e) => {
        setDetailsY(e.nativeEvent.layout.y);
        setTabsH(e.nativeEvent.layout.height);
      }}
    >
      {DETAIL_TABS.map((d) => {
        const on = tab === d.key;
        const shortLabel =
          d.key === 'guests'
            ? t('Guests')
            : d.key === 'before'
            ? t('Before book')
            : t(d.label);
        return (
          <PressableBounce scaleTo={0.94} wrapStyle={{ flex: 1 }}
            key={d.key}
            onPress={() => {
              lightImpact();
              setTab(d.key);
            }}
            style={[
              styles.segBtn,
              on && { backgroundColor: sc.orange, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityHint={t(d.tip)}
          >
            <Text style={[styles.segLabel, { color: on ? '#FFFFFF' : sc.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.88}>
              {shortLabel}
            </Text>
          </PressableBounce>
        );
      })}
    </View>
  );

  // Verdict card: the hotel's brand logo, the StayOdds Gap (do guests agree with critics / our stay?), and the
  // sources behind the score with their own logos. With only one source the tile would just repeat the big %,
  // so the card carries the key takeaways instead (and they aren't repeated further down).
  const sGap = gapInfo(hotel);
  const guestLogoNames = ((((hotel.verifiedGuest?.licensed as any)?.sources || []) as { name: string }[]).map((x) => x.name)).filter(Boolean);
  const verdictTiles = [
    ...(o.guest100 != null ? [{ key: 'g', icon: 'people-outline' as const, value: `${Math.round(o.guest100)}%`, label: t('Guests'), logos: guestLogoNames.length ? guestLogoNames : undefined }] : []),
    ...(o.critic100 != null ? [{ key: 'c', icon: 'ribbon-outline' as const, value: `${Math.round(o.critic100)}%`, label: t('Critics') }] : []),
    ...(o.ours100 != null ? [{ key: 'o', icon: 'videocam-outline' as const, value: `${Math.round(o.ours100)}%`, label: t('Our stay') }] : []),
  ];
  const takeawaysInVerdict = duoSpread && verdictTiles.length < 2 && Boolean(hotel.standout || hotel.watchOut);
  const verdictBarCard = (
    <View style={[styles.scWhiteCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[styles.scCardHeading, { color: sc.ink }]}>{t('Verdict')}</Text>
        {hotel.brand ? <BrandPlate brand={hotel.brand} height={20} maxWidth={110} /> : null}
      </View>
      <Text style={[styles.scVerdictCopy, { color: sc.sub }]}>{t(verdict)}</Text>
      {sGap ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, padding: 10, borderRadius: 14, backgroundColor: isDark ? (sGap.tone === 'up' ? '#14352A' : sGap.tone === 'down' ? '#3A2A12' : '#2D2722') : sGap.tone === 'up' ? '#E7F6EE' : sGap.tone === 'down' ? '#FFF1DB' : '#F7F3EE' }}>
          <Text style={{ fontSize: 22, fontWeight: '900', color: isDark ? (sGap.tone === 'up' ? '#5EE0A8' : sGap.tone === 'down' ? '#FFB45C' : sc.ink) : sGap.tone === 'up' ? '#0F6E4E' : sGap.tone === 'down' ? '#8A4B0A' : sc.ink }}>
            {sGap.tone === 'eq' ? '=' : `${sGap.guestsMinus > 0 ? '+' : '−'}${Math.abs(Math.round(sGap.guestsMinus))}`}
          </Text>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: sc.ink }}>{sGap.tone === 'eq' ? (sGap.vs === 'our stay' ? t('Guests agree with our stay') : t('Guests agree with critics')) : sGap.text}</Text>
            <Text style={{ fontSize: 12.5, color: sc.sub }}>{`${sGap.vs === 'our stay' ? t('Our stay') : t('Critics')} ${sGap.other100} · ${t('Guests')} ${sGap.guests100}`}</Text>
          </View>
        </View>
      ) : null}
      {verdictTiles.length >= 2 ? (
        <View style={{ marginTop: 8 }}>
          <ScoreTiles c={{ ...secC, isDark }} compact items={verdictTiles} />
        </View>
      ) : takeawaysInVerdict ? (
        <View style={{ marginTop: 4 }}>
          {hotel.standout ? <TakeawayRow c={secC} icon="heart-outline" color="#0F7A5C" title={o.firstHand ? t('Why go') : t('Why guests love it')} text={t(hotel.standout)} last={!hotel.watchOut} /> : null}
          {hotel.watchOut ? <TakeawayRow c={secC} icon="alert-circle-outline" color="#B45309" title={t('Know before you book')} text={t(hotel.watchOut)} last /> : null}
        </View>
      ) : null}
    </View>
  );

  // Quick actions under the score card (Oliver, 11 Dec 2026: Directions was only at the bottom of the More menu).
  // Four tiles in the Apple Maps place-card style: Directions first in coral, then Map, Save and Share.
  const hasPlace = typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && !(hotel.lat === 0 && hotel.lng === 0);
  const quickTiles: { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; primary?: boolean; on?: boolean; run: () => void }[] = [
    ...(hasPlace
      ? [
          {
            key: 'dir',
            icon: 'navigate' as const,
            label: t('Directions'),
            primary: true,
            run: () => showDirections({ lat: hotel.lat as number, lng: hotel.lng as number, name: hotel.name, hotelId: hotel.id, brand: hotel.brand, subtitle: [hotel.location, hotel.country].filter(Boolean).join(', ') || null }),
          },
          { key: 'map', icon: 'map-outline' as const, label: t('Map'), run: () => router.navigate({ pathname: '/map', params: { hotel: hotel.id, t: String(Date.now()) } } as never) },
        ]
      : []),
    {
      key: 'save',
      icon: saved ? ('heart' as const) : ('heart-outline' as const),
      label: saved ? t('Saved') : t('Save'),
      on: saved,
      run: () => {
        if (!saved) toggleShortlist(hotel.id);
        setShowShortlistModal(true);
      },
    },
    { key: 'share', icon: 'share-outline' as const, label: t('Share'), run: () => setShowShareModal(true) },
  ];
  const visit = {
    hotelId: hotel.id,
    dates: barDates,
    isDark,
    ink: sc.ink,
    sub: sc.sub,
    orange: sc.orange,
    onPrices: openPricesTab,
    onWhy: () => {
      lightImpact();
      setSpreadTab('prices');
      setTab('prices');
      setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY - 8), animated: true }), 80);
    },
  };
  const quickActionBar = (
    <View style={styles.qaRow}>
      {quickTiles.map((q) => (
        <PressableBounce scaleTo={0.94} wrapStyle={{ flex: 1, minWidth: 0 }}
          key={q.key}
          accessibilityRole="button"
          accessibilityLabel={q.key === 'dir' ? `${t('Directions')}: ${hotel.name}` : q.label}
          onPress={() => {
            lightImpact();
            q.run();
          }}
          style={({ pressed }) => [
            styles.qaTile,
            q.primary
              ? { backgroundColor: sc.orange, borderColor: sc.orange }
              : q.on
                ? { backgroundColor: isDark ? dkTone('#2E1A22') : '#FFF1F2', borderColor: '#F43F5E' }
                : { backgroundColor: sc.card, borderColor: sc.border },
            pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] },
          ]}
        >
          <Ionicons name={q.icon} size={21} color={q.primary ? '#FFFFFF' : q.on ? '#E11D48' : sc.deep} />
          <Text style={[styles.qaText, { color: q.primary ? '#FFFFFF' : q.on ? (isDark ? '#FB7185' : '#BE123C') : sc.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {q.label}
          </Text>
        </PressableBounce>
      ))}
    </View>
  );

  // One "More" button replaces the row of six buttons: an iOS action sheet (Android: a simple menu)
  const hasCoords = typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && !(hotel.lat === 0 && hotel.lng === 0);
  const [toolsW, setToolsW] = useState(0);
  // Directions, Map, Save and Share are the tiles under the score card, so these don't repeat them (QA 12 Dec 2026)
  const moreTools: React.ComponentProps<typeof ToolGrid>['items'] = [
    { icon: 'git-compare-outline', name: 'Compare', onPress: () => { pushToCompare(hotel.id); router.push('/compare'); } },
    { icon: 'apps-outline', name: 'Add to widget', onPress: () => void pinToWidget() },
    { icon: 'stats-chart-outline', name: 'Insights', onPress: () => router.push(routes.insights() as never) },
    // N154: Apple's Image Playground draws a postcard from the hotel's photo (iPhones with Apple Intelligence)
    ...(postcardAvailable() ? [{ icon: 'image-outline' as const, name: 'Make a postcard', onPress: () => void makeHotelPostcard(hotel) }] : []),
  ];
  // Scores first: our stay leads only when we filmed and scored it; otherwise the guest scores lead
  const ourStayGroup = !o.firstHand && !o.visited ? null : (
    <>
      <Group title={t('Our stay')} sub={o.firstHand ? t('filmed and scored by us') : undefined} c={secC}>
        {o.firstHand && s ? (
          <>
            {hotel.verdict ? <TextRow c={secC} text={t(hotel.verdict)} /> : null}
            <ScoreTiles
              c={secC}
              items={([
                ['Rooms', s.rooms, 'bed-outline'],
                ['Vibe and layout', s.grounds, 'leaf-outline'],
                ['Food', s.food, 'restaurant-outline'],
                ['Service', s.service, 'people-outline'],
                ['Value', s.value, 'pricetag-outline'],
              ] as [string, number | null | undefined, keyof typeof Ionicons.glyphMap][])
                .filter(([, v]) => v != null)
                .map(([k, v, icon]) => ({ key: k, icon, value: `${Number(v)}`, out: '/5', label: t(k) }))}
            />
            {o.opinionGap.narrative ? <TextRow c={secC} muted text={`${t('Where our take differs')}: ${o.opinionGap.narrative}`} /> : null}
          </>
        ) : (
          <LinkRow
            c={secC}
            icon="videocam-outline"
            iconColor={secC.muted}
            label={
              o.visited
                ? hotel.coverageType === 'Short Tour'
                  ? t('Short tour, not scored')
                  : t('Filmed, not scored')
                : t('Not filmed yet')
            }
            body={o.visited ? t('We never add a score after the fact.') : t('So this score is from guests and critics only.')}
            last={!videoUrl}
          />
        )}
        {videoUrl ? (
          <LinkRow c={secC} icon="play-circle" iconColor={secC.orange} label={hotel.coverageType === 'Short Tour' ? t('Watch our short') : t('Watch our stay')} onPress={() => openExternalUrl(videoUrl)} last />
        ) : null}
      </Group>
      {videoUrl && !isShortTour && !tabletopSplit && !duoSpread ? (
        <View style={{ marginTop: 10, borderRadius: 18, overflow: 'hidden' }}>
          <InlineVideo url={videoUrl} aspect={16 / 9} badge="Our video review" />
        </View>
      ) : null}
      {hotelShorts.length && !tabletopSplit && !duoSpread ? (
        <View style={{ marginTop: 10 }}>
          <ShortsShelf shorts={hotelShorts} ink={sc.ink} sub={sc.muted} card={sc.card} border={sc.border} posterW={140} />
        </View>
      ) : null}
    </>
  );
  // parts of the page, laid out in one column or two further down
  const takeaways =
    (hotel.standout || hotel.watchOut) && !takeawaysInVerdict ? (
        <Group title={t('Key takeaways')} c={secC}>
          {hotel.standout ? <TakeawayRow c={secC} icon="heart-outline" color="#0F7A5C" title={o.firstHand ? t('Why go') : t('Why guests love it')} text={t(hotel.standout)} last={!hotel.watchOut} /> : null}
          {hotel.watchOut ? <TakeawayRow c={secC} icon="alert-circle-outline" color="#B45309" title={t('Know before you book')} text={t(hotel.watchOut)} last /> : null}
        </Group>
      ) : null;
  // the year's own cheapest and most expensive weeks, so every price on the page agrees with the chart
  const ends = priceYear && guideMoney ? extremes(priceYear, todayIso()) : null;
  const yearRange = ends && guideMoney ? `${t('{0} to {1}', { 0: guideMoney(ends.low.gbp), 1: guideMoney(ends.high.gbp) })} ${t('a night')}` : null;
  const glanceCard = (
      <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
        <Text style={[styles.sectionEyebrow, { color: sc.deep }]}>AT A GLANCE</Text>
        <Text style={[styles.sectionTitle, { color: sc.ink }]}>{t('When to go and which room')}</Text>
        <View style={styles.factGrid}>
          {hotel.priceRange ? (
            <View style={[styles.soFactTile, { backgroundColor: isDark ? dkTone('#2B2521') : '#FAF6F0', borderColor: sc.border }]}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>{t('PRICE')}</Text>
              <Text style={[styles.soFactValue, { color: sc.ink }]}>{yearRange ?? `From ${hotel.priceRange}`}</Text>
            </View>
          ) : null}
          <View style={[styles.soFactTile, { backgroundColor: isDark ? dkTone('#2B2521') : '#FAF6F0', borderColor: sc.border }]}>
            <Text style={[styles.factKicker, { color: sc.muted }]}>{t('BEST MONTHS')}</Text>
            <Text style={[styles.soFactValue, { color: sc.ink }]}>{bestMonths.shortLabel}</Text>
            <Text style={[styles.factNote, { color: sc.sub }]} numberOfLines={2}>{bestMonths.note}</Text>
          </View>
          {roomTip ? (
            <View style={[styles.soFactTile, { backgroundColor: isDark ? dkTone('#2B2521') : '#FAF6F0', borderColor: sc.border }]}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>{roomTip.label.toUpperCase()}</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]} numberOfLines={3}>{roomTip.text}</Text>
            </View>
          ) : null}
          {extras?.waterPolicy ? (
            <PressableBounce scaleTo={0.97} wrapStyle={{ flexBasis: '47%', flexGrow: 1 }} accessibilityRole="button" style={[styles.soFactTile, { backgroundColor: isDark ? dkTone('#2B2521') : '#FAF6F0', borderColor: sc.border }, { flexBasis: 'auto' }]} onPress={() => openExternalUrl(extras.waterPolicy!.url)}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>DRINKING WATER</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]}>{extras.waterPolicy.status}</Text>
              <Text style={[styles.factNote, { color: sc.sub }]} numberOfLines={3}>
                {extras.waterPolicy.summary} Source: isthewaterfree.com
              </Text>
            </PressableBounce>
          ) : extras?.water ? (
            <View style={[styles.soFactTile, { backgroundColor: isDark ? dkTone('#2B2521') : '#FAF6F0', borderColor: sc.border }]}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>DRINKING WATER</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]}>
                {extras.water.paid && !extras.water.free
                  ? "Guests say it isn't free"
                  : extras.water.free && !extras.water.paid
                  ? 'Guests report it free'
                  : 'Mixed reports'}
              </Text>
              <Text style={[styles.factNote, { color: sc.sub }]} numberOfLines={3}>
                &ldquo;{extras.water.text}&rdquo; ({extras.water.source}, {extras.water.latest.slice(0, 7)})
              </Text>
            </View>
          ) : null}
          {extras?.dining?.length ? (
            <PressableBounce scaleTo={0.97} wrapStyle={{ flexBasis: '47%', flexGrow: 1 }} accessibilityRole="button" style={[styles.soFactTile, { backgroundColor: isDark ? dkTone('#2B2521') : '#FAF6F0', borderColor: sc.border }, { flexBasis: 'auto' }]} onPress={() => openExternalUrl(extras.dining![0].url)}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>DINE AT THE HOTEL</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]}>{extras.dining[0].name}</Text>
              <Text style={[styles.factNote, { color: sc.sub }]}>{extras.dining[0].distinction} · MICHELIN Guide</Text>
            </PressableBounce>
          ) : null}
          {/* no Status tile: Good to know, right below, says the same with its details */}
        </View>

        {(partnerInfo.preferredProgram || partnerInfo.pointsProgram || guestProfile.badgeLabel) ? (
          <View style={[styles.badgeRow, { marginTop: 12, marginBottom: 0 }]}>
            {partnerInfo.preferredProgram ? (
              <View style={[styles.pill, { backgroundColor: bgc('#FFF7ED'), borderColor: bdc('#FED7AA') }]}>
                <Text style={[styles.pillText, { color: fgc('#C2410C') }]}>✨ {partnerInfo.preferredProgram}</Text>
              </View>
            ) : null}
            {partnerInfo.pointsProgram ? (
              <View style={[styles.pill, { backgroundColor: bgc('#EEF2FF'), borderColor: bdc('#C7D2FE') }]}>
                <Text style={[styles.pillText, { color: fgc('#3730A3') }]}>★ {partnerInfo.pointsProgram}</Text>
              </View>
            ) : null}
            {guestProfile.badgeLabel ? (
              <View style={[styles.pill, { backgroundColor: bgc('#F0F9FF'), borderColor: bdc('#BAE6FD') }]}>
                <Text style={[styles.pillText, { color: fgc('#0369A1') }]}>{guestProfile.badgeLabel}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
  );
  const knowCard = (
      <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
        <Text style={styles.sectionEyebrow}>GOOD TO KNOW</Text>
        <Text style={styles.sectionTitle}>The details that matter</Text>
        {o.keyFacts.length > 0 ? (
          <View style={styles.factsGrid}>
            {o.keyFacts.map((kf) => (
              <View key={kf.label} style={styles.factTile}>
                <Text style={styles.factLabel}>{kf.label}</Text>
                <Text style={styles.factValue}>{kf.value}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {o.redFlags.length > 0 ? (
          <View style={styles.flagsRow}>
            {o.redFlags.map((flag) => (
              <View key={flag} style={styles.flagChip}>
                <Ionicons name="warning-outline" size={12} color={Colors.amber} />
                <Text style={styles.flagText}>{flag}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Property Status & Works (Strictly Verified Only) */}
        <View
          style={[
            styles.statusPanel,
            propStatus.tone === 'danger'
              ? styles.statusPanelDanger
              : propStatus.tone === 'warn'
              ? styles.statusPanelWarn
              : propStatus.tone === 'open'
              ? styles.statusPanelOpen
              : null,
          ]}
        >
          <View style={styles.statusPanelHead}>
            <Text style={styles.statusPanelTitle}>Opening and building work</Text>
            <View
              style={[
                styles.statusBadgeChip,
                propStatus.tone === 'danger'
                  ? { backgroundColor: bgc('#FEE2E2') }
                  : propStatus.tone === 'warn'
                  ? { backgroundColor: bgc('#FEF3C7') }
                  : propStatus.tone === 'open'
                  ? { backgroundColor: bgc('#CCFBF1') }
                  : { backgroundColor: bgc('#E2E8F0') },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeTxt,
                  propStatus.tone === 'danger'
                    ? { color: fgc('#991B1B') }
                    : propStatus.tone === 'warn'
                    ? { color: fgc('#92400E') }
                    : propStatus.tone === 'open'
                    ? { color: fgc('#115E59') }
                    : { color: fgc('#334155') },
                ]}
              >
                {propStatus.badge}
              </Text>
            </View>
          </View>

          {propStatus.hasDetails ? (
            <View style={{ gap: 6, marginTop: 6 }}>
              {propStatus.operatingStatus ? (
                <Text style={styles.statusDetailLine}>
                  <Text style={styles.statusDetailKey}>Status: </Text>
                  {propStatus.operatingStatus}
                </Text>
              ) : null}
              {propStatus.renovationsExtensions ? (
                <Text style={styles.statusDetailLine}>
                  <Text style={styles.statusDetailKey}>Building work: </Text>
                  {propStatus.renovationsExtensions}
                </Text>
              ) : null}
              <Text style={styles.statusDetailLine}>
                <Text style={styles.statusDetailKey}>Nearby Construction: </Text>
                {propStatus.nearbyConstruction || 'No confirmed nearby construction listed.'}
              </Text>
              {propStatus.sourceNote || propStatus.sourceUrl ? (
                <View style={styles.statusSourceRow}>
                  {propStatus.sourceNote ? (
                    <Text style={styles.statusSourceTxt}>
                      {t('Source: {0}', { 0: propStatus.sourceNote })}
                      {propStatus.verifiedAt ? ` • ${t('Checked on {0}', { 0: propStatus.verifiedAt.slice(0, 10) })}` : ''}
                    </Text>
                  ) : null}
                  {propStatus.sourceUrl ? (
                    <Pressable accessibilityRole="button" onPress={() => openExternalUrl(propStatus.sourceUrl)}>
                      <Text style={styles.statusSourceLink}>View verified report ↗</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <Text style={styles.statusNeutralTxt}>
              No confirmed renovations, closures, or nearby works listed. StayOdds never invents renovation dates or construction notices.
            </Text>
          )}
        </View>

        {/* the standout and watch-out already show under Key takeaways (or in the verdict card), so they aren't
            repeated here (QA 12 Dec: "Great hotel" twice on one page) */}
      </View>
  );
  const rankCard =
    ranks?.area ? (
        <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
          <Text style={[styles.rankHeading, { color: sc.orange }]}>{t('How guests rank it')}</Text>
          <Text style={[styles.rankSub, { color: sc.sub }]}>
            Against other StayOdds hotels nearby, and against hotels at a similar price. Left is the best-rated.
          </Text>
          <RankScale title={`In ${ranks.area.group}:`} r={ranks.area} onPress={() => openRankList('area')} />
          {ranks.price ? (
            <RankScale
              title={`At a similar price (${ranks.price.group.replace(/\s*[–—]\s*/g, ' to ')} a night${ranks.price.where ? ` in ${ranks.price.where}` : ', worldwide'}):`}
              r={ranks.price}
              onPress={() => openRankList('price')}
            />
          ) : null}
          {nearby.length && o.guest100 != null ? (
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.rankTitle, { color: sc.ink }]}>How guests compare nearby</Text>
              {[{ id: hotel.id, name: hotel.name, g: o.guest100, rc: 0, km: 0, me: true }, ...nearby.map((n) => ({ ...n, me: false }))]
                .sort((a, b) => b.g - a.g)
                .map((a) => (
                  <Pressable accessibilityRole="button"
                    key={a.id}
                    disabled={a.me}
                    style={[styles.altRow, a.me && { backgroundColor: isDark ? dkTone('#32221A') : '#FFF7F2', borderRadius: 8, paddingHorizontal: 6 }]}
                    onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: a.id } })}
                  >
                    <Text style={[styles.altName, { color: sc.ink }, a.me && { fontWeight: '800' }]} numberOfLines={1}>
                      {a.name}{a.me ? ' (this hotel)' : ''}
                    </Text>
                    <Text style={[styles.altMeta, { color: sc.sub }]}>
                      <Text style={{ color: sc.deep, fontWeight: '700' }}>{a.g}</Text>/100{a.me ? '' : ` · ${a.km} km`}
                    </Text>
                  </Pressable>
                ))}
            </View>
          ) : alts.length ? (
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.rankTitle, { color: sc.ink }]}>{t('Guests rate these higher in {0}', { 0: t(ranks.area.group) })}</Text>
              {alts.map((a) => (
                <Pressable accessibilityRole="button"
                  key={a.id}
                  style={styles.altRow}
                  onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: a.id } })}
                >
                  <Text style={[styles.altName, { color: sc.ink }]} numberOfLines={1}>
                    {a.name}
                  </Text>
                  <Text style={[styles.altMeta, { color: sc.sub }]}>
                    <Text style={{ color: sc.deep, fontWeight: '700' }}>{a.g}</Text>/100 · {fmtNum(a.rc)}
                    {a.band ? ` · ${a.band}` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : ranks.area.rank === 1 ? (
            <Text style={[styles.rankTitle, { color: sc.ink, marginTop: 12 }]}>Guests&apos; top-rated hotel in {ranks.area.group}.</Text>
          ) : null}
        </View>
      ) : null;
  const critics =
    o.officialAwards.length + o.editorialRatings.length + o.youtubeReviews.length > 0 ? (
      <Group title={t('Critics and awards')} c={secC}>
        {o.officialAwards.map((aw, idx) => (
          <LinkRow key={`aw-${aw.label}-${idx}`} c={secC} icon="ribbon-outline" iconColor="#B45309" label={`${aw.label}${aw.year && !String(aw.label).includes(String(aw.year)) ? ` (${aw.year})` : ''}`} body={aw.awardBody || undefined} external={!awardListIdOf(aw)} onPress={awardListIdOf(aw) ? () => router.push(awardListHref(awardListIdOf(aw)!) as never) : aw.sourceUrl ? () => openExternalUrl(aw.sourceUrl) : undefined} />
        ))}
        {o.editorialRatings.map((item, idx) => {
          const unverified = isScoreUnverified(item);
          const isDirectLink = Boolean(item.sourceUrl) && !/isthewaterfree\.com/i.test(item.sourceUrl);
          const cleanTakeaway = (item.takeaway || '').replace(/\s*\(as listed by isthewaterfree\.com\)/gi, '').trim();
          return (
            <LinkRow
              key={`ed-${item.sourceName}-${idx}`}
              c={secC}
              icon="newspaper-outline"
              label={item.sourceName}
              body={cleanTakeaway && !/review\.?$/i.test(cleanTakeaway) ? cleanTakeaway : undefined}
              right={unverified ? t('Score unverified') : item.normalized100 != null ? item.rawScore || `${item.normalized100}/100` : t('Review')}
              external
              onPress={isDirectLink ? () => openExternalUrl(item.sourceUrl) : undefined}
            />
          );
        })}
        {o.youtubeReviews
          // a creator listed above as a critic with the same words is the same review: show it once (QA 12 Dec 2026, Capella Bangkok)
          .filter((yt) => {
            // compare the words after the first colon, so 'Walker Hotel Index Score: 28/50 ...' matches 'Walker Hotel Index (Ryan Walker): 28/50 ...'
            const n = (x?: string | null) => { const s = x || ''; const i = s.indexOf(':'); return (i >= 0 ? s.slice(i + 1) : s).toLowerCase().replace(/[^a-z0-9]+/g, ''); };
            const y = n(yt.takeaway);
            return y.length < 12 || !o.editorialRatings.some((ed) => { const e = n(ed.takeaway); return e.length >= 12 && (e.includes(y) || y.includes(e)); });
          })
          .map((yt, idx) => (
          <LinkRow key={`yt-${yt.creatorName}-${idx}`} c={secC} icon="logo-youtube" iconColor="#DC2626" label={`${yt.creatorName}${yt.sentiment ? ` · ${yt.sentiment}` : ''}`} body={yt.takeaway || undefined} right={isScoreUnverified(yt) ? t('Score unverified') : undefined} external onPress={() => openExternalUrl(yt.sourceUrl)} />
        ))}
      </Group>
      ) : null;
  const guestGroup = (
      (() => {
        const srcs = ((hotel.verifiedGuest?.licensed as any)?.sources || []) as { name: string; rating: number; scale: number; reviewCount?: number | null; url?: string }[];
        const listedSrcs = ((hotel.verifiedGuest?.licensed as any)?.listed || []) as { name: string; rating: number; scale: number; reviewCount?: number | null; url?: string }[];
        const hasTa = [...srcs, ...listedSrcs].some((x) => /tripadvisor/i.test(x.name));
        const total = Number(hotel.verifiedGuest?.licensed?.reviewCount || 0);
        const scaleOf = (x: { scale: number }) => (x.scale === 5 ? 5 : 10);
        return (
          <Group title={t('Guest ratings')} sub={total ? `${fmtNum(total)} ${t('reviews')}` : undefined} c={secC}>
            {(() => {
              const sites: GuestSite[] = [
                ...srcs.map((x) => ({ ...x })),
                ...listedSrcs.map((x) => ({ ...x, faded: true })),
                ...(!hasTa && ta ? [{ name: 'Tripadvisor', rating: ta.r, scale: 5, reviewCount: ta.n, url: ta.u, faded: ta.n != null && ta.n < 20 }] : []),
                ...(validLiveGoogle && !srcs.length ? [{ name: 'Google', rating: validLiveGoogle.rating, scale: 5, reviewCount: validLiveGoogle.reviewCount, url: validLiveGoogle.googleMapsUri, live: true }] : []),
              ];
              return sites.length ? (
                <View style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: secC.border }}>
                  <GuestRatings c={secC} sites={sites} guest100={o.guest100 ?? null} total={total} t={t} fmt={(n) => fmtNum(n)} onOpen={(u) => openExternalUrl(u)} />
                </View>
              ) : null;
            })()}
            {!srcs.length && !validLiveGoogle && !ta ? <TextRow c={secC} muted text={t('Guest scores still coming in.')} /> : null}
            {ta?.k || ta?.a?.length ? <TextRow c={secC} muted text={`Tripadvisor: ${[ta.k, ...(ta.a || [])].filter(Boolean).join(' · ')}`} /> : null}
            <LinkRow c={secC} icon="logo-google" label={t('Read reviews on Google Maps')} external onPress={() => openExternalUrl(validLiveGoogle?.googleMapsUri || liveGoogle?.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${hotel.name} ${hotel.location || hotel.country || ''}`)}`)} />
            <LinkRow c={secC} icon="chatbubbles-outline" label={t('Read reviews on Tripadvisor')} external onPress={() => openExternalUrl(ta?.u || getTripAdvisorUrl(hotel))} />
            <LinkRow c={secC} icon="information-circle-outline" label={t('How the score works')} onPress={() => { if (!showExplainer) void noteGoodMoment('score-breakdown'); setShowExplainer((p) => !p); }} last={!showExplainer} />
            {showExplainer ? (
              <View style={{ paddingBottom: 14, gap: 8 }}>
                <Text style={[styles.explainerEqText, { color: sc.ink }]}>{o.equationSummary}</Text>
                {o.weights.firstHand > 0 ? <Text style={[styles.explainerBullet, { color: sc.sub }]}>• {t('Our stay')}: {o.weights.firstHand}% · {o.ours100 != null ? `${o.personalScoreLabel ? `${o.personalScoreLabel.replace(/ /g, '')} → ` : ''}${o.ours100}%` : t('Unscored')}</Text> : null}
                {o.weights.critics > 0 ? <Text style={[styles.explainerBullet, { color: sc.sub }]}>• {t('Published Critics')}: {o.weights.critics}% · {o.critic100 != null ? `${o.critic100}%` : '—'}</Text> : null}
                {o.weights.guests > 0 ? <Text style={[styles.explainerBullet, { color: sc.sub }]}>• {t('Guests')}: {o.weights.guests}% · {o.guest100 != null ? `${o.guest100}%` : '—'}</Text> : null}
                <Text style={[styles.explainerBullet, { color: sc.sub }]}>• {t('Our stay: five categories, each out of 5.')} {t('Critics: only critics with a real published score.')} {t('Guests: every saved guest rating as a % of its maximum, weighted by review count; sites with under 20 reviews are shown but not counted.')}</Text>
                <Text style={[styles.explainerBullet, { color: sc.sub }]}>• {t('Fixed weights: 40/30/30 with all three, 55/45 with our stay and one other, 35/65 critics and guests, 100% with one source.')}</Text>
                {o.unverifiedEditorial && o.unverifiedEditorial.length > 0 ? (
                  <Text style={[styles.explainerBullet, { color: fgc('#92400E') }]}>
                    • {o.unverifiedEditorial.map((u) => u.sourceName).join(', ')}: {t('a score is mentioned but the exact figure could not be verified, so it is not counted.')}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </Group>
        );
      })()
  );

  // the cards under the price chart: in a line on a phone, in two level columns where there is room (Oliver 26 Dec 2026,
  // iPad and open Duo: beside the dates box there was only an empty column)
  const whenCard = (
        <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
          {/* the group heading above already says Prices (it showed twice, QA 12 Dec 2026) */}
          {hotel.priceRange ? <Text style={[styles.subtitle, { color: sc.sub }]}>{yearRange ?? `From ${hotel.priceRange}`}</Text> : null}
          <TipBubble tip="fold-hide-prices" when={isFoldable} />
          <WhenBox
            bookingUrl={hotel.bookingUrl}
            priceFrom={hotel.priceRange ? hotel.priceRange.replace(/\s*\/\s*night/i, '') : undefined}
            when={pickedWhen ?? when}
            nuiteeHotelId={hotel.nuiteeHotelId || undefined}
            searchQuery={[hotel.name, hotel.location, hotel.country].filter(Boolean).join(', ')}
            hotelName={hotel.name}
            brand={hotel.brand}
            hotelId={hotel.id}
            city={[hotel.location, hotel.country].filter(Boolean).join(', ')}
            onDatesChange={setBarDates}
          />
        </View>
  );
  const datesCard = (
        <PriceYearCard
          part="dates"
          beside={duoSpread}
          hotel={hotel}
          c={secC}
          dates={barDates}
          onPickDates={(a, b) => {
            pickDates(a, b);
            setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true }), 80);
          }}
        />
  );
  const perksCard = (
        <PerksYearCard
          hotelId={hotel.id}
          c={secC}
          onPickDates={(a, b) => {
            pickDates(a, b);
            setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true }), 80);
          }}
        />
  );
  const planGroup = (
    <>
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('More to do with this hotel')}</Text>
      </View>
      {/* every extra in plain sight, not behind "More" (Oliver, 27 Dec 2026: "highlight the more options ... like widgets") */}
      <View onLayout={(e) => setToolsW(Math.floor(e.nativeEvent.layout.width))} style={{ minHeight: 84 }}>
        {toolsW ? <ToolGrid width={toolsW} items={moreTools} /> : null}
      </View>
    </>
  );
  // ready-made head to heads with its nearest rivals
  const rivalsCard = (() => {
        const stop = new Set(['the', 'of', 'and', 'at', 'in', 'by', 'bay', 'beach', 'island', 'resort', 'city', 'north', 'south', 'east', 'west', 'new']);
        const locTokens = (x: Hotel) =>
          new Set(
            String(x.location || '')
              .split(/[,/&–—\-]+/)
              .flatMap((p) => {
                const trimmed = p.trim().toLowerCase();
                return [trimmed, ...trimmed.split(/\s+/)];
              })
              .filter((t) => t.length >= 4 && !stop.has(t))
          );
        const classifySetting = (x: Hotel) => {
          const hay = `${x.name} ${x.location} ${x.standout || ''} ${x.keyFacts?.beachOrReef || ''}`;
          if (/\b(safari|serengeti|masai mara|okavango|kruger|sabi|singita|tented camp|game reserve|bush|wilderness|gorilla|uluru|kangaroo island)\b/i.test(hay)) return 'safari';
          if (/\b(ski|courchevel|st\.?\s*moritz|gstaad|zermatt|verbier|alps|dolomites|aspen|vail|jackson hole|niseko|chamonix)\b/i.test(hay)) return 'alpine';
          const ln = `${x.name} ${x.location}`;
          if (/\b(tokyo|kyoto|osaka|london|paris|rome|milan|venice|florence|new york|manhattan|bangkok|singapore|hong kong|seoul|sydney|melbourne|dubai|doha|cairo|istanbul|barcelona|madrid|lisbon|zurich|vienna|amsterdam|cape town|auckland)\b/i.test(ln) && !/\b(beach resort|overwater|island resort|atoll)\b/i.test(ln)) return 'city';
          if (/\b(maldives|atoll|island|beach|overwater|lagoon|reef|bali|lombok|samui|phuket|krabi|bora bora|fiji|seychelles|mauritius|santorini|mykonos|amalfi|capri|sardinia|mallorca|bodrum|riviera maya|cabo|punta mita|anguilla|barth|turks|antigua|barbados|jamaica|bahamas|hawaii|maui)\b/i.test(hay)) return 'beach';
          if (/\b(cotswolds|somerset|wiltshire|countryside|estate|manor|tuscany|provence|winelands|napa|ryokan|hakone|yakushima|naoshima|scotland)\b/i.test(hay)) return 'countryside';
          return 'resort';
        };
        const parseGbp = (x: Hotel) => {
          const m = String(x.priceRange || '').match(/([\d,]{3,6})/);
          return m ? Number(m[1].replace(/,/g, '')) || null : null;
        };

        const baseLoc = locTokens(hotel);
        const baseSet = classifySetting(hotel);
        const baseGbp = parseGbp(hotel);
        const baseAi = /\ball[- ]inclusive\b/i.test(`${hotel.priceRange || ''} ${hotel.name}`);

        const pool = hotels.filter((r) => r.id !== hotel.id && r.country === hotel.country);
        const candidates =
          pool.length >= 3
            ? pool
            : [...pool, ...hotels.filter((r) => r.id !== hotel.id && r.region === hotel.region && r.country !== hotel.country)];

        const rivals = candidates
          .map((cand) => {
            let score = 0;
            const cLoc = locTokens(cand);
            const sameCountry = cand.country === hotel.country;
            let sharedLoc = false;
            cLoc.forEach((t) => { if (baseLoc.has(t)) sharedLoc = true; });
            if (sameCountry && sharedLoc) score += 48;
            else if (sameCountry) score += 18;
            else score += 5;

            const cSet = classifySetting(cand);
            if (cSet === baseSet) score += 24;
            else if ((baseSet === 'city' && cSet !== 'resort') || (cSet === 'city' && baseSet !== 'resort')) score -= 22;
            else if ((baseSet === 'safari' && cSet === 'beach') || (cSet === 'safari' && baseSet === 'beach')) score -= 16;

            const cAi = /\ball[- ]inclusive\b/i.test(`${cand.priceRange || ''} ${cand.name}`);
            if (cAi !== baseAi) score -= 12;

            const cGbp = parseGbp(cand);
            if (baseGbp && cGbp) {
              const ratio = Math.max(baseGbp, cGbp) / Math.min(baseGbp, cGbp);
              if (ratio <= 1.45) score += 22;
              else if (ratio <= 1.95) score += 12;
              else if (ratio <= 2.6) score += 2;
              else score -= 20;
            }

            const co = computeStayOdds(cand);
            if (o.greatStayOdds != null && co.greatStayOdds != null) {
              const diff = Math.abs(o.greatStayOdds - co.greatStayOdds);
              if (diff <= 6) score += 8;
              else if (diff <= 12) score += 4;
              score += 4;
            }
            if (co.firstHand) score += 7;
            else if (co.visited) score += 3;
            score += (co.greatStayOdds ?? 80) / 1000;
            return { cand, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 3)
          .map((x) => x.cand);
        if (!rivals.length) return null;
        return (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionEyebrow}>COMPARE</Text>
            <Text style={styles.sectionTitle}>Compare {hotel.name} vs. Top Rivals</Text>
            <View style={{ marginTop: 10, gap: 8 }}>
              {rivals.map((rv) => {
                const rvo = computeStayOdds(rv);
                return (
                  <Pressable accessibilityRole="button"
                    key={rv.id}
                    style={styles.sourceRow}
                    onPress={() => {
                      setCompareA(hotel.id);
                      setCompareB(rv.id);
                      setCompareC(null);
                      visitFullPage('compare');
                      router.push('/compare');
                    }}
                  >
                    <Ionicons name="git-compare-outline" size={18} color={Colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sourceTitle} numberOfLines={2}>
                        vs {rv.name}
                      </Text>
                      <Text style={styles.sourceBody} numberOfLines={1}>
                        {[rv.location, rv.country].filter(Boolean).join(", ")}
                        {rv.priceRange ? ` • ${rv.priceRange}` : ''}
                      </Text>
                    </View>
                    <View style={styles.sourceScorePill}>
                      <Text style={styles.sourceScoreText}>
                        {rvo.greatStayOdds != null ? `${rvo.greatStayOdds}%` : rvo.tierLabel} →
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
              {/* Compare has three slots: this hotel and its top two rivals. The button said "Compare All 3" while a
                  third rival was listed above and left out (QA 12 Dec 2026), so it now says what it opens */}
              {rivals.length >= 1 ? (
                <Pressable accessibilityRole="button"
                  style={[
                    styles.sourceRow,
                    { backgroundColor: bgc('#FFF7ED'), borderColor: bdc('#FED7AA'), justifyContent: 'center' },
                  ]}
                  onPress={() => {
                    setCompareA(hotel.id);
                    setCompareB(rivals[0].id);
                    setCompareC(rivals[1]?.id ?? null);
                    // name the three in the link too, so the Compare tab can't fall back to an older link's hotels
                    router.push({ pathname: '/compare', params: { a: hotel.id, b: rivals[0].id, c: rivals[1]?.id ?? '' } });
                  }}
                >
                  <Ionicons name="layers-outline" size={16} color={Colors.accent} />
                  {/* names the two it opens: "the top 2 rivals" under three rows read as the two highest scores
                      (Kempinski, Chatrium) while it opens the first two rows (QA 12 Dec 2026) */}
                  <Text style={[styles.sourceTitle, { color: Colors.accent, flexShrink: 1, textAlign: 'center' }]} numberOfLines={2}>
                    {rivals.length >= 2
                      ? `${t('Compare with {a} and {b}', { a: rivalShort(rivals[0], rivals[1]), b: rivalShort(rivals[1], rivals[0]) })} →`
                      : `${t('Compare with {name}', { name: rivals[0].name })} →`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })();
  useEffect(() => {
    if (tabbed) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [tabbed, spreadTab, hotel.id]);
  // ---- the wall of photos on an open folding phone ----
  const sharp = sharpHotelPhoto(hotel.id, hotel.thumbnail, sharpPhotoUri(hotel.id));
  const heroPic: Photo = { source: sharp.source, placeholder: sharp.placeholder };
  const nPics = allPhotos.length;
  const pic = (i: number): Photo => (nPics > 1 && i % nPics ? { source: { uri: allPhotos[i % nPics] }, backup: heroPic.source } : heroPic);
  const least = priceYear ? extremes(priceYear, todayIso()).low : null;
  const thisMonth = new Date().getMonth();
  const five = (k: string, v: number | null | undefined) => (v != null ? `${t(k)} ${v}/5` : '');
  const guestSays = o.verifiedGuest;
  const topSights = useTopSights(hotel, tabbed);
  const topSight = topSights[0];
  const wall: WallTopic<SpreadTab>[] = [
    {
      k: 'stay',
      label: o.firstHand || o.visited ? 'Our stay' : 'Overview',
      big: o.firstHand ? (o.personalScoreLabel ? o.personalScoreLabel.replace(/ /g, '') : undefined) : undefined,
      sub: o.firstHand && s ? [five('Rooms', s.rooms), five('Food', s.food), five('Service', s.service)].filter(Boolean).join(' · ') : hotel.standout ? t(hotel.standout) : undefined,
      photo: pic(3),
    },
    {
      k: 'prices',
      label: 'Prices',
      big: least && guideMoney ? t('~{0} a night', { 0: guideMoney(least.gbp) }) : priceFrom ? `${t('from')} ${priceFrom}` : undefined,
      sub: least && guideMoney ? `${t('Cheapest week')}: ${weekSpan(least.from, addDays(least.from, 6))}` : t('Check Live Prices'),
      photo: pic(1),
    },
    ...(climate
      ? [{ k: 'weather' as const, label: 'Weather', big: showTemp((climate.sea ?? climate.high)[thisMonth]), sub: t(climate.sea ? 'sea in {0}' : 'usual high in {0}', { 0: monthLong(thisMonth) }), photo: pic(4) }]
      : []),
    {
      k: 'reviews',
      label: 'Reviews',
      big: guestSays ? `${guestSays.rating.toFixed(1)}${guestSays.scale === 10 ? '' : `/${guestSays.scale}`}` : undefined,
      sub: guestSays?.reviewCount ? t('from {0} guests', { 0: fmtNum(guestSays.reviewCount) }) : o.critic100 != null ? `${t('Critics')} ${Math.round(o.critic100)}%` : undefined,
      photo: pic(5),
    },
    { k: 'nearby', label: 'Nearby', big: topSight ? topSight.name : (hotel.location || hotel.country || '').split(',')[0].trim(), sub: topSight ? topSight.id.startsWith('island:') ? `${t('Private island')}${Number.isFinite(topSight.km) ? ` · ${awayText(topSight.km)}` : ''}` : `${awayText(topSight.km)}${topSights[1] ? ` · ${topSights[1].name}` : ''}` : t('Map and directions'), photo: pic(nPics >= 7 ? nPics - 1 : 2) },
  ];
  const topic = wall.find((x) => x.k === spreadTab);
  useEffect(() => {
    if (!tabbed || !topic || !focused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSpreadTab(null);
      return true;
    });
    return () => sub.remove();
  }, [tabbed, topic, focused]);
  const inside = tabbed && Boolean(topic);
  useEffect(() => {
    onInside?.(inside ? () => setSpreadTab(null) : null);
  }, [inside, onInside]);
  const wallTop = Platform.OS === 'ios' ? Math.max(insets.top, 18) : 4;
  const wallBottom = Math.max(insets.bottom - (Platform.OS === 'ios' ? 6 : 0), 14);
  const scorecardPage = (
    <ScrollView
      ref={scrollRef}
      onLayout={(e) => setFit('scrollH', e.nativeEvent.layout.height)}
      style={[styles.scroll, { backgroundColor: tabbed ? colors.sand : sc.pageBg }]}
      contentContainerStyle={[
        styles.content,
        { padding: duoSpread ? 18 : 0, paddingBottom: tabbed ? 20 : !isSidePane && !tabletopSplit ? 104 : 40 },
        tabbed && { paddingTop: 0 },
        isSidePane && styles.contentSidePane,
      ]}
      showsVerticalScrollIndicator={false}
      // with the "Ask about this hotel" keyboard up, the first tap on Map, a tile or a chip only closed the keyboard
      // (QA 12 Dec: Map took 2-3 taps); now it does its job and the keyboard goes too
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <PhotoViewerModal photos={allPhotos} start={photoAt} name={hotel.name} onClose={() => setPhotoAt(null)} />

      {/* CONCEPT C: Unfolded iPhone Duo / Foldable / Tablet 2-Column Magazine Spread */}
      {tabbed ? (
        topic ? (
          <View style={{ paddingLeft: railL, paddingRight: railR, paddingTop: wallTop }}>
            <HotelWallBand topic={topic} height={Math.round(Math.min(300, winH * 0.36))} score={o.greatStayOdds} hotel={hotel} />
          </View>
        ) : null
      ) : duoSpread ? (
        <View style={[styles.duoSpreadRow, { paddingLeft: railL, paddingRight: railR }]}>
          {/* Left Column: Unobstructed tall rounded photography + thumbnail strip + filmed video preview */}
          <View style={styles.duoLeftCol}>
            <Pressable
              onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(0)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${hotel.name}, ${t('Photos')}`}
              style={styles.duoHeroWrap}
            >
              {/* the full-size original over the 800 px bundled copy: the tall open-phone column showed it soft (Oliver 14 Dec) */}
              <Image
                source={sharpHotelPhoto(hotel.id, hotel.thumbnail, sharpPhotoUri(hotel.id)).source}
                placeholder={sharpHotelPhoto(hotel.id, hotel.thumbnail, sharpPhotoUri(hotel.id)).placeholder}
                placeholderContentFit="cover"
                style={styles.duoHeroImg}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              {/* the StayOdds Gap sits in the Verdict card beside the photo here, so it isn't shown twice */}
              {allPhotos.length > 1 ? (
                <View style={styles.photoCountPill}>
                  <Ionicons name="images-outline" size={12} color="#FFFFFF" />
                  <Text style={styles.photoCountText}>{allPhotos.length} photos</Text>
                </View>
              ) : null}
            </Pressable>

            {galleryRest.length >= 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.duoThumbStrip}>
                {allPhotos.slice(0, 6).map((u, k) => (
                  <Pressable key={u} onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(k)} accessibilityRole="imagebutton" accessibilityLabel={`${t('Photo')} ${k + 1}`}>
                    <Image
                      source={k === 0 ? resolveHotelPhotoSource(hotel.id, u) : { uri: u }}
                      style={[styles.duoThumbImg, k === 0 && { borderWidth: 2, borderColor: sc.ink }]}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {hotel.photoCredit ? (
              <Pressable accessibilityRole="button" onPress={() => openExternalUrl(hotel.photoCredit!.url)}>
                <Text style={{ fontSize: 11, color: sc.muted, paddingHorizontal: 4 }}>
                  {hotel.photoCredit.text}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* Right Column: Warm Apricot ShareCardV2 Panel */}
          <View style={[styles.duoRightPanel, { backgroundColor: sc.bg, borderColor: sc.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <View>
                <Text
                  style={[styles.scBigScore, { color: sc.orange }]}
                  maxFontSizeMultiplier={1.6}
                  accessibilityLabel={o.greatStayOdds != null ? `StayOdds score ${o.greatStayOdds} percent` : 'StayOdds score not available yet'}
                >
                  {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                </Text>
                <Text style={[styles.scScoreCaption, { color: sc.sub }]}>StayOdds score</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6, flexShrink: 1 }}>
                {propStatus.tone === 'danger' || propStatus.tone === 'warn' ? (
                  <View style={[styles.scAlertBadge, { backgroundColor: bgc(propStatus.tone === 'danger' ? '#FEE2E2' : '#FEF3C7') }]}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: fgc(propStatus.tone === 'danger' ? '#991B1B' : '#92400E') }}>
                      {propStatus.badge}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={{ gap: 3 }}>
              <Text style={[styles.scTitle, { color: sc.ink }]} numberOfLines={2}>
                {hotel.name}
              </Text>
              <Text style={[styles.scSubtitle, { color: sc.sub }]}>
                {[hotel.location, hotel.country].filter(Boolean).join(", ")}
                {brandInfo.primaryBrand !== 'Independent & Boutique' ? ` · ${brandInfo.primaryBrand}` : ''}
                {hotel.priceRange ? ` · from ${hotel.priceRange}` : ''}
              </Text>
            </View>

            {verdictBarCard}

            <WhyThisScore hotel={hotel} odds={o} c={secC} />

            {quickActionBar}

            {/* only where there's no bottom bar: on the Fold both showed "Check Live Prices" at once (9 Dec) */}
            {isSidePane || tabletopSplit ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1.2 }}
                  style={[styles.scPrimaryCta, { backgroundColor: sc.orange, flex: 1.2 }]}
                  onPress={openPricesTab}
                  accessibilityRole="button"
                >
                  <Text style={styles.scPrimaryCtaText}>{t('Check Live Prices')}</Text>
                </PressableBounce>
              </View>
            ) : null}

            {/* our film sits under the score, so the photo column and this panel end level */}
            {videoUrl && !isShortTour ? (
              <View style={[styles.scWhiteCard, { backgroundColor: sc.card, borderColor: sc.border, padding: 10 }]}>
                <InlineVideo url={videoUrl} aspect={16 / 9} badge="Our filmed stay" />
              </View>
            ) : null}
            {/* a shelf of tall posters instead of one narrow player in a wide card (Oliver 14 Dec) */}
            {hotelShorts.length ? <ShortsShelf shorts={hotelShorts} ink={sc.ink} sub={sc.muted} card={sc.card} border={sc.border} posterW={170} /> : null}


          </View>
        </View>
      ) : (
        /* CONCEPT B: Folded Phone / Portrait / Side-Pane — Full-Bleed Resort Photo + Overlapping Warm Apricot Sheet */
        <View>
          {!tabletopSplit ? (
            <Pressable
              onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(0)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${hotel.name}, ${t('Photos')}`}
              style={[styles.bHeroWrap, isSidePane && { borderRadius: 24 }]}
            >
              <Image
                source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)}
                style={[
                  styles.bHeroImg,
                  {
                    height: isSidePane
                      ? 225
                      : Platform.OS === 'android'
                        ? Math.min(440, Math.max(320, Math.round(winW * 0.95)))
                        : (() => {
                            const full = Math.min(360, Math.max(260, Math.round(winW * 0.68)));
                            const { scrollH, sheetH, barH } = fitBox;
                            if (!scrollH || !sheetH || !barH) return full;
                            // the sheet overlaps the photo by 24
                            return Math.max(200, Math.min(full, scrollH - barH - sheetH + 24 - 4));
                          })(),
                  },
                ]}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              {Platform.OS === 'android' && !isSidePane ? (
                // Android: the big photo-led header — the StayOdds score in large orange numbers over the photo
                <>
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.12)' }]} />
                  <View pointerEvents="none" style={styles.aHeroShade} />
                  <View pointerEvents="none" style={[styles.aHeroText, { left: 20 + railL, right: 20 + railR }]}>
                    <Text
                      style={styles.aHeroScore}
                      accessibilityLabel={o.greatStayOdds != null ? `StayOdds score ${o.greatStayOdds} percent` : 'StayOdds score not available yet'}
                    >
                      {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                    </Text>
                    <Text style={styles.aHeroLabel}>STAYODDS</Text>
                  </View>
                </>
              ) : null}
              {/* folded Duo: the clock and Wi-Fi sit on the photo's right edge, so it fades to the app's own light or dark there
                  and they read on any photo (Oliver 24 Dec 2026) */}
              {Platform.OS === 'ios' && railR > 40 ? (
                <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: railR + 36, experimental_backgroundImage: isDark ? 'linear-gradient(to left, rgba(20,18,16,0.82) 0%, rgba(20,18,16,0.7) 55%, rgba(20,18,16,0) 100%)' : 'linear-gradient(to left, rgba(255,252,247,0.86) 0%, rgba(255,252,247,0.72) 55%, rgba(255,252,247,0) 100%)' } as never} />
              ) : null}
              {/* top-left: clear of the side rail (folded Duo) and of the Android score over the photo */}
              <View pointerEvents="none" style={{ position: 'absolute', left: 12 + railL, top: 12 }}>
                <GapPanel hotel={hotel} compact />
              </View>
              {/* the hotel's brand logo on the photo (QA 12 Dec 2026: none on the hero on iPhone or iPad), bottom right, clear
                  of the score sheet that overlaps the photo's last 24 pt */}
              {hasBrandLogo ? (
                <View pointerEvents="none" style={{ position: 'absolute', right: 14 + railR, bottom: 36 }}>
                  <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={isSidePane ? 22 : 24} maxWidth={150} />
                </View>
              ) : null}
              {isSidePane && onFullScreen ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={onFullScreen}
                  hitSlop={8}
                  style={({ pressed }) => [{ position: 'absolute', left: 14, bottom: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: sc.orange }, pressed && { opacity: 0.8 }]}
                >
                  <Ionicons name="expand-outline" size={15} color="#FFFFFF" />
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' }}>{t('Full screen')}</Text>
                </Pressable>
              ) : null}
              {allPhotos.length > 1 ? (
                <View style={[styles.photoCountPill, { top: 12, bottom: undefined, right: 12 + railR }]}>
                  <Ionicons name="images-outline" size={12} color="#FFFFFF" />
                  <Text style={styles.photoCountText}>1 / {allPhotos.length}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}

          <View
            onLayout={(e) => {
              setSheetY(e.nativeEvent.layout.y);
              setFit('sheetH', e.nativeEvent.layout.height);
            }}
            style={[
              styles.bSheet,
              {
                backgroundColor: sc.bg,
                borderColor: sc.border,
                marginTop: tabletopSplit ? 0 : -24,
                paddingLeft: 18 + railL,
                paddingRight: 18 + railR,
              },
            ]}
          >
            {/* Header Row: Giant Orange StayOdds % + Hotel Name + Location */}
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
              {Platform.OS === 'android' && !isSidePane && !tabletopSplit ? null : Platform.OS === 'android' && !isDark ? (
                // Android light (Material You): the score as a ring (side pane / tabletop, where there's no photo header)
                <ScoreRing value={o.greatStayOdds} size={104} thickness={9} fill={sc.bg} track="#FFC4A8" color="#C2410C" caption="StayOdds" />
              ) : (
              <View style={{ alignItems: 'flex-start' }}>
                <Text
                  style={[styles.scBigScoreCompact, { color: sc.orange }]}
                  maxFontSizeMultiplier={1.6}
                  accessibilityLabel={o.greatStayOdds != null ? `StayOdds score ${o.greatStayOdds} percent` : 'StayOdds score not available yet'}
                >
                  {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                </Text>
                <Text style={[styles.scScoreCaption, { color: sc.sub }]}>StayOdds</Text>
              </View>
              )}
              <View style={{ flex: 1, minWidth: 0, gap: 3, paddingTop: 2 }}>
                <Text style={[styles.scTitleCompact, { color: sc.ink }]} numberOfLines={3}>
                  {hotel.name}
                </Text>
                <Text style={[styles.scSubtitle, { color: sc.sub }]}>
                  {[hotel.location, hotel.country].filter(Boolean).join(", ")}
                  {!hasBrandLogo && brandInfo.primaryBrand !== 'Independent & Boutique' ? ` · ${brandInfo.primaryBrand}` : ''}
                </Text>
                {/* the brand's logo sits on the big photo (below); here only when there's no photo header (tabletop) */}
                {hasBrandLogo && tabletopSplit ? (
                  <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={22} maxWidth={140} style={{ marginTop: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: sc.border }} />
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {isSidePane && onStartCompare ? (
                    <Pressable accessibilityRole="button"
                      onPress={() => {
                        lightImpact();
                        onStartCompare();
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: comparingActive ? sc.orange : sc.pill,
                      }}
                    >
                      <Ionicons name="git-compare-outline" size={12} color={comparingActive ? '#FFFFFF' : sc.deep} />
                      <Text style={{ fontSize: 11, fontWeight: '800', color: comparingActive ? '#FFFFFF' : sc.deep }}>
                        {comparingActive ? 'Picking…' : 'Split Compare'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>

            {stripPhotos.length >= 2 ? (
              // on a wide sheet (iPad side pane, landscape) the thumbnails share the whole width instead of leaving a gap
              // on the right (QA 12 Dec 2026, iPad); on a phone they keep 96 pt and scroll
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bThumbStrip} onLayout={(e) => setStripW(e.nativeEvent.layout.width)}>
                {stripPhotos.slice(0, 6).map((u, k) => (
                  <Pressable key={u} onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(k + 1)} accessibilityRole="imagebutton" accessibilityLabel={`${t('Photo')} ${k + 2}`}>
                    <Image source={{ uri: u }} style={[styles.bThumbImg, thumbFill]} contentFit="cover" cachePolicy="memory-disk" />
                    {k === 5 && stripPhotos.length > 6 ? (
                      <View style={styles.photoMore}>
                        <Text style={styles.photoMoreTxt}>+{stripPhotos.length - 6}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}

            {hotel.photoCredit ? (
              <Pressable accessibilityRole="button" onPress={() => openExternalUrl(hotel.photoCredit!.url)}>
                <Text style={{ fontSize: 11, color: sc.muted }}>{hotel.photoCredit.text}</Text>
              </Pressable>
            ) : null}

            {quickActionBar}
            {/* beside a list there is no bar along the bottom, so the same line sits here */}
            {isSidePane ? <VisitNowBar {...visit} card={{ backgroundColor: sc.pill, borderColor: sc.border }} fallback={<></>} /> : null}
          </View>
        </View>
      )}

      {/* Detailed Tabs Section — 100% of StayOdds Data Preserved */}
      <View
        onLayout={(e) => setBodyY(e.nativeEvent.layout.y)}
        style={[
          styles.detailBody,
          duoSpread
            ? { paddingLeft: railL, paddingRight: railR }
            : { paddingLeft: 14 + railL, paddingRight: 14 + railR },
        ]}
      >

        <RankListModal
          listKey={rankList}
          me={hotel.id}
          onClose={() => setRankList(null)}
          onOpenHotel={(id) => router.push({ pathname: '/hotel/[id]', params: { id } })}
        />

      {/* Hotel page sections (Dec 2026 redesign): one scroll of Apple-style grouped lists — no tabs, nothing removed */}
      {/* street-level look at the entrance (Apple Look Around / Google Street View), the first thing on the page (Oliver
          25 Dec 2026: "really cool and useful and don't want it hidden"); takes no room where there's no imagery */}
      {tabbed ? (
        // the same blocks as the long page below, nothing left out
        <>
          {spreadTab === 'stay' ? (
            <>
              {quickActionBar}
              <StayedHere hotelId={hotel.id} />
              {planGroup}
              <TwoColumns
                key={hotel.id}
                items={[
                  { key: 'film', node: videoUrl && !isShortTour ? <View style={{ borderRadius: 24, overflow: 'hidden' }}><InlineVideo url={videoUrl} aspect={16 / 9} badge="Our filmed stay" /></View> : null },
                  { key: 'verdict', node: verdictBarCard },
                  { key: 'ours', node: ourStayGroup },
                  { key: 'take', node: takeawaysInVerdict ? null : takeaways },
                  { key: 'why', node: <WhyThisScore hotel={hotel} odds={o} c={secC} /> },
                  { key: 'glance', node: glanceCard },
                  { key: 'know', node: knowCard },
                ]}
              />
              {hotelShorts.length ? <ShortsShelf shorts={hotelShorts} ink={sc.ink} sub={sc.muted} card={sc.card} border={sc.border} posterW={170} /> : null}
              {hotel.photoCredit ? (
                <Pressable accessibilityRole="button" onPress={() => openExternalUrl(hotel.photoCredit!.url)}>
                  <Text style={{ fontSize: 11, color: sc.muted }}>{hotel.photoCredit.text}</Text>
                </Pressable>
              ) : null}
            </>
          ) : spreadTab === 'prices' ? (
            <View onLayout={(e) => setPricesY(e.nativeEvent.layout.y)}>
              <VisitNowBar {...visit} card={{ backgroundColor: sc.card, borderColor: sc.border }} fallback={<></>} />
              <View style={{ height: 14 }} />
              <PriceYearCard
                part="chart"
                hotel={hotel}
                c={secC}
                dates={barDates}
                onPickDates={(a, b) => {
                  pickDates(a, b);
                  setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true }), 80);
                }}
              />
              <InsightBox hotel={hotel} style={{ marginTop: 14 }} />
              <View onLayout={(e) => setDatesY(e.nativeEvent.layout.y)}>
                <TwoColumns
                  key={hotel.id}
                  beside="dates"
                  again={`${barDates?.checkin}${barDates?.checkout}${barDates?.total ?? ''}${Boolean(priceYear)}`}
                  items={[
                    { key: 'when', node: whenCard },
                    { key: 'dates', node: priceYear ? <View style={{ marginTop: -12 }}>{datesCard}</View> : null },
                    { key: 'perks', node: <View style={{ marginTop: -12 }}>{perksCard}</View> },
                    { key: 'scout', node: <AIInsightCard hotel={hotel} c={secC} part="scout" /> },
                  ]}
                />
              </View>
            </View>
          ) : spreadTab === 'weather' ? (
            <WeatherYearCard hotel={hotel} c={secC} />
          ) : spreadTab === 'reviews' ? (
            <TwoColumns
              key={`${hotel.id}-r`}
              items={[
                { key: 'guests', node: guestGroup },
                { key: 'critics', node: critics },
                { key: 'rank', node: rankCard },
                { key: 'rivals', node: rivalsCard },
              ]}
            />
          ) : (
            <>
            {hasCoords ? <NearbyPlaces hotel={hotel} /> : null}
            <TwoColumns
              key={`${hotel.id}-n`}
              items={[
                { key: 'look', node: hasCoords ? <LookAroundCard hotel={hotel} c={secC} /> : null },
                { key: 'ask', node: <AIInsightCard hotel={hotel} c={secC} part="ask" /> },
              ]}
            />
            </>
          )}
        </>
      ) : (
        <>
      <StayedHere hotelId={hotel.id} />
      {duoSpread ? (
        // open folding phones and tablets: two columns, so nothing stretches across an empty screen (Oliver 26 Dec 2026)
        <TwoColumns
          key={hotel.id}
          items={[
            { key: 'look', node: hasCoords ? <LookAroundCard hotel={hotel} c={secC} /> : null },
            { key: 'ours', node: o.firstHand ? ourStayGroup : null },
            { key: 'guests', node: guestGroup },
            { key: 'take', node: takeaways },
            { key: 'glance', node: glanceCard },
            { key: 'know', node: knowCard },
          ]}
        />
      ) : (
        <>
          {hasCoords ? <LookAroundCard hotel={hotel} c={secC} /> : null}
          {/* order (Oliver 25 Dec 2026): every score (ours, then guests), the things to know, the year of prices and your dates, then everything else */}
          {o.firstHand ? ourStayGroup : null}
          {guestGroup}
          {takeaways}
          {glanceCard}
          {knowCard}
        </>
      )}
      {/* no prices for the year: the weather stands on its own, not under a "Prices" heading */}
      {priceYear ? null : <WeatherYearCard hotel={hotel} c={secC} />}
      {/* prices near the top, the year's chart first (Oliver 25 Dec 2026: "higher up on the page and not hidden at the bottom") */}
      <View onLayout={(e) => setPricesY(e.nativeEvent.layout.y)}>
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Prices')}</Text>
      </View>
        <PriceYearCard
          part="chart"
          hotel={hotel}
          c={secC}
          dates={barDates}
          onPickDates={(a, b) => {
            pickDates(a, b);
            setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true }), 80);
          }}
        />
        {priceYear ? <WeatherYearCard hotel={hotel} c={secC} /> : null}
        <InsightBox hotel={hotel} style={{ marginTop: 14 }} />
        <View onLayout={(e) => setDatesY(e.nativeEvent.layout.y)}>
          {duoSpread ? (
            <TwoColumns
              key={hotel.id}
              beside="dates"
              again={`${barDates?.checkin}${barDates?.checkout}${barDates?.total ?? ''}${Boolean(priceYear)}`}
              items={[
                { key: 'when', node: whenCard },
                { key: 'dates', node: priceYear ? <View style={{ marginTop: -12 }}>{datesCard}</View> : null },
                { key: 'perks', node: <View style={{ marginTop: -12 }}>{perksCard}</View> },
                { key: 'ask', node: <AIInsightCard hotel={hotel} c={secC} part="ask" /> },
                { key: 'scout', node: <AIInsightCard hotel={hotel} c={secC} part="scout" /> },
                { key: 'rank', node: rankCard },
                { key: 'critics', node: critics },
                { key: 'rivals', node: rivalsCard },
                { key: 'near', node: hasCoords ? <NearbyPlaces hotel={hotel} light /> : null },
                { key: 'plan', node: planGroup },
                { key: 'ours', node: o.firstHand ? null : ourStayGroup },
              ]}
            />
          ) : (
            <>
              {whenCard}
              {datesCard}
              {perksCard}
            </>
          )}
        </View>
      </View>
      {duoSpread ? null : (
        <>
          <AIInsightCard hotel={hotel} c={secC} part="ask" />
          {/* On-device AI (Apple Intelligence / Gemini Nano) + Rate Scout (live prices across six weeks) */}
          <AIInsightCard hotel={hotel} c={secC} part="scout" />
          {/* a hotel we haven't scored: only the line saying so, so it waits down here */}
          {o.firstHand ? null : ourStayGroup}
          {rankCard}
          {critics}
          {hasCoords ? <View style={{ marginTop: 22 }}><NearbyPlaces hotel={hotel} light /></View> : null}
          {planGroup}
          {rivalsCard}
        </>
      )}
        </>
      )}
      </View>
    </ScrollView>
  );
  const scorecardScroll = !tabbed ? (
    scorecardPage
  ) : topic ? (
    <View style={{ flex: 1, backgroundColor: sc.pageBg }}>
      {scorecardPage}
      <HotelWallStrip topics={wall} value={topic.k} photo={heroPic} onPick={setSpreadTab} onWall={() => setSpreadTab(null)} padding={{ left: 18 + railL, right: 18 + railR, bottom: wallBottom }} />
    </View>
  ) : (
    <>
      <HotelPhotoWall
        hotel={hotel}
        score={o.greatStayOdds}
        photo={heroPic}
        count={nPics}
        alert={propStatus.tone === 'danger' || propStatus.tone === 'warn' ? { text: propStatus.badge, danger: propStatus.tone === 'danger' } : undefined}
        topics={wall}
        padding={{ left: 18 + railL, right: 18 + railR, top: wallTop, bottom: wallBottom }}
        onPick={setSpreadTab}
        onPhotos={() => setPhotoAt(0)}
        onHold={() => void pinToWidget()}
      />
      <PhotoViewerModal photos={allPhotos} start={photoAt} name={hotel.name} onClose={() => setPhotoAt(null)} />
    </>
  );

  const barRange = barDates ? t('{0} to {1}', { 0: shortDate(barDates.checkin), 1: shortDate(barDates.checkout) }) : '';
  // big screens: bigger words and button, in line with the page's own column rather than out at the screen's corners
  const bigBar = Math.min(winW, winH) >= 600;
  const barSide = bigBar ? Math.max(20, Math.round((winW - 1120) / 2) + 2) : 16;
  const stickyBottomBar = !isSidePane && !tabletopSplit && !tabbed ? (
    <View
      onLayout={(e) => setFit('barH', e.nativeEvent.layout.height)}
      style={[
        styles.stickyBar,
        {
          // solid: at 96% the page's text showed through at night (QA 12 Dec 2026, folded Duo)
          backgroundColor: isDark ? '#1A1613' : '#FFFFFF',
          borderTopColor: sc.border,
          paddingLeft: barSide + railL,
          paddingRight: barSide + railR,
        },
        bigBar && { paddingVertical: 16, gap: 24 },
      ]}
    >
      <VisitNowBar
        {...visit}
        fallback={<>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.stickyPriceLabel, bigBar && { fontSize: 17 }, { color: sc.muted }]}>
          {barDates
            ? // dates and nights on their own lines: "25 Oct to 27 Oct · 2 / nights" broke in two and met the screen's round corner
              barDates.total ? barRange : [t('Your dates'), barDates.nights === 1 ? t('1 night') : t('{0} nights', { 0: barDates.nights })].join(' · ')
            : hotel.priceRange ? t('Typical nightly rate') : t('Live partner rates')}
        </Text>
        {/* a long range on a narrow screen ("From £400–£700/night") shrinks a little, then wraps, rather than cut */}
        <Text style={[styles.stickyPriceVal, bigBar && { fontSize: 25 }, { color: sc.ink }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
          {barDates
            ? // the live total once it's in, the dates picked under Prices until then
              barDates.total || barRange
            : hotel.priceRange
              ? `From ${hotel.priceRange}`
              : t('Pick your dates')}
        </Text>
      </View>
      <PressableBounce scaleTo={0.94} wrapStyle={{ flexShrink: 0 }}
        style={[styles.stickyCtaBtn, bigBar && { paddingHorizontal: 30, paddingVertical: 18 }, { backgroundColor: sc.orange, flexShrink: 0 }]}
        onPress={openPricesTab}
        accessibilityRole="button"
      >
        <Text style={[styles.stickyCtaText, bigBar && { fontSize: 20 }]}>{t('Check Live Prices')}</Text>
      </PressableBounce>
        </>}
      />
    </View>
  ) : null;

  const modals = (
    <>
      <ShareCardModal
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        mode="single"
        hotel={hotel}
        odds={o}
      />
      <ShortlistModal
        visible={showShortlistModal}
        hotelId={hotel.id}
        hotelName={hotel.name}
        onClose={() => setShowShortlistModal(false)}
      />
    </>
  );

  if (tabletopSplit) {
    return (
      <View style={{ flex: 1, backgroundColor: sc.pageBg }}>
        {/* Top Half: Embedded YouTube review video or full-bleed hero photo */}
        <View style={{ flex: 1, backgroundColor: bgc('#0D1114'), justifyContent: 'center', overflow: 'hidden' }}>
          {videoUrl ? (
            <View style={{ paddingHorizontal: 14, width: '100%' }}>
              <InlineVideo
                url={videoUrl}
                aspect={16 / 9}
                badge={hotel.coverageType === 'Short Tour' ? 'Our short' : 'Our video review'}
              />
            </View>
          ) : (
            <Pressable
              style={{ flex: 1 }}
              onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(0)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${hotel.name}, ${t('Photos')}`}
            >
              <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 14,
                  right: 14,
                  bottom: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: 'rgba(13, 18, 22, 0.82)',
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 16,
                }}
              >
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={{ color: fgc('#FFFFFF'), fontSize: 16, fontFamily: Fonts.serifBold, fontWeight: '700' }} numberOfLines={1}>
                    {hotel.name}
                  </Text>
                  <Text style={{ color: 'rgba(226, 232, 240, 0.85)', fontSize: 12 }} numberOfLines={1}>
                    {[hotel.location, hotel.country].filter(Boolean).join(", ")}
                  </Text>
                </View>
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: sc.orange,
                  }}
                >
                  <Text style={{ color: fgc('#FFFFFF'), fontSize: 13, fontFamily: Fonts.sansExtra, fontWeight: '800' }}>
                    {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                  </Text>
                </View>
              </View>
            </Pressable>
          )}
        </View>

        {/* 40pt Empty Fold-Division Band — zero controls overlap the horizontal fold crease */}
        <View
          style={{
            height: FOLD_DIVISION_BAND,
            backgroundColor: sc.pageBg,
            alignItems: 'center',
            justifyContent: 'center',
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: sc.border,
          }}
        >
          <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: sc.border }} />
        </View>

        {/* Bottom Half: Full StayOdds scorecard, ratings & controls */}
        <View style={{ flex: 1 }}>{scorecardScroll}</View>
        {modals}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: sc.pageBg }}>
      {scorecardScroll}
      {stickyBottomBar}
      {modals}
    </View>
  );
}

const lightStyles = StyleSheet.create({
  // ShareCardV2 Concept B (folded photo + apricot sheet) & Concept C (unfolded Duo 2-col spread)
  duoSpreadRow: {
    flexDirection: 'row',
    // both columns end level: the photo grows to the panel's height, so there's no empty gap beside the thumbnails
    alignItems: 'stretch',
    gap: 18,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  duoLeftCol: {
    flex: 0.96,
    minWidth: 0,
    gap: 10,
  },
  duoHeroWrap: {
    flex: 1,
    minHeight: 300,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#2A2521',
  },
  duoHeroImg: {
    width: '100%',
    height: '100%',
    minHeight: 300,
  },
  duoThumbStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  duoThumbImg: {
    width: 84,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#E5DDD2',
  },
  duoRightPanel: {
    flex: 1.04,
    minWidth: 0,
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  bHeroWrap: {
    width: '100%',
    backgroundColor: '#1E1B18',
    overflow: 'hidden',
  },
  bHeroImg: {
    width: '100%',
  },
  bSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 12,
  },
  bThumbStrip: {
    gap: 8,
  },
  bThumbImg: {
    width: 96,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#E5DDD2',
  },
  photoCountPill: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 30, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  photoCountText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  scBigScore: {
    fontSize: 54,
    fontWeight: '900',
    letterSpacing: -2.4,
    lineHeight: 56,
  },
  scBigScoreCompact: {
    fontSize: 46,
    fontWeight: '900',
    letterSpacing: -2.1,
    lineHeight: 48,
  },
  scScoreCaption: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 1,
  },
  scAlertBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  scTitle: { fontFamily: Fonts.serif,
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  scTitleCompact: { fontFamily: Fonts.serif,
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  scSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  scPillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  scStatPill: {
    flexGrow: 1,
    minWidth: 92,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  scStatBig: {
    fontSize: 14,
    fontWeight: '800',
  },
  scStatSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  scWhiteCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  scCardHeading: {
    fontSize: 15,
    fontWeight: '800',
  },
  scVerdictCopy: {
    fontSize: 13,
    lineHeight: 18.5,
  },
  scPrimaryCta: {
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scPrimaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  scSecondaryCta: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scSecondaryCtaText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  // One smooth fade behind the big score (Oliver 9 Dec: two stacked flat boxes showed hard lines across the photo)
  aHeroShade: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%',
    backgroundImage: 'linear-gradient(to bottom, rgba(20,14,10,0) 0%, rgba(20,14,10,0.22) 40%, rgba(20,14,10,0.62) 100%)',
  },
  aHeroText: { position: 'absolute', bottom: 40 },
  aHeroScore: { color: '#FF7A3D', fontSize: 84, fontWeight: '900', letterSpacing: -3, lineHeight: 88, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 },
  aHeroLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 2, marginTop: -2 },
  qaRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  qaTile: {
    flex: 1,
    minWidth: 0,
    height: 62,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  qaText: { fontSize: 13, fontWeight: '800' },
  scActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  scActionBtn: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 96,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  scActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  segTrack: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 4,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segLabel: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  // each card starts level with the one beside it
  col: { flex: 1, minWidth: 0, gap: 14 },
  detailBody: {
    gap: 14,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  stickyPriceLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  stickyPriceVal: {
    fontSize: 16,
    fontWeight: '800',
  },
  stickyCtaBtn: {
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  stickyCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  scoreCard: { marginTop: 14, padding: 16, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E7E2DA', gap: 12 },
  ring: { width: 84, height: 84, borderRadius: 42, borderWidth: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  ringBig: { fontSize: 21, fontWeight: '800', color: '#0F172A' },
  ringSmall: { fontSize: 11, color: '#64748B', marginTop: 1 },
  soVerdict: { flex: 1, fontSize: 15.5, fontWeight: '700', lineHeight: 21, color: '#0F172A' },
  gapRow: { flexDirection: 'row', gap: 8 },
  gapTile: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  gapBig: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  gapLbl: { fontSize: 11, color: '#64748B', marginTop: 2 },
  gapNote: { fontSize: 12.5, color: '#475569', lineHeight: 18 },
  factGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  soFactTile: { flexBasis: '47%', flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E7E2DA', padding: 12 },
  factKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: '#64748B' },
  soFactValue: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginTop: 4 },
  factNote: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  loveCard: { marginTop: 10, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E7E2DA', borderTopWidth: 4, padding: 14 },
  loveTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  loveText: { fontSize: 13, lineHeight: 19, color: '#334155', marginTop: 4 },
  rankBox: { marginTop: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#E3E8EF', backgroundColor: '#FFFBF8' },
  rankHeading: { fontSize: 16, fontWeight: '800', color: Colors.accent },
  rankSub: { fontSize: 12, color: '#64748B', marginTop: 4, lineHeight: 17 },
  rankMore: { color: '#C2410C', fontWeight: '800', fontSize: 13 },
  rankTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  rankTrack: { height: 8, borderRadius: 99, backgroundColor: 'rgba(100,110,130,0.18)', marginTop: 10, marginBottom: 4 },
  rankDot: {
    position: 'absolute', top: -3, width: 14, height: 14, marginLeft: -7, borderRadius: 7,
    backgroundColor: Colors.accent, borderWidth: 2, borderColor: '#FFFFFF',
  },
  rankFoot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  rankFootText: { fontSize: 11, color: '#64748B', flexShrink: 1 },
  altRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#EEF1F5' },
  altName: { fontSize: 13, fontWeight: '600', color: '#0F172A', flex: 1 },
  altMeta: { fontSize: 12, color: '#475569' },
  guestBreakdown: { fontSize: 11.5, color: '#64748B', marginTop: 6, marginBottom: 4, lineHeight: 16 },
  // the StayOdds breakdown sits on sand (the hero card stays white)
  scroll: { flex: 1, backgroundColor: Colors.sand },
  groupHead: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  groupSub: { fontSize: 14, marginTop: 2 },
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  contentSidePane: { paddingTop: 14 },

  heroCard: {
    backgroundColor: Colors.bgWhite,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  heroImage: { width: '100%', height: 205, backgroundColor: Colors.charcoal },
  photoStrip: { gap: 6, paddingHorizontal: 8, paddingTop: 8 },
  photoStripImg: { width: 132, height: 88, borderRadius: 10, backgroundColor: Colors.sandBorder },
  photoMore: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 10, backgroundColor: 'rgba(20,16,12,0.55)', alignItems: 'center', justifyContent: 'center' },
  photoMoreTxt: { color: '#fff', fontSize: 20, fontWeight: '800' },
  heroBody: { padding: 14 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: 11, fontWeight: '800' },

  title: { fontSize: 21, fontWeight: '800', color: Colors.inkPrimary },
  subtitle: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 3 },
  verdict: { fontSize: 13.5, color: Colors.inkPrimary, marginTop: 10, lineHeight: 20 },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  kpiTile: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.bgCanvas,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
    padding: 10,
    alignItems: 'center',
  },
  kpiBig: { fontSize: 18, fontWeight: '900', color: Colors.inkPrimary },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: Colors.inkMuted, marginTop: 2, textAlign: 'center' },

  actionRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  btnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.accent,
    paddingVertical: 12,
    borderRadius: 999,
  },
  btnPrimaryText: { color: Colors.accentInk, fontSize: 13.5, fontWeight: '800' },
  btnDark: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.navy,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
  },
  btnDarkText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  btnCompare: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.accentSoft,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    paddingVertical: 10,
    borderRadius: 999,
  },
  btnCompareText: { color: Colors.accentDark, fontSize: 13, fontWeight: '800' },
  vipBox: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.bgCanvas,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    padding: 10,
  },
  vipText: { flex: 1, fontSize: 11.5, color: Colors.inkSecondary, lineHeight: 16 },

  sectionCard: {
    backgroundColor: Colors.sandCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.sandBorder,
    padding: 15,
  },
  gapCard: { borderLeftWidth: 4 },
  gapHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  gapHeadline: { fontSize: 13, fontWeight: '700', color: Colors.inkSecondary, marginTop: 4, lineHeight: 18 },
  deltaBadge: {
    backgroundColor: Colors.navy,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
    alignItems: 'center',
    minWidth: 74,
  },
  deltaBig: { color: Colors.accent, fontSize: 15, fontWeight: '900' },
  deltaSub: { color: '#CBD5E1', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  googleStrip: {
    marginTop: 12,
    backgroundColor: Colors.googleSoft,
    borderWidth: 1,
    borderColor: Colors.tealBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  googleStripText: { fontSize: 12, fontWeight: '700', color: Colors.navy, flex: 1 },
  googleAttr: { fontSize: 11, fontWeight: '800', color: Colors.inkSecondary },
  gapNarrative: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSoft,
    fontSize: 13,
    color: Colors.inkPrimary,
    lineHeight: 19,
  },

  keyFactsCard: { backgroundColor: Colors.bgWarm, borderColor: Colors.accentBorder },
  factsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  factTile: {
    minWidth: '47%',
    flex: 1,
    backgroundColor: Colors.bgWhite,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
    padding: 10,
  },
  factLabel: { fontSize: 11, fontWeight: '800', color: Colors.inkMuted, textTransform: 'uppercase' },
  factValue: { fontSize: 12.5, fontWeight: '700', color: Colors.inkPrimary, marginTop: 3 },
  flagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  flagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.amberSoft,
    borderWidth: 1,
    borderColor: Colors.amberBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  flagText: { fontSize: 11, fontWeight: '800', color: Colors.amber },

  sectionEyebrow: { fontSize: 11, fontWeight: '800', color: Colors.accent, letterSpacing: 0.8 },
  detailsJump: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.sand,
    borderColor: Colors.sandBorder,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 12,
    marginBottom: 2,
  },
  detailsJumpTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.inkPrimary },
  detailsJumpSub: { fontSize: 12, color: Colors.inkSecondary, marginTop: 1 },
  tabBar: { gap: 6, marginTop: 4 },
  tabBarRow: { flexDirection: 'row', gap: 10 },
  tabCard: { borderWidth: 2, borderColor: '#EDE4D8', backgroundColor: Colors.bgWhite, borderRadius: 14 },
  tabCardCol: { flex: 1, paddingVertical: 12, paddingHorizontal: 13 },
  tabCardRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 13 },
  tabCardOn: { backgroundColor: TAB_ORANGE, borderColor: TAB_ORANGE },
  tabCardLabel: { fontSize: 14.5, fontWeight: '800', color: Colors.inkPrimary },
  tabCardNum: { fontSize: 24, fontWeight: '800', color: Colors.inkPrimary },
  tabCardNumRow: { fontSize: 20 },
  tabCardSub: { fontSize: 12.5, lineHeight: 17, color: '#4A443C' },
  sectionTitle: { fontSize: 16.5, fontWeight: '800', color: Colors.inkPrimary, marginTop: 2 },
  sectionSub: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 4, lineHeight: 18 },

  weightGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  weightBox: {
    flex: 1,
    backgroundColor: Colors.bgCanvas,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderSoft,
  },
  weightPct: { fontSize: 18, fontWeight: '900', color: Colors.accent },
  guestSources: { marginTop: 12, gap: 6, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: Colors.border },
  guestSourcesHead: { fontSize: 13, color: Colors.inkSecondary, marginBottom: 2 },
  guestSourceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 4 },
  guestBarTrack: { flex: 1, height: 7, borderRadius: 4, backgroundColor: '#EFE8DE', overflow: 'hidden' },
  guestBarFill: { height: '100%', borderRadius: 4, backgroundColor: '#0F7A5C' },
  guestSourceName: { fontSize: 14, fontWeight: '700', color: Colors.inkPrimary },
  guestSourceVal: { fontSize: 14, color: Colors.inkPrimary, fontWeight: '700', textAlign: 'right' },
  weightLbl: { fontSize: 11, fontWeight: '700', color: Colors.inkMuted, marginTop: 2, textAlign: 'center' },
  weightVal: { fontSize: 12, fontWeight: '800', color: Colors.inkPrimary, marginTop: 4 },

  barRow: { gap: 4 },
  barTop: { flexDirection: 'row', justifyContent: 'space-between' },
  barLabel: { fontSize: 12.5, fontWeight: '600', color: Colors.inkSecondary, flex: 1, paddingRight: 8 },
  barVal: { fontSize: 12.5, fontWeight: '800', color: Colors.inkPrimary },
  barTrack: { height: 8, borderRadius: 999, backgroundColor: Colors.bgCanvas, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },

  noticeBox: {
    marginTop: 10,
    backgroundColor: Colors.bgWarm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    padding: 12,
  },
  noticeTitle: { fontSize: 13.5, fontWeight: '800', color: Colors.inkPrimary },
  noticeText: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 4, lineHeight: 18 },

  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.bgCanvas,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
  },
  sourceTitle: { fontSize: 13.5, fontWeight: '800', color: Colors.inkPrimary },
  sourceBody: { fontSize: 12, color: Colors.inkSecondary, marginTop: 2, lineHeight: 17 },
  sourceScorePill: {
    backgroundColor: Colors.charcoal,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sourceScoreText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },

  emptyNotice: { fontSize: 12.5, color: Colors.inkMuted, marginTop: 8, lineHeight: 18 },
  noteHead: { fontSize: 11.5, fontWeight: '800', textTransform: 'uppercase' },
  noteText: { fontSize: 13, color: Colors.inkPrimary, marginTop: 3, lineHeight: 19 },

  explainerBox: {
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSoft,
    backgroundColor: Colors.bgCanvas,
    overflow: 'hidden',
  },
  explainerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  explainerHeadText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.inkSecondary,
  },
  explainerBody: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 2,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSoft,
    gap: 6,
  },
  explainerEq: {
    backgroundColor: Colors.bgWhite,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
    marginBottom: 2,
  },
  explainerEqText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.inkPrimary,
    lineHeight: 17,
  },
  explainerBullet: {
    fontSize: 11.5,
    color: Colors.inkSecondary,
    lineHeight: 17,
  },
  explainerStrong: {
    fontWeight: '700',
    color: Colors.inkPrimary,
  },
  statusPanel: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bgWhite,
    padding: 11,
  },
  statusPanelDanger: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  statusPanelWarn: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  statusPanelOpen: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  statusPanelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusPanelTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: Colors.inkPrimary,
  },
  statusBadgeChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusDetailLine: {
    fontSize: 12.5,
    color: Colors.inkPrimary,
    lineHeight: 18,
  },
  statusDetailKey: {
    fontWeight: '800',
    color: Colors.inkSecondary,
  },
  statusNeutralTxt: {
    marginTop: 6,
    fontSize: 12.5,
    color: Colors.inkSecondary,
    lineHeight: 18,
  },
  statusSourceRow: {
    marginTop: 4,
    gap: 4,
  },
  statusSourceTxt: {
    fontSize: 11,
    color: Colors.inkMuted,
  },
  statusSourceLink: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.accent,
    textDecorationLine: 'underline',
  },
});

// Dark Mode partner of every fixed light colour above: lib/darkStyles darkStylesFor (per dark look)
