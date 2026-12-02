import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { requestLocation } from '../lib/nearby';
import { useThemeColors } from '../lib/theme';

const SEEN_KEY = 'stayodds_welcome_tour_v1';

type IonName = keyof typeof Ionicons.glyphMap;

const SLIDES: { icon: IonName; big: string; title: string; body: string }[] = [
  {
    icon: 'ribbon',
    big: '94%',
    title: 'One score from every source',
    body: 'Guests, critics, awards and our own stays, weighed into one honest StayOdds score. Tap any score to see how it was made.',
  },
  {
    icon: 'airplane',
    big: 'Trip 92%',
    title: 'Score your whole trip',
    body: 'Add hotels, flights, boats and transfers, or import a booking email, and see how good the whole trip will be before you book.',
  },
  {
    icon: 'navigate',
    big: 'Near you',
    title: 'The best odds near you',
    body: 'See the highest-scoring hotels around you, on your widgets, Watch and in the car, with a heads-up as you pass one.',
  },
];

/** Three-screen welcome for first launch. Shown once; never blocks anyone who has used the app before. */
export function WelcomeTour() {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    AsyncStorage.getItem(SEEN_KEY)
      .then((v) => {
        if (alive && !v) setVisible(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const finish = async (askLocation: boolean) => {
    lightImpact();
    setVisible(false);
    void AsyncStorage.setItem(SEEN_KEY, String(Date.now())).catch(() => undefined);
    if (askLocation) void requestLocation();
  };

  if (!visible) return null;
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => void finish(false)}>
      <View style={[styles.backdrop, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={[styles.card, { backgroundColor: isDark ? '#1C1916' : '#FFFFFF' }]}>
          <Pressable
            style={styles.skip}
            onPress={() => void finish(false)}
            accessibilityRole="button"
            accessibilityLabel={t('Skip the welcome tour')}
            hitSlop={10}
          >
            <Text style={[styles.skipText, { color: colors.inkSecondary }]}>{t('Skip')}</Text>
          </Pressable>
          <View style={styles.iconWrap}>
            <Ionicons name={slide.icon} size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.big} accessibilityElementsHidden importantForAccessibility="no">
            {t(slide.big)}
          </Text>
          <Text style={[styles.title, { color: colors.inkPrimary }]} accessibilityRole="header">
            {t(slide.title)}
          </Text>
          <Text style={[styles.body, { color: colors.inkSecondary }]}>{t(slide.body)}</Text>
          <View style={styles.dots} accessibilityLabel={`${index + 1} of ${SLIDES.length}`}>
            {SLIDES.map((s, i) => (
              <View key={s.title} style={[styles.dot, { backgroundColor: i === index ? '#E8501A' : isDark ? '#4A3F37' : '#E6D6C5' }]} />
            ))}
          </View>
          <Pressable
            style={styles.primary}
            onPress={() => (last ? void finish(true) : setIndex(index + 1))}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>{last ? t('Show hotels near me') : t('Next')}</Text>
          </Pressable>
          {last ? (
            <Pressable onPress={() => void finish(false)} accessibilityRole="button" hitSlop={8}>
              <Text style={[styles.secondary, { color: colors.inkSecondary }]}>{t('Not now')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: 22 },
  card: { borderRadius: 26, padding: 24, alignItems: 'center', maxWidth: 460, width: '100%', alignSelf: 'center' },
  skip: { position: 'absolute', top: 16, right: 18 },
  skipText: { fontSize: 14, fontWeight: '700' },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#E8501A',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  big: { fontSize: 40, fontWeight: '900', color: '#E8501A', marginTop: 14 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center', marginTop: 6 },
  body: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 10 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 20 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  primary: {
    marginTop: 20,
    backgroundColor: '#E8501A',
    borderRadius: 16,
    paddingVertical: 14,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  secondary: { fontSize: 14, fontWeight: '700', marginTop: 14 },
});
