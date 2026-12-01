import { useRailInsets } from '../lib/layout';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassSurface } from './GlassSurface';
import { getBestMonths } from '../lib/insights';
import { lightImpact } from '../lib/haptics';
import { InlineVideo } from './video/InlineVideo';
import { useAdaptiveLayout } from '../lib/layout';
import { useStayOdds } from '../lib/store';
import { Colors, Fonts, useThemeColors } from '../lib/theme';
import { matchTrip, nextSurprise, parseTripQuery, sortTripResults } from '../lib/tripQuery';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';
import { openExternalUrl } from '../lib/api';
import { BRAND } from '../lib/brand';
import { getLanguage, LANGUAGES, setLanguage, t, type Lang } from '../lib/i18n';

const guest = (h: Hotel) => h.verifiedGuest?.licensed?.normalized100 ?? 0;
const SHOW = 24;

const DISCOVERY_CHIPS: { label: string; query: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { label: '3 MICHELIN Keys', query: '3 MICHELIN Keys', icon: 'key-outline' },
  { label: 'Maldives Overwater', query: 'Maldives overwater villa', icon: 'water-outline' },
  { label: 'Best Value 5★', query: 'Best value luxury hotel', icon: 'pricetag-outline' },
  { label: 'Hidden Gems', query: 'Hidden Gems', icon: 'diamond-outline' },
  { label: 'Winter Sun', query: 'Winter sun in January', icon: 'sunny-outline' },
];

// Sharp on any screen: a wide photo for landscape (2560px) and a tall crop for portrait phones,
// foldables and iPads (1440 x 2560). Photos from Wikimedia Commons, credited on screen as their
// licences ask.
const SLIDES = [
  {
    wide: require('../assets/images/hero/maldives.jpg'),
    tall: require('../assets/images/hero/maldives-tall.jpg'),
    place: 'Maldives',
    credit: 'Photo: dronepicr, CC BY 2.0',
  },
  {
    wide: require('../assets/images/hero/bora-bora.jpg'),
    tall: require('../assets/images/hero/bora-bora-tall.jpg'),
    place: 'Bora Bora',
    credit: 'Photo: The TerraMar Project, CC BY 2.0',
  },
  {
    wide: require('../assets/images/hero/seychelles.jpg'),
    tall: require('../assets/images/hero/seychelles-tall.jpg'),
    place: 'Seychelles',
    credit: 'Photo: Norbert Nagel, CC BY-SA 4.0',
  },
  {
    wide: require('../assets/images/hero/bali.jpg'),
    tall: require('../assets/images/hero/bali-tall.jpg'),
    place: 'Bali',
    credit: 'Photo: Vyacheslav Argenberg, CC BY 4.0',
  },
];

/** Full-screen photos that slowly cross-fade, built into the app so they show instantly. */
const HERO_TOP_BLEED = 140;

function Slideshow({ captionInset, height }: { captionInset: { right: number; bottom: number }; height: number }) {
  const fades = useRef(SLIDES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0))).current;
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      setI((cur) => {
        const next = (cur + 1) % SLIDES.length;
        Animated.parallel([
          Animated.timing(fades[cur], { toValue: 0, duration: 1400, useNativeDriver: true }),
          Animated.timing(fades[next], { toValue: 1, duration: 1400, useNativeDriver: true }),
        ]).start();
        return next;
      });
    }, 5500);
    return () => clearInterval(t);
  }, [fades]);
  const { width } = useWindowDimensions();
  const tall = height > width * 1.05;
  const fullH = height + HERO_TOP_BLEED;
  // Bleed HERO_TOP_BLEED above y=0 so the hero photo always reaches the very top bezel
  // on iPhone Duo / iOS 27 (and during pull-down bounce) with zero gap.
  return (
    <View style={[styles.slides, { top: -HERO_TOP_BLEED, height: fullH }]} pointerEvents="none">
      {SLIDES.map((sl, k) => (
        <Animated.Image
          key={sl.place}
          source={tall ? sl.tall : sl.wide}
          resizeMode="cover"
          style={[styles.slideImg, { height: fullH, opacity: fades[k] }]}
        />
      ))}
      <View style={styles.heroShade} />
      <View style={[styles.placeBox, captionInset]}>
        <Text style={styles.place}>{SLIDES[i].place}</Text>
        <Text style={styles.credit}>{SLIDES[i].credit}</Text>
      </View>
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
    const g = guest(h);
    const best = getBestMonths(h);
    return (
      <Pressable
        key={h.id}
        style={[
          styles.card,
          { backgroundColor: colors.sandCard, borderColor: colors.sandBorder },
          twoCol && styles.cardHalf,
        ]}
        onPress={() => open(h)}
      >
        {h.thumbnail ? <Image source={{ uri: h.thumbnail }} style={styles.cardImg} /> : <View style={styles.cardImg} />}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={[styles.cardName, { color: colors.inkPrimary }]} numberOfLines={2}>
            {h.name}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.inkSecondary }]} numberOfLines={1}>
            {h.location}, {h.country}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.inkSecondary }]} numberOfLines={1}>
            Best: {best.shortLabel}
            {h.priceRange ? ` · from ${h.priceRange}` : ''}
          </Text>
          {h.visitedByUs ? <Text style={[styles.filmed, { color: colors.unchartedDark }]}>▶ {t('We stayed and filmed it')}</Text> : null}
        </View>
        <View style={styles.score}>
          <Text style={[styles.scoreNum, { color: colors.accent }]}>{g || '—'}</Text>
          <Text style={[styles.scoreLbl, { color: colors.inkMuted }]}>{t('guests')}</Text>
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
  const monthName = new Date().toLocaleString('en-GB', { month: 'long' });
  const monthPicks = useMemo(() => {
    const q = parseTripQuery(monthName);
    const filmedIds = new Set(filmedStays.map((h) => h.id));
    return sortTripResults(matchTrip(hotels, q), q, guest)
      .filter((h) => !filmedIds.has(h.id))
      .slice(0, 4);
  }, [hotels, monthName, filmedStays]);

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
        style={[styles.hero, { minHeight: heroHeight }]}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - heroH) > 1) setHeroH(h);
        }}
      >
        {/* Top floating header bar: secondary shortcuts on folded Android only (iOS & unfolded put them in the side rail) + Language pill */}
        <View
          style={[
            styles.topBarRow,
            { top: insets.top + 10, left: insets.left + 14, right: insets.right + 14 },
          ]}
          pointerEvents="box-none"
        >
          {process.env.EXPO_OS !== 'ios' && !isSplitScreen ? (
            <View style={styles.headerPillsLeft}>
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
              <Pressable
                onPress={() => {
                  lightImpact();
                  router.push(routes.watch() as never);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Watch')}
              >
                <GlassSurface
                  glassStyle="regular"
                  interactive
                  colorScheme="dark"
                  style={styles.headerPill}
                  fallbackStyle={styles.headerPillFallback}
                >
                  <Ionicons name="play-circle-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.headerPillText}>{t('Watch')}</Text>
                </GlassSurface>
              </Pressable>
              <Pressable
                onPress={() => {
                  lightImpact();
                  router.push(routes.deals() as never);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Deals')}
              >
                <GlassSurface
                  glassStyle="regular"
                  interactive
                  colorScheme="dark"
                  style={styles.headerPill}
                  fallbackStyle={styles.headerPillFallback}
                >
                  <Ionicons name="pricetag-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.headerPillText}>{t('Deals')}</Text>
                </GlassSurface>
              </Pressable>
              <Pressable
                onPress={() => {
                  lightImpact();
                  router.push(routes.holidays() as never);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Holidays')}
              >
                <GlassSurface
                  glassStyle="regular"
                  interactive
                  colorScheme="dark"
                  style={styles.headerPill}
                  fallbackStyle={styles.headerPillFallback}
                >
                  <Ionicons name="gift-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.headerPillText}>{t('Holidays')}</Text>
                </GlassSurface>
              </Pressable>
            </View>
          ) : (
            <View />
          )}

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

        <Slideshow height={Math.max(heroH, heroHeight)} captionInset={{ right: insets.right + 16, bottom: insets.bottom + 14 }} />
        <View
          style={[
            styles.heroInner,
            {
              paddingTop: insets.top + 52,
              paddingBottom: 24,
              paddingLeft: width >= 600 ? sideInset + 24 : insets.left + 16,
              paddingRight: width >= 600 ? sideInset + 24 : insets.right + 16,
              maxWidth: width >= 600 ? 640 + sideInset * 2 : undefined,
            },
          ]}
        >
          <View style={styles.brandRow}>
            <Image source={require('../assets/images/stayodds-logo.png')} style={styles.logo} />
            <Text style={styles.wordmark}>
              StayOdds<Text style={{ color: '#E8501A' }}>.</Text>
            </Text>
          </View>
          <Text style={styles.h1}>{t('Where to next?')}</Text>

          {/* 1. Smart "Where to go" search pill */}
          <View
            style={[
              styles.searchPill,
              isDark && { backgroundColor: 'rgba(26, 24, 22, 0.94)', borderColor: 'rgba(255,255,255,0.16)' },
            ]}
          >
            <Ionicons name="search" size={17} color={isDark ? '#A39A8E' : '#64748B'} style={{ marginLeft: 4 }} />
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => run(text)}
              placeholder={width < 430 ? t('Maldives in Jan…') : t('Sunny Caribbean in Jan, Tokyo…')}
              placeholderTextColor={isDark ? '#A39A8E' : '#94A3B8'}
              style={[styles.searchPillInput, isDark && { color: '#F5F2EC' }]}
              returnKeyType="go"
              accessibilityLabel="Describe your trip in plain English"
            />
            <Pressable
              style={[styles.searchPillAction, { backgroundColor: '#E8501A' }]}
              accessibilityRole="button"
              onPress={() => (text.trim() && text.trim() !== query ? run(text) : run(nextSurprise(query)))}
            >
              <Text style={styles.searchPillActionText}>
                {text.trim() && text.trim() !== query ? t('Go') : t('Surprise')}
              </Text>
            </Pressable>
          </View>

          {/* 2. Prominent Hero Trip Planner Button */}
          <Pressable
            onPress={() => {
              lightImpact();
              router.push(routes.trips() as never);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Open Trip Planner')}
            style={styles.heroTripBtn}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.heroTripTitle} numberOfLines={1}>
                {tripCollections.length
                  ? `${t('Trip Planner')} · ${tripCollections.length} ${tripCollections.length === 1 ? 'trip' : 'trips'}`
                  : t('Multi-Hotel Trip Planner')}
              </Text>
              <Text style={styles.heroTripSub} numberOfLines={1}>
                {t('Live nightly rates · Route map · Share card')}
              </Text>
            </View>
            <View style={styles.heroTripGoPill}>
              <Text style={styles.heroTripGoText}>{t('Plan →')}</Text>
            </View>
          </Pressable>

          {/* 3. Quick destination pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.discoveryRow}
          >
            {DISCOVERY_CHIPS.slice(0, 4).map((chip) => {
              const active = query.toLowerCase() === chip.query.toLowerCase();
              return (
                <Pressable
                  key={chip.label}
                  onPress={() => run(chip.query)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.discoveryChip,
                    active && styles.discoveryChipActive,
                  ]}
                >
                  <Text style={[styles.discoveryChipText, active && styles.discoveryChipTextActive]}>
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Quiet bottom-left scroll hint */}
        <Pressable
          onPress={() => {
            lightImpact();
            scrollRef.current?.scrollTo({ y: heroHeight - 24, animated: true });
          }}
          style={[styles.scrollHint, { left: insets.left + 16, bottom: insets.bottom + 14 }]}
          accessibilityRole="button"
          accessibilityLabel={t('Scroll for filmed stays and picks')}
        >
          <Ionicons name="chevron-down" size={14} color="rgba(255,255,255,0.88)" />
          <Text style={styles.scrollHintText}>{t('Filmed stays & picks')}</Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.bodyWrap,
          { backgroundColor: colors.sand },
        ]}
      >
      <View style={[styles.body, { paddingLeft: insets.left + horizontalPadding, paddingRight: insets.right + horizontalPadding }]}>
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
          /* Compact, high-contrast Trip Planner Feature Card right on the Home screen */
          <View
            style={[
              styles.tripFeatureCard,
              {
                backgroundColor: isDark ? '#221E1B' : '#FFFFFF',
                borderColor: isDark ? '#36302B' : '#DFCFC0',
              },
            ]}
          >
            <View style={styles.tripFeatureTop}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.eyebrow, { color: colors.accent }]}>{t('Trip Planner')}</Text>
                <Text style={[styles.tripFeatureTitle, { color: colors.inkPrimary }]}>
                  {t('Build a multi-hotel itinerary')}
                </Text>
                <Text style={[styles.tripFeatureSub, { color: colors.inkSecondary }]}>
                  {t('Live multi-night rates · Route map · Share card')}
                </Text>
              </View>
              <Pressable
                style={styles.tripFeatureBtn}
                onPress={() => {
                  lightImpact();
                  router.push(routes.trips() as never);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('Open Trip Planner')}
              >
                <Text style={styles.tripFeatureBtnText}>
                  {tripCollections.length ? `${t('Open')} (${tripCollections.length})` : t('Start →')}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {videos.length ? (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={[styles.eyebrow, { color: colors.accent }]}>{t('Watch our latest stay')}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Pressable
                  style={styles.subChipInline}
                  accessibilityRole="button"
                  accessibilityLabel="Subscribe on YouTube"
                  onPress={() => openExternalUrl(`${BRAND.youtubeChannelUrl}?sub_confirmation=1`)}
                >
                  <Ionicons name="logo-youtube" size={14} color="#FFFFFF" />
                  <Text style={styles.subChipInlineText}>{t('Subscribe')}</Text>
                </Pressable>
                <Pressable onPress={() => router.push(routes.watch() as never)} hitSlop={8}>
                  <Text style={[styles.clear, { color: colors.accentDark }]}>{t('All videos →')}</Text>
                </Pressable>
              </View>
            </View>
            <View style={twoCol ? styles.grid : undefined}>
              {videos.slice(0, twoCol ? 2 : 1).map((v) => (
                <View key={v.id} style={twoCol ? [styles.cardHalf, { gap: 6 }] : { gap: 6, maxWidth: 640 }}>
                  <InlineVideo url={v.url} thumbnail={v.thumbnail || v.fallbackThumbnail} badge="The Uncharted Itinerary" />
                  <Text style={[styles.cardName, { color: colors.inkPrimary }]} numberOfLines={2}>
                    {v.title}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {filmedStays.length ? (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={[styles.eyebrow, { color: colors.accent }]}>{t('Hotels we stayed at and filmed')}</Text>
              <Pressable onPress={() => router.push(routes.watch() as never)} hitSlop={8}>
                <Text style={[styles.clear, { color: colors.accentDark }]}>{t('All videos →')}</Text>
              </Pressable>
            </View>
            <View style={twoCol ? styles.grid : undefined}>{filmedStays.map((h) => renderCard(h, isTablet ? 3 : 2))}</View>
          </View>
        ) : null}

        {monthPicks.length ? (
          <View style={styles.section}>
            <Text style={[styles.eyebrow, { color: colors.accent }]}>{t('Best for {m}', { m: monthName })}</Text>
            <View style={twoCol ? styles.grid : undefined}>{monthPicks.map((h) => renderCard(h, isTablet ? 3 : 2))}</View>
          </View>
        ) : null}

        <Pressable
          style={[styles.deals, { backgroundColor: isDark ? '#1E1C1A' : Colors.navy, borderWidth: isDark ? 1 : 0, borderColor: colors.border }]}
          onPress={() => {
            lightImpact();
            router.push(routes.deals() as never);
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.dealsEyebrow}>{t('Book through us')}</Text>
            <Text style={styles.dealsTitle}>{t('Same price to you, and it keeps our reviews free.')}</Text>
            <Text style={styles.dealsBody}>
              Every "Check prices" button uses our partner links. Plus {deals.length ? `${deals.length} ` : ''}travel perks and codes we use
              ourselves: cards, eSIMs and gear.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </Pressable>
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
});
