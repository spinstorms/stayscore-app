import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { localHotelName, localLangFor, type LocalName } from '../lib/travelExtras';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';

/**
 * Taxi card (Oliver 11 Dec): turn the phone to the driver and they see where you're going, big, in their own script
 * (Capella Bangkok in Thai), with the street and district under it. You see the English underneath. It needs the
 * internet once per hotel (OpenStreetMap), then works offline.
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
  const wide = win.width > win.height;
  const big = Math.min(win.width, win.height) > 600;
  const photo = resolveHotelPhotoSource(hotel.id, hotel.thumbnail);
  const name = hotel.name;
  const hasLocal = Boolean(local?.name || local?.address);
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
            <Text style={{ color: '#E5532E', fontSize: 16, fontWeight: '900', letterSpacing: 1.2 }}>{lang === 'th' ? 'กรุณาไปส่งที่' : 'PLEASE TAKE ME TO'}</Text>
          </View>
          {local === undefined ? (
            <Text style={{ color: '#8A8178', fontSize: 18 }}>Finding the local name…</Text>
          ) : null}
          <Text style={{ color: '#1B1A17', fontSize: headSize, fontWeight: '800', lineHeight: headSize * 1.22 }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.5}>
            {local?.name ?? name}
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
