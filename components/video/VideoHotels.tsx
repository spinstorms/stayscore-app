import { Ionicons } from '../../lib/SystemIcon';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '../../lib/TText';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { computeStayOdds } from '../../lib/scoring';
import type { Hotel, VideoItem } from '../../lib/types';
import { Image } from '../SafeImage';
import { youtubeId } from './youtube';
import { dkTone } from '../../lib/appearance';

/**
 * The hotels a video features (Oliver 5 Dec: "see the rating straight from the video"). Matched by the
 * hotel's own film, its Shorts, or its name in the video title; our own stays first, at most 3.
 */
export function hotelsInVideo(v: VideoItem, hotels: Hotel[]): Hotel[] {
  const id = youtubeId(v.url) || v.id;
  const title = (v.title || '').toLowerCase();
  const out: Hotel[] = [];
  const add = (h: Hotel) => {
    if (!out.some((x) => x.id === h.id)) out.push(h);
  };
  for (const h of hotels) {
    if (h.videoId && (h.videoId === id || h.videoId === v.id)) add(h);
    else if (h.shorts?.some((s) => s.id === id || (id && s.url?.includes(id)))) add(h);
    else if (h.youtubeReviews?.some((r) => id && r.sourceUrl?.includes(id))) add(h);
  }
  if (!out.length) {
    for (const h of hotels) {
      const short = h.name.split(',')[0].replace(/^The\s+/i, '').trim().toLowerCase();
      // "Park Hyatt Maldives Hadahaa" is "Park Hyatt Maldives" in a Short's title: try the first 3 words too
      const first3 = short.split(/\s+/).slice(0, 3).join(' ');
      // hashtags drop the spaces: "#Parkhyattmaldives" (Oliver 14 Dec: 13 Park Hyatt Shorts, the hotel listed one)
      const tight = title.replace(/[^a-z0-9]/g, '');
      const glue = (x: string) => x.replace(/[^a-z0-9]/g, '');
      if (
        (short.length >= 6 && title.includes(short)) ||
        (first3.length >= 12 && first3.split(' ').length === 3 && title.includes(first3)) ||
        (glue(short).length >= 12 && tight.includes(glue(short))) ||
        (first3.split(' ').length === 3 && glue(first3).length >= 12 && tight.includes(glue(first3)))
      )
        add(h);
    }
  }
  return out.sort((a, b) => Number(!!b.visitedByUs) - Number(!!a.visitedByUs)).slice(0, 3);
}

/** One tappable chip per hotel in the video: photo, name and its StayOdds score; opens the hotel. */
export function VideoHotels({
  video,
  hotels,
  dark,
  compact = false,
}: {
  video: VideoItem;
  hotels: Hotel[];
  dark: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const list = useMemo(() => hotelsInVideo(video, hotels), [video, hotels]);
  if (!list.length) return null;
  const ink = dark ? '#F5EEE8' : '#1F1A16';
  const sub = dark ? '#C9BBAF' : '#6B6158';
  const bg = dark ? dkTone('#2A211B') : '#FFF1E8';
  const score = dark ? '#FF8C5A' : '#E8501A';

  const chips = list.map((h) => {
    const odds = computeStayOdds(h).greatStayOdds;
    const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
    return (
      <Pressable
        key={h.id}
        onPress={() => router.push({ pathname: '/hotel/[id]', params: { id: h.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${h.name}${odds != null ? `, StayOdds ${odds} percent` : ''}. Open hotel`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: bg,
          borderRadius: 14,
          padding: 6,
          paddingRight: 12,
          opacity: pressed ? 0.7 : 1,
          maxWidth: compact ? 260 : undefined,
        })}
      >
        {photo ? <Image source={photo} style={{ width: 40, height: 40, borderRadius: 10 }} contentFit="cover" cachePolicy="memory-disk" /> : null}
        {odds != null ? (
          <Text style={{ color: score, fontSize: 20, fontWeight: '900' }}>{odds}%</Text>
        ) : null}
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: ink, fontSize: 14, fontWeight: '800' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
            {h.name.split(',')[0]}
          </Text>
          <Text style={{ color: sub, fontSize: 11.5, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {[h.location, h.country].filter(Boolean).join(', ')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={sub} style={{ marginLeft: 'auto' }} />
      </Pressable>
    );
  });

  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      <Text style={{ color: sub, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>
        {list.length > 1 ? 'HOTELS IN THIS VIDEO' : 'HOTEL IN THIS VIDEO'}
      </Text>
      {compact ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {chips}
        </ScrollView>
      ) : (
        <View style={{ gap: 8 }}>{chips}</View>
      )}
    </View>
  );
}
