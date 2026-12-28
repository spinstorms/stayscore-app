import React from 'react';
import { View } from 'react-native';
import { fmtNum } from '../lib/format';
import { t } from '../lib/i18n';
import { TIER_NAME, type LogoTier } from '../lib/scoreLogo';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import { ScoreLogo } from './ScoreLogo';

const LOGOS: [LogoTier, string, string][] = [
  ['gold', TIER_NAME.gold, '97% or more, with an expert award and lots of reviews'],
  ['ours', TIER_NAME.ours, 'We stayed there ourselves, and it scores 90% or more'],
  ['goldOurs', TIER_NAME.goldOurs, 'Both: earned gold, and we stayed there'],
  ['plain', 'StayOdds', 'Every other hotel'],
];
const STEPS: [string, string][] = [
  ['1', 'expert award: a MICHELIN Key, Forbes Five-Star or World\'s 50 Best'],
  ['1,000', 'guest reviews or more, on at least three sites'],
  ['97%', 'or more as its StayOdds score'],
];

/** What each of our logos means and how a hotel earns gold (the rule itself: lib/scoreLogo.ts). In Settings, Awards and our own lists. */
export function LogoGuide({ isDark }: { isDark: boolean }) {
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  const soft = isDark ? '#C4B9AD' : '#4A443C';
  return (
    <View style={{ borderRadius: 22, padding: 18, gap: 18, backgroundColor: isDark ? '#26211D' : '#FFFFFF' }}>
      {LOGOS.map(([k, name, when]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          {k === 'plain' ? <View style={{ borderRadius: 17, borderWidth: 1, borderColor: isDark ? '#26211D' : '#E3D8C6' }}><ScoreLogo tier={k} size={60} /></View> : <ScoreLogo tier={k} size={62} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: ink, fontSize: 20, lineHeight: 25, fontWeight: HEAVY, letterSpacing: -0.3 }} maxFontSizeMultiplier={1.3}>{t(name)}</Text>
            <Text style={{ color: soft, fontSize: 16, lineHeight: 21, fontWeight: '500' }} maxFontSizeMultiplier={1.3}>{t(when)}</Text>
          </View>
        </View>
      ))}
      <View style={{ borderRadius: 18, padding: 18, gap: 12, backgroundColor: '#1B2A5E' }}>
        <Text style={{ color: '#F2D492', fontSize: 20, lineHeight: 25, fontWeight: HEAVY, letterSpacing: -0.3 }} maxFontSizeMultiplier={1.3}>{t('How a hotel earns gold')}</Text>
        {STEPS.map(([big, words]) => (
          <View key={big} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ width: 84, color: '#F2D492', fontSize: 27, lineHeight: 32, fontWeight: HEAVY, letterSpacing: -0.8 }} numberOfLines={1} maxFontSizeMultiplier={1.15}>{big === '1,000' ? fmtNum(1000) : big}</Text>
            <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '500' }} maxFontSizeMultiplier={1.3}>{t(words)}</Text>
          </View>
        ))}
        <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: STRONG }} maxFontSizeMultiplier={1.3}>{t('The Top 10 is the ten best of these.')}</Text>
      </View>
    </View>
  );
}
