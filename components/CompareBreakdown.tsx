/**
 * Score by score, hotel against hotel: StayOdds, guests, critics, awards, our own stays and the best months. One piece for
 * both the quick compare in Explore and the full Head-to-Head page, so neither can lose it (Oliver, 26 Dec 2026: "that's a
 * really good way of comparing the two. Why is that missing from the other page?"). Two or three hotels.
 */
import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { formatPersonalScore } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { Ionicons } from '../lib/SystemIcon';
import { shortHotel } from './CompareMapSheet';

interface Tones { bg: string; border: string; pill: string; ink: string; sub: string; muted: string; orange: string; deep: string; quiet: string }
interface Row { label: string; max: number; cells: { v: number | null; text: string }[] }

export function CompareBreakdown({ hotels, sc, hint, style }: { hotels: Hotel[]; sc: Tones; hint?: string; style?: StyleProp<ViewStyle> }) {
  const rows = useMemo(() => {
    const odds = hotels.map((h) => computeStayOdds(h));
    const row = (label: string, max: number, of: (i: number) => number | null | undefined, text: (v: number, i: number) => string): Row => ({
      label,
      max,
      cells: hotels.map((_, i) => {
        const v = of(i);
        return { v: v ?? null, text: v != null ? text(v, i) : '–' };
      }),
    });
    const list: Row[] = [
      row(t('StayOdds Score'), 100, (i) => odds[i].greatStayOdds, (v) => `${v}%`),
      row(t('Verified Guests'), 100, (i) => (odds[i].verifiedGuest ? (odds[i].verifiedGuest!.rating / odds[i].verifiedGuest!.scale) * 100 : null), (_, i) => `${odds[i].verifiedGuest!.rating.toFixed(1)}/${odds[i].verifiedGuest!.scale}`),
      row(t('Editorial Critics'), 100, (i) => odds[i].critic100, (v) => `${v}%`),
      row(t('Official Awards'), Math.max(3, ...odds.map((o) => o.officialAwards.length)), (i) => odds[i].officialAwards.length, (v) => `${v}`),
    ];
    const ours = [['rooms', 'Rooms'], ['grounds', 'Grounds'], ['food', 'Dining'], ['service', 'Service'], ['value', 'Value']] as const;
    for (const [key, label] of ours) {
      if (hotels.some((h) => h.scores?.[key] != null)) list.push(row(`${t('Our stay')}: ${t(label)}`, 5, (i) => hotels[i].scores?.[key], (v) => `${formatPersonalScore(v)}/5`));
    }
    return list;
  }, [hotels]);
  const months = hotels.map((h) => getBestMonths(h)?.shortLabel || t('Year-round'));
  const two = hotels.length === 2;
  // two hotels meet in the middle, so the second one reads from the right; three stand side by side
  const right = (i: number) => two && i === 1;
  return (
    <View style={[st.card, { backgroundColor: sc.bg, borderColor: sc.border }, style]}>
      <Text style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, color: sc.ink }} accessibilityRole="header">{t('Category Breakdown')}</Text>
      {hint ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: sc.muted, marginTop: 2 }}>{hint}</Text> : null}
      <View style={[st.cells, { marginTop: 10, marginBottom: 6 }]}>
        {hotels.map((h, i) => (
          <Text key={h.id} style={{ flex: 1, minWidth: 0, fontSize: 14.5, lineHeight: 19, fontWeight: '800', color: sc.ink, textAlign: right(i) ? 'right' : 'left' }}>{shortHotel(h.name)}</Text>
        ))}
      </View>
      {rows.map((r) => {
        const known = r.cells.filter((x) => x.v != null).map((x) => x.v!);
        const top = known.length >= 2 ? Math.max(...known) : null;
        const alone = top != null && known.filter((v) => v === top).length === 1;
        return (
          <View key={r.label} style={[st.row, { borderTopColor: sc.border }]} accessible accessibilityLabel={`${r.label}. ${hotels.map((h, i) => `${shortHotel(h.name)}: ${r.cells[i].text}`).join('. ')}`}>
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: sc.sub, textAlign: two ? 'center' : 'left' }}>{r.label}</Text>
            <View style={st.cells}>
              {r.cells.map((x, i) => {
                const win = alone && x.v === top;
                return (
                  <View key={hotels[i].id} style={{ flex: 1, minWidth: 0, gap: 5 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: right(i) ? 'flex-end' : 'flex-start' }}>
                      {win ? <Ionicons name="star" size={13} color={sc.orange} /> : null}
                      <Text style={{ fontSize: 16, fontWeight: '800', color: win ? sc.deep : sc.ink, fontVariant: ['tabular-nums'] }}>{x.text}</Text>
                    </View>
                    <View style={{ height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: sc.pill }}>
                      {x.v != null ? (
                        <View style={{ height: 7, borderRadius: 4, width: `${Math.max(x.v > 0 ? 6 : 0, Math.min(100, (x.v / r.max) * 100))}%`, backgroundColor: win ? sc.orange : sc.quiet, alignSelf: two && i === 0 ? 'flex-end' : 'flex-start' }} />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
      <View style={[st.row, { borderTopColor: sc.border, paddingBottom: 0 }]}>
        <Text style={{ fontSize: 13.5, fontWeight: '600', color: sc.sub, textAlign: two ? 'center' : 'left' }}>{t('Best Months')}</Text>
        <View style={st.cells}>
          {months.map((m, i) => (
            <Text key={hotels[i].id} style={{ flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontWeight: '700', color: sc.ink, textAlign: right(i) ? 'right' : 'left' }}>{m}</Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18 },
  row: { borderTopWidth: 1, paddingTop: 9, paddingBottom: 10, gap: 4 },
  cells: { flexDirection: 'row', gap: 10 },
});
