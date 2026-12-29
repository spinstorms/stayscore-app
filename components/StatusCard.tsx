import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '../lib/i18n';
import { allianceLogo, cardLayout, programmeLogo } from '../lib/programmeCards';
import { ALLIANCE_MARKS } from '../lib/allianceMarks';
import { colourContrast, statusColours, type CardColours } from '../lib/statusCards';
import { Text } from '../lib/TText';

/**
 * The traveller's own status card, in the colours of the real one: the same card Apple and Google Wallet get.
 * Never presented as the hotel's or airline's own card: it carries only what the traveller typed.
 */
export function StatusCard({ kind, id, programme, tier, number, name, alliance, logo }: {
  kind: 'hotel' | 'air';
  id: string;
  programme: string;
  tier: string;
  number?: string;
  name?: string;
  /** "oneworld Emerald" */
  alliance?: string;
  logo?: { src: number | { uri: string }; ratio: number } | null;
}) {
  const c = statusColours(kind, id, tier);
  const own = programmeLogo(kind, id);
  const layout = cardLayout(kind, id);
  const badge = allianceLogo(alliance);
  const group = ['Star Alliance', 'oneworld', 'SkyTeam'].find((g) => alliance?.startsWith(g)) ?? '';
  const level = group ? alliance!.slice(group.length).trim() : '';
  const ink = { color: c.ink };
  const label = { color: c.label ?? c.ink };
  // one flat colour, as the real Wallet cards are; two only where the real card runs from one to the other
  const ground = c.bg[1] && layout !== 'club' && layout !== 'band' ? `linear-gradient(118deg, ${c.bg[0]} 0%, ${c.bg[0]} 30%, ${c.bg[1]} 100%)` : null;
  const box = own ?? logo;
  const logoH = box ? Math.min(own ? 36 : 20, (layout === 'club' ? 66 : own ? 138 : 84) / Math.max(0.6, box.ratio)) : 0;
  const mark = own ? (
    <Image source={own} tintColor={c.ink} style={{ height: logoH, width: logoH * own.ratio }} contentFit="contain" />
  ) : logo ? (
    <View style={s.plate}>
      <Image source={logo.src} style={{ height: logoH, width: logoH * logo.ratio }} contentFit="contain" />
    </View>
  ) : (
    <Text style={[s.programme, ink]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{programme}</Text>
  );
  const ball = (h: number, white?: boolean) => badge ? <Image source={badge} tintColor={badge.tint ? (white ? '#FFFFFF' : c.ink) : undefined} style={{ height: h, width: h * badge.ratio }} contentFit="contain" /> : null;
  // the same places as on the Wallet card (supabase/functions/wallet-pass, statusCardJson)
  const pair = (a: string, b: string, right?: boolean) => (
    <View style={{ flexShrink: 1, alignItems: right ? 'flex-end' : 'flex-start' }}>
      <Text style={[s.label, label]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{a.toUpperCase()}</Text>
      <Text style={[s.value, ink]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>{b}</Text>
    </View>
  );
  const by = pair(t('Made in'), 'StayOdds', layout === 'name');
  const band = bandColours(c, layout === 'club');
  // Gold Guest List's card is white: the crest and the words take its gold
  const art = colourContrast(c.bg[0], '#ffffff') < 2 ? c.ink : '#FFFFFF';
  const bandLook = `linear-gradient(${layout === 'club' ? 180 : 100}deg, ${band[0]} 0%, ${band[1]} 100%)`;
  return (
    <View
      accessible
      accessibilityLabel={[programme, tier, level ? alliance : '', number].filter(Boolean).join(', ')}
      style={[s.card, { backgroundColor: c.bg[0] }, luma(c.bg[0]) > 0.8 ? s.pale : null, ground ? ({ backgroundImage: ground, experimental_backgroundImage: ground } as object) : null]}
    >
      <View style={s.top}>
        {mark}
        {layout === 'name' ? ball(38) : null}
        <View style={{ flex: 1 }} />
        {layout === 'club' ? <Text style={[s.level, ink]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{tier}</Text> : null}
        {layout === 'corner' && name ? pair(t('Status'), tier, true) : null}
      </View>
      {layout === 'club' ? (
        <View style={[s.band, { backgroundColor: band[0], alignItems: 'stretch' }, { backgroundImage: bandLook, experimental_backgroundImage: bandLook } as object]}>
          <Image source={ALLIANCE_MARKS['ba-crest']} tintColor={art} style={{ height: 96, width: 48 }} contentFit="contain" />
          <View style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <Image source={ALLIANCE_MARKS['ba-words']} tintColor={art} style={{ height: 48, width: 48 * ALLIANCE_MARKS['ba-words'].ratio }} contentFit="contain" />
            {ball(level ? 38 : 32, true)}
          </View>
        </View>
      ) : layout === 'band' ? (
        <View style={[s.band, { backgroundColor: band[0] }, { backgroundImage: bandLook, experimental_backgroundImage: bandLook } as object]}>
          <View style={{ flex: 1 }}>
            <Text style={s.bandTier} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1.1}>{tier}</Text>
            <Text style={s.bandLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>{level ? alliance : programme}</Text>
          </View>
          {ball(58, true)}
        </View>
      ) : (
        <View style={{ paddingHorizontal: 16, paddingTop: 22 }}>
          {layout === 'name' || layout === 'corner' ? <Text style={[s.label, label]} maxFontSizeMultiplier={1.2}>{(name ? t('Name') : t('Status')).toUpperCase()}</Text> : null}
          <Text style={[s.big, ink]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55} maxFontSizeMultiplier={1.2}>{name || tier}</Text>
        </View>
      )}
      {layout === 'name' ? (
        <>
          <View style={s.row}>
            {number ? pair(t('Membership number'), number) : <View />}
            {name ? pair(t('Status'), tier, true) : by}
          </View>
          {name ? <View style={s.row}>{level ? pair(group, level) : <View />}{by}</View> : null}
        </>
      ) : (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
          {layout !== 'corner' && name ? pair(layout === 'club' ? t('Member name') : t('Name'), name) : null}
          {number ? pair(t('Membership number'), number) : null}
          {by}
        </View>
      )}
    </View>
  );
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const blend = (a: string, b: string, k: number) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k));
const luma = (h: string) => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
/** the band's two colours, the same sums as the Wallet card's (passkit.js cardBand): white must read on them */
function bandColours(c: CardColours, club: boolean): [string, string] {
  const deep = (x: string) => { let o = x; for (let i = 0; i < 24 && colourContrast(o, '#ffffff') < 2.9; i++) o = blend(o, '#000000', 0.05); return o; };
  if (club) return [blend(c.bg[0], '#000000', colourContrast(c.bg[0], '#ffffff') < 2 ? 0.08 : 0.34), c.bg[0]];
  if (c.band) { const b = deep(c.band); return [b, blend(b, '#ffffff', 0.1)]; }
  return [blend(deep(c.bg[0]), '#000000', 0.16), deep(c.bg[1] ?? c.bg[0])];
}

/** a tier to choose, in its own card's colour, with a ring and a tick on the chosen one */
export function TierSwatch({ kind, id, tier }: { kind: 'hotel' | 'air'; id: string; tier: string }) {
  const c = statusColours(kind, id, tier);
  const g = `linear-gradient(135deg, ${c.bg[0]} 30%, ${c.bg[1] ?? c.bg[0]} 100%)`;
  return <View style={[s.swatch, { backgroundColor: c.bg[0] }, { backgroundImage: g, experimental_backgroundImage: g } as object]} />;
}

const s = StyleSheet.create({
  card: { borderRadius: 18, paddingBottom: 14, overflow: 'hidden', boxShadow: '0 2px 10px rgba(40, 25, 10, 0.18)' },
  pale: { borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  band: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 92 },
  bandTier: { color: '#FFFFFF', fontSize: 34, fontWeight: '300', letterSpacing: -0.4 },
  bandLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginTop: 1 },
  programme: { flexShrink: 1, fontSize: 15, fontWeight: '700' },
  plate: { backgroundColor: '#FFFFFF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, minHeight: 30, justifyContent: 'center' },
  level: { flexShrink: 1, fontSize: 21, fontWeight: '500', textAlign: 'right' },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  value: { fontSize: 16, fontWeight: '500' },
  big: { fontSize: 28, fontWeight: '400', letterSpacing: -0.3 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 14, paddingHorizontal: 16, paddingTop: 12 },
  swatch: { width: 24, height: 16, borderRadius: 4, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.25)' },
});
