import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { facePhoto } from '../../lib/photoSharp';
import { computeStayOdds } from '../../lib/scoring';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { BrandPlate } from '../BrandPlate';
import { ScorePlate } from '../GapChip';
import { PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';
import type { TripCardColors } from './tripCardColors';

const GAP = 10;

/**
 * A trip with a flight and no hotel yet (Oliver, 28 Dec 2026: it said only "No hotels added yet" on an empty page): the
 * best hotels where it lands. The photo opens the hotel, the orange button puts it in the trip.
 */
export function WhereToStay({ place, hotels, c, onOpen, onAdd, onAll }: { place: string | null; hotels: Hotel[]; c: TripCardColors; onOpen: (h: Hotel) => void; onAdd: (h: Hotel) => void; onAll: () => void }) {
  const [w, setW] = useState(0);
  const cols = w >= 620 && hotels.length > 2 ? Math.min(4, hotels.length) : 2;
  const list = hotels.length === 3 && cols === 2 ? hotels.slice(0, 2) : hotels;
  const side = list.length === 1 ? w : Math.floor((w - GAP * (cols - 1)) / cols);
  return (
    <View style={{ gap: 12, paddingVertical: 12 }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 }} maxFontSizeMultiplier={1.4}>
        {place ? t('Where will you stay in {place}?', { place }) : t('Where will you stay?')}
      </Text>
      {w && list.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
          {list.map((h) => {
            const p = facePhoto(h);
            const odds = computeStayOdds(h).greatStayOdds;
            return (
              <View key={h.id} style={{ width: side, height: Math.max(196, Math.min(250, Math.round(side * 1.15))) }}>
                <PressableBounce scaleTo={0.98} wrapStyle={{ flex: 1 }} onPress={() => { lightImpact(); onOpen(h); }} accessibilityRole="button" accessibilityLabel={[h.name, odds != null ? `${odds}%` : null].filter(Boolean).join(', ')} style={{ flex: 1, borderRadius: 22, overflow: 'hidden', justifyContent: 'space-between', backgroundColor: '#3A342F' }}>
                  <Image source={p.source} placeholder={p.placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} />
                  <SmoothShade stops={[[0, 0.15], [0.35, 0], [0.5, 0.15], [1, 0.95]]} />
                  <View style={{ padding: 11, paddingRight: 60, alignItems: 'flex-start' }}><BrandPlate brand={h.brand} hotelId={h.id} height={15} maxWidth={side - 90} /></View>
                  <View style={{ padding: 12, gap: 6, alignItems: 'flex-start' }}>
                    <Text style={{ fontSize: 17, lineHeight: 21, fontWeight: '800', color: '#FFFFFF' }} numberOfLines={3} maxFontSizeMultiplier={1.3}>{h.name}</Text>
                    {odds != null ? <ScorePlate value={odds} size={18} logoFor={h} /> : null}
                  </View>
                </PressableBounce>
                <PressableBounce scaleTo={0.9} hitSlop={6} wrapStyle={{ position: 'absolute', top: 9, right: 9 }} onPress={() => { lightImpact(); onAdd(h); }} accessibilityRole="button" accessibilityLabel={t('Add {name}', { name: h.name })} style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}>
                  <Ionicons name="add" size={26} color="#FFFFFF" />
                </PressableBounce>
              </View>
            );
          })}
        </View>
      ) : null}
      <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); onAll(); }} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 25, borderWidth: 2, borderColor: c.deep, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Ionicons name="search" size={18} color={c.deep} />
        <Text style={{ color: c.ink, fontSize: 16.5, fontWeight: '800', flexShrink: 1 }} maxFontSizeMultiplier={1.3}>{t('Find a hotel')}</Text>
      </PressableBounce>
    </View>
  );
}
