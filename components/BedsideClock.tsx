import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInZone } from '../lib/airports';
import { tomorrowWeather, weatherWords, type Tomorrow } from '../lib/travelExtras';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';

const WARM = '#FFB066';
const DIM = 'rgba(255,176,102,0.55)';

/**
 * Bedside clock (Oliver 11 Dec): stand the phone half open on the bedside table at the hotel and it turns into a dim,
 * warm clock: the time, sunrise, tomorrow's weather and, when you're leaving tomorrow, checkout. Tap to go back.
 * Deliberately dark and amber so it doesn't light up the room.
 */
export function BedsideClock({ hotel, zone, checkoutTomorrow, onClose }: { hotel: Hotel; zone: string; checkoutTomorrow?: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [now, setNow] = useState(new Date());
  const [tm, setTm] = useState<Tomorrow | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    let on = true;
    tomorrowWeather(hotel.lat, hotel.lng).then((x) => on && setTm(x)).catch(() => undefined);
    return () => {
      on = false;
    };
  }, [hotel.lat, hotel.lng]);

  const time = formatInZone(now, zone) || `${now.getHours()}`.padStart(2, '0') + ':' + `${now.getMinutes()}`.padStart(2, '0');
  let day = '';
  try {
    day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: zone }).format(now);
  } catch {}
  const clockSize = Math.min(win.width * 0.3, (win.height - insets.top - insets.bottom) * 0.48);
  const w = weatherWords(tm?.code ?? null);

  return (
    <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close the bedside clock" style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', zIndex: 50, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Text style={{ color: WARM, fontSize: clockSize, fontWeight: '200', fontVariant: ['tabular-nums'], letterSpacing: -2, opacity: 0.9 }} numberOfLines={1} adjustsFontSizeToFit>
        {time}
      </Text>
      <Text style={{ color: DIM, fontSize: 22, fontWeight: '600', marginTop: -6 }}>{day}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 28, marginTop: 26, flexWrap: 'wrap', justifyContent: 'center' }}>
        {tm?.sunrise ? (
          <View style={styles.item}>
            <Ionicons name="sunny-outline" size={24} color={DIM} />
            <Text style={styles.big}>{tm.sunrise}</Text>
            <Text style={styles.small}>Sunrise</Text>
          </View>
        ) : null}
        {tm?.maxC != null ? (
          <View style={styles.item}>
            <Ionicons name={`${w.icon}-outline` as never} size={24} color={DIM} />
            <Text style={styles.big}>{`${tm.maxC}° / ${tm.minC ?? ''}°`}</Text>
            <Text style={styles.small}>{`Tomorrow${w.label ? `, ${w.label.toLowerCase()}` : ''}${tm.rainPct != null && tm.rainPct >= 40 ? `, ${tm.rainPct}% rain` : ''}`}</Text>
          </View>
        ) : null}
        {checkoutTomorrow ? (
          <View style={styles.item}>
            <Ionicons name="key-outline" size={24} color={DIM} />
            <Text style={styles.big}>{checkoutTomorrow}</Text>
            <Text style={styles.small}>Checkout tomorrow</Text>
          </View>
        ) : null}
      </View>
      <View style={{ position: 'absolute', bottom: insets.bottom + 16, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: 0.5 }}>
        {hotel.brand ? (
          <View style={{ backgroundColor: 'rgba(255,176,102,0.85)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 }}>
            <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={14} maxWidth={80} bare />
          </View>
        ) : null}
        <Text style={{ color: DIM, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>{hotel.name}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { alignItems: 'center', gap: 2, minWidth: 110 },
  big: { color: WARM, fontSize: 28, fontWeight: '500', fontVariant: ['tabular-nums'], opacity: 0.85 },
  small: { color: DIM, fontSize: 15, fontWeight: '600' },
});
