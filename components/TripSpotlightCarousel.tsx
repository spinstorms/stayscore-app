import { calendarDaysUntil, tripCountdown } from '../lib/countdown';
import { Image as ExpoImage } from './SafeImage';
import React, { useState } from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { t } from '../lib/i18n';
import type { TripCollection } from '../lib/store';
import type { Hotel } from '../lib/types';

type Item = { trip: TripCollection; start?: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Best photo for a big card: our card photo (or the thumbnail), the same one the trip pages show. The first gallery
 * image is sometimes the hotel's logo (final QA 12 Dec: a huge Maison Mystique crest instead of a photo), so the
 * gallery is only a last resort, skipping anything that looks like a logo.
 */
function coverSource(h?: Hotel) {
  if (!h) return undefined;
  const own = resolveHotelPhotoSource(h.id, h.thumbnail);
  if (own) return own;
  const big = h.gallery?.find((u) => /^https?:/.test(u) && !/logo|brand|crest|\.svg/i.test(u));
  return big ? { uri: big } : undefined;
}

function whenLabel(start?: string, month?: number): string | null {
  if (start && /^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const [, m, d] = start.split('-').map(Number);
    // the same count and words as every other screen (lib/countdown): "Trip starts in 210 days · 10 Jul"
    const days = calendarDaysUntil(start);
    const date = `${d} ${MONTHS[m - 1]}`;
    const lead = tripCountdown(days);
    return lead ? `${lead} · ${date}` : date;
  }
  return month ? MONTHS[month - 1] : null;
}

/**
 * Home's trip card. One trip: a single card. Two or more: "N trips coming up", soonest first,
 * swipe sideways between them (each opens the Trip Planner).
 */
export function TripSpotlightCarousel({
  trips,
  hotels,
  fallbackHotel,
  onOpen,
  height,
}: {
  trips: Item[];
  hotels: Hotel[];
  fallbackHotel?: Hotel;
  onOpen: (tripId?: string) => void;
  /** Fixed height, so the card lines up exactly with the card beside it */
  height?: number;
}) {
  const hStyle = height ? { height, minHeight: height } : null;
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const [page, setPage] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    setW(Math.round(e.nativeEvent.layout.width));
    setH(Math.round(e.nativeEvent.layout.height));
  };
  const byId = new Map(hotels.map((h) => [h.id, h] as const));
  const many = trips.length > 1;

  const card = (item: Item | null, i: number) => {
    const stops = (item?.trip.hotelIds ?? []).map((id) => byId.get(id.split('~')[0])).filter((h): h is Hotel => Boolean(h));
    const cover = stops[0] || fallbackHotel;
    const route = stops.length
      ? stops.slice(0, 3).map((h) => h.name.split(',')[0]).join(' → ')
      : t('Build & explore your multi-hotel route on our 3D globe.');
    const when = item ? whenLabel(item.start, item.trip.targetMonth) : null;
    return (
      <Pressable
        key={item?.trip.id ?? 'empty'}
        onPress={() => onOpen(item?.trip.id)}
        style={[styles.card, hStyle, w ? { width: w } : null, !height && h ? { height: h } : null]}
        accessibilityRole="button"
        accessibilityLabel={item ? `${item.trip.name}. ${route}` : t('Trip Planner')}
      >
        {cover ? <ExpoImage source={coverSource(cover)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18, 15, 13, 0.32)' }]} />
        <View style={styles.topRow}>
          <View style={styles.kicker}>
            <Text style={styles.kickerText}>
              {many ? `${trips.length} ${t('TRIPS COMING UP')}` : t('3D TRIP PLANNER')}
            </Text>
          </View>
          <View style={styles.pill}>
            <Text style={styles.pillText}>
              {stops.length ? `${stops.length} ${stops.length === 1 ? t('stop') : t('stops')}` : t('Open route')}
            </Text>
          </View>
        </View>
        <View style={styles.panel}>
          {when ? <Text style={styles.when}>{when}</Text> : null}
          <Text style={styles.title} numberOfLines={1}>
            {item ? item.trip.name : t('Multi-Hotel Trip Planner')}
          </Text>
          <Text style={styles.route} numberOfLines={2}>
            {route}
          </Text>
          {many ? (
            <View style={styles.dots}>
              {trips.map((x, j) => (
                <View key={x.trip.id} style={[styles.dot, j === (i === -1 ? page : i) && styles.dotOn]} />
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  };

  if (!many) {
    return (
      <View onLayout={onLayout} style={[styles.wrap, hStyle]}>
        {card(trips[0] ?? null, 0)}
      </View>
    );
  }
  return (
    <View onLayout={onLayout} style={[styles.wrap, hStyle]}>
      {w ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, w)))}
        >
          {trips.map((it, i) => card(it, i))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // flex: 1 fills a side-by-side slot, so the card is as tall as the one next to it
  wrap: { flex: 1, minHeight: 280, borderRadius: 24, overflow: 'hidden', backgroundColor: '#1D1916' },
  card: { minHeight: 280, padding: 16, justifyContent: 'space-between', overflow: 'hidden', backgroundColor: '#1D1916' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  kicker: { backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  kickerText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  pill: { backgroundColor: 'rgba(20,18,16,0.72)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  panel: { zIndex: 2, backgroundColor: 'rgba(20,18,16,0.76)', borderRadius: 16, padding: 13, gap: 3 },
  when: { color: '#FFB08A', fontSize: 12, fontWeight: '800' },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  route: { color: 'rgba(255,255,255,0.86)', fontSize: 12.5, fontWeight: '600' },
  dots: { flexDirection: 'row', gap: 5, marginTop: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotOn: { backgroundColor: '#FFFFFF', width: 16 },
});
