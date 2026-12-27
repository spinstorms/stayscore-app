import React from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { t } from '../../lib/i18n';
import { useSafeAreaInsets } from '../../lib/safeArea';
import type { TripCollection } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { useThemeColors } from '../../lib/theme';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { PackingCard } from '../PackingCard';
import { Modal } from '../SheetModal';

/** What to pack for this trip, at any time: Home shows it only in the week before. */
export function PackingSheet({ visible, onClose, trip, hotels }: { visible: boolean; onClose: () => void; trip: TripCollection; hotels: Hotel[] }) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useThemeColors();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.sand }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 8, paddingLeft: insets.left + 18, paddingRight: insets.right + 10 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 26, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{t('Packing')}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={25} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 30, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }}>
          <PackingCard
            trips={[trip]}
            hotels={hotels}
            dark={isDark}
            wide
            onlyTrip={trip.id}
            fallback={<Text style={{ fontSize: 17, lineHeight: 24, color: colors.inkSecondary }}>{t('Add a hotel and the dates of your trip to see what to pack.')}</Text>}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}
