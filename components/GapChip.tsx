import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { computeStayOdds } from '../lib/scoring';
import { t } from '../lib/i18n';
import { fmtNum } from '../lib/format';
import type { Hotel } from '../lib/types';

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
      <Text style={[st.txt, { color: c.fg }, small && { fontSize: 10.5 }]} numberOfLines={wrap ? 2 : 1}>
        {c.mark} {g.text}
      </Text>
    </View>
  );
}

/** Corner panel for the hotel page photo: who is compared, the difference in words, and both scores. */
export function GapPanel({ hotel, compact }: { hotel: Hotel; compact?: boolean }) {
  const g = gapInfo(hotel);
  if (!g) return null;
  const c = TONE[g.tone];
  const kicker = g.vs === 'our stay' ? t('GUESTS VS OUR STAY') : t('GUESTS VS CRITICS');
  const big =
    g.tone === 'eq' ? t('Guests agree') : g.guestsMinus > 0 ? `${t('Guests')} +${g.guestsMinus}` : `${t('Guests')} −${Math.abs(g.guestsMinus)}`;
  return (
    <View style={[st.panel, compact && { paddingVertical: 6, minWidth: 0 }]} accessibilityLabel={`${kicker}: ${g.text}`}>
      <Text style={[st.kicker, { color: c.fg }]}>{kicker}</Text>
      <Text style={[st.big, { color: c.fg }, compact && { fontSize: 20, lineHeight: 24 }]}>{big}</Text>
      <Text style={st.both}>
        {g.vs === 'our stay' ? t('Our stay') : t('Critics')} {g.other100} · {t('Guests')} {g.guests100}
      </Text>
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
  big: { fontSize: 26, fontWeight: '900', lineHeight: 30 },
  both: { fontSize: 12, color: '#3D372F', fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  metaPill: { backgroundColor: 'rgba(20,18,16,0.74)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  metaTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
