import React, { useState } from 'react';
import { View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { shade, type SubjectKey } from '../lib/palette';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import { PressableBounce } from './Motion';

export interface Fact { k: string; about: SubjectKey; /** when the subject's own icon says too little */ icon?: string; label: string; value: string; note?: string; onPress?: () => void }

/** Facts as blocks, each in the colour of what it is about (lib/palette.ts); every line fills its width. */
export function FactBlocks({ facts, isDark }: { facts: Fact[]; isDark: boolean }) {
  const [w, setW] = useState(0);
  const gap = 12;
  const most = w >= 620 ? 3 : 2;
  // the lines are as even as they can be, so no single tile is left alone on the last one
  const lines = Math.ceil(facts.length / most);
  const rows: Fact[][] = [];
  for (let i = 0, left = facts.length, l = lines; l > 0; l--) { const n = Math.ceil(left / l); rows.push(facts.slice(i, i + n)); i += n; left -= n; }
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap }}>
      {w ? rows.map((row) => (
        <View key={row[0].k} style={{ flexDirection: 'row', gap }}>
          {row.map((f) => {
            const c = shade(f.about, isDark);
            return (
              <PressableBounce key={f.k} scaleTo={0.97} disabled={!f.onPress} accessibilityRole={f.onPress ? 'button' : undefined} accessibilityLabel={[f.label, f.value, f.note].filter(Boolean).join(', ')} onPress={() => { lightImpact(); f.onPress?.(); }} wrapStyle={{ width: Math.floor((w - gap * (row.length - 1)) / row.length) }} style={{ flexGrow: 1, minHeight: 132, borderRadius: 24, padding: 16, gap: 10, justifyContent: 'space-between', backgroundColor: c.bg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name={(f.icon ?? c.icon) as never} size={24} color={c.ink} />
                  <Text style={{ flex: 1, color: c.ink, fontSize: 15, lineHeight: 19, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{f.label}</Text>
                  {f.onPress ? <Ionicons name="chevron-forward" size={17} color={c.ink} /> : null}
                </View>
                <View style={{ gap: 3 }}>
                  <Text style={{ color: c.ink, fontSize: f.value.length > 26 ? 18 : 23, lineHeight: f.value.length > 26 ? 23 : 28, fontWeight: f.value.length > 26 ? STRONG : HEAVY, letterSpacing: -0.4 }} maxFontSizeMultiplier={1.25}>{t(f.value)}</Text>
                  {f.note ? <Text style={{ color: c.ink, fontSize: 15, lineHeight: 19, fontWeight: '500' }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{f.note}</Text> : null}
                </View>
              </PressableBounce>
            );
          })}
        </View>
      )) : null}
    </View>
  );
}
