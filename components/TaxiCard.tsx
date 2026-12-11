import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { localHotelName, localLangFor, type LocalName } from '../lib/travelExtras';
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
  // near-square fold screens (Pixel Fold, Duo open) put the photo beside the text, so there is no empty band
  const wide = win.width > win.height * 0.85;
  const big = Math.min(win.width, win.height) > 600;
  const photo = resolveHotelPhotoSource(hotel.id, hotel.thumbnail);
  const name = hotel.name;
  const hasLocal = Boolean(local?.name || local?.address || tx?.name);
  const lang = localLangFor(hotel.country);
  const headSize = big ? 64 : wide ? 46 : 40;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#F7F2EA', zIndex: 50 }]}>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <View style={{ flex: wide ? 0.42 : 0.36 }}>
          {photo ? <ExpoImage source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: '#1B1A17' }]} />}
          <View style={{ position: 'absolute', left: 16 + insets.left, bottom: 16, backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
            {hotel.brand ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={30} maxWidth={170} bare /> : <Ionicons name="bed" size={28} color="#1B1A17" />}
          </View>
        </View>
        <View style={{ flex: 1, paddingTop: wide ? insets.top + 18 : 22, paddingBottom: insets.bottom + 18, paddingLeft: (wide ? 28 : 22) , paddingRight: insets.right + 22, justifyContent: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="car" size={22} color="#E5532E" />
            <Text style={{ color: '#E5532E', fontSize: 16, fontWeight: '900', letterSpacing: 1.2 }}>{tx?.head ?? (lang === 'th' ? 'กรุณาไปส่งที่' : 'PLEASE TAKE ME TO')}</Text>
          </View>
          {local === undefined ? (
            <Text style={{ color: '#8A8178', fontSize: 18 }}>Finding the local name…</Text>
          ) : null}
          <Text style={{ color: '#1B1A17', fontSize: headSize, fontWeight: '800', lineHeight: headSize * 1.22 }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.5}>
            {local?.name ?? tx?.name ?? name}
          </Text>
          {local?.address ? (
            <Text style={{ color: '#1B1A17', fontSize: headSize * 0.5, fontWeight: '600', lineHeight: headSize * 0.68 }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6}>
              {local.address}
            </Text>
          ) : null}
          <View style={{ height: 1, backgroundColor: 'rgba(27,26,23,0.15)', marginVertical: 6 }} />
          {hasLocal ? (
            <Text style={{ color: '#4A443E', fontSize: 20, fontWeight: '700' }} numberOfLines={2}>{name}</Text>
          ) : null}
          {tx?.name && !local?.name ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="language" size={15} color="#8A8178" />
              <Text style={{ color: '#8A8178', fontSize: 14, fontWeight: '600' }}>Translated on this phone</Text>
            </View>
          ) : null}
          <Text style={{ color: '#6B635A', fontSize: 17 }} numberOfLines={2}>{[hotel.location, hotel.country].filter(Boolean).join(', ')}</Text>
        </View>
      </View>
      <Pressable
        onPress={onClose}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Close the taxi card"
        style={{ position: 'absolute', top: insets.top + 10, left: insets.left + 10, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(245,240,232,0.95)', alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="close" size={24} color="#1B1A17" />
      </Pressable>
    </View>
  );
}
