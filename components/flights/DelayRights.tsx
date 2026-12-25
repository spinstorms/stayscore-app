import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { airportCountry } from '../../lib/airports';
import { EU_AIRLINES, UK_AIRLINES } from '../../lib/airlineCodes';
import { claimText, delayRight } from '../../lib/delayRights';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { airportTown } from '../../lib/legSlots';
import { Text } from '../../lib/TText';
import { flightMiles, useFS, type FlightItem } from '../FlightsScreen';

/** landed 3 hours late or cancelled, on a flight UK or EU rules cover: what you may be owed, and words to send */
export function DelayRights({ f, lateMin, cancelled }: { f: FlightItem; lateMin: number; cancelled?: boolean }) {
  const { p } = useFS();
  const [copied, setCopied] = useState(false);
  const mi = flightMiles(f.leg);
  const flight = (f.leg.carrier || '').toUpperCase();
  const r = delayRight({
    fromCountry: airportCountry(f.leg.fromCode), toCountry: airportCountry(f.leg.toCode), airline: flight.match(/^[A-Z0-9]{2}(?=\s?\d)/)?.[0],
    km: mi ? mi * 1.609344 : null, lateMin, cancelled, ukAirlines: UK_AIRLINES, euAirlines: EU_AIRLINES,
  });
  if (!r?.due) return null;
  const btn = (label: string, onPress: () => void, main?: boolean) => (
    <Pressable onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" style={({ pressed }) => ({ flexGrow: 1, minHeight: 46, borderRadius: 15, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: main ? '#0F766E' : 'transparent', borderWidth: main ? 0 : 1.5, borderColor: p.LINE, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: main ? '#FFFFFF' : p.INK, fontSize: 15.5, fontWeight: '800', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ marginTop: 14, padding: 16, borderRadius: 22, backgroundColor: p.TILE }}>
      <Text style={{ color: p.INK, fontSize: 19, fontWeight: '900' }}>{t('You may be owed {amount}', { amount: r.amount })}</Text>
      <Text style={{ color: p.SUB, fontSize: 15, fontWeight: '600', marginTop: 4, lineHeight: 21 }}>
        {r.rules === 'UK' ? t('For each passenger, under UK rules, unless the cause was outside the airline\'s control (like bad weather).') : t('For each passenger, under EU rules, unless the cause was outside the airline\'s control (like bad weather).')}
        {cancelled ? ` ${t('Not if you were told more than 14 days before.')}` : ''}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {btn(copied ? t('Copied') : t('Copy a claim message'), () => {
          void Clipboard.setStringAsync(claimText(r, { flight, from: airportTown(f.leg.fromCode), to: airportTown(f.leg.toCode), date: (f.leg.date || '').split('-').reverse().join('/'), lateMin, cancelled, bookingRef: f.leg.bookingRef }));
          setCopied(true);
        }, true)}
        {btn(t('Read the official rules'), () => void Linking.openURL(r.url))}
      </View>
    </View>
  );
}
