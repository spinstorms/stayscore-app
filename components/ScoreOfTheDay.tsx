import { Image as ExpoImage } from 'expo-image';
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { fmtNum } from '../lib/format';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';

function sourceNames(h: Hotel): string[] {
  return (((h.verifiedGuest?.licensed as { sources?: { name: string }[] } | undefined)?.sources ?? []) as { name: string }[]).map((s) => s.name);
}

/** Score of the Day needs the strongest evidence: Tripadvisor AND Google (booking guests too when we have them). */
function bestEvidence(h: Hotel): boolean {
  const n = sourceNames(h);
  return n.includes('Tripadvisor') && n.includes('Google') && Boolean(h.thumbnail);
}

/** A hotel only shows on Home when its score rests on at least two guest sources (Google, Tripadvisor, booking guests). */
export function hasDetailedScore(h: Hotel): boolean {
  const srcs = ((h.verifiedGuest?.licensed as { sources?: unknown[] } | undefined)?.sources ?? []) as unknown[];
  return srcs.length >= 2 && Boolean(h.thumbnail);
}

/**
 * Home's hero: one hotel a day with its StayOdds % and the three sides behind it (guests, critics, our stay).
 * Picked from fully sourced hotels that have critics or our own stay as well, rotating by date so it changes daily.
 * iOS: warm card with a photo. Android: Material You tonal card (28 dp corners, no shadow, system font).
 */
export function ScoreOfTheDay({ hotels, onOpen }: { hotels: Hotel[]; onOpen: (h: Hotel) => void }) {
  const { isDark } = useThemeColors();
  const pick = useMemo(() => {
    // Only hotels rated on Tripadvisor AND Google, scoring 90%+ and backed by critics or our own stay.
    // Hotels we stayed in and filmed alternate with critics' favourites, and the pick moves on every day.
    const ranked = hotels
      .filter((h) => bestEvidence(h) && ((h.officialAwards?.length ?? 0) > 0 || h.visitedByUs))
      .map((h) => ({ h, odds: computeStayOdds(h).greatStayOdds ?? 0, n: sourceNames(h).length }))
      .filter((x) => x.odds >= 90)
      .sort((a, b) => b.n - a.n || b.odds - a.odds || a.h.id.localeCompare(b.h.id));
    const ours = ranked.filter((x) => x.h.visitedByUs).slice(0, 20);
    const critics = ranked.filter((x) => !x.h.visitedByUs).slice(0, 20);
    const pool: typeof ranked = [];
    for (let i = 0; i < Math.max(ours.length, critics.length); i++) {
      if (ours[i]) pool.push(ours[i]);
      if (critics[i]) pool.push(critics[i]);
    }
    if (!pool.length) return null;
    const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
    return pool[day % pool.length];
  }, [hotels]);
  if (!pick) return null;
  const { h, odds } = pick;
  const g = h.verifiedGuest?.licensed;
  const names = sourceNames(h).map((n) => (n === 'Verified booking guests' ? t('booking guests') : n));
  const guests = g
    ? `${Number(g.rating).toFixed(1)}/10${g.reviewCount ? ` · ${fmtNum(Number(g.reviewCount))} ${t('reviews')}` : ''}\n${names.join(' · ')}`
    : '—';
  const critics = (h.officialAwards ?? []).slice(0, 2).map((a) => a.label).filter(Boolean).join(' · ') || t('Not on the critics’ lists yet');
  const ours = h.visitedByUs ? t('Stayed & filmed') : t('Not stayed yet');
  const android = Platform.OS === 'android';
  const ink = isDark ? '#F5EDE2' : android ? '#2B160C' : '#141210';
  const sub = isDark ? '#C9BFB3' : android ? '#5C4033' : '#5E554B';
  const accent = isDark ? '#FF8B5E' : android ? '#A33A0C' : '#E8501A';
  const surface = isDark ? (android ? '#2E2420' : '#221E1B') : android ? '#FFF1EA' : '#FFFFFF';
  const open = () => {
    lightImpact();
    onOpen(h);
  };
  return (
    <View style={{ marginTop: 4, marginBottom: 14 }}>
      <Text style={[styles.eyebrow, { color: isDark ? '#E3A07F' : android ? '#8A3A14' : '#8A4A2C' }]}>{t('SCORE OF THE DAY')}</Text>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${t('Score of the day')}: ${h.name}, ${odds} percent StayOdds`}
        android_ripple={{ color: 'rgba(163,58,12,0.12)' }}
        style={[
          styles.card,
          { backgroundColor: surface, borderRadius: android ? 28 : 24 },
          android ? null : [styles.iosShadow, { borderColor: isDark ? '#383029' : '#E8DDD0', borderWidth: 1 }],
        ]}
      >
        <View style={{ height: 180 }}>
          <ExpoImage source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <View style={[styles.scorePill, { backgroundColor: android ? (isDark ? '#3B2A22' : '#FFDBC9') : '#FFFFFF', borderRadius: android ? 20 : 18 }]}>
            <Text style={[styles.scoreBig, { color: accent }]}>{odds}%</Text>
            <Text style={[styles.scoreTag, { color: android ? (isDark ? '#F5EDE2' : '#5C4033') : '#5E554B' }]}>STAYODDS</Text>
          </View>
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          <View>
            <Text style={[styles.name, { color: ink }]} numberOfLines={2}>
              {h.name}
            </Text>
            <Text style={[styles.place, { color: sub }]} numberOfLines={1}>
              {h.location ? `${h.location}, ${h.country}` : h.country}
            </Text>
          </View>
          {[
            { k: t('Guests'), v: guests },
            { k: t('Critics'), v: critics },
            { k: t('Our stay'), v: ours },
          ].map((r) => (
            <View key={r.k} style={styles.row}>
              <Text style={[styles.rowKey, { color: sub }]}>{r.k}</Text>
              <Text style={[styles.rowVal, { color: ink }]} numberOfLines={2}>
                {r.v}
              </Text>
            </View>
          ))}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2, marginBottom: 8 },
  card: { overflow: 'hidden' },
  iosShadow: { shadowColor: '#141210', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  scorePill: { position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'baseline', gap: 6, paddingHorizontal: 14, paddingVertical: 7 },
  scoreBig: { fontSize: 40, fontWeight: '900', letterSpacing: -1 },
  scoreTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  name: { fontSize: 18, fontWeight: '800' },
  place: { fontSize: 13, marginTop: 2 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  rowKey: { width: 72, fontSize: 13, fontWeight: '600' },
  rowVal: { flex: 1, fontSize: 13, fontWeight: '700' },
});
