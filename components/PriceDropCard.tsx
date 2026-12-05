import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { markDropSeen, usePriceWatches, watchKey } from '../lib/priceWatch';
import { shortDate } from '../lib/dates';
import { getCurrencySymbol } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';

/** Home: "Price drop" cards for hotels the user set a price alert on. Shows nothing until a price falls. */
export function PriceDropCards({ hotels, onOpenHotel }: { hotels: Hotel[]; onOpenHotel: (h: Hotel) => void }) {
  const watches = usePriceWatches();
  const drops = watches.filter((w) => w.dropFrom && w.dropFrom > w.lastTotal);
  if (!drops.length) return null;
  const byId = new Map(hotels.map((h) => [h.id, h]));
  return (
    <View style={{ gap: 10, marginBottom: 14 }}>
      {drops.map((w) => {
        const h = byId.get(w.hotelId);
        const sym = getCurrencySymbol(w.currency);
        const saved = (w.dropFrom ?? 0) - w.lastTotal;
        const src = resolveHotelPhotoSource(w.hotelId, h?.thumbnail);
        return (
          <Pressable
            key={watchKey(w)}
            style={styles.card}
            onPress={() => {
              markDropSeen(watchKey(w));
              if (h) onOpenHotel(h);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Price drop at ${w.hotelName}: ${sym}${w.dropFrom} down to ${sym}${w.lastTotal}`}
          >
            {src ? <Image source={src} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" /> : <View style={styles.photo} />}
            <View style={styles.body}>
              <View style={styles.kickerRow}>
                <Ionicons name="trending-down" size={15} color="#15803D" />
                <Text style={styles.kicker}>PRICE DROP · SAVE {sym}{saved.toLocaleString('en-GB')}</Text>
              </View>
              {h?.brand ? <BrandPlate brand={h.brand} height={22} maxWidth={96} style={{ marginBottom: 4 }} /> : null}
              <Text style={styles.name} numberOfLines={2}>
                {w.hotelName}
              </Text>
              <Text style={styles.price}>
                <Text style={styles.was}>
                  {sym}
                  {(w.dropFrom ?? 0).toLocaleString('en-GB')}
                </Text>
                {'  '}
                {sym}
                {w.lastTotal.toLocaleString('en-GB')}
              </Text>
              <Text style={styles.dates}>
                {shortDate(w.checkIn)} – {shortDate(w.checkOut)} · all-in, {w.adults} adult{w.adults === 1 ? '' : 's'}
              </Text>
            </View>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => markDropSeen(watchKey(w))} accessibilityLabel="Dismiss" style={styles.close}>
              <Ionicons name="close" size={18} color="#3F5D49" />
            </Pressable>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: '#ECFDF3', borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#BBF7D0' },
  photo: { width: 118, minHeight: 128, backgroundColor: '#D1FAE5' },
  body: { flex: 1, padding: 12, paddingRight: 34, gap: 2 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  kicker: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.8, color: '#15803D' },
  name: { fontSize: 17, fontWeight: '900', color: '#14271B' },
  price: { fontSize: 20, fontWeight: '900', color: '#15803D', marginTop: 2 },
  was: { fontSize: 15, fontWeight: '700', color: '#6B7F70', textDecorationLine: 'line-through' },
  dates: { fontSize: 13, color: '#3F5D49', marginTop: 2 },
  close: { position: 'absolute', top: 8, right: 8, padding: 4 },
});
