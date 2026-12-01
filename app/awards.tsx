import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { openExternalUrl } from '../lib/api';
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
import { useStayOdds } from '../lib/store';
import { Colors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { routes } from '../lib/nav';

export default function AwardListsScreen() {
  const router = useRouter();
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
      <Pressable style={styles.row} onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: item.id } })}>
        <Text style={styles.rank}>{rankNum}</Text>
        <Image source={{ uri: item.thumbnail }} style={styles.thumb} />
        <View style={styles.rowBody}>
          <Text style={styles.name} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {item.location}, {item.country}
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
    <View>
      <View style={styles.tabs}>
        {AWARD_LISTS.map((l) => (
          <Pressable key={l.id} onPress={() => setActive(l.id)} style={[styles.tab, active === l.id && styles.tabOn]}>
            <Text style={[styles.tabText, active === l.id && styles.tabTextOn]}>{l.short}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.h1}>{def.title}</Text>
      <Text style={styles.note}>{def.note(rows.length)}</Text>
      <Pressable
        style={styles.mapBtn}
        onPress={() => router.push(routes.map(active) as never)}
      >
        <Ionicons name="map-outline" size={16} color="#FFFFFF" />
        <Text style={styles.mapBtnText}>Show these hotels on the map</Text>
      </Pressable>
    </View>
  );

  const footer = (
    <View style={styles.about}>
      <Text style={styles.aboutTitle}>{explainer.title}</Text>
      <Text style={styles.aboutBody}>{explainer.body}</Text>
      {'levels' in explainer
        ? (explainer as typeof MICHELIN_EXPLAINER).levels.map((l) => (
            <Text key={l} style={styles.aboutBullet}>
              • {l}
            </Text>
          ))
        : null}
      {'footer' in explainer ? <Text style={styles.aboutBody}>{(explainer as typeof MICHELIN_EXPLAINER).footer}</Text> : null}
      <Pressable onPress={() => openExternalUrl(explainer.sourceUrl)}>
        <Text style={styles.source}>Source ↗</Text>
      </Pressable>
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={rows}
      keyExtractor={(h) => h.id}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      initialNumToRender={20}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF6F0' },
  content: { padding: 16, paddingBottom: 44 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#F2D7C3', backgroundColor: '#FFEFE4' },
  tabOn: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  tabText: { fontSize: 13, fontWeight: '700', color: '#4A443C' },
  tabTextOn: { color: '#FFFFFF' },
  h1: { fontSize: 24, fontWeight: '900', color: '#1B1A17', letterSpacing: -0.4 },
  note: { fontSize: 13.5, color: '#4A443C', marginTop: 4, marginBottom: 12 },
  mapBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: '#E8501A', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 999, marginBottom: 14 },
  mapBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFEFE4', borderRadius: 18, padding: 12, marginBottom: 9, borderWidth: 1, borderColor: '#F2D7C3' },
  rank: { width: 30, textAlign: 'center', fontSize: 16, fontWeight: '900', color: '#E8501A' },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#FFFFFF' },
  rowBody: { flex: 1 },
  name: { fontSize: 15, fontWeight: '800', color: '#1B1A17' },
  meta: { fontSize: 12, color: '#4A443C', marginTop: 2 },
  scoreBox: { alignItems: 'flex-end', minWidth: 50 },
  score: { fontSize: 20, fontWeight: '900', color: '#E8501A', letterSpacing: -0.5 },
  scoreLbl: { fontSize: 9.5, fontWeight: '800', color: '#C2410C', textTransform: 'uppercase' },
  about: { marginTop: 18, backgroundColor: '#FFEFE4', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#F2D7C3' },
  aboutTitle: { fontSize: 16, fontWeight: '900', color: '#1B1A17', marginBottom: 6 },
  aboutBody: { fontSize: 13.5, lineHeight: 20, color: '#4A443C', marginBottom: 6 },
  aboutBullet: { fontSize: 13.5, color: '#1B1A17', marginBottom: 2 },
  source: { color: '#E8501A', fontWeight: '800', marginTop: 4 },
});
