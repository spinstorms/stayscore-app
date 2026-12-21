/**
 * Wraps an award chip so tapping it opens that list in the app (Oliver 21 Dec 2026: "All these lists should be
 * tappable. If it says LA LISTE or Top 100 or MICHELIN, it should go to the list"). Awards with no list stay plain.
 */
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { awardListHref, awardListIdOf } from '../lib/awards';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';

type AwardLike = { awardBody?: string | null; label?: string | null };

export function AwardLink({ award, style, children }: { award: AwardLike | undefined | null; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const router = useRouter();
  const id = award ? awardListIdOf(award) : null;
  if (!id) return <View style={style}>{children}</View>;
  return (
    <Pressable
      hitSlop={6}
      onPress={() => {
        lightImpact();
        router.push(awardListHref(id) as never);
      }}
      accessibilityRole="link"
      accessibilityLabel={t('{0}: open the list', { 0: String(award?.label || '') })}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
    >
      {children}
    </Pressable>
  );
}
