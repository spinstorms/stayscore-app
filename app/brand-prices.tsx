/**
 * "What each brand costs" (mock-up 4, approved by Oliver 25 Dec 2026): the middle hotel and the middle half of each
 * brand, from each hotel's usual price over the year. Brands with five or more priced hotels.
 */
import { BrandPlate } from '../components/BrandPlate';
import { facePhoto } from '../lib/photoSharp';
import type { Hotel } from '../lib/types';
import { computeStayOdds } from '../lib/scoring';
import { LaptopPhoto, LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Stack, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { PressableBounce } from '../components/Motion';
import { t } from '../lib/i18n';
import { useAdaptiveLayout, useSideInsetStyle } from '../lib/layout';
import { todayIso, useGuideMoney, usePriceYearFile } from '../lib/priceYear';
import { hotelYear, spread } from '../lib/priceYearMath';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { brandKey, brandLogoSource } from '../lib/widgetSync';

const MIN_HOTELS = 5;
/** not brands, only a way of saying there is none */
const NO_BRAND = /^(independent|boutique|boutique\s+ultra[- ]luxury|luxury\s+collection\s*&\s*boutique|other|none|unknown)$/i;

export default function BrandPricesScreen() {
  const router = useRouter();
  const { hotels } = useStayOdds();
  const { file, done } = usePriceYearFile();
  const money = useGuideMoney();
  const { colors, isDark } = useThemeColors();
  const { horizontalPadding, width } = useAdaptiveLayout();
  const side = useSideInsetStyle();
  const inner = width - side.paddingLeft - side.paddingRight;
  const cols = inner >= 760 ? 2 : 1;
  const rows = useMemo(() => {
    if (!file) return [];
    const today = todayIso();
    // one brand, once, however our data spells it ("St. Regis", "Marriott / St. Regis"), under the plainest of its names
    const by = new Map<string, { usual: number[]; names: Map<string, number> }>();
    for (const h of hotels) {
      const raw = (h.brand || '').trim();
      if (!raw || NO_BRAND.test(raw)) continue;
      const y = hotelYear(file, h.id, today);
      if (!y) continue;
      const key = brandKey(raw);
      const b = by.get(key) ?? { usual: [], names: new Map<string, number>() };
      b.usual.push(y.usual);
      b.names.set(raw, (b.names.get(raw) ?? 0) + 1);
      by.set(key, b);
    }
    return [...by]
      .filter(([, v]) => v.usual.length >= MIN_HOTELS)
      .map(([key, v]) => {
        const [brand] = [...v.names].sort((x, z) => Number(x[0].includes('/')) - Number(z[0].includes('/')) || z[1] - x[1] || x[0].length - z[0].length)[0];
        return { key, brand, n: v.usual.length, ...spread(v.usual) };
      })
      .sort((x, z) => z.mid - x.mid);
  }, [file, hotels]);
  // the scale ends where the dearest brands' middle halves do, bar one very dear brand that would squash the rest
  const his = rows.map((r) => r.hi).sort((a, b) => a - b);
  const max = his.length ? Math.ceil((his[Math.floor((his.length - 1) * 0.95)] * 1.05) / 100) * 100 : 1;
  const pc = (v: number) => Math.min(100, (v / max) * 100);
  const line = isDark ? colors.border : '#F0E8DC';
  const half = Math.ceil(rows.length / cols);
  // half folded like a laptop: the most expensive brand's best hotel stands in the top half
  const lap = useLaptop();
  const dearest = rows[0]?.brand;
  const dearestKey = rows[0]?.key;
  const top = useMemo(() => {
    let a: Hotel | undefined;
    if (dearestKey) for (const h of hotels) if (h.brand && brandKey(h.brand) === dearestKey && h.thumbnail && (!a || (computeStayOdds(h).greatStayOdds ?? 0) > (computeStayOdds(a).greatStayOdds ?? 0))) a = h;
    return a;
  }, [hotels, dearestKey]);
  const topPhoto = top ? facePhoto(top) : undefined;

  return (
    <>
      <Stack.Screen options={{ title: t('What each brand costs'), headerTitle: '' }} />
      <ScrollView style={[{ flex: 1, backgroundColor: colors.bgCanvas }, lap.body]} contentContainerStyle={{ paddingTop: 14, paddingBottom: 48, paddingHorizontal: horizontalPadding, width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
        <Text style={{ fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: colors.inkPrimary }} accessibilityRole="header">{t('What each brand costs')}</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: colors.inkSecondary, marginTop: 4, marginBottom: 12 }}>
          {t('A usual night for two over the next year. The dark mark is the middle hotel, the bar is the middle half of the brand.')}
        </Text>
        {rows.length && money ? (
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            {Array.from({ length: cols }, (_, c) => (
              <View key={c} style={[st.card, { flex: 1, backgroundColor: isDark ? colors.charcoalCard : '#FFFFFF', borderColor: isDark ? colors.border : '#E9DFD0' }]}>
                {rows.slice(c * half, (c + 1) * half).map((r, i) => {
                  const logo = r.brand === 'Hilton' && !brandLogoSource(r.brand) ? 'Hilton Honors' : r.brand;
                  return (
                    <PressableBounce
                      key={r.brand}
                      scaleTo={0.98}
                      onPress={() => router.push({ pathname: '/explore', params: { q: r.brand } } as never)}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.brand}, ${money(r.mid)}, ${t('{0} hotels', { 0: r.n })}`}
                      style={{ paddingVertical: 11, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderTopColor: line }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                          {brandLogoSource(logo) ? (
                            <View style={[st.plate, { width: 76, alignItems: 'center' }]}>
                              <BrandPlate brand={logo} height={26} maxWidth={62} style={{ paddingHorizontal: 0, paddingVertical: 0, alignSelf: 'center' }} />
                            </View>
                          ) : null}
                          <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.inkPrimary }} numberOfLines={3}>{r.brand}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ fontSize: 19, fontWeight: '800', color: colors.inkPrimary }}>{money(r.mid)}</Text>
                          <Text style={{ fontSize: 13, color: colors.inkMuted }}>{t('{0} hotels', { 0: r.n })}</Text>
                        </View>
                      </View>
                      <View style={{ height: 18, marginTop: 7, justifyContent: 'center' }}>
                        <View style={{ height: 12, borderRadius: 6, backgroundColor: isDark ? '#3A322B' : '#F7F1E7', overflow: 'hidden' }}>
                          <View style={{ position: 'absolute', left: `${pc(r.lo)}%`, width: `${Math.max(1, pc(r.hi) - pc(r.lo))}%`, height: 12, borderRadius: 6, backgroundColor: isDark ? '#2C7F70' : '#8CC7BB' }} />
                        </View>
                        <View style={{ position: 'absolute', left: `${Math.min(98.5, pc(r.mid))}%`, marginLeft: -3, width: 6, height: 18, borderRadius: 3, backgroundColor: isDark ? '#EAF5F2' : '#0B5F5F' }} />
                      </View>
                    </PressableBounce>
                  );
                })}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line, paddingTop: 7, marginBottom: 4 }}>
                  {[0, max / 2, max].map((v) => (
                    <Text key={v} style={{ fontSize: 13, color: colors.inkMuted }}>{money(v)}</Text>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={{ paddingVertical: 60, alignItems: 'center' }}>
            {done && !file ? <Text style={{ fontSize: 16, color: colors.inkSecondary, textAlign: 'center' }}>{t('Prices could not load. Check your connection and open this page again.')}</Text> : <ActivityIndicator color={colors.accent} />}
          </View>
        )}
      </ScrollView>
      <LaptopTop lap={lap}>
        {top && money ? <LaptopPhoto key={top.id} title={money(rows[0].mid)} sub={`${dearest} · ${t('A usual night')}`} photo={topPhoto?.source} tiny={topPhoto?.placeholder} logo={<BrandPlate brand={top.brand} hotelId={top.id} height={28} maxWidth={150} />} onPress={() => router.push({ pathname: '/explore', params: { q: dearest } } as never)} />
          : <LaptopPlace k="maldives" />}
      </LaptopTop>
    </>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 4, paddingHorizontal: 16 },
  plate: { backgroundColor: '#FFFFFF', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 5 },
});
