/** On a hotel you have stayed in: "You stayed here", with your dates, opening your hotel passport (Oliver, 26 Dec 2026: point people
 *  to it from somewhere else in the app). Nothing shows on hotels you have not stayed in. */
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';
import { useStays } from '../lib/useStays';
import { visitDates } from './flights/PhotoTrips';
import { PressableBounce } from './Motion';

export function StayedHere({ hotelId }: { hotelId: string }) {
  const mine = useStays().filter((x) => x.hotelId === hotelId);
  if (!mine.length) return null;
  return (
    <PressableBounce scaleTo={0.98}
      onPress={() => { lightImpact(); router.push('/flights?tab=passport&hotels=1' as never); }}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 64, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 20, backgroundColor: '#0E5E57', marginBottom: 14 }}
    >
      <Ionicons name="bed" size={24} color="#FFFFFF" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 16.5, lineHeight: 21, fontWeight: '800' }}>{mine.length > 1 ? t('You stayed here {n} times', { n: mine.length }) : `${t('You stayed here')} · ${visitDates(mine[0])}`}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 14.5, lineHeight: 19 }}>{t('See your hotel passport')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
    </PressableBounce>
  );
}
