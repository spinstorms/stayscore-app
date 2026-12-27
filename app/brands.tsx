import { Ionicons } from '../lib/SystemIcon';
import { Image } from '../components/SafeImage';
import { Stack, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from '../components/FadeModal';
import { Text, TextInput } from '../lib/TText';
import { lightImpact } from '../lib/haptics';
import { FullPageBar } from '../components/SimplePageBar';
import { withSimple } from '../components/SimplePages';
import { SimpleBrands } from '../components/SimplePagesMore';
import { t } from '../lib/i18n';
import { useAdaptiveLayout, useSideInsetStyle } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { resolveBrandLogoSource } from '../lib/bundledMedia';
import { SITE_URL } from '../lib/siteInsights';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { routes } from '../lib/nav';
import { dkTone } from '../lib/appearance';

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

function BrandCircleLogo({ name }: { name: string }) {
  const [failed, setFailed] = useState(false);
  const words = name.replace(/[^A-Za-z0-9\s&]/g, '').trim().split(/\s+/).filter(Boolean);
  const initials = !words.length ? 'H' : words.length === 1 ? words[0].slice(0, 2).toUpperCase() : (words[0][0] + words[1][0]).toUpperCase();
  const src = resolveBrandLogoSource(brandSlug(name), logoUriForBrand(name));
  return (
    <View style={styles.logoRing}>
      {failed || !src ? (
        <View style={styles.monoCircle}>
          <Text style={styles.monoText}>{initials}</Text>
        </View>
      ) : (
        <Image
          source={src}
          style={styles.logoImg}
          contentFit="contain"
          cachePolicy="memory-disk"
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

function BrandsScreen() {
  const router = useRouter();
  const { hotels } = useStayOdds();
  const { isDark } = useThemeColors();
  const { horizontalPadding, isSplitScreen, width } = useAdaptiveLayout();
  const sidePadding = useSideInsetStyle();
  const [q, setQ] = useState('');
  const [pickedBrand, setPickedBrand] = useState<{ name: string; count: number; median: number | null } | null>(null);

  const brandRows = useMemo(() => {
    const map = new Map<string, { name: string; count: number; scores: number[]; topId: string; topOdds: number; thumb?: string }>();
    for (const h of hotels) {
      const b = (h.brand || '').trim();
      if (!b || b.toLowerCase() === 'independent') continue;
      const odds = computeStayOdds(h).greatStayOdds;
      const cur = map.get(b) || { name: b, count: 0, scores: [], topId: h.id, topOdds: -1, thumb: h.thumbnail };
      cur.count += 1;
      if (odds != null) {
        cur.scores.push(odds);
        if (odds > cur.topOdds) {
          cur.topOdds = odds;
          cur.topId = h.id;
          if (h.thumbnail) cur.thumb = h.thumbnail;
        }
      }
      map.set(b, cur);
    }
    const list = Array.from(map.values())
      .filter((x) => x.count >= 2)
      .map((x) => {
        const sorted = [...x.scores].sort((a, b) => a - b);
        const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
        return { ...x, median };
      })
      .sort((a, b) => b.count - a.count || (b.median ?? 0) - (a.median ?? 0));
    const needle = q.trim().toLowerCase();
    return needle ? list.filter((x) => x.name.toLowerCase().includes(needle)) : list;
  }, [hotels, q]);

  const cols = isSplitScreen || width >= 720 ? 3 : 2;
  const pageBg = isDark ? dkTone('#141210') : '#FAF6F0';
  const cardBg = isDark ? dkTone('#1F1B18') : '#FFFFFF';
  const cardBorder = isDark ? dkTone('#342B24') : '#E8DCCE';
  const ink = isDark ? '#F5F2EC' : '#1B1A17';
  const muted = isDark ? '#9E948A' : '#6B6257';

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]}>
      <Stack.Screen
        options={{
          title: t('Luxury Brands'),
          // no headerBackVisible here: at night app/_layout.tsx draws the round Back instead of the phone's own, and forcing
          // this one on as well gave two back arrows (Oliver, 26 Dec 2026)
          headerStyle: { backgroundColor: pageBg },
          headerTintColor: '#E8501A',
          headerTitleStyle: { fontWeight: '800', color: ink },
          contentStyle: { backgroundColor: pageBg, ...sidePadding },
        }}
      />
      <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 10, paddingBottom: 40, gap: 14 }}>
        <FullPageBar page="brands" noWatch />
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>STAYODDS BRANDS DIRECTORY</Text>
          <Text style={styles.heroTitle}>{t('Luxury hotel brands compared')}</Text>
          <Text style={styles.heroSub}>
            Explore {brandRows.length} global luxury brands ranked by portfolio size and real guest StayOdds.
          </Text>
          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color="rgba(255,255,255,0.65)" />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={t('Filter brands (e.g. Four Seasons, Aman, Hyatt)…')}
              placeholderTextColor="rgba(255,255,255,0.55)"
              style={styles.searchInput}
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
          </View>
        </View>

        <View style={styles.grid}>
          {brandRows.map((b) => (
            <Pressable accessibilityRole="button"
              key={b.name}
              onPress={() => {
                lightImpact();
                setPickedBrand({ name: b.name, count: b.count, median: b.median });
              }}
              style={[
                styles.card,
                {
                  width: cols === 3 ? '31.8%' : '48%',
                  backgroundColor: cardBg,
                  borderColor: cardBorder,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <BrandCircleLogo name={b.name} />
                {b.median != null ? (
                  <View style={styles.oddsBadge}>
                    <Text style={styles.oddsText}>{b.median}%</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.brandName, { color: ink }]} numberOfLines={1}>
                {b.name}
              </Text>
              <Text style={[styles.brandMeta, { color: muted }]}>
                {b.count} {b.count === 1 ? 'hotel' : 'hotels'}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <Modal visible={Boolean(pickedBrand)} transparent animationType="fade" onRequestClose={() => setPickedBrand(null)}>
        <Pressable accessibilityRole="button"
          style={{ flex: 1, backgroundColor: 'rgba(18,15,13,0.56)', justifyContent: 'center', alignItems: 'center', padding: 20 }}
          onPress={() => setPickedBrand(null)}
        >
          {pickedBrand ? (
            <Pressable accessibilityRole="button"
              onPress={() => {}}
              style={{
                width: '100%',
                maxWidth: 380,
                backgroundColor: isDark ? dkTone('#1D1916') : '#FFFFFF',
                borderColor: cardBorder,
                borderWidth: 1,
                borderRadius: 26,
                padding: 20,
                gap: 14,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <BrandCircleLogo name={pickedBrand.name} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 18, fontWeight: '900', color: ink }}>{pickedBrand.name}</Text>
                  <Text style={{ fontSize: 13, color: muted, marginTop: 2 }}>
                    {pickedBrand.count} hotels{pickedBrand.median != null ? ` · ${pickedBrand.median}% median StayOdds` : ''}
                  </Text>
                </View>
              </View>

              <View style={{ gap: 10 }}>
                <Pressable accessibilityRole="button"
                  onPress={() => {
                    const slug = brandSlug(pickedBrand.name);
                    setPickedBrand(null);
                    router.push(`${routes.insights()}?brand=${encodeURIComponent(slug)}` as never);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#1D1916',
                    borderRadius: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name="bar-chart" size={18} color="#FF8C5A" />
                    <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' }}>{t('View Brand Insights')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
                </Pressable>

                <Pressable accessibilityRole="button"
                  onPress={() => {
                    setPickedBrand(null);
                    router.push('/brand-prices' as never);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#1D1916',
                    borderRadius: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name="cash" size={18} color="#FF8C5A" />
                    <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' }}>{t('What each brand costs')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.7)" />
                </Pressable>

                <Pressable accessibilityRole="button"
                  onPress={() => {
                    const name = pickedBrand.name;
                    setPickedBrand(null);
                    router.push({ pathname: '/(tabs)/(explore)/explore', params: { q: name } } as never);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#E8501A',
                    borderRadius: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Ionicons name="bed" size={18} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' }}>{t('Browse Brand Hotels')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
                </Pressable>
              </View>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hero: {
    backgroundColor: '#1D1916',
    borderRadius: 24,
    padding: 20,
    gap: 6,
  },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: '#FF8C5A' },
  heroTitle: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4 },
  heroSub: { fontSize: 13.5, color: 'rgba(255,255,255,0.8)', lineHeight: 19 },
  searchWrap: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  logoRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E5D6C6',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 4,
  },
  logoImg: { width: 36, height: 36 },
  monoCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1D1916',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monoText: { fontSize: 12, fontWeight: '900', color: '#FF8C5A' },
  oddsBadge: { backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  oddsText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  brandName: { fontSize: 14.5, fontWeight: '800' },
  brandMeta: { fontSize: 12, fontWeight: '600' },
});

export default withSimple('brands', BrandsScreen, SimpleBrands, undefined, true);
