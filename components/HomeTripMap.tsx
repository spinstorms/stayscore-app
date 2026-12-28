import React from 'react';
import { ScorePlate } from './GapChip';
import { StyleSheet, View } from 'react-native';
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
  const mapH = w >= 900 ? 420 : 330;
  // one stop stands beside the map: under it, it was a strip six times as wide as it was high
  const alone = stops.length === 1;
  const tileH = w >= 800 ? 170 : 150;
  // whole rows that fill the width, never a photo cut off at the edge: five stops are three and two
  const most = w >= 800 ? 4 : 3;
  const lines = Math.ceil(stops.length / most);
  const base = Math.floor(stops.length / lines);
  const extra = stops.length % lines;
  const rows = Array.from({ length: lines }, (_, r) => {
    const from = r * base + Math.min(r, extra);
    return stops.slice(from, from + base + (r < extra ? 1 : 0)).map((h, k) => ({ h, i: from + k }));
  });
  const card = (h: Hotel, i: number, tile: number) => {
    const p = facePhoto(h);
    const odds = computeStayOdds(h).greatStayOdds;
    return (
      <PressableBounce key={`${h.id}-${i}`} scaleTo={0.97} wrapStyle={{ width: tile, ...(alone ? { height: mapH } : null) }} onPress={() => { lightImpact(); onOpenHotel(h); }} accessibilityRole="button" accessibilityLabel={`${i + 1}, ${h.name}${odds != null ? `, ${odds}%` : ''}`} style={{ width: tile, height: alone ? mapH : tileH, borderRadius: 18, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: '#3A342F' }}>
        <Image source={p.source} placeholder={p.placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
        <SmoothShade stops={[[0, 0.15], [0.35, 0], [0.5, 0.15], [1, 0.95]]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}><Text style={{ fontSize: 15, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.1}>{i + 1}</Text></View>
          <BrandPlate brand={h.brand} hotelId={h.id} height={15} maxWidth={tile * 0.5} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 11 }}>
          <Text style={{ flex: 1, fontSize: 17, lineHeight: 21, fontWeight: '800', color: '#FFFFFF' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{h.name}</Text>
          {odds != null ? <ScorePlate value={odds} size={18} logoFor={h} /> : null}
        </View>
      </PressableBounce>
    );
  };
  return (
    <View style={{ gap: 12 }}>
      {list.length > 1 ? (
        <PageTabs edge={0} tabs={list.map((x, i) => ({ k: String(i), n: x.name }))} value={String(idx)} onChange={(k) => { lightImpact(); onPick(Number(k)); }} />
      ) : null}
      <View style={{ borderRadius: 24, padding: 12, gap: 12, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TripMapTile hotels={hotels} trips={trips} tripId={trip.id} height={mapH} onOpen={onOpenTrip} flex={1} logoPins plain />
          {alone ? card(stops[0], 0, Math.floor(inner * 0.36)) : null}
        </View>
        {alone ? null : rows.map((r) => {
          const tile = Math.floor((inner - 10 * (r.length - 1)) / r.length);
          return <View key={r[0].i} style={{ flexDirection: 'row', gap: 10 }}>{r.map((x) => card(x.h, x.i, tile))}</View>;
        })}
      </View>
    </View>
  );
}
