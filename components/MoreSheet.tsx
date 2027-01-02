import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { selectionTick } from '../lib/haptics';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { useSafeAreaInsets } from '../lib/safeArea';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { Modal } from './FadeModal';
import { openGuide } from './GuideSheet';
import { PressableBounce, riseIn } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { openFeedback, openSuggestHotel } from './SupportModals';
import { useSwipeAway } from './SwipeAway';

type Go = { key: string; label: string; sub: string; href?: () => string; action?: () => void };
// photo cards like Home's (Oliver, 27 Dec 2026: "make the more tab look better too as it doesn't match the rest of the
// app now"). Le Méridien Maldives is one of the hotels we stayed at and filmed
const PLACES: (Go & { photo: number; tiny?: string; film?: boolean; wide?: boolean })[] = [
  { key: 'watch', label: 'Watch', sub: 'Our hotel films and travel shorts', href: routes.watch, photo: HOME_HOTEL_PHOTOS['le-meridien-maldives'], tiny: HOME_TINY['le-meridien-maldives'], film: true },
  // the globe was too hard to find (Oliver, 2 Jan 2027: "even in all modes it should be able to be found")
  { key: 'airlines', label: 'Airline routes', sub: 'Airlines, alliances and airports on a globe', href: () => '/airports', photo: require('../assets/plane-photos-native/EK-airbus-a380.webp') as number, wide: true },
  { key: 'deals', label: 'Deals', sub: 'Codes, points cards and our kit', href: routes.deals, photo: HOME_HOTEL_PHOTOS['hotel-suite-villa-maria-tenerife'], tiny: HOME_TINY['hotel-suite-villa-maria-tenerife'] },
  { key: 'holidays', label: 'Holidays', sub: 'Where to stay on the big holidays', href: routes.holidays, photo: REGIONAL_PHOTO_ASSETS.singapore },
  { key: 'insights', label: 'Insights', sub: 'What guests love and complain about', href: routes.insights, photo: HOME_HOTEL_PHOTOS['sofitel-legend-old-cataract-aswan'], tiny: HOME_TINY['sofitel-legend-old-cataract-aswan'] },
  { key: 'byweather', label: 'By weather', sub: 'Hot, dry or snowy, month by month', href: () => '/by-weather', photo: REGIONAL_PHOTO_ASSETS.switzerland, tiny: HOME_TINY.switzerland },
];
const TOOLS: (Go & { icon: React.ComponentProps<typeof Ionicons>['name'] })[] = [
  { key: 'settings', label: 'Settings', sub: 'Look, language, °C or °F, currency, home time', icon: 'settings-outline', href: () => '/settings' },
  // the Guide on every device: Home's shortcut chips, its only door, are hidden on big tablets (QA 12 Dec 2026)
  { key: 'guide', label: 'Guide', sub: 'How StayOdds works, the tours and tips again', icon: 'help-circle-outline', action: () => openGuide() },
  // StayOdds inside ChatGPT, Claude, Gemini and Grok (Oliver 15 Dec)
  { key: 'connectai', label: 'Connect AI', sub: 'Use StayOdds in ChatGPT, Claude, Gemini or Grok', icon: 'sparkles', href: () => '/connect-ai' },
  { key: 'suggest', label: 'Suggest a hotel', sub: "Loved one that is missing? Tell us", icon: 'add-circle-outline', action: () => openSuggestHotel() },
  { key: 'feedback', label: 'Feedback', sub: 'Feature ideas or something not working', icon: 'chatbubble-ellipses-outline', action: () => openFeedback() },
];
const GAP = 10;

/** Android phones: what the last button of the bar opens. Pull it down, tap outside or press Back to close it. */
export function MoreSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { colors, isDark } = useThemeColors();
  const pull = useSwipeAway(onClose, 'y');
  const go = (it: Go) => {
    selectionTick();
    onClose();
    if (it.action) setTimeout(it.action, 300);
    else if (it.href) router.navigate(it.href() as never);
  };
  // the folded Duo's clock and camera stand down one side of the sheet
  const padL = 16 + (insets.left > 40 && width < 700 ? insets.left : 0);
  const padR = 16 + (insets.right > 40 && width < 700 ? insets.right : 0);
  const w = Math.min(width, 680) - padL - padR;
  const half = Math.floor((w - GAP) / 2);
  return (
    <Modal visible={visible} transparent reachesClock animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={st.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
        <Animated.View style={[{ width: Math.min(width, 680), maxHeight: height - insets.top - 12 }, pull.style]}>
          <View style={[st.sheet, { backgroundColor: colors.sand }]}>
            <View {...pull.handlers} style={st.head}>
              <View style={[st.handle, { backgroundColor: isDark ? 'rgba(255,255,255,0.3)' : 'rgba(60,30,15,0.22)' }]} />
              <Text style={{ color: colors.inkPrimary, fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{t('More from StayOdds')}</Text>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingLeft: padL, paddingRight: padR, paddingBottom: insets.bottom + 16, gap: GAP }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
                {PLACES.map((it, i) => (
                  <Animated.View key={it.key} entering={riseIn(i)}>
                    <PressableBounce scaleTo={0.97} onPress={() => go(it)} accessibilityRole="button" accessibilityLabel={`${t(it.label)}. ${t(it.sub)}`} style={[st.photo, { width: it.film || it.wide ? w : half, height: it.film || it.wide ? 124 : 134 }]}>
                      <Image source={it.photo} placeholder={it.tiny ? { uri: it.tiny } : undefined} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                      <SmoothShade stops={[[0, 0], [0.15, 0.05], [0.55, 0.55], [1, 0.94]]} />
                      {it.film ? <View style={st.play}><Ionicons name="play" size={19} color="#FFFFFF" /></View> : null}
                      <Text style={st.title} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{t(it.label)}</Text>
                      <Text style={st.sub} numberOfLines={3} maxFontSizeMultiplier={1.25}>{t(it.sub)}</Text>
                    </PressableBounce>
                  </Animated.View>
                ))}
              </View>
              <Animated.View entering={riseIn(PLACES.length)} style={[st.tools, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#E4D6C6' }]}>
                {TOOLS.map((it, i) => (
                  <Pressable key={it.key} onPress={() => go(it)} accessibilityRole="button" accessibilityLabel={`${t(it.label)}. ${t(it.sub)}`} style={({ pressed }) => [st.row, i ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: isDark ? '#3A322B' : '#E4D6C6' } : null, pressed ? { backgroundColor: isDark ? '#2B2521' : '#FFF3EC' } : null]}>
                    <View style={[st.icon, { backgroundColor: isDark ? '#3A2A20' : '#FFE8DD' }]}><Ionicons name={it.icon} size={21} color={isDark ? '#FF8A5C' : '#D9480F'} /></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: colors.inkPrimary, fontSize: 17, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{t(it.label)}</Text>
                      <Text style={{ color: colors.inkSecondary, fontSize: 14, lineHeight: 18 }} maxFontSizeMultiplier={1.3}>{t(it.sub)}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} />
                  </Pressable>
                ))}
              </Animated.View>
            </ScrollView>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(10,6,4,0.55)' },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden', flexShrink: 1 },
  head: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 12 },
  photo: { borderRadius: 24, overflow: 'hidden', backgroundColor: '#2A2724', justifyContent: 'flex-end', padding: 14 },
  play: { position: 'absolute', top: 14, right: 14, width: 40, height: 40, borderRadius: 20, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 23, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4 },
  sub: { color: 'rgba(255,255,255,0.95)', fontSize: 14.5, lineHeight: 18, fontWeight: '600' },
  tools: { borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 9 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
