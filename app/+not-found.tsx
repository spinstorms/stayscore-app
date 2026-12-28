import { LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Link, Stack } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { BRAND } from '../lib/brand';
import { t } from '../lib/i18n';
import { Colors } from '../lib/theme';

export default function NotFoundScreen() {
  const lap = useLaptop();
  return (
    <>
      <Stack.Screen options={{ title: BRAND.name, headerBackTitle: t('Back') }} />
      <View style={[styles.container, lap.body]}>
        <Text style={styles.title}>We couldn't find that screen.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Return to {BRAND.name} Home</Text>
        </Link>
      </View>
      <LaptopTop lap={lap}><LaptopPlace k="iceland" /></LaptopTop>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: Colors.bgCanvas,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.inkPrimary,
  },
  link: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: '#E8501A',
    borderRadius: 10,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
