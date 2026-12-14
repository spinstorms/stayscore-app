import { Image as ExpoImage } from './SafeImage';
import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { computeStayOdds } from '../lib/scoring';
import type { TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { ScoreRing } from './ScoreRing';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Android Home's first card: your next trip and its StayOdds trip score.
 * Light mode: Material You tonal card with a score ring. Dark mode: the first hotel's photo with the score in big
 * orange numbers.
 */
export function AndroidTripHero({ hotels, trips }: { hotels: Hotel[]; trips: TripCollection[] }) {
  const router = useRouter();
  const { isDark } = useThemeColors();

  const info = useMemo(() => {
    const own = trips.filter((tr) => tr.id !== 'trip_showcase_asia_maldives' && tr.hotelIds.length > 0);
    const trip = own[0] ?? trips.find((tr) => tr.hotelIds.length > 0);
    if (!trip) return null;
    const byId = new Map(hotels.map((h) => [h.id, h] as const));
    const stops = trip.hotelIds.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h));
    const scores = stops.map((h) => computeStayOdds(h).greatStayOdds).filter((s): s is number => typeof s === 'number');
    const score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    return { trip, stops, score, example: trip.id === 'trip_showcase_asia_maldives' };
  }, [hotels, trips]);

  if (Platform.OS !== 'android' || !info) return null;
  const { trip, stops, score, example } = info;
  const when = trip.targetMonth ? MONTHS[trip.targetMonth - 1] : null;
  const sub = [`${stops.length} ${stops.length === 1 ? t('hotel') : t('hotels')}`, when].filter(Boolean).join(' · ');
  const open = () => {
    lightImpact();
    router.push('/my-trips');
  };
  const label = `${trip.name}. ${t('Trip score')} ${score ?? ''} percent. ${sub}`;

  if (isDark) {
    const first = stops[0];
    return (
      <Pressable onPress={open} style={styles.darkCard} accessibilityRole="button" accessibilityLabel={label}>
        {first && resolveHotelPhotoSource(first.id, first.thumbnail) ? (
          <ExpoImage
            source={resolveHotelPhotoSource(first.id, first.thumbnail)}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
        ) : null}
        <View style={styles.darkShade} />
        <View style={styles.darkInner}>
          <Text style={styles.darkEyebrow} numberOfLines={1}>
            {(example ? t('Demo trip') : t('Your trip')).toUpperCase()} · {trip.name.toUpperCase()}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <Text style={styles.darkScore}>{score != null ? `${score}%` : '—'}</Text>
            <Text style={styles.darkSub}>
              {t('trip score')}
              {'\n'}
              {sub}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={open} style={styles.lightCard} accessibilityRole="button" accessibilityLabel={label}>
      <ScoreRing value={score} size={92} thickness={9} fill="#FFDBC9" track="#FFC4A8" color="#C2410C" caption={t('Trip score')} />
      <View style={{ flex: 1 }}>
        <Text style={styles.lightEyebrow}>{(example ? t('Demo trip') : t('Your trip')).toUpperCase()}</Text>
        <Text style={styles.lightTitle} numberOfLines={2}>
          {trip.name}
        </Text>
        <Text style={styles.lightSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  darkCard: { height: 200, borderRadius: 28, overflow: 'hidden', marginBottom: 12, backgroundColor: '#2A231E' },
  darkShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(20,14,10,0.25)' },
  // the score sits on its own dark glass panel, so it reads on bright photos (white hotels, sky, sea)
  darkInner: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(16,11,8,0.78)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  darkEyebrow: { color: '#FFC7AA', fontSize: 12, fontWeight: '800', letterSpacing: 1.1 },
  darkScore: {
    color: '#FF8A50',
    fontSize: 56,
    fontWeight: '900',
    letterSpacing: -1.5,
    lineHeight: 60,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  darkSub: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', paddingBottom: 9, lineHeight: 19 },
  lightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: '#FFDBC9',
    borderRadius: 28,
    padding: 16,
    marginBottom: 12,
  },
  lightEyebrow: { color: '#9A3412', fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  lightTitle: { color: '#231A15', fontSize: 20, fontWeight: '700', marginTop: 2 },
  lightSub: { color: '#6B5E57', fontSize: 13, marginTop: 3 },
});
