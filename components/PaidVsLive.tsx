import { Ionicons } from '../lib/SystemIcon';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { addPriceWatch, removePriceWatch, watchKey } from '../lib/priceWatch';
import type { TripCurrencyCode } from '../lib/tripExport';
import { Text, TextInput } from '../lib/TText';
import { t, tr } from '../lib/i18n';

/**
 * "What I paid" (Oliver 11 Dec, landing in Reykjavik): type in what you paid for a stay and StayOdds compares it with
 * the live price it already checks for the trip (Nuitee Connect rates, free to use), e.g. "£84 cheaper now" or
 * "You paid £40 less than today". Kept on the phone per trip and hotel; nothing is sent anywhere.
 */
const KEY = 'stayodds_paid_v1';
type Paid = Record<string, number>;

let memo: Paid | null = null;
const listeners = new Set<(p: Paid) => void>();
async function load(): Promise<Paid> {
  if (memo) return memo;
  try {
    memo = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Paid;
  } catch {
    memo = {};
  }
  return memo!;
}
/** the stay to watch for a price below what you paid (needs the hotel's live-price id and the stay's dates) */
export interface PaidWatch {
  hotelId: string;
  hotelName: string;
  nuiteeId: string;
  checkIn: string;
  checkOut: string;
  currency: TripCurrencyCode;
}

/** Oliver 11 Dec: tell me when the live rate drops below what I paid. Saving what you paid turns on a price alert
 *  for that stay, measured from what you paid (the existing alerts: 5% and at least 10 lower, checked at most twice
 *  a day, a notification when it falls); clearing it turns the alert off. */
async function syncWatch(w: PaidWatch | undefined, v: number | null) {
  if (!w || !w.nuiteeId || !w.checkIn || !w.checkOut) return;
  const today = new Date().toISOString().slice(0, 10);
  if (w.checkIn < today) return;
  if (v == null) {
    await removePriceWatch(watchKey(w)).catch(() => undefined);
    return;
  }
  await addPriceWatch({ ...w, adults: 2, startTotal: v }).catch(() => undefined);
}

async function save(k: string, v: number | null, w?: PaidWatch) {
  void syncWatch(w, v);
  const p = { ...(await load()) };
  if (v == null) delete p[k];
  else p[k] = v;
  memo = p;
  listeners.forEach((l) => l(p));
  await AsyncStorage.setItem(KEY, JSON.stringify(p)).catch(() => undefined);
}

export function usePaid(k: string): number | null {
  const [v, setV] = useState<number | null>(memo?.[k] ?? null);
  useEffect(() => {
    let on = true;
    load().then((p) => on && setV(p[k] ?? null));
    const l = (p: Paid) => setV(p[k] ?? null);
    listeners.add(l);
    return () => {
      on = false;
      listeners.delete(l);
    };
  }, [k]);
  return v;
}

export function PaidVsLive({
  tripId,
  hotelId,
  liveTotal,
  fmt,
  symbol,
  colors,
  watch,
}: {
  /** turns on a price alert from what you paid (Oliver 11 Dec) */
  watch?: PaidWatch;
  tripId: string;
  hotelId: string;
  /** the live price for the same dates, in the trip currency (null while unknown) */
  liveTotal: number | null;
  fmt: (n: number) => string;
  symbol: string;
  colors: { ink: string; sub: string; okBg: string; okText: string; line: string; deep: string };
}) {
  const k = `${tripId}:${hotelId}`;
  const paid = usePaid(k);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');

  if (editing) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
        <Text style={{ color: colors.sub, fontSize: 15, fontWeight: '800' }}>What I paid {symbol.trim()}</Text>
        <TextInput
          value={text}
          onChangeText={(t) => setText(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="Total for the stay"
          placeholderTextColor={colors.sub}
          autoFocus
          style={{ flex: 1, minWidth: 90, color: colors.ink, fontSize: 15, fontWeight: '800', borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 2 }}
          onSubmitEditing={() => {
            const n = Number(text);
            void save(k, Number.isFinite(n) && n > 0 ? Math.round(n) : null, watch);
            setEditing(false);
          }}
        />
        <Pressable
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('Save what you paid')}
          onPress={() => {
            lightImpact();
            const n = Number(text);
            void save(k, Number.isFinite(n) && n > 0 ? Math.round(n) : null, watch);
            setEditing(false);
          }}
        >
          <Ionicons name="checkmark-circle" size={22} color={colors.deep} />
        </Pressable>
      </View>
    );
  }

  const open = () => {
    lightImpact();
    setText(paid != null ? String(paid) : '');
    setEditing(true);
  };

  if (paid == null) {
    return (
      <Pressable onPress={open} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, alignSelf: 'flex-start' }}>
        <Ionicons name="pricetag-outline" size={12} color={colors.deep} />
        <Text style={{ color: colors.deep, fontSize: 15, fontWeight: '800' }}>+ What I paid</Text>
      </Pressable>
    );
  }

  const diff = liveTotal != null ? paid - liveTotal : null;
  const cheaper = diff != null && diff >= 5;
  const line =
    diff == null
      ? `You paid ${fmt(paid)}`
      : cheaper
        ? `${fmt(diff)} cheaper now · you paid ${fmt(paid)}`
        : diff <= -5
          ? `Good price: ${fmt(-diff)} under today's`
          : `You paid ${fmt(paid)}, about today's price`;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${tr(line)}. ${t('Change what you paid')}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, alignSelf: 'flex-start', backgroundColor: cheaper ? '#FDE7DC' : colors.okBg, borderRadius: 14, maxWidth: '100%', paddingHorizontal: 9, paddingVertical: 3 }}
    >
      <Ionicons name={cheaper ? 'trending-down' : 'checkmark-circle'} size={13} color={cheaper ? '#C2410C' : colors.okText} />
      <Text style={{ color: cheaper ? '#C2410C' : colors.okText, fontSize: 15, fontWeight: '900', flexShrink: 1 }}>
        {line}
      </Text>
    </Pressable>
  );
}
