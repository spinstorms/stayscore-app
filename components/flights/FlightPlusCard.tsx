import React, { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, View } from 'react-native';
import { buyFlightPlus, restoreFlightPlus, useFlightPlus, type PlusProduct } from '../../lib/flightPlus';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';

const per = (p: PlusProduct) =>
  p.period === 'year' ? t('{price} a year', { price: p.price }) : p.period === 'month' ? t('{price} a month', { price: p.price }) : p.period === 'week' ? t('{price} a week', { price: p.price }) : p.price;

export type OfferColours = { INK: string; SUB: string; TILE: string; LINE: string };

/**
 * The paid version for sale: on a flight's card (live tracking) and under the app icons. Only shown when it is on sale
 * (it isn't yet: see lib/flightPlus.ts). Price, length, renewal, terms, privacy and restore are all here because Apple asks for each of them.
 */
export function PlusOffer({ p, title, body, products }: { p: OfferColours; title: string; body: string; products: PlusProduct[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const link = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={6} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ color: p.INK, opacity: 0.78, fontSize: 14.5, fontWeight: '700', textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  );
  const run = async (id: string, go: () => Promise<string | null>) => {
    if (busy) return;
    lightImpact();
    setBusy(id);
    const say = await go().catch(() => t('That didn\'t go through. Please try again.'));
    setBusy(null);
    if (say) Alert.alert(say);
  };
  return (
    <View style={{ marginTop: 14, padding: 16, borderRadius: 22, backgroundColor: p.TILE }}>
      <Text style={{ color: p.INK, fontSize: 19, fontWeight: '900' }}>{title}</Text>
      {/* the main reason to pay (Oliver 25 Dec): it keeps working in the air without buying Wi-Fi */}
      <View accessible style={{ flexDirection: 'row', gap: 12, marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: '#C2410C22', borderWidth: 1.5, borderColor: '#C2410C' }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#C2410C', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="wifi" size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: p.INK, fontSize: 17, fontWeight: '800', lineHeight: 22 }}>{t('Live in the air on free messaging Wi-Fi')}</Text>
          <Text style={{ color: p.INK, fontSize: 15, fontWeight: '500', marginTop: 3, lineHeight: 21 }}>
            {t('Many airlines give you free Wi-Fi just for messages. That\'s enough to keep your Lock Screen up to date until you land. No paid Wi-Fi needed.')}
          </Text>
        </View>
      </View>
      <Text style={{ color: p.INK, opacity: 0.78, fontSize: 15, fontWeight: '600', marginTop: 12, lineHeight: 21 }}>
        {body}
      </Text>
      <View style={{ gap: 8, marginTop: 12 }}>
        {products.map((x, i) => (
          <Pressable
            key={x.id}
            disabled={!!busy}
            onPress={() => void run(x.id, async () => {
              const r = await buyFlightPlus(x.id);
              return r === 'failed' ? t('That didn\'t go through. Please try again.') : r === 'pending' ? t('Your purchase is waiting for approval.') : null;
            })}
            accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: 52, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: i ? 'transparent' : '#C2410C', borderWidth: i ? 1.5 : 0, borderColor: p.LINE, opacity: pressed || (busy && busy !== x.id) ? 0.6 : 1 })}
          >
            {busy === x.id ? <ActivityIndicator color={i ? p.INK : '#FFFFFF'} /> : (
              <>
                <Text style={{ color: i ? p.INK : '#FFFFFF', fontSize: 17, fontWeight: '800', textAlign: 'center' }}>{per(x)}</Text>
                {x.trialDays ? <Text style={{ color: i ? p.SUB : '#FFFFFF', fontSize: 14, fontWeight: '600', textAlign: 'center' }}>{t('Free for the first {n} days', { n: x.trialDays })}</Text> : null}
              </>
            )}
          </Pressable>
        ))}
      </View>
      <Text style={{ color: p.INK, opacity: 0.78, fontSize: 13.5, fontWeight: '500', marginTop: 10, lineHeight: 19 }}>
        {Platform.OS === 'ios' ? t('Renews by itself until you cancel, any time in your Apple Account settings.') : t('Renews by itself until you cancel, any time in Google Play.')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 }}>
        {link(t('Restore purchase'), () => void run('restore', async () => ((await restoreFlightPlus()) ? null : t('No purchase found on this account.'))))}
        {link(t('Terms'), () => void Linking.openURL('https://stayodds.com/terms/'))}
        {link(t('Privacy'), () => void Linking.openURL('https://stayodds.com/privacy/'))}
      </View>
    </View>
  );
}

/** on a flight whose live times are locked */
export function FlightPlusCard({ flightKey, p }: { flightKey: string | null; p: OfferColours }) {
  const plus = useFlightPlus(flightKey);
  if (!plus.locked) return null;
  return (
    <PlusOffer
      p={p}
      products={plus.products}
      title={t('Track this flight live')}
      body={t('Delays, gate changes and the bag belt by themselves, on your phone, widgets and watch. Free without it: the timetable, the countdown, scanning your flight details and adding a delay yourself.')}
    />
  );
}
