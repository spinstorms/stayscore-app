import React from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../lib/i18n';
import { band, type Band } from '../lib/priceYearMath';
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

export function PriceKey({ isDark, color }: { isDark: boolean; color: string }) {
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
    </View>
  );
}
