import React, { useMemo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { useThemeColors } from '../../lib/theme';
import { coverOptions, ownPhotoAvailable, pickOwnCover, setTripCover, tripCover, useTripCovers } from '../../lib/tripCover';
import type { Hotel } from '../../lib/types';
import { PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';
import { SmoothShade } from '../SmoothShade';

/** Choose the photo at the top of a trip: its countries, its hotels' own photos, or one from the person's library. */
export function CoverPicker({ visible, onClose, tripId, hotels }: { visible: boolean; onClose: () => void; tripId: string; hotels: Hotel[] }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors, isDark } = useThemeColors();
  const covers = useTripCovers();
  const now = tripCover(covers[tripId], hotels)?.k;
  const list = useMemo(() => (visible ? coverOptions(hotels) : []), [visible, hotels]);
  const w = Math.min(width, Platform.OS === 'ios' ? 700 : width) - insets.left - insets.right - 32;
  const cols = w >= 640 ? 3 : 2;
  const side = Math.floor((w - 12 * (cols - 1)) / cols);
  const pick = (k: string) => {
    lightImpact();
    void setTripCover(tripId, k);
    onClose();
  };
  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: isDark ? '#141312' : '#F7F0E3', paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12, paddingLeft: insets.left, paddingRight: insets.right }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 27, lineHeight: 33, fontWeight: '800', letterSpacing: -0.5, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{t('Choose a photo')}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={26} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 28, gap: 12, flexDirection: 'row', flexWrap: 'wrap' }}>
          {ownPhotoAvailable() ? (
            <PressableBounce scaleTo={0.97} wrapStyle={{ width: side }} onPress={() => { lightImpact(); void pickOwnCover(tripId).then((ok) => ok && onClose()); }} accessibilityRole="button" accessibilityLabel={t('Your own photo')} style={{ width: side, height: Math.round(side * 0.72), borderRadius: 20, padding: 14, justifyContent: 'space-between', backgroundColor: '#E8501A' }}>
              <Ionicons name="images" size={30} color="#FFFFFF" />
              <Text style={{ fontSize: 18, lineHeight: 22, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.4}>{t('Your own photo')}</Text>
            </PressableBounce>
          ) : null}
          {list.map((o) => {
            const on = o.k === now;
            return (
              <PressableBounce key={o.k} scaleTo={0.97} wrapStyle={{ width: side }} onPress={() => pick(o.k)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={o.label} style={{ width: side, height: Math.round(side * 0.72), borderRadius: 20, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#3A342F' }}>
                <Image source={o.source} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
                <SmoothShade stops={[[0, 0], [0.5, 0.05], [1, 0.85]]} />
                <Text style={{ padding: 12, fontSize: 16, lineHeight: 20, fontWeight: '700', color: '#FFFFFF' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{o.label}</Text>
                {on ? (
                  <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 20, borderWidth: 4, borderColor: '#E8501A', alignItems: 'flex-end', padding: 8 }]}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}><Ionicons name="checkmark" size={19} color="#FFFFFF" /></View>
                  </View>
                ) : null}
              </PressableBounce>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
