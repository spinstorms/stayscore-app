import { LaptopPhoto, LaptopTop } from '../../../components/LaptopTop';
import { useLaptop } from '../../../lib/laptop';
import { fmtNum } from '../../../lib/format';
import { SmoothShade } from '@/components/SmoothShade';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import { shareImageFile } from '../../../lib/shareImage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from '../../../components/SafeImage';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Modal } from '../../../components/SheetModal';
import { PressableBounce } from '../../../components/Motion';
import { Text, TextInput } from '../../../lib/TText';
import ViewShot from 'react-native-view-shot';
import { openExternalUrl } from '../../../lib/api';
import { useAdaptiveLayout } from '../../../lib/layout';
import { ordinal } from '../../../lib/ranks';
import { awardHref, awardText, INSIGHTS_PAGE_URL, loadSiteInsights, SITE_URL, TIER_ORDER, type RangeStat, type SiteInsights } from '../../../lib/siteInsights';
import { resolveBrandLogoSource, resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { getBrandCategories } from '../../../lib/insights';
import { useStayOdds } from '../../../lib/store';
import { t } from '../../../lib/i18n';
import { RankListModal, rankListFor, rankSlug } from '../../../components/RankListModal';
import { BrandPlate } from '../../../components/BrandPlate';
import { Colors, useThemeColors } from '../../../lib/theme';
import { lazyTab } from '../../../components/LazyTab';
import { SimpleInsights, withSimple } from '../../../components/SimplePages';
import { FullTop, LineRow } from '../../../components/FullPage';
import { withRailShortcuts } from '../../../components/RailShortcuts';
import { useSheetTop } from '../../../lib/useSheetTop';
import { dkTone } from '../../../lib/appearance';
import { YearPrices, YearWeather } from '../../../components/YearInsights';
import { monthLong, useGuideMoney } from '../../../lib/priceYear';
import { lightImpact } from '../../../lib/haptics';

const n = (x: number) => fmtNum(x);
// Same links as the Share / Copy link buttons on stayodds.com/insights/: each insight opens at its own place.
const ANCHORS: Record<string, string> = {
  'Guests versus awards': 'h1a', 'Hotel brands': 'brands-chart', 'Critics versus guests': 'h4a', Awards: 'h5a',
  'Price and value': 'price-chart', Destinations: 'destinations-chart', "Guests' favourites": 'favourites',
  'Next-door rivals': 'next-door', 'Our stays vs guests': 'our-stays', 'The critics': 'telegraph', Dining: 'dining',
  'Is the water free?': 'water', 'Best value': 'value',
  'Cheapest months': 'cheapest-months', 'New Year': 'new-year', Weekends: 'weekends',
  'Where to go each month': 'where-to-go', 'Warm all year': 'warm-all-year', 'Wettest months': 'wettest',
  'Any place, all year': 'look-up', Swimming: 'swimming', 'Warmest sea': 'warmest-sea', 'Snowiest places': 'snowiest', 'White Christmas': 'white-christmas',
  'Rain and prices': 'rain-and-prices', 'Swap the rain': 'swap-the-rain', 'Cool summers': 'cool-summers', 'Hottest months': 'hottest', 'Hot and cold': 'hot-and-cold',
  Humidity: 'humidity', 'Dry heat': 'dry-heat', 'Blue skies': 'blue-skies', 'Cool nights': 'cool-nights', Daylight: 'daylight',
};
/** the picture beside each question, when it is one closed line */
const ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  'Guests versus awards': 'ribbon-outline', 'Hotel brands': 'business-outline', 'Critics versus guests': 'newspaper-outline', Awards: 'trophy-outline',
  'Price and value': 'happy-outline', 'Price and quality': 'scale-outline', Destinations: 'location-outline', "Guests' favourites": 'heart-outline',
  'Next-door rivals': 'swap-horizontal-outline', 'Our stays vs guests': 'videocam-outline', 'The critics': 'reader-outline', Dining: 'restaurant-outline',
  'Is the water free?': 'water-outline', 'Best value': 'pricetag-outline', 'For hotels': 'mail-outline',
  'Cheapest months': 'calendar-outline', 'New Year': 'sparkles-outline', Weekends: 'calendar-clear-outline',
  'Where to go each month': 'airplane-outline', 'Warm all year': 'sunny-outline', 'Wettest months': 'umbrella-outline',
  'Any place, all year': 'search-outline', Swimming: 'water-outline', 'Warmest sea': 'thermometer-outline', 'Snowiest places': 'snow-outline', 'White Christmas': 'gift-outline',
  'Rain and prices': 'cash-outline', 'Swap the rain': 'swap-horizontal-outline', 'Cool summers': 'leaf-outline', 'Hottest months': 'flame-outline', 'Hot and cold': 'thermometer-outline',
  Humidity: 'water-outline', 'Dry heat': 'sunny-outline', 'Blue skies': 'partly-sunny-outline', 'Cool nights': 'moon-outline', Daylight: 'time-outline',
  'Hotel group': 'business-outline', Brand: 'business-outline', 'Every hotel': 'list-outline', 'Local rivals': 'navigate-outline',
};
/** lines that are open from the start: the ones a link or a chosen brand asked for */
const OpenContext = React.createContext<readonly string[] | 'all'>([]);
type Face = { photo?: React.ComponentProps<typeof Image>['source']; brand?: string | null };
const FaceContext = React.createContext<(id: string) => Face>(() => ({}));

let INSIGHTS_UPDATED = '';
const fmt = (x: number) => String(Number(x.toFixed(1)));

/** Same sections, order and wording as stayodds.com/insights/. */
/** Two panels side by side on unfolded Android foldables (~577dp+ after 96dp rail), unfolded Duo & iPad. */
const TWO_COL_MIN = 540;
const InsightsColWidthContext = React.createContext<number | null>(null);
const InsightsDarkContext = React.createContext<boolean>(false);

function useInsightsStyles() {
  const isDark = React.useContext(InsightsDarkContext);
  return { styles: isDark ? DARK_STYLES : LIGHT_STYLES, isDark };
}

type Tab = 'guests' | 'prices' | 'weather';
/** what each tab says at the top; the same words as stayodds.com/insights/ */
const HEADS: Record<Tab, [string, string]> = {
  guests: ['The hotels guests rate highest', ''],
  prices: ['When luxury hotels cost less', 'A year of hotel prices: the cheapest month in each place, what New Year costs, and the best rated hotels for the money.'],
  weather: ['Where the weather is good each month', 'Heat, rain, sea, snow, humidity, blue skies and daylight, next to what hotels cost that month.'],
};

const TABS = [{ k: 'guests', n: 'Guest scores' }, { k: 'prices', n: 'Prices' }, { k: 'weather', n: 'Weather' }] as const;

function FullInsights() {
  const router = useRouter();
  const { hotels } = useStayOdds();
  const { isSplitScreen, horizontalPadding, width: winWidth } = useAdaptiveLayout();
  const { isDark } = useThemeColors();
  const styles = isDark ? DARK_STYLES : LIGHT_STYLES;
  const [contentW, setContentW] = useState(0);
  const [d, setD] = useState<SiteInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // brand and hotel-group tabs, the same as stayodds.com/insights/ (#brand=<key>)
  const params = useLocalSearchParams<{ brand?: string; tab?: string; topic?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'prices' || params.tab === 'weather' ? params.tab : 'guests');
  const money = useGuideMoney();
  const [brand, setBrand] = useState(typeof params.brand === 'string' && params.brand ? params.brand : 'all');
  useEffect(() => {
    if (typeof params.brand === 'string' && params.brand) {
      setBrand(params.brand);
      setTab('guests');
    }
  }, [params.brand]);
  useEffect(() => {
    if (params.tab === 'prices' || params.tab === 'weather') setTab(params.tab);
  }, [params.tab]);
  const [fav, setFav] = useState(false); // the guests' favourites, opened by the big photo
  const [rankList, setRankList] = useState<{ key: string; me: string } | null>(null);
  const [noBrands, setNoBrands] = useState(false);
  const [bIndex, setBIndex] = useState<BrandIndex | null>(null);
  useEffect(() => {
    fetch(`${INSIGHTS_PAGE_URL}brands/index.json?v=${Date.now()}`).then((r) => r.json()).then(setBIndex).catch(() => setNoBrands(true));
  }, []);

  useEffect(() => {
    loadSiteInsights().then((x) => {
      INSIGHTS_UPDATED = x?.updated || '';
      setD(x);
      setLoading(false);
    });
  }, []);
  const refresh = useCallback(() => {
    setRefreshing(true);
    loadSiteInsights({ force: true }).then((x) => {
      if (x) setD(x);
      setRefreshing(false);
    });
  }, []);

  const known = useMemo(() => new Set(hotels.map((h) => h.id)), [hotels]);
  const open = (id: string) =>
    known.has(id)
      ? router.push({ pathname: '/hotel/[id]', params: { id } })
      : openExternalUrl(`${SITE_URL}/stayodds/${encodeURIComponent(id)}/`);
  const Link = ({ id, name }: { id: string; name: string }) => (
    <Text style={styles.link} onPress={() => open(id)}>
      {name}
    </Text>
  );
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const idByName = useMemo(() => new Map(hotels.map((h) => [h.name.toLowerCase(), h.id] as const)), [hotels]);
  // the hotel's photo: bundled with the app when we have it, else the site's copy (no extra bandwidth either way)
  // a search field near the bottom of the screen moves up when it is tapped, so the keyboard never hides it
  const pageRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pageY = useRef(0);
  const lap = useLaptop({ off: !d });
  const reveal = (v: React.ComponentRef<typeof View> | null) =>
    v?.measureInWindow((_x, y) => {
      if (Number.isFinite(y)) pageRef.current?.scrollTo({ y: Math.max(0, pageY.current + y - 150), animated: true });
    });

  // each brand's face: its best rated hotel with a photo
  const brandFace = useCallback((name: string, best?: string) => {
    const want = name.toLowerCase().replace(' (all brands)', '').trim();
    const known = best ? hotels.find((h) => h.name.toLowerCase() === best.toLowerCase() && h.thumbnail) : undefined;
    if (known) return known;
    let top: (typeof hotels)[number] | undefined;
    for (const h of hotels) {
      if (!h.thumbnail || !h.brand) continue;
      const mine = h.brand.toLowerCase();
      if (mine !== want && !getBrandCategories(h).allBrands.some((b) => b.toLowerCase().includes(want))) continue;
      if (!top || (h.verifiedGuest?.licensed?.normalized100 ?? 0) > (top.verifiedGuest?.licensed?.normalized100 ?? 0)) top = h;
    }
    return top;
  }, [hotels]);
  const photoFor = (id: string) => {
    const h = byId.get(id);
    const site = d?.photos?.[id];
    return resolveHotelPhotoSource(id, h?.thumbnail || (site ? (site.startsWith('http') ? site : SITE_URL + site) : undefined));
  };

  if (loading && !d) {
    return (
      <View style={[styles.center, { padding: 24 }]}>
        <View
          style={{
            backgroundColor: isDark ? dkTone('#221E1B') : '#FFFFFF',
            borderColor: isDark ? dkTone('#3A322B') : '#DFCFC0',
            borderWidth: 1,
            borderRadius: 24,
            padding: 24,
            alignItems: 'center',
            gap: 10,
            maxWidth: 320,
            width: '100%',
          }}
        >
          <ActivityIndicator size="large" color="#E8501A" />
          <Text style={{ fontSize: 16, fontWeight: '800', color: isDark ? '#F7F3ED' : '#141210', textAlign: 'center' }}>
            Loading StayOdds Insights
          </Text>
          <Text style={{ fontSize: 13.5, color: isDark ? '#CFC6BC' : '#3A342E', textAlign: 'center', lineHeight: 19 }}>
            Comparing real guest ratings against MICHELIN Keys, awards & nightly rates…
          </Text>
        </View>
      </View>
    );
  }
  if (!d) {
    return (
      <View style={styles.center}>
        <Text style={styles.sub}>Insights couldn't load. Check your connection and pull to refresh.</Text>
        <PressableBounce wrapStyle={{ alignSelf: 'flex-start' }} accessibilityRole="button" onPress={refresh} style={styles.cta}>
          <Text style={styles.ctaText}>Try again</Text>
        </PressableBounce>
      </View>
    );
  }

  const tiers = TIER_ORDER.filter((k) => d.tiers[k]).map((k) => ({ label: k, ...d.tiers[k] }));
  const award = tiers.filter((t) => t.label !== 'No major award').map((t) => t.median);
  const none = d.tiers['No major award'];
  const criticsGaps = [...d.scatter].sort((a, b) => b.c - b.g - (a.c - a.g)).slice(0, 6);
  const diningDiff = d.dining ? d.dining.starred.median - d.dining.keyedNoStar.median : 0;
  const brands = d.brands;
  const steady = brands.length ? brands.reduce((a, b) => (b.max! - b.min! < a.max! - a.min! || (b.max! - b.min! === a.max! - a.min! && b.n > a.n) ? b : a)) : null;
  const wide = brands.length ? brands.reduce((a, b) => (b.max! - b.min! > a.max! - a.min! || (b.max! - b.min! === a.max! - a.min! && b.n > a.n) ? b : a)) : null;
  const pr = d.price;

  const show: Tab = d.year ? tab : 'guests';
  const gridStyle = isSplitScreen ? styles.grid2 : { gap: 10 };
  // Measure actual ScrollView viewport width (already inset from the Duo/Android floating rail).
  // Unfolded Android foldables (e.g. Z Fold / Pixel Fold ~673dp minus 96dp rail = ~577dp) reliably fit 2 columns.
  const effectiveW = contentW > 0 ? contentW : winWidth;
  const twoCol = isSplitScreen || effectiveW >= TWO_COL_MIN;
  const innerW = Math.max(240, Math.min(effectiveW, twoCol ? 1400 : 960) - horizontalPadding * 2);
  const colWidth = twoCol ? Math.floor((innerW - 16) / 2) : null;

  // the long list of brands takes the whole width when it is open: beside it half the page stood empty
  const wallIn = innerW - 34;
  const wallCols = wallIn >= 1000 ? 6 : wallIn >= 800 ? 5 : wallIn >= 620 ? 4 : wallIn >= 460 ? 3 : 2;
  const wallW = Math.floor((wallIn - 10 * (wallCols - 1)) / wallCols);

  const brandMoney = bIndex && bIndex.value && bIndex.value.length ? (
        <Panel link={`${INSIGHTS_PAGE_URL}#brand-value`} eyebrow="Price and quality" title="Which luxury brands give the most for the money?"
          sub="Each brand's typical nightly price, and how far its hotels score above or below other StayOdds hotels at the same price level (brands with 3 or more priced hotels). Prices are what a night usually costs over a whole year.">
          {bIndex.value.map((v, i) => (
            <VRow key={v.key} rank={i + 1} title={v.brand} sub={`${v.n} priced hotels${v.group ? ` · ${v.group}` : ''}`} price={v.price} vs={v.vs} onPress={() => { setBrand(v.key); setTab('guests'); }} />
          ))}
        </Panel>
      ) : null;
  const payMore = (
      <Panel eyebrow="Price and value" title="Does paying more buy happier guests?"
        sub="Guest score by price level. Price level is what a night usually costs over a whole year, or our latest check where we have no full year yet.">
        <RangeRows rows={pr.map((b) => ({ label: b.band, stat: b }))} />
        <View style={gridStyle}>
          {pr.map((b) => (
            <View key={b.band} style={styles.idea}>
              <Text style={styles.ideaTitle}>Top rated {b.band}</Text>
              {b.top.map((t) => (
                <Text key={t.id} style={styles.small}>
                  <Link id={t.id} name={t.name} /> · <Text style={styles.bold}>{t.g}</Text>/100 ({n(t.rc)} reviews)
                </Text>
              ))}
            </View>
          ))}
        </View>
        {pr.length >= 2 ? (
          <Note>
            {pr.every((b) => (b.max ?? 0) >= 98)
              ? `Typical guest score ${pr[pr.length - 1].median > pr[0].median ? 'rises' : 'goes'} from ${fmt(pr[0].median)} (${pr[0].band}) to ${fmt(pr[pr.length - 1].median)} (${pr[pr.length - 1].band}), but every price level has hotels guests rate 98 or more, so a higher price is no guarantee.`
              : `Typical guest score: ${fmt(pr[0].median)} at ${pr[0].band}, ${fmt(pr[pr.length - 1].median)} at ${pr[pr.length - 1].band}.`}
          </Note>
        ) : null}
      </Panel>
  );
  const bestValue = d.value.length ? (
        <Panel eyebrow="Best value" title="Guest scores of 95+ for the lowest prices"
          sub="Hotels guests rate 95 or higher (300+ reviews), by what a night usually costs over a whole year, cheapest first. Prices change, so check your own dates.">
          {d.value.map((v, i) => (
            <PressableBounce key={v.id} scaleTo={0.98} onPress={() => open(v.id)} accessibilityRole="button" accessibilityLabel={`${i + 1}. ${v.name}, ${v.where}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
              <View style={{ width: 92, height: 78, borderRadius: 15, overflow: 'hidden', backgroundColor: '#E7DCC8' }}>
                <Image source={photoFor(v.id)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                <BrandPlate brand={byId.get(v.id)?.brand} hotelId={v.id} height={10} maxWidth={56} style={{ position: 'absolute', left: 5, bottom: 5 }} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={[styles.bTitle, { fontSize: 16 }]} numberOfLines={2}>{v.name}</Text>
                <Text style={styles.small}>{v.where} · <Text style={styles.accentBold}>{v.g}</Text>/100</Text>
                <Text style={[styles.body, { fontWeight: '800' }]}>{t('about {0} a night', { 0: money ? money(v.gbp) : `£${n(v.gbp)}` })}</Text>
                {v.low ? <Text style={styles.small}>{t('Usually cheapest in {0}, about {1}', { 0: monthLong(v.low.m), 1: money ? money(v.low.gbp) : `£${n(v.low.gbp)}` })}</Text> : null}
              </View>
            </PressableBounce>
          ))}
        </Panel>
      ) : null;

  // one big photo a tab, about that tab's first question
  const face = (show === 'guests' ? (d.favourites.find((f) => f.id === 'gili-lankanfushi-maldives') ?? d.favourites.find((f) => f.id !== 'jabulani-safari'))?.id : show === 'prices' ? d.year?.ny[0]?.id : d.year?.sun[0]?.id) ?? 'w-maldives';
  const sub = show === 'guests' && d.stats ? t('{0} reviews, over {1} hotels', { 0: d.stats.reviews >= 1e6 ? `${(d.stats.reviews / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n(d.stats.reviews), 1: n(Math.floor(d.stats.hotels / 1000) * 1000) }) : t(HEADS[show][1]);
  const picked = show === 'guests' && brand !== 'all' ? bIndex?.tabs[brand] : undefined;
  const pickedFace = picked ? brandFace(picked.name) : undefined;

  return (
    <InsightsDarkContext.Provider value={isDark}>
    <InsightsColWidthContext.Provider value={colWidth}>
    <FaceContext.Provider value={(id) => ({ photo: photoFor(id), brand: byId.get(id)?.brand })}>
    <OpenContext.Provider value={params.topic ? 'all' : show === 'guests' && brand !== 'all' ? ['Hotel group', 'Brand', 'Every hotel'] : show === 'weather' ? ['Any place, all year'] : []}>
    <ScrollView ref={pageRef} onScroll={(e) => { pageY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      style={[styles.screen, lap.body]}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && Math.abs(w - contentW) > 2) setContentW(w);
      }}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: horizontalPadding },
        twoCol && { maxWidth: 1400 },
      ]}
      contentInsetAdjustmentBehavior="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={Colors.accent} />}
    >
      <View style={{ width: '100%' }}>
        <FullTop page="insights" title="Insights" noPlane tab edge={horizontalPadding} tabs={d.year ? TABS : undefined} value={show} onChange={setTab} style={{ paddingBottom: 0 }} />
      </View>
      {!lap.on && (brand === 'all' || show !== 'guests') ? (() => {
        return (
          <PressableBounce scaleTo={0.985} wrapStyle={{ width: '100%' }} onPress={() => (show === 'guests' ? setFav((v) => !v) : open(face))} accessibilityRole="button" accessibilityLabel={`${t(HEADS[show][0])}. ${sub}`} style={{ height: twoCol ? 260 : 206, borderRadius: 22, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}>
            <Image source={photoFor(face)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <SmoothShade stops={[[0.0, 0.0], [0.25, 0.05], [0.5, 0.3], [0.75, 0.62], [1.0, 0.85]]} />
            {show === 'guests' ? <View style={{ position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(20,16,13,0.6)', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={fav ? 'chevron-up' : 'chevron-down'} size={20} color="#FFFFFF" /></View> : null}
            <View style={{ padding: 16, gap: 3 }}>
              <Text style={{ color: '#FFFFFF', fontSize: twoCol ? 28 : 22, lineHeight: twoCol ? 34 : 27, fontWeight: '800', letterSpacing: -0.4 }}>{t(HEADS[show][0])}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{sub}</Text>
            </View>
          </PressableBounce>
        );
      })() : null}
      {fav && show === 'guests' && brand === 'all' ? (
        <InsightsColWidthContext.Provider value={null}>
      <Panel eyebrow="Guests' favourites" open={fav} onToggle={setFav} title="The hotels guests rate highest"
        sub="Highest guest score from 500 or more reviews, so a handful of reviews can't put a hotel at the top. Ties are ordered by number of reviews.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {d.favourites.map((f, i) => (
            <PressableBounce scaleTo={0.97} wrapStyle={{ flexBasis: twoCol ? '31%' : '47%', flexGrow: 1 }}
              key={f.id}
              onPress={() => open(f.id)}
              accessibilityRole="button"
              accessibilityLabel={`${i + 1}. ${f.name}, ${f.g} out of 100 from ${f.rc} reviews`}
              style={{ height: 190, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}
            >
              <Image source={photoFor(f.id)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
              <SmoothShade stops={[[0.0, 0.2], [0.25, 0.0], [0.5, 0.1], [0.75, 0.5], [1.0, 0.85]]} />
              <View style={{ position: 'absolute', left: 9, top: 9, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>#{i + 1}</Text>
              </View>
              <BrandPlate brand={byId.get(f.id)?.brand} height={12} maxWidth={70} style={{ position: 'absolute', right: 9, top: 9 }} />
              <View style={{ padding: 11 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', letterSpacing: -0.5 }}>
                  {f.g}%
                </Text>
                <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 20, fontWeight: '800' }} numberOfLines={2}>{f.name}</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 13 }} numberOfLines={1}>{f.where}</Text>
              </View>
            </PressableBounce>
          ))}
        </View>
      </Panel>
        </InsightsColWidthContext.Provider>
      ) : null}

      {/* the two price pages (Oliver, 25 Dec 2026), each on a real photo */}
      {show === 'prices' || !d.year ? <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
        {([
          ['/brand-prices', t('What each brand costs'), 'aman-tokyo'],
          ['/where-cheap', t('Where is cheap, month by month'), 'w-maldives'],
        ] as const).map(([to, title, photo]) => (
          <PressableBounce key={to} scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => router.push(to as never)} accessibilityRole="button" accessibilityLabel={title} style={{ height: twoCol ? 150 : 116, borderRadius: 20, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}>
            <Image source={photoFor(photo)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <SmoothShade stops={[[0.0, 0.0], [0.25, 0.05], [0.5, 0.3], [0.75, 0.62], [1.0, 0.85]]} />
            <Text style={{ color: '#FFFFFF', fontSize: 17, lineHeight: 21, fontWeight: '800', padding: 13 }}>{title}</Text>
          </PressableBounce>
        ))}
      </View> : null}

      <RankListModal listKey={rankList?.key ?? null} me={rankList?.me} onClose={() => setRankList(null)} onOpenHotel={open} />
      {/* the room for the brands is kept while they load, so nothing below jumps */}
      {!bIndex && !noBrands && show === 'guests' ? <View style={{ height: 239 }} /> : null}
      {bIndex && show === 'guests' ? <BrandTabs index={bIndex} value={brand} onChange={setBrand} faceOf={(name) => { const h = brandFace(name); return h ? { photo: photoFor(h.id), brand: null } : {}; }} /> : null}
      <View style={twoCol ? styles.contentTwoCol : { width: '100%', gap: 9 }}>
      {show === 'weather' && d.year ? (
        <YearWeather key={params.topic} start={params.topic} reveal={reveal} y={d.year} Panel={Panel} photoFor={photoFor} open={open} isDark={isDark} panelW={(colWidth ?? innerW) - 34} colW={colWidth} />
      ) : show === 'prices' && d.year ? (
        <YearPrices y={d.year} Panel={Panel} photoFor={photoFor} open={open} isDark={isDark} panelW={(colWidth ?? innerW) - 34} colW={colWidth} left={payMore} right={<>{brandMoney}{bestValue}</>} />
      ) : brand !== 'all' ? (
        <InsightsGuard key={brand}><BrandView brandKey={brand} open={open} openList={(id) => rankListFor(id, 'area').then((k) => k && setRankList({ key: k, me: id }))} /></InsightsGuard>
      ) : (
      <>
      <Panel full eyebrow="Hotel brands" title="How guests rate each luxury brand"
        sub="Tap a brand to see every hotel it has, best rated first.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {brands.map((b, i) => {
            const top = brandFace(b.brand, b.best);
            const key = bIndex?.tabs ? Object.entries(bIndex.tabs).find(([, v]) => v.name.toLowerCase() === b.brand.toLowerCase())?.[0] : undefined;
            return (
              <BrandCard key={b.brand} name={b.brand} n={b.n} score={b.median} sub={b.min != null ? t('{0} to {1}', { 0: `${b.min}%`, 1: `${b.max}%` }) : undefined}
                photo={top ? photoFor(top.id) : undefined} logo={b.logo ? (b.logo.startsWith('http') ? b.logo : `${SITE_URL}${b.logo}`) : null}
                width={/* one left over at the end fills its row */ i === brands.length - 1 && brands.length % wallCols === 1 ? wallW * wallCols + 10 * (wallCols - 1) : wallW} onPress={() => { if (key) setBrand(key); else if (top) open(top.id); }} />
            );
          })}
        </View>
        <Note>
          {steady && wide
            ? `Most consistent: ${steady.brand}, where every rated hotel scores between ${steady.min} and ${steady.max}. Widest spread: ${wide.brand}, from ${wide.min} to ${wide.max}. `
            : ''}
          The big number is the typical guest score, the small ones the lowest and highest hotel.
        </Note>
      </Panel>

      <Halves w={colWidth}>
      {d.year ? null : brandMoney}
      <Panel eyebrow="Guests versus awards" title="Award winners guests don't love"
        sub="Award-winning hotels that rank lowest with guests in their own country, ranked against the other hotels in that country on StayOdds (countries with 10 or more hotels).">
        {d.disappoint.map((r, i) => (
          <HotelLine key={r.id} id={r.id} name={r.name} first={!i} onPress={() => open(r.id)} score={r.guest}
            sub={`${t('{0} of {1} in {2}', { 0: ordinal(r.rank), 1: r.of, 2: t(r.group) })} · ${t('{0} reviews', { 0: n(r.reviews) })}`}
            chips={[...(r.awards || []).map((a) => awardText(a).replace(' (2026)', '').replace('in the World', "World's 50 Best").replace(/^No\. (\d+) World's 50 Best$/, "World's 50 Best #$1")).filter(Boolean), `${t('See all')} ›`]}
            onChip={(k) => {
              const a = (r.awards || []).filter((x) => awardText(x))[k];
              const href = a ? awardHref(a) : null;
              if (!a) setRankList({ key: rankSlug('area', 'country', r.group), me: r.id });
              else if (href) openExternalUrl(href.startsWith('http') ? href : SITE_URL + href);
            }} />
        ))}
        <Note>
          Luxury guest scores sit close together (most are between 88 and 98), so a hotel can rank last in its country on a score
          that is still good. That is why the score and the number of reviews are shown under every rank.
        </Note>
      </Panel>

      <Panel eyebrow="Critics versus guests" title="Where critics and guests disagree"
        sub={`${n(d.scatter.length)} hotels have both a published critic score and a guest score. These are the six biggest "critics loved it, guests less so" gaps.`}>
        {criticsGaps.map((p, i) => (
          <HotelLine key={p.id} id={p.id} name={p.n} first={!i} onPress={() => open(p.id)} pair={[['Critics', p.c], ['Guests', p.g]]} />
        ))}
        <Note>Critic scores are the published scores linked on each hotel page, converted to a score out of 100.</Note>
      </Panel>

      <Panel eyebrow="Awards" title="Do awards match guest opinion?" sub="Typical guest score by award. Tap one for its lowest and highest hotel.">
        <RangeRows rows={tiers.map((t) => ({ label: t.label, stat: t }))} />
        {award.length && none ? (
          <Note>
            Award-winning hotels have a typical guest score of {Math.min(...award) === Math.max(...award) ? fmt(award[0]) : `${fmt(Math.min(...award))} to ${fmt(Math.max(...award))}`}, against{' '}
            {fmt(none.median)} for hotels with no major award. Awards point to good hotels, but guests separate them far less than the
            lists do.
          </Note>
        ) : null}
      </Panel>

      {d.year ? null : payMore}

      <Panel eyebrow="Destinations" title="Where guests are happiest"
        sub="Typical guest score of the StayOdds hotels in each destination with 8 or more rated hotels. Tap a row for its top-rated hotel.">
        <RangeRows rows={d.areas.map((a) => ({ label: a.area, stat: a, detail: `Top rated: ${a.best}`, id: idByName.get((a.best || '').toLowerCase()) }))} />
        <Note>Every hotel page shows where that hotel ranks among the others in its area, and among hotels at a similar price.</Note>
      </Panel>

      <Panel eyebrow="Next-door rivals" title="Same street, very different stays"
        sub="Hotels within 2 km of each other where guests disagree the most (both with 200+ reviews). Location isn't everything.">
        <View style={gridStyle}>
          {d.rivals.map((r) => (
            <View key={`${r.hi.id}-${r.lo.id}`} style={styles.idea}>
              <Text style={styles.ideaTitle}>{r.where}</Text>
              <Text style={styles.small}>{t('{0} km apart', { 0: r.km })} · {t('{0} points apart', { 0: r.gap })}</Text>
              <HotelLine id={r.hi.id} name={r.hi.name} first onPress={() => open(r.hi.id)} score={r.hi.g} sub={t('{0} reviews', { 0: n(r.hi.rc) })} />
              <HotelLine id={r.lo.id} name={r.lo.name} first onPress={() => open(r.lo.id)} score={r.lo.g} quiet sub={t('{0} reviews', { 0: n(r.lo.rc) })} />
            </View>
          ))}
        </View>
      </Panel>

      <Panel eyebrow="Our stays vs guests" title="Where we and other guests disagree most"
        sub="Our own score from the stay next to the guests' score.">
        {d.ours.map((o, i) => (
          <HotelLine key={o.id} id={o.id} name={o.name} first={!i} onPress={() => open(o.id)} pair={[['Us', o.ours, of25(o.ours)], ['Guests', o.g]]} />
        ))}
      </Panel>

      <Panel eyebrow="The critics" title="The Telegraph vs guests"
        sub={`${d.telN} hotels have a published Telegraph review score. These are the ones where the critic and guests disagree most.`}>
        {[...d.telOver.slice(0, 3).map((x) => ({ x, over: true })), ...d.telUnder.slice(0, 3).map((x) => ({ x, over: false }))].map(({ x, over }, i) => (
          <View key={x.id}>
            {i === 0 || i === Math.min(3, d.telOver.length) ? <Text style={[styles.ideaTitle, { marginTop: i ? 14 : 0 }]}>{over ? t('Telegraph rates it higher') : t('Guests rate it higher')}</Text> : null}
            <HotelLine id={x.id} name={x.name} first={i === 0 || i === 3} onPress={() => open(x.id)} pair={[['Telegraph', x.t], ['Guests', x.g]]} />
          </View>
        ))}
      </Panel>

      {d.dining ? (
        <Panel eyebrow="Dining" title="Does a MICHELIN-starred restaurant mean happier guests?"
          sub="Guest scores at hotels with a starred restaurant on site, next to MICHELIN Key hotels without one and every hotel on StayOdds.">
          <View style={gridStyle}>
            {([
              ['Starred restaurant on site', d.dining.starred],
              ['MICHELIN Key, no starred restaurant', d.dining.keyedNoStar],
              ['All StayOdds hotels', d.dining.all],
            ] as [string, RangeStat][]).map(([label, x]) => (
              <View key={label} style={styles.idea}>
                <Text style={styles.small}>{label}</Text>
                <Text style={styles.bigNum}>{fmt(x.median)}%</Text>
                <Text style={styles.small}>
{x === d.dining!.all ? t('over {0} hotels', { 0: n(Math.floor(x.n / 1000) * 1000) }) : hotelsWord(x.n)} · {t('half of them between {0} and {1}', { 0: `${fmt(x.q1)}%`, 1: `${fmt(x.q3)}%` })}
                </Text>
              </View>
            ))}
          </View>
          <Note>
            {diningDiff === 0 ? (
              <>
                <Text style={styles.bold}>No difference.</Text> A starred restaurant doesn't lift the overall guest score: guests judge
                the whole stay, not just dinner.
              </>
            ) : (
              <>
                <Text style={styles.bold}>{diningDiff > 0 ? 'A small lift' : 'Slightly lower'}:</Text> hotels with a starred restaurant
                score {Math.abs(diningDiff)} point{Math.abs(diningDiff) === 1 ? '' : 's'} {diningDiff > 0 ? 'higher' : 'lower'} with guests
                than other MICHELIN Key hotels.
              </>
            )}
          </Note>
        </Panel>
      ) : null}

      <Panel eyebrow="Is the water free?" title="Which brands give you free bottled water"
        sub="Share of each brand's hotels where bottled water in the room is free (brands with 8+ checked hotels). Policy data from isthewaterfree.com.">
        {d.water.map((w) => (
          <View key={w.brand} style={styles.waterRow} accessible accessibilityLabel={`${w.brand}: ${w.pct}%`}>
            <LogoBox name={w.brand} />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={[styles.bTitle, { flexShrink: 1 }]}>{w.brand}</Text>
                <Text style={[styles.bTitle, { fontWeight: '900' }]}>{w.pct}%</Text>
              </View>
              <View style={[styles.waterTrack, { flex: undefined }]}>
                <View style={{ height: '100%', width: `${w.pct}%`, borderRadius: 99, backgroundColor: w.pct >= 90 ? '#16A34A' : w.pct >= 70 ? '#F59E0B' : '#DC2626' }} />
              </View>
            </View>
          </View>
        ))}
        {d.waterCharged.length ? (
          <View>
            <Text style={[styles.ideaTitle, { marginTop: 8 }]}>{t('Where guests pay or are rationed')}</Text>
            {d.waterCharged.map((w, i) => (
              <HotelLine key={w.id} id={w.id} name={w.name} sub={t(w.status)} first={!i} onPress={() => open(w.id)} />
            ))}
          </View>
        ) : null}
      </Panel>

      {d.year ? null : bestValue}

      <Panel eyebrow="For hotels" title="Run a hotel? Ask us for your full comparison."
        sub="How guests rate you against the hotels next door, the critics and others at your price. Hotels can't pay to change a score.">
        <PressableBounce wrapStyle={{ alignSelf: 'flex-start' }} accessibilityRole="button" style={styles.cta} onPress={() => openExternalUrl('mailto:hello@uncharteditinerary.com?subject=StayOdds%20hotel%20comparison')}>
          <Text style={styles.ctaText}>Get in touch</Text>
        </PressableBounce>
      </Panel>

      </Halves>

      <Text style={styles.foot}>
        Sources: StayOdds hotel scorecards (guest reviews from booking sites and Tripadvisor, published critic scores, World's 50 Best
        Hotels 2026, MICHELIN Guide 2026 Keys, Forbes Travel Guide 2026, The Telegraph and water policies via isthewaterfree.com,
        restaurant distinctions from the MICHELIN Guide). Groups and ranks are among hotels on StayOdds only. Prices are typical nightly prices, not live quotes. Weather: CHELSA V2.1, WMO Normals 1991-2020 and GHCN (NOAA).{' '}
        <Text style={styles.link} onPress={() => openExternalUrl(INSIGHTS_PAGE_URL)}>
          Interactive charts on stayodds.com ↗
        </Text>
      </Text>
      </>
      )}
      </View>
    </ScrollView>
    <LaptopTop lap={lap}>
      {picked ? <LaptopPhoto key={brand} title={picked.name} sub={`${t('{0} hotels', { 0: picked.n })} · ${fmt(picked.median)}%`} photo={photoFor(pickedFace?.id ?? face)} />
        : <LaptopPhoto key={face} title={t(HEADS[show][0])} sub={sub} photo={photoFor(face)} onPress={() => (show === 'guests' ? setFav((v) => !v) : open(face))} />}
    </LaptopTop>
    </OpenContext.Provider>
    </FaceContext.Provider>
    </InsightsColWidthContext.Provider>
    </InsightsDarkContext.Provider>
  );
}

/** two columns that each keep their own place: a box that opens on one side never leaves a gap on the other */
function Halves({ w, children }: { w: number | null; children: React.ReactNode }) {
  const all = React.Children.toArray(children);
  if (!w) return <>{all}</>;
  const side = (k: number) => <View style={{ width: w, gap: 10 }}>{all.filter((_, i) => i % 2 === k)}</View>;
  return <>{side(0)}{side(1)}</>;
}

function Panel({ eyebrow, title, sub, children, link: linkOverride, plain, full, open: held, onToggle }: { /** the whole width, open or not */ full?: boolean; eyebrow: string; title: string; sub: string; children: React.ReactNode; link?: string; plain?: boolean; /** opened by something else on the page */ open?: boolean; onToggle?: (v: boolean) => void }) {
  // each question is one line until it is tapped (Oliver, 27 Dec 2026: the full page was "very cluttered")
  const from = React.useContext(OpenContext);
  const [mine, setMine] = useState(from === 'all' || from.includes(eyebrow));
  const isOpen = held ?? mine;
  const toggle = () => {
    lightImpact();
    setMine(!isOpen);
    onToggle?.(!isOpen);
  };
  const shotRef = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const [busy, setBusy] = useState(false);
  // Share this insight as a picture, like Compare's share card: the panel with the StayOdds
  // logo on top and the link underneath, then the phone's own share sheet.
  const [copied, setCopied] = useState(false);
  const colWidth = React.useContext(InsightsColWidthContext);
  const { styles, isDark } = useInsightsStyles();
  const link = linkOverride || (ANCHORS[eyebrow] ? `${INSIGHTS_PAGE_URL}#${ANCHORS[eyebrow]}` : INSIGHTS_PAGE_URL);
  const copyLink = async () => {
    await Clipboard.setStringAsync(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = async () => {
    if (busy) return;
    setBusy(true);
    const message = `${title} | StayOdds guest insights ${link}`;
    try {
      if (Platform.OS === 'web') {
        await Share.share({ title, message, url: link });
        return;
      }
      // the logo and the address are only in the picture: give them a moment to be drawn
      await new Promise((ok) => setTimeout(ok, 180));
      const uri = await shotRef.current?.capture?.();
      if (!uri || !(await shareImageFile(uri, { title, mimeType: 'image/png', UTI: 'public.png' }))) {
        await Share.share({ title, message, url: link });
      }
    } catch {
      await Share.share({ title, message, url: link }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };
  if (!isOpen) {
    return (
      <View style={[styles.panelWrap, colWidth && !full ? { width: colWidth } : { width: '100%' }]}>
        <View style={[styles.panel, { padding: 0, gap: 0 }]}><LineRow icon={ICONS[eyebrow]} title={t(title)} chevron="down" onPress={toggle} /></View>
      </View>
    );
  }
  return (
    <View style={[styles.panelWrap, colWidth && !full ? { width: colWidth } : { width: '100%' }]}>
      <ViewShot ref={shotRef} options={{ format: 'png', quality: 1, result: 'tmpfile', width: 1080 }} style={styles.panel}>
        {busy ? (
          <View style={styles.shareBrand}>
            <View style={styles.shareBrandLeft}>
              <Image source={require('../../../assets/images/stayodds-logo-white.png')} style={styles.shareLogo} />
              <Text style={styles.shareBrandText} numberOfLines={1}>
                StayOdds<Text style={{ color: '#E8501A' }}>.</Text>
              </Text>
            </View>
          </View>
        ) : null}
        <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: true }} accessibilityLabel={`${t(title)}, ${t('Close')}`} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Text style={[styles.h2, { flex: 1 }]}>{t(title)}</Text>
          {busy ? null : <Ionicons name="chevron-up" size={20} color={isDark ? '#A59B90' : '#8A7F72'} />}
        </Pressable>
        <Text style={styles.sub}>{t(sub)}</Text>
        <View style={{ gap: 10, marginTop: 4 }}>{children}</View>
        {busy ? <Text style={styles.shareFoot}>stayodds.com/insights{plain ? '' : ` · ${t('Guest scores from 20+ reviews')}`}</Text> : null}
      </ViewShot>
      {/* Same two buttons as the website: a share card (picture) and a link to this insight */}
      <View style={styles.shareRow}>
        <PressableBounce scaleTo={0.94} onPress={share} style={[styles.sharePill, styles.sharePillMain]} accessibilityRole="button" accessibilityLabel={`${t('Share')}: ${t(title)}`}>
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="share-outline" size={16} color="#FFFFFF" />}
          <Text style={[styles.sharePillText, { color: '#FFFFFF' }]}>{t('Share')}</Text>
        </PressableBounce>
        <PressableBounce scaleTo={0.94} onPress={copyLink} style={styles.sharePill} accessibilityRole="button" accessibilityLabel={`${t('Copy link')}: ${t(title)}`}>
          <Ionicons name={copied ? 'checkmark' : 'link-outline'} size={16} color={isDark ? '#F5F2EC' : '#141210'} />
          <Text style={styles.sharePillText}>{copied ? t('Copied') : t('Copy link')}</Text>
        </PressableBounce>
      </View>
    </View>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  const { styles } = useInsightsStyles();
  return <Text style={styles.note}>{children}</Text>;
}

/** A hotel as one line: its photo with the brand's logo, the name, and what guests say as a big percentage. */
/** our own hotel scores are a total out of 25 (Oliver), never a percentage; the data holds them out of 100 */
const of25 = (v: number) => `${v / 4}/25`;

function HotelLine({ id, name, sub, score, quiet, pair, chips, onChip, onPress, first, value }: { id: string; name: string; sub?: string; score?: number; /** the lower one of two */ quiet?: boolean; /** two scores side by side, the higher in orange */ pair?: [string, number, string?][]; chips?: string[]; onChip?: (i: number) => void; onPress: () => void; first?: boolean; /** in place of the score */ value?: string }) {
  const { styles, isDark } = useInsightsStyles();
  const face = React.useContext(FaceContext)(id);
  const best = pair ? Math.max(...pair.map((x) => x[1])) : 0;
  return (
    <View style={first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderColor: isDark ? '#3A322B' : '#E4D6C6' }}>
      <PressableBounce scaleTo={0.98} onPress={onPress} accessibilityRole="button" accessibilityLabel={[name, sub, value ?? (score != null ? `${score}%` : ''), ...(pair ?? []).map(([a, b, say]) => `${t(a)} ${say ?? `${b}%`}`)].filter(Boolean).join(', ')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
        <View style={{ width: 84, height: 72, borderRadius: 14, overflow: 'hidden', backgroundColor: '#E7DCC8' }}>
          <Image source={face.photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <BrandPlate brand={face.brand} hotelId={id} height={9} maxWidth={54} style={{ position: 'absolute', left: 5, bottom: 5 }} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={[styles.bTitle, { fontSize: 16.5, lineHeight: 21 }]}>{name}</Text>
          {sub ? <Text style={styles.small}>{sub}</Text> : null}
          {pair ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
              {pair.map(([who, v, say]) => (
                <Text key={who} style={styles.small}>{t(who)} <Text style={{ fontSize: 17, fontWeight: '900', color: v === best ? (isDark ? '#FF8454' : '#C2410C') : isDark ? '#C2B9AD' : '#574E45' }}>{say ?? `${v}%`}</Text></Text>
              ))}
            </View>
          ) : null}
        </View>
        {value || score != null ? <Text style={{ fontSize: 22, fontWeight: '900', letterSpacing: -0.6, color: quiet ? (isDark ? '#A59B90' : '#6B6257') : isDark ? '#FF8454' : '#D9480F' }} maxFontSizeMultiplier={1.4}>{value ?? `${score}%`}</Text> : null}
      </PressableBounce>
      {chips?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 10 }}>
          {chips.map((c, i) => (
            <Pressable key={`${c}${i}`} onPress={onChip ? () => onChip(i) : undefined} disabled={!onChip} hitSlop={6} accessibilityRole={onChip ? 'button' : undefined}><Text style={styles.bTag}>{c}</Text></Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A brand: a real hotel of its own, its logo, how many hotels and the typical guest score. */
function BrandCard({ name, n: count, score, sub, photo, logo, width, on, onPress }: { name: string; n?: number; score?: number; sub?: string; photo?: Face['photo']; logo?: string | null; width: number; on?: boolean; onPress: () => void }) {
  const src = logo ? resolveBrandLogoSource(logo, logo) || { uri: logo } : null;
  return (
    <PressableBounce scaleTo={0.96} onPress={onPress} accessibilityRole="button" accessibilityState={on != null ? { selected: on } : undefined} accessibilityLabel={[name, score != null ? `${fmt(score)}%` : '', count ? hotelsWord(count) : ''].filter(Boolean).join(', ')} style={{ width, height: 168, borderRadius: 18, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}>
      {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <SmoothShade stops={[[0.0, 0.05], [0.3, 0.05], [0.5, 0.3], [0.75, 0.66], [1.0, 0.88]]} />
      {src ? (
        <View style={{ position: 'absolute', left: 9, top: 9, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 6 }}>
          <Image source={src} style={{ width: Math.min(84, width - 60), height: 26 }} contentFit="contain" cachePolicy="memory-disk" />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 11, paddingBottom: 9 }}>
        {/* the name has the whole width: beside the score "Atmosphere" and "Dorchester" broke in the middle */}
        <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 19, fontWeight: '800' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
          <Text style={{ flexShrink: 1, color: '#FFFFFF', fontSize: 13, lineHeight: 17, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>{sub ?? (count ? hotelsWord(count) : '')}</Text>
          {score != null ? <Text style={{ color: '#FFFFFF', fontSize: 22, lineHeight: 27, fontWeight: '900', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.2}>{Math.round(score)}%</Text> : null}
        </View>
      </View>
      {on ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 18, borderWidth: 4, borderColor: '#E8501A' }]} /> : null}
    </PressableBounce>
  );
}

/** a brand's logo on a white plate, for lists of brands; its first letters when we have no logo */
function LogoBox({ name }: { name: string }) {
  const slug = name.toLowerCase().replace(/&/g, 'and').replace(/^the /, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (
    <View style={{ width: 66, height: 46, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: StyleSheet.hairlineWidth, borderColor: '#E0CDB8', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <BrandStoryLogo uri={`${SITE_URL}/assets/brand-logos/${slug}.png`} label={name} wide />
    </View>
  );
}

/** One line each: a face, the name, how many hotels and the typical guest score as a percentage. Tap for the lowest and highest. */
function RangeRows({ rows }: { rows: { label: string; stat: RangeStat; detail?: string; /** a hotel whose photo stands for it */ id?: string }[] }) {
  const { styles, isDark } = useInsightsStyles();
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [all, setAll] = useState(rows.length <= 15);
  const face = React.useContext(FaceContext);
  return (
    <View>
      {(all ? rows : rows.slice(0, 12)).map((r, i) => (
        <Pressable accessibilityRole="button" accessibilityLabel={`${t(r.label)}, ${fmt(r.stat.median)}%, ${hotelsWord(r.stat.n)}`} key={r.label} onPress={() => setOpenRow(openRow === r.label ? null : r.label)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: isDark ? '#3A322B' : '#E4D6C6' }}>
          {r.id ? <Image source={face(r.id).photo} style={{ width: 60, height: 54, borderRadius: 13, backgroundColor: '#E7DCC8' }} contentFit="cover" cachePolicy="memory-disk" /> : null}
          <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={[styles.bTitle, { flex: 1, fontSize: 16.5 }]}>{t(r.label)}</Text>
              <Text style={{ fontSize: 20, fontWeight: '900', letterSpacing: -0.5, color: isDark ? '#FF8454' : '#D9480F' }}>{fmt(r.stat.median)}%</Text>
            </View>
            <Text style={styles.small}>{hotelsWord(r.stat.n)}</Text>
            {openRow === r.label ? (
              <Text style={styles.small}>
                {t('half of them between {0} and {1}', { 0: `${fmt(r.stat.q1)}%`, 1: `${fmt(r.stat.q3)}%` })}
                {r.stat.min != null ? ` · ${t('lowest {0}, highest {1}', { 0: `${r.stat.min}%`, 1: `${r.stat.max}%` })}` : ''}
                {r.detail ? `\n${r.detail}` : ''}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ))}
      {all ? null : (
        <PressableBounce scaleTo={0.96} wrapStyle={{ alignSelf: 'flex-start', marginTop: 8 }} accessibilityRole="button" onPress={() => { lightImpact(); setAll(true); }} style={[styles.bMore, { marginTop: 0, minHeight: 44 }]}>
          <Text style={[styles.bChipText, { fontSize: 15 }]}>{t('Show all {0}', { 0: rows.length })}</Text>
        </PressableBounce>
      )}
    </View>
  );
}

function makeStyles(isDark: boolean) {
  const pageBg = isDark ? dkTone('#12100E') : Colors.sand;
  const panelBg = isDark ? dkTone('#221E1B') : '#FFFFFF';
  const subSurface = isDark ? dkTone('#191614') : '#FAF4EC';
  const border = isDark ? dkTone('#3A322B') : '#DFCFC0';
  const borderSoft = isDark ? dkTone('#2F2822') : '#EBE0D4';
  const ink = isDark ? '#F7F3ED' : '#141210';
  const body = isDark ? '#D4CBC1' : '#2F2A25';
  const muted = isDark ? '#A59B90' : '#574E45';
  const accent = '#E8501A';
  const deep = isDark ? '#FF8454' : '#9A3412';
  const barTrack = isDark ? dkTone('#302923') : '#F2E7DA';
  const barWarm = isDark ? dkTone('#7C351B') : '#F9CBB4';

  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: pageBg },
    content: { paddingTop: 10, paddingBottom: 44, gap: 14, maxWidth: 960, width: '100%', alignSelf: 'center' },
    contentTwoCol: { maxWidth: 1400, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', rowGap: 10, columnGap: 14 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: pageBg },
    header: { gap: 6 },
    eyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.3, textTransform: 'uppercase', color: deep },
    h1: { fontSize: 27, fontWeight: '900', color: ink, letterSpacing: -0.5, lineHeight: 31 },
    h2: { fontSize: 20, fontWeight: '800', color: ink, lineHeight: 24 },
    sub: { fontSize: 15, color: body, lineHeight: 21 },
    panel: {
      backgroundColor: panelBg,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: border,
      padding: 16,
      gap: 8,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOpacity: isDark ? 0.22 : 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    panelWrap: { position: 'relative' },
    bLbl: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: deep, textTransform: 'uppercase' },
    bRow: { gap: 8, paddingBottom: 4 },
    bSep: { width: 1, height: 26, backgroundColor: border, marginHorizontal: 2 },
    bAll: { minHeight: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: accent, backgroundColor: panelBg, justifyContent: 'center' },
    bAllText: { fontSize: 13.5, fontWeight: '800', color: deep },
    bSheet: { flex: 1, backgroundColor: pageBg, paddingTop: 12 },
    bSheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: 1, borderColor: border },
    bSearch: { flex: 1, borderWidth: 1.5, borderColor: border, backgroundColor: panelBg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: ink },
    bItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 13, borderBottomWidth: 1, borderColor: borderSoft },
    bHint: { fontSize: 11, fontWeight: '700', letterSpacing: 0, textTransform: 'none', color: deep },
    bNav: { position: 'absolute', right: 0, top: 0, width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: accent, backgroundColor: panelBg, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
    bChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: border, backgroundColor: panelBg },
    bChipOn: { backgroundColor: accent, borderColor: accent },
    bChipText: { fontSize: 13.5, fontWeight: '700', color: ink },
    bChipN: { fontSize: 11.5, fontWeight: '800', color: muted },
    bRowItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
    bRank: { width: 22, textAlign: 'right', fontWeight: '800', color: deep },
    bTitle: { fontSize: 15.5, fontWeight: '700', color: ink },
    bTag: { fontSize: 13, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, backgroundColor: subSurface, color: deep, overflow: 'hidden', borderWidth: 1, borderColor: borderSoft },
    bBar: { width: 58, height: 9, borderRadius: 999, backgroundColor: barTrack, overflow: 'hidden', borderWidth: 1, borderColor: borderSoft },
    bBarFill: { height: 9, borderRadius: 999, backgroundColor: accent },
    bVal: { minWidth: 48, textAlign: 'right', fontWeight: '900', fontSize: 14.5, color: deep },
    dvTrack: { width: 72, height: 10, position: 'relative' },
    dvMid: { position: 'absolute', left: '50%', top: -3, bottom: -3, width: 1, backgroundColor: border },
    dvFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
    bStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    bStat: { flexGrow: 1, flexBasis: '44%', minWidth: 120, borderWidth: 1, borderColor: borderSoft, borderRadius: 14, padding: 12, backgroundColor: subSurface },
    bStatBig: { fontSize: 25, fontWeight: '900', color: accent, letterSpacing: -0.6 },
    bMore: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: border, backgroundColor: subSurface },
    shareRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
    sharePill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: border, backgroundColor: panelBg },
    sharePillMain: { backgroundColor: accent, borderColor: accent },
    sharePillText: { fontSize: 13.5, fontWeight: '700', color: ink },
    shareBrand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
    shareBrandLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    shareLogo: { width: 18, height: 18, borderRadius: 5 },
    shareBrandText: { fontSize: 18, fontWeight: '900', color: ink, letterSpacing: -0.3 },
    shareKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: deep, flexShrink: 1 },
    shareFoot: { marginTop: 8, fontSize: 11.5, fontWeight: '600', color: muted },
    note: { borderTopWidth: 1, borderTopColor: borderSoft, paddingTop: 12, marginTop: 4, fontSize: 14, color: body, lineHeight: 20 },
    body: { fontSize: 14, color: ink, lineHeight: 20 },
    small: { fontSize: 14, color: body, lineHeight: 19 },
    muted: { fontSize: 13, color: muted },
    bold: { fontWeight: '800', color: ink },
    accentBold: { fontWeight: '800', color: deep },
    link: { fontWeight: '700', color: ink, textDecorationLine: 'underline', textDecorationColor: accent },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    tag: {
      alignSelf: 'flex-start',
      fontSize: 11,
      fontWeight: '700',
      color: deep,
      backgroundColor: subSurface,
      borderWidth: 1,
      borderColor: borderSoft,
      borderRadius: 99,
      paddingHorizontal: 8,
      paddingVertical: 2,
      overflow: 'hidden',
    },
    rowBlock: { gap: 4, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: borderSoft },
    track: { height: 14, borderRadius: 99, backgroundColor: barTrack, marginTop: 6, justifyContent: 'center' },
    trackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 99, backgroundColor: barWarm },
    trackDot: { position: 'absolute', width: 20, height: 20, marginLeft: -10, borderRadius: 10, backgroundColor: accent, borderWidth: 3, borderColor: panelBg },
    trackEnds: { flexDirection: 'row', justifyContent: 'space-between' },
    rankBig: { fontSize: 18, fontWeight: '900', color: accent },
    listRow: { paddingVertical: 4 },
    grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    idea: { flexGrow: 1, flexBasis: 240, borderWidth: 1, borderColor: borderSoft, backgroundColor: subSurface, borderRadius: 16, padding: 14, gap: 4, marginBottom: 2 },
    ideaTitle: { fontSize: 17, fontWeight: '800', color: ink },
    bigNum: { fontSize: 32, fontWeight: '900', color: accent, letterSpacing: -0.8 },
    oursRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    oursBarWrap: { flex: 1, flexDirection: 'row' },
    oursPos: { justifyContent: 'flex-start', borderLeftWidth: 2, borderLeftColor: border },
    oursNeg: { justifyContent: 'flex-end', borderRightWidth: 2, borderRightColor: border },
    oursBar: { height: 10, borderRadius: 99 },
    oursGap: { width: 40, textAlign: 'right', fontWeight: '800', color: ink },
    waterRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    waterTrack: { flex: 1, height: 12, borderRadius: 99, backgroundColor: barTrack, overflow: 'hidden' },
    cta: { alignSelf: 'flex-start', backgroundColor: accent, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11 },
    ctaText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    foot: { fontSize: 13, color: muted, lineHeight: 18 },
    rrAxis: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
    rrRow: { paddingVertical: 6, gap: 4 },
    rrLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rrLogo: { width: 28, height: 18 },
    rrLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: ink },
    rrValue: { fontSize: 13, fontWeight: '800', color: accent },
    rrTrack: { height: 9, borderRadius: 99, backgroundColor: barTrack, overflow: 'hidden' },
    rrFill: { height: 9, borderRadius: 99, backgroundColor: accent },
    rrThin: { position: 'absolute', height: 2, backgroundColor: border, borderRadius: 1 },
    rrThick: { position: 'absolute', height: 8, backgroundColor: barWarm, borderRadius: 4 },
    rrDot: { position: 'absolute', width: 12, height: 12, marginLeft: -6, borderRadius: 6, backgroundColor: accent },
  });
}

const LIGHT_STYLES = makeStyles(false);
const DARK_STYLES = makeStyles(true);

/** A website data change must never take the app down: show a retry card instead of the grey crash screen. */
class InsightsGuard extends React.Component<{ children: React.ReactNode }, { failed: boolean; tries: number }> {
  state = { failed: false, tries: 0 };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('Insights render failed', e);
  }
  render() {
    if (!this.state.failed) return <React.Fragment key={this.state.tries}>{this.props.children}</React.Fragment>;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Text style={{ fontSize: 16, fontWeight: '800', color: '#1D1916', textAlign: 'center' }}>{t("Insights couldn't open just now.")}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState((s) => ({ failed: false, tries: s.tries + 1 }))}
          style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 22, paddingVertical: 12 }}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{t('Try again')}</Text>
        </Pressable>
      </View>
    );
  }
}

export const InsightsScreen = withSimple('insights', FullInsights, SimpleInsights, (p) => p.tab || p.brand || '');

function GuardedInsightsScreen() {
  return (
    <InsightsGuard>
      <InsightsScreen />
    </InsightsGuard>
  );
}

export default lazyTab(withRailShortcuts(GuardedInsightsScreen), undefined, undefined, 3500);


// ---- Brand and hotel-group tabs (same data as stayodds.com/insights/brands/) ------------------------------------------
type BrandIndex = { order: string[]; groups: string[]; tabs: Record<string, { name: string; kind: string; n: number; median: number }>; value?: { key: string; brand: string; group: string; n: number; price: number; vs: number }[] };
type BHotel = {
  id: string; name: string; where: string; country: string; g: number; rc: number; brand: string;
  local: { rank: number; of: number; in: string } | null; awards: (string | { t?: string; href?: string })[]; ours: number | null; tel: number | null;
  beaten: { id: string; name: string; g: number } | null;
};
type BrandData = {
  name: string; kind: string; n: number; median: number; min: number; max: number;
  place?: { rank: number; of: number }; hotels: BHotel[]; countries: { country: string; n: number; median: number }[];
  awards: { with: { n: number; median: number } | null; without: { n: number; median: number } | null };
  water: { n: number; free: number } | null; local: { n: number; topQuarter: number };
  bands: { band: string; n: number; median: number }[]; ours: BHotel[]; tel: BHotel[]; beaten: BHotel[];
  members?: { brand: string; n: number; median: number; min: number; max: number; value: BValue | null }[];
  value: BValue | null;
};
type BPick = { id: string; name: string; g: number; gbp: number; vs: number; where: string };
type BValue = { n: number; price: number; vs: number; beats: number; best: BPick; worst: BPick };
const sgn = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${String(Number(Math.abs(x).toFixed(1)))}`;
const gbp = (x: number) => `£${fmtNum(x)}`;

/** price against quality: how far a brand's hotels score above or below others that cost the same */
function VRow({ title, sub, price, vs, onPress }: { rank?: number; title: string; sub?: string; price: number; vs: number; onPress?: () => void }) {
  const { styles, isDark } = useInsightsStyles();
  const good = vs >= 0;
  const ink = good ? (isDark ? '#6EE7A0' : '#15803D') : isDark ? '#FF8454' : '#C2410C';
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <LogoBox name={title} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.bTitle, { fontSize: 16.5 }]}>{title}</Text>
        <Text style={styles.small}>{t('{0} a night', { 0: gbp(price) })}{sub ? ` · ${sub}` : ''}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontSize: 20, fontWeight: '900', color: ink }}>{sgn(vs)}</Text>
        <Text style={[styles.muted, { color: ink, fontWeight: '700' }]}>{t(good ? 'better' : 'worse')}</Text>
      </View>
    </Pressable>
  );
}
const ordn = (x: number) => ordinal(x);
const hotelsWord = (k: number) => `${fmtNum(k)} ${k === 1 ? 'hotel' : 'hotels'}`;

function BrandStoryLogo({ uri, label, wide }: { uri: string; label: string; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [uri]);
  const words = label.replace(/[^A-Za-z0-9\s&]/g, '').trim().split(/\s+/).filter(Boolean);
  const initials = !words.length ? 'H' : words.length === 1 ? words[0].slice(0, 2).toUpperCase() : (words[0][0] + words[1][0]).toUpperCase();
  const src = resolveBrandLogoSource(uri, uri);
  if (failed || !src) {
    return (
      <View style={{ width: wide ? 66 : 46, height: 46, borderRadius: wide ? 0 : 23, backgroundColor: '#1D1916', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '900', color: '#FF8C5A', letterSpacing: 0.5 }}>{initials}</Text>
      </View>
    );
  }
  return (
    <Image
      source={src}
      style={wide ? { width: 56, height: 34 } : { width: 42, height: 42 }}
      contentFit="contain"
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

function BrandTabs({ index, value, onChange, faceOf }: { index: BrandIndex; value: string; onChange: (k: string) => void; faceOf: (name: string) => Face }) {
  // Same as stayodds.com (layout B): one row of all hotels, the groups and the biggest brands, then
  // "All N brands", which opens a sheet listing every brand with search.
  const { styles, isDark } = useInsightsStyles();
  const { width } = useWindowDimensions();
  const showTop = width >= 700;
  const sheetTop = useSheetTop();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const top = index.order.slice(0, 4);
  const all = [...index.order].sort((x, y) => index.tabs[x].name.localeCompare(index.tabs[y].name));
  const shown = q.trim() ? all.filter((k) => index.tabs[k].name.toLowerCase().includes(q.trim().toLowerCase())) : all;
  // the chosen one stands first, so it is always in view
  const storyKeys = [...new Set([...(value !== 'all' && index.tabs[value] ? [value] : []), ...index.groups, ...index.order.slice(0, 8)])];
  const faces = useMemo(() => new Map([...storyKeys, ...index.order].filter((k) => index.tabs[k]).map((k) => [k, faceOf(index.tabs[k].name)] as const)), [index, storyKeys.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const logoForKey = (k: string): string | null => {
    // the website build names each brand's logo file (brands/index.json tabs[k].logo): use it first, so brands whose
    // file differs from the key (The Oberoi, Taj, Sandals, LXR, Barceló…) show their logo instead of initials
    const own = (index.tabs[k] as { logo?: string } | undefined)?.logo;
    if (own) return own.startsWith('http') ? own : `${SITE_URL}${own}`;
    const clean = k.replace(/^group-/, '');
    const slugMap: Record<string, string> = {
      accor: 'accor',
      hilton: 'hilton-honors',
      hyatt: 'world-of-hyatt',
      ihg: 'ihg-one-rewards',
      marriott: 'marriott-bonvoy',
      'four-seasons': 'four-seasons',
      'ritz-carlton': 'ritz-carlton',
      'st-regis': 'st-regis',
      'mandarin-oriental': 'mandarin-oriental',
      aman: 'aman',
      rosewood: 'rosewood',
      bulgari: 'bulgari-hotels',
      'park-hyatt': 'park-hyatt',
      'six-senses': 'six-senses',
      belmond: 'belmond',
      oneandonly: 'oneandonly',
    };
    const slug = slugMap[clean] || clean;
    return `${SITE_URL}/assets/brand-logos/${slug}.png`;
  };
  // whole cards only, never one sliced by the edge
  const [shelfW, setShelfW] = useState(0);
  const fit = Math.max(1, Math.floor((shelfW + 10) / 168));
  const cardW = shelfW ? Math.floor((shelfW - 10 * (fit - 1)) / fit) : 158;
  return (
    <View style={{ width: '100%', gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text accessibilityRole="header" style={[styles.h2, { flexShrink: 1 }]}>{value === 'all' ? t('Choose a brand') : (index.tabs[value]?.name ?? '').replace(' (all brands)', '')}</Text>
        <PressableBounce hitSlop={10} onPress={() => (value === 'all' ? (setQ(''), setOpen(true)) : onChange('all'))} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center' }}>
          <Text style={{ fontSize: 15.5, fontWeight: '700', color: isDark ? '#FF8B5E' : '#C2410C' }}>{value === 'all' ? t('All {0} brands', { 0: index.order.length }) : t('Show all hotels')}</Text>
        </PressableBounce>
      </View>
      <Text style={[styles.sub, { marginTop: -6 }]}>{t('The % is what guests usually give its hotels')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 10} decelerationRate="fast" onLayout={(e) => setShelfW(Math.floor(e.nativeEvent.layout.width))} contentContainerStyle={{ gap: 10 }}>
        {storyKeys.map((k) => {
          const tab = index.tabs[k];
          const name = (tab?.name || k).replace(' (all brands)', '');
          return <BrandCard key={k} name={name} n={tab?.n} score={tab?.median} photo={faces.get(k)?.photo} logo={logoForKey(k)} width={cardW} on={value === k} onPress={() => onChange(value === k ? 'all' : k)} />;
        })}
      </ScrollView>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView edges={['right', 'left']} mode="padding" style={[styles.bSheet, sheetTop ? { paddingTop: sheetTop } : null]}>
          <View style={styles.bSheetHead}>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={`${t('Search brands')}…`}
              placeholderTextColor={isDark ? '#A59B90' : Colors.inkMuted}
              style={styles.bSearch}
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
            <Pressable onPress={() => setOpen(false)} style={{ padding: 10 }} accessibilityRole="button" accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={24} color={isDark ? '#F7F3ED' : Colors.inkPrimary} />
            </Pressable>
          </View>
          <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
            {shown.map((k) => (
              <Pressable accessibilityRole="button" key={k} onPress={() => { setOpen(false); onChange(k); }} style={styles.bItem}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View style={{ width: 66, height: 46, borderRadius: 12, overflow: 'hidden', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}><BrandStoryLogo uri={logoForKey(k) ?? ''} label={index.tabs[k].name} wide /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.bTitle, { fontSize: 16.5 }, value === k && { color: isDark ? '#FF8454' : '#C2410C' }]}>{index.tabs[k].name}</Text>
                    <Text style={styles.small}>{hotelsWord(index.tabs[k].n)}</Text>
                  </View>
                  <Text style={{ fontSize: 20, fontWeight: '900', color: isDark ? '#FF8454' : '#D9480F' }}>{fmt(index.tabs[k].median)}%</Text>
                </View>
              </Pressable>
            ))}
            {!shown.length ? <Text style={[styles.sub, { padding: 16 }]}>{t('No brand matches that.')}</Text> : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function BRow({ rank, title, sub, value, score, onPress, chips, onFirstChip, id }: { /** a hotel: its photo and logo */ id?: string; rank?: number; title: string; sub?: string; value: string; score: number; onPress?: () => void; chips?: string[]; onFirstChip?: () => void }) {
  const { styles, isDark } = useInsightsStyles();
  if (id && onPress) return <HotelLine id={id} name={rank ? `${rank}. ${title}` : title} sub={sub} value={value} chips={chips} onChip={chips?.length && onFirstChip ? (i) => (i === 0 ? onFirstChip() : undefined) : undefined} onPress={onPress} first={!rank || rank === 1} />;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={styles.bRowItem}>
      <Text style={styles.bRank}>{rank ?? ''}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.bTitle, onPress && { color: isDark ? '#FF8454' : Colors.accentDark }]} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={styles.muted}>{sub}</Text> : null}
        {chips && chips.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 }}>
            {chips.map((c, i) =>
              i === 0 && onFirstChip ? (
                <Pressable accessibilityRole="button" key={c} onPress={onFirstChip} hitSlop={6}>
                  <Text style={[styles.bTag, !isDark && { backgroundColor: '#EEF2F6' }]}>{`${c} ›`}</Text>
                </Pressable>
              ) : (
                <Text key={c} style={styles.bTag}>{c}</Text>
              ),
            )}
          </View>
        ) : null}
      </View>
      <View style={styles.bBar}><View style={[styles.bBarFill, { width: `${Math.max(2, Math.min(100, ((score - 70) / 30) * 100))}%` }]} /></View>
      <Text style={styles.bVal}>{value}</Text>
    </Pressable>
  );
}

function BrandView({ brandKey, open, openList }: { brandKey: string; open: (id: string) => void; openList: (id: string) => void }) {
  const { styles } = useInsightsStyles();
  const [d, setD] = useState<BrandData | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let alive = true;
    setD(null);
    setFailed(false);
    setAll(false);
    fetch(`${INSIGHTS_PAGE_URL}brands/${encodeURIComponent(brandKey)}.json?v=${Date.now()}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (alive) setD(data);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [brandKey]);
  if (failed) {
    return (
      <View style={{ width: '100%', paddingVertical: 24, alignItems: 'center' }}>
        <Text style={styles.sub}>{t("Couldn't load this brand. Pull to refresh and try again.")}</Text>
      </View>
    );
  }
  if (!d) {
    return (
      <View style={{ width: '100%', paddingVertical: 40, alignItems: 'center' }}>
        <ActivityIndicator color={Colors.accent} />
      </View>
    );
  }
  const nm = d.name.replace(' (all brands)', '');
  const group = d.kind === 'group';
  const link = `${INSIGHTS_PAGE_URL}#brand=${brandKey}`;
  const fmt1 = (x: number) => String(Number(x.toFixed(1)));
  const shown = all ? d.hotels : d.hotels.slice(0, 15);
  const beaten = [...d.beaten].sort((a, b) => (b.beaten!.g - b.g) - (a.beaten!.g - a.g)).slice(0, 8);
  return (
    <>
      <Panel link={link} eyebrow={group ? 'Hotel group' : 'Brand'} title={`${nm}: how guests rate it`} sub={`Every number uses ${nm} hotels with a guest score from 20 or more reviews.`}>
        <View style={styles.bStats}>
          <View style={styles.bStat}><Text style={styles.bStatBig}>{fmt1(d.median)}%</Text><Text style={styles.muted}>typical guest score ({hotelsWord(d.n)})</Text></View>
          {d.place ? <View style={styles.bStat}><Text style={styles.bStatBig}>{ordn(d.place.rank)}</Text><Text style={styles.muted}>of {d.place.of} brands on StayOdds</Text></View> : null}
          <View style={styles.bStat}><Text style={styles.bStatBig}>{d.min} to {d.max}%</Text><Text style={styles.muted}>lowest to highest-rated hotel</Text></View>
          {d.local.n ? <View style={styles.bStat}><Text style={styles.bStatBig}>{t('{0} of {1}', { 0: d.local.topQuarter, 1: d.local.n })}</Text><Text style={styles.muted}>in the top quarter of their area</Text></View> : null}
          {d.water ? <View style={styles.bStat}><Text style={styles.bStatBig}>{Math.round((d.water.free / d.water.n) * 100)}%</Text><Text style={styles.muted}>free bottled water ({d.water.free} of {d.water.n})</Text></View> : null}
        </View>
        {d.awards.with && d.awards.without ? (
          <Note>Awards: {d.awards.with.n} award-winning {nm} hotels have a typical guest score of {fmt1(d.awards.with.median)}, against {fmt1(d.awards.without.median)} for its {hotelsWord(d.awards.without.n)} without a major award.</Note>
        ) : null}
      </Panel>
      {d.value ? (
        <Panel link={link} eyebrow="Price and quality" title={`Is ${nm} worth what it costs?`}
          sub={`A typical ${nm} night costs ${gbp(d.value.price)}. On average its hotels score ${d.value.vs > 0 ? `${sgn(d.value.vs)} points above` : d.value.vs < 0 ? `${sgn(-d.value.vs).replace('+', '')} points below` : 'the same as'} other StayOdds hotels at the same price level, and ${d.value.beats} of ${d.value.n} beat their price level. Prices are what a night usually costs over a whole year.`}>
          <BRow id={d.value.best.id} title={`${t('Best value')}: ${d.value.best.name}`} sub={`Guests ${d.value.best.g} · from ${gbp(d.value.best.gbp)}`} onPress={() => open(d.value!.best.id)} score={d.value.best.g} value={sgn(d.value.best.vs)} />
          <BRow id={d.value.worst.id} title={`${t('Least for the money')}: ${d.value.worst.name}`} sub={`Guests ${d.value.worst.g} · from ${gbp(d.value.worst.gbp)}`} onPress={() => open(d.value!.worst.id)} score={d.value.worst.g} value={sgn(d.value.worst.vs)} />
        </Panel>
      ) : null}
      {group && d.members && d.members.filter((m) => m.value).length >= 2 ? (
        <Panel link={link} eyebrow="Price and quality" title={`Which ${nm} brand gives the most for the money?`}
          sub="Each brand's typical nightly price, and how far its hotels score above or below other StayOdds hotels at the same price level. A pricier brand isn't always the better-rated one.">
          {d.members.filter((m) => m.value).sort((a, b) => b.value!.vs - a.value!.vs).map((m, i) => (
            <VRow key={m.brand} rank={i + 1} title={m.brand} sub={`${m.value!.n} priced hotels · guests ${String(Number(m.median.toFixed(1)))}`} price={m.value!.price} vs={m.value!.vs} />
          ))}
        </Panel>
      ) : null}
      {group && d.members ? (
        <Panel link={link} eyebrow={`Brands in ${nm}`} title={`Which ${nm} brand do guests rate highest?`} sub="Typical guest score of each brand in the group.">
          {d.members.map((m, i) => <BRow key={m.brand} rank={i + 1} title={m.brand} sub={`${hotelsWord(m.n)} · ${m.min}–${m.max}`} score={m.median} value={`${fmt1(m.median)}%`} />)}
        </Panel>
      ) : null}
      <Panel link={link} eyebrow="Every hotel" title={`Every ${nm} hotel, ranked by guests`} sub="Guest score out of 100, with where each ranks among StayOdds hotels in its area.">
        {shown.map((h, i) => (
          <BRow key={h.id} id={h.id} rank={i + 1} title={h.name} onPress={() => open(h.id)}
            sub={`${h.where} · ${n(h.rc)} reviews${group ? ` · ${h.brand}` : ''}`}
            chips={[...(h.local ? [`${ordn(h.local.rank)} of ${h.local.of} in ${h.local.in}`] : []), ...(h.awards || []).map(awardText).filter(Boolean), ...(h.ours != null ? [`Our stay ${h.ours}`] : [])]}
            onFirstChip={h.local ? () => openList(h.id) : undefined}
            score={h.g} value={`${h.g}%`} />
        ))}
        {!all && d.hotels.length > 15 ? (
          <PressableBounce scaleTo={0.94} wrapStyle={{ alignSelf: 'flex-start', marginTop: 8 }} accessibilityRole="button" onPress={() => setAll(true)} style={[styles.bMore, { marginTop: 0 }]}><Text style={styles.bChipText}>Show all {d.hotels.length} hotels</Text></PressableBounce>
        ) : null}
      </Panel>
      {d.countries.length >= 2 ? (
        <Panel link={link} eyebrow="Destinations" title={`Where ${nm} guests are happiest`} sub="Typical guest score by country (countries with 2 or more rated hotels).">
          {d.countries.map((c, i) => <BRow key={c.country} rank={i + 1} title={c.country} sub={hotelsWord(c.n)} score={c.median} value={`${fmt1(c.median)}%`} />)}
        </Panel>
      ) : null}
      {d.bands.length >= 2 ? (
        <Panel link={link} eyebrow="Price and value" title={`Does a pricier ${nm} mean happier guests?`} sub="Typical guest score at each price level (what a night usually costs over a year).">
          {d.bands.map((b) => <BRow key={b.band} title={b.band} sub={hotelsWord(b.n)} score={b.median} value={`${fmt1(b.median)}%`} />)}
        </Panel>
      ) : null}
      {beaten.length ? (
        <Panel link={link} eyebrow="Local rivals" title={`Where a nearby hotel beats ${nm}`} sub={`${d.beaten.length} of ${d.n} ${nm} hotels have a hotel nearby, at the same price or less, that guests rate at least 2 points higher. The biggest gaps:`}>
          {beaten.map((h) => (
            <BRow key={h.id} id={h.beaten!.id} title={`${h.name} ${h.g}`} sub={`Beaten by ${h.beaten!.name} ${h.beaten!.g}`} onPress={() => open(h.beaten!.id)} score={h.beaten!.g} value={`+${h.beaten!.g - h.g}`} />
          ))}
        </Panel>
      ) : null}
      {d.ours.length ? (
        <Panel link={link} eyebrow="Our stays vs guests" title={`The ${nm} hotels we filmed`} sub="Our own score from the stay next to the guests' score.">
          {d.ours.map((h, i) => <BRow key={h.id} id={h.id} rank={i + 1} title={h.name} onPress={() => open(h.id)} sub={`${t('Guests')} ${h.g}%`} score={h.ours!} value={of25(h.ours!)} />)}
        </Panel>
      ) : null}
      {d.tel.length ? (
        <Panel link={link} eyebrow="The critics" title={`The Telegraph vs guests on ${nm}`} sub="The Telegraph's score (out of 10, shown ×10) next to the guests'.">
          {d.tel.map((h, i) => <BRow key={h.id} id={h.id} rank={i + 1} title={h.name} onPress={() => open(h.id)} sub={`Guests ${h.g} · Telegraph ${h.tel! / 10}/10`} score={h.tel!} value={`${h.tel! - h.g > 0 ? '+' : ''}${h.tel! - h.g}`} />)}
        </Panel>
      ) : null}
    </>
  );
}
