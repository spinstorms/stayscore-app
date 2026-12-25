import { Ionicons } from '../lib/SystemIcon';
import { AwardLink } from './AwardLink';
import { awardShortLabel } from '../lib/awards';
import { ComparePriceYear } from './ComparePriceYear';
import { Image } from './SafeImage';
import React, { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact, verdictFanfare } from '../lib/haptics';
import { getBestMonths } from '../lib/insights';
import { formatPersonalScore } from '../lib/layout';
import { buildStayOddsPick } from '../lib/pick';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { dkTone } from '../lib/appearance';
import { t } from '../lib/i18n';

interface SplitComparePaneProps {
  hotelA: Hotel;
  hotelB: Hotel;
  onSwap: () => void;
  onOpenFullCompare: () => void;
  onExitCompare: () => void;
  onSelectSingle: (hotel: Hotel) => void;
}

interface CompareRow {
  label: string;
  valA: number | null;
  valB: number | null;
  textA: string;
  textB: string;
  max: number;
}

/**
 * 1-Tap Split Compare pane styled in StayOdds' signature ShareCardV2 design:
 * warm apricot card (#FFEFE4), oversized orange winner score (#E8501A) vs quiet taupe (#B4A596),
 * pure-white fact pills, and uncluttered rounded photography.
 */
export function SplitComparePane({
  hotelA,
  hotelB,
  onSwap,
  onOpenFullCompare,
  onExitCompare,
  onSelectSingle,
}: SplitComparePaneProps) {
  const { colors, isDark } = useThemeColors();
  const oddsA = useMemo(() => computeStayOdds(hotelA), [hotelA]);
  const oddsB = useMemo(() => computeStayOdds(hotelB), [hotelB]);
  const pick = useMemo(
    () =>
      buildStayOddsPick([
        { hotel: hotelA, odds: oddsA },
        { hotel: hotelB, odds: oddsB },
      ]),
    [hotelA, hotelB, oddsA, oddsB]
  );

  const sc = {
    bg: isDark ? dkTone('#1F1B18') : '#FFFFFF',
    border: isDark ? dkTone('#342B24') : '#E6D6C5',
    pill: isDark ? dkTone('#2B2521') : '#F6EFE6',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    muted: isDark ? '#948B80' : '#6B6257',
    orange: '#E8501A',
    deep: isDark ? '#FF7A47' : '#C2410C',
    quiet: isDark ? dkTone('#635A52') : '#B4A596',
  };

  const scoreA = oddsA.greatStayOdds ?? -1;
  const scoreB = oddsB.greatStayOdds ?? -1;
  const winnerId =
    scoreA >= 0 && scoreB >= 0 && scoreA !== scoreB
      ? scoreA > scoreB
        ? hotelA.id
        : hotelB.id
      : null;

  useEffect(() => {
    if (winnerId) {
      verdictFanfare();
    }
  }, [winnerId, hotelA.id, hotelB.id]);

  const priceHotels = useMemo(() => [hotelA, hotelB], [hotelA, hotelB]);
  const bestA = getBestMonths(hotelA);
  const bestB = getBestMonths(hotelB);

  const rows: CompareRow[] = useMemo(() => {
    const list: CompareRow[] = [
      {
        label: 'StayOdds Score',
        valA: oddsA.greatStayOdds,
        valB: oddsB.greatStayOdds,
        textA: oddsA.greatStayOdds != null ? `${oddsA.greatStayOdds}%` : '—',
        textB: oddsB.greatStayOdds != null ? `${oddsB.greatStayOdds}%` : '—',
        max: 100,
      },
      {
        label: 'Verified Guests',
        valA: oddsA.verifiedGuest ? (oddsA.verifiedGuest.rating / oddsA.verifiedGuest.scale) * 100 : null,
        valB: oddsB.verifiedGuest ? (oddsB.verifiedGuest.rating / oddsB.verifiedGuest.scale) * 100 : null,
        textA: oddsA.verifiedGuest
          ? `${oddsA.verifiedGuest.rating.toFixed(1)}/${oddsA.verifiedGuest.scale}`
          : '—',
        textB: oddsB.verifiedGuest
          ? `${oddsB.verifiedGuest.rating.toFixed(1)}/${oddsB.verifiedGuest.scale}`
          : '—',
        max: 100,
      },
      {
        label: 'Editorial Critics',
        valA: oddsA.critic100 ?? null,
        valB: oddsB.critic100 ?? null,
        textA: oddsA.critic100 != null ? `${oddsA.critic100}%` : '—',
        textB: oddsB.critic100 != null ? `${oddsB.critic100}%` : '—',
        max: 100,
      },
      {
        label: 'Official Awards',
        valA: oddsA.officialAwards.length,
        valB: oddsB.officialAwards.length,
        textA: `${oddsA.officialAwards.length}`,
        textB: `${oddsB.officialAwards.length}`,
        max: Math.max(3, oddsA.officialAwards.length, oddsB.officialAwards.length),
      },
    ];

    if (hotelA.scores || hotelB.scores) {
      const catDefs: { key: keyof NonNullable<Hotel['scores']>; label: string }[] = [
        { key: 'rooms', label: 'My Stay · Rooms' },
        { key: 'grounds', label: 'My Stay · Grounds' },
        { key: 'food', label: 'My Stay · Dining' },
        { key: 'service', label: 'My Stay · Service' },
        { key: 'value', label: 'My Stay · Value' },
      ];
      for (const c of catDefs) {
        const a = hotelA.scores?.[c.key] ?? null;
        const b = hotelB.scores?.[c.key] ?? null;
        if (a != null || b != null) {
          list.push({
            label: c.label,
            valA: a,
            valB: b,
            textA: a != null ? `${formatPersonalScore(a)}/5` : '—',
            textB: b != null ? `${formatPersonalScore(b)}/5` : '—',
            max: 5,
          });
        }
      }
    }

    return list;
  }, [hotelA, hotelB, oddsA, oddsB]);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.sand }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ShareCardV2 Warm Apricot Container */}
      <View style={[styles.shareCardShell, { backgroundColor: sc.bg, borderColor: sc.border }]}>
        {/* Top Action Header */}
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: sc.deep }]}>HEAD TO HEAD</Text>
            <Text style={[styles.heading, { color: sc.ink }]} numberOfLines={1}>
              {pick ? pick.title : 'Side-by-Side'}
            </Text>
          </View>
          <View style={styles.topActions}>
            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                onSwap();
              }}
              style={[styles.actionPill, { backgroundColor: sc.pill }]}
            >
              <Ionicons name="swap-horizontal" size={14} color={sc.ink} />
              <Text style={[styles.actionPillText, { color: sc.ink }]}>Swap</Text>
            </Pressable>
            <Pressable accessibilityRole="button"
              onPress={() => {
                lightImpact();
                onOpenFullCompare();
              }}
              style={[styles.actionPill, { backgroundColor: sc.orange }]}
            >
              <Ionicons name="expand-outline" size={13} color="#FFFFFF" />
              <Text style={[styles.actionPillText, { color: '#FFFFFF' }]}>Full</Text>
            </Pressable>
            <Pressable hitSlop={8} accessibilityRole="button"
              onPress={() => {
                lightImpact();
                onExitCompare();
              }}
              style={[styles.closeBtn, { backgroundColor: sc.pill }]}
              accessibilityLabel={t('Exit split compare')}
            >
              <Ionicons name="close" size={16} color={sc.ink} />
            </Pressable>
          </View>
        </View>

        {/* ShareCardV2 Side-by-Side Columns */}
        <View style={styles.dualCards}>
          {(
            [
              { h: hotelA, o: oddsA },
              { h: hotelB, o: oddsB },
            ] as const
          ).map(({ h, o }) => {
            const isWin = winnerId === h.id;
            const isQuiet = Boolean(winnerId && !isWin);
            return (
              <Pressable accessibilityRole="button"
                key={h.id}
                onPress={() => {
                  lightImpact();
                  onSelectSingle(h);
                }}
                style={styles.col}
              >
                <View style={styles.photoWrap}>
                  <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" />
                  {isWin ? (
                    <Animated.View
                      entering={FadeInDown.springify().damping(16).stiffness(180)}
                      style={[styles.winBadge, { backgroundColor: sc.orange }]}
                    >
                      <Text style={styles.winBadgeText}>Higher StayOdds</Text>
                    </Animated.View>
                  ) : null}
                </View>

                <Text
                  style={[
                    styles.giantScore,
                    { color: isQuiet ? sc.quiet : sc.orange },
                  ]}
                >
                  {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                </Text>
                <Text style={[styles.colName, { color: sc.ink }]} numberOfLines={2}>
                  {h.name}
                </Text>
                <Text style={[styles.colLoc, { color: sc.sub }]} numberOfLines={1}>
                  {[h.location, h.country].filter(Boolean).join(", ")}
                </Text>

                <View style={styles.pillStack}>
                  {o.verifiedGuest ? (
                    <View style={[styles.factPill, { backgroundColor: sc.pill }]}>
                      <Text style={[styles.factPillText, { color: sc.ink }]} numberOfLines={1}>
                        <Text style={{ color: sc.deep, fontWeight: '800' }}>
                          {o.verifiedGuest.rating.toFixed(1)}/{o.verifiedGuest.scale}
                        </Text>{' '}
                        Guests
                      </Text>
                    </View>
                  ) : null}
                  {o.officialAwards[0]?.label ? (
                    <AwardLink award={o.officialAwards[0]} style={[styles.factPill, { backgroundColor: sc.pill }]}>
                      <Text style={[styles.factPillText, { color: sc.deep, fontWeight: '700' }]} numberOfLines={1}>
                        {awardShortLabel(o.officialAwards[0])}
                      </Text>
                    </AwardLink>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* White Verdict Box (ShareCardV2 Signature) */}
        {pick?.why?.[0] ? (
          <View style={[styles.verdictBox, { backgroundColor: sc.pill }]}>
            <Text style={[styles.verdictText, { color: sc.ink }]}>{pick.why[0]}</Text>
          </View>
        ) : null}
      </View>

      <ComparePriceYear hotels={priceHotels} sc={sc} isDark={isDark} style={{ marginBottom: 14 }} />

      {/* Clean White Category Matrix */}
      <View style={[styles.matrixCard, { backgroundColor: sc.pill, borderColor: sc.border }]}>
        <Text style={[styles.sectionTitle, { color: sc.ink }]}>Category Breakdown</Text>
        <Text style={[styles.sectionSub, { color: sc.muted }]}>
          Tap another hotel in the list on the left to swap Hotel B instantly.
        </Text>

        {rows.map((r) => {
          const aWins = r.valA != null && r.valB != null && r.valA > r.valB;
          const bWins = r.valA != null && r.valB != null && r.valB > r.valA;
          const pctA = r.valA != null ? Math.max(6, Math.min(100, Math.round((r.valA / r.max) * 100))) : 0;
          const pctB = r.valB != null ? Math.max(6, Math.min(100, Math.round((r.valB / r.max) * 100))) : 0;

          return (
            <View key={r.label} style={[styles.rowBlock, { borderTopColor: colors.borderSoft }]}>
              <View style={styles.rowHeader}>
                <Text style={[styles.rowVal, { color: aWins ? sc.orange : sc.ink }]}>
                  {aWins ? '★ ' : ''}
                  {r.textA}
                </Text>
                <Text style={[styles.rowLabel, { color: sc.muted }]}>{r.label}</Text>
                <Text style={[styles.rowVal, { color: bWins ? sc.orange : sc.ink, textAlign: 'right' }]}>
                  {r.textB}
                  {bWins ? ' ★' : ''}
                </Text>
              </View>
              <View style={styles.dualBarWrap}>
                <View style={[styles.barTrackLeft, { backgroundColor: colors.borderSoft }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${pctA}%`,
                        backgroundColor: aWins ? sc.orange : sc.quiet,
                        alignSelf: 'flex-end',
                      },
                    ]}
                  />
                </View>
                <View style={[styles.barTrackRight, { backgroundColor: colors.borderSoft }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${pctB}%`,
                        backgroundColor: bWins ? sc.orange : sc.quiet,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          );
        })}

        <View style={[styles.rowBlock, { borderTopColor: colors.borderSoft }]}>
          <View style={styles.rowHeader}>
            <Text style={[styles.rowMeta, { color: sc.ink, flex: 1 }]} numberOfLines={1}>
              {bestA?.shortLabel || 'Year-round'}
            </Text>
            <Text style={[styles.rowLabel, { color: sc.muted }]}>Best Months</Text>
            <Text style={[styles.rowMeta, { color: sc.ink, flex: 1, textAlign: 'right' }]} numberOfLines={1}>
              {bestB?.shortLabel || 'Year-round'}
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12, paddingBottom: 40 },
  shareCardShell: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  heading: { fontSize: 18, fontWeight: '800', marginTop: 2, letterSpacing: -0.3 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  actionPillText: { fontSize: 11.5, fontWeight: '700' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dualCards: { flexDirection: 'row', gap: 12 },
  col: { flex: 1, gap: 5 },
  photoWrap: {
    height: 132,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#F6C9AD',
    position: 'relative',
  },
  photo: { width: '100%', height: '100%' },
  winBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  winBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  giantScore: {
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1.8,
    lineHeight: 44,
    marginTop: 4,
  },
  colName: { fontSize: 14.5, fontWeight: '800', lineHeight: 18 },
  colLoc: { fontSize: 11.5 },
  pillStack: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 3 },
  factPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  factPillText: { fontSize: 11, fontWeight: '600' },
  verdictBox: {
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  verdictText: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  matrixCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 15,
    gap: 4,
  },
  sectionTitle: { fontSize: 15.5, fontWeight: '800' },
  sectionSub: { fontSize: 12, marginBottom: 8 },
  rowBlock: {
    borderTopWidth: 1,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 6,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowLabel: { fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  rowVal: { fontSize: 13.5, fontWeight: '800', minWidth: 58 },
  rowMeta: { fontSize: 12, fontWeight: '600' },
  dualBarWrap: { flexDirection: 'row', gap: 6, height: 7 },
  barTrackLeft: { flex: 1, borderRadius: 4, overflow: 'hidden', justifyContent: 'center' },
  barTrackRight: { flex: 1, borderRadius: 4, overflow: 'hidden', justifyContent: 'center' },
  barFill: { height: '100%', borderRadius: 4 },
});
