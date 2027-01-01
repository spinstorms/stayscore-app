import { ChipRow } from '../components/FitRow';
import { GuestPill, LaptopHotel, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Ionicons } from '../lib/SystemIcon';
import { ScorePlate } from '../components/GapChip';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../lib/TText';
import { t } from '../lib/i18n';
import { BrandPlate } from '../components/BrandPlate';
import { SmoothShade } from '../components/SmoothShade';
import { Image } from '../components/SafeImage';
import { collectionPhoto, useCollections } from '../lib/collections';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import type { Hotel } from '../lib/types';
import { useThemeColors } from '../lib/theme';
import { LogoGuide } from '../components/LogoGuide';
import { ScoreLogo } from '../components/ScoreLogo';
import { logoTier } from '../lib/scoreLogo';

/** stayodds.com/collections/ in the app: overwater villas, safari lodges, ski hotels... best StayOdds score first. */
/** lists the website ranks by what guests say (scripts/build_top_lists.py), not by the StayOdds score */
const GUEST_RANKED = new Set(['top-10', 'guest-favourites']);
/** hotels added in the last 60 days, in order of date, so no numbers on the cards (scripts/build_collections.py, `new_hotels`) */
const NEWEST = 'new-hotels';

export default function CollectionsScreen() {
  const router = useRouter();
  // follows Light/Dark like every other screen (Oliver 6 Dec: a light page between dark bars in Dark Mode)
  const { isDark, colors } = useThemeColors();
  const th = {
    screen: { backgroundColor: colors.bgCanvas },
    h1: { color: colors.inkPrimary },
    sub: { color: colors.inkSecondary },
    tab: isDark ? { backgroundColor: colors.unchartedTint, borderColor: colors.unchartedBorder } : null,
    tabText: isDark ? { color: '#FFB08A' } : null,
    foot: { color: colors.inkMuted },
  };
  const params = useLocalSearchParams<{ c?: string }>();
  const { hotels } = useStayOdds();
  const collections = useCollections();
  const { width: winW } = useWindowDimensions();
  // the list's own width, not the window's: on the iPhone Duo the system controls sit in a column on the right,
  // and cards sized to the whole window ran under them (Oliver 6 Dec)
  const [listW, setListW] = useState(0);
  const width = listW || winW;
  const [active, setActive] = useState<string>(params.c || collections[0]?.slug || 'overwater-villas');
  const def = collections.find((c) => c.slug === active) ?? collections[0];
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  // Top 10 and Guest favourites are ranked by what guests say, but showed the StayOdds %, so #1 read 98% next to #2 at
  // 99% (QA 12 Dec 2026): those lists show the guest score and are ordered by it (the site's order breaks ties)
  const guestRanked = GUEST_RANKED.has(def?.slug ?? '');
  const newest = def?.slug === NEWEST;
  const rows = useMemo(() => {
    const list = (def?.ids ?? []).map((id) => byId.get(id)).filter(Boolean) as Hotel[];
    if (!guestRanked) return list;
    const g = new Map(list.map((h) => [h.id, computeStayOdds(h).guest100 ?? -1] as const));
    return list.map((h, i) => ({ h, i })).sort((a, b) => g.get(b.h.id)! - g.get(a.h.id)! || a.i - b.i).map((x) => x.h);
  }, [def, byId, guestRanked]);
  // half folded like a laptop: the first hotel stands in the top half, and the list goes on from the second
  const lap = useLaptop({ off: !rows.length });
  const skip = lap.on ? 1 : 0;
  const best = rows[0];
  const bestG = best && guestRanked ? computeStayOdds(best).guest100 : null;
  const cols = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const gap = 14;
  const cardW = Math.floor((Math.min(width, 1400) - 32 - gap * (cols - 1)) / cols);

  const renderItem = ({ item, index }: { item: Hotel; index: number }) => {
    const so = computeStayOdds(item);
    const pct = guestRanked ? so.guest100 : so.greatStayOdds;
    const src = collectionPhoto(item.id, item.thumbnail);
    return (
      <Pressable
        style={[styles.card, { width: cardW, height: Math.round(cardW * (cols === 1 ? 0.7 : 0.75)) }]}
        onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: item.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${newest ? '' : `${index + 1 + skip}. `}${item.name}, ${pct ?? ''}% ${guestRanked ? 'guest score' : 'StayOdds'}`}
      >
        {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <BottomShade />
        {newest ? null : (
          <View style={styles.rank}>
            <Text style={styles.rankText}>{index + 1 + skip}</Text>
          </View>
        )}
        {pct != null && !guestRanked ? (
          <View style={{ position: 'absolute', top: 12, right: 12 }}><ScorePlate value={pct} size={24} logoFor={item} /></View>
        ) : pct != null ? (
          <View style={[styles.pct, styles.pctGuest]}>
            <Ionicons name="people" size={15} color="#FFFFFF" />
            <Text style={styles.pctText}>{pct}%</Text>
          </View>
        ) : null}
        {/* room for our logo in the corner: long names ran under it */}
        <View style={[styles.cardBottom, guestRanked ? { right: 70 } : null]}>
          {item.brand ? <BrandPlate brand={item.brand} height={30} maxWidth={120} style={{ marginBottom: 8 }} /> : null}
          <Text style={styles.name} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.loc} numberOfLines={1}>
            {[item.location, item.country].filter(Boolean).join(', ')}
          </Text>
          {item.visitedByUs ? <Text style={styles.film}>▶ {t('We filmed it')}</Text> : null}
        </View>
        {guestRanked ? <View pointerEvents="none" style={{ position: 'absolute', right: 14, bottom: 14 }}><ScoreLogo tier={logoTier(so.greatStayOdds, item)} size={44} specialOnly /></View> : null}
      </Pressable>
    );
  };

  const header = (
    <View style={styles.head}>
      <Text style={[styles.h1, th.h1]}>{t(def?.title ?? 'Collections')}</Text>
      {def ? (
        <Text style={[styles.sub, th.sub]}>
          {t(def.sub)} {rows.length === 1 ? t('1 hotel') : t('{0} hotels', { 0: rows.length })}.
        </Text>
      ) : null}
      <ChipRow style={{ marginVertical: 12 }} value={active} onPick={setActive} items={collections.map((c) => ({ k: c.slug, name: c.short }))} />
    </View>
  );

  return (
    <>
    <FlatList
      key={`cols-${cols}`}
      style={[styles.screen, th.screen, lap.body]}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && Math.abs(w - listW) > 1) setListW(w);
      }}
      contentContainerStyle={styles.content}
      data={skip ? rows.slice(1) : rows}
      numColumns={cols}
      columnWrapperStyle={cols > 1 ? { gap } : undefined}
      keyExtractor={(h) => h.id}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListFooterComponent={
        <View style={{ gap: 14 }}>
        <LogoGuide isDark={isDark} />
        {newest ? null : <Text style={[styles.foot, th.foot]}>
          {guestRanked
            ? 'Ranked by guest score: verified reviews on Google, Tripadvisor, Booking.com and Expedia. The number on each photo is that guest score.'
            : 'Ranked by StayOdds score: verified guests, published critics and our own filmed stays. A hotel is listed when its own description or location places it in this collection.'}
        </Text>}
        </View>
      }
      initialNumToRender={8}
    />
    <LaptopTop lap={lap}>{best ? <LaptopHotel h={best} line={[newest ? '' : `${t('No.')} 1`, best.location, best.country].filter(Boolean).join(' · ')} score={bestG != null ? <GuestPill value={`${bestG}%`} /> : undefined} /> : null}</LaptopTop>
    </>
  );
}

/** Dark fade behind the text at the bottom of the photo (smooth: no stripes). */
function BottomShade() {
  return <SmoothShade stops={[[0, 0.2], [0.22, 0], [0.4, 0], [1, 0.82]]} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F0E3' },
  content: { padding: 16, paddingBottom: 44, gap: 14 },
  head: { marginBottom: 2 },
  h1: { fontSize: 28, fontWeight: '900', color: '#1B1A17', letterSpacing: -0.5, marginTop: 2 },
  sub: { fontSize: 15, color: '#4A443C', marginTop: 4, lineHeight: 21 },
  tabs: { gap: 8, paddingVertical: 12 },
  tab: { paddingHorizontal: 15, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: '#FDBA74', backgroundColor: '#FFF7ED' },
  tabOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  tabText: { fontSize: 14, fontWeight: '800', color: '#9A3412' },
  tabTextOn: { color: '#FFFFFF' },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#2A2622',
    shadowColor: '#1B1A17',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  rank: { position: 'absolute', top: 12, left: 12, minWidth: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  rankText: { fontSize: 14, fontWeight: '900', color: '#1B1A17' },
  pct: { position: 'absolute', top: 12, right: 12, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  pctGuest: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#0F7A5C' },
  pctText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16 },
  cardBottom: { position: 'absolute', left: 14, right: 14, bottom: 14 },
  name: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', letterSpacing: -0.3 },
  loc: { color: 'rgba(255,255,255,0.9)', fontSize: 14, marginTop: 2 },
  film: { alignSelf: 'flex-start', marginTop: 7, backgroundColor: '#FFE4D6', color: '#9A3412', fontSize: 12, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  foot: { fontSize: 13, color: '#6B6158', lineHeight: 19, marginTop: 6 },
});
