/**
 * Trips with nothing in it yet: one big photo with the ways to start, and the ready-made routes as photo cards, down to the
 * bottom of the screen (Oliver, 27 Dec 2026: "there's a big gap. We should make sure that we have something to put in").
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../../lib/i18n';
import { REGIONAL_PHOTO_ASSETS } from '../../lib/regionalPhotoAssets';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { BoxIn, PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { SmoothShade } from '../SmoothShade';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const GAP = 14;

export function NoTrips({ starters, hasSaved, minHeight, onSaved, onExample, onStarter }: {
  starters: { name: string; subtitle: string; query: string }[];
  hasSaved: number;
  /** the room left on the screen */
  minHeight: number;
  onSaved: () => void;
  onExample: () => void;
  onStarter: (i: number) => void;
}) {
  const [w, setW] = useState(0);
  const wide = w >= 560;
  const low = Math.max(170, Math.round(minHeight * 0.42));
  const btn = (icon: Icon, label: string, run: () => void, main?: boolean) => (
    <PressableBounce key={label} scaleTo={0.95} onPress={run} accessibilityRole="button" style={[st.btn, { backgroundColor: main ? '#E8501A' : 'rgba(255,255,255,0.94)' }]}>
      <Ionicons name={icon} size={18} color={main ? '#FFFFFF' : '#1B1A17'} />
      <Text style={{ color: main ? '#FFFFFF' : '#1B1A17', fontSize: 16.5, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{label}</Text>
    </PressableBounce>
  );
  return (
    <View style={{ gap: GAP, marginTop: GAP }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <BoxIn style={[st.box, { minHeight: wide ? minHeight - low - GAP : 280 }]}>
        <Image source={REGIONAL_PHOTO_ASSETS['french-polynesia']} style={StyleSheet.absoluteFill} contentFit="cover" />
        <SmoothShade stops={[[0, 0], [0.3, 0.05], [1, 0.9]]} />
        <View style={{ padding: 20, gap: 6 }}>
          <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 32, lineHeight: 38, fontWeight: '900', letterSpacing: -0.6 }} maxFontSizeMultiplier={1.2}>{t('Start your first trip')}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 17, lineHeight: 23, fontWeight: '600', maxWidth: 560 }} maxFontSizeMultiplier={1.3}>{t('Put your hotels and flights in one place, with the weather and prices for every stop.')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 12 }}>
            {/* New trip, Plan a trip and Road trip are the row above */}
            {btn('eye-outline', t('See an example trip'), onExample, true)}
            {hasSaved ? btn('heart', `${t('Saved')} (${hasSaved})`, () => { lightImpact(); onSaved(); }) : null}
          </View>
        </View>
      </BoxIn>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: GAP }}>
        {starters.map((x, i) => (
          <BoxIn key={x.name} style={wide ? { flex: 1 } : undefined}>
          <PressableBounce scaleTo={0.97} onPress={() => onStarter(i)} accessibilityRole="button" accessibilityLabel={`${t(x.name)}, ${t(x.subtitle)}`} style={[st.box, { minHeight: wide ? low : 150 }]}>
            <Image source={REGIONAL_PHOTO_ASSETS[x.query as keyof typeof REGIONAL_PHOTO_ASSETS]} style={StyleSheet.absoluteFill} contentFit="cover" />
            <SmoothShade stops={[[0, 0], [0.35, 0.05], [1, 0.9]]} />
            <View style={{ padding: 15, gap: 2 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 20, lineHeight: 25, fontWeight: '900' }} maxFontSizeMultiplier={1.25}>{t(x.name)}</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 20, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{t(x.subtitle)}</Text>
            </View>
          </PressableBounce>
          </BoxIn>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#1D1916' },
  btn: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, borderRadius: 24 },
});
