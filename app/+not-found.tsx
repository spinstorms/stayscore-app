import { LaptopPlace, LaptopTop } from '../components/LaptopTop';
import { PressableBounce } from '../components/Motion';
import { useLaptop } from '../lib/laptop';
import { router, Stack } from 'expo-router';
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Text } from '../lib/TText';
import { BRAND } from '../lib/brand';
import { t } from '../lib/i18n';
import { PAGE } from '../lib/palette';
import { useThemeColors } from '../lib/theme';

/** A link the app does not know: a real place, one line and the way home, by day and by night. */
export default function NotFoundScreen() {
  const lap = useLaptop();
  const { isDark } = useThemeColors();
  const { width, height } = useWindowDimensions();
  const w = Math.min(width - 48, 640, height * 0.8);
  const page = PAGE[isDark ? 'dark' : 'light'];
  return (
    <>
      <Stack.Screen options={{ title: BRAND.name, headerBackTitle: t('Back') }} />
      <View style={{ flex: 1, backgroundColor: page.page }}>
        <View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 20 }, lap.body]}>
          {lap.on ? null : (
            <View style={{ width: w, height: w / 1.6, borderRadius: 28, overflow: 'hidden' }}>
              <LaptopPlace k="iceland" />
            </View>
          )}
          <Text style={{ fontSize: 24, lineHeight: 30, fontWeight: '800', textAlign: 'center', color: page.ink }}>We couldn't find that screen.</Text>
          <PressableBounce onPress={() => router.replace('/')} accessibilityRole="button" style={{ backgroundColor: '#C2410C', borderRadius: 24, minHeight: 48, justifyContent: 'center', paddingHorizontal: 24 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '800' }}>{t('Return to {0} Home', { 0: BRAND.name })}</Text>
          </PressableBounce>
        </View>
        <LaptopTop lap={lap}><LaptopPlace k="iceland" /></LaptopTop>
      </View>
    </>
  );
}
