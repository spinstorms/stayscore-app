import { galleryWithoutHero, photoKey } from '../lib/heroPhotos';
import { visitFullPage } from '../lib/simpleHome';
import { TwoColumns } from './TwoColumns';
import { useHotelYear } from '../lib/priceYear';
import { fmtNum } from '../lib/format';
import { TipBubble } from './TipBubble';
import { useIsFoldable } from '../lib/tips';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from './SafeImage';
import { useIsFocused, useNavigation, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { recordHotelView } from '../lib/recentHotels';
import { Alert, BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PressableBounce } from './Motion';
import { Text } from '../lib/TText';
import { pinHotelToWidget, pinnedWidgetHotels, unpinHotelFromWidget } from '../lib/widgetSync';
import { useSafeAreaInsets } from '../lib/safeArea';
import { showDirections } from '../lib/directionsSheet';
import { fetchLiveGoogleRating, getHotelVideoUrl, LiveGoogleRating, openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { shade, subjectOf } from '../lib/palette';
import { plainFact, tileLine, whyMonths } from '../lib/plainFacts';

import { regionalPhotoForPlace } from '../lib/regionalPhotos';
import { useSaving } from '../lib/dataSaving';
import { facePhoto, isOccasion, isSharp } from '../lib/photoSharp';
import { brightPhotoUri } from '../lib/widePhotos';
import { useScreenStatusBar } from '../lib/useScreenStatusBar';
import {
  getBestMonths,
  getGuestProfile,
  getPartnerPrograms,
  getRoomTipInfo,
} from '../lib/insights';
import { FLOAT_GAP, floatBox } from '../lib/floatBox';
import { useFoldablePosture, useRailInsets } from '../lib/layout';
import { lightImpact } from '../lib/haptics';
import { drawHotelPostcard, postcardAvailable } from '../lib/postcard';
import { routes } from '../lib/nav';
import { openMapFrom } from '../lib/openMap';
import { Alternative, HotelExtras, HotelRanks, NearbyHotel, loadGuestRanks } from '../lib/ranks';
import { getPropertyStatusMeta } from '../lib/propertyStatus';
import { computeStayOdds, getTripAdvisorUrl } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Colors, Fonts, STRONG, useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { PostcardModal } from './PostcardModal';
import { ShareCardModal } from './ShareCardModal';
import { ShortlistModal } from './ShortlistModal';
import { InlineVideo } from './video/InlineVideo';
import { ShortsShelf } from './video/ShortsShelf';
import { shortsForHotel } from '../lib/hotelShorts';
import { StayedHere } from './StayedHere';
import { WhenBox } from './WhenBox';
import { OurStay } from './OurStay';
import { PerksYearCard } from './PerksYearCard';
import { PriceNowBox } from './PriceNowBox';
import { PriceYearCard } from './PriceYearCard';
import { HotelWeather } from './weather/HotelWeather';
import { splitReviews, WatchRead, type WallScore, type WallSite } from './WatchRead';
import { InsightBox } from './InsightBox';
import { VisitNowBar } from './VisitNowBar';
import { LookAroundCard } from './LookAroundCard';
import { dkBg, dkBorder, dkFg, darkStylesFor } from '../lib/darkStyles';
import { Group, GuestRatings, LinkRow, TextRow, type GuestSite, type SectionColors } from './HotelSections';
import { useNightFrom } from '../lib/fromPrice';
import { t } from '../lib/i18n';
import { exactDatesKey } from '../lib/dates';
import { RankListModal, rankListFor } from './RankListModal';
import { awayText, NearbyPlaces, useTopSights } from './NearbyPlaces';
import { ToolGrid } from './FullPage';
import { HotelRanks as RankTiles, RivalPhotos } from './HotelRivals';
import { FactBlocks, type Fact } from './FactBlocks';
import { HotelPhotoWall, HotelWallBand, HotelWallStrip, type Photo, type WallTopic } from './HotelPhotoWall';
import { monthLong, todayIso, useGuideMoney, weekSpan } from '../lib/priceYear';
import { addDays, extremes, SHORT_YEAR } from '../lib/priceYearMath';
import { showTemp } from '../lib/temperature';
import { useHotelClimate } from '../lib/climateYear';
import { PhotoViewerModal } from './PhotoViewerModal';
import { getTripadvisor } from '../lib/tripadvisor';
import { dkTone } from '../lib/appearance';
import { noteGoodMoment } from '../lib/nearby';
import { AIInsightCard } from './AIInsightCard';
import { AskHotel } from './AskHotel';
import { buildWhyThisScore, WhyThisScore } from './WhyThisScore';
import { logoTier } from '../lib/scoreLogo';
import { onePerAward, withoutAwardRepeats } from '../lib/awardTiles';

/** what guests love, short and whole on the Overview tile; a translation keeps its own words */
const standoutLine = (s: string) => { const said = t(s); return said === s ? tileLine(s) : said.split(/\s*•\s*/).slice(0, 2).join('\n'); };

/** the page's tabs on an open folding phone */
type SpreadTab = 'stay' | 'prices' | 'weather' | 'reviews' | 'nearby';

interface Props {
  hotel: Hotel;
  isSidePane?: boolean;
  /** beside a list: opens the same hotel on the whole screen */
  onFullScreen?: () => void;
  /** quick-date key to preselect, e.g. 'christmas' (from the Holidays screen) */
  when?: string;
  /** opened from a widget's price: Prices starts with which price that was */
  fromWidget?: boolean;
  /** 1-Tap Split Compare trigger rendered in the dual-pane Explore detail header */
  onStartCompare?: () => void;
  comparingActive?: boolean;
  /** open folding phone: how to get from a tapped photo back to the wall of photos, or null on the wall itself */
  onInside?: (back: (() => void) | null) => void;
}

// a short name for a rival in a button: its brand when the name carries it and the other rival isn't the same
// brand ("Four Seasons", "Kempinski"), otherwise the full name
function rivalShort(h: Hotel, other: Hotel): string {
  const b = (h.brand || '').trim();
  if (b && b.length > 2 && h.name.toLowerCase().includes(b.toLowerCase()) && (other.brand || '').trim().toLowerCase() !== b.toLowerCase()) return b;
  return h.name;
}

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
  when: asked,
  fromWidget,
  onStartCompare,
  comparingActive = false,
  onInside,
}: Props) {
  // "You looked at" on Home
  useEffect(() => {
    void recordHotelView(hotel.id);
  }, [hotel.id]);
  const navigation = useNavigation();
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
    hotels: allHotels,
    shorts: channelShorts,
  } = useStayOdds();
  // every Short of ours from this hotel, newest first (Oliver 14 Dec: 13 on the channel, one on the page)
  const hotelShorts = useMemo(() => shortsForHotel(hotel, channelShorts, allHotels), [hotel, channelShorts, allHotels]);
  const isShortTour = hotel.coverageType === 'Short Tour';
  const [liveGoogle, setLiveGoogle] = useState<LiveGoogleRating | null>(null);
  const ta = getTripadvisor(hotel.id);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // how tall the page is, for the weather picture
  const [scrollH, setScrollH] = useState(0);
  const atY = useRef(0);
  const [bodyY, setBodyY] = useState(0);
  const [pricesY, setPricesY] = useState(0);
  const priceYear = useHotelYear(hotel.id);
  /** enough for the chart on the Prices tab, which can be about four months */
  const priceChart = useHotelYear(hotel.id, SHORT_YEAR);
  const [whenH, setWhenH] = useState(0); // the dates box, for the photo beside it
  const [datesY, setDatesY] = useState(0); // the dates box, inside Prices
  // a trip stop opens straight on Prices with its exact dates (when=YYYY-MM-DD_YYYY-MM-DD), a widget's usual price
  // with none (when=prices)
  const when = asked === 'prices' ? undefined : asked;
  const toPrices = asked === 'prices' || Boolean(asked?.includes('_'));
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  // open folding phone: a wall of photos, or the subject whose photo was tapped (Oliver 27 Dec 2026, "photos you tap")
  const [spreadTab, setSpreadTab] = useState<SpreadTab | null>(() => (toPrices ? 'prices' : null));
  const [askedWhy, setAskedWhy] = useState(false); // the score itself was tapped
  const guideMoney = useGuideMoney();
  const climate = useHotelClimate(hotel.id);
  const focused = useIsFocused();
  // hold any hotel photo: put this hotel on the Hotel Score widget (Home Screen, Lock Screen, StandBy, Watch), no trip needed
  const pinToWidget = () => pinHotelPhoto(hotel);
  const [showExplainer, setShowExplainer] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [postcard, setPostcard] = useState<string | null>(null);
  const drawPostcard = async () => {
    setPostcard(null);
    const url = await drawHotelPostcard(hotel);
    if (url) setPostcard(url);
  };
  // our page has to be down before Apple's sheet can come up; the first drawing comes back if no new one is kept
  const drawAgain = async () => {
    const before = postcard;
    setPostcard(null);
    await new Promise((r) => setTimeout(r, 700));
    setPostcard((await drawHotelPostcard(hotel)) ?? before);
  };
  const [showShortlistModal, setShowShortlistModal] = useState(false);
  const saved = isShortlisted(hotel.id);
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
  const videoUrl = getHotelVideoUrl(hotel);
  const s = hotel.scores;
  const propStatus = getPropertyStatusMeta(hotel);
  const partnerInfo = getPartnerPrograms(hotel);
  const bestMonths = getBestMonths(hotel);
  // the full list behind each "Nth of N" (same lists as the website)
  const [rankList, setRankList] = useState<string | null>(null);
  const openRankList = (kind: 'area' | 'price') => {
    rankListFor(hotel.id, kind).then((k) => k && setRankList(k));
  };
  const { width: winW, height: winH } = useWindowDimensions();
  const priceFrom = useNightFrom(hotel) ?? '';
  const guestProfile = getGuestProfile(hotel);
  // never the hero again: any size of the same URL, or the gallery photo our card photo was cut from (QA 12 Dec 2026,
  // Capella Bangkok and The Sira showed the hero as the first thumbnail)
  const galleryRest = galleryWithoutHero(hotel.id, hotel.thumbnail, hotel.gallery);
  // the small list cover (assets/thumbs/…) is a copy of a gallery photo: with a gallery, show the full-size originals only
  const thumbIsCopy = !!hotel.thumbnail && /\/assets\/(thumbs|placeholders)\//.test(hotel.thumbnail) && galleryRest.length > 0;
  const allPhotos = (thumbIsCopy ? galleryRest : [hotel.thumbnail, ...galleryRest]).filter(Boolean) as string[];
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
        orange: '#E8501A',
        deep: '#FF8B5E',
        pageBg: '#141210',
      }
    : {
        bg: '#FFFFFF',
        border: '#E6D6C5',
        card: '#FFFFFF',
        pill: '#F6EFE6',
        ink: '#1B1A17',
        sub: '#4A443C',
        muted: '#6B6257',
        orange: '#E8501A',
        deep: '#C2410C',
        pageBg: '#F7F0E3',
      };

  const secC: SectionColors = { card: sc.card, ink: sc.ink, sub: sc.sub, muted: sc.muted, border: sc.border, orange: sc.orange, isDark };
  const tabletopSplit = isTabletop && !isSidePane;
  // Concept C: unfolded iPhone Duo / Galaxy Z Fold / iPad wide 2-column Magazine Spread
  const insets = useSafeAreaInsets();
  const pageEdges = useRailInsets();
  const railL = !isSidePane ? pageEdges.left : 0;
  const railR = !isSidePane ? pageEdges.right : 0;
  const duoSpread = !isSidePane && !tabletopSplit && winW - railL - railR >= 740;
  // the wall of photos is the hotel page on every phone, tablet and in the panel beside a list (Oliver, 28 Dec 2026: "to have
  // an old design on one type and a new design on a different type", never again)
  const landscapeWall = duoSpread && winW > winH * 0.9;
  // iPhone and iPad: the header's buttons float over the photo, except on a folding iPhone, where they stand at the side
  const headerH = Platform.OS === 'ios' && !isSidePane && !tabletopSplit && railR <= 40 ? 50 : 0;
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
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true }), 80);
  };
  // Opened with travel dates: go straight to the prices section once it has been laid out (from a widget the box that
  // answers it is the first thing there)
  const pricesJumped = useRef(0);
  useEffect(() => {
    if (!toPrices || fromWidget || !pricesY || !bodyY || !datesY) return;
    // the street view and the chart above can arrive a moment later and push the box down: follow it, but only at first
    if (pricesJumped.current && Date.now() - pricesJumped.current > 2500) return;
    pricesJumped.current ||= Date.now();
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: false }), 60);
  }, [toPrices, fromWidget, pricesY, bodyY, datesY]);

  // Quick actions under the score card (Oliver, 11 Dec 2026: Directions was only at the bottom of the More menu).
  // Four tiles in the Apple Maps place-card style: Directions first in coral, then Map, Save and Share.
  const hasPlace = typeof hotel.lat === 'number' && typeof hotel.lng === 'number' && !(hotel.lat === 0 && hotel.lng === 0);
  const openMap = () => openMapFrom(navigation, { hotel: hotel.id }, `/hotel/${encodeURIComponent(hotel.id)}`);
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
          { key: 'map', icon: 'map-outline' as const, label: t('Map'), run: openMap },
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
          <Ionicons name={q.icon} size={21} color={q.primary ? '#FFFFFF' : q.on ? '#E11D48' : sc.ink} />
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
  const sharp = facePhoto(hotel);
  const heroPic: Photo = { source: sharp.source, placeholder: sharp.placeholder };
  const nPics = allPhotos.length;
  const faceUri = (sharp.source as { uri?: string } | undefined)?.uri;
  const viewerPhotos = faceUri && !thumbIsCopy ? [faceUri, ...allPhotos.slice(1).filter((u) => photoKey(u) !== photoKey(faceUri))] : allPhotos;
  // the tiles take the sharp ones of the hotel's own photos; small ones only when there is nothing better
  // the Weather tile shows the sunny photo its page opens with, when one was picked, and no other tile repeats it (28 Dec 2026:
  // the tile took the fourth photo of the gallery whatever it was, a boxing gym at W Koh Samui)
  const brightUri = brightPhotoUri(hotel.id);
  const sunny = brightUri && (!faceUri || photoKey(brightUri) !== photoKey(faceUri)) ? brightUri : null;
  const others = allPhotos.slice(1).filter((u) => (!faceUri || photoKey(u) !== photoKey(faceUri)) && (!sunny || photoKey(u) !== photoKey(sunny)) && !isOccasion(u));
  const best = others.filter((u) => isSharp(u));
  // one photo for each tile, never the same one twice (W Koh Samui showed its beach cinema on Reviews and Nearby, 28 Dec 2026)
  const tilesNeeded = sunny ? 4 : 5;
  const tiles = best.length >= tilesNeeded ? best : [...best, ...others.filter((u) => !best.includes(u) && isSharp(u, 600))];
  // a hotel with only a few photos takes turns, its main photo included, so two tiles side by side never match (GAJOEN's
  // hens stood on Weather and Reviews, 29 Dec 2026). By the place of the tile: Overview, Prices, Weather, Reviews, Nearby.
  const few: Photo[] = tiles.length < tilesNeeded ? [...tiles.map((uri): Photo => ({ source: { uri }, backup: heroPic.source })), heroPic] : [];
  const less = useSaving('data');
  const pic = (i: number): Photo => {
    if (!i || !tiles.length) return heroPic;
    if (less) return { ...heroPic, soft: true };
    const place = [3, 1, 4, 2, 5].indexOf(i);
    if (few.length && place >= 0) return few.length === 2 ? few[[0, 1, 1, 0, 1][place]] : few[place % few.length];
    return { source: { uri: tiles[(i - 1) % tiles.length] }, backup: heroPic.source };
  };
  /** the photo across the top of a page: never a small one stretched */
  const bandPic = (p: Photo): Photo => (!p.soft && isSharp((p.source as { uri?: string } | undefined)?.uri ?? '') ? p : heroPic);
  // the country's own photo, for what looks beyond this hotel
  const countrySrc = regionalPhotoForPlace(hotel.country, hotel.region);
  const countryPic: Photo | null = countrySrc ? { source: countrySrc } : null;
  // Directions, Map, Save and Share are the tiles under the score card, so these don't repeat them (QA 12 Dec 2026)
  const moreTools: React.ComponentProps<typeof ToolGrid>['items'] = [
    { icon: 'git-compare-outline', name: 'Compare', photo: pic(2), onPress: () => { pushToCompare(hotel.id); router.push('/compare'); } },
    { icon: 'apps-outline', name: 'Add to widget', photo: pic(nPics > 4 ? 4 : 0), onPress: () => void pinToWidget() },
    { icon: 'stats-chart-outline', name: 'Insights', photo: countryPic ?? pic(6), onPress: () => router.push(routes.insights() as never) },
    // N154: Apple's Image Playground draws a postcard from the hotel's photo (iPhones with Apple Intelligence)
    ...(postcardAvailable() ? [{ icon: 'image-outline' as const, name: 'Make a postcard', photo: heroPic, onPress: () => void drawPostcard() }] : []),
  ];
  // Scores first: our stay leads only when we filmed and scored it; otherwise the guest scores lead
  // our own words once: the line on where we differ often starts with the verdict itself (The Sira, 30 Dec 2026)
  const differs = o.opinionGap.narrative && !(hotel.verdict && o.opinionGap.narrative.includes(hotel.verdict.slice(0, 40))) ? `${t('Where our take differs')}: ${o.opinionGap.narrative}` : null;
  const film = videoUrl && !isShortTour ? <View style={{ borderRadius: 24, overflow: 'hidden' }}><InlineVideo url={videoUrl} aspect={16 / 9} badge="Our filmed stay" /></View> : null;
  const scored = Boolean(o.firstHand && s);
  const ourStayGroup = !o.firstHand && !o.visited ? null : (
    <>
      {scored && s ? (
        <View style={{ marginTop: 22, gap: 12 }}>
          <OurStay scores={s} film={duoSpread ? film : null} words={hotel.verdict} isDark={isDark} />
          {differs ? <Text style={{ fontSize: 15, lineHeight: 21, color: secC.muted, paddingHorizontal: 4 }}>{differs}</Text> : null}
        </View>
      ) : null}
      {scored && !(videoUrl && isShortTour) ? null : <Group title={scored ? undefined : t('Our stay')} c={secC}>
        {scored ? null : (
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
      </Group>}
      {film && !tabletopSplit && !duoSpread ? <View style={{ marginTop: 12 }}>{film}</View> : null}
      {hotelShorts.length && !tabletopSplit && !duoSpread ? (
        <View style={{ marginTop: 10 }}>
          <ShortsShelf shorts={hotelShorts} ink={sc.ink} sub={sc.muted} card={sc.card} border={sc.border} posterW={140} />
        </View>
      ) : null}
    </>
  );
  // on the pages by subject. Green is always guests and orange always ours, so "why" wears whichever said it; what to know
  // first is in the colour for taking care (lib/palette.ts)
  const blocks = hotel.standout || hotel.watchOut ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 }}>
      {([
        ['heart', o.firstHand ? t('Why go') : t('Why guests love it'), hotel.standout, o.firstHand ? 'ours' : 'guests'],
        ['alert-circle', t('Know before you book'), hotel.watchOut, 'care'],
      ] as const).filter((x) => x[2]).map(([icon, head, text, about]) => {
        const { bg, ink } = shade(about, isDark);
        return (
          <View key={icon} accessible style={{ flexGrow: 1, flexBasis: 280, borderRadius: 24, padding: 18, gap: 10, backgroundColor: bg }}>
            <Ionicons name={icon} size={30} color={ink} />
            <Text style={{ color: ink, fontSize: 21, lineHeight: 26, fontWeight: STRONG, letterSpacing: -0.4 }} maxFontSizeMultiplier={1.25}>{head}</Text>
            <Text style={{ color: ink, fontSize: 17, lineHeight: 23, fontWeight: '500' }}>{t(text as string).replace(/\s+[—–]\s+/g, ', ')}</Text>
          </View>
        );
      })}
    </View>
  ) : null;
  // the year's own cheapest and most expensive weeks, so every price on the page agrees with the chart
  const ends = priceYear && guideMoney ? extremes(priceYear, todayIso()) : null;
  const facts: Fact[] = [
    { k: 'months', about: 'sun', label: t('Best months'), value: /^\w+[–—]\w+$/.test(bestMonths.shortLabel) ? t('{0} to {1}', { 0: bestMonths.shortLabel.split(/[–—]/)[0], 1: bestMonths.shortLabel.split(/[–—]/)[1] }) : bestMonths.shortLabel.replace(/[–—]/g, '-'), note: t(whyMonths(bestMonths.note)) },
    ...(hotel.priceRange ? [{ k: 'price', about: 'plain' as const, icon: 'pricetag', label: t('Price a night'), value: ends && guideMoney ? t('{0} to {1}', { 0: guideMoney(ends.low.gbp), 1: guideMoney(ends.high.gbp) }) : String(hotel.priceRange) }] : []),
    ...(roomTip ? [{ k: 'room', about: 'plain' as const, icon: 'bed', label: roomTip.label, value: roomTip.text }] : []),
    ...(extras?.dining?.length ? [{ k: 'dine', about: 'food' as const, label: t('Eat at the hotel'), value: extras.dining[0].name, note: `${extras.dining[0].distinction} · MICHELIN Guide`, onPress: () => openExternalUrl(extras.dining![0].url) }] : []),
    ...(extras?.waterPolicy
      ? [{ k: 'water', about: 'water' as const, label: t('Drinking water'), value: extras.waterPolicy.status, onPress: () => openExternalUrl(extras.waterPolicy!.url) }]
      : extras?.water
        ? [{ k: 'water', about: 'water' as const, label: t('Drinking water'), value: extras.water.paid && !extras.water.free ? "Guests say it isn't free" : extras.water.free && !extras.water.paid ? 'Guests report it free' : 'Mixed reports' }]
        : []),
    // the price is above already
    ...o.keyFacts.filter((x) => x.label !== 'Price Tier').map((x) => {
      const p = plainFact(x.label, String(x.value));
      return { k: x.label, about: subjectOf(x.label), icon: /renovated/i.test(x.label) ? 'hammer' : /beach/i.test(x.label) ? 'umbrella' : p.label === 'Spa' ? 'flower' : undefined, label: t(p.label), value: t(p.value, { 0: p.code ?? '' }) };
    }),
    ...o.redFlags.map((x) => ({ k: x, about: 'care' as const, label: t('Know before you book'), value: x })),
  ];
  const glanceCard = (
    <View style={{ gap: 12, marginTop: 12 }}>
      <FactBlocks facts={facts} isDark={isDark} />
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
  // building work only when there is some to tell: "none confirmed" took a whole card to say nothing
  const knowCard = !propStatus.hasDetails ? null : (
      <View style={{ marginTop: 12 }}>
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
          ) : null}
        </View>

        {/* the standout and watch-out already show under Key takeaways (or in the verdict card), so they aren't
            repeated here (QA 12 Dec: "Great hotel" twice on one page) */}
      </View>
  );
  const openHotel = (id: string) => () => router.push({ pathname: '/hotel/[id]', params: { id } });
  const rankCard = ranks?.area ? (
    <RankTiles
      c={secC}
      ranks={[
        { r: ranks.area, photo: countryPic ?? pic(3), where: t('in {0}', { 0: t(ranks.area.group) }), onPress: () => openRankList('area') },
        ...(ranks.price ? [{ r: ranks.price, photo: pic(2), where: t('at a similar price, {0}', { 0: `${ranks.price.group.replace(/\s*[–—]\s*/g, ' to ')}${ranks.price.where ? `, ${t(ranks.price.where)}` : ''}` }), onPress: () => openRankList('price') }] : []),
      ]}
      nearTitle={nearby.length ? t('What guests say nearby') : t('Guests rate these higher in {0}', { 0: t(ranks.area.group) })}
      near={
        o.guest100 == null ? []
          : [{ id: hotel.id, name: hotel.name, g: Math.round(o.guest100), me: true }, ...(nearby.length ? nearby.map((n) => ({ id: n.id, name: n.name, g: Math.round(n.g), note: `${n.km} km`, onPress: openHotel(n.id) })) : alts.map((n) => ({ id: n.id, name: n.name, g: Math.round(n.g), note: n.band || undefined, onPress: openHotel(n.id) })))].sort((x, y) => y.g - x.g)
      }
    />
  ) : null;
  const guestGroup = (
      (() => {
        const srcs = ((hotel.verifiedGuest?.licensed as any)?.sources || []) as { name: string; rating: number; scale: number; reviewCount?: number | null; url?: string }[];
        const listedSrcs = ((hotel.verifiedGuest?.licensed as any)?.listed || []) as { name: string; rating: number; scale: number; reviewCount?: number | null; url?: string }[];
        const hasTa = [...srcs, ...listedSrcs].some((x) => /tripadvisor/i.test(x.name));
        const total = Number(hotel.verifiedGuest?.licensed?.reviewCount || 0);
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
                <Text style={[styles.explainerBullet, { color: sc.sub }]}>• {t('Where we stayed, our own score counts for 70%, guests and critics for 30%. Everywhere else, critics count for 35% and guests for 65%.')}</Text>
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
  // the wall of scores: ours first, then films, critics, guests and awards (components/WatchRead.tsx)
  const { films, pages } = splitReviews(withoutAwardRepeats(o.editorialRatings, o.officialAwards), o.youtubeReviews, videoUrl ? { url: videoUrl, score: o.firstHand && o.personalScoreLabel ? o.personalScoreLabel.replace(/ /g, '') : undefined } : null);
  // booking sites share one name on screen, so they share one line too ("Booking guests 9.4" stood there twice)
  const guestSites = ((hotel.verifiedGuest?.licensed as any)?.sources || []) as WallSite[];
  const bookers = guestSites.filter((x) => !/google|tripadvisor/i.test(x.name));
  const wallSites: WallSite[] = [
    ...guestSites.filter((x) => /google|tripadvisor/i.test(x.name)).map((x) => ({ name: x.name, rating: x.rating })),
    ...(bookers.length ? [{ name: t('Booking guests'), rating: Math.round((bookers.reduce((a, x) => a + Number(x.rating), 0) / bookers.length) * 10) / 10 }] : []),
    ...(ta && !(((hotel.verifiedGuest?.licensed as any)?.sources || []) as WallSite[]).some((x) => /tripadvisor/i.test(x.name)) ? [{ name: 'Tripadvisor', rating: ta.r }] : []),
  ];
  const guestTotal = Number(hotel.verifiedGuest?.licensed?.reviewCount || 0);
  const ourParts = o.firstHand && hotel.scores ? ([['Rooms', hotel.scores.rooms], ['Food', hotel.scores.food], ['Service', hotel.scores.service]] as const).filter(([, v]) => v != null).map(([k, v]) => `${t(k)} ${v}/5`).join(' · ') : undefined;
  // only on the pages by subject: the long page already opens with the score
  const scoreTier = logoTier(o.greatStayOdds, hotel);
  const wallScore: WallScore | undefined = o.greatStayOdds != null ? {
    tier: scoreTier,
    value: o.greatStayOdds,
    parts: [
      ...(o.weights.firstHand > 0 && o.ours100 != null ? [{ name: t('Our stay'), value: Math.round(o.ours100), weight: o.weights.firstHand, color: '#E8501A' }] : []),
      ...(o.weights.critics > 0 && o.critic100 != null ? [{ name: t('Critics'), value: Math.round(o.critic100), weight: o.weights.critics, color: isDark ? '#CFC6BB' : '#15110F' }] : []),
      ...(o.weights.guests > 0 && o.guest100 != null ? [{ name: t('Guests'), value: Math.round(o.guest100), weight: o.weights.guests, color: isDark ? '#4CC79E' : '#0F7A5C' }] : []),
    ],
    held: o.greatStayOdds < 95 ? buildWhyThisScore(hotel, o)?.held : undefined, // at 95 and up nothing really did
    why: <WhyThisScore hotel={hotel} odds={o} c={secC} start />,
  } : undefined;
  const critics = wallScore || films.length + pages.length + o.officialAwards.length > 0 ? (
    <View>
      <WatchRead startWhy={askedWhy} bring={(y) => scrollRef.current?.scrollTo({ y: Math.max(0, atY.current + y - 70), animated: true })} score={wallScore} films={films} pages={pages} awards={onePerAward(o.officialAwards)} oursSub={ourParts} sites={wallSites} guest100={o.guest100} guestCount={guestTotal ? `${fmtNum(guestTotal)} ${t('reviews')}` : undefined} guests={guestGroup} c={secC} />
    </View>
  ) : null;

  // the cards under the price chart: in a line on a phone, in two level columns where there is room (Oliver 26 Dec 2026,
  // iPad and open Duo: beside the dates box there was only an empty column)
  const whenCard = (
        <View onLayout={(e) => setWhenH(Math.round(e.nativeEvent.layout.height))} style={[styles.sectionCard, { backgroundColor: sc.card, borderColor: sc.border }]}>
          {/* the group heading above already says Prices (it showed twice, QA 12 Dec 2026) */}
          {/* with a year of prices, the two coloured boxes above say the cheapest and the most expensive week already */}
          {hotel.priceRange && !ends ? <Text style={[styles.subtitle, { color: sc.sub, fontSize: 15 }]}>{`From ${hotel.priceRange}`}</Text> : null}
          <TipBubble tip="fold-hide-prices" when={isFoldable} />
          <WhenBox
            photo={pic(3)}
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
          <RivalPhotos
            c={secC}
            rivals={rivals}
            scoreOf={(h) => computeStayOdds(h).greatStayOdds}
            // it names the two it opens: "the top 2 rivals" read as the two highest scores (QA 12 Dec 2026)
            all={rivals.length >= 2 ? t('Compare with {a} and {b}', { a: rivalShort(rivals[0], rivals[1]), b: rivalShort(rivals[1], rivals[0]) }) : t('Compare with {name}', { name: rivals[0].name })}
            onOne={(rv) => {
              setCompareA(hotel.id);
              setCompareB(rv.id);
              setCompareC(null);
              visitFullPage('compare');
              router.push('/compare');
            }}
            onAll={() => {
              setCompareA(hotel.id);
              setCompareB(rivals[0].id);
              setCompareC(rivals[1]?.id ?? null);
              // name the three in the link too, so the Compare tab can't fall back to an older link's hotels
              router.push({ pathname: '/compare', params: { a: hotel.id, b: rivals[0].id, c: rivals[1]?.id ?? '' } });
            }}
          />
        );
      })();
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [spreadTab, hotel.id]);
  // ---- the wall of photos on an open folding phone ----
  const least = priceYear ? extremes(priceYear, todayIso()).low : null;
  const thisMonth = new Date().getMonth();
  const five = (k: string, v: number | null | undefined) => (v != null ? `${t(k)}\u00A0${v}/5` : '');
  const guestSays = o.verifiedGuest;
  const topSights = useTopSights(hotel, true);
  // the hotel's own island first, else the best-known sight we have a photo of: a sight's name never sits on a picture of a hotel room
  const topSight = topSights[0]?.id.startsWith('island:') ? topSights[0] : topSights.find((x) => x.photo) ?? topSights[0];
  const nextSight = topSights.find((x) => x !== topSight);
  // a private island we have no picture of is not the headline over a picture of something else
  const bareIsland = !!topSight?.id.startsWith('island:') && !topSight.photo;
  const wall: WallTopic<SpreadTab>[] = [
    {
      k: 'stay',
      label: o.firstHand || o.visited ? 'Our stay' : 'Overview',
      big: o.firstHand ? (o.personalScoreLabel ? o.personalScoreLabel.replace(/ /g, '') : undefined) : undefined,
      sub: o.firstHand && s ? [five('Rooms', s.rooms), five('Food', s.food), five('Service', s.service)].filter(Boolean).join('\u00A0· ') : hotel.standout ? standoutLine(hotel.standout) : undefined,
      photo: pic(3),
    },
    {
      k: 'prices',
      label: 'Prices',
      big: least && guideMoney ? t('From {0}', { 0: `~${guideMoney(least.gbp)}` }) : priceFrom ? `${t('from')} ${priceFrom}` : undefined,
      sub: least && guideMoney ? `${t('Cheapest week')}: ${weekSpan(least.from, addDays(least.from, 6)).replace(/ /g, '\u00A0')}` : t('Check Live Prices'),
      photo: pic(1),
    },
    ...(climate
      ? [{ k: 'weather' as const, label: 'Weather', big: showTemp((climate.sea ?? climate.high)[thisMonth]), sub: t(climate.sea ? 'sea in {0}' : 'usual high in {0}', { 0: monthLong(thisMonth) }), photo: sunny && !less ? { source: { uri: sunny }, backup: heroPic.source } : pic(4) }]
      : []),
    {
      k: 'reviews',
      label: 'Reviews',
      big: guestSays ? `${guestSays.rating.toFixed(1)}${guestSays.scale === 10 ? '' : `/${guestSays.scale}`}` : undefined,
      sub: guestSays?.reviewCount ? t('from {0} guests', { 0: fmtNum(guestSays.reviewCount) }) : o.critic100 != null ? `${t('Critics')} ${Math.round(o.critic100)}%` : undefined,
      photo: pic(2),
    },
    { k: 'nearby', label: 'Nearby', big: topSight && !bareIsland ? topSight.name : t('Map and directions'), sub: topSight ? topSight.id.startsWith('island:') ? `${bareIsland ? topSight.name : t('Private island')}${Number.isFinite(topSight.km) ? ` · ${awayText(topSight.km)}` : ''}` : `${awayText(topSight.km)}${nextSight ? ` · ${nextSight.name}` : ''}` : undefined, photo: topSight?.photo ? { source: { uri: topSight.photo }, backup: heroPic.source } : tiles.length >= tilesNeeded ? pic(tilesNeeded) : (bareIsland && countryPic) || pic(5) },
  ];
  const topic = wall.find((x) => x.k === spreadTab);
  useEffect(() => {
    if (!topic || !focused) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSpreadTab(null);
      return true;
    });
    return () => sub.remove();
  }, [topic, focused]);
  const inside = Boolean(topic);
  const weatherYear = (h: number) => <View><HotelWeather hotel={hotel} c={secC} photo={heroPic} height={h} name={hotel.name.split(',')[0]} /></View>;
  useEffect(() => {
    onInside?.(inside ? () => setSpreadTab(null) : null);
  }, [inside, onInside]);
  // a phone's photo runs under the clock: white there, whatever the photo; dark again once the page's own cream is under it
  const [scrolled, setScrolled] = useState(false);
  const underClock = Platform.OS === 'ios' && !landscapeWall && !isSidePane && !tabletopSplit && (!topic || (!scrolled && topic.k !== 'weather' && topic.k !== 'reviews'));
  useScreenStatusBar(isDark || underClock ? 'light' : 'dark');
  useEffect(() => { setScrolled(false); }, [spreadTab, hotel.id]);
  const wallTop = isSidePane || tabletopSplit ? 0 : Platform.OS === 'ios' ? Math.max(insets.top, 18) + headerH : 4;
  const wallBottom = Math.max(insets.bottom - (Platform.OS === 'ios' ? 6 : 0), 14);
  const scorecardPage = (
    <ScrollView
      ref={scrollRef}
      scrollEventThrottle={32}
      onScroll={(e) => { atY.current = e.nativeEvent.contentOffset.y; const on = e.nativeEvent.contentOffset.y > 190; if (on !== scrolled) setScrolled(on); }}
      onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); setScrollH((x) => (Math.abs(x - h) < 2 ? x : h)); }}
      style={[styles.scroll, { backgroundColor: colors.sand }]}
      contentContainerStyle={[
        styles.content,
        { padding: landscapeWall ? 18 : 0, paddingBottom: 20 },
        { paddingTop: 0 },
        isSidePane && styles.contentSidePane,
      ]}
      showsVerticalScrollIndicator={false}
      // with the keyboard of AskHotel up, the first tap on Map, a tile or a chip only closed the keyboard
      // (QA 12 Dec: Map took 2-3 taps); now it does its job and the keyboard goes too
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <PhotoViewerModal photos={viewerPhotos} start={photoAt} name={hotel.name} onClose={() => setPhotoAt(null)} />

      {/* one subject of the page: its photo band, or its own picture */}
      {topic ? (
          <View style={landscapeWall ? { paddingLeft: railL, paddingRight: railR, paddingTop: wallTop } : { paddingTop: topic.k === 'weather' || topic.k === 'reviews' ? wallTop : 0 }}>
            {/* weather and reviews open with a picture of their own */}
            {topic.k === 'weather' || topic.k === 'reviews' ? null : <HotelWallBand topic={{ ...topic, photo: bandPic(topic.photo) }} height={Math.round(Math.min(300, landscapeWall ? winH * 0.36 : 210))} score={o.greatStayOdds} hotel={hotel} bleed={landscapeWall ? undefined : { top: wallTop, left: 18 + railL, right: 18 + railR }} />}
          </View>
      ) : null}

      {/* Detailed Tabs Section — 100% of StayOdds Data Preserved */}
      <View
        onLayout={(e) => setBodyY(e.nativeEvent.layout.y)}
        style={[
          styles.detailBody,
          duoSpread
            // an upright iPad or open phone: in line with the buttons along the bottom (its blocks touched the glass, 29 Dec 2026)
            ? { paddingLeft: railL + (landscapeWall ? 0 : 18), paddingRight: railR + (landscapeWall ? 0 : 18) }
            : { paddingLeft: 14 + railL, paddingRight: 14 + railR },
        ]}
      >

        <RankListModal
          listKey={rankList}
          me={hotel.id}
          onClose={() => setRankList(null)}
          onOpenHotel={(id) => router.push({ pathname: '/hotel/[id]', params: { id } })}
        />

          {spreadTab === 'stay' ? (
            <>
              {/* the entrance first (Oliver, 28 Dec 2026: "where is the entrance to the hotel?") */}
              {hasCoords ? <LookAroundCard hotel={hotel} c={secC} height={270} /> : null}
              <StayedHere hotelId={hotel.id} />
              {blocks}
              <AskHotel key={`${hotel.id}-ask`} hotel={hotel} photo={heroPic} isDark={isDark} />
              {duoSpread && film && !scored ? (
                <>
                  <View style={{ height: 12 }} />
                  <TwoColumns key={hotel.id} items={[{ key: 'film', node: film }, { key: 'ours', node: ourStayGroup }]} />
                </>
              ) : ourStayGroup}
              {glanceCard}
              {knowCard}
              {planGroup}
              {hotelShorts.length ? <ShortsShelf shorts={hotelShorts} ink={sc.ink} sub={sc.muted} card={sc.card} border={sc.border} posterW={170} /> : null}
            </>
          ) : spreadTab === 'prices' ? (
            <View onLayout={(e) => setPricesY(e.nativeEvent.layout.y)}>
              {fromWidget ? <PriceNowBox hotelId={hotel.id} when={when} onPress={() => scrollRef.current?.scrollTo({ y: Math.max(0, bodyY + pricesY + datesY - 8), animated: true })} /> : null}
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
              {/* clear of the fact above (Oliver, 28 Dec 2026: "on top of each other") */}
              <View style={{ marginTop: 14 }} onLayout={(e) => setDatesY(e.nativeEvent.layout.y)}>
                <TwoColumns
                one={!duoSpread}
                  key={hotel.id}
                  beside={duoSpread ? 'scout' : 'dates'}
                  again={`${barDates?.checkin}${barDates?.checkout}${barDates?.total ?? ''}${Boolean(priceChart)}`}
                  items={[
                    { key: 'when', node: whenCard },
                    // beside the dates there was only an empty column (Oliver, 30 Dec 2026)
                    { key: 'scout', node: duoSpread ? <View style={{ marginTop: -14 }}><AIInsightCard key={`${hotel.id}-scout`} hotel={hotel} c={secC} photo={heroPic} tall={whenH > 80 && !barDates ? whenH - (priceChart ? 44 : 0) : undefined} /></View> : null },
                    { key: 'dates', node: priceChart ? <View style={{ marginTop: -12 }}>{datesCard}</View> : null },
                    { key: 'perks', node: <View style={{ marginTop: -12 }}>{perksCard}</View> },
                  ]}
                />
                {duoSpread ? null : <AIInsightCard key={`${hotel.id}-scout`} hotel={hotel} c={secC} photo={heroPic} />}
              </View>
            </View>
          ) : spreadTab === 'weather' ? (
            weatherYear(Math.max(400, (scrollH || winH - 130) - wallTop - 50))
          ) : spreadTab === 'reviews' ? (
            <>
            {critics}
            {critics ? null : guestGroup}
            <View style={{ gap: 28 }}>
              {rankCard}
              {rivalsCard}
            </View>
            </>
          ) : (
            <>
            {hasCoords ? <NearbyPlaces hotel={hotel} above={topSight?.photo ? topSight.id : undefined} /> : null}
            </>
          )}
      </View>
    </ScrollView>
  );
  const scorecardScroll = topic ? (
    <View style={{ flex: 1, backgroundColor: sc.pageBg }}>
      {scorecardPage}
      <HotelWallStrip narrow={!duoSpread} topics={wall} value={topic.k} photo={heroPic} onPick={setSpreadTab} onWall={() => setSpreadTab(null)} padding={{ left: 18 + railL, right: 18 + railR, bottom: wallBottom }} />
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
        onPick={(k) => { setAskedWhy(false); setSpreadTab(k); }}
        onWhy={() => { setAskedWhy(true); setSpreadTab('reviews'); }}
        onPhotos={() => setPhotoAt(0)}
        onHold={() => void pinToWidget()}
        tall={!landscapeWall}
        paddingless={!isSidePane}
        noHero={tabletopSplit}
        tools={quickActionBar}
        corner={isSidePane && onFullScreen ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
          {onStartCompare ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Compare')}
              onPress={() => { lightImpact(); onStartCompare(); }}
              hitSlop={4}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: comparingActive ? '#E8501A' : 'rgba(18,15,13,0.55)', opacity: pressed ? 0.7 : 1 })}
            >
              <Ionicons name="swap-horizontal" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Full screen')}
            onPress={onFullScreen}
            hitSlop={8}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(18,15,13,0.55)', opacity: pressed ? 0.7 : 1 })}
          >
            <Ionicons name="expand-outline" size={20} color="#FFFFFF" />
          </Pressable>
          </View>
        ) : undefined}
      />
      <PhotoViewerModal photos={viewerPhotos} start={photoAt} name={hotel.name} onClose={() => setPhotoAt(null)} />
    </>
  );

  const modals = (
    <>
      <PostcardModal hotel={hotel} picture={postcard} onAgain={() => void drawAgain()} onClose={() => setPostcard(null)} />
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
        <View style={{ flex: 1, ...floatBox, marginTop: 4, marginLeft: pageEdges.left + FLOAT_GAP, marginRight: pageEdges.right + FLOAT_GAP, backgroundColor: videoUrl ? 'transparent' : bgc('#0D1114'), justifyContent: 'center' }}>
          {videoUrl ? (
            <View style={{ width: '100%' }}>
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

        {/* the hinge: nothing to tap across it */}
        <View style={{ height: 28 }} />

        {/* Bottom Half: Full StayOdds scorecard, ratings & controls */}
        <View style={{ flex: 1 }}>{scorecardScroll}</View>
        {modals}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: sc.pageBg }}>
      {scorecardScroll}
      {modals}
    </View>
  );
}

const lightStyles = StyleSheet.create({
  qaRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  qaTile: {
    flex: 1,
    minWidth: 0,
    height: 62,
    minHeight: 62,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  qaText: { fontSize: 13, fontWeight: '800' },
  detailBody: {
    gap: 14,
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
  },
  // the StayOdds breakdown sits on sand (the hero card stays white)
  scroll: { flex: 1, backgroundColor: Colors.sand },
  groupHead: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  contentSidePane: { paddingTop: 14 },

  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: 11, fontWeight: '800' },

  subtitle: { fontSize: 12.5, color: Colors.inkSecondary, marginTop: 3 },

  sectionCard: {
    backgroundColor: Colors.sandCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.sandBorder,
    padding: 15,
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
