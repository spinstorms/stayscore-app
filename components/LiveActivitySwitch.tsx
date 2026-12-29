import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Switch } from './Switch';
import { Text } from '../lib/TText';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { autoLiveEnabled, onAutoLiveChange, setAutoLiveEnabled } from '../lib/liveSettings';
import { useThemeColors } from '../lib/theme';
import { syncAndroidCards } from '../lib/liveFlight';
import { endAndroidLiveFlightNotification, endTripLiveActivity } from '../lib/widgetSync';
import { dkTone } from '../lib/appearance';

/** On/off for the automatic trip countdown on the Lock Screen (Apple HIG: let people turn it off in the app). */
export function LiveActivitySwitch() {
  const { colors, isDark } = useThemeColors();
  const [on, setOn] = useState(true);
  useEffect(() => {
    void autoLiveEnabled().then(setOn);
    return onAutoLiveChange(setOn);
  }, []);
  // an iPad has no Dynamic Island (QA 12 Dec 2026)
  const isPad = Platform.OS === 'ios' && Boolean((Platform as { isPad?: boolean }).isPad);
  const where = Platform.OS === 'ios' ? (isPad ? t('Lock Screen') : t('Lock Screen and Dynamic Island')) : t('lock screen');
  return (
    <>
      <View
        style={[
          styles.row,
          {
            backgroundColor: isDark ? dkTone('#221D19') : '#FFF7F0',
            borderColor: isDark ? dkTone('#3A3029') : '#F2D7C3',
          },
        ]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: colors.inkPrimary }]}>
            {t('Trip countdown on the')} {where}
          </Text>
          <Text style={[styles.sub, { color: colors.inkSecondary }]}>
            {on ? t('Starts by itself on flight and check-in days.') : Platform.OS === 'ios' ? t('Off. You can still start it from a trip or with Siri.') : t('Off. You can still start it from a trip.')}
          </Text>
        </View>
        <Switch
          value={on}
          onValueChange={(v) => {
            lightImpact();
            void setAutoLiveEnabled(v);
            void syncAndroidCards(v).catch(() => undefined);
            // turning it off also clears the one showing now (not the demo flight's own controls)
            if (!v) {
              if (Platform.OS === 'ios') void endTripLiveActivity();
              else void endAndroidLiveFlightNotification();
            }
          }}
          trackColor={{ true: '#E8501A', false: undefined }}
          accessibilityLabel={`${t('Trip countdown on the')} ${where}`}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 12,
  },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
});
