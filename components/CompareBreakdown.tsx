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

const OURS = [['rooms', 'Rooms'], ['grounds', 'Grounds'], ['food', 'Dining'], ['service', 'Service'], ['value', 'Value']] as const;
/** our own score for a hotel, or nothing: a 0 in the data means we have not stayed */
const own = (h: Hotel, key: (typeof OURS)[number][0]) => h.scores?.[key] || null;

/** the names, then one line a score; two hotels meet in the middle, three stand side by side */
function Rows({ hotels, rows, sc }: { hotels: Hotel[]; rows: Row[]; sc: Tones }) {
  const two = hotels.length === 2;
  const right = (i: number) => two && i === 1;
  return (
    <>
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
                      <Text style={{ fontSize: x.v ? 16 : 14.5, fontWeight: x.v ? '800' : '600', color: !x.v ? sc.sub : win || x.text.endsWith('%') ? sc.deep : sc.ink, fontVariant: ['tabular-nums'] }}>{x.text}</Text>
                    </View>
                    {/* nothing to measure: no empty line (Oliver, 26 Dec 2026) */}
                    {x.v ? (
                      <View style={{ height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: sc.pill }}>
                        <View style={{ height: 7, borderRadius: 4, width: `${Math.max(6, Math.min(100, (x.v / r.max) * 100))}%`, backgroundColor: win ? sc.orange : sc.quiet, alignSelf: two && i === 0 ? 'flex-end' : 'flex-start' }} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </>
  );
}

export function CompareBreakdown({ hotels, sc, hint, style }: { hotels: Hotel[]; sc: Tones; hint?: string; style?: StyleProp<ViewStyle> }) {
  const rows = useMemo(() => {
    const odds = hotels.map((h) => computeStayOdds(h));
    const row = (label: string, max: number, of: (i: number) => number | null | undefined, text: (v: number, i: number) => string): Row => ({
      label,
      max,
      cells: hotels.map((_, i) => {
        const v = of(i) || null;
        return { v, text: v != null ? text(v, i) : t('None') };
      }),
    });
    return [
      row(t('StayOdds Score'), 100, (i) => odds[i].greatStayOdds, (v) => `${v}%`),
      row(t('Verified Guests'), 100, (i) => (odds[i].verifiedGuest ? (odds[i].verifiedGuest!.rating / odds[i].verifiedGuest!.scale) * 100 : null), (_, i) => `${odds[i].verifiedGuest!.rating.toFixed(1)}/${odds[i].verifiedGuest!.scale}`),
      row(t('Editorial Critics'), 100, (i) => odds[i].critic100, (v) => `${v}%`),
      row(t('Official Awards'), Math.max(3, ...odds.map((o) => o.officialAwards.length)), (i) => odds[i].officialAwards.length, (v) => `${v}`),
    ].filter((r) => r.cells.some((x) => x.v != null));
  }, [hotels]);
  // our own scores only for the hotels we have stayed in: side by side for two or more, on their own for one, and
  // not at all for none (Oliver, 26 Dec 2026: "if I haven't stayed at the comparison hotel, there's no point in showing it")
  const stayed = useMemo(() => hotels.filter((h) => OURS.some(([k]) => own(h, k) != null)), [hotels]);
  const ours = useMemo(
    () => OURS.filter(([k]) => stayed.some((h) => own(h, k) != null)).map(([k, label]): Row => ({
      label: t(label),
      max: 5,
      cells: stayed.map((h) => {
        const v = own(h, k);
        return { v, text: v != null ? `${formatPersonalScore(v)}/5` : t('None') };
      }),
    })),
    [stayed],
  );
  const months = hotels.map((h) => getBestMonths(h)?.shortLabel || t('Year-round'));
  const two = hotels.length === 2;
  return (
    <View style={[st.card, { backgroundColor: sc.bg, borderColor: sc.border }, style]}>
      <Text style={{ fontSize: 19, fontWeight: '700', letterSpacing: -0.3, color: sc.ink }} accessibilityRole="header">{t('Category Breakdown')}</Text>
      {hint ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: sc.muted, marginTop: 2 }}>{hint}</Text> : null}
      <Rows hotels={hotels} rows={rows} sc={sc} />
      <View style={[st.row, { borderTopColor: sc.border, paddingBottom: 0 }]}>
        <Text style={{ fontSize: 13.5, fontWeight: '600', color: sc.sub, textAlign: two ? 'center' : 'left' }}>{t('Best Months')}</Text>
        <View style={st.cells}>
          {months.map((m, i) => (
            <Text key={hotels[i].id} style={{ flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontWeight: '700', color: sc.ink, textAlign: two && i === 1 ? 'right' : 'left' }}>{m}</Text>
          ))}
        </View>
      </View>
      {stayed.length ? (
        <View style={{ marginTop: 18 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: sc.ink }} accessibilityRole="header">{t('Our stay')}</Text>
          {stayed.length > 1 ? (
            <Rows hotels={stayed} rows={ours} sc={sc} />
          ) : (
            <>
              <Text style={{ fontSize: 14.5, lineHeight: 19, fontWeight: '600', color: sc.sub, marginTop: 2 }}>{shortHotel(stayed[0].name)}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {ours.map((r) => (
                  <View key={r.label} accessible style={{ flexGrow: 1, flexBasis: '30%', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: sc.pill }}>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: sc.ink, fontVariant: ['tabular-nums'] }}>{r.cells[0].text}</Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: sc.sub }}>{r.label}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18 },
  row: { borderTopWidth: 1, paddingTop: 9, paddingBottom: 10, gap: 4 },
  cells: { flexDirection: 'row', gap: 10 },
});
