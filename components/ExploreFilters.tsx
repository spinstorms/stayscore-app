import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { useCollections } from '../lib/collections';
import { PRICE_LIMIT, priceHotels, useDatePrices } from '../lib/datePrices';
import { FEATURE_FILTERS, type VerifiedFeature } from '../lib/features';
import { fmtNum } from '../lib/format';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { useStayOdds } from '../lib/store';
import type { Hotel } from '../lib/types';
import { SHEET_GONE_MS } from './FilterSheet';
import { FilterSteps, Pick } from './FilterSteps';
import { BigAnswer } from './Steps';

export type Scope = 'all' | 'visited' | 'world' | 'saved';
export type ExploreOrder = 'score' | 'guests' | 'reviews' | 'price' | 'name';
const ORDERS: Record<ExploreOrder, string> = { score: 'Highest score', guests: 'Best guest rating', reviews: 'Most guest reviews', price: 'Lowest price', name: 'A to Z' };
const stripEmoji = (s: string) => s.replace(/^[^A-Za-z0-9']+\s*/, '');
export const featureName = (id: VerifiedFeature) => stripEmoji(FEATURE_FILTERS.find((f) => f.id === id)?.label || '');

/**
 * Explore's filters behind one button (Oliver, 27 Dec 2026), one question at a time (1 Jan 2027). The pages that used to be
 * round photos (road trips, holidays, collections...) are under "Ideas", with photos.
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
  const go = (fn: () => void) => () => {
    onClose();
    setTimeout(fn, SHEET_GONE_MS);
  };
  const to = (href: string) => go(() => router.push(href as never));
  const priced = priceableHotels.filter((h) => h.id in dp.prices);
  const anyPriced = Object.keys(dp.prices).length > 0;
  const more = Math.min(priceableHotels.length - priced.length, PRICE_LIMIT);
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
  const hotelCount = (n: number) => (n === 1 ? t('1 hotel') : t('{0} hotels', { 0: fmtNum(n) }));
  const places = useMemo(() => regions.map((r) => (r === 'All' ? { k: r, label: t('Anywhere') } : { k: r, label: t(r), place: r })), [regions]);
  const award = feature === 'all' ? null : t(featureName(feature));
  return (
    <FilterSteps
      visible={visible}
      onClose={onClose}
      onClear={onClear}
      count={count}
      onDates={onDates}
      month={{ value: month, set: setMonth }}
      where={{ value: region, any: 'All', set: setRegion, choices: places }}
      price={{ priced: priced.length, free: priced.filter((h) => dp.prices[h.id]).length, more, moreLabel: t('Price {0} more', { 0: more }), look: () => void priceHotels(priceableHotels) }}
      more={[award, scope === 'all' ? null : scopes[scope], order === 'score' ? null : t(ORDERS[order])].filter((x): x is string => x != null)}
      ideas
      pages={{
        more: {
          title: t('What else matters?'),
          body: (nav) => (
            <>
              <BigAnswer icon="ribbon-outline" label={t('Awards')} value={award ?? t('Any')} onPress={() => nav.open('awards')} />
              <BigAnswer icon="business-outline" label={t('Hotels')} value={scopes[scope]} onPress={() => nav.open('hotels')} />
              <BigAnswer icon="swap-vertical-outline" label={t('Order')} value={t(ORDERS[order])} onPress={() => nav.open('order')} />
              <BigAnswer icon="briefcase-outline" label={t('Trip Shortlists')} onPress={go(onShortlists)} />
              <BigAnswer icon="add-circle-outline" label={t('Request a resort')} onPress={go(onRequest)} />
            </>
          ),
        },
        awards: {
          title: t('Awards'),
          body: (nav) => FEATURE_FILTERS.map((f) => <Pick key={f.id} label={f.id === 'all' ? t('Any') : t(stripEmoji(f.label))} on={feature === f.id} onPress={() => { setFeature(f.id); nav.back(); }} />),
        },
        hotels: {
          title: t('Which hotels?'),
          body: (nav) => (['all', 'visited', 'world', 'saved'] as const).map((s) => <Pick key={s} label={scopes[s]} sub={s === 'visited' ? `${t('Only hotels we filmed')} · ${fmtNum(counts[s])}` : hotelCount(counts[s])} on={scope === s} onPress={() => { setScope(s); nav.back(); }} />),
        },
        order: {
          title: t('What comes first?'),
          body: (nav) => (Object.keys(ORDERS) as ExploreOrder[]).filter((k) => k !== 'price' || anyPriced).map((k) => <Pick key={k} label={t(ORDERS[k])} on={order === k} onPress={() => { setOrder(k); nav.back(); }} />),
        },
        ideas: {
          title: t('Ideas'),
          links: true,
          body: (nav) => (
            <>
              <BigAnswer icon="images-outline" label={t('Collections')} onPress={() => nav.open('collections')} />
              <BigAnswer icon="trophy-outline" label={t('Award lists')} onPress={to('/awards')} />
              <BigAnswer icon="car-outline" label={t('Road trip')} onPress={to('/road-trip')} />
              <BigAnswer icon="gift-outline" label={t('Holidays')} onPress={to(routes.holidays())} />
              <BigAnswer icon="bar-chart-outline" label={t('Insights')} onPress={to(routes.insights())} />
              <BigAnswer icon="trending-down-outline" label={t('Cheap months')} onPress={to('/where-cheap')} />
            </>
          ),
        },
        collections: {
          title: t('Collections'),
          links: true,
          body: () => <CollectionAnswers onPick={(slug) => go(() => router.push({ pathname: '/collections', params: { c: slug } } as never))()} />,
        },
      }}
    >
      {children}
    </FilterSteps>
  );
}

/** Overwater villas, safari lodges, ski hotels...: each with the photo of its top hotel, never the same photo twice. */
function CollectionAnswers({ onPick }: { onPick: (slug: string) => void }) {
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
  return cards.map((c) => <BigAnswer key={c.slug} label={t(c.name)} photo={c.photo as ImageSourcePropType | undefined} onPress={() => onPick(c.slug)} />);
}
