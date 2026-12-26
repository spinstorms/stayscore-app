import React from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../lib/i18n';
import { addDays, band, type Band, type PerksMonth } from '../lib/priceYearMath';
import { bandColors } from '../lib/priceYearColors';
import { Text } from '../lib/TText';

/** Plain bars from zero, coloured by how each compares with the usual price. An empty place means no price was found. */
export function PriceBars({ values, usual, height, gap = 2, radius = 2, isDark, on, line }: {
  values: (number | null)[]; usual: number; height: number; gap?: number; radius?: number; isDark: boolean; on?: number | null; line?: boolean;
}) {
  const max = Math.max(...values.map((v) => v ?? 0), usual) || 1;
  const { bar } = bandColors(isDark);
  const ink = isDark ? '#F5F2EC' : '#171412';
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap }}>
      {values.map((v, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: v ? Math.max(3, (v / max) * height) : 0,
            backgroundColor: v ? bar[band(v, usual)] : 'transparent',
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
            opacity: on == null || on === i ? 1 : 0.38,
          }}
        />
      ))}
      {line ? (
        // the usual price, as short dashes (a dashed border on one side only draws solid on some phones)
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { top: height - (usual / max) * height, height: 1.5, flexDirection: 'row', gap: 4, overflow: 'hidden' }]}>
          {Array.from({ length: 120 }, (_, i) => (
            <View key={i} style={{ width: 5, height: 1.5, backgroundColor: ink }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const vipTone = (isDark: boolean) => (isDark ? { bg: '#F5F2EC', ink: '#171412' } : { bg: '#171412', ink: '#FFFFFF' });

/** Under the bars: a dark VIP tab along every month where the VIP perks rate was cheaper than the ordinary price
 *  (Oliver, 26 Dec 2026: "make sure it is clear, so people can see that"). Nothing when it never was. */
export function VipMonths({ weeks, perks, isDark, gap = 2 }: { weeks: { from: string }[]; perks: PerksMonth[] | null; isDark: boolean; gap?: number }) {
  const wins = new Set((perks ?? []).filter((m) => m.win === 'perks').map((m) => m.date.slice(0, 7)));
  if (!wins.size) return null;
  const spans: { key: string; n: number }[] = [];
  for (const w of weeks) {
    const key = addDays(w.from, 3).slice(0, 7);
    if (spans[spans.length - 1]?.key === key) spans[spans.length - 1].n++;
    else spans.push({ key, n: 1 });
  }
  const c = vipTone(isDark);
  return (
    <View style={{ flexDirection: 'row', gap, marginTop: 4 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {spans.map((s) => (
        <View key={s.key} style={{ flexGrow: s.n, flexShrink: 1, flexBasis: 0, height: 16, borderRadius: 5, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: wins.has(s.key) ? c.bg : 'transparent' }}>
          {wins.has(s.key) && s.n >= 3 ? <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: 10, lineHeight: 13, fontWeight: '800', color: c.ink }}>VIP</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function PriceKey({ isDark, color, vip }: { isDark: boolean; color: string; vip?: boolean }) {
  const { bar } = bandColors(isDark);
  const items: [Band, string][] = [['low', t('Below usual')], ['usual', t('Usual')], ['high', t('Above usual')]];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
      {items.map(([b, l]) => (
        <View key={b} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: bar[b] }} />
          <Text style={{ fontSize: 13, color }}>{l}</Text>
        </View>
      ))}
      {vip ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ height: 15, borderRadius: 4, paddingHorizontal: 5, justifyContent: 'center', backgroundColor: vipTone(isDark).bg }}>
            <Text allowFontScaling={false} style={{ fontSize: 9.5, lineHeight: 12, fontWeight: '800', color: vipTone(isDark).ink }}>VIP</Text>
          </View>
          <Text style={{ fontSize: 13, color }}>{t('VIP perks rate cheaper')}</Text>
        </View>
      ) : null}
    </View>
  );
}
