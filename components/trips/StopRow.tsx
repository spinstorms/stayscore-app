import { PressableBounce } from '../Motion';
import { Ionicons } from '../../lib/SystemIcon';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../lib/TText';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { baseHotelId } from '../../lib/tripExport';
import type { Hotel } from '../../lib/types';
import { Image } from '../SafeImage';
import type { TripCardColors } from './tripCardColors';
import { BrandPlate } from '../BrandPlate';
import { Private } from '../Private';
import { SmoothShade } from '../SmoothShade';
import { useStayWeather } from '../StayWeather';
import { WeatherStrip } from './WeatherStrip';

/** The numbered pin used on the map and in the card, so the two read as one (1, 2, 3…). */
export function StopNumber({ n, size = 26 }: { n: number | string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.52, fontWeight: '900' }}>{n}</Text>
    </View>
  );
}

/**
 * One stay as a photo box (design B, chosen by Oliver, 27 Dec 2026: "consistent, everything in boxes"): the hotel's photo with
 * its number, logo, score, name, dates and price, and that stay's weather under it in the same box. A tap opens the hotel;
 * the round arrow opens the stop's own controls (price, nights, order, stay again, Wallet).
 */
export function StopRow({
  num,
  hotel,
  when,
  price,
  odds,
  c,
  compact,
  expanded,
  onOpen,
  onToggle,
  onWeather,
  children,
  checkIn,
  checkOut,
}: {
  num: number;
  hotel: Hotel;
  /** "10 to 13 Jul · 3 nights" */
  when: string;
  /** "£312 live", hidden while a foldable is part closed */
  price?: string | null;
  odds: number | null;
  c: TripCardColors;
  compact: boolean;
  expanded: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onWeather?: () => void;
  /** the stop's controls, shown when expanded */
  children?: React.ReactNode;
  /** the stay's dates (ISO), for its weather */
  checkIn?: string;
  checkOut?: string;
}) {
  const wx = useStayWeather(hotel.lat, hotel.lng, checkIn, checkOut);
  const photo = resolveHotelPhotoSource(baseHotelId(hotel.id), hotel.thumbnail);
  const white = { color: '#FFFFFF' } as const;
  return (
    <View style={{ borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.rowBg }}>
      <View>
        <PressableBounce
          scaleTo={0.98}
          onPress={() => {
            lightImpact();
            onOpen();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${t('Stop')} ${num}: ${hotel.name}. ${when}${odds != null ? `. ${odds}% StayOdds` : ''}`}
          accessibilityHint={t('Opens the hotel')}
          style={{ minHeight: compact ? 168 : 190, justifyContent: 'flex-end', backgroundColor: '#2A231E' }}
        >
          {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <SmoothShade stops={[[0, 0], [0.3, 0], [0.6, 0.4], [1, 0.92]]} />
          <View style={{ position: 'absolute', top: 11, left: 11, right: 11, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <StopNumber n={num} size={28} />
            <BrandPlate brand={hotel.brand} hotelId={baseHotelId(hotel.id)} height={15} maxWidth={96} />
            <View style={{ flex: 1 }} />
            {odds != null ? (
              <View style={{ backgroundColor: '#15803D', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                <Text style={[white, { fontSize: 20, lineHeight: 24, fontWeight: '900' }]} maxFontSizeMultiplier={1.2}>{`${odds}%`}</Text>
              </View>
            ) : null}
          </View>
          <View style={{ paddingLeft: 14, paddingRight: 60, paddingBottom: 12, paddingTop: 56 }}>
            <Text style={[white, { fontSize: 20, lineHeight: 24, fontWeight: '900', letterSpacing: -0.2 }]} numberOfLines={3} maxFontSizeMultiplier={1.3}>{hotel.name}</Text>
            <Text style={[white, { fontSize: 15, lineHeight: 20, fontWeight: '700' }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{when}</Text>
            {price ? (
              <Private>
                <Text style={[white, { fontSize: 15, lineHeight: 20, fontWeight: '700' }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{price}</Text>
              </Private>
            ) : null}
          </View>
        </PressableBounce>
        <Pressable
          onPress={() => {
            lightImpact();
            onToggle();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? t('Hide details') : t('Price, nights and order')}
          style={({ pressed }) => ({ position: 'absolute', right: 11, bottom: 12, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
        >
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color="#1B1A17" />
        </Pressable>
      </View>
      <WeatherStrip wx={wx} c={c} onPress={onWeather} />
      {expanded && children ? <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12 }}>{children}</View> : null}
    </View>
  );
}
