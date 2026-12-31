import { Ionicons } from '@expo/vector-icons';
import { photoBox } from '../lib/floatBox';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import { sharpHotelPhoto } from '../lib/bundledMedia';
import { sharpPhotoUri } from '../lib/collections';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { distanceKm } from '../lib/nearby';
import { computeStayOdds } from '../lib/scoring';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { fmtRoadKm } from '../lib/units';
import { shortHotel } from './CompareMapSheet';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { Modal } from './SheetModal';

/**
 * Hotels near each other, so the map has something to say: which one is closer to the beach, the town and the airport
 * (Oliver 24 Dec 2026: "choose 2 places that are near to each other"). Compare opens on the first (lib/store.tsx).
 */
const EXAMPLES: { place: string; a: string; b: string }[] = [
  { place: 'Koh Samui', a: 'vana-belle-a-luxury-collection-resort', b: 'kimpton-kitalay-samui' },
  { place: 'Nusa Dua, Bali', a: 'st-regis-bali', b: 'the-apurva-kempinski-bali' },
  { place: 'Santorini', a: 'canaves-oia-epitome', b: 'perivolas-lifestyle-houses' },
  { place: 'Lake Como', a: 'passalacqua-lake-como', b: 'mandarin-oriental-lago-di-como' },
  { place: 'Positano', a: 'il-san-pietro-positano', b: 'le-sirenuse-positano' },
  { place: 'Phuket', a: 'trisara-phuket', b: 'anantara-layan-phuket-resort' },
  { place: 'Singapore', a: 'raffles-singapore', b: 'the-ritz-carlton-millenia-singapore' },
  { place: 'Paris', a: 'la-reserve-paris', b: 'jk-place-paris' },
];

const USED_KEY = 'stayodds_compare_neighbours_used_v1';

/**
 * One slim button on the Compare page until it has been opened once, then it lives in the hotel picker ("Change")
 * instead (Oliver 24 Dec 2026: "that should not remain there permanently because it's taking up space").
 * `used` is null until it is known, so the button never flashes up and away.
 */
export function useNeighboursUsed(): [boolean | null, () => void] {
  const [used, setUsed] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(USED_KEY).then((v) => setUsed(v === '1')).catch(() => setUsed(false));
  }, []);
  return [used, () => { setUsed(true); AsyncStorage.setItem(USED_KEY, '1').catch(() => {}); }];
}

export function NeighboursButton({ onPress, style }: { onPress: () => void; style?: object }) {
  const { colors, isDark } = useThemeColors();
  return (
    <PressableBounce
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={t('Compare neighbours')}
      onPress={() => { lightImpact(); onPress(); }}
      style={[styles.button, { backgroundColor: colors.bgWhite, borderColor: isDark ? '#342B24' : '#E6D6C5' }, style]}
    >
      <Ionicons name="location" size={18} color="#E8501A" />
      <Text style={[styles.buttonText, { color: colors.inkPrimary }]}>{t('Compare neighbours')}</Text>
      <Ionicons name="chevron-forward" size={17} color={colors.inkSecondary} />
    </PressableBounce>
  );
}

export function CompareNeighboursSheet({ visible, onClose, hotels, current, onPick }: { visible: boolean; onClose: () => void; hotels: Hotel[]; current: (string | null | undefined)[]; onPick: (a: string, b: string) => void }) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(windowWidth);
  const columns = width >= 900 ? 3 : width >= 560 ? 2 : 1;
  const cardWidth = Math.floor((width - 40 - 12 * (columns - 1)) / columns);
  const list = useMemo(() => {
    if (!visible) return [];
    const by = new Map(hotels.map((h) => [h.id, h]));
    return EXAMPLES.flatMap((e) => {
      const a = by.get(e.a);
      const b = by.get(e.b);
      return a && b ? [{ place: e.place, a, b, km: distanceKm(a, b) }] : [];
    });
  }, [hotels, visible]);
  // not the pair already on the page
  const shown = list.filter((e) => !(current.includes(e.a.id) && current.includes(e.b.id)));
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: colors.bgCanvas, paddingTop: Platform.OS === 'android' ? insets.top + 12 : 20 }}>
      <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.inkPrimary }]}>{t('Compare neighbours')}</Text>
            <Text style={[styles.sub, { color: colors.inkSecondary }]}>{t('Two great hotels in the same place. Which is closer to everything?')}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose} hitSlop={8} style={[styles.close, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }]}>
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 24 }}>
          {shown.map((e) => (
            <PressableBounce
              key={e.place}
              scaleTo={0.96}
              accessibilityRole="button"
              accessibilityLabel={`${e.place}: ${e.a.name}, ${e.b.name}`}
              onPress={() => { lightImpact(); onPick(e.a.id, e.b.id); }}
              style={[styles.card, { width: cardWidth, backgroundColor: colors.bgWhite, borderColor: isDark ? '#342B24' : '#E6D6C5' }]}
            >
              <View style={styles.photos}>
                {[e.a, e.b].map((h) => {
                  const pct = computeStayOdds(h).greatStayOdds;
                  return (
                    <View key={h.id} style={styles.half}>
                      <Image {...sharpHotelPhoto(h.id, h.thumbnail, sharpPhotoUri(h.id))} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                      <View style={styles.shade} />
                      {pct != null ? <Text style={styles.pct}>{pct}%</Text> : null}
                    </View>
                  );
                })}
              </View>
              <View style={{ padding: 12, gap: 3 }}>
                <Text style={[styles.place, { color: colors.inkPrimary }]}>{t(e.place)}</Text>
                <Text style={[styles.names, { color: colors.inkSecondary }]}>{t('{a} and {b}, {distance} apart', { a: shortHotel(e.a.name), b: shortHotel(e.b.name), distance: fmtRoadKm(e.km) })}</Text>
              </View>
            </PressableBounce>
          ))}
        </ScrollView>
      </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1 },
  buttonText: { flex: 1, fontSize: 16, fontWeight: '700' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800' },
  sub: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  card: { borderRadius: 22, overflow: 'hidden', ...photoBox },
  photos: { flexDirection: 'row', height: 150, gap: 2 },
  half: { flex: 1, overflow: 'hidden', backgroundColor: '#2C4A3E' },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(18,15,13,0) 45%, rgba(18,15,13,0.7) 100%)' } as never,
  pct: { position: 'absolute', left: 10, bottom: 7, color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  place: { fontSize: 17, fontWeight: '800' },
  names: { fontSize: 13.5, lineHeight: 18 },
});
