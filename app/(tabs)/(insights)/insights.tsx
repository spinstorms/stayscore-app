import { fmtNum } from '../../../lib/format';
import { SmoothShade } from '@/components/SmoothShade';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import { shareImageFile } from '../../../lib/shareImage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from '../../../components/SafeImage';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Modal } from '../../../components/SheetModal';
import { PressableBounce } from '../../../components/Motion';
import { Text, TextInput } from '../../../lib/TText';
import ViewShot from 'react-native-view-shot';
import { openExternalUrl } from '../../../lib/api';
import { useAdaptiveLayout } from '../../../lib/layout';
import { ordinal } from '../../../lib/ranks';
import { awardHref, awardText, INSIGHTS_PAGE_URL, loadSiteInsights, SITE_URL, TIER_ORDER, type RangeStat, type SiteInsights } from '../../../lib/siteInsights';
import { resolveBrandLogoSource, resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { useStayOdds } from '../../../lib/store';
import { t } from '../../../lib/i18n';
import { RankListModal, rankListFor, rankSlug } from '../../../components/RankListModal';
import { BrandPlate } from '../../../components/BrandPlate';
import { Colors, useThemeColors } from '../../../lib/theme';
import { lazyTab } from '../../../components/LazyTab';
import { FullPageBar, SimpleInsights, withSimple } from '../../../components/SimplePages';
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
const HEADS: Record<Exclude<Tab, 'guests'>, [string, string]> = {
  prices: ['When luxury hotels cost less', 'A year of hotel prices: the cheapest month in each place, what New Year costs, and the best rated hotels for the money.'],
  weather: ['Where the weather is good each month', 'Heat, rain, sea, snow, humidity, blue skies and daylight, next to what hotels cost that month.'],
};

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
  const [rankList, setRankList] = useState<{ key: string; me: string } | null>(null);
  const [bIndex, setBIndex] = useState<BrandIndex | null>(null);
  useEffect(() => {
    fetch(`${INSIGHTS_PAGE_URL}brands/index.json?v=${Date.now()}`).then((r) => r.json()).then(setBIndex).catch(() => {});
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
  // the hotel's photo: bundled with the app when we have it, else the site's copy (no extra bandwidth either way)
  // a search field near the bottom of the screen moves up when it is tapped, so the keyboard never hides it
  const pageRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pageY = useRef(0);
  const reveal = (v: React.ComponentRef<typeof View> | null) =>
    v?.measureInWindow((_x, y) => {
      if (Number.isFinite(y)) pageRef.current?.scrollTo({ y: Math.max(0, pageY.current + y - 150), animated: true });
    });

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
  const gridStyle = isSplitScreen ? styles.grid2 : undefined;
  // Measure actual ScrollView viewport width (already inset from the Duo/Android floating rail).
  // Unfolded Android foldables (e.g. Z Fold / Pixel Fold ~673dp minus 96dp rail = ~577dp) reliably fit 2 columns.
  const effectiveW = contentW > 0 ? contentW : winWidth;
  const twoCol = isSplitScreen || effectiveW >= TWO_COL_MIN;
  const innerW = Math.max(240, Math.min(effectiveW, twoCol ? 1400 : 960) - horizontalPadding * 2);
  const colWidth = twoCol ? Math.floor((innerW - 16) / 2) : null;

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
        <RangeRows min={70} rows={pr.map((b) => ({ label: b.band, stat: b }))} />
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

  return (
    <InsightsDarkContext.Provider value={isDark}>
    <InsightsColWidthContext.Provider value={colWidth}>
    <ScrollView ref={pageRef} onScroll={(e) => { pageY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      style={styles.screen}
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
      <View style={{ width: '100%' }}><FullPageBar page="insights" /></View>
      {/* the three tabs come first, so Prices and Weather are the first things you see (Oliver, 27 Dec 2026) */}
      {d.year ? (
        <View style={{ flexDirection: 'row', gap: 10, width: '100%' }} accessibilityRole="tablist">
          {([
            ['guests', t('Guest scores'), d.favourites[0]?.id],
            ['prices', t('Prices'), d.year.ny[0]?.id],
            ['weather', t('Weather'), d.year.sun[0]?.id],
          ] as const).map(([k, title, photo]) => (
            <PressableBounce
              key={k}
              scaleTo={0.96}
              wrapStyle={{ flex: 1 }}
              onPress={() => { lightImpact(); setTab(k); }}
              accessibilityRole="tab"
              accessibilityLabel={title}
              accessibilityState={{ selected: show === k }}
              style={{ height: twoCol ? 104 : 82, borderRadius: 20, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}
            >
              {photo ? <Image source={photoFor(photo)} style={[StyleSheet.absoluteFill, { opacity: show === k ? 1 : 0.75 }]} contentFit="cover" cachePolicy="memory-disk" /> : null}
              <SmoothShade stops={[[0.0, 0.0], [0.25, 0.05], [0.5, 0.3], [0.75, 0.62], [1.0, 0.85]]} />
              <Text style={{ color: '#FFFFFF', fontSize: twoCol ? 20 : title.length > 14 ? 14.5 : 16.5, fontWeight: '900', paddingHorizontal: 14, paddingBottom: 12 }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{/* one long German word: a soft hyphen breaks it in the right place */ title.replace('Gästebew', 'Gäste\u00adbew')}</Text>
              {/* the ring lies over the photo: a border of the card's own left a black frame with square photo corners (Oliver, 27 Dec 2026) */}
              {show === k ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 20, borderWidth: 4, borderColor: '#E8501A' }]} /> : null}
            </PressableBounce>
          ))}
        </View>
      ) : null}

      <View
        style={{
          width: '100%',
          backgroundColor: '#1D1916',
          borderRadius: 24,
          padding: 20,
          shadowColor: '#1B1A17',
          shadowOpacity: 0.16,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: '#FF8C5A', textTransform: 'uppercase', marginBottom: 4 }}>
          STAYODDS INSIGHTS · DATA INTELLIGENCE
        </Text>
        <Text style={{ fontSize: 25, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4, lineHeight: 30 }}>
          {t(show === 'guests' ? 'How guests really rate luxury hotels' : HEADS[show][0])}
        </Text>
        <Text style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.80)', marginTop: 6, lineHeight: 19 }}>
          {show === 'guests' ? `What ${d.nHotels || 'our'} luxury hotels look like when you put real guest reviews next to the critics, awards, nightly price and destination.` : t(HEADS[show][1])}
        </Text>
        {d.stats && show === 'guests' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            {[
              [d.stats.hotels >= 1e4 ? `${Math.round(d.stats.hotels / 1e3)}k` : n(d.stats.hotels), t('luxury hotels')],
              [d.stats.reviews >= 1e6 ? `${(d.stats.reviews / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n(d.stats.reviews), t('guest reviews')],
              [String(d.stats.brands), t('brands')],
              [String(d.stats.countries), t('countries')],
            ].map(([v, l]) => (
              <View key={l} style={{ flexGrow: 1, flexBasis: twoCol ? 120 : 130, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 14, paddingVertical: 9, paddingHorizontal: 11 }}>
                <Text style={{ color: '#FF8B5E', fontSize: twoCol ? 26 : 21, fontWeight: '900', letterSpacing: -0.5 }}>{v}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11.5, fontWeight: '700' }}>{l}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {d.favourites?.length && show === 'guests' ? (
          // guests' three favourite hotels, in photos
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            {/* (Jabulani's own photo is of children playing: not for the top of the page) */}
            {d.favourites.filter((f) => f.id !== 'jabulani-safari').slice(0, 3).map((f) => (
              <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1 }} key={f.id} onPress={() => open(f.id)} accessibilityRole="button" accessibilityLabel={`${f.name}, ${f.g} out of 100`} style={{ flex: 1, height: twoCol ? 170 : 120, borderRadius: 16, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}>
                <Image source={photoFor(f.id)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                <SmoothShade stops={[[0.0, 0.0], [0.25, 0.0], [0.5, 0.15], [0.75, 0.55], [1.0, 0.85]]} />
                <View style={{ padding: 9 }}>
                  <Text style={{ color: '#FF8B5E', fontSize: 18, fontWeight: '900' }}>{f.g}</Text>
                  <Text style={{ color: "#FFFFFF", fontSize: f.name.length > 26 ? 10.5 : 11.5, fontWeight: "800" }} numberOfLines={3}>{f.name}</Text>
                </View>
              </PressableBounce>
            ))}
          </View>
        ) : null}
      </View>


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
      {bIndex && show === 'guests' ? <BrandTabs index={bIndex} value={brand} onChange={setBrand} /> : null}
      <View style={twoCol ? styles.contentTwoCol : { width: '100%', gap: 14 }}>
      {show === 'weather' && d.year ? (
        <YearWeather key={params.topic} start={params.topic} reveal={reveal} y={d.year} Panel={Panel} photoFor={photoFor} open={open} isDark={isDark} panelW={(colWidth ?? innerW) - 34} colW={colWidth} />
      ) : show === 'prices' && d.year ? (
        <YearPrices y={d.year} Panel={Panel} photoFor={photoFor} open={open} isDark={isDark} panelW={(colWidth ?? innerW) - 34} colW={colWidth} left={payMore} right={<>{brandMoney}{bestValue}</>} />
      ) : brand !== 'all' ? (
        <InsightsGuard key={brand}><BrandView brandKey={brand} open={open} openList={(id) => rankListFor(id, 'area').then((k) => k && setRankList({ key: k, me: id }))} /></InsightsGuard>
      ) : (
      <>
      {d.year ? null : brandMoney}
      <Panel eyebrow="Guests versus awards" title="Award winners guests don't love"
        sub="Award-winning hotels that rank lowest with guests in their own country, ranked against the other hotels in that country on StayOdds (countries with 10 or more hotels).">
        {d.disappoint.map((r) => {
          const pct = r.of > 1 ? ((r.rank - 1) / (r.of - 1)) * 100 : 0;
          return (
            <View key={r.id} style={styles.rowBlock}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Image source={photoFor(r.id)} style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: '#E7DCC8' }} contentFit="cover" cachePolicy="memory-disk" />
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Link id={r.id} name={r.name} />
                  <BrandPlate brand={byId.get(r.id)?.brand} height={12} maxWidth={80} style={{ borderWidth: 1, borderColor: '#EFE4D8' }} />
                </View>
              </View>
              <View style={styles.tags}>
                {(r.awards || []).map((a, i) => {
                  const label = awardText(a).replace(' (2026)', '').replace('in the World', "World's 50 Best").replace(/^No\. (\d+) World's 50 Best$/, "World's 50 Best #$1");
                  const href = awardHref(a);
                  if (!label) return null;
                  return (
                    <Text
                      key={`${label}-${i}`}
                      style={styles.tag}
                      onPress={href ? () => openExternalUrl(href.startsWith('http') ? href : SITE_URL + href) : undefined}
                    >
                      {href ? `${label} ›` : label}
                    </Text>
                  );
                })}
              </View>
              <View style={styles.track}>
                <View style={[styles.trackFill, { width: `${pct}%` }]} />
                <View style={[styles.trackDot, { left: `${pct}%` }]} />
              </View>
              <View style={styles.trackEnds}>
                <Text style={styles.muted}>guests' best</Text>
                <Text style={styles.muted}>guests' worst</Text>
              </View>
              <Pressable onPress={() => setRankList({ key: rankSlug('area', 'country', r.group), me: r.id })} accessibilityRole="button">
                <Text style={styles.rankBig}>
                  {t('{0} of {1}', { 0: ordinal(r.rank), 1: r.of })}
                  <Text style={{ fontSize: 13, fontWeight: '800' }}>{`  ${t('See all')} ›`}</Text>
                </Text>
              </Pressable>
              <Text style={styles.small}>
                {t('{0} hotels on StayOdds', { 0: t(r.group) })} · {t('{0}/100 from {1} reviews', { 0: r.guest, 1: n(r.reviews) })}
              </Text>
            </View>
          );
        })}
        <Note>
          Luxury guest scores sit close together (most are between 88 and 98), so a hotel can rank last in its country on a score
          that is still good. That is why the score and the number of reviews are shown under every rank.
        </Note>
      </Panel>

      <Panel eyebrow="Hotel brands" title="How guests rate each luxury brand"
        sub="Tap any brand card to explore its full portfolio, top-rated flagship hotel, and guest score spread.">
        {/* Interactive Visual Brand Cards with Top-Rated Hotel Photo + Brand Logo */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 14 }}>
          {brands.slice(0, 16).map((b) => {
            const bestNameLower = (b.best || '').toLowerCase();
            const brandLower = b.brand.toLowerCase();
            const topHotel =
              hotels.find((h) => bestNameLower && h.name.toLowerCase() === bestNameLower && h.thumbnail) ||
              hotels.find((h) => (h.brand || '').toLowerCase().includes(brandLower) && h.thumbnail);
            const brandKeyMatch = bIndex?.tabs
              ? Object.entries(bIndex.tabs).find(([, v]) => v.name.toLowerCase() === brandLower)?.[0]
              : undefined;
            const logoUrl = b.logo ? (b.logo.startsWith('http') ? b.logo : `${SITE_URL}${b.logo}`) : null;
            return (
              <PressableBounce scaleTo={0.97} accessibilityRole="button"
                key={b.brand}
                onPress={() => {
                  if (brandKeyMatch) setBrand(brandKeyMatch);
                  else if (topHotel) open(topHotel.id);
                }}
                style={{
                  width: 196,
                  height: 154,
                  borderRadius: 18,
                  overflow: 'hidden',
                  backgroundColor: '#1D1916',
                  borderWidth: 1,
                  borderColor: '#3A312B',
                  justifyContent: 'space-between',
                  padding: 11,
                }}
              >
                {topHotel && resolveHotelPhotoSource(topHotel.id, topHotel.thumbnail) ? (
                  <Image source={resolveHotelPhotoSource(topHotel.id, topHotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                ) : null}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.50)' }]} />

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 }}>
                  {logoUrl ? (
                    <View style={{ backgroundColor: '#FFFFFF', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, maxWidth: 112 }}>
                      <Image source={resolveBrandLogoSource(b.logo || b.brand, logoUrl) || { uri: logoUrl }} style={{ width: 78, height: 18 }} contentFit="contain" cachePolicy="memory-disk" />
                    </View>
                  ) : (
                    <View style={{ backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
                      <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }} numberOfLines={1}>{b.brand}</Text>
                    </View>
                  )}
                  <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>{fmt(b.median)}%</Text>
                  </View>
                </View>

                <View style={{ zIndex: 2 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                    {b.brand}
                  </Text>
                  <Text style={{ color: 'rgba(255,255,255,0.86)', fontSize: 11, fontWeight: '600', marginTop: 1 }} numberOfLines={1}>
                    ★ {b.best || `${b.n} rated hotels`}
                  </Text>
                  <Text style={{ color: '#FF9B70', fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                    {b.n} hotels · Range {b.min}–{b.max} →
                  </Text>
                </View>
              </PressableBounce>
            );
          })}
        </ScrollView>

        <RangeRows min={70} rows={brands.map((b) => ({ label: b.brand, logo: b.logo, stat: b, detail: `Best: ${b.best} · Lowest: ${b.worst}` }))} />
        <Note>
          {steady && wide
            ? `Most consistent: ${steady.brand}, where every rated hotel scores between ${steady.min} and ${steady.max}. Widest spread: ${wide.brand}, from ${wide.min} to ${wide.max}. `
            : ''}
          Tap any brand card or row to explore its hotels.
        </Note>
      </Panel>

      <Panel eyebrow="Critics versus guests" title="Where critics and guests disagree"
        sub={`${n(d.scatter.length)} hotels have both a published critic score and a guest score. These are the six biggest "critics loved it, guests less so" gaps.`}>
        {criticsGaps.map((p) => (
          <View key={p.id} style={styles.listRow}>
            <Text style={styles.body}>
              <Link id={p.id} name={p.n} />
            </Text>
            <Text style={styles.small}>
              Critics <Text style={styles.bold}>{p.c}</Text> · Guests <Text style={styles.accentBold}>{p.g}</Text> · {p.c - p.g} points apart
            </Text>
          </View>
        ))}
        <Note>Critic scores are the published scores linked on each hotel page, converted to a score out of 100.</Note>
      </Panel>

      <Panel eyebrow="Awards" title="Do awards match guest opinion?" sub="Typical guest score by award. Dot = median hotel, bar = middle half.">
        <RangeRows min={85} rows={tiers.map((t) => ({ label: t.label, stat: t }))} />
        {award.length && none ? (
          <Note>
            Award-winning hotels have a typical guest score of {fmt(Math.min(...award))} to {fmt(Math.max(...award))}, against{' '}
            {fmt(none.median)} for hotels with no major award. Awards point to good hotels, but guests separate them far less than the
            lists do.
          </Note>
        ) : null}
      </Panel>

      {d.year ? null : payMore}

      <Panel eyebrow="Destinations" title="Where guests are happiest"
        sub="Typical guest score of the StayOdds hotels in each destination with 8 or more rated hotels. Tap a row for its top-rated hotel.">
        <RangeRows min={70} rows={d.areas.map((a) => ({ label: a.area, stat: a, detail: `Top rated: ${a.best}` }))} />
        <Note>Every hotel page shows where that hotel ranks among the others in its area, and among hotels at a similar price.</Note>
      </Panel>

      <Panel eyebrow="Guests' favourites" title="The hotels guests rate highest"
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
                <Text style={{ color: '#FF8B5E', fontSize: 24, fontWeight: '900', letterSpacing: -0.5 }}>
                  {f.g}
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>/100</Text>
                </Text>
                <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }} numberOfLines={2}>{f.name}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11 }} numberOfLines={1}>{f.where} · {n(f.rc)} reviews</Text>
              </View>
            </PressableBounce>
          ))}
        </View>
      </Panel>

      <Panel eyebrow="Next-door rivals" title="Same street, very different stays"
        sub="Hotels within 2 km of each other where guests disagree the most (both with 200+ reviews). Location isn't everything.">
        <View style={gridStyle}>
          {d.rivals.map((r) => (
            <View key={`${r.hi.id}-${r.lo.id}`} style={styles.idea}>
              <Text style={styles.tag}>
                {r.where} · {r.km} km apart
              </Text>
              <Text style={styles.ideaTitle}>{r.gap} points apart</Text>
              <Text style={styles.small}>
                <Link id={r.hi.id} name={r.hi.name} /> <Text style={styles.accentBold}>{r.hi.g}</Text> from {n(r.hi.rc)} reviews
              </Text>
              <Text style={styles.small}>
                <Link id={r.lo.id} name={r.lo.name} /> <Text style={styles.bold}>{r.lo.g}</Text> from {n(r.lo.rc)} reviews
              </Text>
            </View>
          ))}
        </View>
      </Panel>

      <Panel eyebrow="Our stays vs guests" title="Where we and other guests disagree most"
        sub="Our filmed-stay score next to the guest score for the hotels we've stayed in. Below zero: guests liked it more than we did.">
        {d.ours.map((o) => {
          const w = Math.min(100, Math.abs(o.gap) * 3);
          const neg = o.gap < 0;
          return (
            <View key={o.id} style={styles.oursRow}>
              <View style={{ flex: 1.4, minWidth: 0 }}>
                <Link id={o.id} name={o.name} />
                <Text style={styles.muted}>
                  Us {o.ours} · Guests {o.g}
                </Text>
              </View>
              <View style={[styles.oursBarWrap, neg ? styles.oursNeg : styles.oursPos]}>
                <View style={[styles.oursBar, { width: `${w}%`, backgroundColor: neg ? Colors.inkSecondary : Colors.accent }]} />
              </View>
              <Text style={styles.oursGap}>
                {o.gap > 0 ? '+' : ''}
                {o.gap}
              </Text>
            </View>
          );
        })}
      </Panel>

      <Panel eyebrow="The critics" title="The Telegraph vs guests"
        sub={`${d.telN} hotels have a published Telegraph review score. These are the ones where the critic and guests disagree most.`}>
        <View style={gridStyle}>
          {[...d.telOver.slice(0, 3).map((t) => ({ t, over: true })), ...d.telUnder.slice(0, 3).map((t) => ({ t, over: false }))].map(({ t, over }) => (
            <View key={t.id} style={styles.idea}>
              <Text style={styles.tag}>{over ? 'Telegraph rates it higher' : 'Guests rate it higher'}</Text>
              <Text style={styles.ideaTitle}>
                <Link id={t.id} name={t.name} />
              </Text>
              <Text style={styles.small}>
                Telegraph <Text style={styles.bold}>{t.t}</Text> · Guests <Text style={styles.accentBold}>{t.g}</Text> from {n(t.rc)} reviews
              </Text>
            </View>
          ))}
        </View>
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
                <Text style={styles.bigNum}>{fmt(x.median)}</Text>
                <Text style={styles.small}>
                  typical guest score · {x.n} hotels · middle half {fmt(x.q1)}–{fmt(x.q3)}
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
          <View key={w.brand} style={styles.waterRow}>
            <Text style={[styles.bold, { width: 120 }]} numberOfLines={1}>
              {w.brand}
            </Text>
            <View style={styles.waterTrack}>
              <View style={{ height: '100%', width: `${w.pct}%`, borderRadius: 99, backgroundColor: w.pct >= 90 ? '#16A34A' : w.pct >= 70 ? '#F59E0B' : '#DC2626' }} />
            </View>
            <Text style={styles.small}>
              {w.pct}% <Text style={styles.muted}>{t('of {0}', { 0: w.n })}</Text>
            </Text>
          </View>
        ))}
        <Note>
          Where guests pay or are rationed:{' '}
          {d.waterCharged.length
            ? d.waterCharged.map((w, i) => (
                <Text key={w.id}>
                  {i ? ' · ' : ''}
                  <Link id={w.id} name={w.name} /> <Text style={styles.muted}>({w.status.toLowerCase()})</Text>
                </Text>
              ))
            : 'none found'}
        </Note>
      </Panel>

      {d.year ? null : bestValue}

      <Panel eyebrow="For hotels" title="Run a hotel? Ask us for your full comparison."
        sub="How guests rate you against the hotels next door, the critics and others at your price. Hotels can't pay to change a score.">
        <PressableBounce wrapStyle={{ alignSelf: 'flex-start' }} accessibilityRole="button" style={styles.cta} onPress={() => openExternalUrl('mailto:hello@uncharteditinerary.com?subject=StayOdds%20hotel%20comparison')}>
          <Text style={styles.ctaText}>Get in touch</Text>
        </PressableBounce>
      </Panel>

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
    </InsightsColWidthContext.Provider>
    </InsightsDarkContext.Provider>
  );
}

function Panel({ eyebrow, title, sub, children, link: linkOverride, plain }: { eyebrow: string; title: string; sub: string; children: React.ReactNode; link?: string; plain?: boolean }) {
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
  return (
    <View style={[styles.panelWrap, colWidth ? { width: colWidth } : { width: '100%' }]}>
      <ViewShot ref={shotRef} options={{ format: 'png', quality: 1, result: 'tmpfile', width: 1080 }} style={styles.panel}>
        <View style={styles.shareBrand}>
          <View style={styles.shareBrandLeft}>
            <Image source={require('../../../assets/images/stayodds-logo-white.png')} style={styles.shareLogo} />
            <Text style={styles.shareBrandText} numberOfLines={1}>
              StayOdds<Text style={{ color: '#E8501A' }}>.</Text>
            </Text>
          </View>
          <Text style={styles.shareKicker} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {t(plain ? 'STAYODDS INSIGHTS' : 'GUEST INSIGHTS')}
          </Text>
        </View>
        <Text style={styles.eyebrow}>{t(eyebrow)}</Text>
        <Text style={styles.h2}>{t(title)}</Text>
        <Text style={styles.sub}>{t(sub)}</Text>
        <View style={{ gap: 10 }}>{children}</View>
        <Text style={styles.shareFoot}>
          stayodds.com/insights{plain ? '' : ` · ${t('Guest scores from 20+ reviews')}`}
        </Text>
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

/** Dot + range rows (the website's range charts): thin line = best to worst, thick bar = middle half, dot = median. */
function RangeRows({ rows, min }: { rows: { label: string; stat: RangeStat; logo?: string; detail?: string }[]; min: number }) {
  const { styles } = useInsightsStyles();
  const [openRow, setOpenRow] = useState<string | null>(null);
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - min) / (100 - min)) * 100));
  return (
    <View style={{ gap: 2 }}>
      <View style={styles.rrAxis}>
        <Text style={styles.muted}>{min}</Text>
        <Text style={styles.muted}>guest score</Text>
        <Text style={styles.muted}>100</Text>
      </View>
      {rows.map((r) => (
        <Pressable accessibilityRole="button" key={r.label} onPress={() => setOpenRow(openRow === r.label ? null : r.label)} style={styles.rrRow}>
          <View style={styles.rrLabelRow}>
            {r.logo ? <Image source={resolveBrandLogoSource(r.logo, SITE_URL + r.logo) || { uri: SITE_URL + r.logo }} style={styles.rrLogo} contentFit="contain" cachePolicy="memory-disk" /> : null}
            <Text style={styles.rrLabel} numberOfLines={1}>
              {r.label}
            </Text>
            <Text style={styles.rrValue}>
              {fmt(r.stat.median)} <Text style={styles.muted}>· {r.stat.n}</Text>
            </Text>
          </View>
          <View style={styles.rrTrack}>
            {r.stat.min != null && r.stat.max != null ? (
              <View style={[styles.rrThin, { left: `${pos(r.stat.min)}%`, right: `${100 - pos(r.stat.max)}%` }]} />
            ) : null}
            <View style={[styles.rrThick, { left: `${pos(r.stat.q1)}%`, right: `${100 - pos(r.stat.q3)}%` }]} />
            <View style={[styles.rrDot, { left: `${pos(r.stat.median)}%` }]} />
          </View>
          {openRow === r.label ? (
            <Text style={styles.small}>
              Typical {fmt(r.stat.median)}/100 · middle half {fmt(r.stat.q1)}–{fmt(r.stat.q3)}
              {r.stat.min != null ? ` · range ${r.stat.min}–${r.stat.max}` : ''} · {r.stat.n} hotels
              {r.detail ? `\n${r.detail}` : ''}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

function makeStyles(isDark: boolean) {
  const pageBg = isDark ? dkTone('#12100E') : '#EFE6DA';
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
    contentTwoCol: { maxWidth: 1400, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', rowGap: 16, columnGap: 14 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: pageBg },
    header: { gap: 6 },
    eyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.3, textTransform: 'uppercase', color: deep },
    h1: { fontSize: 27, fontWeight: '900', color: ink, letterSpacing: -0.5, lineHeight: 31 },
    h2: { fontSize: 19, fontWeight: '800', color: ink, lineHeight: 24 },
    sub: { fontSize: 14, color: body, lineHeight: 20 },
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
    bTitle: { fontSize: 14.5, fontWeight: '700', color: ink },
    bTag: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, backgroundColor: subSurface, color: deep, overflow: 'hidden', borderWidth: 1, borderColor: borderSoft },
    bBar: { width: 58, height: 9, borderRadius: 999, backgroundColor: barTrack, overflow: 'hidden', borderWidth: 1, borderColor: borderSoft },
    bBarFill: { height: 9, borderRadius: 999, backgroundColor: accent },
    bVal: { width: 40, textAlign: 'right', fontWeight: '900', fontSize: 14.5, color: deep },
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
    small: { fontSize: 12.5, color: body, lineHeight: 18 },
    muted: { fontSize: 12, color: muted },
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
    ideaTitle: { fontSize: 15.5, fontWeight: '800', color: ink },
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
    foot: { fontSize: 12, color: muted, lineHeight: 18 },
    rrAxis: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
    rrRow: { paddingVertical: 6, gap: 4 },
    rrLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rrLogo: { width: 28, height: 18 },
    rrLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: ink },
    rrValue: { fontSize: 13, fontWeight: '800', color: accent },
    rrTrack: { height: 16, justifyContent: 'center' },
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
          style={{ backgroundColor: Colors.accent, borderRadius: 999, paddingHorizontal: 22, paddingVertical: 12 }}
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

/** price against quality: a bar either side of zero (green above its price level, orange below) */
function VRow({ rank, title, sub, price, vs, onPress }: { rank?: number; title: string; sub?: string; price: number; vs: number; onPress?: () => void }) {
  const { styles, isDark } = useInsightsStyles();
  const w = Math.min(50, (Math.abs(vs) / 6) * 50);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!onPress} style={styles.bRowItem}>
      <Text style={styles.bRank}>{rank ?? ''}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.bTitle, onPress && { color: isDark ? '#FF8454' : Colors.accentDark }]} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={styles.muted}>{sub}</Text> : null}
      </View>
      <Text style={[styles.muted, { width: 58, textAlign: 'right', fontWeight: '700' }]}>{gbp(price)}</Text>
      <View style={styles.dvTrack}>
        <View style={styles.dvMid} />
        <View style={[styles.dvFill, vs >= 0 ? { left: '50%', backgroundColor: '#1F8A4C' } : { right: '50%', backgroundColor: '#E8501A' }, { width: `${w}%` }]} />
      </View>
      <Text style={styles.bVal}>{sgn(vs)}</Text>
    </Pressable>
  );
}
const ordn = (x: number) => ordinal(x);
const hotelsWord = (k: number) => `${k} ${k === 1 ? 'hotel' : 'hotels'}`;

function BrandStoryLogo({ uri, label }: { uri: string; label: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [uri]);
  const words = label.replace(/[^A-Za-z0-9\s&]/g, '').trim().split(/\s+/).filter(Boolean);
  const initials = !words.length ? 'H' : words.length === 1 ? words[0].slice(0, 2).toUpperCase() : (words[0][0] + words[1][0]).toUpperCase();
  const src = resolveBrandLogoSource(uri, uri);
  if (failed || !src) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#1D1916', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 13, fontWeight: '900', color: '#FF8C5A', letterSpacing: 0.5 }}>{initials}</Text>
      </View>
    );
  }
  return (
    <Image
      source={src}
      style={{ width: 42, height: 42 }}
      contentFit="contain"
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

function BrandTabs({ index, value, onChange }: { index: BrandIndex; value: string; onChange: (k: string) => void }) {
  // Same as stayodds.com (layout B): one row of all hotels, the groups and the biggest brands, then
  // "All N brands", which opens a sheet listing every brand with search.
  const { styles, isDark } = useInsightsStyles();
  const { width } = useWindowDimensions();
  const showTop = width >= 700;
  const sheetTop = useSheetTop();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const top = index.order.slice(0, 4);
  const chip = (k: string, label: string, n?: number) => {
    const on = value === k;
    return (
      <PressableBounce scaleTo={0.94} key={k} onPress={() => onChange(k)} style={[styles.bChip, on && styles.bChipOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
        <Text style={[styles.bChipText, on && { color: '#FFFFFF' }]}>{label}</Text>
        {n ? <Text style={[styles.bChipN, on && { color: '#FFFFFF' }]}>{n}</Text> : null}
      </PressableBounce>
    );
  };
  const pickedOutside = value !== 'all' && index.tabs[value] && index.tabs[value].kind === 'brand' && (!showTop || !top.includes(value));
  const all = [...index.order].sort((x, y) => index.tabs[x].name.localeCompare(index.tabs[y].name));
  const shown = q.trim() ? all.filter((k) => index.tabs[k].name.toLowerCase().includes(q.trim().toLowerCase())) : all;
  const storyKeys = ['all', ...index.groups, ...top, ...(pickedOutside ? [value] : [])];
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
  return (
    <View style={{ width: '100%', marginBottom: 14 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 4, paddingRight: 8 }}>
        {storyKeys.map((k) => {
          const on = value === k;
          const isAll = k === 'all';
          const tabMeta = !isAll ? index.tabs[k] : null;
          const label = isAll ? t('All') : (tabMeta?.name || k).replace(' (all brands)', '');
          const cnt = tabMeta?.n;
          const logoUri = !isAll ? logoForKey(k) : null;
          return (
            <Pressable
              key={k}
              onPress={() => onChange(k)}
              style={{ alignItems: 'center', width: 68 }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <View
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 29,
                  padding: 3,
                  borderWidth: on ? 2.5 : 2,
                  borderColor: on ? '#E8501A' : isDark ? dkTone('#3A322B') : '#E2D3C3',
                  backgroundColor: isAll ? '#1D1916' : '#FFFFFF',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {isAll ? (
                  <Ionicons name="globe-outline" size={24} color="#FF8C5A" />
                ) : (
                  <BrandStoryLogo uri={logoUri!} label={label} />
                )}
              </View>
              <Text
                style={{
                  marginTop: 5,
                  fontSize: 11,
                  fontWeight: on ? '800' : '700',
                  color: on ? '#E8501A' : isDark ? '#F5F2EC' : '#1B1A17',
                  textAlign: 'center',
                }}
                // "Ritz-Carlton" and "Four Seasons" were cut to "Ritz-Cart…" (QA 12 Dec 2026, iPad): two lines
                numberOfLines={2}
              >
                {label}
              </Text>
              {cnt ? (
                <Text style={{ fontSize: 11, fontWeight: '600', color: isDark ? '#9E948A' : '#6B6257' }}>
                  {cnt}
                </Text>
              ) : null}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => { setQ(''); setOpen(true); }}
          style={{ alignItems: 'center', width: 68 }}
          accessibilityRole="button"
        >
          <View
            style={{
              width: 58,
              height: 58,
              borderRadius: 29,
              borderWidth: 2,
              borderColor: '#E8501A',
              backgroundColor: '#FFEFE4',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '900', color: '#E8501A' }}>+{index.order.length}</Text>
          </View>
          <Text
            style={{
              marginTop: 5,
              fontSize: 11,
              fontWeight: '800',
              color: '#E8501A',
              textAlign: 'center',
            }}
            numberOfLines={1}
          >
            {t('All brands')}
          </Text>
        </Pressable>
      </ScrollView>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={[styles.bSheet, sheetTop ? { paddingTop: sheetTop } : null]}>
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
                <Text style={[styles.bTitle, value === k && { color: isDark ? '#FF8454' : '#C2410C' }]}>{index.tabs[k].name}</Text>
                <Text style={styles.bChipN}>{index.tabs[k].n}</Text>
              </Pressable>
            ))}
            {!shown.length ? <Text style={[styles.sub, { padding: 16 }]}>{t('No brand matches that.')}</Text> : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function BRow({ rank, title, sub, value, score, onPress, chips, onFirstChip }: { rank?: number; title: string; sub?: string; value: string; score: number; onPress?: () => void; chips?: string[]; onFirstChip?: () => void }) {
  const { styles, isDark } = useInsightsStyles();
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
          <View style={styles.bStat}><Text style={styles.bStatBig}>{fmt1(d.median)}</Text><Text style={styles.muted}>typical guest score ({hotelsWord(d.n)})</Text></View>
          {d.place ? <View style={styles.bStat}><Text style={styles.bStatBig}>{ordn(d.place.rank)}</Text><Text style={styles.muted}>of {d.place.of} brands on StayOdds</Text></View> : null}
          <View style={styles.bStat}><Text style={styles.bStatBig}>{d.min}–{d.max}</Text><Text style={styles.muted}>lowest to highest-rated hotel</Text></View>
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
          <BRow title={`${t('Best value')}: ${d.value.best.name}`} sub={`Guests ${d.value.best.g} · from ${gbp(d.value.best.gbp)}`} onPress={() => open(d.value!.best.id)} score={d.value.best.g} value={sgn(d.value.best.vs)} />
          <BRow title={`${t('Least for the money')}: ${d.value.worst.name}`} sub={`Guests ${d.value.worst.g} · from ${gbp(d.value.worst.gbp)}`} onPress={() => open(d.value!.worst.id)} score={d.value.worst.g} value={sgn(d.value.worst.vs)} />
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
          {d.members.map((m, i) => <BRow key={m.brand} rank={i + 1} title={m.brand} sub={`${hotelsWord(m.n)} · ${m.min}–${m.max}`} score={m.median} value={fmt1(m.median)} />)}
        </Panel>
      ) : null}
      <Panel link={link} eyebrow="Every hotel" title={`Every ${nm} hotel, ranked by guests`} sub="Guest score out of 100, with where each ranks among StayOdds hotels in its area.">
        {shown.map((h, i) => (
          <BRow key={h.id} rank={i + 1} title={h.name} onPress={() => open(h.id)}
            sub={`${h.where} · ${n(h.rc)} reviews${group ? ` · ${h.brand}` : ''}`}
            chips={[...(h.local ? [`${ordn(h.local.rank)} of ${h.local.of} in ${h.local.in}`] : []), ...(h.awards || []).map(awardText).filter(Boolean), ...(h.ours != null ? [`Our stay ${h.ours}`] : [])]}
            onFirstChip={h.local ? () => openList(h.id) : undefined}
            score={h.g} value={String(h.g)} />
        ))}
        {!all && d.hotels.length > 15 ? (
          <PressableBounce scaleTo={0.94} wrapStyle={{ alignSelf: 'flex-start', marginTop: 8 }} accessibilityRole="button" onPress={() => setAll(true)} style={[styles.bMore, { marginTop: 0 }]}><Text style={styles.bChipText}>Show all {d.hotels.length} hotels</Text></PressableBounce>
        ) : null}
      </Panel>
      {d.countries.length >= 2 ? (
        <Panel link={link} eyebrow="Destinations" title={`Where ${nm} guests are happiest`} sub="Typical guest score by country (countries with 2 or more rated hotels).">
          {d.countries.map((c, i) => <BRow key={c.country} rank={i + 1} title={c.country} sub={hotelsWord(c.n)} score={c.median} value={fmt1(c.median)} />)}
        </Panel>
      ) : null}
      {d.bands.length >= 2 ? (
        <Panel link={link} eyebrow="Price and value" title={`Does a pricier ${nm} mean happier guests?`} sub="Typical guest score at each price level (what a night usually costs over a year).">
          {d.bands.map((b) => <BRow key={b.band} title={b.band} sub={hotelsWord(b.n)} score={b.median} value={fmt1(b.median)} />)}
        </Panel>
      ) : null}
      {beaten.length ? (
        <Panel link={link} eyebrow="Local rivals" title={`Where a nearby hotel beats ${nm}`} sub={`${d.beaten.length} of ${d.n} ${nm} hotels have a hotel nearby, at the same price or less, that guests rate at least 2 points higher. The biggest gaps:`}>
          {beaten.map((h) => (
            <BRow key={h.id} title={`${h.name} ${h.g}`} sub={`Beaten by ${h.beaten!.name} ${h.beaten!.g}`} onPress={() => open(h.beaten!.id)} score={h.beaten!.g} value={`+${h.beaten!.g - h.g}`} />
          ))}
        </Panel>
      ) : null}
      {d.ours.length ? (
        <Panel link={link} eyebrow="Our stays vs guests" title={`The ${nm} hotels we filmed`} sub="Our own score from the stay next to the guests' score.">
          {d.ours.map((h, i) => <BRow key={h.id} rank={i + 1} title={h.name} onPress={() => open(h.id)} sub={`Guests ${h.g} · us ${h.ours}`} score={h.ours!} value={`${h.ours! - h.g > 0 ? '+' : ''}${h.ours! - h.g}`} />)}
        </Panel>
      ) : null}
      {d.tel.length ? (
        <Panel link={link} eyebrow="The critics" title={`The Telegraph vs guests on ${nm}`} sub="The Telegraph's score (out of 10, shown ×10) next to the guests'.">
          {d.tel.map((h, i) => <BRow key={h.id} rank={i + 1} title={h.name} onPress={() => open(h.id)} sub={`Guests ${h.g} · Telegraph ${h.tel! / 10}/10`} score={h.tel!} value={`${h.tel! - h.g > 0 ? '+' : ''}${h.tel! - h.g}`} />)}
        </Panel>
      ) : null}
    </>
  );
}
