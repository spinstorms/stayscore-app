import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { demoLiveRunning, endDemoLive, onDemoLiveChange, startDemoLive } from '../lib/demoTrip';
import { lightImpact } from '../lib/haptics';
import { useThemeColors } from '../lib/theme';

/** While the demo Live Activity (iOS) or countdown notification (Android) is running: say so on Home, with End. */
export function DemoLiveBanner() {
  const { colors, isDark } = useThemeColors();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const check = () => demoLiveRunning().then(setOn).catch(() => setOn(false));
    check();
    const off = onDemoLiveChange(check);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      off();
      sub.remove();
    };
  }, []);
  if (!on) return null;
  const where = Platform.OS === 'ios' ? 'Lock Screen and Dynamic Island' : 'notifications';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: Platform.OS === 'android' ? 20 : 16,
        backgroundColor: isDark ? '#1F2A33' : '#E7F1FB',
      }}
    >
      <Ionicons name="airplane" size={16} color={isDark ? '#7CC4FF' : '#0369A1'} />
      <Text style={{ flex: 1, color: colors.inkPrimary, fontSize: 13, fontWeight: '700' }}>
        {`Demo flight on your ${where}. This is how a live flight looks.`}
      </Text>
      <Pressable
        onPress={() => {
          lightImpact();
          void endDemoLive();
        }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="End the demo flight"
        style={{ paddingHorizontal: 12, height: 34, borderRadius: 999, justifyContent: 'center', backgroundColor: isDark ? '#2C3A46' : '#FFFFFF' }}
      >
        <Text style={{ color: isDark ? '#7CC4FF' : '#0369A1', fontWeight: '800', fontSize: 13 }}>End</Text>
      </Pressable>
    </View>
  );
}

/** For the Guide: replay the demo any time. */
export function replayDemoLive(): Promise<boolean> {
  return startDemoLive();
}
