/**
 * iPad Home: "Ask StayOdds" beside Rate Scout (Oliver 9 Dec 2026: Rate Scout sat alone in the middle of the screen,
 * "maybe put the AI thing next to it"). A real hotel photo, the engine it runs on, and four example requests that
 * open Ask with one tap. Ask also works without the phone's AI (plain-words search), so the card shows everywhere.
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { PressableBounce } from './Motion';
import { t } from '../lib/i18n';
import { useOnDeviceAI } from '../lib/onDeviceAI';
import { Text } from '../lib/TText';
import { Image } from './SafeImage';

const EXAMPLES = [
  'Cosy ski chalet in the Alps with a spa',
  'Luxury hotel in Tokyo with a great bar',
  'Quiet beach hotel for two in May',
  'Overwater villa in the Maldives',
];

export function AskHomeCard({ onAsk }: { onAsk: (q: string) => void }) {
  const ai = useOnDeviceAI();
  const engine = Platform.OS === 'ios' ? 'Apple Intelligence' : 'Gemini Nano';
  return (
    <View style={s.card}>
      <Image source={require('../assets/images/hero/bora-bora-tall.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[StyleSheet.absoluteFill, s.shade]} />
      <View style={s.body}>
        <View style={s.badge}>
          <Ionicons name="sparkles" size={13} color="#fff" />
          <Text style={s.badgeText}>{t('ASK STAYODDS')}</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Text style={s.title}>{t('Describe your perfect stay')}</Text>
        <Text style={s.sub}>{ai.available ? t('Matched from StayOdds scores, on this device with {0}', { 0: engine }) : t('Matched from StayOdds scores')}</Text>
        <View style={s.chips}>
          {EXAMPLES.map((q) => (
            <PressableBounce scaleTo={0.97} key={q} onPress={() => onAsk(t(q))} style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Text style={s.chipText} numberOfLines={1}>
                “{t(q)}”
              </Text>
              <Ionicons name="arrow-forward" size={14} color="#fff" />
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
            <Text style={[s.chipText, { flex: 1 }]} numberOfLines={1}>
              {t('Plan a trip')}: “{t('A week in Thailand in March')}”
            </Text>
            <Ionicons name="arrow-forward" size={14} color="#fff" />
          </PressableBounce>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { flex: 1, minWidth: 0, minHeight: 360, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1D1916' },
  // RN 0.88 draws CSS gradients natively, so no extra module
  shade: { backgroundImage: 'linear-gradient(to bottom, rgba(18,12,8,0.12) 0%, rgba(18,12,8,0.55) 40%, rgba(18,12,8,0.92) 100%)' } as any,
  body: { flex: 1, padding: 20, gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#E8501A', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.4 },
  sub: { color: 'rgba(255,255,255,0.82)', fontSize: 14, marginBottom: 8 },
  chips: { gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.28)', borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 },
  chipText: { color: '#fff', fontSize: 15, fontWeight: '600', flexShrink: 1 },
});
