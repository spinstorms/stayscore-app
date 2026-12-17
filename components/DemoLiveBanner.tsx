import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { Text } from '../lib/TText';
import { demoLiveKind, DemoKind, endDemoLive, onDemoLiveChange, startDemoLive } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { useThemeColors } from '../lib/theme';
import { dkTone } from '../lib/appearance';
import { t } from '../lib/i18n';

/** While the demo Live Activity (iOS) or countdown notification (Android) is running: say so on Home, with End. */
export function DemoLiveBanner() {
  const { colors, isDark } = useThemeColors();
  const [kind, setKind] = useState<DemoKind | null>(null);
  const on = kind !== null;
  const hotel = kind === 'hotel';
  useEffect(() => {
    const check = () => demoLiveKind().then(setKind).catch(() => setKind(null));
    check();
    const off = onDemoLiveChange(check);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      off();
      sub.remove();
    };
  }, []);
  if (!on) return null;
  const where = Platform.OS === 'ios' ? 'Lock Screen' : 'notifications';
  const accent = isDark ? '#7CC4FF' : '#0369A1';
  return (
    // a card of its own with clear space above, so it doesn't read as part of the search bar
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 12,
        marginBottom: 16,
        paddingVertical: 10,
        paddingLeft: 10,
        paddingRight: 10,
        borderRadius: Platform.OS === 'android' ? 22 : 18,
        backgroundColor: isDark ? dkTone('#1A242C') : '#EEF5FC',
        borderWidth: 1,
        borderColor: isDark ? dkTone('#2A3A47') : '#D3E5F6',
      }}
    >
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? dkTone('#24394A') : '#FFFFFF' }}>
        <Ionicons name={hotel ? 'key' : 'airplane'} size={18} color={accent} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: colors.inkPrimary, fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>
          {hotel ? 'Demo check-in is live' : 'Demo flight is live'}
        </Text>
        <Text style={{ color: colors.inkSecondary, fontSize: 12, fontWeight: '600', marginTop: 1 }} numberOfLines={1}>
          {`See it on your ${where}`}
        </Text>
      </View>
      <Pressable
        onPress={() => {
          lightImpact();
          void endDemoLive();
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t(hotel ? 'End the demo check-in' : 'End the demo flight')}
        style={{ paddingHorizontal: 14, height: 34, borderRadius: 999, justifyContent: 'center', backgroundColor: isDark ? dkTone('#2C3A46') : '#FFFFFF' }}
      >
        <Text style={{ color: accent, fontWeight: '800', fontSize: 13 }}>End</Text>
      </Pressable>
    </View>
  );
}

/** For the Guide: replay the demo any time. */
export function replayDemoLive(): Promise<boolean> {
  return startDemoLive();
}
