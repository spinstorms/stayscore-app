import { Ionicons } from '../../lib/SystemIcon';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import type { TripCardColors } from './tripCardColors';

/**
 * The boat, car or transfer between two stops (or before the first / after the last), in a box like everything else on the
 * trip card; a dashed one when there is nothing there yet. Tapping it opens the leg editor; a flight's chevron shows its times and Wallet pass.
 */
export function LegRow({
  icon,
  code,
  text,
  empty,
  c,
  expanded,
  onPress,
  onToggle,
  children,
}: {
  icon: string;
  /** the flight number or carrier, in bold ("TG 431") */
  code?: string;
  /** the rest: "BKK → DPS · 13 Jul 09:20" */
  text: string;
  /** nothing entered yet: an "add" row in the accent colour */
  empty?: boolean;
  c: TripCardColors;
  expanded?: boolean;
  onPress: () => void;
  /** a flight: show its times and Wallet button under the row */
  onToggle?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={{ borderRadius: 22, borderWidth: empty ? 1.5 : 1, borderStyle: empty ? 'dashed' : 'solid', borderColor: empty ? c.btnBorder : c.line, backgroundColor: empty ? 'transparent' : c.rowBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          onPress={() => {
            lightImpact();
            onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={[code, text].filter(Boolean).join(' ')}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 10, minHeight: 50, opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={22} color={empty ? c.deep : c.ink} />
          <View style={{ flex: 1, minWidth: 0 }}>
            {code ? <Text style={{ color: c.ink, fontSize: 20, lineHeight: 24, fontWeight: '900' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{code}</Text> : null}
            <Text style={{ color: empty ? c.deep : c.sub, fontSize: 15, lineHeight: 20, fontWeight: empty ? '800' : '600' }} maxFontSizeMultiplier={1.4}>{/* the round plus beside it says it already */ empty ? text.replace(/^\+\s*/, '') : text}</Text>
          </View>
        </Pressable>
        {onToggle ? (
          <Pressable
            onPress={() => {
              lightImpact();
              onToggle();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={expanded ? t('Hide details') : t('Flight times')}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
          </Pressable>
        ) : null}
      </View>
      {expanded && children ? <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>{children}</View> : null}
    </View>
  );
}
