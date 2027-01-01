import React from 'react';
import { HEAVY, STRONG } from '../lib/theme';
import { StyleSheet, Text, View } from 'react-native';
import { computeStayOdds } from '../lib/scoring';
import { t } from '../lib/i18n';
import { fmtNum } from '../lib/format';
import type { Hotel } from '../lib/types';
import { ScoreLogo } from './ScoreLogo';
import { logoTier } from '../lib/scoreLogo';
import { lightImpact } from '../lib/haptics';
import { Ionicons } from '../lib/SystemIcon';
import { PressableBounce } from './Motion';

/**
 * The StayOdds Gap in plain words: how real guests compare with our filmed stay (when we stayed)
 * or with the published critics. Only shown when both sides have a real score.
 * delta100 in lib/scoring is (ours or critics) minus guests, so guests minus that side is -delta100.
 */
export type GapInfo = { guestsMinus: number; vs: 'our stay' | 'critics'; other100: number; guests100: number; tone: 'up' | 'down' | 'eq'; text: string };

export function gapInfo(h: Hotel): GapInfo | null {
  const o = computeStayOdds(h);
  const g = o.opinionGap;
  if (g.delta100 == null || g.left100 == null || g.right100 == null) return null;
  const diff = -g.delta100;
  const vs = o.firstHand ? 'our stay' : 'critics';
  const vsLabel = o.firstHand ? t('our stay') : t('critics');
  if (Math.abs(diff) <= 3) {
    return { guestsMinus: diff, vs, other100: g.left100, guests100: g.right100, tone: 'eq', text: o.firstHand ? t('Guests agree with our stay') : t('Guests agree with critics') };
  }
  return {
    guestsMinus: diff,
    vs,
    other100: g.left100,
    guests100: g.right100,
    tone: diff > 0 ? 'up' : 'down',
    text: `${t('Guests')} ${diff > 0 ? '+' : '−'}${Math.abs(diff)} ${t('vs')} ${vsLabel}`,
  };
}

const TONE = {
  up: { bg: '#E7F6EE', fg: '#0F6E4E', mark: '▲' },
  down: { bg: '#FFF1DB', fg: '#8A4B0A', mark: '▼' },
  eq: { bg: '#FFFFFF', fg: '#3D372F', mark: '=' },
};

/** Small pill for photo cards, sits under the orange score pill. */
/** `wrap`: on a narrow tile the chip runs to two lines instead of "Guests +…" (retest 12 Dec, Duo tent Home) */
export function GapChip({ hotel, small, wrap }: { hotel: Hotel; small?: boolean; wrap?: boolean }) {
  const g = gapInfo(hotel);
  if (!g) return null;
  const c = TONE[g.tone];
  return (
    <View style={[st.chip, { backgroundColor: c.bg }, small && { paddingHorizontal: 7, paddingVertical: 2 }]} accessibilityLabel={g.text}>
      <Text style={[st.txt, { color: c.fg }, small && { fontSize: 10.5 }]} numberOfLines={wrap ? 3 : 1}>
        {c.mark} {g.text}
      </Text>
    </View>
  );
}

/** "Guests agree" or "Guests −6": the StayOdds verdict in two words, in its own colour. Goes wherever the % goes. */
export const shortGap = (g: GapInfo) => (g.tone === 'eq' ? t('Guests agree') : `${t('Guests')} ${g.guestsMinus > 0 ? '+' : '−'}${Math.abs(Math.round(g.guestsMinus))}`);

export function GapTag({ hotel, size = 13 }: { hotel: Hotel; size?: number }) {
  const g = gapInfo(hotel);
  if (!g) return null;
  const c = TONE[g.tone];
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: size * 0.6, paddingVertical: 2, backgroundColor: g.tone === 'eq' ? '#F1EAE0' : c.bg }} accessibilityLabel={g.text}>
      <Text style={{ fontSize: size, lineHeight: size * 1.3, fontWeight: STRONG, color: c.fg }} numberOfLines={1} maxFontSizeMultiplier={1.25}>{c.mark} {shortGap(g)}</Text>
    </View>
  );
}

/**
 * Our score on a photo, with what guests think of it on a strip under it (Oliver, 27 Dec 2026: "the plus and minus with the
 * consensus. That's really important"). The same plate on the hotel page, in Explore and on Home.
 */
/** `onWhy`: a tap on the score opens what it is made of, and the plate says so (Oliver, 1 Jan 2027: "make it more prominent") */
export function ScorePlate({ onWhy, ...rest }: PlateProps & { onWhy?: () => void }) {
  if (!onWhy) return <Plate {...rest} />;
  return (
    <PressableBounce scaleTo={0.94} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Why {0}%?', { 0: rest.value })} onPress={() => { lightImpact(); onWhy(); }}>
      <Plate {...rest} why />
    </PressableBounce>
  );
}

type PlateProps = { value: number; size?: number; hotel?: Hotel; /** for our logo alone, without the line of guests against critics */ logoFor?: Hotel };

function Plate({ value, size = 34, hotel, logoFor, why }: PlateProps & { why?: boolean }) {
  const g = hotel ? gapInfo(hotel) : null;
  const c = g ? TONE[g.tone] : null;
  const small = Math.max(12, Math.round(size * 0.37));
  return (
    <View style={{ backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: size * 0.42, overflow: 'hidden', alignItems: 'stretch' }} accessible accessibilityLabel={[`StayOdds ${value}%`, g?.text].filter(Boolean).join(', ')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.2, paddingHorizontal: size * 0.36, paddingVertical: size * 0.1 }}>
        <ScoreLogo tier={logoTier(value, hotel ?? logoFor)} size={Math.round(size * 0.82)} specialOnly />
        <Text style={{ fontSize: size, lineHeight: size * 1.18, fontWeight: HEAVY, letterSpacing: -size * 0.035, color: '#E8501A', textAlign: 'center' }} maxFontSizeMultiplier={1.15}>{value}%</Text>
      </View>
      {g && c ? (
        <View style={{ backgroundColor: g.tone === 'eq' ? '#F1EAE0' : c.bg, paddingHorizontal: 9, paddingTop: 3, paddingBottom: 5, alignItems: 'center' }}>
          <Text style={{ fontSize: small, lineHeight: small * 1.3, fontWeight: HEAVY, color: c.fg }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{c.mark} {shortGap(g)}</Text>
          {size >= 30 ? <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: '700', color: c.fg }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{g.tone === 'eq' ? (g.vs === 'our stay' ? t('with our stay') : t('with critics')) : g.vs === 'our stay' ? t('vs our stay') : t('vs critics')}</Text> : null}
        </View>
      ) : null}
      {why ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 10, paddingTop: g ? 5 : 0, paddingBottom: 7 }}>
          <Text style={{ fontSize: 15, lineHeight: 19, fontWeight: '800', color: '#C2410C' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t('Why?')}</Text>
          <Ionicons name="chevron-forward" size={14} color="#C2410C" />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Under the % on small photo cards (Oliver 5 Dec): how many reviews make the score, then a tiny coloured
 * +/− mark for the StayOdds Gap (guests vs our stay or critics) when there is one. "0" when they match exactly.
 */
export function ScoreMeta({ hotel }: { hotel: Hotel }) {
  const n = Number(hotel.verifiedGuest?.licensed?.reviewCount || 0);
  const g = gapInfo(hotel);
  if (!n && !g) return null;
  const c = g ? TONE[g.tone] : null;
  const d = g ? Math.round(g.guestsMinus) : 0;
  const mark = d === 0 ? '0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
  return (
    <View style={st.meta} accessibilityLabel={[n ? `${fmtNum(n)} ${t('reviews')}` : '', g ? g.text : ''].filter(Boolean).join(', ')}>
      {n ? (
        <View style={st.metaPill}>
          <Text style={st.metaTxt} numberOfLines={1}>{fmtNum(n)} {t('reviews')}</Text>
        </View>
      ) : null}
      {g && c ? (
        <View style={[st.metaPill, { backgroundColor: c.bg }]}>
          <Text style={[st.metaTxt, { color: c.fg }]} numberOfLines={1}>{mark}</Text>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  chip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, marginTop: 5 },
  txt: { fontSize: 12, fontWeight: '800' },
  panel: { backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, minWidth: 132 },
  kicker: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.1 },
  big: { fontSize: 26, fontWeight: HEAVY, lineHeight: 30 },
  both: { fontSize: 12, color: '#3D372F', fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  metaPill: { backgroundColor: 'rgba(20,18,16,0.74)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  metaTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
