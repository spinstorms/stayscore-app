import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import type { TripCardColors } from './tripCardColors';

/**
 * A slim row between two stops (or before the first / after the last): the flight, boat or transfer, on a dashed
 * line like the mockup. Tapping it opens the leg editor; a flight's chevron shows its times and Wallet pass.
 */
export function LegRow({
  icon,
  code,
  text,
  empty,
  c,
  compact,
  expanded,
  onPress,
  onToggle,
  children,
  edge,
}: {
  icon: string;
  /** the flight number or carrier, in bold ("TG 431") */
  code?: string;
  /** the rest: "BKK → DPS · 13 Jul 09:20" */
  text: string;
  /** nothing entered yet: an "add" row in the accent colour */
  empty?: boolean;
  c: TripCardColors;
  compact: boolean;
  expanded?: boolean;
  onPress: () => void;
  /** a flight: show its times and Wallet button under the row */
  onToggle?: () => void;
  children?: React.ReactNode;
  /** the getting there / going home rows have no line above or below them */
  edge?: 'top' | 'bottom';
}) {
  return (
    <View style={{ backgroundColor: c.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: compact ? 10 : 12 }}>
        <View
          style={{
            alignSelf: 'stretch',
            borderLeftWidth: 2,
            borderStyle: 'dashed',
            borderColor: c.line,
            marginTop: edge === 'top' ? 10 : 0,
            marginBottom: edge === 'bottom' ? 10 : 0,
          }}
        />
        <Pressable
          onPress={() => {
            lightImpact();
            onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={[code, text].filter(Boolean).join(' ')}
          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: compact ? 16 : 22, paddingVertical: compact ? 5 : 6, minHeight: 30 }}
        >
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={14} color={empty ? c.deep : c.sub} />
          <Text style={{ flex: 1, color: empty ? c.deep : c.sub, fontSize: compact ? 12 : 13, fontWeight: empty ? '800' : '600' }} numberOfLines={1}>
            {code ? <Text style={{ color: c.ink, fontWeight: '900' }}>{`${code}  `}</Text> : null}
            {text}
          </Text>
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
            style={{ paddingHorizontal: 7, paddingVertical: 4 }}
          >
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
      {expanded && children ? <View style={{ paddingLeft: compact ? 28 : 36, paddingBottom: 8 }}>{children}</View> : null}
    </View>
  );
}
