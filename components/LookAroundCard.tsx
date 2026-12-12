/**
 * Hotel page, "Plan your stay": see the street and the entrance before you arrive (build 1.3.4+).
 * iPhone: a real street-level picture from Apple Maps Look Around; tap for the full-screen, walk-around view.
 * Android: the hotel's photo with Street View on tap (Google Maps). Hidden when there is no imagery (iPhone) or on
 * an older build without the native part, so phones on the old binary see nothing new and nothing breaks.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { hasLookAround, lookAroundSnapshot, lookAroundSupported, openLookAround } from '../lib/lookAround';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import type { SectionColors } from './HotelSections';
import { Image } from './SafeImage';

const ACCENT = '#E8501A';
const HEIGHT = 188;

export function LookAroundCard({ hotel, c }: { hotel: Hotel; c: SectionColors }) {
  const lat = hotel.lat as number | undefined;
  const lng = hotel.lng as number | undefined;
  const [available, setAvailable] = useState(false);
  const [width, setWidth] = useState(0);
  const [snap, setSnap] = useState<string | null>(null);
  const ios = Platform.OS === 'ios';

  useEffect(() => {
    let live = true;
    setAvailable(false);
    setSnap(null);
    if (!lookAroundSupported()) return;
    void hasLookAround(lat, lng).then((yes) => {
      if (live) setAvailable(yes);
    });
    return () => {
      live = false;
    };
  }, [lat, lng]);

  // iPhone: the street-level picture, made once the card has its width
  useEffect(() => {
    if (!ios || !available || width < 50 || typeof lat !== 'number' || typeof lng !== 'number') return;
    let live = true;
    void lookAroundSnapshot(lat, lng, width, HEIGHT).then((uri) => {
      if (live && uri) setSnap(uri);
    });
    return () => {
      live = false;
    };
  }, [ios, available, width, lat, lng]);

  if (!available || typeof lat !== 'number' || typeof lng !== 'number') return null;

  const photo = snap ? { uri: snap } : resolveHotelPhotoSource(hotel.id, hotel.thumbnail);
  const label = ios ? t('Look around') : t('Street View');
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && Math.abs(w - width) > 4) setWidth(w);
  };

  return (
    <Pressable
      onLayout={onLayout}
      onPress={() => {
        lightImpact();
        void openLookAround(lat, lng, hotel.name);
      }}
      accessibilityRole="button"
      accessibilityLabel={t('{0}: see the street and entrance of {1}', { 0: label, 1: hotel.name })}
      style={({ pressed }) => [s.card, { borderColor: c.border, backgroundColor: c.isDark ? '#1D1916' : '#2A2420', opacity: pressed ? 0.92 : 1 }]}
    >
      {photo ? <Image source={photo as never} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={snap ? 260 : 0} /> : null}
      {/* soft fade so the words stay readable on any street */}
      <View pointerEvents="none" style={[s.fade, { height: 120, opacity: 0.22 }]} />
      <View pointerEvents="none" style={[s.fade, { height: 86, opacity: 0.3 }]} />
      <View pointerEvents="none" style={[s.fade, { height: 54, opacity: 0.34 }]} />

      <View style={s.pill}>
        <Ionicons name={ios ? 'binoculars' : 'walk'} size={13} color="#fff" />
        <Text style={s.pillTxt}>{label.toUpperCase()}</Text>
      </View>

      <View style={s.bottom}>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={12} maxWidth={90} />
          <Text style={s.title} numberOfLines={2}>
            {t('See the entrance before you arrive')}
          </Text>
        </View>
        <View style={s.go}>
          <Ionicons name={ios ? 'scan-outline' : 'open-outline'} size={20} color="#fff" />
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    height: HEIGHT,
    borderRadius: Platform.OS === 'android' ? 28 : 22,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
    marginBottom: 4,
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#0C0907' },
  pill: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(12,9,7,0.55)',
  },
  pillTxt: { color: '#fff', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  bottom: { position: 'absolute', left: 14, right: 14, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  title: { color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  go: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
