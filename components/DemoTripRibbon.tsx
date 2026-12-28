import { Ionicons } from '../lib/SystemIcon';
import React from 'react';
import { Pressable, View } from 'react-native';
import { SHOWCASE_ID } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useStayOdds } from '../lib/store';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';

/**
 * Says plainly that the trip on Home is our example, not yours (Oliver 14 Dec: a friend didn't realise the demo trip
 * was a demo). One tap hides it; it comes back from Settings > Demo and new features.
 * Under the map, never on it: there it covered the pins (Oliver, 28 Dec 2026).
 */
export function DemoTripRibbon({ tripId }: { tripId?: string | null }) {
  const { deleteTripCollection } = useStayOdds();
  const { colors, isDark } = useThemeColors();
  if (tripId !== SHOWCASE_ID) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 6 }}>
      <Ionicons name="sparkles" size={16} color={isDark ? '#FF8B5E' : '#E8501A'} />
      <Text style={{ flex: 1, color: colors.inkPrimary, fontSize: 15, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{t('Demo trip: an example to show you around.')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Hide the demo trip')}
        hitSlop={8}
        onPress={() => {
          lightImpact();
          deleteTripCollection(SHOWCASE_ID);
        }}
        style={({ pressed }) => ({ paddingHorizontal: 16, height: 38, borderRadius: 19, justifyContent: 'center', backgroundColor: isDark ? '#2B2521' : '#FFFFFF', opacity: pressed ? 0.7 : 1 })}
      >
        <Text style={{ color: isDark ? '#FF8B5E' : '#C2410C', fontSize: 15, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{t('Hide')}</Text>
      </Pressable>
    </View>
  );
}
