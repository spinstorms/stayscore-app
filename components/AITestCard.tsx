import { Ionicons } from '../lib/SystemIcon';
import React, { useState } from 'react';
import { AskStayOdds } from './AskStayOdds';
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
 * Try it runs a real Ask StayOdds search with a random idea (Another idea picks a new one).
 */
export function AITestCard() {
  const { colors, isDark } = useThemeColors();
  const live = useOnDeviceAI();
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [test, setTest] = useState<{ busy?: boolean; ok?: boolean; detail?: string; ms: number } | null>(null);
  const [idea, setIdea] = useState(() => Math.floor(Math.random() * IDEAS.length));
  const [askOpen, setAskOpen] = useState(false);
  if (Platform.OS === 'web') return null;
  const phrase = t(IDEAS[idea]);
  const nextIdea = () => {
    lightImpact();
    setIdea((i) => (i + 1 + Math.floor(Math.random() * (IDEAS.length - 1))) % IDEAS.length);
  };
  const ai = status || live;
  const engine = Platform.OS === 'ios' ? 'Apple Intelligence' : 'Gemini Nano';
  const card = isDark ? dkTone('#221D19') : '#FFF7F0';
  const border = isDark ? dkTone('#3A3029') : '#F2D7C3';
  const model = String((Platform.constants as any)?.Model || (Platform.constants as any)?.model || '').trim();
  const isPad = Platform.OS === 'ios' && Boolean((Platform as { isPad?: boolean }).isPad);
  const os = Platform.OS === 'ios' ? `${isPad ? 'iPadOS' : 'iOS'} ${Platform.Version}` : `Android ${(Platform.constants as any)?.Release ?? Platform.Version}`;

  // Oliver, 10 Dec 2026: his Pixel 11 Pro Fold said "Not on this phone" while the real error was AICore refusing to
  // connect (GenAiException 601 BINDING_FAILURE / CONNECTION_ERROR). Gemini Nano is there; Android's AI service isn't answering.
  const aicoreDown = Platform.OS === 'android' && /BINDING_FAILURE|CONNECTION_ERROR|failed to bind/i.test(`${test?.detail || ''} ${ai.reason || ''}`);
  const nanoPhone = Platform.OS === 'android' && /^Pixel (9|1\d)\b/i.test(model) && String(ai.reason || '').startsWith('device');
  const aicoreCode = (/code (\d{3})/i.exec(test?.detail || '') || [])[1] || '';

  // an iPad is not a phone (QA 12 Dec 2026): iPad wording where it shows
  const statusText = ai.available
    ? isPad ? t('Ready on this iPad') : t('Ready on this phone')
    : ai.reason === 'downloading'
      ? t('Downloading to this phone, check back soon')
      : ai.reason === 'build'
        ? Platform.OS === 'ios'
          ? t('Needs StayOdds 1.3.1 or newer: update from the App Store or TestFlight')
          : t('Needs the newest StayOdds: update from Google Play')
        : ai.reason === 'disabled'
          ? t('Turn on Apple Intelligence in Settings › Apple Intelligence & Siri')
          : aicoreDown || nanoPhone
            ? t("Should work on this phone, but Android's AI service isn't answering yet")
            : isPad ? t('Not on this iPad: you get the normal search') : t('Not on this phone: you get the normal search');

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
        ? isPad ? t('Testing the AI on this iPad…') : t('Testing the AI on this phone…')
        : test.ok
          ? t(isPad ? 'It works: the AI on this iPad answered "{0}" in {1} seconds.' : 'It works: the AI on this phone answered "{0}" in {1} seconds.', { 0: test.detail || '', 1: (test.ms / 1000).toFixed(1) })
          : aicoreDown
            ? t("Android's AI service (Android AICore) didn't connect. Update Android AICore and Private Compute Services in the Play Store, restart the phone, then test again.") +
              (aicoreCode ? ` (Google ${aicoreCode})` : '')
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
          <Text style={styles.kicker}>{isPad ? t('AI ON THIS IPAD') : t('AI ON THIS PHONE')}</Text>
          <Text style={[styles.title, { color: colors.inkPrimary }]}>{engine}</Text>
          <Text style={[styles.sub, { color: ai.available ? '#2E9F5A' : colors.inkSecondary }]}>{statusText}</Text>
        </View>
      </View>
      <Pressable
        onPress={() => {
          lightImpact();
          setAskOpen(true);
        }}
        style={[styles.idea, { borderColor: border, backgroundColor: isDark ? dkTone('#2A231E') : '#FFFFFF' }]}
        accessibilityRole="button"
        accessibilityLabel={`${t('Ask StayOdds')}: ${phrase}`}
      >
        <Text style={[styles.ideaText, { color: colors.inkPrimary }]} numberOfLines={2}>
          “{phrase}”
        </Text>
      </Pressable>
      <View style={styles.row}>
        <Pressable onPress={nextIdea} style={[styles.btn, { borderColor: '#E8501A' }]} accessibilityRole="button" accessibilityLabel={t('Another idea')}>
          <Ionicons name="shuffle" size={16} color="#E8501A" />
          <Text style={[styles.btnText, { color: '#E8501A' }]}>{t('Another idea')}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            lightImpact();
            setAskOpen(true);
          }}
          style={[styles.btn, styles.btnSolid]}
          accessibilityRole="button"
          accessibilityLabel={t('Try it')}
        >
          <Ionicons name="sparkles" size={15} color="#FFFFFF" />
          <Text style={[styles.btnText, { color: '#FFFFFF' }]}>{t('Try it')}</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <Text style={[styles.meta, { color: colors.inkSecondary }]} numberOfLines={2}>
          {[model, os, ai.available ? null : ai.reason ? t('Phone reports: {0}', { 0: ai.reason }) : null].filter(Boolean).join(' · ')}
        </Text>
        <Pressable onPress={() => void run()} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Check the AI')} accessibilityHint={t('Runs a quick test of the AI on this phone')}>
          <Text style={[styles.link, test?.busy && { opacity: 0.6 }]}>{t('Check the AI')}</Text>
        </Pressable>
      </View>
      {result ? (
        <Text selectable style={[styles.result, { color: test?.ok ? '#2E9F5A' : colors.inkPrimary }]}>
          {result}
        </Text>
      ) : null}
      <AskStayOdds query={phrase} visible={askOpen} onClose={() => setAskOpen(false)} />
    </View>
  );
}

// Ideas the Try it button asks (Oliver, 9 Dec 2026: make the card do something useful, not just say hello).
const IDEAS = [
  'Romantic overwater villa in the Maldives for our anniversary',
  'Quiet beach hotel for two in May',
  'Cosy ski chalet hotel in the Alps with a spa',
  'Safari lodge in Africa where guests rate the wildlife highly',
  'Family-friendly resort in the Caribbean in February',
  'Luxury city hotel in Tokyo with a view and a great bar',
  'Historic castle hotel in Scotland for a long weekend',
  'Adults-only hideaway in Mexico with a private pool villa',
];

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
  idea: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  ideaText: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  link: { fontSize: 13, fontWeight: '800', color: '#E8501A' },
});
