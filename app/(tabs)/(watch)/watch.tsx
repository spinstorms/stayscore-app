import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { InlineVideo } from '../../../components/video/InlineVideo';
import { openExternalUrl } from '../../../lib/api';
import { useAdaptiveLayout } from '../../../lib/layout';
import { useStayOdds } from '../../../lib/store';
import { Colors } from '../../../lib/theme';
import type { VideoItem } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { UnchartedHubBar } from '../../../components/UnchartedHubBar';
import { t } from '../../../lib/i18n';

export function WatchScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { videos, shorts, refreshing, refresh } = useStayOdds();
  const { isSplitScreen, width: winW, horizontalPadding } = useAdaptiveLayout();
  const twoCol = isSplitScreen || winW >= 620;

  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    videos.forEach((v) => {
      if (v.category) set.add(v.category);
    });
    return Array.from(set);
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => {
      if (category !== 'All' && v.category !== category) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.location || '').toLowerCase().includes(q) ||
        (v.summary?.tldr || '').toLowerCase().includes(q)
      );
    });
  }, [videos, category, query]);

  const featuredVideo = filteredVideos[0] || null;
  const remainingVideos = featuredVideo ? filteredVideos.slice(1) : [];

  const renderVideoCard = (video: VideoItem, isFeatured = false) => (
    <View
      key={video.id}
      style={[
        styles.videoCard,
        isFeatured && styles.featuredCard,
        !isFeatured && twoCol && { flexBasis: '48%', flexGrow: 1 },
      ]}
    >
      <InlineVideo
        url={video.url}
        thumbnail={video.thumbnail || video.fallbackThumbnail}
        badge={video.category || undefined}
        style={{ borderRadius: 14 }}
      />

      <View style={styles.videoBody}>
        <Text style={[styles.videoTitle, isFeatured && styles.featuredTitle]} numberOfLines={2}>
          {video.title}
        </Text>
        <Text style={[styles.videoMeta, isFeatured && styles.featuredMeta]}>
          {[video.location, video.viewsText, video.publishedDate].filter(Boolean).join(' · ')}
        </Text>

        {video.summary?.tldr ? (
          <Text
            style={[styles.videoSummary, isFeatured && styles.featuredSummary]}
            numberOfLines={isFeatured ? 4 : 3}
          >
            {video.summary.tldr}
          </Text>
        ) : null}

        {video.summary?.bestFor ? (
          <View style={styles.bestForPill}>
            <Ionicons name="sparkles" size={12} color="#C2410C" />
            <Text style={styles.bestForText} numberOfLines={1}>
              Best for: {video.summary.bestFor}
            </Text>
          </View>
        ) : null}

        <Pressable style={styles.watchRow} onPress={() => openExternalUrl(video.url)}>
          <Ionicons name="logo-youtube" size={15} color="#DC2626" />
          <Text style={styles.watchCta}>
            Open on YouTube (comments, subscribe)
          </Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: 44 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#FFFFFF" />}
    >
      {!embedded ? (
        <View style={{ paddingHorizontal: horizontalPadding, paddingTop: 12 }}>
          <UnchartedHubBar active="watch" onOrange />
        </View>
      ) : null}

      {/* The Uncharted Itinerary YouTube Channel Orange Header */}
      <View style={[styles.channelBanner, { marginHorizontal: horizontalPadding }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerEyebrow}>{t('THE UNCHARTED ITINERARY ON YOUTUBE')}</Text>
          <Text style={styles.bannerTitle}>
            {videos.length} Full Reviews &amp; {shorts.length} Travel Shorts
          </Text>
          <Text style={styles.bannerSub}>
            Personally filmed episodes — luxury hotel tours, flight reviews, and camera tests.
          </Text>
        </View>
        <Pressable
          style={styles.subBtn}
          onPress={() => openExternalUrl('https://www.youtube.com/@TheUnchartedItinerary?sub_confirmation=1')}
        >
          <Ionicons name="logo-youtube" size={16} color="#FFFFFF" />
          <Text style={styles.subBtnText}>{t('Subscribe')}</Text>
        </Pressable>
      </View>

      <View style={{ paddingHorizontal: horizontalPadding, paddingTop: 12 }}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={16} color="#6B6257" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search episodes, hotels, destinations, or cameras...')}
            placeholderTextColor="#6B6257"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color="#6B6257" />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.pillRow, { paddingHorizontal: horizontalPadding }]}
      >
        {categories.map((cat) => (
          <Pressable
            key={cat}
            style={[styles.filterPill, category === cat && styles.filterPillActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.filterPillText, category === cat && styles.filterPillTextActive]}>
              {cat}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Featured Latest Episode */}
      {featuredVideo ? (
        <View style={{ paddingHorizontal: horizontalPadding, marginBottom: 18 }}>
          {renderVideoCard(featuredVideo, true)}
        </View>
      ) : null}

      {/* Horizontal Shorts Rail */}
      {shorts.length > 0 ? (
        <View style={styles.shortsSection}>
          <View style={[styles.sectionHeader, { paddingHorizontal: horizontalPadding }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="flash" size={16} color="#FFFFFF" />
              <Text style={styles.sectionTitle}>Quick Resort Shorts ({shorts.length})</Text>
            </View>
            <Text style={styles.sectionHint}>{t('Swipe →')}</Text>
          </View>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={shorts.slice(0, 24)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: horizontalPadding, gap: 10 }}
            renderItem={({ item }) => (
              <View style={styles.shortCard}>
                <InlineVideo url={item.url} thumbnail={item.thumbnail || item.fallbackThumbnail} aspect={9 / 16} badge="SHORT" style={{ borderRadius: 16 }} />
                <Text style={styles.shortTitleBelow} numberOfLines={2}>
                  {item.title}
                </Text>
              </View>
            )}
          />
        </View>
      ) : null}

      {/* All Episodes Grid */}
      <View style={{ paddingHorizontal: horizontalPadding, marginTop: 18 }}>
        <Text style={styles.sectionTitle}>
          More Episodes ({remainingVideos.length})
        </Text>
        <View style={[styles.episodesGrid, twoCol && styles.episodesGridWide]}>
          {remainingVideos.map((v) => renderVideoCard(v, false))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  shortTitleBelow: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF', marginTop: 6 },
  screen: { flex: 1, backgroundColor: '#E8501A' },
  channelBanner: {
    backgroundColor: 'rgba(130, 32, 6, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 22,
    padding: 16,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bannerEyebrow: { fontSize: 10.5, fontWeight: '800', color: '#FFE4D6', letterSpacing: 1.0 },
  bannerTitle: { fontSize: 19.5, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  bannerSub: { fontSize: 12.5, color: 'rgba(255,255,255,0.92)', marginTop: 4, lineHeight: 17 },
  subBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  subBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#141210' },
  pillRow: { gap: 8, paddingVertical: 12 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.36)',
  },
  filterPillActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  filterPillText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  filterPillTextActive: { color: '#C2410C', fontWeight: '800' },

  videoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    padding: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  featuredCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
    borderWidth: 1.5,
  },
  thumbWrap: { position: 'relative', height: 180, backgroundColor: '#111' },
  featuredThumbWrap: { height: 210 },
  thumbImg: { width: '100%', height: '100%' },
  playOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  playCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(232, 80, 26, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(25,27,31,0.86)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  catBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },

  videoBody: { paddingTop: 12, paddingHorizontal: 4, paddingBottom: 4 },
  videoTitle: { fontSize: 16.5, fontWeight: '800', color: '#141210', lineHeight: 21 },
  featuredTitle: { color: '#141210', fontSize: 18.5 },
  videoMeta: { fontSize: 12, color: '#4A433B', marginTop: 4 },
  featuredMeta: { color: '#4A433B' },
  videoSummary: { fontSize: 13, color: '#2F2A25', marginTop: 8, lineHeight: 19 },
  featuredSummary: { color: '#2F2A25' },

  bestForPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    backgroundColor: '#FFEFE4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  bestForPillDark: { backgroundColor: '#FFEFE4' },
  bestForText: { fontSize: 11.5, fontWeight: '700', color: '#9A3412' },

  watchRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  watchCta: { fontSize: 12.5, fontWeight: '800', color: '#141210' },

  shortsSection: {
    backgroundColor: 'rgba(130, 32, 6, 0.24)',
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17.5, fontWeight: '900', color: '#FFFFFF' },
  sectionHint: { fontSize: 12, fontWeight: '700', color: '#FFE4D6' },

  shortCard: { width: 150 },
  shortImg: { width: '100%', height: '100%' },
  shortScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 17, 21, 0.38)',
  },
  shortBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E8501A',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  shortBadgeText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  shortFooter: { position: 'absolute', bottom: 8, left: 8, right: 8 },
  shortTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', lineHeight: 16 },
  shortViews: { color: '#E5E7EB', fontSize: 10.5, marginTop: 3, fontWeight: '600' },

  episodesGrid: { marginTop: 12, gap: 14 },
  episodesGridWide: { flexDirection: 'row', flexWrap: 'wrap' },
});

export default lazyTab(WatchScreen);
