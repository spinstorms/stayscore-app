import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { useCollections } from '../lib/collections';
import { clearDatePrices, datesShort, PRICE_LIMIT, priceHotels, priceSteps, setMaxPerNight, shortMoney, useDatePrices } from '../lib/datePrices';
import { FEATURE_FILTERS, type VerifiedFeature } from '../lib/features';
import { fmtNum } from '../lib/format';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getMonthShortName } from '../lib/insights';
import { routes } from '../lib/nav';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { ChoiceRow, FilterSheet, SHEET_GONE_MS, SwitchRow } from './FilterSheet';
import { Group, LineRow, ToolGrid } from './FullPage';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';

export type Scope = 'all' | 'visited' | 'world' | 'saved';
export type ExploreOrder = 'score' | 'guests' | 'reviews' | 'price' | 'name';
const ORDERS: Record<ExploreOrder, string> = { score: 'Highest score', guests: 'Best guest rating', reviews: 'Most guest reviews', price: 'Lowest price', name: 'A to Z' };
const stripEmoji = (s: string) => s.replace(/^[^A-Za-z0-9']+\s*/, '');
export const featureName = (id: VerifiedFeature) => stripEmoji(FEATURE_FILTERS.find((f) => f.id === id)?.label || '');

/**
 * Explore's filters in one sheet (Oliver, 27 Dec 2026: "one button holds every filter"). What used to be the round
 * photos that opened other pages (road trips, holidays, collections...) is here too, with photos.
 */
export function ExploreFilters({ visible, onClose, count, scope, setScope, region, setRegion, regions, feature, setFeature, month, setMonth, order, setOrder, onClear, priceableHotels, onDates, onShortlists, onRequest, children }: {
  visible: boolean;
  onClose: () => void;
  /** how many hotels the list shows now */
  count: number;
  scope: Scope;
  setScope: (s: Scope) => void;
  region: string;
  setRegion: (r: string) => void;
  /** 'All' first */
  regions: string[];
  feature: VerifiedFeature;
  setFeature: (f: VerifiedFeature) => void;
  month: number;
  setMonth: (m: number) => void;
  order: ExploreOrder;
  setOrder: (o: ExploreOrder) => void;
  onClear?: () => void;
  /** the list's hotels the live price service can price, in the list's order */
  priceableHotels: Hotel[];
  onDates: () => void;
  onShortlists: () => void;
  onRequest: () => void;
  /** the calendar */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { hotels, visitedCount, worldCount, shortlist } = useStayOdds();
  const dp = useDatePrices();
  const [open, setOpen] = useState('');
  const row = (k: string) => ({ open: open === k, onToggle: () => setOpen((o) => (o === k ? '' : k)) });
  const go = (fn: () => void) => () => {
    lightImpact();
    onClose();
    setTimeout(fn, SHEET_GONE_MS);
  };
  const to = (href: string) => go(() => router.push(href as never));
  const priced = priceableHotels.filter((h) => h.id in dp.prices);
  const anyPriced = Object.keys(dp.prices).length > 0;
  const left = priceableHotels.length - priced.length;
  const steps = priceSteps(dp);
  const dates = datesShort(dp.dates);
  const scopes: Record<Scope, string> = {
    all: t('All hotels'),
    visited: t('Verified by us'),
    world: t('Global directory'),
    saved: t('Shortlist'),
  };
  const savedCount = useMemo(() => {
    if (!visible) return 0;
    const set = new Set(shortlist);
    return hotels.filter((h) => set.has(h.id)).length;
  }, [visible, hotels, shortlist]);
  const counts: Record<Scope, number> = { all: hotels.length, visited: visitedCount, world: worldCount, saved: savedCount };
  return (
    <FilterSheet
      visible={visible}
      title={t('Find a hotel')}
      onClose={onClose}
      onClear={onClear}
      done={count === 0 ? t('No hotels match') : count === 1 ? t('Show 1 hotel') : t('Show {0} hotels', { 0: count >= 4000 ? `${fmtNum(4000)}+` : fmtNum(count) })}
      first={() => (
        <>
          <Group>
            <LineRow icon="calendar-outline" title={t('Dates')} value={dates || t('Add dates')} selected={Boolean(dates)} onPress={() => { lightImpact(); onDates(); }} />
            {steps.length || dp.maxPerNight != null ? (
              <ChoiceRow
                icon="pricetag-outline"
                title={t('Price a night')}
                value={dp.maxPerNight == null ? t('Any') : t('Under {0}', { 0: shortMoney(dp.maxPerNight, dp.currency) })}
                chosen={dp.maxPerNight != null}
                {...row('price')}
                choices={[null, ...steps].map((s) => ({ k: String(s), label: s == null ? t('Any price') : t('Under {0}', { 0: shortMoney(s, dp.currency) }), on: dp.maxPerNight === s, onPress: () => setMaxPerNight(s) }))}
              />
            ) : (
              // caps come from live prices, so there are none before some have been looked up
              <LineRow icon="pricetag-outline" title={t('Price a night')} sub={t('Turn on live prices first')} value={t('Any')} onPress={() => { lightImpact(); onDates(); }} />
            )}
            <ChoiceRow icon="location-outline" title={t('Where')} value={region === 'All' ? t('Anywhere') : t(region)} chosen={region !== 'All'} {...row('where')} choices={regions.map((r) => ({ k: r, label: r === 'All' ? t('Anywhere') : t(r), on: region === r, onPress: () => setRegion(r) }))} />
            <ChoiceRow
              icon="sunny-outline"
              title={t('Best month to go')}
              value={month ? getMonthShortName(month) : t('Any')}
              chosen={month > 0}
              {...row('month')}
              choices={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({ k: String(m), label: m ? getMonthShortName(m) : t('Any month'), on: month === m, onPress: () => setMonth(m) }))}
            />
            <ChoiceRow icon="ribbon-outline" title={t('Awards')} value={feature === 'all' ? t('Any') : featureName(feature)} chosen={feature !== 'all'} {...row('awards')} choices={FEATURE_FILTERS.map((f) => ({ k: f.id, label: f.id === 'all' ? t('Any') : stripEmoji(f.label), on: feature === f.id, onPress: () => setFeature(f.id) }))} />
            <LineRow icon="trophy-outline" title={t('Award lists')} onPress={to('/awards')} />
            <ChoiceRow
              icon="business-outline"
              title={t('Hotels')}
              value={scopes[scope]}
              chosen={scope !== 'all'}
              {...row('scope')}
              choices={(['all', 'visited', 'world', 'saved'] as const).map((s) => ({ k: s, label: `${scopes[s]} (${fmtNum(counts[s])})`, on: scope === s, onPress: () => setScope(s) }))}
            />
            <ChoiceRow
              icon="swap-vertical-outline"
              title={t('Order')}
              value={t(ORDERS[order])}
              chosen={order !== 'score'}
              {...row('order')}
              choices={(Object.keys(ORDERS) as ExploreOrder[]).filter((k) => k !== 'price' || anyPriced).map((k) => ({ k, label: t(ORDERS[k]), on: order === k, onPress: () => setOrder(k) }))}
            />
          </Group>
          <Group>
            <SwitchRow icon="videocam-outline" title={t('Only hotels we filmed')} on={scope === 'visited'} onChange={(v) => setScope(v ? 'visited' : 'all')} />
            <SwitchRow
              icon="cash-outline"
              title={t('Show live prices')}
              sub={
                dp.loading
                  ? t('Checking prices…')
                  : dp.busy
                    ? t('Live prices are busy right now. Try again later.')
                    : priced.length
                      ? t('{0} · {1} of {2} free', { 0: dates, 1: priced.filter((h) => dp.prices[h.id]).length, 2: priced.length })
                      : undefined
              }
              on={anyPriced || dp.loading}
              onChange={(v) => {
                if (!v) clearDatePrices();
                else if (dp.dates) void priceHotels(priceableHotels);
                else onDates();
              }}
            />
            {anyPriced && left > 0 && !dp.loading ? <LineRow icon="refresh" title={t('Price {0} more', { 0: Math.min(left, PRICE_LIMIT) })} chevron={false} onPress={() => { lightImpact(); void priceHotels(priceableHotels); }} /> : null}
          </Group>
        </>
      )}
      second={(w) => (
        <>
          <ToolGrid
            width={w}
            items={[
              { icon: 'car-outline', name: 'Road trip', onPress: to('/road-trip') },
              { icon: 'gift-outline', name: 'Holidays', onPress: to(routes.holidays()) },
              { icon: 'bar-chart-outline', name: 'Insights', onPress: to(routes.insights()) },
              { icon: 'trending-down-outline', name: 'Cheap months', onPress: to('/where-cheap') },
            ]}
          />
          <CollectionPhotos width={w} onPick={(slug) => go(() => router.push({ pathname: '/collections', params: { c: slug } } as never))()} />
          <Group>
            <LineRow icon="briefcase-outline" title={t('Trip Shortlists')} onPress={go(onShortlists)} />
            <LineRow icon="add-circle-outline" title={t('Request a resort')} onPress={go(onRequest)} />
          </Group>
        </>
      )}
    >
      {children}
    </FilterSheet>
  );
}

/** Overwater villas, safari lodges, ski hotels...: each with the photo of its top hotel, never the same photo twice. */
function CollectionPhotos({ width, onPick }: { width: number; onPick: (slug: string) => void }) {
  const { colors } = useThemeColors();
  const { hotels } = useStayOdds();
  const collections = useCollections();
  const cards = useMemo(() => {
    const byId = new Map(hotels.map((h) => [h.id, h]));
    const used = new Set<string>();
    return collections.map((c) => {
      const top = c.ids.map((id) => byId.get(id)).find((h) => h && !used.has(h.id) && (h.thumbnail || resolveHotelPhotoSource(h.id)));
      if (top) used.add(top.id);
      return { slug: c.slug, name: c.short, photo: top ? resolveHotelPhotoSource(top.id, top.thumbnail) : undefined };
    });
  }, [collections, hotels]);
  if (!cards.length) return null;
  const cardW = Math.min(150, Math.floor((width - 20) / 2.4));
  return (
    <View style={{ gap: 9 }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{t('Collections')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {cards.map((c) => (
          <PressableBounce key={c.slug} scaleTo={0.96} onPress={() => onPick(c.slug)} accessibilityRole="button" accessibilityLabel={t(c.name)} style={{ width: cardW, height: 104, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#2E2823' }}>
            {c.photo ? <Image source={c.photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <View style={[StyleSheet.absoluteFill, { backgroundImage: FADE, experimental_backgroundImage: FADE } as object]} />
            <Text style={{ padding: 10, fontSize: 15, lineHeight: 18, fontWeight: '800', color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 5 }} maxFontSizeMultiplier={1.25} numberOfLines={3}>{t(c.name)}</Text>
          </PressableBounce>
        ))}
      </ScrollView>
    </View>
  );
}
const FADE = 'linear-gradient(to bottom, rgba(18,15,13,0) 25%, rgba(18,15,13,0.82) 100%)';
