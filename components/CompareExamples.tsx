import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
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

export function CompareExamples({ hotels, current, onPick }: { hotels: Hotel[]; current: (string | null | undefined)[]; onPick: (a: string, b: string) => void }) {
  const { colors, isDark } = useThemeColors();
  const list = useMemo(() => {
    const by = new Map(hotels.map((h) => [h.id, h]));
    return EXAMPLES.flatMap((e) => {
      const a = by.get(e.a);
      const b = by.get(e.b);
      return a && b ? [{ place: e.place, a, b, km: distanceKm(a, b) }] : [];
    });
  }, [hotels]);
  // not the pair already on the page
  const shown = list.filter((e) => !(current.includes(e.a.id) && current.includes(e.b.id)));
  if (!shown.length) return null;
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={[styles.title, { color: colors.inkPrimary }]}>{t('Compare neighbours')}</Text>
      <Text style={[styles.sub, { color: colors.inkSecondary }]}>{t('Two great hotels in the same place. Which is closer to everything?')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingTop: 12, paddingBottom: 4 }}>
        {shown.map((e) => (
          <PressableBounce
            key={e.place}
            scaleTo={0.96}
            accessibilityRole="button"
            accessibilityLabel={`${e.place}: ${e.a.name}, ${e.b.name}`}
            onPress={() => { lightImpact(); onPick(e.a.id, e.b.id); }}
            style={[styles.card, { backgroundColor: colors.bgWhite, borderColor: isDark ? '#342B24' : '#E6D6C5' }]}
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
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800' },
  sub: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  card: { width: 268, borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  photos: { flexDirection: 'row', height: 128, gap: 2 },
  half: { flex: 1, overflow: 'hidden', backgroundColor: '#2C4A3E' },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(18,15,13,0) 45%, rgba(18,15,13,0.7) 100%)' } as never,
  pct: { position: 'absolute', left: 10, bottom: 7, color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  place: { fontSize: 17, fontWeight: '800' },
  names: { fontSize: 13.5, lineHeight: 18 },
});
