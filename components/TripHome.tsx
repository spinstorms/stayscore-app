import { fmtNum, currentMonthName } from '../lib/format';
import { useRailInsets } from '../lib/layout';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ExpoImage } from 'expo-image';
import { Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassSurface } from './GlassSurface';
import { getBestMonths } from '../lib/insights';
import { lightImpact } from '../lib/haptics';
import { InlineVideo } from './video/InlineVideo';
import { useAdaptiveLayout } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { Colors, Fonts, useThemeColors } from '../lib/theme';
import { matchTrip, nextSurprise, parseTripQuery, sortTripResults } from '../lib/tripQuery';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';
import { openExternalUrl } from '../lib/api';
import { BRAND } from '../lib/brand';
import { getLanguage, LANGUAGES, setLanguage, t, type Lang } from '../lib/i18n';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';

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

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      Animated.timing(fade, { toValue: 0.35, duration: 280, useNativeDriver: true }).start(() => {
        setIdx((cur) => (cur + 1) % slides.length);
        Animated.timing(fade, { toValue: 1, duration: 480, useNativeDriver: true }).start();
      });
    }, 5200);
    return () => clearInterval(timer);
  }, [slides.length, fade]);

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
  const { colors, isDark } = useThemeColors();
  const [langOpen, setLangOpen] = useState(false);
  const { hotels, deals, videos, tripCollections } = useStayOdds();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  const params = useLocalSearchParams<{ q?: string }>();
  const initial = typeof params.q === 'string' ? params.q : '';
  const [text, setText] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [limit, setLimit] = useState(SHOW);
  const [homeFeedTab, setHomeFeedTab] = useState<'top' | 'filmed'>('top');

  const parsed = useMemo(() => parseTripQuery(query), [query]);
  const results = useMemo(
    () => (query ? sortTripResults(matchTrip(hotels, parsed), parsed, guest) : []),
    [hotels, parsed, query]
  );

  const ready = hotels.length > 0;
  const { height, width } = useWindowDimensions();
  const twoCol = isSplitScreen || width >= 620;
  const isTablet = isSplitScreen && Math.min(width, height) >= 700;
  const safe = useSafeAreaInsets();
  const rail = useRailInsets();
  const insets = { ...safe, left: rail.left, right: rail.right };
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
    if (qText.trim()) setTimeout(() => scrollRef.current?.scrollTo({ y: heroHeight - 40, animated: true }), 120);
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
      <Pressable
        key={h.id}
        style={[
          styles.card,
          {
            backgroundColor: isDark ? '#251F1B' : '#FFEFE4',
            borderColor: isDark ? '#3E322A' : '#F2D7C3',
            borderRadius: 20,
            padding: 12,
          },
          twoCol && styles.cardHalf,
        ]}
        onPress={() => open(h)}
      >
        {h.thumbnail ? (
          <ExpoImage source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={[styles.cardImg, { borderRadius: 14 }]} contentFit="cover" cachePolicy="memory-disk" />
        ) : (
          <View style={[styles.cardImg, { borderRadius: 14 }]} />
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[styles.cardName, { color: colors.inkPrimary }]} numberOfLines={2}>
            {h.name}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.inkSecondary }]} numberOfLines={1}>
            {h.location}, {h.country}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
            <View style={{ backgroundColor: isDark ? '#332A24' : '#FFFFFF', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: colors.inkSecondary }}>☀ {best.shortLabel}</Text>
            </View>
            {gapDelta != null ? (
              <View
                style={{
                  backgroundColor: Math.abs(gapDelta) <= 3 ? (isDark ? '#332A24' : '#FFFFFF') : gapDelta < 0 ? '#DCFCE7' : '#FEF3C7',
                  borderRadius: 999,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    fontSize: 10.5,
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
              backgroundColor: isDark ? '#332A24' : '#FFFFFF',
              borderRadius: 14,
              paddingHorizontal: 10,
              paddingVertical: 8,
              minWidth: 56,
            },
          ]}
        >
          <Text style={[styles.scoreNum, { color: '#E8501A', fontWeight: '900' }]}>{odds ? `${odds}%` : '—'}</Text>
          <Text style={[styles.scoreLbl, { color: '#C2410C', fontWeight: '800', fontSize: 9 }]}>ODDS</Text>
        </View>
      </Pressable>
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

  const topRatedHotels = useMemo(() => {
    return hotels
      .filter((h) => Boolean(h.thumbnail && /^https?:\/\//i.test(h.thumbnail)))
      .map((h) => ({ hotel: h, odds: computeStayOdds(h).greatStayOdds ?? 0, rev: h.verifiedGuest?.licensed?.reviewCount ?? 0 }))
      .filter((x) => x.odds >= 93)
      .sort((a, b) => b.odds - a.odds || b.rev - a.rev)
      .slice(0, 8);
  }, [hotels]);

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

  const bannerHeight = Math.max(twoCol ? 236 : 214, insets.top + (twoCol ? 180 : 164));

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.screen, { backgroundColor: colors.sand }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      automaticallyAdjustsScrollIndicatorInsets={false}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h > 0 && Math.abs(h - viewH) > 1) setViewH(h);
      }}
    >
      <Modal
        visible={langOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setLangOpen(false)}
      >
        <View style={styles.sheetWrap}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setLangOpen(false)} accessibilityLabel={t('Close')} />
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
      {focused ? <StatusBar style="light" /> : null}
      <View
        style={[styles.hero, { minHeight: bannerHeight, height: bannerHeight }]}
      >
        {/* Top floating header bar: StayOdds wordmark + secondary shortcuts on folded Android + Language pill */}
        <View
          style={[
            styles.topBarRow,
            { top: insets.top + 10, left: insets.left + 16, right: insets.right + 16 },
          ]}
          pointerEvents="box-none"
        >
          <View style={styles.bannerBrandRow}>
            <Image source={require('../assets/images/stayodds-logo.png')} style={styles.bannerLogo} />
            <Text style={styles.bannerWordmark}>
              StayOdds<Text style={{ color: '#E8501A' }}>.</Text>
            </Text>
          </View>

          <View style={styles.headerPillsLeft}>
            <Pressable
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
            </Pressable>

            {process.env.EXPO_OS !== 'ios' && !isSplitScreen ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  router.push(routes.insights() as never);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Insights')}
              >
                <GlassSurface
                  glassStyle="regular"
                  interactive
                  colorScheme="dark"
                  style={styles.headerPill}
                  fallbackStyle={styles.headerPillFallback}
                >
                  <Ionicons name="stats-chart-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.headerPillText}>{t('Insights')}</Text>
                </GlassSurface>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                lightImpact();
                setLangOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('Language')}
            >
              <GlassSurface
                glassStyle="regular"
                interactive
                colorScheme="dark"
                style={styles.headerPill}
                fallbackStyle={styles.headerPillFallback}
              >
                <Ionicons name="globe-outline" size={15} color="#FFFFFF" />
                <Text style={styles.headerPillText}>{getLanguage().split('-')[0].toUpperCase()}</Text>
              </GlassSurface>
            </Pressable>
          </View>
        </View>

        <RotatingTopBanner
          slides={bannerSlides}
          height={bannerHeight}
          captionInset={{
            left: insets.left + 16,
            right: insets.right + 16,
            bottom: 34,
          }}
          onPressSlide={(sl) => {
            if (sl.kind === 'hotel') {
              open(sl.hotel);
            } else {
              run(sl.query);
            }
          }}
        />
      </View>

      {/* Option A: ShareCard Bento Warm-Sand Sheet rising cleanly over the bottom edge of the rotating banner */}
      <View
        style={[
          styles.bodyWrap,
          styles.bentoSheet,
          { backgroundColor: colors.sand },
        ]}
      >
      <View style={[styles.body, { paddingLeft: insets.left + horizontalPadding, paddingRight: insets.right + horizontalPadding, paddingTop: 18 }]}>
        {/* 1. Smart "Where to go" Search Pill */}
        <View
          style={[
            styles.bentoSearchPill,
            {
              backgroundColor: isDark ? '#221E1B' : '#FFFFFF',
              borderColor: isDark ? '#383029' : '#E6D6C5',
            },
          ]}
        >
          <Ionicons name="search" size={18} color={isDark ? '#A39A8E' : '#8A7D70'} style={{ marginLeft: 4 }} />
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => run(text)}
            placeholder={width < 430 ? t('Maldives in Jan, Bulgari, 3 Keys…') : t('Maldives in Jan, Bulgari, 3 MICHELIN Keys…')}
            placeholderTextColor={isDark ? '#9A9084' : '#7D7166'}
            style={[styles.searchPillInput, { color: colors.inkPrimary }]}
            returnKeyType="go"
            accessibilityLabel="Describe your trip in plain English"
          />
          <Pressable
            style={[styles.searchPillAction, { backgroundColor: '#E8501A' }]}
            accessibilityRole="button"
            onPress={() => (text.trim() && text.trim() !== query ? run(text) : run(nextSurprise(query)))}
          >
            <Text style={styles.searchPillActionText}>
              {text.trim() && text.trim() !== query ? t('Ask') : t('Surprise')}
            </Text>
          </Pressable>
        </View>

        {/* 2. Option A 2-Tile Hero Bento: Trip Planner (Left) + 3D Globe & Compare VS (Right) */}
        <View style={styles.bentoRow}>
          <Pressable
            onPress={() => {
              lightImpact();
              router.push(routes.trips() as never);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Open Trip Planner')}
            style={[
              styles.bentoTripTile,
              {
                backgroundColor: isDark ? '#2A211B' : '#FFEFE4',
                borderColor: isDark ? '#4B3527' : '#F2D7C3',
              },
            ]}
          >
            <View style={styles.bentoTripTop}>
              <Text style={[styles.bentoKicker, { color: isDark ? '#FF8B5E' : '#C2410C' }]}>
                {t('TRIP PLANNER')}
              </Text>
              <View style={[styles.bentoBadge, { backgroundColor: isDark ? '#3A2E26' : '#FFFFFF' }]}>
                <Text style={[styles.bentoBadgeText, { color: colors.inkPrimary }]}>
                  {activeTripPreview
                    ? `${activeTripPreview.count} ${activeTripPreview.count === 1 ? 'stop' : 'stops'}`
                    : t('New')}
                </Text>
              </View>
            </View>
            <View style={{ gap: 2 }}>
              <Text style={[styles.bentoTripTitle, { color: colors.inkPrimary }]} numberOfLines={2}>
                {activeTripPreview ? activeTripPreview.name : t('Multi-Hotel Trip Planner')}
              </Text>
              <Text style={[styles.bentoTripSub, { color: colors.inkSecondary }]} numberOfLines={1}>
                {activeTripPreview
                  ? `${activeTripPreview.avgOdds != null ? `${activeTripPreview.avgOdds}% avg · ` : ''}${t('Live rates & map')}`
                  : t('Live rates · Route map · Share card')}
              </Text>
            </View>
            <Text style={styles.bentoActionLink}>
              {activeTripPreview ? `${t('Open route')} →` : `${t('Plan trip')} →`}
            </Text>
          </Pressable>

          <View style={styles.bentoRightCol}>
            <Pressable
              onPress={() => {
                lightImpact();
                router.push(routes.map() as never);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('Open 3D Globe Map')}
              style={[
                styles.bentoMapTile,
                {
                  backgroundColor: isDark ? '#1A2B36' : '#D5E9F4',
                  borderColor: isDark ? '#2D4759' : '#BBD8E8',
                },
              ]}
            >
              <View style={styles.bentoMapDot} />
              <View>
                <Text style={[styles.bentoMiniTitle, { color: isDark ? '#F5F2EC' : '#1B1A17' }]}>
                  {t('3D Globe')}
                </Text>
                <Text style={[styles.bentoMiniSub, { color: isDark ? '#B7D4E6' : '#3B5568' }]}>
                  {hotels.length ? `${fmtNum(hotels.length)} stays` : '3,967 stays'}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => {
                lightImpact();
                router.push('/compare' as never);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('Compare Hotels')}
              style={styles.bentoCompareTile}
            >
              <Text style={styles.bentoCompareText}>{t('Compare VS')}</Text>
              <Text style={styles.bentoCompareArrow}>→</Text>
            </Pressable>
          </View>
        </View>

        {/* 3. Quick Discovery Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.discoveryRow}
        >
          {DISCOVERY_CHIPS.map((chip) => {
            const active = query.toLowerCase() === chip.query.toLowerCase();
            return (
              <Pressable
                key={chip.label}
                onPress={() => run(chip.query)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.bentoFilterPill,
                  {
                    backgroundColor: active
                      ? '#1B1A17'
                      : isDark
                        ? '#221E1B'
                        : '#FFFFFF',
                    borderColor: active
                      ? '#1B1A17'
                      : isDark
                        ? '#383029'
                        : '#E6D6C5',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bentoFilterText,
                    { color: active ? '#FFFFFF' : colors.inkPrimary },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {query ? (
          <View style={styles.section}>
            <View style={styles.understood}>
              <Text style={[styles.understoodLabel, { color: colors.inkSecondary }]}>{t('We understood:')}</Text>
              {parsed.chips.map((c) => (
                <Text
                  key={c}
                  style={[
                    styles.chip,
                    { color: colors.inkPrimary, backgroundColor: isDark ? '#332219' : '#FFE8DD' },
                  ]}
                >
                  {c}
                </Text>
              ))}
              <Pressable onPress={() => run('')} hitSlop={8}>
                <Text style={[styles.clear, { color: colors.accentDark }]}>{t('Clear')}</Text>
              </Pressable>
            </View>
            {!ready ? (
              <Text style={[styles.sub, { color: colors.inkSecondary }]}>{t('Getting the latest hotels…')}</Text>
            ) : results.length ? (
              <>
                <Text style={[styles.h2, { color: colors.inkPrimary }]}>
                  {results.length} hotel{results.length === 1 ? '' : 's'} match, best first
                </Text>
                <View style={twoCol ? styles.grid : undefined}>
                  {results.slice(0, limit).map((h) => renderCard(h))}
                </View>
                {results.length > limit ? (
                  <Pressable
                    style={[styles.more, { borderColor: colors.sandBorder }]}
                    onPress={() => setLimit(limit + SHOW)}
                  >
                    <Text style={[styles.moreText, { color: colors.inkPrimary }]}>Show more ({results.length - limit})</Text>
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Text style={[styles.sub, { color: colors.inkSecondary }]}>
                {t('No hotels match all of that. Try fewer details, e.g. just the place and month.')}
              </Text>
            )}
          </View>
        ) : (
          <>
            {/* 1. Killer Feature: 3D Trip Planner Spotlight */}
            {(() => {
              const spotlightTrip = tripCollections[0];
              const stopCount = spotlightTrip?.hotelIds?.length ?? 0;
              return (
                <Pressable
                  onPress={() => {
                    lightImpact();
                    router.push(routes.trips() as never);
                  }}
                  style={{
                    backgroundColor: '#1D1916',
                    borderRadius: 24,
                    padding: 18,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                    shadowColor: '#1B1A17',
                    shadowOpacity: 0.16,
                    shadowRadius: 16,
                    shadowOffset: { width: 0, height: 8 },
                    elevation: 6,
                  }}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="globe-outline" size={13} color="#FF8C5A" />
                      <Text style={{ fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, color: '#FF8C5A', textTransform: 'uppercase' }}>
                        {t('3D TRIP PLANNER')}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.3 }} numberOfLines={1}>
                      {spotlightTrip ? spotlightTrip.name : t('Multi-Hotel Trip Planner')}
                    </Text>
                    <Text style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.78)', lineHeight: 17 }} numberOfLines={2}>
                      {stopCount > 0
                        ? `${stopCount} ${stopCount === 1 ? 'stop' : 'stops'} · ${t('Live rates · Route map · Share card')}`
                        : t('Build & explore your multi-hotel route on our 3D globe.')}
                    </Text>
                  </View>
                  <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>{t('Plan trip')}</Text>
                    <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
                  </View>
                </Pressable>
              );
            })()}

            {/* 2. Single Tabbed Featured Stays Carousel (Top Rated | Filmed by Us) */}
            {(topRatedHotels.length > 0 || filmedStays.length > 0) ? (
              <View style={styles.section}>
                <View style={styles.rowBetween}>
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: isDark ? '#251F1B' : '#EFE6DA',
                      borderColor: isDark ? '#3E322A' : '#E2D3C3',
                      borderWidth: 1,
                      borderRadius: 999,
                      padding: 3,
                    }}
                  >
                    <Pressable
                      onPress={() => {
                        lightImpact();
                        setHomeFeedTab('top');
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: homeFeedTab === 'top' ? '#1D1916' : 'transparent',
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: homeFeedTab === 'top' ? '#FFFFFF' : colors.inkSecondary }}>
                        {t('Top Rated')}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        lightImpact();
                        setHomeFeedTab('filmed');
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: homeFeedTab === 'filmed' ? '#1D1916' : 'transparent',
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: homeFeedTab === 'filmed' ? '#FFFFFF' : colors.inkSecondary }}>
                        {t('Filmed by Us')}
                      </Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => {
                      lightImpact();
                      router.push((homeFeedTab === 'filmed' ? routes.watch() : '/explore') as never);
                    }}
                    hitSlop={8}
                  >
                    <Text style={[styles.seeAll, { color: colors.accent }]}>
                      {homeFeedTab === 'filmed' ? t('All videos →') : `${t('See all')} →`}
                    </Text>
                  </Pressable>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 2, paddingRight: 8 }}>
                  {(homeFeedTab === 'top' ? topRatedHotels.slice(0, 6).map((x) => x.hotel) : filmedStays.slice(0, 6)).map((h) => {
                    const odds = computeStayOdds(h).greatStayOdds;
                    return (
                      <Pressable
                        key={h.id}
                        onPress={() => open(h)}
                        style={{
                          width: 210,
                          height: 148,
                          borderRadius: 18,
                          overflow: 'hidden',
                          backgroundColor: '#1D1916',
                          justifyContent: 'space-between',
                          padding: 10,
                        }}
                      >
                        <ExpoImage source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.34)' }]} />
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 }}>
                          <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' }}>{odds}%</Text>
                          </View>
                          {homeFeedTab === 'filmed' ? (
                            <View style={{ backgroundColor: 'rgba(20,18,16,0.72)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                              <Ionicons name="videocam" size={10} color="#FF8C5A" />
                              <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>{t('Filmed')}</Text>
                            </View>
                          ) : null}
                        </View>
                        <View style={{ zIndex: 2, backgroundColor: 'rgba(20,18,16,0.68)', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6 }}>
                          <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>
                            {h.name}
                          </Text>
                          <Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '600', marginTop: 1 }} numberOfLines={1}>
                            {h.country}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* 3. YouTube Hero Spotlight */}
            {videos.length ? (
              <View
                style={{
                  backgroundColor: '#1D1916',
                  borderRadius: 24,
                  padding: 16,
                  gap: 12,
                  shadowColor: '#1B1A17',
                  shadowOpacity: 0.16,
                  shadowRadius: 16,
                  shadowOffset: { width: 0, height: 8 },
                  elevation: 6,
                }}
              >
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, color: '#FF8C5A', textTransform: 'uppercase' }}>
                      {t('THE UNCHARTED ITINERARY')}
                    </Text>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: '#FFFFFF', marginTop: 2 }}>
                      {t('Watch our latest stays')}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Pressable
                      style={styles.subChipInline}
                      accessibilityRole="button"
                      accessibilityLabel="Subscribe on YouTube"
                      onPress={() => openExternalUrl(`${BRAND.youtubeChannelUrl}?sub_confirmation=1`)}
                    >
                      <Ionicons name="logo-youtube" size={14} color="#FFFFFF" />
                      <Text style={styles.subChipInlineText}>{t('Subscribe')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(routes.watch() as never)}
                      hitSlop={8}
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.12)',
                        borderRadius: 999,
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{t('All videos →')}</Text>
                    </Pressable>
                  </View>
                </View>
                <View style={twoCol ? styles.grid : { gap: 12 }}>
                  {videos.slice(0, twoCol ? 2 : 1).map((v) => (
                    <View key={v.id} style={twoCol ? [styles.cardHalf, { gap: 7 }] : { gap: 7, maxWidth: 640 }}>
                      <InlineVideo url={v.url} thumbnail={v.thumbnail || v.fallbackThumbnail} badge="The Uncharted Itinerary" style={{ borderRadius: 16 }} />
                      <Text style={[styles.cardName, { color: '#FFFFFF', fontSize: 14.5 }]} numberOfLines={2}>
                        {v.title}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* 4. Clean 2-Tile Explore Strip (Luxury Brands + Guest Insights) */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => {
                  lightImpact();
                  router.push('/brands' as never);
                }}
                style={{
                  flex: 1,
                  backgroundColor: isDark ? '#251F1B' : '#FFFFFF',
                  borderColor: isDark ? '#3E322A' : '#E5D6C6',
                  borderWidth: 1,
                  borderRadius: 20,
                  padding: 14,
                  gap: 4,
                }}
              >
                <Ionicons name="ribbon-outline" size={20} color="#E8501A" />
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.inkPrimary }}>{t('Luxury Brands')}</Text>
                <Text style={{ fontSize: 12, color: colors.inkSecondary }} numberOfLines={1}>
                  {t('Compare brands & logos →')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  lightImpact();
                  router.push(routes.insights() as never);
                }}
                style={{
                  flex: 1,
                  backgroundColor: isDark ? '#251F1B' : '#FFFFFF',
                  borderColor: isDark ? '#3E322A' : '#E5D6C6',
                  borderWidth: 1,
                  borderRadius: 20,
                  padding: 14,
                  gap: 4,
                }}
              >
                <Ionicons name="bar-chart-outline" size={20} color="#E8501A" />
                <Text style={{ fontSize: 15, fontWeight: '800', color: colors.inkPrimary }}>{t('Guest Insights')}</Text>
                <Text style={{ fontSize: 12, color: colors.inkSecondary }} numberOfLines={1}>
                  {t('Data, value & rankings →')}
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
      </View>
    </ScrollView>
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
  credit: { color: 'rgba(255,255,255,0.7)', fontSize: 9.5, marginTop: 2 },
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
  cardHalf: { width: '48.5%', marginBottom: 0 },
  cardThird: { flexBasis: 220, flexGrow: 1 },
  cardImg: { width: 76, height: 76, borderRadius: 10, backgroundColor: '#2A2724' },
  cardName: { fontSize: 15.5, fontFamily: Fonts.serifBold, fontWeight: '700', color: Colors.inkPrimary },
  cardMeta: { fontSize: 12.5, fontFamily: Fonts.sans, color: Colors.inkSecondary },
  filmed: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700', color: '#C2410C' },
  score: { alignItems: 'center', minWidth: 48 },
  scoreNum: { fontSize: 20, fontFamily: Fonts.sansExtra, fontWeight: '800', color: Colors.accent },
  scoreLbl: { fontSize: 10.5, fontFamily: Fonts.sansSemi, color: Colors.inkMuted },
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
    fontSize: 10,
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
    fontSize: 10.5,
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
