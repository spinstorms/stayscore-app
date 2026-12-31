import { Image } from 'expo-image';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from '../lib/safeArea';
import { PressableBounce } from './Motion';
import { Modal } from './SheetModal';
import { dkTone } from '../lib/appearance';
import { useClearOfColumn } from '../lib/clearOfColumn';
import { celebrationBurst, lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { giveTip, type Tip } from '../lib/support';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';

const PHOTO = REGIONAL_PHOTO_ASSETS.maldives;

/** Three amounts and a thank you (lib/support.ts). Opened only by the person, from Settings. */
export function SupportSheet({ visible, tips, onClose }: { visible: boolean; tips: Tip[]; onClose: () => void }) {
  const { isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const side = useClearOfColumn(16);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<'thanks' | 'pending' | 'failed' | null>(null);
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  const soft = isDark ? '#C4B9AD' : '#4A443C';
  const tap = isDark ? '#FF8B5E' : '#C2410C';

  const give = async (id: string) => {
    if (busy) return;
    lightImpact();
    setSaid(null);
    setBusy(id);
    const r = await giveTip(id);
    setBusy(null);
    if (r === 'bought') celebrationBurst();
    setSaid(r === 'bought' ? 'thanks' : r === 'cancelled' ? null : r);
  };
  const title = said === 'thanks' ? t('Thank you!') : t('Enjoying StayOdds?');
  const line = said === 'thanks'
    ? t('You just helped keep StayOdds going.')
    : said === 'pending' ? t('Your payment is waiting for approval.')
      : said === 'failed' ? t('That did not go through. You have not been charged.')
        : t('A tip helps us keep it going. Everything stays free.');

  return (
    <Modal visible={visible} transparent reachesClock animationType="slide" onShow={() => { setSaid(null); setBusy(null); }} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={st.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[st.sheet, { paddingHorizontal: 16 }, side, { backgroundColor: isDark ? dkTone('#1B1815') : '#F7F0E3', paddingBottom: Math.max(20, insets.bottom + 8), maxHeight: height - insets.top - 12 }]}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
            <View style={[st.photo, { height: Math.max(150, Math.min(250, height * 0.27)) }]}>
              <Image source={PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} />
              <View style={st.shade} />
              <PressableBounce scaleTo={0.92} wrapStyle={st.xAt} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} style={st.x}>
                <Ionicons name="close" size={24} color="#0F2B33" />
              </PressableBounce>
              <Text style={st.title} maxFontSizeMultiplier={1.25} accessibilityRole="header">{title}</Text>
            </View>
            <Text style={[st.line, { color: said === 'failed' ? ink : soft }]} maxFontSizeMultiplier={1.4} accessibilityLiveRegion="polite">{line}</Text>
            {said === 'thanks' ? (
              <PressableBounce scaleTo={0.97} onPress={onClose} accessibilityRole="button" style={st.done}>
                <Text style={st.doneText} maxFontSizeMultiplier={1.25}>{t('Done')}</Text>
              </PressableBounce>
            ) : (
              <View style={st.row}>
                {tips.map((x) => (
                  <PressableBounce key={x.id} scaleTo={0.95} wrapStyle={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }} disabled={!!busy} onPress={() => void give(x.id)} accessibilityRole="button" accessibilityLabel={t('Tip {price}', { price: x.price })} style={[st.tip, { borderColor: tap, backgroundColor: isDark ? dkTone('#26211D') : '#FFFFFF', opacity: busy && busy !== x.id ? 0.5 : 1 }]}>
                    {busy === x.id ? <ActivityIndicator color={tap} /> : <Text style={[st.price, { color: tap }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2}>{x.price}</Text>}
                  </PressableBounce>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  back: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { width: '100%', maxWidth: 560, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 16 },
  photo: { borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', padding: 18 },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 35%, rgba(0,0,0,0.6) 100%)' } as never,
  xAt: { position: 'absolute', top: 12, right: 12 },
  x: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.92)' },
  title: { color: '#FFFFFF', fontSize: 30, lineHeight: 35, fontWeight: '800' },
  line: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 10 },
  tip: { minHeight: 76, borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  price: { fontSize: 24, lineHeight: 30, fontWeight: '900' },
  done: { minHeight: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C2410C' },
  doneText: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
});
