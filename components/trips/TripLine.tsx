import { Ionicons } from '../../lib/SystemIcon';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '../../lib/TText';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Private } from '../Private';
import type { TripCardColors } from './tripCardColors';

/**
 * The trip card's first line: the trip's name with ⌄ (opens the trip switcher), its dates, stops and nights, and the
 * trip's StayOdds with the price estimate on the right. The name never breaks inside a word: its size is chosen so the
 * longest word fits the width it really has (from a9d4b4b, Oliver's folded Duo 12 Dec: "Icel / and").
 */
export function TripLine({
  name,
  meta,
  odds,
  total,
  totalNote,
  fetching,
  compact,
  c,
  onOpenSwitcher,
  onOpenCover,
  onTotalPress,
}: {
  name: string;
  meta: string;
  odds: number | null;
  /** the money line under the %, e.g. "£8,566 est." or "Pricing your trip…" */
  total: string;
  /** true when total is a price (masked while a foldable is part closed) */
  totalNote: 'price' | 'note';
  fetching: boolean;
  compact: boolean;
  c: TripCardColors;
  onOpenSwitcher: () => void;
  /** tap the name: the trip's cover (Tripsy style); the orange arrow still opens the switcher */
  onOpenCover?: () => void;
  onTotalPress: () => void;
}) {
  const [w, setW] = useState(0);
  const maxFont = compact ? 19 : 23;
  const longest = Math.max(1, ...name.split(/\s+/).map((x) => x.length));
  // the chevron and its gap take ~30 pt; a heavy rounded face is about 0.64 em per letter
  const font = w ? Math.max(13, Math.min(maxFont, Math.floor((w - 30) / (longest * 0.64)))) : maxFont;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <Pressable
        onPress={() => {
          lightImpact();
          (onOpenCover ?? onOpenSwitcher)();
        }}
        onLayout={(e) => {
          const nw = Math.round(e.nativeEvent.layout.width);
          setW((v) => (Math.abs(v - nw) < 2 ? v : nw));
        }}
        style={{ flex: 1, minWidth: 0 }}
        accessibilityRole="button"
        accessibilityLabel={onOpenCover ? `${name}. ${t('Open the trip cover')}` : `${name}. ${t('Switch, rename or add trips')}`}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Text style={{ color: c.ink, fontSize: font, fontWeight: '900', letterSpacing: -0.4, flexShrink: 1 }} numberOfLines={2}>
            {name}
          </Text>
          <Pressable
            onPress={() => {
              lightImpact();
              onOpenSwitcher();
            }}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Switch, rename or add trips')}
            style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.orange, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="chevron-down" size={14} color="#FFFFFF" />
          </Pressable>
        </View>
        <Text style={{ color: c.sub, fontSize: compact ? 12.5 : 13.5, fontWeight: '600', marginTop: 2 }} numberOfLines={2}>
          {meta}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => {
          lightImpact();
          onTotalPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${odds != null ? `${odds}% StayOdds. ` : ''}${total}`}
        style={{ alignItems: 'flex-end', minWidth: compact ? 70 : 96, maxWidth: '42%' }}
      >
        <Text style={{ color: c.orange, fontSize: compact ? 22 : 28, fontWeight: '900', letterSpacing: -0.8, lineHeight: compact ? 25 : 31 }}>
          {odds != null ? `${odds}%` : '—'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {fetching ? <ActivityIndicator size="small" color={c.green} style={{ transform: [{ scale: 0.7 }] }} /> : null}
          <Private off={totalNote !== 'price'}>
            <Text style={{ color: c.green, fontSize: compact ? 11.5 : 12.5, fontWeight: '800', textAlign: 'right' }} numberOfLines={2}>
              {total}
            </Text>
          </Private>
        </View>
      </Pressable>
    </View>
  );
}
