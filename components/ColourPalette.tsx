import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { PAGE, shade, SUBJECT, TAP, type SubjectKey } from '../lib/palette';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import { PressableBounce } from './Motion';
import { LogoGuide } from './LogoGuide';

/** what each colour stands for, in the order of lib/palette.ts */
const NAMES: Record<SubjectKey, [string, string]> = {
  ours: ['StayOdds', 'Our score, our own stay and the main button'],
  guests: ['Guests', 'What guests say, and good news'],
  critics: ['Critics', 'Written and filmed reviews'],
  film: ['Films', 'Anything you can watch'],
  sun: ['Sunshine', 'Dry weather and the best months'],
  water: ['Water', 'Sea, pool, beach and rain'],
  travel: ['Getting there', 'Flights, transfers and maps'],
  food: ['Food and drink', 'Restaurants and bars'],
  care: ['Take care', 'Good to know before you book'],
  plain: ['Everything else', 'Plain, so the colours stand out'],
};

/**
 * Settings > Our colours (Oliver, 28 Dec 2026: "Anybody that really cares, or any designers, can then look at it"). Drawn from
 * lib/palette.ts itself, so it can never differ from what the app uses. A tap copies the colour's code.
 */
export function ColourPalette({ isDark }: { isDark: boolean }) {
  const [night, setNight] = useState(isDark);
  const [w, setW] = useState(0);
  const [copied, setCopied] = useState('');
  const page = night ? PAGE.dark : PAGE.light;
  const gap = 10;
  const inner = w - 28;
  const cols = inner >= 560 ? 3 : 2;
  const copy = (hex: string) => {
    lightImpact();
    void Clipboard.setStringAsync(hex).then(() => setCopied(hex)).catch(() => undefined);
  };
  const code = (hex: string, ink: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Text allowFontScaling={false} style={{ color: ink, fontSize: 14, fontWeight: '700' }}>{copied === hex ? t('Copied') : hex}</Text>
      <Ionicons name={copied === hex ? 'checkmark' : 'copy-outline'} size={13} color={ink} />
    </View>
  );
  const keys = Object.keys(SUBJECT) as SubjectKey[];
  const others: [string, string, string][] = [
    ['Page', page.page, page.ink],
    ['Main words', page.ink, page.page],
    ['Quieter words', page.soft, page.page],
    ['Words you can tap', night ? TAP.dark : TAP.light, night ? '#1A0F08' : '#FFFFFF'],
  ];
  return (
    <View style={{ gap: 12 }}>
      <LogoGuide isDark={isDark} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {([[false, 'Day', 'sunny'], [true, 'Night', 'moon']] as const).map(([k, label, icon]) => {
          const on = night === k;
          return (
            <PressableBounce key={label} scaleTo={0.96} wrapStyle={{ flex: 1 }} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { lightImpact(); setNight(k); }} style={{ minHeight: 48, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: on ? SUBJECT.ours.bg : isDark ? '#3A322B' : '#F3EADC' }}>
              <Ionicons name={icon} size={18} color={on ? '#FFFFFF' : isDark ? '#F5F2EC' : '#0F2B33'} />
              <Text style={{ color: on ? '#FFFFFF' : isDark ? '#F5F2EC' : '#0F2B33', fontSize: 17, fontWeight: STRONG }} maxFontSizeMultiplier={1.3}>{t(label)}</Text>
            </PressableBounce>
          );
        })}
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderRadius: 22, padding: 14, gap, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: page.page }}>
        {w ? keys.map((k, i) => {
          const c = shade(k, night);
          // the last one takes what is left of its line
          const left = keys.length % cols;
          const span = i === keys.length - 1 && left === 1 ? cols : 1;
          const width = Math.floor((inner - gap * (cols - 1)) / cols) * span + gap * (span - 1);
          return (
            <PressableBounce key={k} scaleTo={0.96} wrapStyle={{ width }} accessibilityRole="button" accessibilityLabel={`${t(NAMES[k][0])}. ${t(NAMES[k][1])}. ${c.bg}`} onPress={() => copy(c.bg)} style={{ flexGrow: 1, minHeight: 150, borderRadius: 20, padding: 14, gap: 8, justifyContent: 'space-between', backgroundColor: c.bg }}>
              <Ionicons name={c.icon as never} size={26} color={c.ink} />
              <View style={{ gap: 4 }}>
                <Text style={{ color: c.ink, fontSize: 19, lineHeight: 23, fontWeight: HEAVY, letterSpacing: -0.3 }} maxFontSizeMultiplier={1.2}>{t(NAMES[k][0])}</Text>
                <Text style={{ color: c.ink, fontSize: 14.5, lineHeight: 19, fontWeight: '500' }} maxFontSizeMultiplier={1.2}>{t(NAMES[k][1])}</Text>
                {code(c.bg, c.ink)}
              </View>
            </PressableBounce>
          );
        }) : null}
        {w ? others.map(([name, hex, ink]) => (
          <PressableBounce key={name} scaleTo={0.97} wrapStyle={{ width: Math.floor((inner - gap) / 2) }} accessibilityRole="button" accessibilityLabel={`${t(name)}. ${hex}`} onPress={() => copy(hex)} style={{ flexGrow: 1, borderRadius: 16, padding: 12, gap: 3, backgroundColor: hex, borderWidth: 1, borderColor: hex === page.page ? page.soft : hex }}>
            <Text style={{ color: ink, fontSize: 16, fontWeight: STRONG }} maxFontSizeMultiplier={1.2}>{t(name)}</Text>
            {code(hex, ink)}
          </PressableBounce>
        )) : null}
      </View>
    </View>
  );
}
