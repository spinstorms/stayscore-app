import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { getBestMonths } from '../lib/insights';
import { formatPersonalScore } from '../lib/layout';
import { buildStayOddsPick } from '../lib/pick';
import { computeStayOdds, getTonePalette } from '../lib/scoring';
import { Fonts, useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';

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
 * 1-Tap Split Compare pane rendered on the right half of iPad / unfolded foldable Explore views.
 * Lets users compare two properties side-by-side across StayOdds categories without leaving Explore.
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

  const palA = getTonePalette(oddsA.statusTone);
  const palB = getTonePalette(oddsB.statusTone);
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
      {/* Top Action Header */}
      <View style={[styles.topBar, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: colors.accent }]}>1-TAP SPLIT COMPARE</Text>
          <Text style={[styles.heading, { color: colors.inkPrimary }]} numberOfLines={1}>
            Side-by-Side Breakdown
          </Text>
        </View>
        <View style={styles.topActions}>
          <Pressable
            onPress={() => {
              lightImpact();
              onSwap();
            }}
            style={[styles.actionPill, { backgroundColor: colors.bgCanvas, borderColor: colors.border }]}
          >
            <Ionicons name="swap-horizontal" size={14} color={colors.inkPrimary} />
            <Text style={[styles.actionPillText, { color: colors.inkPrimary }]}>Swap</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              lightImpact();
              onOpenFullCompare();
            }}
            style={[styles.actionPill, { backgroundColor: colors.accent, borderColor: colors.accent }]}
          >
            <Ionicons name="expand-outline" size={13} color="#FFFFFF" />
            <Text style={[styles.actionPillText, { color: '#FFFFFF' }]}>Full Compare</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              lightImpact();
              onExitCompare();
            }}
            style={[styles.closeBtn, { backgroundColor: colors.bgCanvas, borderColor: colors.border }]}
            accessibilityLabel="Exit split compare"
          >
            <Ionicons name="close" size={16} color={colors.inkPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Pick / Verdict Banner */}
      {pick ? (
        <View
          style={[
            styles.pickBanner,
            {
              backgroundColor: isDark ? '#182C2B' : '#F0FDFA',
              borderColor: isDark ? '#1F4B47' : '#99F6E4',
            },
          ]}
        >
          <View style={[styles.pickIcon, { backgroundColor: colors.accent }]}>
            <Ionicons name="sparkles" size={14} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.pickHeadline, { color: colors.inkPrimary }]}>
              {pick.title}
            </Text>
            {pick.why?.[0] ? (
              <Text style={[styles.pickSub, { color: colors.inkSecondary }]}>
                {pick.why[0]}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Dual Hotel Cards */}
      <View style={styles.dualCards}>
        {(
          [
            { h: hotelA, o: oddsA, pal: palA, tag: 'HOTEL A', tagBg: colors.uncharted },
            { h: hotelB, o: oddsB, pal: palB, tag: 'HOTEL B', tagBg: colors.accent },
          ] as const
        ).map(({ h, o, pal, tag, tagBg }) => (
          <Pressable
            key={h.id}
            onPress={() => {
              lightImpact();
              onSelectSingle(h);
            }}
            style={[styles.miniCard, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}
          >
            <View style={styles.miniImgWrap}>
              <Image source={{ uri: h.thumbnail }} style={styles.miniImg} resizeMode="cover" />
              <View style={[styles.miniTag, { backgroundColor: tagBg }]}>
                <Text style={styles.miniTagText}>{tag}</Text>
              </View>
              <View style={[styles.miniRing, { borderColor: pal.ring }]}>
                <Text style={[styles.miniRingNum, { color: pal.color }]}>
                  {o.greatStayOdds != null ? `${o.greatStayOdds}%` : '—'}
                </Text>
              </View>
            </View>
            <View style={styles.miniBody}>
              <Text style={[styles.miniName, { color: colors.inkPrimary }]} numberOfLines={2}>
                {h.name}
              </Text>
              <Text style={[styles.miniLoc, { color: colors.inkSecondary }]} numberOfLines={1}>
                {h.location}, {h.country}
              </Text>
              <Text style={[styles.miniTier, { color: o.firstHand ? colors.uncharted : colors.accent }]} numberOfLines={1}>
                {o.tierLabel}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      {/* Category Comparison Matrix */}
      <View style={[styles.matrixCard, { backgroundColor: colors.bgWhite, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.inkPrimary }]}>Category Comparison</Text>
        <Text style={[styles.sectionSub, { color: colors.inkSecondary }]}>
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
                <Text style={[styles.rowVal, { color: aWins ? colors.uncharted : colors.inkPrimary }]}>
                  {aWins ? '★ ' : ''}
                  {r.textA}
                </Text>
                <Text style={[styles.rowLabel, { color: colors.inkMuted }]}>{r.label}</Text>
                <Text style={[styles.rowVal, { color: bWins ? colors.accent : colors.inkPrimary }]}>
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
                        backgroundColor: aWins ? colors.uncharted : colors.inkMuted,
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
                        backgroundColor: bWins ? colors.accent : colors.inkMuted,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          );
        })}

        {/* Best Months Comparison */}
        <View style={[styles.rowBlock, { borderTopColor: colors.borderSoft }]}>
          <View style={styles.rowHeader}>
            <Text style={[styles.rowMeta, { color: colors.inkPrimary, flex: 1 }]} numberOfLines={1}>
              {bestA?.shortLabel || 'Year-round'}
            </Text>
            <Text style={[styles.rowLabel, { color: colors.inkMuted }]}>Best Months</Text>
            <Text
              style={[styles.rowMeta, { color: colors.inkPrimary, flex: 1, textAlign: 'right' }]}
              numberOfLines={1}
            >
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  kicker: { fontSize: 10, fontFamily: Fonts.sansExtra, fontWeight: '800', letterSpacing: 1 },
  heading: { fontSize: 17, fontFamily: Fonts.serifBold, fontWeight: '700', marginTop: 1 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionPillText: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  pickIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pickHeadline: { fontSize: 13.5, fontFamily: Fonts.sansBold, fontWeight: '700' },
  pickSub: { fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 },
  dualCards: { flexDirection: 'row', gap: 10 },
  miniCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  miniImgWrap: { height: 116, position: 'relative' },
  miniImg: { width: '100%', height: '100%' },
  miniTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  miniTagText: { color: '#FFFFFF', fontSize: 9.5, fontFamily: Fonts.sansExtra, fontWeight: '800' },
  miniRing: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRingNum: { fontSize: 12.5, fontFamily: Fonts.sansExtra, fontWeight: '800' },
  miniBody: { padding: 10, gap: 2 },
  miniName: { fontSize: 14, fontFamily: Fonts.serifBold, fontWeight: '700', lineHeight: 18 },
  miniLoc: { fontSize: 11, fontFamily: Fonts.sans },
  miniTier: { fontSize: 10.5, fontFamily: Fonts.sansBold, fontWeight: '700', marginTop: 2 },
  matrixCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  sectionTitle: { fontSize: 16, fontFamily: Fonts.serifBold, fontWeight: '700' },
  sectionSub: { fontSize: 12, fontFamily: Fonts.sans, marginBottom: 8 },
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
  rowLabel: { fontSize: 11.5, fontFamily: Fonts.sansBold, fontWeight: '700', textAlign: 'center' },
  rowVal: { fontSize: 13.5, fontFamily: Fonts.sansExtra, fontWeight: '800', minWidth: 58 },
  rowMeta: { fontSize: 12, fontFamily: Fonts.sansSemi, fontWeight: '600' },
  dualBarWrap: { flexDirection: 'row', gap: 6, height: 7 },
  barTrackLeft: { flex: 1, borderRadius: 4, overflow: 'hidden', justifyContent: 'center' },
  barTrackRight: { flex: 1, borderRadius: 4, overflow: 'hidden', justifyContent: 'center' },
  barFill: { height: '100%', borderRadius: 4 },
});
