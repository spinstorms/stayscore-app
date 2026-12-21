import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { SHOWCASE_ID } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';

/**
 * Says plainly that the trip on Home is our example, not yours (Oliver 14 Dec: a friend didn't realise the demo trip
 * was a demo). One tap hides it; it comes back from Settings > Demo and new features.
 */
export function DemoTripRibbon({ tripId, floating = false }: { tripId?: string | null; floating?: boolean }) {
  const { deleteTripCollection } = useStayOdds();
  if (tripId !== SHOWCASE_ID) return null;
  return (
    <View
      pointerEvents="box-none"
      style={floating ? { position: 'absolute', left: 12, right: 12, bottom: 66, zIndex: 6, alignItems: 'flex-start' } : { marginBottom: 10 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: 16, backgroundColor: 'rgba(232,80,26,0.95)' }}>
        <Ionicons name="sparkles" size={16} color="#FFFFFF" />
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.6 }}>{t('DEMO TRIP')}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }} numberOfLines={2}>
            {t('An example to show you around. Plan your own in Trips.')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Hide the demo trip')}
          hitSlop={8}
          onPress={() => {
            lightImpact();
            deleteTripCollection(SHOWCASE_ID);
          }}
          style={({ pressed }) => ({ paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)', opacity: pressed ? 0.7 : 1 })}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>{t('Hide')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
