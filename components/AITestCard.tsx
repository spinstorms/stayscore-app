import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import { dkTone } from '../lib/appearance';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { aiSelfTest, AIStatus, useOnDeviceAI } from '../lib/onDeviceAI';
import { useThemeColors } from '../lib/theme';

/**
 * "AI on this phone", next to the demo controls at the bottom of Home (Oliver, 9 Dec 2026: on his Pixel 11 Pro Fold
 * Gemini showed as "not available" with no way to see why). Shows what the phone reports, and a Test button that asks
 * the on-device model for one word and shows its answer, or the phone's own error message, so we can see the cause.
 */
export function AITestCard() {
  const { colors, isDark } = useThemeColors();
  const live = useOnDeviceAI();
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [test, setTest] = useState<{ busy?: boolean; ok?: boolean; detail?: string; ms: number } | null>(null);
  if (Platform.OS === 'web') return null;
  const ai = status || live;
  const engine = Platform.OS === 'ios' ? 'Apple Intelligence' : 'Gemini Nano';
  const card = isDark ? dkTone('#221D19') : '#FFF7F0';
  const border = isDark ? dkTone('#3A3029') : '#F2D7C3';
  const model = String((Platform.constants as any)?.Model || (Platform.constants as any)?.model || '').trim();
  const os = Platform.OS === 'ios' ? `iOS ${Platform.Version}` : `Android ${(Platform.constants as any)?.Release ?? Platform.Version}`;

  const statusText = ai.available
    ? t('Ready on this phone')
    : ai.reason === 'downloading'
      ? t('Downloading to this phone, check back soon')
      : ai.reason === 'build'
        ? Platform.OS === 'ios'
          ? t('Needs StayOdds 1.3.1 or newer: update from the App Store or TestFlight')
          : t('Needs the newest StayOdds: update from Google Play')
        : ai.reason === 'disabled'
          ? t('Turn on Apple Intelligence in Settings › Apple Intelligence & Siri')
          : t('Not on this phone: you get the normal search');

  const run = async () => {
    if (test?.busy) return;
    lightImpact();
    setTest({ busy: true, ms: 0 });
    const r = await aiSelfTest();
    setStatus(r.status);
    setTest({ ok: r.ok, detail: r.detail, ms: r.ms });
  };

  const result =
    test == null
      ? null
      : test.busy
        ? t('Testing the AI on this phone…')
        : test.ok
          ? t('It works: the AI on this phone answered "{0}" in {1} seconds.', { 0: test.detail || '', 1: (test.ms / 1000).toFixed(1) })
          : test.detail === 'no-bridge'
            ? t('This version of StayOdds has no AI built in. Update the app.')
            : t('The AI did not answer. What the phone said: {0}', { 0: test.detail || '' });

  return (
    <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: ai.available ? '#2E9F5A' : '#E8501A' }]}>
          <Ionicons name="sparkles" size={24} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>{t('AI ON THIS PHONE')}</Text>
          <Text style={[styles.title, { color: colors.inkPrimary }]}>{engine}</Text>
          <Text style={[styles.sub, { color: ai.available ? '#2E9F5A' : colors.inkSecondary }]}>{statusText}</Text>
        </View>
      </View>
      <View style={styles.row}>
        <Text style={[styles.meta, { color: colors.inkSecondary }]} numberOfLines={2}>
          {[model, os, ai.available ? null : ai.reason ? t('Phone reports: {0}', { 0: ai.reason }) : null].filter(Boolean).join(' · ')}
        </Text>
        <Pressable
          onPress={() => void run()}
          style={[styles.btn, styles.btnSolid, test?.busy && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel={t('Test the AI')}
          accessibilityHint={t('Runs a quick test of the AI on this phone')}
        >
          <Ionicons name="flask-outline" size={15} color="#FFFFFF" />
          <Text style={[styles.btnText, { color: '#FFFFFF' }]}>{t('Test the AI')}</Text>
        </Pressable>
      </View>
      {result ? (
        <Text selectable style={[styles.result, { color: test?.ok ? '#2E9F5A' : colors.inkPrimary }]}>
          {result}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10, marginVertical: 10 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icon: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2, color: '#E8501A' },
  title: { fontSize: 17, fontWeight: '900', marginTop: 1 },
  sub: { fontSize: 13.5, lineHeight: 19, marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  meta: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, height: 38 },
  btnSolid: { backgroundColor: '#E8501A', borderColor: '#E8501A' },
  btnText: { fontSize: 14, fontWeight: '800' },
  result: { fontSize: 13.5, lineHeight: 19 },
});
