import { PressableBounce } from '../Motion';
import { Ionicons } from '../../lib/SystemIcon';
import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../lib/TText';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { baseHotelId } from '../../lib/tripExport';
import type { Hotel } from '../../lib/types';
import { Image } from '../SafeImage';
import type { TripCardColors } from './tripCardColors';
import { BrandPlate } from '../BrandPlate';
import { useStayWeather } from '../StayWeather';
import { WeatherTile } from '../weather/WeatherTile';

/** The numbered pin used on the map and in the card, so the two read as one (1, 2, 3…). */
export function StopNumber({ n, size = 26 }: { n: number | string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontSize: size * 0.52, fontWeight: '900' }} maxFontSizeMultiplier={1.1}>{n}</Text>
    </View>
  );
}

/**
 * One stay on the Plan (Oliver, 27 Dec 2026): a white card with the hotel's photo, name and dates, then its logo and the
 * score, with its weather in a card of its own under it. A tap opens the hotel; the arrow opens the nights, the order and the Wallet pass.
 */
export function StopRow({ num, hotel, when, odds, c, expanded, onOpen, onToggle, onWeather, onDates, onLock, children, checkIn, checkOut }: {
  num: number;
  hotel: Hotel;
  /** "10 to 13 Jul · 3 nights" */
  when: string;
  odds: number | null;
  c: TripCardColors;
  expanded: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onWeather?: () => void;
  /** opens the calendar on this stay */
  onDates?: () => void;
  /** puts the hotel's card on the Lock Screen; given from the day before check-in until check-out */
  onLock?: () => void;
  /** the stop's controls, shown when expanded */
  children?: React.ReactNode;
  /** the stay's dates (ISO), for its weather */
  checkIn?: string;
  checkOut?: string;
}) {
  const wx = useStayWeather(hotel.lat, hotel.lng, checkIn, checkOut);
  const photo = resolveHotelPhotoSource(baseHotelId(hotel.id), hotel.thumbnail);
  return (
    <View style={{ gap: 8 }}>
    <View style={{ borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.rowBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        <PressableBounce
          scaleTo={0.98}
          wrapStyle={{ flex: 1 }}
          onPress={() => { lightImpact(); onOpen(); }}
          accessibilityRole="button"
          accessibilityLabel={`${t('Stop')} ${num}: ${hotel.name}. ${when}${odds != null ? `. ${odds}% StayOdds` : ''}`}
          accessibilityHint={t('Opens the hotel')}
          accessibilityActions={onDates ? [{ name: 'dates', label: t('Change the dates') }] : undefined}
          onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'dates') onDates?.(); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 0 }}
        >
          <View style={{ width: 88, minHeight: 78, alignSelf: 'stretch', borderRadius: 14, overflow: 'hidden', backgroundColor: '#2A231E' }}>
            {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <View style={{ position: 'absolute', left: 6, top: 6 }}><StopNumber n={num} size={23} /></View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={{ color: c.ink, fontSize: 17, lineHeight: 21, fontWeight: '800' }} maxFontSizeMultiplier={1.5}>{hotel.name}</Text>
            {/* the dates open a calendar (Oliver, 31 Dec 2026) */}
            {onDates ? (
              <Pressable
                onPress={() => { lightImpact(); onDates(); }}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={`${t('Change the dates')}. ${when}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 30, opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons name="calendar-outline" size={17} color={c.deep} />
                <Text style={{ flexShrink: 1, color: c.deep, fontSize: 15, lineHeight: 20, fontWeight: '700' }} maxFontSizeMultiplier={1.5}>{when}</Text>
              </Pressable>
            ) : (
              <Text style={{ color: c.sub, fontSize: 15, lineHeight: 20, fontWeight: '500' }} maxFontSizeMultiplier={1.5}>{when}</Text>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 3, marginTop: 1 }}>
              {odds != null ? <Text style={{ color: c.deep, fontSize: 16, lineHeight: 20, fontWeight: '900' }} maxFontSizeMultiplier={1.4}>{odds}%</Text> : null}
              {/* big enough to know the hotel by (Oliver, 27 Dec 2026: "put the logo bigger close to it") */}
              <BrandPlate brand={hotel.brand} hotelId={baseHotelId(hotel.id)} height={26} maxWidth={100} />
            </View>
          </View>
        </PressableBounce>
        <Pressable
          onPress={() => { lightImpact(); onToggle(); }}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? t('Hide details') : t('Nights and order')}
          style={({ pressed }) => ({ width: 46, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={c.muted} />
        </Pressable>
      </View>
      {/* the same foot as a flight's card */}
      {onLock ? (
        <Pressable
          onPress={() => { lightImpact(); onLock(); }}
          accessibilityRole="button"
          accessibilityLabel={`${Platform.OS === 'ios' ? t('Lock Screen') : t('Live alert')}: ${hotel.name}`}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name={Platform.OS === 'ios' ? 'phone-portrait-outline' : 'notifications-outline'} size={18} color={c.deep} />
          <Text style={{ color: c.deep, fontSize: 16, lineHeight: 21, fontWeight: '700' }} maxFontSizeMultiplier={1.4}>{Platform.OS === 'ios' ? t('Lock Screen') : t('Live alert')}</Text>
        </Pressable>
      ) : null}
      {expanded ? (
        children ? <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 }}>{children}</View> : null
      ) : null}
    </View>
    <WeatherTile wx={wx} place={hotel.location?.split(/[,/]/).pop()?.trim() || undefined} at={{ lat: hotel.lat, lng: hotel.lng, country: hotel.country, hotelId: baseHotelId(hotel.id) }} stopKey={`${hotel.id}@${checkIn}`} onPress={onWeather} />
    </View>
  );
}
