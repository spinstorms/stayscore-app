import { Ionicons } from '../../../lib/SystemIcon';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../lib/TText';
import { InlineVideo } from '../../../components/video/InlineVideo';
import { VideoHotels } from '../../../components/video/VideoHotels';
import { hotelsInVideo } from '../../../lib/videoMatch';
import { computeStayOdds } from '../../../lib/scoring';
import { useRouter } from 'expo-router';
import { openExternalUrl } from '../../../lib/api';
import { useAdaptiveLayout } from '../../../lib/layout';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { VideoItem } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { UnchartedHubBar } from '../../../components/UnchartedHubBar';
import { FullPageBar } from '../../../components/SimplePageBar';
import { withSimple } from '../../../components/SimplePages';
import { SimpleWatch } from '../../../components/SimplePagesMore';
import { t } from '../../../lib/i18n';
import { dkTone } from '../../../lib/appearance';

export function WatchScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { videos, shorts, hotels, refreshing, refresh } = useStayOdds();
  const router = useRouter();
  const { isSplitScreen, width: winW, horizontalPadding } = useAdaptiveLayout();
  const { isDark } = useThemeColors();
  const twoCol = isSplitScreen || winW >= 620;
  // same palette as Deals and the website's /links page
  const c = {
    page: isDark ? dkTone('#17120F') : '#FBF7F2',
    card: isDark ? dkTone('#1E1915') : '#FFFFFF',
    line: isDark ? dkTone('#3A302A') : '#EADFD3',
    ink: isDark ? '#F5EEE8' : '#1F1A16',
    sub: isDark ? '#C9BBAF' : '#6B6158',
    soft: isDark ? dkTone('#2A211B') : '#FFF1E8',
    coral: '#E8501A',
  };

  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    videos.forEach((v) => v.category && counts.set(v.category, (counts.get(v.category) || 0) + 1));
    return ['All', ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)];
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => {
      if (category !== 'All' && v.category !== category) return false;
      if (!q) return true;
      return [v.title, v.location, v.summary?.tldr].filter(Boolean).join(' ').toLowerCase().includes(q);
    });
  }, [videos, category, query]);

  const featured = filteredVideos[0] || null;
  const rest = featured ? filteredVideos.slice(1) : [];
  const meta = (v: VideoItem) => [v.location, v.publishedDate ? fmtDate(v.publishedDate) : null].filter(Boolean).join(' · ');

  return (
    <ScrollView keyboardDismissMode="on-drag"
      style={{ flex: 1, backgroundColor: c.page }}
      contentContainerStyle={{ paddingBottom: 56 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.coral} />}
    >
      {!embedded ? (
        <View style={{ paddingHorizontal: horizontalPadding, paddingTop: 12 }}>
          <UnchartedHubBar active="watch" />
        </View>
      ) : null}

      {/* header */}
      <View style={{ paddingHorizontal: horizontalPadding, paddingTop: 10, gap: 6 }}>
        <FullPageBar page="watch" noWatch style={{ marginBottom: 6 }} />
        <Text style={[s.kicker, { color: c.coral }]}>{t('WATCH')}</Text>
        <Text style={[s.h1, { color: c.ink }]} accessibilityRole="header">
          {t('Every hotel, filmed on our own stays')}
        </Text>
        <Text style={[s.lead, { color: c.sub }]}>
          {videos.length} {t('full hotel reviews')} · {shorts.length} {t('shorts')}. {t('Self-funded, honest, and scored.')}
        </Text>
        <Pressable
          onPress={() => openExternalUrl('https://www.youtube.com/@TheUnchartedItinerary?sub_confirmation=1')}
          style={[s.subscribe, { backgroundColor: '#E11D2E' }]}
          accessibilityRole="link"
        >
          <Ionicons name="logo-youtube" size={16} color="#FFFFFF" />
          <Text style={s.subscribeText}>{t('Subscribe on YouTube')}</Text>
        </Pressable>
      </View>

      {/* search + chips */}
      <View style={[s.search, { marginHorizontal: horizontalPadding, borderColor: c.line, backgroundColor: c.card }]}>
        <Ionicons name="search" size={16} color={c.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Search hotels, places or cameras…')}
          placeholderTextColor={c.sub}
          style={{ flex: 1, color: c.ink, fontSize: 14.5, fontWeight: '600' }}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={c.sub} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chips, { paddingHorizontal: horizontalPadding }]}>
        {categories.map((cat) => {
          const on = category === cat;
          return (
            <Pressable accessibilityRole="button"
              key={cat}
              onPress={() => setCategory(cat)}
              style={[s.chip, { borderColor: c.line, backgroundColor: on ? c.ink : c.card }]}
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.chipText, { color: on ? c.page : c.ink }]}>{t(cat)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!featured ? <Text style={{ color: c.sub, textAlign: 'center', padding: 28 }}>{t('Nothing matches that search.')}</Text> : null}

      {/* latest episode */}
      {featured ? (
        <View style={{ paddingHorizontal: horizontalPadding }}>
          <Text style={[s.label, { color: c.sub }]}>{t('Latest episode')}</Text>
          <View style={[s.feature, { backgroundColor: c.card, borderColor: c.line }]}>
            <InlineVideo url={featured.url} thumbnail={featured.thumbnail || featured.fallbackThumbnail} badge={featured.category || undefined} />
            <View style={{ padding: 16, gap: 6 }}>
              <Text style={[s.featureTitle, { color: c.ink }]} numberOfLines={3}>{featured.title}</Text>
              <Text style={{ color: c.sub, fontSize: 12.5, fontWeight: '600' }}>{meta(featured)}</Text>
              {featured.summary?.tldr ? (
                <Text style={{ color: c.ink, fontSize: 14, lineHeight: 20, marginTop: 4 }} numberOfLines={5}>{featured.summary.tldr}</Text>
              ) : null}
              <VideoHotels video={featured} hotels={hotels} dark={isDark} />
              <Pressable onPress={() => openExternalUrl(featured.url)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }} accessibilityRole="link">
                <Ionicons name="logo-youtube" size={15} color="#E11D2E" />
                <Text style={{ color: c.ink, fontWeight: '800', fontSize: 13 }}>{t('Open on YouTube')} ↗</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* shorts */}
      {shorts.length > 0 && !query && category === 'All' ? (
        <View style={{ marginTop: 26 }}>
          <View style={{ paddingHorizontal: horizontalPadding, marginBottom: 10 }}>
            <Text style={[s.h2, { color: c.ink }]}>{t('Shorts')}</Text>
            <Text style={{ color: c.sub, fontSize: 13.5, marginTop: 2 }}>{t('A minute at each hotel.')}</Text>
          </View>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={shorts.slice(0, 24)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, gap: 10 }}
            renderItem={({ item }) => (
              <View style={{ width: 138 }}>
                <InlineVideo url={item.url} thumbnail={item.thumbnail || item.fallbackThumbnail} aspect={9 / 16} style={{ borderRadius: 16 }} />
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: c.ink, marginTop: 6, lineHeight: 16 }} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.9}>{item.title}</Text>
                {(() => {
                  // the hotel in this Short and its score, one tap to its page (Oliver 5 Dec)
                  const h = hotelsInVideo(item, hotels)[0];
                  if (!h) return null;
                  const odds = computeStayOdds(h).greatStayOdds;
                  return (
                    <Pressable
                      onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id } })}
                      accessibilityRole="button"
                      accessibilityLabel={`${h.name}${odds != null ? `, StayOdds ${odds} percent` : ''}. Open hotel`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5, backgroundColor: c.soft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 5 }}
                    >
                      {odds != null ? <Text style={{ color: c.coral, fontSize: 15, fontWeight: '900' }}>{odds}%</Text> : null}
                      <Text style={{ color: c.ink, fontSize: 12, fontWeight: '800', flex: 1 }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.92}>{h.name.split(',')[0]}</Text>
                      <Ionicons name="chevron-forward" size={13} color={c.sub} />
                    </Pressable>
                  );
                })()}
              </View>
            )}
          />
        </View>
      ) : null}

      {/* all episodes */}
      {rest.length ? (
        <View style={{ paddingHorizontal: horizontalPadding, marginTop: 26 }}>
          <Text style={[s.h2, { color: c.ink, marginBottom: 10 }]}>
            {category === 'All' ? t('All episodes') : t(category)} <Text style={{ color: c.sub, fontWeight: '700' }}>{rest.length}</Text>
          </Text>
          <View style={twoCol ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : { gap: 12 }}>
            {rest.map((v) => (
              <View key={v.id} style={[s.ep, { backgroundColor: c.card, borderColor: c.line }, twoCol && { flexBasis: '48%', flexGrow: 1 }]}>
                <InlineVideo url={v.url} thumbnail={v.thumbnail || v.fallbackThumbnail} badge={v.category || undefined} />
                <View style={{ padding: 12, gap: 4 }}>
                  <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15.5, lineHeight: 20 }} numberOfLines={2}>{v.title}</Text>
                  <Text style={{ color: c.sub, fontSize: 12.5, fontWeight: '600' }}>{meta(v)}</Text>
                  {v.summary?.tldr ? (
                    <Text style={{ color: c.sub, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>{v.summary.tldr}</Text>
                  ) : null}
                  <VideoHotels video={v} hotels={hotels} dark={isDark} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function fmtDate(d: string) {
  const dt = new Date(`${d.slice(0, 10)}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const s = StyleSheet.create({
  kicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1.4 },
  h1: { fontSize: 28, fontWeight: '900', letterSpacing: -0.5, lineHeight: 32 },
  lead: { fontSize: 15, lineHeight: 21 },
  subscribe: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, marginTop: 6 },
  subscribeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 44, marginTop: 18 },
  chips: { gap: 8, paddingVertical: 14 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontWeight: '800', fontSize: 13.5 },
  label: { fontSize: 12, fontWeight: '800', marginBottom: 8, marginTop: 4 },
  feature: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  featureTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.3, lineHeight: 25 },
  h2: { fontSize: 21, fontWeight: '900', letterSpacing: -0.3 },
  ep: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
});

export default lazyTab(withSimple('watch', WatchScreen, SimpleWatch), undefined, undefined, 3500);
