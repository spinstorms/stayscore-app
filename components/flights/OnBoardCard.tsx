/**
 * "Works with no internet" on a flight's card, from the day before until you land (Oliver, 26 Dec 2026: "anything you can
 * do offline, it would be great to be told about that"): the saved map, Higher or Lower, the hotels and the trip, then how
 * the plane's free messaging Wi-Fi keeps the flight times coming. Every line opens the thing it names.
 */
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { offlineCards } from '../../lib/higherLower';
import { t } from '../../lib/i18n';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { OfferColours } from './FlightPlusCard';

type Row = { key: string; icon: keyof typeof Ionicons.glyphMap; tint: string; title: string; sub: string; go?: () => void };

export function OnBoardCard({ p, inAir, tripId, onMap }: { p: OfferColours; inAir: boolean; tripId?: string; onMap: () => void }) {
  const { hotels } = useStayOdds();
  const { width, fontScale } = useWindowDimensions();
  const ready = useMemo(() => offlineCards(hotels).length, [hotels]);
  const [w, setW] = React.useState(0);
  const go = (path: unknown) => () => router.push(path as never);
  const rows: Row[] = [
    { key: 'map', icon: 'map', tint: '#0F766E', title: t('Follow the flight on the map'), sub: t('The map of your route is saved on this phone'), go: onMap },
    ...(ready >= 20 ? [{ key: 'game', icon: 'game-controller' as const, tint: '#7C3AED', title: t('Play Higher or Lower'), sub: t('{n} hotels are ready to play. Guess which one scores higher', { n: ready }), go: go('/higher-lower?offline=1') }] : []),
    { key: 'compare', icon: 'git-compare', tint: '#C2410C', title: t('Pick your next hotel'), sub: t('Scores, comparisons and your saved hotels all open'), go: go('/compare') },
    { key: 'trip', icon: 'briefcase', tint: '#1F5FA8', title: t('Read your trip'), sub: t('Your hotels, booking codes and packing list'), go: go(tripId ? { pathname: '/my-trips', params: { trip: tripId } } : '/my-trips') },
  ];
  // two to a row where the card is wide (open folding phones, tablets)
  const two = w >= 560 && fontScale <= 1.3 && width >= 600;
  return (
    <View style={{ marginTop: 14, padding: 16, borderRadius: 22, backgroundColor: p.TILE }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Text style={{ color: p.INK, fontSize: 19, fontWeight: '900', lineHeight: 24 }} accessibilityRole="header">{inAir ? t('No internet? All of this still works') : t('On the plane, all of this works with no internet')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, marginTop: 6 }}>
        {rows.map((r) => (
          <Pressable
            key={r.key}
            onPress={() => {
              lightImpact();
              r.go?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}. ${r.sub}`}
            style={({ pressed }) => [st.row, { flexBasis: two ? '46%' : '100%', borderBottomColor: p.LINE }, pressed && { opacity: 0.6 }]}
          >
            <View style={[st.icon, { backgroundColor: r.tint }]}>
              <Ionicons name={r.icon} size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: p.INK, fontSize: 16.5, fontWeight: '800', lineHeight: 21 }}>{r.title}</Text>
              <Text style={{ color: p.INK, opacity: 0.78, fontSize: 14.5, lineHeight: 19, marginTop: 1 }}>{r.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={p.SUB} />
          </Pressable>
        ))}
      </View>
      <View accessible style={{ flexDirection: 'row', gap: 12, marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: '#0284C722', borderWidth: 1.5, borderColor: '#0284C7' }}>
        <View style={[st.icon, { backgroundColor: '#0369A1' }]}>
          <Ionicons name="wifi" size={21} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: p.INK, fontSize: 16.5, fontWeight: '800', lineHeight: 21 }}>{t('Free messaging Wi-Fi on board? Join it')}</Text>
          <Text style={{ color: p.INK, fontSize: 14.5, lineHeight: 20, marginTop: 2 }}>{t('Delays, the gate and your landing time keep reaching the live card on this phone. No paid Wi-Fi needed.')}</Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
