import { facePhoto } from '../lib/photoSharp';
import { photoBox } from '../lib/floatBox';
import { LaptopPhoto, LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from '../components/SafeImage';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { BrandPlate } from '../components/BrandPlate';
import { Modal } from '../components/FadeModal';
import { FullTop, Group, LineRow, type PageTab } from '../components/FullPage';
import { PressableBounce } from '../components/Motion';
import { FullFrame, SearchField, useDeepOrange, useRoom } from '../components/SmallPageParts';
import { SmoothShade } from '../components/SmoothShade';
import { Text } from '../lib/TText';
import { lightImpact } from '../lib/haptics';
import { withSimple } from '../components/SimplePages';
import { SimpleBrands } from '../components/SimplePagesMore';
import { t } from '../lib/i18n';
import { useAdaptiveLayout } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { CARD_PHOTO_ASSETS, resolveBrandLogoSource, resolveHotelPhotoSource } from '../lib/bundledMedia';
import { todayIso, useGuideMoney, usePriceYearFile } from '../lib/priceYear';
import { hotelYear, spread } from '../lib/priceYearMath';
import { SITE_URL } from '../lib/siteInsights';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';
import { brandLogoSource } from '../lib/widgetSync';

const SLUG_MAP: Record<string, string> = {
  accor: 'accor',
  hilton: 'hilton-honors',
  hyatt: 'world-of-hyatt',
  ihg: 'ihg-one-rewards',
  marriott: 'marriott-bonvoy',
  'four seasons': 'four-seasons',
  'the ritz-carlton': 'ritz-carlton',
  'ritz-carlton': 'ritz-carlton',
  'st. regis': 'st-regis',
  'mandarin oriental': 'mandarin-oriental',
  aman: 'aman',
  rosewood: 'rosewood',
  bulgari: 'bulgari-hotels',
  'park hyatt': 'park-hyatt',
  'six senses': 'six-senses',
  belmond: 'belmond',
  'one&only': 'oneandonly',
  'waldorf astoria': 'waldorf-astoria',
  'fairmont': 'fairmont',
  'raffles': 'raffles',
  'peninsula': 'the-peninsula',
  'the peninsula': 'the-peninsula',
  'shangri-la': 'shangri-la',
  'oberoi': 'oberoi',
  'auberge': 'auberge-resorts',
  'capella': 'capella',
  'banyan tree': 'banyan-tree',
  'edition': 'edition',
  'w hotels': 'w-hotels',
  'conrad': 'conrad',
  'intercontinental': 'intercontinental',
  'sofitel': 'sofitel',
  'kempinski': 'kempinski',
  'jumeirah': 'jumeirah',
  'anantara': 'anantara',
};

function brandSlug(name: string): string {
  const lower = name.trim().toLowerCase();
  return (
    SLUG_MAP[lower] ||
    lower
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  );
}

function logoUriForBrand(name: string): string {
  return `${SITE_URL}/assets/brand-logos/${brandSlug(name)}.png`;
}

type Brand = { name: string; count: number; median: number | null; /** its best scoring hotel with a photo of its own */ face: Hotel };
type Sort = 'big' | 'best' | 'price';
const TABS: PageTab<Sort>[] = [
  { k: 'big', n: 'Biggest' },
  { k: 'best', n: 'Best rated' },
  { k: 'price', n: 'Price' },
];

/** The brand's logo on its white plate; one we only have online comes from our site, and none leaves the photo clear. */
function BrandLogo({ name, height, maxWidth }: { name: string; height: number; maxWidth: number }) {
  const [failed, setFailed] = useState(false);
  if (brandLogoSource(name)) return <BrandPlate brand={name} height={height} maxWidth={maxWidth} />;
  const src = resolveBrandLogoSource(brandSlug(name), logoUriForBrand(name));
  if (failed || !src) return null;
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
      <Image source={src} style={{ width: Math.min(maxWidth, height * 3), height }} contentFit="contain" cachePolicy="memory-disk" onError={() => setFailed(true)} />
    </View>
  );
}

function BrandsScreen() {
  const { hotels } = useStayOdds();
  const { colors } = useThemeColors();
  const { horizontalPadding } = useAdaptiveLayout();
  const [room, onRoom] = useRoom();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Sort>('big');
  const [picked, setPicked] = useState<Brand | null>(null);

  const brands = useMemo(() => {
    const map = new Map<string, { hotels: Hotel[]; scores: number[]; top: number; face: Hotel }>();
    for (const h of hotels) {
      const b = (h.brand || '').trim();
      if (!b || b.toLowerCase() === 'independent') continue;
      const odds = computeStayOdds(h).greatStayOdds;
      const cur = map.get(b) || { hotels: [], scores: [], top: -1, face: h };
      cur.hotels.push(h);
      if (odds != null) cur.scores.push(odds);
      if ((h.thumbnail || CARD_PHOTO_ASSETS[h.id]) && (odds ?? 0) > cur.top) {
        cur.top = odds ?? 0;
        cur.face = h;
      }
      map.set(b, cur);
    }
    return Array.from(map, ([name, x]): Brand => {
      const sorted = [...x.scores].sort((a, b) => a - b);
      return { name, count: x.hotels.length, median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, face: x.face };
    })
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count || (b.median ?? 0) - (a.median ?? 0));
  }, [hotels]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle ? brands.filter((x) => x.name.toLowerCase().includes(needle)) : brands;
    return tab === 'best' ? [...list].sort((a, b) => (b.median ?? -1) - (a.median ?? -1) || b.count - a.count) : list;
  }, [brands, q, tab]);

  const props = {
    brands: shown,
    room: Math.min(room, 1240) - horizontalPadding * 2,
    edge: horizontalPadding,
    onPick: (b: Brand) => { lightImpact(); setPicked(b); },
    head: (
      <View style={{ gap: 14, paddingBottom: 14 }}>
        <FullTop page="brands" title="Brands" tabs={TABS} value={tab} onChange={setTab} edge={horizontalPadding} style={{ paddingBottom: 0 }} />
        <SearchField value={q} onChange={setQ} placeholder={t('Four Seasons, Aman, Hyatt')} label={t('Search brands')} />
        <Text style={{ fontSize: 15, lineHeight: 20, color: colors.inkSecondary, marginTop: -4 }}>{t('The % is the usual StayOdds score of its hotels')}</Text>
      </View>
    ),
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }} onLayout={onRoom}>
      <FullFrame />
      {/* the prices are read only when their tab is open */}
      {tab === 'price' ? <PricedBrands {...props} /> : <BrandGrid {...props} />}
      <BrandActions brand={picked} onClose={() => setPicked(null)} />
    </View>
  );
}

type GridProps = { brands: Brand[]; room: number; edge: number; onPick: (b: Brand) => void; head: React.ReactElement; /** a usual night, by brand */ prices?: Map<string, string>; foot?: React.ReactElement };

function BrandGrid({ brands, room, edge, onPick, head, prices, foot }: GridProps) {
  const { colors } = useThemeColors();
  const cols = Math.min(5, Math.max(2, Math.floor((room + 12) / 212)));
  const w = Math.floor((room - 12 * (cols - 1)) / cols);
  // half folded like a laptop: the first brand stands in the top half
  const lap = useLaptop();
  const best = brands[0];
  const face = best ? facePhoto(best.face) : undefined;
  const rows = useMemo(() => {
    const list = lap.on ? brands.slice(1) : brands;
    return Array.from({ length: Math.ceil(list.length / cols) }, (_, i) => list.slice(i * cols, i * cols + cols));
  }, [brands, cols, lap.on]);
  return (
    <>
    <FlatList
      style={lap.body}
      data={rows}
      keyExtractor={(r) => r[0].name}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      initialNumToRender={5}
      windowSize={7}
      contentContainerStyle={{ paddingHorizontal: edge, paddingTop: 8, paddingBottom: 44, width: '100%', maxWidth: 1240, alignSelf: 'center' }}
      ListHeaderComponent={head}
      ListEmptyComponent={brands.length || foot ? undefined : <Text style={{ color: colors.inkSecondary, textAlign: 'center', padding: 24, fontSize: 16 }}>{t('Nothing matches that search.')}</Text>}
      ListFooterComponent={foot}
      renderItem={({ item }) => (
        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
          {item.map((b) => <BrandCard key={b.name} b={b} w={w} price={prices?.get(b.name)} onPress={() => onPick(b)} />)}
        </View>
      )}
    />
    <LaptopTop lap={lap}>
      {best ? <LaptopPhoto key={best.name} title={best.name} sub={[prices?.get(best.name) ? `${t('A usual night')}: ${prices.get(best.name)}` : t('{0} hotels', { 0: best.count }), best.median != null ? `${best.median}%` : ''].filter(Boolean).join(' · ')} photo={face?.source} tiny={face?.placeholder} logo={<BrandLogo name={best.name} height={28} maxWidth={150} />} onPress={() => onPick(best)} />
        : <LaptopPlace k="maldives" />}
    </LaptopTop>
    </>
  );
}

/** A real hotel of the brand, its logo, how many it has and how many guests loved their stay. */
function BrandCard({ b, w, price, onPress }: { b: Brand; w: number; price?: string; onPress: () => void }) {
  const { colors, isDark } = useThemeColors();
  const orange = useDeepOrange();
  const photo = resolveHotelPhotoSource(b.face.id, b.face.thumbnail);
  const count = t('{0} hotels', { 0: b.count });
  const pct = b.median != null ? <Text style={{ fontSize: 23, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5, color: orange }} maxFontSizeMultiplier={1.3}>{b.median}%</Text> : null;
  return (
    <PressableBounce
      scaleTo={0.97}
      wrapStyle={{ width: w }}
      style={[st.card, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#EADDCD' }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[b.name, count, b.median != null ? `${b.median}%` : '', price ? `${t('A usual night')}: ${price}` : ''].filter(Boolean).join(', ')}
    >
      <View style={{ height: Math.round(Math.min(170, w * 0.66)), backgroundColor: '#2A2622', justifyContent: 'flex-end', padding: 9 }}>
        {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <SmoothShade stops={[[0, 0], [0.5, 0], [1, 0.45]]} />
        <BrandLogo name={b.name} height={26} maxWidth={Math.min(130, w - 48)} />
      </View>
      <View style={{ flexGrow: 1, padding: 12, paddingTop: 10, justifyContent: 'space-between', gap: 4 }}>
        <Text style={{ fontSize: 16.5, lineHeight: 21, fontWeight: '800', color: colors.inkPrimary }}>{b.name}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 8 }}>
          {price ? (
            <>
              <View style={{ flexShrink: 1 }}>
                <Text style={{ fontSize: 13, lineHeight: 17, color: colors.inkSecondary }}>{t('A usual night')}</Text>
                <Text style={{ fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4, color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{price}</Text>
              </View>
              {b.median != null ? <Text style={{ fontSize: 17, lineHeight: 25, fontWeight: '800', color: orange }} maxFontSizeMultiplier={1.3}>{b.median}%</Text> : null}
            </>
          ) : (
            <>
              <Text style={{ flexShrink: 1, fontSize: 14.5, lineHeight: 21, color: colors.inkSecondary }}>{count}</Text>
              {pct}
            </>
          )}
        </View>
      </View>
    </PressableBounce>
  );
}

// the same as "What each brand costs" (app/brand-prices.tsx), so both pages give one figure: the middle hotel's usual
// night, for brands with five or more priced hotels, and a brand written two ways counted once
const MIN_HOTELS = 5;
const SAME: Record<string, string> = {
  'Leading Hotels of the World': 'Leading Hotels',
  'Auberge Resorts': 'Auberge Resorts Collection',
  'Hyatt / Park Hyatt': 'Park Hyatt',
  'Accor / Raffles': 'Raffles',
  'IHG / Six Senses': 'Six Senses',
};

/** The lowest usual price first. Brands without enough prices are left out rather than guessed. */
function PricedBrands(props: GridProps) {
  const router = useRouter();
  const { colors } = useThemeColors();
  const { hotels } = useStayOdds();
  const { file, done } = usePriceYearFile();
  const money = useGuideMoney();
  const mids = useMemo(() => {
    const by = new Map<string, number[]>();
    if (!file) return new Map<string, number>();
    const today = todayIso();
    for (const h of hotels) {
      const raw = (h.brand || '').trim();
      const y = raw ? hotelYear(file, h.id, today) : null;
      if (y) by.set(SAME[raw] ?? raw, [...(by.get(SAME[raw] ?? raw) ?? []), y.usual]);
    }
    return new Map([...by].filter(([, v]) => v.length >= MIN_HOTELS).map(([k, v]) => [k, spread(v).mid] as const));
  }, [file, hotels]);
  const mid = (b: Brand) => mids.get(SAME[b.name] ?? b.name);
  const ready = Boolean(money && mids.size);
  const list = ready ? props.brands.filter((b) => mid(b) != null).sort((a, b) => (mid(a) as number) - (mid(b) as number)) : [];
  const prices = new Map(money ? list.map((b) => [b.name, money(mid(b) as number)] as const) : []);
  return (
    <BrandGrid
      {...props}
      brands={list}
      prices={prices}
      head={
        <View>
          {props.head}
          <Group style={{ marginBottom: 14 }}><LineRow icon="cash-outline" title={t('What each brand costs')} sub={t('Usual prices, brand by brand')} onPress={() => router.push('/brand-prices' as never)} /></Group>
        </View>
      }
      foot={
        ready ? undefined : (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            {done && !file ? <Text style={{ fontSize: 16, color: colors.inkSecondary, textAlign: 'center' }}>{t('Prices could not load. Check your connection and open this page again.')}</Text> : <ActivityIndicator color={colors.accent} />}
          </View>
        )
      }
    />
  );
}

/** What to see of the brand you tapped: its figures, its prices or its hotels. */
function BrandActions({ brand, onClose }: { brand: Brand | null; onClose: () => void }) {
  const router = useRouter();
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const go = (to: unknown) => {
    onClose();
    router.push(to as never);
  };
  const photo = brand ? resolveHotelPhotoSource(brand.face.id, brand.face.thumbnail) : undefined;
  return (
    <Modal visible={Boolean(brand)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} style={{ flex: 1, backgroundColor: 'rgba(18,15,13,0.56)', justifyContent: 'center', alignItems: 'center', padding: 20, paddingLeft: 20 + (insets.left > 40 ? insets.left : 0), paddingRight: 20 + (insets.right > 40 ? insets.right : 0) }} onPress={onClose}>
        {brand ? (
          <Pressable accessible={false} onPress={() => {}} style={{ width: '100%', maxWidth: 420, backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderRadius: 26, overflow: 'hidden' }}>
            <View style={{ minHeight: 170, backgroundColor: '#2A2622', justifyContent: 'space-between', padding: 16 }}>
              {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
              <SmoothShade stops={[[0, 0], [0.3, 0], [1, 1]]} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', minHeight: 44 }}>
                <BrandLogo name={brand.name} height={28} maxWidth={150} />
                <PressableBounce onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ marginLeft: 'auto', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,16,13,0.62)' }}>
                  <Ionicons name="close" size={21} color="#FFFFFF" />
                </PressableBounce>
              </View>
              <View style={{ marginTop: 28 }}>
                <Text style={{ fontSize: 24, lineHeight: 29, fontWeight: '800', color: '#FFFFFF' }}>{brand.name}</Text>
                <Text style={{ fontSize: 15.5, lineHeight: 21, fontWeight: '600', color: '#FFFFFF' }}>{[t('{0} hotels', { 0: brand.count }), brand.median != null ? `${brand.median}%` : ''].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>
            <LineRow icon="bed-outline" title={t('Browse Brand Hotels')} onPress={() => go({ pathname: '/(tabs)/(explore)/explore', params: { q: brand.name } })} />
            <View style={{ height: StyleSheet.hairlineWidth, marginHorizontal: 14, backgroundColor: colors.border }} />
            <LineRow icon="bar-chart-outline" title={t('View Brand Insights')} onPress={() => go(`${routes.insights()}?brand=${encodeURIComponent(brandSlug(brand.name))}`)} />
            <View style={{ height: StyleSheet.hairlineWidth, marginHorizontal: 14, backgroundColor: colors.border }} />
            <LineRow icon="cash-outline" title={t('What each brand costs')} onPress={() => go('/brand-prices')} />
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const st = StyleSheet.create({
  card: { flexGrow: 1, borderRadius: 20, overflow: 'hidden', ...photoBox },
});

export default withSimple('brands', BrandsScreen, SimpleBrands, undefined, true);
