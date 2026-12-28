import { LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { TripBagsCard } from '../components/TripBagsCard';
import { tripCardColors } from '../components/trips/tripCardColors';
import { t } from '../lib/i18n';
import { useThemeColors } from '../lib/theme';
import { TRIP_BAGS_KEY } from '../lib/tripBags';
import { Text } from '../lib/TText';

/**
 * Your bags, full screen: opened by the "Check your bags made it" reminder (stayodds://trip-bags?tripId=...).
 * Without a trip id it shows the trip that has bags saved.
 */
export default function TripBagsRoute() {
  const params = useLocalSearchParams<{ tripId?: string }>();
  const { colors, isDark } = useThemeColors();
  const c = tripCardColors(isDark);
  const insets = useSafeAreaInsets();
  const lap = useLaptop();
  const [tripId, setTripId] = useState<string | null>(typeof params.tripId === 'string' && params.tripId ? params.tripId : null);
  const [looked, setLooked] = useState(!!tripId);

  useEffect(() => {
    if (tripId) return;
    void AsyncStorage.getItem(TRIP_BAGS_KEY)
      .then((raw) => {
        const s = raw ? (JSON.parse(raw) as Record<string, unknown[]>) : {};
        const first = Object.keys(s).find((k) => Array.isArray(s[k]) && s[k].length);
        if (first) setTripId(first);
      })
      .catch(() => undefined)
      .finally(() => setLooked(true));
  }, [tripId]);

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#141210' : colors.sand }}>
      <Stack.Screen options={{ title: t('Your bags'), headerBackTitle: t('Back') }} />
      <ScrollView style={lap.body} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        {tripId ? (
          <TripBagsCard tripId={tripId} c={c} />
        ) : looked ? (
          <Text style={{ color: c.sub, fontSize: 16, lineHeight: 22, textAlign: 'center', marginTop: 40 }}>
            {t('Open a trip in Trips to add your bags.')}
          </Text>
        ) : null}
      </ScrollView>
      <LaptopTop lap={lap}><LaptopPlace k="greece" /></LaptopTop>
    </View>
  );
}
