import { Ionicons } from '../lib/SystemIcon';
import { Image } from '../components/SafeImage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
// a bundled photo of the hotel's country shows at once, and stays if the hotel's own photo can't load (Oliver 22 Dec: on
// mobile data the Award Lists had empty photo boxes)
import { regionalPhotoForHotel, regionalPhotoForPlace } from '../lib/regionalPhotos';
import {
  AWARD_LISTS,
  LALISTE_EXPLAINER,
  MICHELIN_EXPLAINER,
  TL_EXPLAINER,
  W50_EXPLAINER,
  awardList,
  guestScore,
  laListeScore,
  tlRank,
  w50Rank,
  type AwardListId,
} from '../lib/awards';
import { FullPageBar } from '../components/SimplePageBar';
import { withSimple } from '../components/SimplePages';
import { FullHead, SimpleAwards } from '../components/SimplePagesMore';
import { t } from '../lib/i18n';
import { useStayOdds } from '../lib/store';
import { Colors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';

function AwardListsScreen() {
  const router = useRouter();
  // iPad landscape: two columns, bigger photos, so a list of 100 doesn't run as thin strips across an empty screen
  // (QA 12 Dec 2026)
  const { width: winW } = useWindowDimensions();
  const cols = winW >= 1000 ? 2 : 1;
  // follows Light/Dark (Oliver 6 Dec: every screen must match the phone's mode)
  const { isDark, colors } = useThemeColors();
  const card = isDark ? { backgroundColor: colors.unchartedTint, borderColor: colors.unchartedBorder } : null;
  const ink = { color: colors.inkPrimary };
  const ink2 = { color: colors.inkSecondary };
  const params = useLocalSearchParams<{ list?: string }>();
  const { hotels } = useStayOdds();
  const initial = (AWARD_LISTS.find((l) => l.id === params.list)?.id || 'w50') as AwardListId;
  const [active, setActive] = useState<AwardListId>(initial);
  const def = AWARD_LISTS.find((l) => l.id === active)!;
  const rows = useMemo(() => awardList(hotels, active), [hotels, active]);
  const explainer =
    active === 'w50'
      ? W50_EXPLAINER
      : active === 'tl100'
        ? TL_EXPLAINER
        : active === 'laliste'
          ? LALISTE_EXPLAINER
          : MICHELIN_EXPLAINER;

  const renderItem = ({ item, index }: { item: Hotel; index: number }) => {
    const g = guestScore(item);
    const ll = active === 'laliste' ? laListeScore(item) : null;
    const rankNum = active === 'w50' ? w50Rank(item) : active === 'tl100' ? tlRank(item) : index + 1;
    return (
      <Pressable accessibilityRole="button" style={[styles.row, card, cols > 1 && { flex: 1, marginHorizontal: 4.5, padding: 14 }]} onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: item.id } })}>
        <Text style={styles.rank}>{rankNum}</Text>
        <Image source={resolveHotelPhotoSource(item.id, item.thumbnail)} placeholder={regionalPhotoForHotel(item.id) ?? regionalPhotoForPlace(item.country)} placeholderContentFit="cover" style={[styles.thumb, cols > 1 && { width: 84, height: 84, borderRadius: 14 }]} contentFit="cover" cachePolicy="memory-disk" />
        <View style={styles.rowBody}>
          <Text style={[styles.name, ink, item.name.length > 40 && { fontSize: 14 }]} numberOfLines={3}>
            {item.name}
          </Text>
          <Text style={[styles.meta, ink2]} numberOfLines={1}>
            {[item.location, item.country].filter(Boolean).join(", ")}
          </Text>
        </View>
        <View style={styles.scoreBox}>
          {active === 'laliste' && ll != null ? (
            <>
              <Text style={styles.score}>{ll}</Text>
              <Text style={styles.scoreLbl}>LA LISTE</Text>
            </>
          ) : (
            <>
              <Text style={styles.score}>{g ?? '—'}</Text>
              <Text style={styles.scoreLbl}>{g != null ? 'guests' : 'no score'}</Text>
            </>
          )}
        </View>
      </Pressable>
    );
  };

  const header = (
    <>
    <FullHead title={t('Award Lists')} />
    <FullPageBar page="brands" noWatch style={{ marginBottom: 12 }} />
    <View style={styles.cockpit}>
      <Text style={styles.cockpitKicker}>OFFICIAL LUXURY DISTINCTIONS</Text>
      <Text style={styles.h1}>{def.title}</Text>
      <Text style={styles.note}>{def.note(rows.length)}</Text>
      <View style={styles.tabs}>
        {AWARD_LISTS.map((l) => (
          <Pressable accessibilityRole="button" key={l.id} onPress={() => setActive(l.id)} style={[styles.tab, active === l.id && styles.tabOn]}>
            <Text style={[styles.tabText, active === l.id && styles.tabTextOn]}>{l.short}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button"
        style={styles.mapBtn}
        onPress={() => router.push(routes.map(active) as never)}
      >
        <Ionicons name="globe-outline" size={16} color="#FFFFFF" />
        <Text style={styles.mapBtnText}>Explore these hotels on 3D Globe →</Text>
      </Pressable>
    </View>
    </>
  );

  const footer = (
    <View style={[styles.about, card]}>
      <Text style={[styles.aboutTitle, ink]}>{explainer.title}</Text>
      <Text style={[styles.aboutBody, ink2]}>{explainer.body}</Text>
      {'levels' in explainer
        ? (explainer as typeof MICHELIN_EXPLAINER).levels.map((l) => (
            <Text key={l} style={[styles.aboutBullet, ink]}>
              • {l}
            </Text>
          ))
        : null}
      {'footer' in explainer ? <Text style={[styles.aboutBody, ink2]}>{(explainer as typeof MICHELIN_EXPLAINER).footer}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => openExternalUrl(explainer.sourceUrl)}>
        <Text style={styles.source}>Source ↗</Text>
      </Pressable>
    </View>
  );

  return (
    <FlatList
      style={[styles.screen, { backgroundColor: colors.bgCanvas }]}
      contentContainerStyle={styles.content}
      data={rows}
      keyExtractor={(h) => h.id}
      renderItem={renderItem}
      key={`cols-${cols}`}
      numColumns={cols}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      initialNumToRender={20}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF6F0' },
  content: { padding: 16, paddingBottom: 44 },
  cockpit: {
    backgroundColor: '#1D1916',
    borderRadius: 24,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#1B1A17',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  cockpitKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, color: '#FF8C5A', marginBottom: 4 },
  tabs: { flexDirection: 'row', gap: 7, marginTop: 12, marginBottom: 14, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.10)' },
  tabOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  tabText: { fontSize: 12.5, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },
  tabTextOn: { color: '#FFFFFF' },
  h1: { fontSize: 23, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.4 },
  note: { fontSize: 13.5, color: 'rgba(255,255,255,0.78)', marginTop: 4, lineHeight: 19 },
  mapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#E8501A', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 14 },
  mapBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 12, marginBottom: 9, borderWidth: 1, borderColor: '#E6D6C5' },
  rank: { width: 30, textAlign: 'center', fontSize: 16, fontWeight: '900', color: '#E8501A' },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#FFFFFF' },
  rowBody: { flex: 1 },
  name: { fontSize: 15, fontWeight: '800', color: '#1B1A17' },
  meta: { fontSize: 12, color: '#4A443C', marginTop: 2 },
  scoreBox: { alignItems: 'flex-end', minWidth: 50 },
  score: { fontSize: 20, fontWeight: '900', color: '#E8501A', letterSpacing: -0.5 },
  scoreLbl: { fontSize: 11, fontWeight: '800', color: '#C2410C', textTransform: 'uppercase' },
  about: { marginTop: 18, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#E6D6C5' },
  aboutTitle: { fontSize: 16, fontWeight: '900', color: '#1B1A17', marginBottom: 6 },
  aboutBody: { fontSize: 13.5, lineHeight: 20, color: '#4A443C', marginBottom: 6 },
  aboutBullet: { fontSize: 13.5, color: '#1B1A17', marginBottom: 2 },
  source: { color: '#E8501A', fontWeight: '800', marginTop: 4 },
});

export default withSimple('brands', AwardListsScreen, SimpleAwards, (p) => p.list ?? '', true);
