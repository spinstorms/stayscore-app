import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Switch } from './Switch';
import { Text } from '../lib/TText';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { autoLiveEnabled, onAutoLiveChange, setAutoLiveEnabled } from '../lib/liveSettings';
import { useThemeColors } from '../lib/theme';
import { syncAndroidCards } from '../lib/liveFlight';
import { endAndroidLiveFlightNotification, endTripLiveActivity } from '../lib/widgetSync';
import { dkTone } from '../lib/appearance';

/** On/off for the automatic trip countdown on the Lock Screen (Apple HIG: let people turn it off in the app). */
export function LiveActivitySwitch({ photo = true }: { /** false: the page already has a photo over it */ photo?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const [on, setOn] = useState(true);
  useEffect(() => {
    void autoLiveEnabled().then(setOn);
    return onAutoLiveChange(setOn);
  }, []);
  // an iPad has no Dynamic Island (QA 12 Dec 2026)
  const isPad = Platform.OS === 'ios' && Boolean((Platform as { isPad?: boolean }).isPad);
  const where = Platform.OS === 'ios' ? (isPad ? t('Lock Screen') : t('Lock Screen and Dynamic Island')) : t('lock screen');
  const title = `${t('Trip countdown on the')} ${where}`;
  // one photo with the name on it and the switch under it: a small cream box in an empty page said very little (30 Dec 2026)
  return (
    <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: isDark ? dkTone('#221D19') : '#FFFFFF' }}>
      {photo ? (
        <View style={{ aspectRatio: 1.7, justifyContent: 'flex-end' }}>
          <Image source={REGIONAL_PHOTO_ASSETS.thailand} style={StyleSheet.absoluteFill} contentFit="cover" />
          <SmoothShade stops={[[0, 0], [0.4, 0], [0.72, 0.5], [1, 0.8]]} />
          <Text style={[styles.big, { color: '#FFFFFF' }]} maxFontSizeMultiplier={1.4}>{title}</Text>
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {photo ? null : <Text style={[styles.title, { color: colors.inkPrimary }]}>{title}</Text>}
          <Text style={[styles.sub, { color: photo ? colors.inkPrimary : colors.inkSecondary }]}>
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
          accessibilityLabel={title}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 16 },
  big: { fontSize: 26, lineHeight: 31, fontWeight: '800', padding: 18 },
  title: { fontSize: 19, lineHeight: 24, fontWeight: '800' },
  sub: { fontSize: 17, lineHeight: 23, fontWeight: '500' },
});
