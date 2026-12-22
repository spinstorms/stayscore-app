import { PressableBounce } from '../Motion';
import { Ionicons } from '../../lib/SystemIcon';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../lib/TText';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { baseHotelId } from '../../lib/tripExport';
import type { Hotel } from '../../lib/types';
import { Image } from '../SafeImage';
import type { TripCardColors } from './tripCardColors';
import { StayWeatherLine, useStayWeather } from '../StayWeather';

/** The numbered pin used on the map and in the card, so the two read as one (1, 2, 3…). */
export function StopNumber({ n, size = 26 }: { n: number | string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.52, fontWeight: '900' }}>{n}</Text>
    </View>
  );
}

/**
 * One stop on the trip card: number, hotel photo, name, dates · nights and the StayOdds score. Tapping the row opens
 * the hotel's page (Oliver asked for it); the small chevron opens the stop's own controls under it (price, nights,
 * order, stay again, Wallet).
 */
export function StopRow({
  num,
  hotel,
  when,
  odds,
  c,
  compact,
  expanded,
  onOpen,
  onToggle,
  children,
  checkIn,
  checkOut,
}: {
  num: number;
  hotel: Hotel;
  /** "10 to 13 Jul · 3 nights" */
  when: string;
  odds: number | null;
  c: TripCardColors;
  compact: boolean;
  expanded: boolean;
  onOpen: () => void;
  onToggle: () => void;
  /** the stop's controls, shown when expanded */
  children?: React.ReactNode;
  /** the stay's dates (ISO), for its weather */
  checkIn?: string;
  checkOut?: string;
}) {
  const wx = useStayWeather(hotel.lat, hotel.lng, checkIn, checkOut);
  const photo = resolveHotelPhotoSource(baseHotelId(hotel.id), hotel.thumbnail);
  const ph = compact ? 40 : 52;
  return (
    <View style={{ backgroundColor: c.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 9 : 12, paddingVertical: compact ? 5 : 7 }}>
        <PressableBounce
          wrapStyle={{ flex: 1, minWidth: 0 }}
          scaleTo={0.97}
          onPress={() => {
            lightImpact();
            onOpen();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${t('Stop')} ${num}: ${hotel.name}. ${when}${odds != null ? `. ${odds}% StayOdds` : ''}`}
          accessibilityHint={t('Opens the hotel')}
          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: compact ? 9 : 12 }}
        >
          <StopNumber n={num} size={compact ? 22 : 26} />
          {photo ? (
            <Image source={photo} style={{ width: ph, height: ph, borderRadius: 12 }} contentFit="cover" />
          ) : (
            <View style={{ width: ph, height: ph, borderRadius: 12, backgroundColor: c.line }} />
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* two lines, sized by the name's length: iOS's shrink-to-fit over two lines put "The Sira, a Luxury
                Collection Resort & Spa" on one tiny line while a name as long beside it stayed full size (QA 12 Dec) */}
            <Text
              style={{ color: c.ink, fontSize: (compact ? 14.5 : 16) - (hotel.name.length > 46 ? 2.5 : hotel.name.length > 36 ? 1 : 0), fontWeight: '800', letterSpacing: -0.2 }}
              numberOfLines={hotel.name.length > 56 ? 3 : 2}
            >
              {hotel.name}
            </Text>
            <Text style={{ color: c.sub, fontSize: compact ? 12 : 13, fontWeight: '600', marginTop: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {when}
            </Text>
          </View>
          <Text style={{ color: c.orange, fontSize: compact ? 15 : 17, fontWeight: '900' }}>{odds != null ? `${odds}%` : '—'}</Text>
        </PressableBounce>
        <Pressable
          onPress={() => {
            lightImpact();
            onToggle();
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={expanded ? t('Hide details') : t('Price, nights and order')}
          style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: c.btnBorder, backgroundColor: c.btnBg, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={c.sub} />
        </Pressable>
      </View>
      {/* the stay's weather, under the name and across to the score so it's never cut short (Oliver 14 Dec) */}
      {wx ? (
        <View style={{ paddingLeft: compact ? 80 : 102, marginTop: -4, paddingBottom: 4 }}>
          <StayWeatherLine wx={wx} ink={c.ink} sub={c.sub} size={compact ? 12 : 13} />
        </View>
      ) : null}
      {expanded && children ? <View style={{ paddingLeft: compact ? 31 : 38, paddingBottom: 8 }}>{children}</View> : null}
    </View>
  );
}
