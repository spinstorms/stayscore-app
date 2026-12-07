import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import type { Suggestion } from '../lib/searchSuggest';
import { Text } from '../lib/TText';
import { dkTone } from '../lib/appearance';

/** Predictive search suggestions under a search box: one tap fills in the search (Oliver, 6 Dec 2026). */
export function SearchSuggestions({
  items,
  onPick,
  isDark,
}: {
  items: Suggestion[];
  onPick: (label: string) => void;
  isDark?: boolean;
}) {
  if (!items.length) return null;
  const ink = isDark ? '#F5F2EC' : '#1B1A17';
  const sub = isDark ? '#B8AEA2' : '#6B6257';
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.row}
      accessibilityLabel={t('Suggestions')}
    >
      {items.map((s) => (
        <Pressable
          key={`${s.kind}:${s.label}`}
          accessibilityRole="button"
          accessibilityLabel={`${s.label}, ${s.count} ${s.count === 1 ? t('hotel') : t('hotels')}`}
          onPress={() => {
            lightImpact();
            onPick(s.label);
          }}
          style={({ pressed }) => [
            styles.pill,
            { backgroundColor: isDark ? dkTone('#2B2521') : '#FFFFFF', borderColor: isDark ? dkTone('#3E322A') : '#E6D6C5', opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons
            name={s.kind === 'place' ? 'location-outline' : s.kind === 'brand' ? 'ribbon-outline' : 'bed-outline'}
            size={15}
            color="#E8501A"
          />
          <Text style={[styles.label, { color: ink }]} numberOfLines={1}>
            {s.label}
          </Text>
          {s.kind !== 'hotel' ? <Text style={[styles.count, { color: sub }]}>{s.count}</Text> : null}
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 6, paddingHorizontal: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    maxWidth: 300,
  },
  label: { fontSize: 15.5, fontWeight: '700' },
  count: { fontSize: 13, fontWeight: '600' },
});
