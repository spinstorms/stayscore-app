import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localHotelName, localLangFor, type LocalName } from '../lib/travelExtras';
import { t } from '../lib/i18n';
import { Text } from '../lib/TText';
import { isTranslateAvailable, translateMany } from '../lib/translate';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';

/**
 * Taxi card (Oliver 11 Dec): turn the phone to the driver and they see where you're going, big, in their own script
 * (Capella Bangkok in Thai), with the street and district under it. You see the English underneath. It needs the
 * internet once per hotel (OpenStreetMap), then works offline. When the map has no local name, the phone translates
 * the hotel's name and the "Please take me to" line itself (build 1.3.4+, on-device, free).
 */
export function TaxiCard({ hotel, onClose }: { hotel: Hotel; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [local, setLocal] = useState<LocalName | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    localHotelName(hotel).then((x) => on && setLocal(x)).catch(() => on && setLocal(null));
    return () => {
      on = false;
    };
  }, [hotel]);
  // no local name on the map: translate it on the phone (Apple Translation / ML Kit), plus the "Please take me to" line
  const [tx, setTx] = useState<{ name: string | null; head: string | null } | null>(null);
  useEffect(() => {
    const to = localLangFor(hotel.country);
    if (local === undefined || !to || !isTranslateAvailable()) return;
    let on = true;
    const needName = !local?.name;
    const texts = needName ? ['Please take me to', hotel.name] : ['Please take me to'];
    translateMany(texts, to)
      .then((out) => {
        if (!on || !out) return;
        const head = out[0] && out[0] !== texts[0] ? out[0] : null;
        const nm = needName && out[1] && out[1] !== hotel.name ? out[1] : null;
        setTx({ head, name: nm });
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [local, hotel.country, hotel.name]);
  // Built for the driver, not for looks (Oliver 11 Dec): no photo, the logo small in the corner, and the words the
  // driver reads as big as the screen allows, shrinking only to fit
  const base = Math.min(win.width, win.height);
  const wide = win.width > win.height * 1.2;
  const name = hotel.name;
  const localName = local?.name && local.name !== name ? local.name : tx?.name ?? null;
  const hasLocal = Boolean(localName || local?.address);
  const lang = localLangFor(hotel.country);
  const headSize = Math.round(Math.min(base * 0.13, 120));
  const addrSize = Math.round(headSize * (localName ? 0.62 : 0.8));

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', zIndex: 50 }]}>
      <View style={{ flex: 1, paddingTop: insets.top + 70, paddingBottom: insets.bottom + 16, paddingLeft: insets.left + 22, paddingRight: insets.right + 22, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name="car" size={Math.round(headSize * 0.42)} color="#E5532E" />
          <Text style={{ color: '#E5532E', fontSize: Math.round(headSize * 0.42), fontWeight: '900', flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {tx?.head ?? (lang === 'th' ? 'กรุณาไปส่งที่' : 'Please take me to')}
          </Text>
        </View>
        {local === undefined ? <Text style={{ color: '#8A8178', fontSize: 20 }}>{t('Finding the local name…')}</Text> : null}
        <View style={{ flex: 1, justifyContent: 'center', gap: 14, flexDirection: wide && local?.address ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch' }}>
          <Text style={{ flex: wide && local?.address ? 1 : undefined, color: '#000000', fontSize: headSize, fontWeight: '900', lineHeight: Math.round(headSize * 1.25) }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.4}>
            {localName ?? name}
          </Text>
          {local?.address ? (
            <Text style={{ flex: wide ? 1 : undefined, color: '#000000', fontSize: addrSize, fontWeight: '700', lineHeight: Math.round(addrSize * 1.3) }} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.45}>
              {local.address}
            </Text>
          ) : null}
        </View>
        <View style={{ height: 1, backgroundColor: 'rgba(27,26,23,0.15)' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            {hasLocal ? <Text style={{ color: '#4A443E', fontSize: 18, fontWeight: '700' }} numberOfLines={1}>{name}</Text> : null}
            <Text style={{ color: '#6B635A', fontSize: 15 }} numberOfLines={1}>{[hotel.location, hotel.country].filter(Boolean).join(', ')}</Text>
          </View>
          {tx?.name && !local?.name ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="language" size={15} color="#8A8178" />
              <Text style={{ color: '#8A8178', fontSize: 13, fontWeight: '600' }}>{t('Translated on this phone')}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={{ position: 'absolute', top: insets.top + 12, right: insets.right + 16, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(27,26,23,0.12)', paddingHorizontal: 10, paddingVertical: 6 }}>
        {hotel.brand ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={26} maxWidth={140} bare /> : <Ionicons name="bed" size={24} color="#1B1A17" />}
      </View>
      <Pressable
        onPress={onClose}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('Close the taxi card')}
        style={{ position: 'absolute', top: insets.top + 10, left: insets.left + 10, width: 48, height: 48, borderRadius: 24, backgroundColor: '#F1ECE4', alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="close" size={24} color="#1B1A17" />
      </Pressable>
    </View>
  );
}
