import { fmtNum } from '../lib/format';
import { FeatureTip } from './FeatureTip';
import { Ionicons } from '@expo/vector-icons';
import { Image } from './SafeImage';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { recordHotelView } from '../lib/recentHotels';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { pinHotelToWidget, pinnedWidgetHotels, unpinHotelFromWidget } from '../lib/widgetSync';
import { ScoreRing } from './ScoreRing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openDirections } from '../lib/directions';
import { fetchLiveGoogleRating, getHotelVideoUrl, LiveGoogleRating, openExternalUrl } from '../lib/api';
import { BRAND } from '../lib/brand';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import {
  getBestMonths,
  getBrandCategories,
  getGuestProfile,
  getPartnerPrograms,
  getRoomTipInfo,
} from '../lib/insights';
import { formatPersonalScore, FOLD_DIVISION_BAND, useFoldablePosture } from '../lib/layout';
import { lightImpact } from '../lib/haptics';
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
import { WhenBox } from './WhenBox';
import { t } from '../lib/i18n';
import { RankListModal, rankListFor } from './RankListModal';
import { PhotoViewerModal } from './PhotoViewerModal';
import { getTripadvisor } from '../lib/tripadvisor';

const formatTaDate = (d: string) => {
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

interface Props {
  hotel: Hotel;
  isSidePane?: boolean;
  /** quick-date key to preselect, e.g. 'christmas' (from the Holidays screen) */
  when?: string;
  /** 1-Tap Split Compare trigger rendered in the dual-pane Explore detail header */
  onStartCompare?: () => void;
  comparingActive?: boolean;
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

function RankScale({ title, r, onPress }: { title: string; r: RankEntry; onPress?: () => void }) {
  const pos = r.of <= 1 ? 0 : Math.round(((r.rank - 1) / (r.of - 1)) * 100);
  return (
    <Pressable style={{ marginTop: 12 }} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}>
      <Text style={styles.rankTitle}>
        {title} <Text style={{ color: Colors.accent }}>{ordinal(r.rank)} of {r.of}</Text>
        {onPress ? <Text style={styles.rankMore}>{`  ${t('See all')} ${r.of} ›`}</Text> : null}
      </Text>
      <View style={styles.rankTrack}>
        <View style={[styles.rankDot, { left: `${pos}%` }]} />
      </View>
      <View style={styles.rankFoot}>
        <Text style={styles.rankFootText} numberOfLines={1}>
          Top: {r.top} ({r.topScore})
        </Text>
        <Text style={styles.rankFootText}>Lowest: {r.low}</Text>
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

export function HotelDetailContent({
  hotel,
  isSidePane = false,
  when,
  onStartCompare,
  comparingActive = false,
}: Props) {
  // "You looked at" on Home
  useEffect(() => {
    void recordHotelView(hotel.id);
  }, [hotel.id]);
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const { isTabletop } = useFoldablePosture();
  const {
    hotels,
    setCompareA,
    setCompareB,
    setCompareC,
    pushToCompare,
    toggleShortlist,
    isShortlisted,
    getCollectionsForHotel,
  } = useStayOdds();
  const [liveGoogle, setLiveGoogle] = useState<LiveGoogleRating | null>(null);
  const ta = getTripadvisor(hotel.id);
  // "Full details below": jumps past the booking buttons to the StayOdds breakdown
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [detailsY, setDetailsY] = useState(0);
  // the tab bar sits inside the white sheet, so its own y is relative to that sheet; add the sheet's offset in the scroll view
  const [sheetY, setSheetY] = useState(0);
  // open Duo / tablets: the tabs sit in the details section under the two-page spread, not in the photo sheet
  const [bodyY, setBodyY] = useState(0);
  const [tabsH, setTabsH] = useState(0);
  const [pricesY, setPricesY] = useState(0);
  // a trip stop opens straight on Prices with its exact dates (when=YYYY-MM-DD_YYYY-MM-DD)
  const [tab, setTab] = useState<DetailTab>(() => (when && when.includes('_') ? 'prices' : 'scores'));
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  // hold any hotel photo: put this hotel on the Hotel Score widget (Home Screen, Lock Screen, StandBy, Watch), no trip needed
  const pinToWidget = async () => {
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
  };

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
  const who = o.firstHand ? 'we did' : 'critics do';
  const verdict =
    gap.delta100 == null
      ? `${band}.`
      : Math.abs(gap.delta100) <= 3
      ? `${band}, and guests agree with ${o.firstHand ? 'us' : 'the critics'}.`
      : gap.delta100 < 0
      ? `${band}, and guests like it even more than ${who}.`
      : `${band}, though guests rate it lower than ${who}.`;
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
  const { width: winW } = useWindowDimensions();
  const tabsInRow = !isSidePane && winW >= 700;
  const priceFrom = (hotel.priceRange || '').match(/[£$€][\d,]+/)?.[0] ?? '';
  const tabNums: Record<DetailTab, string> = {
    scores: o.greatStayOdds != null ? `${o.greatStayOdds}%` : '',
    guests: o.verifiedGuest?.reviewCount ? fmtNum(o.verifiedGuest.reviewCount) : '',
    before: bestMonths?.shortLabel && bestMonths.shortLabel.length <= 12 ? bestMonths.shortLabel : '',
    prices: priceFrom,
  };
  const guestProfile = getGuestProfile(hotel);
  const galleryRest = (hotel.gallery || []).filter((u) => u && u !== hotel.thumbnail);
  const allPhotos = [hotel.thumbnail, ...galleryRest].filter(Boolean) as string[];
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
        bg: '#FFEFE4',
        border: '#F2D7C3',
        card: '#FFFFFF',
        pill: '#FFFFFF',
        ink: '#1B1A17',
        sub: '#4A443C',
        muted: '#6B6257',
        orange: '#E8501A',
        deep: '#C2410C',
        pageBg: '#FAF6F0',
      };

  const tabletopSplit = isTabletop && !isSidePane;
  // Concept C: unfolded iPhone Duo / Galaxy Z Fold / iPad wide 2-column Magazine Spread
  const insets = useSafeAreaInsets();
  const railL = !isSidePane ? insets.left : 0;
  const railR = !isSidePane ? insets.right : 0;
  const duoSpread = !isSidePane && !tabletopSplit && winW - railL - railR >= 740;
  const tabsTop = () => (duoSpread ? bodyY + detailsY : sheetY + detailsY);
  const openPricesTab = () => {
    lightImpact();
    setTab('prices');
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY - 8), animated: true }), 80);
  };
  // Opened with travel dates: go straight to the prices section once it has been laid out
  const pricesJumped = useRef(false);
  useEffect(() => {
    if (pricesJumped.current || !(when && when.includes('_')) || !pricesY || !bodyY) return;
    pricesJumped.current = true;
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY - 8), animated: false }), 60);
  }, [when, pricesY, bodyY]);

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
        <View style={[styles.scStatPill, { backgroundColor: sc.pill }]}>
          <Text style={[styles.scStatBig, { color: sc.deep }]} numberOfLines={1}>
            {o.officialAwards[0].label}
          </Text>
          <Text style={[styles.scStatSub, { color: sc.sub }]} numberOfLines={1}>
            {t('Official Award')}
          </Text>
        </View>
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
        <Pressable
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
          <Text style={[styles.scStatBig, { color: '#DC2626' }]} numberOfLines={1}>
            ▶ {t('Watch')}
          </Text>
          <Text style={[styles.scStatSub, { color: sc.sub }]} numberOfLines={1}>
            {t('Filmed stay')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  // Compact white segmented pill bar (Concept B & C)
  const segmentedTabs = (
    <View
      style={[styles.segTrack, { backgroundColor: isDark ? '#2B2521' : 'rgba(255,255,255,0.78)', borderColor: sc.border }]}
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
          <Pressable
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
          </Pressable>
        );
      })}
    </View>
  );

  // Quick Verdict progress bar card (always crisp pure white inside ShareCard sheet/panel)
  const verdictBarCard = (
    <View style={[styles.scWhiteCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[styles.scCardHeading, { color: sc.ink }]}>{t('Verdict')}</Text>
        <View style={{ backgroundColor: isDark ? '#342B24' : '#FFF1E8', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: sc.deep }}>{o.statusBadge}</Text>
        </View>
      </View>
      <Text style={[styles.scVerdictCopy, { color: sc.sub }]}>{t(verdict)}</Text>
      <View style={{ gap: 8, marginTop: 6 }}>
        {o.guest100 != null ? (
          <ScoreBar label={t('Verified Guests')} value={o.guest100} max={100} suffix="%" color={sc.orange} />
        ) : null}
        {o.critic100 != null ? (
          <ScoreBar label={t('Published Critics')} value={o.critic100} max={100} suffix="%" color={sc.orange} />
        ) : null}
        {o.ours100 != null ? (
          <ScoreBar label={t('Our Filmed Stay')} value={o.ours100} max={100} suffix="%" color={sc.orange} />
        ) : null}
      </View>
    </View>
  );

  // Shared quick action buttons row (Compare VS, Shortlist/Trips, Share Card)
  const quickActionBar = (
    <View style={styles.scActionRow}>
      <Pressable accessibilityRole="button"
        style={[styles.scActionBtn, { backgroundColor: sc.card, borderColor: sc.border }]}
        onPress={() => {
          lightImpact();
          pushToCompare(hotel.id);
          router.push('/compare');
        }}
      >
        <Ionicons name="git-compare-outline" size={15} color={sc.deep} />
        <Text style={[styles.scActionText, { color: sc.ink }]}>{t('Compare VS')}</Text>
      </Pressable>

      {typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && !(hotel.lat === 0 && hotel.lng === 0) ? (
        <Pressable
          style={[styles.scActionBtn, { backgroundColor: sc.card, borderColor: sc.border }]}
          onPress={() => {
            lightImpact();
            router.navigate({ pathname: '/map', params: { hotel: hotel.id, t: String(Date.now()) } } as never);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Show ${hotel.name} on the map`}
        >
          <Ionicons name="map-outline" size={15} color={sc.deep} />
          <Text style={[styles.scActionText, { color: sc.ink }]}>{t('Map')}</Text>
        </Pressable>
      ) : null}

      {typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && !(hotel.lat === 0 && hotel.lng === 0) ? (
        <Pressable
          style={[styles.scActionBtn, { backgroundColor: sc.card, borderColor: sc.border }]}
          onPress={() => {
            lightImpact();
            void openDirections(hotel.lat as number, hotel.lng as number, hotel.name);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Directions to ${hotel.name}`}
        >
          <Ionicons name="navigate-outline" size={15} color={sc.deep} />
          <Text style={[styles.scActionText, { color: sc.ink }]}>{t('Drive there')}</Text>
        </Pressable>
      ) : null}

      <Pressable accessibilityRole="button"
        style={[
          styles.scActionBtn,
          {
            backgroundColor: saved ? (isDark ? '#2E1A22' : '#FFF1F2') : sc.card,
            borderColor: saved ? '#F43F5E' : sc.border,
          },
        ]}
        onPress={() => {
          if (!saved) toggleShortlist(hotel.id);
          else lightImpact();
          setShowShortlistModal(true);
        }}
      >
        <Ionicons name={saved ? 'heart' : 'heart-outline'} size={15} color={saved ? '#E11D48' : sc.sub} />
        <Text
          style={[
            styles.scActionText,
            { color: saved ? (isDark ? '#FB7185' : '#BE123C') : sc.ink },
          ]}
          numberOfLines={1}
        >
          {saved
            ? savedTrips.length > 0
              ? `Saved (${savedTrips.length})`
              : t('Saved')
            : t('Shortlist')}
        </Text>
      </Pressable>

      <Pressable accessibilityRole="button"
        style={[styles.scActionBtn, { backgroundColor: sc.card, borderColor: sc.border }]}
        onPress={() => {
          lightImpact();
          setShowShareModal(true);
        }}
      >
        <Ionicons name="share-outline" size={15} color={sc.deep} />
        <Text style={[styles.scActionText, { color: sc.ink }]}>{t('Share Card')}</Text>
      </Pressable>

      <Pressable accessibilityRole="button"
        style={[styles.scActionBtn, { backgroundColor: sc.card, borderColor: sc.border }]}
        onPress={() => {
          lightImpact();
          router.push(routes.insights() as never);
        }}
      >
        <Ionicons name="stats-chart-outline" size={15} color={sc.deep} />
        <Text style={[styles.scActionText, { color: sc.ink }]}>{t('Insights')}</Text>
      </Pressable>
    </View>
  );

  const scorecardScroll = (
    <ScrollView
      ref={scrollRef}
      style={[styles.scroll, { backgroundColor: sc.pageBg }]}
      contentContainerStyle={[
        styles.content,
        { padding: duoSpread ? 18 : 0, paddingBottom: !isSidePane && !tabletopSplit ? 104 : 40 },
        isSidePane && styles.contentSidePane,
      ]}
      showsVerticalScrollIndicator={false}
    >
      <PhotoViewerModal photos={allPhotos} start={photoAt} name={hotel.name} onClose={() => setPhotoAt(null)} />

      {/* CONCEPT C: Unfolded iPhone Duo / Foldable / Tablet 2-Column Magazine Spread */}
      {duoSpread ? (
        <View style={[styles.duoSpreadRow, { paddingLeft: railL, paddingRight: railR }]}>
          {/* Left Column: Unobstructed tall rounded photography + thumbnail strip + filmed video preview */}
          <View style={styles.duoLeftCol}>
            <Pressable
              onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(0)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${hotel.name}, ${t('Photos')}`}
              style={styles.duoHeroWrap}
            >
              <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={styles.duoHeroImg} contentFit="cover" cachePolicy="memory-disk" />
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

            {videoUrl ? (
              <View style={[styles.scWhiteCard, { backgroundColor: sc.card, borderColor: sc.border, padding: 10 }]}>
                <InlineVideo
                  url={videoUrl}
                  aspect={hotel.coverageType === 'Short Tour' ? 9 / 16 : 16 / 9}
                  badge={hotel.coverageType === 'Short Tour' ? 'Our short' : 'Our filmed stay'}
                  style={hotel.coverageType === 'Short Tour' ? { maxWidth: 260, alignSelf: 'center' } : undefined}
                />
              </View>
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
                {gap.delta100 != null ? (
                  <View
                    style={{
                      backgroundColor: Math.abs(gap.delta100) <= 3 ? '#FFFFFF' : gap.delta100 < 0 ? '#DCFCE7' : '#FEF3C7',
                      borderWidth: 1,
                      borderColor: Math.abs(gap.delta100) <= 3 ? sc.border : gap.delta100 < 0 ? '#86EFAC' : '#FCD34D',
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '800',
                        color: Math.abs(gap.delta100) <= 3 ? sc.deep : gap.delta100 < 0 ? '#166534' : '#92400E',
                      }}
                      numberOfLines={1}
                    >
                      {Math.abs(gap.delta100) <= 3
                        ? `StayOdds Gap: ${gap.delta100 === 0 ? '0' : gap.delta100 > 0 ? `+${gap.delta100}` : gap.delta100} · Aligned`
                        : gap.delta100 < 0
                        ? `StayOdds Gap: +${Math.abs(gap.delta100)} Guests`
                        : `StayOdds Gap: -${gap.delta100} vs Critics`}
                    </Text>
                  </View>
                ) : null}
                {propStatus.tone === 'danger' || propStatus.tone === 'warn' ? (
                  <View style={[styles.scAlertBadge, { backgroundColor: propStatus.tone === 'danger' ? '#FEE2E2' : '#FEF3C7' }]}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: propStatus.tone === 'danger' ? '#991B1B' : '#92400E' }}>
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
                {hotel.location}, {hotel.country}
                {brandInfo.primaryBrand !== 'Independent & Boutique' ? ` · ${brandInfo.primaryBrand}` : ''}
                {hotel.priceRange ? ` · from ${hotel.priceRange}` : ''}
              </Text>
            </View>

            {statPills}
            {verdictBarCard}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.scPrimaryCta, { backgroundColor: sc.orange, flex: 1.2 }]}
                onPress={openPricesTab}
                accessibilityRole="button"
              >
                <Text style={styles.scPrimaryCtaText}>{t('Check Live Prices')}</Text>
              </Pressable>
              <Pressable
                style={[styles.scSecondaryCta, { backgroundColor: sc.card, borderColor: sc.border, flex: 0.9 }]}
                onPress={() => {
                  lightImpact();
                  pushToCompare(hotel.id);
                  router.push('/compare');
                }}
                accessibilityRole="button"
              >
                <Text style={[styles.scSecondaryCtaText, { color: sc.ink }]}>{t('Compare VS')}</Text>
              </Pressable>
            </View>

            {quickActionBar}
            <FeatureTip
              id="hotel_map"
              icon="map-outline"
              pointer="none"
              title="See it on the map"
              body="Tap Map to jump to this hotel on the map, with the scores of every hotel around it."
            />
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
              style={styles.bHeroWrap}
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
                        : Math.min(360, Math.max(260, Math.round(winW * 0.68))),
                  },
                ]}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              {Platform.OS === 'android' && !isSidePane ? (
                // Android: the big photo-led header — the StayOdds score in large orange numbers over the photo
                <>
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.12)' }]} />
                  <View pointerEvents="none" style={styles.aHeroShadeMid} />
                  <View pointerEvents="none" style={styles.aHeroShadeLow} />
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
              {allPhotos.length > 1 ? (
                <View style={[styles.photoCountPill, { bottom: 34, right: 12 + railR }]}>
                  <Ionicons name="images-outline" size={12} color="#FFFFFF" />
                  <Text style={styles.photoCountText}>1 / {allPhotos.length}</Text>
                </View>
              ) : null}
            </Pressable>
          ) : null}

          <View
            onLayout={(e) => setSheetY(e.nativeEvent.layout.y)}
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
                  {hotel.location}, {hotel.country}
                  {brandInfo.primaryBrand !== 'Independent & Boutique' ? ` · ${brandInfo.primaryBrand}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  <View style={{ backgroundColor: sc.pill, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: sc.deep }}>{o.statusBadge}</Text>
                  </View>
                  {gap.delta100 != null ? (
                    <View
                      style={{
                        backgroundColor: Math.abs(gap.delta100) <= 3 ? sc.pill : gap.delta100 < 0 ? '#DCFCE7' : '#FEF3C7',
                        borderWidth: 1,
                        borderColor: Math.abs(gap.delta100) <= 3 ? sc.border : gap.delta100 < 0 ? '#86EFAC' : '#FCD34D',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: Math.abs(gap.delta100) <= 3 ? sc.deep : gap.delta100 < 0 ? '#166534' : '#92400E',
                        }}
                      >
                        {Math.abs(gap.delta100) <= 3
                          ? `Gap: ${gap.delta100 === 0 ? '0' : gap.delta100 > 0 ? `+${gap.delta100}` : gap.delta100} Aligned`
                          : gap.delta100 < 0
                          ? `Gap: +${Math.abs(gap.delta100)} Guests`
                          : `Gap: -${gap.delta100} vs Critics`}
                      </Text>
                    </View>
                  ) : null}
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

            {galleryRest.length >= 2 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bThumbStrip}>
                {galleryRest.slice(0, 6).map((u, k) => (
                  <Pressable key={u} onLongPress={() => void pinToWidget()} delayLongPress={380} onPress={() => setPhotoAt(k + 1)} accessibilityRole="imagebutton" accessibilityLabel={`${t('Photo')} ${k + 2}`}>
                    <Image source={{ uri: u }} style={styles.bThumbImg} contentFit="cover" cachePolicy="memory-disk" />
                    {k === 5 && galleryRest.length > 6 ? (
                      <View style={styles.photoMore}>
                        <Text style={styles.photoMoreTxt}>+{galleryRest.length - 6}</Text>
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

      {/* Hotel page sections (Dec 2026 redesign): one scroll, grouped like Apple Maps place cards — no tabs, nothing removed */}
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Our stay')}</Text>
        <Text style={[styles.groupSub, { color: sc.sub }]}>{t('Filmed and scored by us')}</Text>
      </View>
      {/* First-Hand Uncharted Scorecard */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionEyebrow}>FILMED AND SCORED BY US</Text>
        <Text style={styles.sectionTitle}>
          My Uncharted Scorecard{o.personalScoreLabel ? ` (${o.personalScoreLabel})` : ''}
        </Text>
        {o.firstHand && s ? (
          <View style={{ marginTop: 10, gap: 10 }}>
            {s.value != null ? (
              <ScoreBar label="Value" value={s.value} max={5} suffix=" / 5" color={Colors.accent} whole />
            ) : null}
            {s.rooms != null ? (
              <ScoreBar label="Room Quality" value={s.rooms} max={5} suffix=" / 5" color={Colors.accent} whole />
            ) : null}
            {s.grounds != null ? (
              <ScoreBar label="Vibe / Layout" value={s.grounds} max={5} suffix=" / 5" color={Colors.accent} whole />
            ) : null}
            {s.food != null ? (
              <ScoreBar label="Food" value={s.food} max={5} suffix=" / 5" color={Colors.accent} whole />
            ) : null}
            {s.service != null ? (
              <ScoreBar label="Service" value={s.service} max={5} suffix=" / 5" color={Colors.accent} whole />
            ) : null}
          </View>
        ) : (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeTitle}>
              {o.visited
                ? hotel.coverageType === 'Short Tour'
                  ? 'Short Tour Preview (Unscored)'
                  : 'Filmed Stay Review (Qualitative Only)'
                : 'Global Directory — Not Stayed Yet'}
            </Text>
            <Text style={styles.noticeText}>
              {o.visited
                ? `${BRAND.foundingContributor} filmed this property qualitatively without assigning a numeric scorecard — we never invent scores after the fact.`
                : `${BRAND.foundingContributor} has not filmed a first-hand stay at ${hotel.name} yet.`}
            </Text>
          </View>
        )}
      </View>
      {videoUrl && !tabletopSplit && !duoSpread ? (
        <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
          <InlineVideo
            url={videoUrl}
            aspect={hotel.coverageType === 'Short Tour' ? 9 / 16 : 16 / 9}
            badge={hotel.coverageType === 'Short Tour' ? 'Our short' : 'Our video review'}
            style={hotel.coverageType === 'Short Tour' ? { maxWidth: 300, alignSelf: 'center' } : undefined}
          />
        </View>
      ) : null}
      {/* Separated Layer 2: Linked YouTube Video Reviews */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionEyebrow}>DIRECT VIDEO LINKS</Text>
        <Text style={styles.sectionTitle}>
          Linked YouTube Video Reviews ({(videoUrl ? 1 : 0) + o.youtubeReviews.length})
        </Text>
        <View style={{ marginTop: 10, gap: 10 }}>
          {videoUrl ? (
            <Pressable accessibilityRole="button" style={styles.sourceRow} onPress={() => openExternalUrl(videoUrl)}>
              <Ionicons name="logo-youtube" size={18} color="#DC2626" />
              <View style={{ flex: 1 }}>
                <Text style={styles.sourceTitle}>
                  {BRAND.foundingContributor} ({hotel.coverageType}) ↗
                </Text>
                <Text style={styles.sourceBody} numberOfLines={2}>
                  {t(hotel.verdict)}
                </Text>
              </View>
            </Pressable>
          ) : null}
          {o.youtubeReviews.map((yt, idx) => {
            const unverified = isScoreUnverified(yt);
            return (
              <Pressable accessibilityRole="button"
                key={`${yt.creatorName}-${idx}`}
                style={styles.sourceRow}
                onPress={() => openExternalUrl(yt.sourceUrl)}
              >
                <Ionicons name="logo-youtube" size={18} color="#DC2626" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sourceTitle}>
                    {yt.creatorName} {yt.sentiment ? `• ${yt.sentiment}` : ''} ↗
                  </Text>
                  {yt.takeaway ? <Text style={styles.sourceBody}>{yt.takeaway}</Text> : null}
                </View>
                {unverified ? (
                  <View style={[styles.sourceScorePill, { backgroundColor: '#FEF3C7' }]}>
                    <Text style={[styles.sourceScoreText, { color: '#92400E' }]}>Unverified Score</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {!videoUrl && o.youtubeReviews.length === 0 ? (
            <Text style={styles.emptyNotice}>
              No YouTube video reviews linked yet. Creators are never attributed without a direct YouTube link.
            </Text>
          ) : null}
        </View>
      </View>
      {hotel.standout || hotel.watchOut ? (
        <>
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Key takeaways')}</Text>
        
      </View>
      {hotel.standout ? (
        <View style={[styles.loveCard, { marginTop: 0, backgroundColor: sc.card, borderColor: sc.border, borderTopColor: '#16A34A' }]}>
          <Text style={[styles.loveTitle, { color: sc.ink }]}>{t('Why guests love it')}</Text>
          <Text style={[styles.loveText, { color: sc.sub }]}>{t(hotel.standout)}</Text>
        </View>
      ) : null}
      {hotel.watchOut ? (
        <View style={[styles.loveCard, { marginTop: 0, backgroundColor: sc.card, borderColor: sc.border, borderTopColor: '#F59E0B' }]}>
          <Text style={[styles.loveTitle, { color: sc.ink }]}>{t('Know before you book')}</Text>
          <Text style={[styles.loveText, { color: sc.sub }]}>{t(hotel.watchOut)}</Text>
        </View>
      ) : null}
        </>
      ) : null}
      {/* Quick Decision Grid: Price, Best Months, Room Tip, Drinking Water, Dining & Status */}
      <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
        <Text style={[styles.sectionEyebrow, { color: sc.deep }]}>AT A GLANCE</Text>
        <Text style={[styles.sectionTitle, { color: sc.ink }]}>{t('Seasons, Room Tips & Essentials')}</Text>
        <View style={styles.factGrid}>
          {hotel.priceRange ? (
            <View style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>{t('PRICE')}</Text>
              <Text style={[styles.soFactValue, { color: sc.ink }]}>From {hotel.priceRange}</Text>
            </View>
          ) : null}
          <View style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
            <Text style={[styles.factKicker, { color: sc.muted }]}>{t('BEST MONTHS')}</Text>
            <Text style={[styles.soFactValue, { color: sc.ink }]}>{bestMonths.shortLabel}</Text>
            <Text style={[styles.factNote, { color: sc.sub }]} numberOfLines={2}>{bestMonths.note}</Text>
          </View>
          {roomTip ? (
            <View style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>{roomTip.label.toUpperCase()}</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]} numberOfLines={3}>{roomTip.text}</Text>
            </View>
          ) : null}
          {extras?.waterPolicy ? (
            <Pressable accessibilityRole="button" style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]} onPress={() => openExternalUrl(extras.waterPolicy!.url)}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>DRINKING WATER</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]}>{extras.waterPolicy.status}</Text>
              <Text style={[styles.factNote, { color: sc.sub }]} numberOfLines={3}>
                {extras.waterPolicy.summary} Source: isthewaterfree.com
              </Text>
            </Pressable>
          ) : extras?.water ? (
            <View style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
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
            <Pressable accessibilityRole="button" style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]} onPress={() => openExternalUrl(extras.dining![0].url)}>
              <Text style={[styles.factKicker, { color: sc.muted }]}>DINE AT THE HOTEL</Text>
              <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]}>{extras.dining[0].name}</Text>
              <Text style={[styles.factNote, { color: sc.sub }]}>{extras.dining[0].distinction} · MICHELIN Guide</Text>
            </Pressable>
          ) : null}
          <View style={[styles.soFactTile, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
            <Text style={[styles.factKicker, { color: sc.muted }]}>STATUS</Text>
            <Text style={[styles.soFactValue, { fontSize: 13, color: sc.ink }]}>{propStatus.badge}</Text>
          </View>
        </View>

        {(partnerInfo.preferredProgram || partnerInfo.pointsProgram || guestProfile.badgeLabel) ? (
          <View style={[styles.badgeRow, { marginTop: 12, marginBottom: 0 }]}>
            {partnerInfo.preferredProgram ? (
              <View style={[styles.pill, { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' }]}>
                <Text style={[styles.pillText, { color: '#C2410C' }]}>✨ {partnerInfo.preferredProgram}</Text>
              </View>
            ) : null}
            {partnerInfo.pointsProgram ? (
              <View style={[styles.pill, { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }]}>
                <Text style={[styles.pillText, { color: '#3730A3' }]}>★ {partnerInfo.pointsProgram}</Text>
              </View>
            ) : null}
            {guestProfile.badgeLabel ? (
              <View style={[styles.pill, { backgroundColor: '#F0F9FF', borderColor: '#BAE6FD' }]}>
                <Text style={[styles.pillText, { color: '#0369A1' }]}>{guestProfile.badgeLabel}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Structured Middle Key Facts Panel (Verified Specs Only) */}
      <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
        <Text style={styles.sectionEyebrow}>KEY HOTEL FACTS</Text>
        <Text style={styles.sectionTitle}>Verified Specs &amp; Decision Details</Text>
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
            <Text style={styles.statusPanelTitle}>Property Status &amp; Works</Text>
            <View
              style={[
                styles.statusBadgeChip,
                propStatus.tone === 'danger'
                  ? { backgroundColor: '#FEE2E2' }
                  : propStatus.tone === 'warn'
                  ? { backgroundColor: '#FEF3C7' }
                  : propStatus.tone === 'open'
                  ? { backgroundColor: '#CCFBF1' }
                  : { backgroundColor: '#E2E8F0' },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeTxt,
                  propStatus.tone === 'danger'
                    ? { color: '#991B1B' }
                    : propStatus.tone === 'warn'
                    ? { color: '#92400E' }
                    : propStatus.tone === 'open'
                    ? { color: '#115E59' }
                    : { color: '#334155' },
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
                  <Text style={styles.statusDetailKey}>Operating / Closure Status: </Text>
                  {propStatus.operatingStatus}
                </Text>
              ) : null}
              {propStatus.renovationsExtensions ? (
                <Text style={styles.statusDetailLine}>
                  <Text style={styles.statusDetailKey}>Renovations &amp; Extensions: </Text>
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
                      Source: {propStatus.sourceNote}
                      {propStatus.verifiedAt ? ` • Checked ${propStatus.verifiedAt.slice(0, 10)}` : ''}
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

        {hotel.standout ? (
          <>
            <Text style={[styles.noteHead, { color: Colors.teal, marginTop: 12 }]}>{t("Standout Strengths")}</Text>
            <Text style={styles.noteText}>{t(hotel.standout)}</Text>
          </>
        ) : null}
        {hotel.watchOut ? (
          <>
            <Text style={[styles.noteHead, { color: Colors.amber, marginTop: 10 }]}>{t("Watch-Outs Before Booking")}</Text>
            <Text style={styles.noteText}>{t(hotel.watchOut)}</Text>
          </>
        ) : null}
      </View>

      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Guest ratings')}</Text>
        <Text style={[styles.groupSub, { color: sc.sub }]}>{t('Every review site we hold, weighted by how many reviews each has')}</Text>
      </View>
      {/* Weighting Card */}
      <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
        <Text style={[styles.sectionEyebrow, { color: sc.deep }]}>TRANSPARENT WEIGHTING</Text>
        <Text style={[styles.sectionTitle, { color: sc.ink }]}>How This {BRAND.name} % Is Weighted</Text>
        <Text style={[styles.sectionSub, { color: sc.sub }]}>{o.equationSummary}</Text>

        <View style={styles.weightGrid}>
          {o.weights.firstHand > 0 ? (
          <View style={styles.weightBox}>
            <Text style={styles.weightPct}>{o.weights.firstHand}%</Text>
            <Text style={styles.weightLbl}>{t("My Stay")}</Text>
            <Text style={styles.weightVal}>
              {o.ours100 != null
                ? o.personalScoreLabel
                  ? `${o.personalScoreLabel.replace(/ /g, '')} → ${o.ours100}%`
                  : `${o.ours100}%`
                : 'Unscored'}
            </Text>
          </View>) : null}
          {o.weights.critics > 0 ? (
          <View style={styles.weightBox}>
            <Text style={styles.weightPct}>{o.weights.critics}%</Text>
            <Text style={styles.weightLbl}>{t("Published Critics")}</Text>
            <Text style={styles.weightVal}>
              {o.critic100 != null
                ? `${o.critic100}%`
                : o.unverifiedEditorial && o.unverifiedEditorial.length > 0
                ? 'Unverified'
                : '—'}
            </Text>
          </View>) : null}
          {o.weights.guests > 0 ? (
          <View style={styles.weightBox}>
            <Text style={styles.weightPct}>{o.weights.guests}%</Text>
            <Text style={styles.weightLbl}>{t("Guests")}</Text>
            <Text style={styles.weightVal}>
              {o.guest100 != null
                ? o.verifiedGuest
                  ? `${o.verifiedGuest.rating.toFixed(1)}${o.verifiedGuest.scale === 5 ? '★' : `/${o.verifiedGuest.scale}`} → ${o.guest100}%`
                  : `${o.guest100}%`
                : 'Live…'}
            </Text>
          </View>) : null}
        </View>
        {(hotel.verifiedGuest?.licensed as any)?.sources?.length ? (
          <View style={styles.guestSources}>
            <Text style={styles.guestSourcesHead}>
              {t("Guest score")}: {o.guest100}% {t("from")} {fmtNum(Number(hotel.verifiedGuest?.licensed?.reviewCount || 0))} {t("reviews, weighted by how many each source has")}
            </Text>
            {((hotel.verifiedGuest?.licensed as any).sources as { name: string; rating: number; scale: number; reviewCount?: number | null }[]).map((s) => (
              <View key={s.name} style={styles.guestSourceRow}>
                <Text style={[styles.guestSourceName, { width: 118 }]} numberOfLines={2}>{s.name}</Text>
                <View style={styles.guestBarTrack}>
                  <View style={[styles.guestBarFill, { width: `${Math.max(0, Math.min(100, (Number(s.rating) / (s.scale === 5 ? 5 : 10)) * 100))}%` }]} />
                </View>
                <View style={{ width: 74, alignItems: 'flex-end' }}>
                  <Text style={styles.guestSourceVal}>{Number(s.rating).toFixed(1)}/{s.scale === 5 ? 5 : 10}</Text>
                  {s.reviewCount ? <Text style={{ fontSize: 11.5, color: Colors.inkMuted }}>{fmtNum(Number(s.reviewCount))} {t("reviews")}</Text> : null}
                </View>
              </View>
            ))}
            {(((hotel.verifiedGuest?.licensed as any)?.listed || []) as { name: string; rating: number; scale: number; reviewCount?: number | null }[]).map((s) => (
              <View key={`listed-${s.name}`} style={[styles.guestSourceRow, { opacity: 0.7 }]}>
                <Text style={styles.guestSourceName}>
                  {s.name} <Text style={{ fontSize: 11 }}>({t('not counted: under 20 reviews')})</Text>
                </Text>
                <Text style={styles.guestSourceVal}>
                  {Number(s.rating).toFixed(1)}/{s.scale === 5 ? 5 : 10}
                  {s.reviewCount ? ` · ${fmtNum(Number(s.reviewCount))} ${t('reviews')}` : ''}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {o.unverifiedEditorial && o.unverifiedEditorial.length > 0 ? (
          <View style={[styles.noticeBox, { marginTop: 10, backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}>
            <Text style={[styles.noticeTitle, { color: '#92400E' }]}>Score Verification Transparency</Text>
            <Text style={[styles.noticeText, { color: '#92400E' }]}>
              {o.unverifiedEditorial.map((u) => u.sourceName).join(', ')} awards a points/rating score in their linked review, but the exact figure could not be verified from published text or captions — marked “Score/points awarded — unable to verify exact figure” and excluded from numeric StayOdds calculations.
            </Text>
          </View>
        ) : null}
      </View>
      {/* RESTORED: Dual-Mode Consensus & Opinion Gap Card */}
      <View
        style={[styles.sectionCard, styles.gapCard, { backgroundColor: sc.card, borderColor: sc.border, borderLeftColor: palette.ring }]}
      >
        <View style={styles.gapHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionEyebrow}>OPINION GAP • HYPE VS. REALITY</Text>
            <Text style={styles.sectionTitle}>{o.opinionGap.title}</Text>
            <Text style={styles.gapHeadline}>{o.opinionGap.headline}</Text>
          </View>
          <View style={styles.deltaBadge}>
            <Text style={styles.deltaBig}>{o.opinionGap.deltaLabel}</Text>
            <Text style={styles.deltaSub}>DELTA</Text>
          </View>
        </View>

        <View style={{ marginTop: 12, gap: 10 }}>
          <ScoreBar
            label={`${o.opinionGap.leftLabel} (${o.opinionGap.leftDisplay})`}
            value={o.opinionGap.left100 || 0}
            max={100}
            suffix="/100"
            color={Colors.accent}
          />
          {o.firstHand && o.critic100 != null ? (
            <ScoreBar
              label={`Published Critics (${o.editorialRatings.filter((e) => e.normalized100 != null).map((e) => e.sourceName).join(', ')})`}
              value={o.critic100}
              max={100}
              suffix="/100"
              color={Colors.amber}
            />
          ) : null}
          <ScoreBar
            label={`${o.opinionGap.rightLabel} (${o.opinionGap.rightDisplay})`}
            value={o.opinionGap.right100 || 0}
            max={100}
            suffix="/100"
            color={Colors.teal}
          />
        </View>

        {validLiveGoogle ? (
          <Pressable accessibilityRole="button"
            style={styles.googleStrip}
            onPress={() => validLiveGoogle.googleMapsUri && openExternalUrl(validLiveGoogle.googleMapsUri)}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.googleStripText}>
                Live Google Rating: {validLiveGoogle.rating.toFixed(1)} ★
                {validLiveGoogle.reviewCount ? ` (${fmtNum(validLiveGoogle.reviewCount)} reviews)` : ''}
              </Text>
              <Text style={[styles.googleAttr, { marginTop: 2, fontWeight: '500' }]}>
                {liveGoogle?.policyNotice || 'Reviews are not verified by Google.'}
              </Text>
            </View>
            <Text style={styles.googleAttr}>Powered by Google</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button"
            style={styles.googleStrip}
            onPress={() =>
              openExternalUrl(
                liveGoogle?.googleMapsUri ||
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${hotel.name} ${hotel.location || hotel.country || ''}`)}`
              )
            }
          >
            <Text style={styles.googleStripText}>Check live guest reviews on Google Maps ↗</Text>
            <Text style={styles.googleAttr}>Google Maps</Text>
          </Pressable>
        )}

        {/* Tripadvisor, saved from stayodds.com with the date it was checked (no live Tripadvisor calls) */}
        {ta ? (
          <Pressable accessibilityRole="button" style={styles.googleStrip} onPress={() => ta.u && openExternalUrl(ta.u)} disabled={!ta.u}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.googleStripText}>
                Tripadvisor: {ta.r.toFixed(1)} / 5{ta.n ? ` from ${fmtNum(ta.n)} reviews` : ''}
              </Text>
              {ta.k || ta.a?.length ? (
                <Text style={[styles.googleAttr, { marginTop: 2, fontWeight: '600' }]}>{[ta.k, ...(ta.a || [])].filter(Boolean).join(' · ')}</Text>
              ) : null}
              <Text style={[styles.googleAttr, { marginTop: 2, fontWeight: '500' }]}>
                {ta.n != null && ta.n < 20 ? 'Source: Tripadvisor · shown for information, not counted in the score (under 20 reviews)' : 'Source: Tripadvisor'}
              </Text>
            </View>
            {ta.u ? <Text style={styles.googleAttr}>Read reviews ↗</Text> : null}
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button"
            style={styles.googleStrip}
            onPress={() =>
              openExternalUrl(
                `https://www.tripadvisor.com/Search?q=${encodeURIComponent(`${hotel.name} ${hotel.location || hotel.country || ''}`)}`
              )
            }
          >
            <Text style={styles.googleStripText}>Check guest reviews on Tripadvisor ↗</Text>
            <Text style={styles.googleAttr}>Tripadvisor</Text>
          </Pressable>
        )}

        {o.firstHand && o.opinionGap.narrative ? (
          <Text style={styles.gapNarrative}>
            <Text style={{ fontWeight: '800' }}>What I Liked &amp; Where My Take Differs: </Text>
            {o.opinionGap.narrative}
          </Text>
        ) : null}
      </View>
      <Pressable accessibilityRole="button"
        onPress={() => openExternalUrl(getTripAdvisorUrl(hotel))}
        style={{
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingVertical: 7,
          paddingHorizontal: 12,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: sc.border,
          backgroundColor: sc.card,
        }}
      >
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: sc.ink }}>Read more on TripAdvisor</Text>
        <Ionicons name="open-outline" size={13} color={sc.muted} />
      </Pressable>
      {/* Our Stay / Critics vs Guests numeric tiles + collapsible formula explainer */}
      <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
        {gap.left100 != null && gap.right100 != null ? (
          <View style={styles.gapRow}>
            <View style={[styles.gapTile, { backgroundColor: isDark ? '#2E251F' : '#FFF7F2' }]}>
              <Text style={[styles.gapBig, { color: sc.ink }]}>{gap.left100}</Text>
              <Text style={[styles.gapLbl, { color: sc.muted }]}>{o.firstHand ? 'Our stay' : 'Critics'}</Text>
            </View>
            <View style={[styles.gapTile, { backgroundColor: isDark ? '#25292E' : '#F1F5F9' }]}>
              <Text style={[styles.gapBig, { color: sc.ink }]}>{gap.right100}</Text>
              <Text style={[styles.gapLbl, { color: sc.muted }]}>{t('Guests')}</Text>
            </View>
            <View style={[styles.gapTile, { backgroundColor: isDark ? '#32221A' : '#FFF1E8' }]}>
              <Text style={[styles.gapBig, { color: sc.deep }]}>
                {gap.delta100 != null ? (gap.delta100 > 0 ? `+${gap.delta100}` : `${gap.delta100}`.replace('-', '−')) : '—'}
              </Text>
              <Text style={[styles.gapLbl, { color: sc.muted }]}>Gap</Text>
            </View>
          </View>
        ) : null}
        {o.verifiedGuest?.reviewCount ? (
          <Text style={[styles.gapNote, { color: sc.sub, marginTop: gap.left100 != null ? 10 : 0 }]}>
            {fmtNum(o.verifiedGuest.reviewCount)} guest reviews rate it {o.verifiedGuest.rating.toFixed(1)}/{o.verifiedGuest.scale}
            {o.personalScoreLabel ? ` · our filmed stay ${o.personalScoreLabel}` : ''}.
          </Text>
        ) : null}

        {/* Collapsible How StayOdds % Is Calculated Explainer */}
        <View style={[styles.explainerBox, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
          <Pressable accessibilityRole="button"
            style={styles.explainerHead}
            onPress={() => setShowExplainer((prev) => !prev)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="help-circle-outline" size={15} color={sc.orange} />
              <Text style={[styles.explainerHeadText, { color: sc.ink }]}>How is this StayOdds % calculated?</Text>
            </View>
            <Ionicons name={showExplainer ? 'chevron-up' : 'chevron-down'} size={15} color={sc.muted} />
          </Pressable>
          {showExplainer ? (
            <View style={styles.explainerBody}>
              <View style={[styles.explainerEq, { backgroundColor: sc.card, borderColor: sc.border }]}>
                <Text style={[styles.explainerEqText, { color: sc.ink }]}>{o.equationSummary}</Text>
              </View>
              <Text style={[styles.explainerBullet, { color: sc.sub }]}>
                • <Text style={[styles.explainerStrong, { color: sc.ink }]}>Zero double-counting:</Text> StayOdds % is purely the weighted average of the independent numeric scores above — never inflated or adjusted by hidden bonuses.
              </Text>
              <Text style={[styles.explainerBullet, { color: sc.sub }]}>
                • <Text style={[styles.explainerStrong, { color: sc.ink }]}>My Stay (/25):</Text> Our 5-category stay score (Value, Rooms, Vibe, Food, Service — each out of 5, × 4 for 100%).
              </Text>
              <Text style={[styles.explainerBullet, { color: sc.sub }]}>
                • <Text style={[styles.explainerStrong, { color: sc.ink }]}>Published Critics (/100):</Text> Only critics with a real numeric score. Comments-only reviews (like The Points Guy) and official awards are linked separately without invented numbers.
              </Text>
              <Text style={[styles.explainerBullet, { color: sc.sub }]}>
                • <Text style={[styles.explainerStrong, { color: sc.ink }]}>Guests:</Text> Every saved guest rating (Tripadvisor, Google and verified booking guests) as a % of its maximum, weighted by how many reviews each has.
              </Text>
              <Text style={[styles.explainerBullet, { color: sc.sub }]}>
                • <Text style={[styles.explainerStrong, { color: sc.ink }]}>Fixed weights:</Text> 40/30/30 (all three) • 55/45 (two with our stay) • 35/65 (Critics + Guests) • 100% (one numeric source).
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {ranks?.area ? (
        <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
          <Text style={[styles.rankHeading, { color: sc.orange }]}>{t('How guests rank it')}</Text>
          <Text style={[styles.rankSub, { color: sc.sub }]}>
            Against other StayOdds hotels nearby, and against hotels at a similar price. Left is the best-rated.
          </Text>
          <RankScale title={`In ${ranks.area.group}:`} r={ranks.area} onPress={() => openRankList('area')} />
          {ranks.price ? (
            <RankScale
              title={`At a similar price (${ranks.price.group} a night${ranks.price.where ? ` in ${ranks.price.where}` : ', worldwide'}):`}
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
                    style={[styles.altRow, a.me && { backgroundColor: isDark ? '#32221A' : '#FFF7F2', borderRadius: 8, paddingHorizontal: 6 }]}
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
              <Text style={[styles.rankTitle, { color: sc.ink }]}>Guests rate these higher nearby</Text>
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
      ) : null}
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Critics and awards')}</Text>
        
      </View>
      {/* Separated Layer 1: Official Awards & Editorial Reviews */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionEyebrow}>DIRECTLY SOURCED</Text>
        <Text style={styles.sectionTitle}>
          Official Awards &amp; Editorial Reviews ({o.editorialRatings.length + o.officialAwards.length})
        </Text>
        {o.editorialRatings.length > 0 || o.officialAwards.length > 0 ? (
          <View style={{ marginTop: 10, gap: 10 }}>
            {o.officialAwards.map((aw, idx) => (
              <Pressable accessibilityRole="button"
                key={`${aw.label}-${idx}`}
                style={styles.sourceRow}
                onPress={() => openExternalUrl(aw.sourceUrl)}
              >
                <Ionicons name="ribbon" size={16} color={Colors.amber} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sourceTitle}>
                    {aw.label} {aw.year ? `(${aw.year})` : ''} ↗
                  </Text>
                  {aw.awardBody ? <Text style={styles.sourceBody}>{aw.awardBody}</Text> : null}
                </View>
                <View style={styles.sourceScorePill}>
                  <Text style={styles.sourceScoreText}>Official Award</Text>
                </View>
              </Pressable>
            ))}
            {o.editorialRatings.map((item, idx) => {
              const unverified = isScoreUnverified(item);
              const isDirectLink = Boolean(item.sourceUrl) && !/isthewaterfree\.com/i.test(item.sourceUrl);
              const cleanTakeaway = (item.takeaway || '').replace(/\s*\(as listed by isthewaterfree\.com\)/gi, '').trim();
              const inner = (
                <>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sourceTitle}>{item.sourceName}{isDirectLink ? ' ↗' : ''}</Text>
                    {cleanTakeaway ? <Text style={styles.sourceBody}>{cleanTakeaway}</Text> : null}
                  </View>
                  <View style={[styles.sourceScorePill, unverified && { backgroundColor: '#FEF3C7' }]}>
                    <Text style={[styles.sourceScoreText, unverified && { color: '#92400E' }]}>
                      {unverified
                        ? 'Score awarded — unverified'
                        : item.normalized100 != null
                        ? item.rawScore || `${item.normalized100}/100`
                        : isDirectLink
                        ? 'Review ↗'
                        : 'Review'}
                    </Text>
                  </View>
                </>
              );
              return isDirectLink ? (
                <Pressable accessibilityRole="button"
                  key={`${item.sourceName}-${idx}`}
                  style={styles.sourceRow}
                  onPress={() => openExternalUrl(item.sourceUrl)}
                >
                  {inner}
                </Pressable>
              ) : (
                <View key={`${item.sourceName}-${idx}`} style={styles.sourceRow}>
                  {inner}
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.emptyNotice}>
            Zero unlinked critic scores shown. Every editorial rating or official award requires a verified source URL.
          </Text>
        )}
      </View>
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Plan your stay')}</Text>
        
      </View>
      {quickActionBar}
      {/* Pre-Loaded Head-to-Head Rival Matchups */}
      {(() => {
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
            <Text style={styles.sectionEyebrow}>HEAD-TO-HEAD MATCHUPS</Text>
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
                      router.push('/compare');
                    }}
                  >
                    <Ionicons name="git-compare-outline" size={18} color={Colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sourceTitle} numberOfLines={1}>
                        vs {rv.name}
                      </Text>
                      <Text style={styles.sourceBody} numberOfLines={1}>
                        {rv.location}, {rv.country}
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
              {rivals.length >= 2 ? (
                <Pressable accessibilityRole="button"
                  style={[
                    styles.sourceRow,
                    { backgroundColor: '#FFF7ED', borderColor: '#FED7AA', justifyContent: 'center' },
                  ]}
                  onPress={() => {
                    setCompareA(hotel.id);
                    setCompareB(rivals[0].id);
                    setCompareC(rivals[1].id);
                    router.push('/compare');
                  }}
                >
                  <Ionicons name="layers-outline" size={16} color={Colors.accent} />
                  <Text style={[styles.sourceTitle, { color: Colors.accent }]}>
                    Compare All 3 Side-by-Side →
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })()}
      <View onLayout={(e) => setPricesY(e.nativeEvent.layout.y)}>
      <View style={{ marginTop: 22, marginBottom: 2, paddingHorizontal: 4 }}>
        <Text style={[styles.groupHead, { color: sc.ink }]} accessibilityRole="header">{t('Prices')}</Text>
        
      </View>
        <View style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
          <Text style={[styles.sectionTitle, { color: sc.ink }]}>{t('Prices')}</Text>
          {hotel.priceRange ? <Text style={[styles.subtitle, { color: sc.sub }]}>From {hotel.priceRange}</Text> : null}
          <WhenBox
            bookingUrl={hotel.bookingUrl}
            priceFrom={hotel.priceRange ? hotel.priceRange.replace(/\s*\/\s*night/i, '') : undefined}
            when={when}
            nuiteeHotelId={hotel.nuiteeHotelId || undefined}
            searchQuery={[hotel.name, hotel.location, hotel.country].filter(Boolean).join(', ')}
            hotelName={hotel.name}
            brand={hotel.brand}
            hotelId={hotel.id}
          />
          <View style={[styles.vipBox, { backgroundColor: isDark ? '#2B2521' : '#FAF6F0', borderColor: sc.border }]}>
            <Ionicons name="sparkles-outline" size={14} color={sc.sub} />
            <Text style={[styles.vipText, { color: sc.sub }]}>
              VIP Luxury Advisor Perks slot ready — complimentary breakfast, resort credit &amp; upgrades coming soon.
            </Text>
          </View>
        </View>
      </View>
      </View>
    </ScrollView>
  );

  const stickyBottomBar = !isSidePane && !tabletopSplit ? (
    <View
      style={[
        styles.stickyBar,
        {
          backgroundColor: isDark ? 'rgba(26, 22, 19, 0.96)' : 'rgba(255, 255, 255, 0.97)',
          borderTopColor: sc.border,
          paddingLeft: 16 + railL,
          paddingRight: 16 + railR,
        },
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.stickyPriceLabel, { color: sc.muted }]}>
          {hotel.priceRange ? t('Typical nightly rate') : t('Live partner rates')}
        </Text>
        <Text style={[styles.stickyPriceVal, { color: sc.ink }]} numberOfLines={1}>
          {hotel.priceRange ? `From ${hotel.priceRange}` : t('Pick your dates')}
        </Text>
      </View>
      <Pressable
        style={[styles.stickyCtaBtn, { backgroundColor: sc.orange }]}
        onPress={openPricesTab}
        accessibilityRole="button"
      >
        <Text style={styles.stickyCtaText}>{t('Check Live Prices')}</Text>
      </Pressable>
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
        <View style={{ flex: 1, backgroundColor: '#0D1114', justifyContent: 'center', overflow: 'hidden' }}>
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
                  <Text style={{ color: '#FFFFFF', fontSize: 16, fontFamily: Fonts.serifBold, fontWeight: '700' }} numberOfLines={1}>
                    {hotel.name}
                  </Text>
                  <Text style={{ color: 'rgba(226, 232, 240, 0.85)', fontSize: 12 }} numberOfLines={1}>
                    {hotel.location}, {hotel.country}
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
                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontFamily: Fonts.sansExtra, fontWeight: '800' }}>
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

const styles = StyleSheet.create({
  // ShareCardV2 Concept B (folded photo + apricot sheet) & Concept C (unfolded Duo 2-col spread)
  duoSpreadRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#2A2521',
  },
  duoHeroImg: {
    width: '100%',
    height: 360,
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
  scTitle: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.4,
  },
  scTitleCompact: {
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
  aHeroShadeMid: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', backgroundColor: 'rgba(20,14,10,0.28)' },
  aHeroShadeLow: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '32%', backgroundColor: 'rgba(20,14,10,0.42)' },
  aHeroText: { position: 'absolute', bottom: 40 },
  aHeroScore: { color: '#FF7A3D', fontSize: 84, fontWeight: '900', letterSpacing: -3, lineHeight: 88, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 },
  aHeroLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 2, marginTop: -2 },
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
