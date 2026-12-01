import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { michelinKeys, w50Rank, type DiningMap } from '../../../lib/awards';
import { resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { holidayDates, saveDates, shortDate, nightsBetween, type QuickDateKey } from '../../../lib/dates';
import { useAdaptiveLayout } from '../../../lib/layout';
import { loadGuestRanks } from '../../../lib/ranks';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { UnchartedHubBar } from '../../../components/UnchartedHubBar';
import { t } from '../../../lib/i18n';

type Filter = 'top' | 'w50' | 'keys' | 'stars' | '';
const FILTERS: [Filter, string][] = [
  ['top', "★ Guests' top rated"],
  ['w50', "World's 50 Best"],
  ['keys', 'MICHELIN Keys'],
  ['stars', 'Michelin-star dining'],
  ['', 'All'],
];
const TITLES: Record<Filter, string> = {
  top: "Guests' top rated",
  w50: "World's 50 Best hotels",
  keys: 'MICHELIN Key hotels',
  stars: 'Hotels with a Michelin-star restaurant',
  '': 'All hotels',
};
const PAGE = 40;

const guest = (h: Hotel): [number | null, number] => {
  const lic = h.verifiedGuest?.licensed;
  return [typeof lic?.normalized100 === 'number' ? Math.round(lic.normalized100) : null, Number(lic?.reviewCount || 0)];
};
const stars = (h: Hotel, dining: DiningMap) =>
  (dining[h.id] || []).reduce((best, r) => {
    const m = /([123]) MICHELIN Star/.exec(r.distinction || '');
    return m ? Math.max(best, Number(m[1])) : best;
  }, 0);
function tags(h: Hotel, dining: DiningMap): Filter[] {
  const [g, rc] = guest(h);
  const out: Filter[] = [];
  if ((g || 0) >= 93 && rc >= 300) out.push('top');
  if (w50Rank(h)) out.push('w50');
  if (michelinKeys(h)) out.push('keys');
  if (stars(h, dining)) out.push('stars');
  return out;
}
const byGuest = (a: Hotel, b: Hotel) =>
  (guest(b)[0] || 0) - (guest(a)[0] || 0) || guest(b)[1] - guest(a)[1] || a.name.localeCompare(b.name);

/** The website's /holidays/ page: pick a holiday, and every hotel opens with those dates set. */
export function HolidaysScreen({ embedded }: { embedded?: boolean } = {}) {
  const router = useRouter();
  const params = useLocalSearchParams<{ when?: string }>();
  const { hotels } = useStayOdds();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  const { isDark } = useThemeColors();
  const dates = useMemo(() => holidayDates(), []);
  const [cur, setCur] = useState<QuickDateKey>(
    dates.some((q) => q.key === params.when) ? (params.when as QuickDateKey) : 'christmas'
  );
  const [filter, setFilter] = useState<Filter>('top');
  const [region, setRegion] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [dining, setDining] = useState<DiningMap>({});

  React.useEffect(() => {
    loadGuestRanks().then((d) => {
      if (!d?.extras) return;
      const m: DiningMap = {};
      for (const [id, x] of Object.entries(d.extras)) if (x.dining?.length) m[id] = x.dining;
      setDining(m);
    });
  }, []);

  const q = dates.find((x) => x.key === cur) || dates[0];
  React.useEffect(() => {
    saveDates({ checkin: q.checkin, checkout: q.checkout, adults: 2 });
  }, [q]);

  const { filmed, fav, regions } = useMemo(() => {
    const live = hotels.filter((h) => !/closed/i.test(h.propertyStatus?.operatingStatus || ''));
    const filmedAll = live.filter((h) => h.visitedByUs).sort(byGuest);
    const favAll = live.filter((h) => !h.visitedByUs && tags(h, dining).length).sort(byGuest);
    const regs = Array.from(new Set([...filmedAll, ...favAll].map((h) => h.region).filter(Boolean))).sort();
    return { filmed: filmedAll, fav: favAll, regions: regs };
  }, [hotels, dining]);

  const ok = (h: Hotel) => (!filter || tags(h, dining).includes(filter)) && (!region || h.region === region);
  const filmedShown = filmed.filter(ok);
  const favMatch = fav.filter(ok);
  const nights = nightsBetween(q.checkin, q.checkout);

  const sc = {
    pageBg: isDark ? '#12100E' : '#FAF6F0',
    cardBg: isDark ? '#1D1A17' : '#FFFFFF',
    cardBorder: isDark ? '#2E2823' : '#E7DDD0',
    pillBg: isDark ? '#28231F' : '#F3ECE2',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    muted: isDark ? '#948B80' : '#6B6257',
    orange: isDark ? '#E2B778' : '#1E293B',
    deep: isDark ? '#E2B778' : '#9A6B2F',
  };

  const Row = ({ h }: { h: Hotel }) => {
    const [g] = guest(h);
    const w = w50Rank(h);
    const k = michelinKeys(h);
    const st = stars(h, dining);
    return (
      <View
        style={[
          styles.row,
          { backgroundColor: sc.cardBg, borderColor: sc.cardBorder },
          isSplitScreen && styles.rowWide,
        ]}
      >
        <Pressable onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id, when: cur } })} style={styles.rowMain}>
          {h.thumbnail ? <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" /> : <View style={[styles.thumb, { backgroundColor: sc.pillBg }]} />}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.name, { color: sc.ink }]} numberOfLines={2}>
              {h.name}
            </Text>
            <Text style={[styles.meta, { color: sc.sub }]} numberOfLines={1}>
              {h.location}, {h.country}
            </Text>
            <View style={styles.badges}>
              {h.visitedByUs ? (
                <Text style={[styles.badge, { backgroundColor: isDark ? '#2C2319' : '#FDF6E7', color: sc.deep }]}>▶ We filmed it</Text>
              ) : null}
              {w ? (
                <Text style={[styles.badge, { backgroundColor: sc.pillBg, color: sc.ink }]}>No. {w} World's 50 Best</Text>
              ) : null}
              {k ? (
                <Text style={[styles.badge, { backgroundColor: sc.pillBg, color: sc.ink }]}>{k} MICHELIN Key{k > 1 ? 's' : ''}</Text>
              ) : null}
              {st ? (
                <Text style={[styles.badge, { backgroundColor: sc.pillBg, color: sc.ink }]}>{st}-star restaurant</Text>
              ) : null}
            </View>
          </View>
          <View style={styles.score}>
            <Text style={[styles.scoreNum, { color: isDark ? '#E2B778' : '#1E293B' }]}>{g != null ? `${g}%` : '—'}</Text>
            <Text style={[styles.scoreLbl, { color: sc.deep }]}>{g != null ? 'GUEST ODDS' : 'PENDING'}</Text>
            {h.priceRange ? <Text style={[styles.from, { color: sc.sub }]}>from {h.priceRange}</Text> : null}
          </View>
        </Pressable>
        <Pressable
          style={[styles.cta, { backgroundColor: isDark ? '#E2B778' : '#161B24' }]}
          onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id, when: cur } })}
        >
          <Text style={[styles.ctaText, { color: isDark ? '#161B24' : '#FFFFFF' }]}>Check {q.label} prices →</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: sc.pageBg }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingHorizontal: horizontalPadding,
          paddingTop: 0,
        },
      ]}
      contentInsetAdjustmentBehavior="never"
    >
      {!embedded ? <UnchartedHubBar active="holidays" /> : null}
      <View
        style={{
          backgroundColor: '#161B24',
          borderWidth: 1,
          borderColor: '#252E3D',
          borderRadius: 24,
          padding: 18,
          marginBottom: 16,
          gap: 12,
          shadowColor: '#0E131B',
          shadowOpacity: 0.16,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        <View>
          <Text style={[styles.eyebrow, { color: '#E2B778', marginBottom: 4 }]}>{t('SEASONAL LUXURY GETAWAYS')}</Text>
          <Text style={[styles.h1, { color: '#FFFFFF', marginBottom: 4 }]}>{t('Where to stay this Christmas, New Year or Easter')}</Text>
          <Text style={[styles.sub, { color: 'rgba(255,255,255,0.78)', marginBottom: 0 }]}>
            {shortDate(q.checkin)} – {shortDate(q.checkout)} · {nights} night{nights === 1 ? '' : 's'} pre-filled on every hotel below.
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {dates.map((d) => {
            const on = d.key === cur;
            return (
              <Pressable
                key={d.key}
                onPress={() => setCur(d.key)}
                style={[
                  styles.q,
                  {
                    backgroundColor: on ? '#E2B778' : 'rgba(255,255,255,0.09)',
                    borderColor: on ? '#E2B778' : 'rgba(255,255,255,0.16)',
                  },
                ]}
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.qLabel, { color: on ? '#161B24' : '#FFFFFF' }]}>{d.label}</Text>
                <Text style={[styles.qDates, { color: on ? '#3A2C18' : 'rgba(255,255,255,0.72)' }]}>
                  {shortDate(d.checkin)} – {shortDate(d.checkout)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
          {FILTERS.map(([f, label]) => (
            <Pressable
              key={f || 'all'}
              onPress={() => {
                setFilter(f);
                setLimit(PAGE);
              }}
              style={[
                styles.filter,
                {
                  backgroundColor: filter === f ? '#FFFFFF' : 'rgba(255,255,255,0.09)',
                  borderColor: filter === f ? '#FFFFFF' : 'rgba(255,255,255,0.16)',
                },
              ]}
            >
              <Text style={[styles.filterText, { color: filter === f ? '#161B24' : '#FFFFFF' }]}>{label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {['', ...regions].map((r) => (
            <Pressable
              key={r || 'all'}
              onPress={() => {
                setRegion(r);
                setLimit(PAGE);
              }}
              style={[
                styles.region,
                {
                  backgroundColor: region === r ? '#FFFFFF' : 'rgba(255,255,255,0.08)',
                  borderColor: region === r ? '#FFFFFF' : 'rgba(255,255,255,0.14)',
                },
              ]}
            >
              <Text style={[styles.regionText, { color: region === r ? '#1B1A17' : 'rgba(255,255,255,0.85)' }]}>{r || 'All regions'}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {filmedShown.length ? (
        <View style={styles.section}>
          <Text style={[styles.h2, { color: sc.ink }]}>{t("Stays we've filmed")}</Text>
          <Text style={[styles.sub, { color: sc.sub }]}>{filmedShown.length} hotels we checked into ourselves, best guest score first.</Text>
          <View style={isSplitScreen ? styles.grid : styles.stack}>
            {filmedShown.map((h) => (
              <Row key={h.id} h={h} />
            ))}
          </View>
        </View>
      ) : null}

      {favMatch.length ? (
        <View style={styles.section}>
          <Text style={[styles.h2, { color: sc.ink }]}>{TITLES[filter]}</Text>
          <Text style={[styles.sub, { color: sc.sub }]}>{favMatch.length} hotels, best guest score first.</Text>
          <View style={isSplitScreen ? styles.grid : styles.stack}>
            {favMatch.slice(0, limit).map((h) => (
              <Row key={h.id} h={h} />
            ))}
          </View>
          {favMatch.length > limit ? (
            <Pressable style={[styles.more, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]} onPress={() => setLimit(limit + PAGE)}>
              <Text style={[styles.moreText, { color: sc.deep }]}>Show more ({favMatch.length - limit} more)</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Text style={[styles.note, { color: sc.muted }]}>
        Guest scores are verified licensed guest ratings. “From” prices are indicative (middle of three sample dates); your holiday
        dates usually cost more, so the live price for your dates is the one to go by.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingTop: 4, paddingBottom: 44, gap: 10, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  eyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  h1: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5, lineHeight: 31 },
  h2: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  sub: { fontSize: 14, lineHeight: 20 },
  chipRow: { gap: 8, paddingVertical: 2 },
  q: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, minHeight: 46 },
  qLabel: { fontSize: 14, fontWeight: '800' },
  qDates: { fontSize: 12, marginTop: 1 },
  pickedBanner: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  picked: { fontSize: 14, fontWeight: '800' },
  pickedSub: { fontSize: 12.5 },
  filter: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, minHeight: 40, justifyContent: 'center' },
  filterText: { fontSize: 13.5, fontWeight: '700' },
  regions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  region: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  regionText: { fontSize: 12.5, fontWeight: '700' },
  section: { gap: 8, marginTop: 12 },
  stack: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row: { padding: 14, borderRadius: 20, borderWidth: 1, gap: 12 },
  rowWide: { width: '48%', flexGrow: 1 },
  rowMain: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 84, height: 68, borderRadius: 12 },
  name: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  meta: { fontSize: 12.5 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 },
  badge: { fontSize: 10.5, fontWeight: '700', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  score: { alignItems: 'flex-end', minWidth: 68 },
  scoreNum: { fontSize: 26, fontWeight: '900', letterSpacing: -0.8, lineHeight: 28 },
  scoreLbl: { fontSize: 9, fontWeight: '800', letterSpacing: 0.7, textAlign: 'right' },
  from: { fontSize: 11, marginTop: 3, textAlign: 'right', fontWeight: '600' },
  cta: { borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  more: { alignSelf: 'center', marginTop: 10, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 999, borderWidth: 1 },
  moreText: { fontWeight: '800', fontSize: 13.5 },
  note: { fontSize: 12.5, lineHeight: 18, marginTop: 16 },
});

export default lazyTab(HolidaysScreen);
