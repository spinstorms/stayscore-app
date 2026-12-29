import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { statusColours } from '../lib/statusCards';
import { Text } from '../lib/TText';

/**
 * The traveller's own status card, in the colours of the real one: the same card Apple and Google Wallet get.
 * Never presented as the hotel's or airline's own card: it carries only what the traveller typed.
 */
export function StatusCard({ kind, id, programme, tier, number, name, alliance, logo, compact }: {
  kind: 'hotel' | 'air';
  id: string;
  programme: string;
  tier: string;
  number?: string;
  name?: string;
  /** "oneworld Emerald" */
  alliance?: string;
  logo?: { src: number | { uri: string }; ratio: number } | null;
  compact?: boolean;
}) {
  const c = statusColours(kind, id, tier);
  const from = c.bg[0];
  const to = c.bg[1] ?? c.bg[0];
  const pale = c.ink.toLowerCase() !== '#ffffff';
  const shine = `linear-gradient(112deg, rgba(255,255,255,0) 52%, rgba(255,255,255,${pale ? 0.42 : 0.16}) 72%, rgba(255,255,255,0) 90%), linear-gradient(118deg, ${from} 0%, ${from} 30%, ${to} 100%)`;
  const small = [name, number].filter(Boolean).join('  ');
  const logoH = logo ? Math.min(20, 84 / Math.max(0.6, logo.ratio)) : 0;
  return (
    <View
      accessible
      accessibilityLabel={[programme, tier, alliance, number].filter(Boolean).join(', ')}
      style={[s.card, { backgroundColor: from, minHeight: compact ? 112 : 148 }, { backgroundImage: shine, experimental_backgroundImage: shine } as object]}
    >
      <View style={s.top}>
        <Text style={[s.programme, { color: c.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{programme}</Text>
        {logo ? (
          <View style={s.plate}>
            <Image source={logo.src} style={{ height: logoH, width: logoH * logo.ratio }} contentFit="contain" />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }} />
      <Text style={[s.tier, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2}>{tier}</Text>
      {small || alliance ? (
        <View style={s.foot}>
          <Text style={[s.small, { color: c.ink, flexShrink: 1 }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{small || ' '}</Text>
          {alliance ? <Text style={[s.small, { color: c.ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{alliance}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** a tier to choose, in its own card's colour, with a ring and a tick on the chosen one */
export function TierSwatch({ kind, id, tier }: { kind: 'hotel' | 'air'; id: string; tier: string }) {
  const c = statusColours(kind, id, tier);
  const g = `linear-gradient(135deg, ${c.bg[0]} 30%, ${c.bg[1] ?? c.bg[0]} 100%)`;
  return <View style={[s.swatch, { backgroundColor: c.bg[0] }, { backgroundImage: g, experimental_backgroundImage: g } as object]} />;
}

const s = StyleSheet.create({
  card: { borderRadius: 18, padding: 16, overflow: 'hidden', boxShadow: '0 2px 10px rgba(40, 25, 10, 0.18)' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  programme: { flex: 1, fontSize: 15, fontWeight: '700' },
  plate: { backgroundColor: '#FFFFFF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, minHeight: 30, justifyContent: 'center' },
  tier: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 3 },
  small: { fontSize: 14, fontWeight: '600' },
  swatch: { width: 24, height: 16, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.25)' },
});
