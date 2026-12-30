/**
 * "Works with no internet" on a flight's card, from the day before until you land (Oliver, 26 Dec 2026: "anything you can
 * do offline, it would be great to be told about that"): the saved map, Higher or Lower, the hotels and the trip, then how
 * the plane's free messaging Wi-Fi keeps the flight times coming. Every line opens the thing it names.
 */
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { offlineCards } from '../../lib/higherLower';
import { t } from '../../lib/i18n';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { OfferColours } from './FlightPlusCard';

type Row = { key: string; icon: keyof typeof Ionicons.glyphMap; tint: string; word: string; title: string; sub: string; go?: () => void };

export function OnBoardCard({ p, inAir, tripId, onMap }: { p: OfferColours; inAir: boolean; tripId?: string; onMap: () => void }) {
  const { hotels } = useStayOdds();
  const ready = useMemo(() => offlineCards(hotels).length, [hotels]);
  const go = (path: unknown) => () => router.push(path as never);
  const rows: Row[] = [
    { key: 'map', icon: 'map', tint: '#0B6E73', word: t('Map'), title: t('Follow the flight on the map'), sub: t('The map of your route is saved on this phone'), go: onMap },
    ...(ready >= 20 ? [{ key: 'game', icon: 'game-controller' as const, tint: '#E8501A', word: t('Higher or Lower'), title: t('Play Higher or Lower'), sub: t('{n} hotels are ready to play. Guess which one scores higher', { n: ready }), go: go('/higher-lower?offline=1') }] : []),
    { key: 'compare', icon: 'git-compare', tint: '#E8501A', word: t('Compare'), title: t('Pick your next hotel'), sub: t('Scores, comparisons and your saved hotels all open'), go: go('/compare') },
    { key: 'trip', icon: 'briefcase', tint: '#0B6E73', word: t('My trip'), title: t('Read your trip'), sub: t('Your hotels, booking codes and packing list'), go: go(tripId ? { pathname: '/my-trips', params: { trip: tripId } } : '/my-trips') },
  ];
  const [more, setMore] = React.useState(false);
  // small on purpose: four pictures with a word each and one line about the Wi-Fi (Oliver, 29 Dec 2026: "it takes up a lot of
  // space"). The longer words are read out, and the Wi-Fi ones come with a tap.
  return (
    <View style={{ marginTop: 14, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 4, borderRadius: 18, backgroundColor: p.TILE }}>
      <Text style={{ color: p.INK, fontSize: 16, fontWeight: '800', lineHeight: 21, paddingHorizontal: 4 }} accessibilityRole="header">{inAir ? t('No internet? All of this still works') : t('On the plane, all of this works with no internet')}</Text>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
        {rows.map((r) => (
          <Pressable
            key={r.key}
            onPress={() => {
              lightImpact();
              r.go?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}. ${r.sub}`}
            style={({ pressed }) => [st.tile, pressed && { opacity: 0.6 }]}
          >
            <View style={[st.icon, { backgroundColor: r.tint }]}>
              <Ionicons name={r.icon} size={19} color="#FFFFFF" />
            </View>
            <Text style={{ color: p.INK, fontSize: 13.5, fontWeight: '700', lineHeight: 17, textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.4}>{r.word}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={() => {
          lightImpact();
          setMore((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        style={({ pressed }) => [st.wifi, { borderTopColor: p.LINE }, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="wifi" size={18} color={p.INK} />
        <Text style={{ flex: 1, color: p.INK, fontSize: 14.5, fontWeight: '700', lineHeight: 19 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t('Free messaging Wi-Fi on board? Join it')}</Text>
        <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={16} color={p.SUB} />
      </Pressable>
      {more ? <Text style={{ color: p.INK, fontSize: 14.5, lineHeight: 20, paddingHorizontal: 4, paddingBottom: 10 }}>{t('Delays, the gate and your landing time keep reaching the live card on this phone. No paid Wi-Fi needed.')}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  tile: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, alignItems: 'center', gap: 5, paddingVertical: 7 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  wifi: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, marginTop: 4, paddingHorizontal: 4, borderTopWidth: 1 },
});
