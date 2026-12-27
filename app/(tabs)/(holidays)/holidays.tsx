import { Image } from '../../../components/SafeImage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PressableBounce } from '../../../components/Motion';
import { Text } from '../../../lib/TText';
import { michelinKeys, w50Rank, type DiningMap } from '../../../lib/awards';
import { resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { findQuickDate, holidayDates, saveDates, shortDate, nightsBetween, type QuickDateKey } from '../../../lib/dates';
import { useAdaptiveLayout } from '../../../lib/layout';
import { loadGuestRanks } from '../../../lib/ranks';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';
import { FullPageBar } from '../../../components/SimplePageBar';
import { withSimple } from '../../../components/SimplePages';
import { SimpleHolidays } from '../../../components/SimplePagesMore';
import { lazyTab } from '../../../components/LazyTab';
import { UnchartedHubBar } from '../../../components/UnchartedHubBar';
import { t } from '../../../lib/i18n';
import { dkTone } from '../../../lib/appearance';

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
/** what a link to the full page wants (withSimple) */
export const holidaysAsked = (p: Record<string, string | undefined>) => p.when ?? '';

export function HolidaysScreen({ embedded }: { embedded?: boolean } = {}) {
  const router = useRouter();
  const params = useLocalSearchParams<{ when?: string }>();
  const { hotels } = useStayOdds();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  const { isDark } = useThemeColors();
  // your own dates from the simple page ("2027-05-01_2027-05-08") are the first choice
  const [own] = useState(() => {
    const d = findQuickDate(params.when);
    return d?.key === 'custom' ? d : undefined;
  });
  const dates = useMemo(() => (own ? [own, ...holidayDates()] : holidayDates()), [own]);
  const [cur, setCur] = useState<QuickDateKey>(
    own ? 'custom' : dates.some((q) => q.key === params.when) ? (params.when as QuickDateKey) : 'christmas'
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

  // same palette as Watch and Deals (and the website)
  const sc = {
    pageBg: isDark ? dkTone('#17120F') : '#FBF7F2',
    cardBg: isDark ? dkTone('#1E1915') : '#FFFFFF',
    cardBorder: isDark ? dkTone('#3A302A') : '#EADFD3',
    pillBg: isDark ? dkTone('#2A211B') : '#FFF1E8',
    ink: isDark ? '#F5EEE8' : '#1F1A16',
    sub: isDark ? '#C9BBAF' : '#6B6158',
    muted: isDark ? '#9C8F84' : '#8A7F76',
    orange: '#E8501A',
    deep: isDark ? '#FF8A50' : '#C2410C',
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
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id, when: cur } })} style={styles.rowMain}>
          {resolveHotelPhotoSource(h.id, h.thumbnail) ? <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" /> : <View style={[styles.thumb, { backgroundColor: sc.pillBg }]} />}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={[styles.name, { color: sc.ink }]} numberOfLines={2}>
              {h.name}
            </Text>
            <Text style={[styles.meta, { color: sc.sub }]} numberOfLines={1}>
              {[h.location, h.country].filter(Boolean).join(", ")}
            </Text>
            <View style={styles.badges}>
              {h.visitedByUs ? (
                <Text style={[styles.badge, { backgroundColor: sc.pillBg, color: sc.deep }]}>▶ We filmed it</Text>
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
            <Text style={[styles.scoreNum, { color: sc.orange }]}>{g != null ? `${g}%` : '—'}</Text>
            <Text style={[styles.scoreLbl, { color: sc.deep }]}>{g != null ? 'GUEST ODDS' : 'PENDING'}</Text>
            {h.priceRange ? <Text style={[styles.from, { color: sc.sub }]}>from {h.priceRange}</Text> : null}
          </View>
        </Pressable>
        <Pressable
          style={[styles.cta, { borderTopColor: sc.cardBorder }]}
          onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id, when: cur } })}
          accessibilityRole="button"
        >
          <Text style={[styles.ctaText, { color: sc.ink }]}>
            {t('Check prices for')} {q.label} <Text style={{ color: sc.sub, fontWeight: '600' }}>· {t('{0} to {1}', { 0: shortDate(q.checkin), 1: shortDate(q.checkout) })}</Text>
          </Text>
          <Text style={{ color: sc.orange, fontWeight: '900', fontSize: 15 }}>→</Text>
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
      <View style={{ paddingTop: 10, gap: 6, marginBottom: 6 }}>
        <FullPageBar page="holidays" noWatch style={{ marginBottom: 6 }} />
        <Text style={[styles.eyebrow, { color: sc.orange }]}>{t('HOLIDAYS')}</Text>
        <Text style={[styles.h1, { color: sc.ink }]} accessibilityRole="header">
          {t('Where to stay this Christmas, New Year or Easter')}
        </Text>
        <Text style={[styles.sub, { color: sc.sub }]}>
          {t('Pick your dates and every hotel below opens with them already set.')}
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
        {dates.map((d) => {
          const on = d.key === cur;
          return (
            <PressableBounce scaleTo={0.94} accessibilityRole="button"
              key={d.key}
              onPress={() => setCur(d.key)}
              style={[styles.q, { backgroundColor: on ? sc.orange : sc.cardBg, borderColor: on ? sc.orange : sc.cardBorder }]}
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.qLabel, { color: on ? '#FFFFFF' : sc.ink }]}>{d.label}</Text>
              <Text style={[styles.qDates, { color: on ? 'rgba(255,255,255,0.88)' : sc.sub }]}>
                {t('{0} to {1}', { 0: shortDate(d.checkin), 1: shortDate(d.checkout) })}
              </Text>
            </PressableBounce>
          );
        })}
      </ScrollView>
      <Text style={{ color: sc.sub, fontSize: 13, fontWeight: '600' }}>
        {nights} {nights === 1 ? t('night') : t('nights')} · {t('2 adults')}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 8 }}>
        {FILTERS.map(([f, label]) => {
          const on = filter === f;
          return (
            <PressableBounce scaleTo={0.94} accessibilityRole="button"
              key={f || 'all'}
              onPress={() => {
                setFilter(f);
                setLimit(PAGE);
              }}
              style={[styles.filter, { backgroundColor: on ? sc.ink : sc.cardBg, borderColor: sc.cardBorder }]}
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.filterText, { color: on ? sc.pageBg : sc.ink }]}>{label}</Text>
            </PressableBounce>
          );
        })}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {['', ...regions].map((r) => {
          const on = region === r;
          return (
            <PressableBounce scaleTo={0.94} accessibilityRole="button"
              key={r || 'all'}
              onPress={() => {
                setRegion(r);
                setLimit(PAGE);
              }}
              style={[styles.region, { backgroundColor: on ? sc.pillBg : 'transparent', borderColor: on ? sc.orange : sc.cardBorder }]}
            >
              <Text style={[styles.regionText, { color: on ? sc.deep : sc.sub }]}>{r || t('All regions')}</Text>
            </PressableBounce>
          );
        })}
      </ScrollView>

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
            <PressableBounce scaleTo={0.94} wrapStyle={{ alignSelf: 'center', marginTop: 10 }} accessibilityRole="button" style={[styles.more, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder, marginTop: 0 }]} onPress={() => setLimit(limit + PAGE)}>
              <Text style={[styles.moreText, { color: sc.deep }]}>Show more ({favMatch.length - limit} more)</Text>
            </PressableBounce>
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
  eyebrow: { fontSize: 12, fontWeight: '900', letterSpacing: 1.4 },
  h1: { fontSize: 28, fontWeight: '900', letterSpacing: -0.5, lineHeight: 32 },
  h2: { fontSize: 21, fontWeight: '900', letterSpacing: -0.3 },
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
  thumb: { width: 88, height: 72, borderRadius: 14 },
  name: { fontSize: 15.5, fontWeight: '800', letterSpacing: -0.2 },
  meta: { fontSize: 12.5 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 3 },
  badge: { fontSize: 11, fontWeight: '700', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  score: { alignItems: 'flex-end', minWidth: 68 },
  scoreNum: { fontSize: 26, fontWeight: '900', letterSpacing: -0.8, lineHeight: 28 },
  scoreLbl: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7, textAlign: 'right' },
  from: { fontSize: 11, marginTop: 3, textAlign: 'right', fontWeight: '600' },
  cta: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ctaText: { fontWeight: '800', fontSize: 13.5, flex: 1 },
  more: { alignSelf: 'center', marginTop: 10, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 999, borderWidth: 1 },
  moreText: { fontWeight: '800', fontSize: 13.5 },
  note: { fontSize: 12.5, lineHeight: 18, marginTop: 16 },
});

export default lazyTab(withSimple('holidays', HolidaysScreen, SimpleHolidays, holidaysAsked));
