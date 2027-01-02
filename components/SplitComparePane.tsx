import { Ionicons } from '../lib/SystemIcon';
import { AwardLink } from './AwardLink';
import { awardShortLabel } from '../lib/awards';
import { CompareBreakdown } from './CompareBreakdown';
import { CompareWorth } from './CompareWorth';
import { ComparePriceYear } from './ComparePriceYear';
import { CompareWeatherYear } from './CompareWeatherYear';
import { Image } from './SafeImage';
import React, { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../lib/TText';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact, verdictFanfare } from '../lib/haptics';
import { buildStayOddsPick } from '../lib/pick';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { dkTone } from '../lib/appearance';
import { t } from '../lib/i18n';
import { AwardMark } from './AwardMark';

interface SplitComparePaneProps {
  hotelA: Hotel;
  hotelB: Hotel;
  onSwap: () => void;
  onOpenFullCompare: () => void;
  onExitCompare: () => void;
}

/**
 * 1-Tap Split Compare pane styled in StayOdds' signature ShareCardV2 design:
 * warm apricot card (#FFEFE4), oversized orange scores (#E8501A),
 * pure-white fact pills, and uncluttered rounded photography.
 */
export function SplitComparePane({
  hotelA,
  hotelB,
  onSwap,
  onOpenFullCompare,
  onExitCompare,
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
  // tap the comparison itself for the whole screen (Oliver 26 Dec 2026); the list on the left still swaps a hotel in
  const openFull = () => {
    lightImpact();
    onOpenFullCompare();
  };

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

        <Pressable onPress={openFull} accessibilityRole="button" accessibilityLabel={`${pick ? pick.title : 'Side-by-Side'}. ${t('Full screen')}`} style={{ marginTop: -8 }}>
          {/* its own line: beside the buttons it was cut to "Narrow pic…" (Oliver 26 Dec 2026) */}
          <Text style={[styles.heading, { color: sc.ink, marginTop: 0 }]}>{pick ? pick.title : 'Side-by-Side'}</Text>
        </Pressable>

        {/* ShareCardV2 Side-by-Side Columns */}
        <View style={styles.dualCards}>
          {(
            [
              { h: hotelA, o: oddsA },
              { h: hotelB, o: oddsB },
            ] as const
          ).map(({ h, o }) => {
            const isWin = winnerId === h.id;
            return (
              <Pressable accessibilityRole="button"
                key={h.id}
                onPress={openFull}
                accessibilityHint={t('Full screen')}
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
                    { color: sc.orange },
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
                    <AwardLink award={o.officialAwards[0]} style={[styles.factPill, { backgroundColor: sc.pill, flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                      <AwardMark award={o.officialAwards[0]} height={22} />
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
          <Pressable onPress={openFull} accessibilityRole="button" accessibilityHint={t('Full screen')} style={[styles.verdictBox, { backgroundColor: sc.pill }]}>
            <Text style={[styles.verdictText, { color: sc.ink }]}>{pick.why[0]}</Text>
          </Pressable>
        ) : null}
      </View>

      <CompareWorth hotels={priceHotels} style={{ marginBottom: 2 }} />
      <Pressable onPress={openFull} accessible={false}>
        <ComparePriceYear hotels={priceHotels} sc={sc} isDark={isDark} style={{ marginBottom: 14 }} />
        <CompareWeatherYear hotels={priceHotels} sc={sc} isDark={isDark} style={{ marginBottom: 14 }} />
      </Pressable>

      <Pressable onPress={openFull} accessible={false}>
        <CompareBreakdown hotels={priceHotels} sc={sc} hint={t('Tap another hotel in the list on the left to swap Hotel B instantly.')} />
      </Pressable>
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
});
