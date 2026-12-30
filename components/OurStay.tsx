import React from 'react';
import { View } from 'react-native';
import { t } from '../lib/i18n';
import { PAGE, shade } from '../lib/palette';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';

type Icon = keyof typeof Ionicons.glyphMap;
const PARTS: [string, 'rooms' | 'grounds' | 'food' | 'service' | 'value', Icon][] = [
  ['Rooms', 'rooms', 'bed'], ['Vibe and layout', 'grounds', 'leaf'], ['Food', 'food', 'restaurant'], ['Service', 'service', 'people'], ['Value', 'value', 'pricetag'],
];

/**
 * Our own scores: the total out of 25 in our orange, then the five it is made of, in blocks the same size. Beside the film they
 * are exactly as tall as it is (Oliver, 30 Dec 2026: "a huge waste of space next to my video with the scores").
 */
export function OurStay({ scores, film, words, isDark }: { scores: Partial<Record<(typeof PARTS)[number][1], number | null>>; /** next to the scores where there is room, under them on a phone */ film?: React.ReactNode; words?: string | null; isDark: boolean }) {
  const p = PAGE[isDark ? 'dark' : 'light'];
  const ours = shade('ours', isDark);
  const parts = PARTS.flatMap(([name, k, icon]) => (scores[k] == null ? [] : [{ name, icon, n: Number(scores[k]) }]));
  // a total only when all five were scored: "out of 25" would not be true otherwise
  const total = parts.length === PARTS.length ? parts.reduce((a, x) => a + x.n, 0) : null;
  const cells = [...(total == null ? [] : [{ name: 'Our stay', icon: 'sparkles' as Icon, n: total, of: 25 }]), ...parts.map((x) => ({ ...x, of: 5 }))];
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => cells.slice(i * 2, i * 2 + 2));
  const grid = (
    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: film ? 0 : 'auto', minWidth: 0, gap: 10 }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, flexGrow: 1 }}>
          {r.map((x) => {
            const main = x.of === 25;
            return (
              <View key={x.name} accessible style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: main ? ours.bg : p.box }}>
                <Ionicons name={x.icon} size={26} color={main ? ours.ink : ours.bg} />
                <View style={{ flexShrink: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: main ? 28 : 24, lineHeight: main ? 32 : 28, fontWeight: '800', letterSpacing: -0.5, color: main ? ours.ink : p.ink, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.3}>
                    {x.n}
                    <Text style={{ fontSize: 15, fontWeight: '700', color: main ? ours.ink : p.soft }} maxFontSizeMultiplier={1.3}>/{x.of}</Text>
                  </Text>
                  <Text style={{ fontSize: 14.5, lineHeight: 18, fontWeight: '700', color: main ? ours.ink : p.soft }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{t(x.name)}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      {film ? (
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 12 }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }}>{film}</View>
          {grid}
        </View>
      ) : grid}
      {words ? <View style={{ borderRadius: 20, paddingHorizontal: 18, paddingVertical: 15, backgroundColor: p.box }}><Text style={{ fontSize: 18, lineHeight: 25, fontWeight: '600', color: p.ink }}>{t(words)}</Text></View> : null}
    </View>
  );
}
