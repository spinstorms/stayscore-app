import RestingList from '../../../components/RestingList';
import { LaptopPlace, LaptopTop } from '../../../components/LaptopTop';
import { useLaptop } from '../../../lib/laptop';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { BrandPlate } from '../../../components/BrandPlate';
import { FullTop, Group, LineRow, PageTabs, TAB_ORANGE } from '../../../components/FullPage';
import { PressableBounce } from '../../../components/Motion';
import { Image } from '../../../components/SafeImage';
import { Modal } from '../../../components/SheetModal';
import { FullFrame, Heading, useRoom } from '../../../components/SmallPageParts';
import { SmoothShade } from '../../../components/SmoothShade';
import { Text } from '../../../lib/TText';
import { michelinKeys, w50Rank, type DiningMap } from '../../../lib/awards';
import { resolveHotelPhotoSource } from '../../../lib/bundledMedia';
import { exactDatesKey, findQuickDate, holidayDates, nightsBetween, saveDates, type QuickDateKey } from '../../../lib/dates';
import { lightImpact } from '../../../lib/haptics';
import { useAdaptiveLayout } from '../../../lib/layout';
import { dayMonth } from '../../../lib/priceYear';
import { loadGuestRanks } from '../../../lib/ranks';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../../lib/safeArea';
import { useStayOdds } from '../../../lib/store';
import { Ionicons } from '../../../lib/SystemIcon';
import { useThemeColors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';
import { withSimple } from '../../../components/SimplePages';
import { HOLIDAY_PHOTOS, SimpleHolidays } from '../../../components/SimplePagesMore';
import { lazyTab } from '../../../components/LazyTab';
import { t } from '../../../lib/i18n';
import { useFromPrice } from '../../../lib/fromPrice';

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

/** what a link to the full page wants (withSimple) */
export const holidaysAsked = (p: Record<string, string | undefined>) => p.when ?? '';

type Item = { key: string; title: string; sub: string } | { key: string; hotels: Hotel[] };

/** The website's /holidays/ page: a tab for each holiday, and every hotel opens with those dates set. */
export function HolidaysScreen({ embedded }: { embedded?: boolean } = {}) {
  const params = useLocalSearchParams<{ when?: string }>();
  const { hotels } = useStayOdds();
  const { horizontalPadding } = useAdaptiveLayout();
  const { colors, isDark } = useThemeColors();
  const [room, onRoom] = useRoom();
  // your own dates from the simple page ("2027-05-01_2027-05-08") are the first choice, then the soonest holiday
  const dates = useMemo(() => {
    const own = findQuickDate(params.when);
    const list = holidayDates().sort((a, b) => Number(a.key === 'weekend') - Number(b.key === 'weekend') || a.checkin.localeCompare(b.checkin));
    return own?.key === 'custom' ? [own, ...list] : list;
  }, [params.when]);
  const wanted = (when?: string): QuickDateKey => (dates[0].key === 'custom' ? 'custom' : (dates.find((x) => x.key === when) ?? dates[0]).key);
  const [cur, setCur] = useState<QuickDateKey>(() => wanted(params.when));
  // a second link while the page is already open
  const [seen, setSeen] = useState(params.when);
  if (params.when !== seen) {
    setSeen(params.when);
    if (params.when) setCur(wanted(params.when));
  }
  const [filter, setFilter] = useState<Filter>('top');
  const [region, setRegion] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [dining, setDining] = useState<DiningMap>({});

  useEffect(() => {
    loadGuestRanks().then((d) => {
      if (!d?.extras) return;
      const m: DiningMap = {};
      for (const [id, x] of Object.entries(d.extras)) if (x.dining?.length) m[id] = x.dining;
      setDining(m);
    });
  }, []);

  const q = dates.find((x) => x.key === cur) || dates[0];
  useEffect(() => {
    saveDates({ checkin: q.checkin, checkout: q.checkout, adults: 2 });
  }, [q]);

  const { filmed, fav, regions } = useMemo(() => {
    const live = hotels.filter((h) => !/closed/i.test(h.propertyStatus?.operatingStatus || ''));
    const filmedAll = live.filter((h) => h.visitedByUs).sort(byGuest);
    const favAll = live.filter((h) => !h.visitedByUs && tags(h, dining).length).sort(byGuest);
    const regs = Array.from(new Set([...filmedAll, ...favAll].map((h) => h.region).filter(Boolean))).sort();
    return { filmed: filmedAll, fav: favAll, regions: regs };
  }, [hotels, dining]);

  const { filmedShown, favMatch } = useMemo(() => {
    const ok = (h: Hotel) => (!filter || tags(h, dining).includes(filter)) && (!region || h.region === region);
    return { filmedShown: filmed.filter(ok), favMatch: fav.filter(ok) };
  }, [filmed, fav, filter, region, dining]);
  const nights = nightsBetween(q.checkin, q.checkout);
  const when = q.key === 'custom' ? exactDatesKey(q.checkin, q.checkout) : q.key;
  const range = t('{0} to {1}', { 0: dayMonth(q.checkin), 1: dayMonth(q.checkout) });
  const says = `${t('Check prices for')} ${t(q.label)}, ${range}`;

  const lap = useLaptop();
  const inner = Math.min(room, 1240) - horizontalPadding * 2;
  const cols = inner >= 980 ? 3 : inner >= 530 ? 2 : 1;
  const cardW = Math.floor((inner - 12 * (cols - 1)) / cols);
  const cardH = Math.round(Math.max(196, Math.min(330, cardW * (cols === 1 ? 0.6 : 0.68))));

  const items = useMemo(() => {
    const out: Item[] = [];
    const add = (id: string, title: string, list: Hotel[], total: number) => {
      if (!list.length) return;
      out.push({ key: id, title, sub: t('{0} hotels, best first', { 0: total }) });
      for (let i = 0; i < list.length; i += cols) out.push({ key: `${id}:${list[i].id}`, hotels: list.slice(i, i + cols) });
    };
    add('filmed', t("Stays we've filmed"), filmedShown, filmedShown.length);
    add('fav', t(TITLES[filter]), favMatch.slice(0, limit), favMatch.length);
    return out;
  }, [filmedShown, favMatch, filter, limit, cols]);

  const filterName = t(FILTERS.find(([f]) => f === filter)?.[1] ?? 'All').replace('★ ', '');

  return (
    <View style={{ flex: 1, backgroundColor: colors.sand }} onLayout={onRoom}>
      {embedded ? <FullFrame /> : null}
      <RestingList
        style={lap.body}
        data={items}
        keyExtractor={(x) => x.key}
        initialNumToRender={4}
        windowSize={7}
        contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 8, paddingBottom: 48, width: '100%', maxWidth: 1240, alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <FullTop
              page="holidays"
              title="Holidays"
              tab={!embedded}
              edge={horizontalPadding}
              tabs={dates.map((d) => ({ k: d.key, n: d.label }))}
              value={q.key}
              onChange={setCur}
              style={{ paddingBottom: 0 }}
            />
            {/* the dates, the people and what is shown, with every filter behind it */}
            <Group>
              <LineRow
                icon="calendar-outline"
                title={`${range} · ${t('2 adults')}`}
                sub={`${nights} ${nights === 1 ? t('night') : t('nights')} · ${filterName} · ${region ? t(region) : t('All regions')}`}
                label={`${range}, ${t('2 adults')}. ${t('Filters')}: ${filterName}, ${region ? t(region) : t('All regions')}`}
                end={<Ionicons name="options-outline" size={24} color={colors.inkPrimary} />}
                onPress={() => { lightImpact(); setFiltersOpen(true); }}
              />
            </Group>
            <Text style={{ color: colors.inkSecondary, fontSize: 15, lineHeight: 21 }}>{t('Pick your dates and every hotel below opens with them already set.')}</Text>
          </View>
        }
        renderItem={({ item }) =>
          'hotels' in item ? (
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
              {item.hotels.map((h) => <HolidayHotel key={h.id} h={h} dining={dining} w={cardW} height={cardH} when={when} says={says} />)}
            </View>
          ) : (
            <View style={{ marginTop: 20, marginBottom: 10 }}><Heading title={item.title} sub={item.sub} /></View>
          )
        }
        ListEmptyComponent={hotels.length ? <Text style={{ color: colors.inkSecondary, textAlign: 'center', padding: 28, fontSize: 16 }}>{t('Nothing matches that search.')}</Text> : undefined}
        ListFooterComponent={
          <View style={{ gap: 14, marginTop: 4 }}>
            {favMatch.length > limit ? <Group><LineRow title={t('Show more')} value={String(favMatch.length - limit)} chevron="down" onPress={() => setLimit(limit + PAGE)} /></Group> : null}
            <Text style={{ color: colors.inkSecondary, fontSize: 13.5, lineHeight: 19 }}>
              Guest scores are verified licensed guest ratings. “From” prices are indicative (middle of three sample dates); your holiday
              dates usually cost more, so the live price for your dates is the one to go by.
            </Text>
          </View>
        }
      />
      <LaptopTop lap={lap}><LaptopPlace k={HOLIDAY_PHOTOS[q.key] ?? 'maldives'} title={t(q.label)} sub={range} /></LaptopTop>
      <Filters
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filter={filter}
        region={region}
        regions={regions}
        count={filmedShown.length + favMatch.length}
        isDark={isDark}
        onFilter={(f) => { setFilter(f); setLimit(PAGE); }}
        onRegion={(r) => { setRegion(r); setLimit(PAGE); }}
      />
    </View>
  );
}

const HolidayHotel = React.memo(function HolidayHotel({ h, dining, w, height, when, says }: { h: Hotel; dining: DiningMap; w: number; height: number; when: string; says: string }) {
  const router = useRouter();
  const [g] = guest(h);
  const price = useFromPrice(h);
  const w50 = w50Rank(h);
  const k = michelinKeys(h);
  const st = stars(h, dining);
  const place = [h.location, h.country].filter(Boolean).join(', ');
  const marks = [h.visitedByUs ? 'We filmed it' : '', w50 ? `No. ${w50} World's 50 Best` : '', k ? `${k} MICHELIN Key${k > 1 ? 's' : ''}` : '', st ? `${st}-star restaurant` : ''].filter(Boolean);
  const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => { lightImpact(); router.push({ pathname: '/hotel/[id]', params: { id: h.id, when } }); }}
      accessibilityRole="button"
      accessibilityLabel={[h.name, place, g != null ? `${g}% ${t('guests')}` : '', price, ...marks.map((m) => t(m)), says].filter(Boolean).join('. ')}
      wrapStyle={{ width: w }}
      style={[s.card, { minHeight: height }]}
    >
      {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <SmoothShade stops={[[0, 0.12], [0.22, 0], [0.38, 0], [1, 1]]} />
      <BrandPlate brand={h.brand} hotelId={h.id} height={24} maxWidth={120} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 40 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={s.name} maxFontSizeMultiplier={1.4}>{h.name}</Text>
          <Text style={s.place} maxFontSizeMultiplier={1.4}>{[place, price].filter(Boolean).join(' · ')}</Text>
          {marks.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 3 }}>
              {marks.map((m) => <Text key={m} style={s.mark} maxFontSizeMultiplier={1.3}>{m}</Text>)}
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {g != null ? <Text style={s.pct} maxFontSizeMultiplier={1.2}>{g}%</Text> : null}
          <Text style={[s.place, { fontWeight: '700' }]} maxFontSizeMultiplier={1.2}>{g != null ? t('guests') : t('No score yet')}</Text>
        </View>
      </View>
    </PressableBounce>
  );
});

/** What is shown: which award or list, and which part of the world. */
function Filters({ visible, onClose, filter, region, regions, count, isDark, onFilter, onRegion }: { visible: boolean; onClose: () => void; filter: Filter; region: string; regions: string[]; count: number; isDark: boolean; onFilter: (f: Filter) => void; onRegion: (r: string) => void }) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const ios = Platform.OS === 'ios';
  const tick = <Ionicons name="checkmark" size={22} color={isDark ? '#FF8B5E' : '#C2410C'} />;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle={ios ? 'pageSheet' : undefined} onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: colors.sand, paddingTop: ios ? 18 : insets.top + 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, marginBottom: 12 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: colors.inkPrimary }}>{t('Filters')}</Text>
          <PressableBounce onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close-circle" size={32} color={colors.inkSecondary} />
          </PressableBounce>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <PageTabs tabs={['', ...regions].map((r) => ({ k: r, n: r || 'All regions' }))} value={region} onChange={onRegion} />
          <Group>
            {FILTERS.map(([f, label]) => (
              <LineRow key={f || 'all'} title={t(label).replace('★ ', '')} selected={filter === f} end={filter === f ? tick : <View />} onPress={() => { lightImpact(); onFilter(f); }} />
            ))}
          </Group>
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 14, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <PressableBounce scaleTo={0.97} onPress={onClose} accessibilityRole="button" style={{ minHeight: 54, borderRadius: 27, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: TAB_ORANGE }}>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{t('Show {0} hotels', { 0: count })}</Text>
          </PressableBounce>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  card: { flexGrow: 1, borderRadius: 22, overflow: 'hidden', backgroundColor: '#2A2622', padding: 14, justifyContent: 'space-between' },
  name: { color: '#FFFFFF', fontSize: 20, lineHeight: 25, fontWeight: '800', letterSpacing: -0.3 },
  place: { color: '#FFFFFF', fontSize: 14.5, lineHeight: 19 },
  mark: { color: '#FFFFFF', fontSize: 13, lineHeight: 17, fontWeight: '700', borderRadius: 9, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(20,16,13,0.62)' },
  pct: { color: '#FFFFFF', fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -1 },
});

export default lazyTab(withSimple('holidays', HolidaysScreen, SimpleHolidays, holidaysAsked));
