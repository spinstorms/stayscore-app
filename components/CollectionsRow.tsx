import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { collectionPhoto, useCollections } from '../lib/collections';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';

/**
 * Collections on Home (Oliver 6 Dec: they were only in Explore's story circles, so hard to find). One slim row of
 * photo tiles: each collection shown with its best-scoring hotel's photo and brand logo, its name and how many
 * hotels it holds. Phones scroll sideways; wide screens (iPad, Android tablets, an open Duo) fit them all in one row.
 */
/** Hand-picked covers where the top hotel's photo crops badly in a tall tile. Oliver 11 Dec: VIP perks showed the
 *  corner of Fairmont Peace Hotel's roof and a lot of sky. */
const COVER: Record<string, string> = { 'vip-perks': 'baros-maldives' };

export function CollectionsRow({ hotels, onDark = false, fit = false }: { hotels: Hotel[]; onDark?: boolean; fit?: boolean }) {
  const router = useRouter();
  const collections = useCollections();
  const [w, setW] = useState(0);
  const { colors } = useThemeColors();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const tiles = useMemo(
    () => {
      // every tile its own cover: Top 10 and Guest favourites both opened with the same hotel (QA 12 Dec)
      const used = new Set<string>();
      return collections
        .map((c) => {
          const chosen = COVER[c.slug] && c.ids.includes(COVER[c.slug]) ? byId.get(COVER[c.slug]) : undefined;
          const withPhoto = c.ids.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h && (h.thumbnail || resolveHotelPhotoSource(h.id))));
          const top = chosen ?? withPhoto.find((h) => !used.has(h.id)) ?? withPhoto[0];
          if (top) used.add(top.id);
          const count = c.ids.filter((id) => byId.has(id)).length;
          return top && count ? { c, top, count } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    },
    [collections, byId]
  );
  if (!tiles.length) return null;
  const gap = 10;
  // wide screens: every collection in one row, no sideways scroll; phones: about 2.4 tiles in view, so the row reads as scrollable
  const tileW = fit && w > 0 ? Math.max(130, (w - gap * (tiles.length - 1)) / tiles.length) : 148;
  const tileH = fit ? Math.round(Math.min(190, tileW * 1.12)) : 168;
  const ink = onDark ? '#F4EDE3' : colors.inkPrimary;

  const open = (slug?: string) => {
    lightImpact();
    router.push((slug ? { pathname: '/collections', params: { c: slug } } : '/collections') as never);
  };

  return (
    <View style={styles.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={styles.head}>
        <Ionicons name="albums" size={15} color="#E8501A" />
        <Text style={[styles.title, { color: ink }]} accessibilityRole="header">
          {t('Collections')}
        </Text>
        <Pressable onPress={() => open()} hitSlop={10} accessibilityRole="button" style={styles.all}>
          <Text style={styles.allText}>{t('See all')}</Text>
          <Ionicons name="chevron-forward" size={14} color="#E8501A" />
        </Pressable>
      </View>
      <ScrollView horizontal scrollEnabled={!(fit && tileW * tiles.length + gap * (tiles.length - 1) <= w + 1)} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap }}>
        {tiles.map(({ c, top, count }) => {
          const src = collectionPhoto(top.id, top.thumbnail);
          return (
            <Pressable
              key={c.slug}
              onPress={() => open(c.slug)}
              accessibilityRole="button"
              accessibilityLabel={`${c.short}, ${count} ${t('hotels')}`}
              style={[styles.tile, { width: tileW, height: tileH }]}
            >
              {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
              <SmoothShade stops={[[0, 0.1], [0.35, 0], [0.55, 0.15], [1, 0.85]]} />
              <BrandPlate brand={top.brand} hotelId={top.id} height={20} maxWidth={78} style={styles.logo} />
              <View style={styles.bottom}>
                <Text style={styles.name} numberOfLines={2}>
                  {c.short}
                </Text>
                <Text style={styles.count}>
                  {count} {t('hotels')}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 18, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 },
  title: { flex: 1, fontSize: 20, fontWeight: '700' },
  all: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 34, paddingHorizontal: 4 },
  allText: { color: '#E8501A', fontSize: 14, fontWeight: '800' },
  tile: { borderRadius: Platform.OS === 'android' ? 22 : 18, overflow: 'hidden', backgroundColor: '#1D1916' },
  logo: { position: 'absolute', top: 10, left: 10 },
  bottom: { position: 'absolute', left: 12, right: 12, bottom: 11 },
  name: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: -0.2 },
  count: { color: '#E7DFD6', fontSize: 12, fontWeight: '700', marginTop: 2 },
});
