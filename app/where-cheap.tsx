/**
 * "Where is cheap in February?" (mock-up 3, approved by Oliver 25 Dec 2026): places against their own usual price, one
 * month at a time, from the weekly price file. A place needs five hotels with prices that month, so one hotel's sale can't
 * make a whole city look cheap.
 */
import { Ionicons } from '../lib/SystemIcon';
import { ChipRow } from '../components/FitRow';
import { facePhoto } from '../lib/photoSharp';
import { LaptopPhoto, LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Stack, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BrandPlate } from '../components/BrandPlate';
import { PressableBounce } from '../components/Motion';
import { PriceBars, PriceKey } from '../components/PriceBars';
import { Image } from '../components/SafeImage';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { useAdaptiveLayout, useSideInsetStyle } from '../lib/layout';
import { monthLetter, monthLong, monthShort, todayIso, useGuideMoney, usePriceYearFile, monthsLabel } from '../lib/priceYear';
import { bandColors } from '../lib/priceYearColors';
import { band, groupMonths, hotelYear, monthRatios, placeOf, spread } from '../lib/priceYearMath';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';

const MIN_HOTELS = 5;
type Place = { name: string; country: string; hotel: Hotel; n: number; usual: number; months: (number | null)[] };

export default function WhereCheapScreen() {
  const router = useRouter();
  const { hotels } = useStayOdds();
  const { file, done } = usePriceYearFile();
  const money = useGuideMoney();
  const { colors, isDark } = useThemeColors();
  const { horizontalPadding, width } = useAdaptiveLayout();
  const side = useSideInsetStyle();
  const next = (new Date().getMonth() + 1) % 12;
  const [month, setMonth] = useState(next);
  const [dear, setDear] = useState(false);
  const tone = bandColors(isDark);
  const cols = width - side.paddingLeft - side.paddingRight >= 1100 ? 3 : width - side.paddingLeft - side.paddingRight >= 680 ? 2 : 1;

  const places = useMemo<Place[]>(() => {
    if (!file) return [];
    const today = todayIso();
    const by = new Map<string, { country: string; list: { h: Hotel; usual: number; m: (number | null)[] }[]; name: string }>();
    for (const h of hotels) {
      const name = placeOf(h);
      const y = name ? hotelYear(file, h.id, today) : null;
      if (!y) continue;
      const k = `${name}|${h.country}`;
      const g = by.get(k) ?? { country: h.country, name, list: [] };
      g.list.push({ h, usual: y.usual, m: monthRatios(y) });
      by.set(k, g);
    }
    return [...by.values()]
      .filter((g) => g.list.length >= MIN_HOTELS)
      .map((g) => {
        // the photo: this place's best scoring hotel that has one
        const top = g.list
          .filter((x) => resolveHotelPhotoSource(x.h.id, x.h.thumbnail))
          .reduce<{ h: Hotel; s: number } | null>((a, x) => {
            const s = computeStayOdds(x.h).greatStayOdds ?? 0;
            return !a || s > a.s ? { h: x.h, s } : a;
          }, null);
        return { name: g.name, country: g.country, n: g.list.length, hotel: top?.h ?? g.list[0].h, usual: spread(g.list.map((x) => x.usual)).mid, months: groupMonths(g.list.map((x) => x.m), MIN_HOTELS) };
      });
  }, [file, hotels]);

  const rows = useMemo(
    () => places.filter((p) => p.months[month] != null).sort((a, b) => (dear ? -1 : 1) * ((a.months[month] as number) - (b.months[month] as number))),
    [places, month, dear]
  );
  const says = (r: number) => { const pct = Math.round(Math.abs(r - 1) * 100); return pct < 3 ? t('Usual price') : r < 1 ? t('{0}% below usual', { 0: pct }) : t('{0}% above usual', { 0: pct }); };
  // half folded like a laptop: the first place stands in the top half
  const lap = useLaptop();
  const best = rows[0];
  const card = { backgroundColor: isDark ? colors.charcoalCard : '#FFFFFF', borderColor: isDark ? colors.border : '#E9DFD0' };

  const renderItem = ({ item: p }: { item: Place }) => {
    const r = p.months[month] as number;
    const b = band(r, 1);
    const pct = Math.round(Math.abs(r - 1) * 100);
    const best = getBestMonths(p.hotel);
    const inBest = best.months.includes(month + 1);
    return (
      <PressableBounce
        scaleTo={0.98}
        wrapStyle={cols > 1 ? { flex: 1 / cols, marginHorizontal: 5 } : undefined}
        style={[st.card, card]}
        onPress={() => router.push({ pathname: '/explore', params: { q: p.name } } as never)}
        accessibilityRole="button"
        accessibilityLabel={`${t(p.name)}, ${pct < 3 ? t('Usual price') : r < 1 ? t('{0}% below usual', { 0: pct }) : t('{0}% above usual', { 0: pct })}`}
      >
        <View style={{ flexDirection: 'row', gap: 13, alignItems: 'center' }}>
          <View style={st.photo}>
            <Image source={resolveHotelPhotoSource(p.hotel.id, p.hotel.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
            <BrandPlate brand={p.hotel.brand} hotelId={p.hotel.id} height={11} maxWidth={58} style={{ position: 'absolute', left: 6, bottom: 6 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: colors.inkPrimary }} numberOfLines={2}>{p.name}</Text>
            <Text style={{ fontSize: 16, fontWeight: '700', color: tone.text[b] }}>
              {pct < 3 ? t('Usual price') : r < 1 ? t('{0}% below usual', { 0: pct }) : t('{0}% above usual', { 0: pct })}
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 19, color: colors.inkSecondary }} numberOfLines={2}>
              {best.months.length === 12 ? t('Good weather all year') : inBest ? t('In its best months ({0})', { 0: monthsLabel(best.shortLabel) }) : t('Outside its best months ({0})', { 0: monthsLabel(best.shortLabel) })}
            </Text>
          </View>
        </View>
        <View style={{ marginTop: 11 }}>
          <PriceBars values={p.months} usual={1} height={36} gap={5} radius={3} isDark={isDark} />
          <View style={{ flexDirection: 'row', gap: 5, marginTop: 4 }}>
            {p.months.map((_, m) => (
              <Text key={m} style={{ flex: 1, textAlign: 'center', fontSize: 12.5, fontWeight: m === month ? '800' : '400', color: m === month ? colors.inkPrimary : colors.inkMuted }}>{monthLetter(m)}</Text>
            ))}
          </View>
        </View>
        {money ? (
          <Text style={{ fontSize: 13.5, color: colors.inkMuted, marginTop: 7 }}>
            {t('About {0} a night then, the middle of {1} hotels', { 0: money(p.usual * r), 1: p.n })}
          </Text>
        ) : null}
      </PressableBounce>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: t('Where is cheap'), headerTitle: '' }} />
      <FlatList
        key={`cols-${cols}`}
        numColumns={cols}
        data={lap.on ? rows.slice(1) : rows}
        keyExtractor={(p) => `${p.name}|${p.country}`}
        renderItem={renderItem}
        initialNumToRender={6}
        windowSize={7}
        style={[{ flex: 1, backgroundColor: colors.bgCanvas }, lap.body]}
        contentContainerStyle={{ paddingTop: 14, paddingBottom: 48, paddingHorizontal: horizontalPadding, width: '100%', maxWidth: 1400, alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ marginBottom: 12, paddingHorizontal: cols > 1 ? 5 : 0 }}>
            <Text style={{ fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: colors.inkPrimary }} accessibilityRole="header">
              {dear ? t('Where is expensive in {0}?', { 0: monthLong(month) }) : t('Where is cheap in {0}?', { 0: monthLong(month) })}
            </Text>
            <Text style={{ fontSize: 15, lineHeight: 21, color: colors.inkSecondary, marginTop: 4 }}>
              {t('Each place against its own usual price, so a cheap month in an expensive city still counts.')}
            </Text>
            <ChipRow inOrder style={{ marginTop: 12 }} value={String(month)} onPick={(k) => setMonth(Number(k))} items={Array.from({ length: 12 }, (_, i) => (next + i) % 12).map((m) => ({ k: String(m), name: monthShort(m), long: monthLong(m) }))} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 12 }}>
              <PriceKey isDark={isDark} color={colors.inkSecondary} />
              <Pressable
                onPress={() => {
                  selectionTick();
                  setDear((d) => !d);
                }}
                hitSlop={10}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
              >
                {/* says what a tap does: "Most expensive first" read as a heading over the cheapest places (29 Dec 2026) */}
                <Ionicons name="swap-vertical" size={17} color={isDark ? '#FF8B5E' : '#C2410C'} />
                <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#FF8B5E' : '#C2410C' }}>{dear ? t('Show the cheap ones') : t('Show the expensive ones')}</Text>
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={{ paddingVertical: 60, alignItems: 'center', gap: 12 }}>
            {done && (!file || hotels.length > 0) ? (
              <Text style={{ fontSize: 16, color: colors.inkSecondary, textAlign: 'center' }}>{file ? t('No prices for that month yet.') : t('Prices could not load. Check your connection and open this page again.')}</Text>
            ) : (
              <ActivityIndicator color={colors.accent} />
            )}
          </View>
        }
      />
      <LaptopTop lap={lap}>
        {best ? <LaptopPhoto key={best.hotel.id} title={best.name} sub={[says(best.months[month] as number), money ? t('About {0} a night then, the middle of {1} hotels', { 0: money(best.usual * (best.months[month] as number)), 1: best.n }) : ''].filter(Boolean).join(' · ')} photo={facePhoto(best.hotel).source} tiny={facePhoto(best.hotel).placeholder} logo={<BrandPlate brand={best.hotel.brand} hotelId={best.hotel.id} height={26} maxWidth={140} />} onPress={() => router.push({ pathname: '/explore', params: { q: best.name } } as never)} />
          : <LaptopPlace k="indonesia" />}
      </LaptopTop>
    </>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, padding: 12, marginBottom: 10 },
  photo: { width: 104, height: 84, borderRadius: 16, overflow: 'hidden', backgroundColor: '#D9CFC2' },
  chip: { minHeight: 44, minWidth: 56, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1 },
});
