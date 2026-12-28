import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { GapTag } from './GapChip';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { ScoreLogo } from './ScoreLogo';
import { logoTier } from '../lib/scoreLogo';

/** One hotel on a card a line high: photo, logo, name, our score and whether guests agree. Opens the hotel. */
export function HotelLine({ hotel, sub, width }: { hotel: Hotel; sub?: string; width: number }) {
  const { colors, isDark } = useThemeColors();
  const pct = computeStayOdds(hotel).greatStayOdds;
  return (
    <PressableBounce
      scaleTo={0.98}
      onPress={() => {
        lightImpact();
        router.push({ pathname: '/hotel/[id]', params: { id: hotel.id } });
      }}
      accessibilityRole="button"
      accessibilityLabel={[hotel.name, sub, pct != null ? `${pct}%` : ''].filter(Boolean).join(', ')}
      style={{ width, minHeight: 92, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 9, borderRadius: 18, borderWidth: 1, borderColor: isDark ? '#342B24' : '#E6D6C5', backgroundColor: colors.bgWhite }}
    >
      <Image source={resolveHotelPhotoSource(hotel.id, hotel.thumbnail)} style={{ width: 92, height: 74, borderRadius: 12 }} contentFit="cover" cachePolicy="memory-disk" />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={{ fontSize: 17, lineHeight: 21, fontWeight: '800', color: colors.inkPrimary }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{hotel.name}</Text>
        {sub ? <Text style={{ fontSize: 15, lineHeight: 19, color: colors.inkSecondary }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
        <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={13} maxWidth={90} />
      </View>
      {pct != null ? (
        <View style={{ alignItems: 'flex-end', gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <ScoreLogo tier={logoTier(pct, hotel)} size={22} specialOnly />
            <Text style={{ fontSize: 23, lineHeight: 27, fontWeight: '900', letterSpacing: -0.7, color: isDark ? '#FF8B5E' : '#E8501A' }} maxFontSizeMultiplier={1.2}>{pct}%</Text>
          </View>
          <GapTag hotel={hotel} size={12.5} />
        </View>
      ) : null}
    </PressableBounce>
  );
}
