/**
 * iPad Home: "Ask StayOdds" beside Rate Scout (Oliver 9 Dec 2026: Rate Scout sat alone in the middle of the screen,
 * "maybe put the AI thing next to it"). A real hotel photo, the engine it runs on, and four example requests that
 * open Ask with one tap. Ask also works without the phone's AI (plain-words search), so the card shows everywhere.
 */
import { Ionicons } from '../lib/SystemIcon';
import React from 'react';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { PressableBounce } from './Motion';
import { t } from '../lib/i18n';
import { useOnDeviceAI } from '../lib/onDeviceAI';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import { Image } from './SafeImage';

const EXAMPLES = [
  'Cosy ski chalet in the Alps with a spa',
  'Luxury hotel in Tokyo with a great bar',
  'Overwater villa in the Maldives',
];

export function AskHomeCard({ onAsk }: { onAsk: (q: string) => void }) {
  const ai = useOnDeviceAI();
  const { isDark } = useThemeColors();
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  const soft = isDark ? '#C4B9AD' : '#4A443C';
  const engine = Platform.OS === 'ios' ? 'Apple Intelligence' : 'Gemini Nano';
  return (
    <View style={s.card}>
      <View style={{ flexGrow: 1, minHeight: 170 }}>
        <Image source={require('../assets/images/hero/bora-bora-tall.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
        <View style={s.badge}>
          <Ionicons name="sparkles" size={14} color="#fff" />
          <Text style={s.badgeText}>{t('Ask StayOdds')}</Text>
        </View>
      </View>
      <View style={[s.body, { backgroundColor: isDark ? '#26211D' : '#FFFFFF' }]}>

        <Text style={[s.title, { color: ink }]}>{t('Describe your perfect stay')}</Text>
        <Text style={[s.sub, { color: soft }]}>{ai.available ? t('Matched from StayOdds scores, on this device with {0}', { 0: engine }) : t('Matched from StayOdds scores')}</Text>
        <View style={s.chips}>
          {EXAMPLES.map((q) => (
            <PressableBounce scaleTo={0.97} key={q} onPress={() => onAsk(t(q))} style={({ pressed }) => [s.chip, { backgroundColor: isDark ? '#3A342F' : '#F7F0E3' }, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Text style={[s.chipText, { flex: 1, color: ink }]} numberOfLines={2}>
                {t(q)}
              </Text>
              <Ionicons name="arrow-forward" size={17} color={isDark ? '#FF8B5E' : '#C2410C'} />
            </PressableBounce>
          ))}
          {/* a whole trip from one sentence goes straight to the planner (Oliver 17 Dec 2026: "I don't even know where that is") */}
          <PressableBounce scaleTo={0.97}
            onPress={() => router.push({ pathname: '/plan-like-oliver', params: { q: t('A week in Thailand in March') } } as never)}
            style={({ pressed }) => [s.chip, { backgroundColor: '#E8501A', borderColor: '#E8501A' }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={t('Plan a trip')}
          >
            <Ionicons name="map" size={15} color="#fff" />
            <Text style={[s.chipText, { flex: 1 }]} numberOfLines={2}>
              {t('Plan a trip')}: {t('A week in Thailand in March')}
            </Text>
            <Ionicons name="arrow-forward" size={14} color="#fff" />
          </PressableBounce>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { flex: 1, minWidth: 0, minHeight: 360, borderRadius: 26, overflow: 'hidden', backgroundColor: 'transparent' },
  body: { padding: 18, gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, position: 'absolute', top: 14, left: 14, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  sub: { color: 'rgba(255,255,255,0.82)', fontSize: 14, marginBottom: 8 },
  chips: { gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.28)', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 },
  chipText: { color: '#fff', fontSize: 15, fontWeight: '600', flexShrink: 1 },
});
