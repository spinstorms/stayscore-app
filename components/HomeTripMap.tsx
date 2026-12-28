import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { facePhoto } from '../lib/photoSharp';

import { computeStayOdds } from '../lib/scoring';
import type { TripCollection } from '../lib/store';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { PageTabs } from './FullPage';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { TripMapTile } from './WideHome';

/**
 * Home's map on an open screen (Oliver, 28 Dec 2026: "they don't exactly fit everything else now"): one card. The map is
 * clean, with only the hotels' logos and "Fly my trip"; under it each stop is a photo you tap. The trips to choose from are
 * the same chips as the top of the page.
 */
export function HomeTripMap({ w, hotels, trips, list, idx, onPick, onOpenTrip, onOpenHotel }: {
  w: number;
  hotels: Hotel[];
  trips: TripCollection[];
  list: TripCollection[];
  idx: number;
  onPick: (i: number) => void;
  onOpenTrip: () => void;
  onOpenHotel: (h: Hotel) => void;
}) {
  const { isDark } = useThemeColors();
  const trip = list[idx];
  if (!trip) return null;
  const stops = trip.hotelIds.map((id) => hotels.find((h) => h.id === id)).filter((h): h is Hotel => Boolean(h));
  if (!stops.length) return null;
  const inner = w - 24;
  const fits = stops.length <= 4;
  const tile = fits ? Math.floor((inner - 10 * (stops.length - 1)) / stops.length) : Math.floor(inner / 3.4);
  const row = stops.map((h, i) => {
    const p = facePhoto(h);
    const odds = computeStayOdds(h).greatStayOdds;
    return (
      <PressableBounce key={`${h.id}-${i}`} scaleTo={0.97} wrapStyle={{ width: tile }} onPress={() => { lightImpact(); onOpenHotel(h); }} accessibilityRole="button" accessibilityLabel={`${i + 1}, ${h.name}${odds != null ? `, ${odds}%` : ''}`} style={{ width: tile, height: 150, borderRadius: 18, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: '#3A342F' }}>
        <Image source={p.source} placeholder={p.placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        <SmoothShade stops={[[0, 0.15], [0.35, 0], [0.5, 0.15], [1, 0.95]]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}><Text style={{ fontSize: 15, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.1}>{i + 1}</Text></View>
          <BrandPlate brand={h.brand} hotelId={h.id} height={15} maxWidth={tile * 0.5} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 11 }}>
          <Text style={{ flex: 1, fontSize: 17, lineHeight: 21, fontWeight: '800', color: '#FFFFFF' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{h.name}</Text>
          {odds != null ? <Text style={{ fontSize: 22, lineHeight: 26, fontWeight: '900', color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{odds}%</Text> : null}
        </View>
      </PressableBounce>
    );
  });
  return (
    <View style={{ gap: 12 }}>
      {list.length > 1 ? (
        <PageTabs edge={0} tabs={list.map((x, i) => ({ k: String(i), n: x.name }))} value={String(idx)} onChange={(k) => { lightImpact(); onPick(Number(k)); }} />
      ) : null}
      <View style={{ borderRadius: 26, padding: 12, gap: 12, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }}>
        <View style={{ flexDirection: 'row' }}>
          <TripMapTile hotels={hotels} trips={trips} tripId={trip.id} height={w >= 900 ? 420 : 330} onOpen={onOpenTrip} flex={1} logoPins plain />
        </View>
        {fits ? <View style={{ flexDirection: 'row', gap: 10 }}>{row}</View> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{row}</ScrollView>
        )}
      </View>
    </View>
  );
}
