import { Ionicons } from '../lib/SystemIcon';
import { useIsFocused } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { Switch } from './Switch';
import { PressableBounce } from './Motion';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { bookedDropLine, dayLabel, markDropSeen, setBookedWatch, syncBookedWatches, useBookedStays, usePriceWatches, watchKey } from '../lib/priceWatch';
import type { TripCollection } from '../lib/store';
import { shortDate } from '../lib/dates';
import { getCurrencySymbol } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';

/**
 * Home: "Price drop" cards for hotels the user set a price alert on, and for stays they booked (watched automatically
 * from what they paid: "Capella Bangkok is £180 less than you paid"). Shows nothing until a price falls, apart from a
 * slim "Watching your booked stays" row where each booked stay's watch can be switched off.
 */
export function PriceDropCards({ hotels, trips = [], onOpenHotel }: { hotels: Hotel[]; trips?: TripCollection[]; onOpenHotel: (h: Hotel) => void }) {
  const watches = usePriceWatches();
  const bookedStays = useBookedStays();
  const focused = useIsFocused();
  const [openList, setOpenList] = useState(false);
  const tripKey = trips.map((tr) => `${tr.id}:${tr.hotelIds.join(',')}`).join('|');
  useEffect(() => {
    // "What I paid" is typed in the Trip Planner, so look again whenever Home comes back into view
    if (!focused || !hotels.length) return;
    void syncBookedWatches(trips, hotels);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void syncBookedWatches(trips, hotels);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, tripKey, hotels.length]);
  const drops = watches.filter((w) => w.dropFrom && w.dropFrom > w.lastTotal);
  const byId = new Map(hotels.map((h) => [h.id, h]));
  if (!drops.length && !bookedStays.length) return null;
  return (
    <View style={{ gap: 10, marginBottom: 14 }}>
      {drops.map((w) => {
        const h = byId.get(w.hotelId);
        const sym = getCurrencySymbol(w.currency);
        const saved = (w.dropFrom ?? 0) - w.lastTotal;
        if (w.booked && w.startTotal > w.lastTotal) {
          const line = bookedDropLine(w);
          const src = resolveHotelPhotoSource(w.hotelId, h?.thumbnail);
          return (
            <PressableBounce scaleTo={0.97}
              key={watchKey(w)}
              style={styles.card}
              onPress={() => {
                markDropSeen(watchKey(w));
                if (h) onOpenHotel(h);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${line.title}. ${line.body}`}
            >
              {src ? <Image source={src} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" /> : <View style={styles.photo} />}
              <View style={styles.body}>
                <View style={styles.kickerRow}>
                  <Ionicons name="trending-down" size={15} color="#15803D" />
                  <Text style={styles.kicker}>{t('YOUR BOOKING · SAVE {amount}', { amount: `${sym}${line.saved.toLocaleString('en-GB')}` })}</Text>
                </View>
                <BrandPlate brand={h?.brand} hotelId={h?.id} height={22} maxWidth={96} style={{ marginBottom: 4 }} />
                <Text style={styles.headline} numberOfLines={3}>
                  {line.title}
                </Text>
                <Text style={styles.price}>
                  <Text style={styles.was}>
                    {sym}
                    {w.startTotal.toLocaleString('en-GB')}
                  </Text>
                  {'  '}
                  {sym}
                  {w.lastTotal.toLocaleString('en-GB')}
                </Text>
                {line.body ? (
                  <View style={styles.cancelRow}>
                    <Ionicons name="shield-checkmark" size={14} color="#15803D" />
                    <Text style={styles.cancel}>{line.body}</Text>
                  </View>
                ) : null}
                <Text style={styles.dates}>
                  {t('{from} to {to} · same dates, all-in', { from: shortDate(w.checkIn), to: shortDate(w.checkOut) })}
                </Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setBookedWatch(watchKey(w), false)} style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                  <Text style={styles.stop}>{t('Stop watching this stay')}</Text>
                </Pressable>
              </View>
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => markDropSeen(watchKey(w))} accessibilityLabel={t('Dismiss')} style={styles.close}>
                <Ionicons name="close" size={18} color="#3F5D49" />
              </Pressable>
            </PressableBounce>
          );
        }
        const src = resolveHotelPhotoSource(w.hotelId, h?.thumbnail);
        return (
          <PressableBounce scaleTo={0.97}
            key={watchKey(w)}
            style={styles.card}
            onPress={() => {
              markDropSeen(watchKey(w));
              if (h) onOpenHotel(h);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Price drop at {hotel}: {from} down to {to}', { hotel: w.hotelName, from: `${sym}${w.dropFrom}`, to: `${sym}${w.lastTotal}` })}
          >
            {src ? <Image source={src} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" /> : <View style={styles.photo} />}
            <View style={styles.body}>
              <View style={styles.kickerRow}>
                <Ionicons name="trending-down" size={15} color="#15803D" />
                <Text style={styles.kicker}>{t('PRICE DROP · SAVE {amount}', { amount: `${sym}${saved.toLocaleString('en-GB')}` })}</Text>
              </View>
              <BrandPlate brand={h?.brand} hotelId={h?.id} height={22} maxWidth={96} style={{ marginBottom: 4 }} />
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
                {w.adults === 1
                  ? t('{from} to {to} · all-in, 1 adult', { from: shortDate(w.checkIn), to: shortDate(w.checkOut) })
                  : t('{from} to {to} · all-in, {n} adults', { from: shortDate(w.checkIn), to: shortDate(w.checkOut), n: w.adults })}
              </Text>
            </View>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => markDropSeen(watchKey(w))} accessibilityLabel={t('Dismiss')} style={styles.close}>
              <Ionicons name="close" size={18} color="#3F5D49" />
            </Pressable>
          </PressableBounce>
        );
      })}
      {bookedStays.length ? <BookedWatchRow stays={bookedStays} hotels={byId} open={openList} onToggle={() => setOpenList((v) => !v)} /> : null}
    </View>
  );
}

/** "Watching 2 booked stays for a lower price": tap to see them, each with its own switch. */
function BookedWatchRow({
  stays,
  hotels,
  open,
  onToggle,
}: {
  stays: ReturnType<typeof useBookedStays>;
  hotels: Map<string, Hotel>;
  open: boolean;
  onToggle: () => void;
}) {
  const on = stays.filter((b) => !b.off).length;
  const lead = hotels.get(stays[0].hotelId);
  const src = resolveHotelPhotoSource(stays[0].hotelId, lead?.thumbnail);
  return (
    <View style={styles.watchBox}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.watchHead}>
        {src ? <Image source={src} style={styles.watchThumb} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.watchTitle} numberOfLines={1}>
            {on ? (on === 1 ? t('Watching your booked stay') : t('Watching {n} booked stays', { n: on })) : t('Price watch is off')}
          </Text>
          <Text style={styles.watchSub} numberOfLines={2}>
            {on ? t("We'll tell you if the same dates get cheaper than you paid") : t('Turn it on to hear when a stay gets cheaper')}
          </Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color="#3F5D49" />
      </Pressable>
      {open
        ? stays.map((b) => (
            <View key={b.key} style={styles.watchItem}>
              <BrandPlate brand={hotels.get(b.hotelId)?.brand} hotelId={b.hotelId} height={20} maxWidth={70} />
              <View style={{ flex: 1 }}>
                <Text style={styles.watchName} numberOfLines={1}>
                  {b.hotelName}
                </Text>
                <Text style={styles.watchSub} numberOfLines={1}>
                  {dayLabel(b.checkIn)} · {t('paid {amount}', { amount: `${getCurrencySymbol(b.currency)}${b.paid.toLocaleString('en-GB')}` })}
                </Text>
              </View>
              <Switch value={!b.off} onValueChange={(v) => void setBookedWatch(b.key, v)} trackColor={{ true: '#15803D', false: '#CBD5CF' }} accessibilityLabel={t('Watch the price of {hotel}', { hotel: b.hotelName })} />
            </View>
          ))
        : null}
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
  headline: { fontSize: 17, fontWeight: '900', color: '#14271B', lineHeight: 22 },
  cancelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  cancel: { fontSize: 14, fontWeight: '800', color: '#15803D', flexShrink: 1 },
  stop: { fontSize: 13, fontWeight: '700', color: '#3F5D49', textDecorationLine: 'underline' },
  watchBox: { backgroundColor: '#F3FAF5', borderRadius: 18, borderWidth: 1, borderColor: '#D5EEDC', paddingHorizontal: 12, paddingVertical: 10 },
  watchHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  watchThumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#D1FAE5' },
  watchTitle: { fontSize: 15.5, fontWeight: '900', color: '#14271B' },
  watchSub: { fontSize: 13, color: '#3F5D49', marginTop: 1 },
  watchItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#CDE6D4' },
  watchName: { fontSize: 15, fontWeight: '800', color: '#14271B' },
});
