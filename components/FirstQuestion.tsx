import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { fmtNum } from '../lib/format';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { setGuideUp, walkDone } from '../lib/homeWalk';
import { t } from '../lib/i18n';
import { setMainUse, type MainUse } from '../lib/mainUse';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useSplashVisible } from '../lib/splashState';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { Modal } from './FadeModal';
import { Choice, GLOBE } from './SimpleHome';

const HOTEL = Object.keys(HOME_HOTEL_PHOTOS)[0];

/**
 * "What brings you here?" (Oliver, 1 Jan 2027: "Ask them what they want and make that change too"): the one question at the very
 * first opening, three photos, one tap. Flights goes straight to adding a flight; the others to Home and its short tour.
 */
export function FirstQuestion({ ready, onDone }: { /** Home is on screen with nothing over it */ ready: boolean; onDone: () => void }) {
  const { colors } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const splash = useSplashVisible();
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!ready || splash || up) return undefined;
    const timer = setTimeout(() => setUp(true), 500);
    return () => clearTimeout(timer);
  }, [ready, splash, up]);
  // a link opened another page meanwhile: step aside, and ask when Home is back
  if (up && !ready) setUp(false);
  useEffect(() => {
    if (!up) return undefined;
    setGuideUp(true);
    return () => setGuideUp(false);
  }, [up]);

  const pick = (use: MainUse) => {
    setMainUse(use);
    setUp(false);
    // the tour shows Home's hotel cards: somebody who came for flights finds it in Settings instead
    if (use === 'flights') {
      walkDone();
      // iOS opens nothing while a window is still closing
      setTimeout(() => router.navigate(`${Platform.OS === 'ios' ? '/my-flights' : '/flights'}?add=1&tap=${Date.now()}` as never), Platform.OS === 'ios' ? 450 : 150);
    }
    onDone();
  };

  // inside a tab, iOS counts the menu bar too; this window covers it
  // wide photos on every screen, never tall slices: one under another, two over one where it is wider than high, and
  // three side by side only on a phone on its side
  const low = height < 560;
  const wide = !low && width >= 600 && width > height;
  const count = `${fmtNum(4000)}+`;
  const flights = <Choice title={t('Flights')} sub={t('Gate, delays and landing time')} photo={GLOBE} tiny={HOME_TINY.globe} onPress={() => pick('flights')} />;
  const hotels = <Choice title={t('Hotels')} sub={t('{count} hotels scored').replace('{count}', count)} photo={HOME_HOTEL_PHOTOS[HOTEL]} tiny={HOME_TINY[HOTEL]} onPress={() => pick('hotels')} />;
  return (
    <Modal visible={up} transparent={false} animationType="fade" statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} onRequestClose={() => pick('both')}>
      <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: colors.sand, paddingTop: insets.top + 18, paddingBottom: Math.max(Platform.OS === 'ios' ? Math.min(insets.bottom, 34) : insets.bottom, 14) + 8, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 1100, alignSelf: 'center', gap: 16 }}>
          <Text style={{ color: colors.inkPrimary, fontSize: 30, lineHeight: 36, fontWeight: '900' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3} accessibilityRole="header">{t('What brings you here?')}</Text>
          <View style={{ flex: 1, flexDirection: low ? 'row' : 'column', gap: 12 }}>
            {wide ? <View style={{ flex: 1.3, flexDirection: 'row', gap: 12 }}>{flights}{hotels}</View> : <>{flights}{hotels}</>}
            <Choice title={t('Both')} sub={t('Hotels and flights in one place')} photo={REGIONAL_PHOTO_ASSETS.thailand} tiny={HOME_TINY.thailand} dim onPress={() => pick('both')} />
          </View>
          <Text style={{ color: colors.inkSecondary, fontSize: 15.5, lineHeight: 21, fontWeight: '600', textAlign: 'center' }} maxFontSizeMultiplier={1.3}>{t('You can change this in Settings')}</Text>
        </View>
      </View>
    </Modal>
  );
}
