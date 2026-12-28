import { LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { t } from '../lib/i18n';
import { joinSharedTrip } from '../lib/sync';
import { useThemeColors } from '../lib/theme';

/** Opens a shared trip link (stayodds://join or stayodds.com/join) and adds the trip to this phone. */
export default function JoinTripScreen() {
  const { c, k, n } = useLocalSearchParams<{ c?: string; k?: string; n?: string }>();
  const router = useRouter();
  const { colors } = useThemeColors();
  const lap = useLaptop();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof c !== 'string' || typeof k !== 'string') {
      setFailed(true);
      return;
    }
    let alive = true;
    void joinSharedTrip({ code: c, key: k }).then((id) => {
      if (!alive) return;
      if (id) router.replace('/my-trips');
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [c, k, router]);

  return (
    <>
    <View style={[styles.wrap, { backgroundColor: colors.sand }, lap.body]}>
      {failed ? (
        <>
          <Text style={[styles.title, { color: colors.inkPrimary }]}>{t("Couldn't open this trip")}</Text>
          <Text style={[styles.body, { color: colors.inkSecondary }]}>
            {t('Check your connection, or ask for the link to be sent again.')}
          </Text>
          <Pressable style={styles.button} onPress={() => router.replace('/my-trips')} accessibilityRole="button">
            <Text style={styles.buttonText}>{t('Go to my trips')}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color="#E8501A" size="large" />
          <Text style={[styles.body, { color: colors.inkSecondary }]}>
            {typeof n === 'string' && n ? `${t('Adding')} ${n}…` : t('Adding the shared trip…')}
          </Text>
        </>
      )}
    </View>
    <LaptopTop lap={lap}><LaptopPlace k="thailand" /></LaptopTop>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 15, textAlign: 'center', lineHeight: 21 },
  button: { backgroundColor: '#E8501A', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 22 },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
