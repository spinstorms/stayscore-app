import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { awardShortLabel } from '../lib/awards';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { shortMoney } from '../lib/datePrices';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getMonthShortName, isBestInMonth } from '../lib/insights';
import { formatPersonalScore } from '../lib/layout';
import { useCheapest } from '../lib/priceYear';
import { computeStayOdds } from '../lib/scoring';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG, useThemeColors } from '../lib/theme';
import type { LiveStopRate, TripCurrencyCode } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { PressableBounce } from './Motion';
import { GapTag, ScorePlate } from './GapChip';
import { Image } from './SafeImage';
import { ScoreLogo } from './ScoreLogo';
import { logoTier } from '../lib/scoreLogo';

/**
 * A hotel in Explore on an open folding phone (Oliver, 27 Dec 2026: "A with one big photo"): a small photo and the facts in
 * a row, as the big photo of the chosen hotel fills the other half. A big photo on both sides showed the same picture twice.
 */
export const ExploreHotelRow = React.memo(function ExploreHotelRow({ h, active, second, saved, rate, noRooms, currency, tripMonth, onOpen, onMore, onHeart }: {
  h: Hotel;
  /** the hotel in the other half */
  active?: boolean;
  /** the other hotel of the quick compare */
  second?: boolean;
  saved: boolean;
  /** the live price for your dates: null when there are no rooms, undefined when nobody asked */
  rate?: LiveStopRate | null;
  noRooms: string;
  currency: TripCurrencyCode;
  /** the month of the trip list being shown */
  tripMonth?: number | null;
  onOpen: (h: Hotel) => void;
  onMore: (h: Hotel) => void;
  onHeart: (h: Hotel) => void;
}) {
  const { colors, isDark } = useThemeColors();
  const o = computeStayOdds(h);
  const award = o.officialAwards?.[0];
  const guest = o.verifiedGuest;
  const deep = isDark ? '#FF8B5E' : '#C2410C';
  const place = [h.location, h.country].filter(Boolean).join(', ');
  const cheapest = useCheapest(h.id);
  const from = cheapest ?? (h.priceRange || '').match(/[£$€][\d,]+/)?.[0];
  const more = useCallback(() => {
    lightImpact();
    onMore(h);
  }, [onMore, h]);
  const good = tripMonth ? isBestInMonth(h, tripMonth) : null;
  const ring = second ? colors.inkPrimary : active ? '#E8501A' : isDark ? '#3A322C' : '#EFE3D5';
  const facts = [
    guest ? `${guest.rating.toFixed(1)}${guest.scale === 10 ? '' : `/${guest.scale}`} ${t('guests')}` : '',
    o.firstHand ? `${o.personalScoreLabel ? o.personalScoreLabel.replace(/ /g, '') : `${formatPersonalScore(h.overall)}/5`} ${t('our stay')}` : '',
  ].filter(Boolean).map((x) => x.replace(/ /g, '\u00A0')); // each fact stays whole when the line wraps
  // a narrow half (the squarer Android foldables): the score goes on the photo, so the name has the room
  const [w, setW] = useState(0);
  const tight = w > 0 && w < 300;
  return (
    <PressableBounce
      onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(active) }}
      accessibilityLabel={[h.name, place, o.greatStayOdds != null ? `${o.greatStayOdds}%` : ''].filter(Boolean).join(', ')}
      onPress={() => onOpen(h)}
      onLongPress={more}
      delayLongPress={320}
      style={[st.row, { backgroundColor: isDark ? '#231D19' : '#FFFFFF', borderColor: ring, borderWidth: active || second ? 2.5 : 1, padding: active || second ? 8.5 : 10 }]}
    >
      <View style={[st.photo, tight ? { width: 78 } : null, { backgroundColor: isDark ? '#2A2420' : '#EFE0D0' }]}>
        <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={h.id} transition={140} />
        {h.videoId ? <View style={st.film}><Ionicons name="play" size={10} color="#FFFFFF" /></View> : null}
        {tight && o.greatStayOdds != null ? <View style={{ position: 'absolute', left: 5, top: 5 }}><ScorePlate value={o.greatStayOdds} size={17} logoFor={h} /></View> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2, justifyContent: 'center' }}>
        <Text style={{ fontSize: 16.5, lineHeight: 20, fontWeight: STRONG, letterSpacing: -0.2, color: colors.inkPrimary }} maxFontSizeMultiplier={1.35}>{h.name}</Text>
        <Text style={{ fontSize: 14, lineHeight: 18, color: colors.inkSecondary }} numberOfLines={3} maxFontSizeMultiplier={1.35}>
          {place}{from && rate === undefined ? ` · ${t('from')}\u00A0${from}` : ''}
        </Text>
        {rate ? (
          <Text style={{ fontSize: 14, lineHeight: 18, fontWeight: '800', color: deep }} maxFontSizeMultiplier={1.35}>{`${shortMoney(rate.perNight, currency)} ${t('a night')}`}</Text>
        ) : rate === null ? (
          <Text style={{ fontSize: 14, lineHeight: 18, color: colors.inkSecondary }} maxFontSizeMultiplier={1.35}>{t('No rooms {0}', { 0: noRooms })}</Text>
        ) : null}
        {tripMonth ? <Text style={{ fontSize: 13, lineHeight: 17, fontWeight: '800', color: good ? (isDark ? '#5EE0A8' : '#047857') : deep }} maxFontSizeMultiplier={1.3}>{good ? `Best Season ✓ ${getMonthShortName(tripMonth)}` : `Off-Peak ⚠ ${getMonthShortName(tripMonth)}`}</Text> : null}
        {facts.length || award ? (
          <Text style={{ fontSize: 13, lineHeight: 17, fontWeight: '700', color: facts.length ? colors.inkPrimary : deep }} numberOfLines={2} maxFontSizeMultiplier={1.3}>
            {facts.length ? facts.join(' · ') : awardShortLabel(award!)}
          </Text>
        ) : null}
        {o.greatStayOdds != null ? <GapTag hotel={h} size={12.5} /> : null}
      </View>
      <View style={{ alignItems: 'flex-end', justifyContent: tight ? 'center' : 'space-between' }}>
        {tight && o.greatStayOdds != null ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <ScoreLogo tier={logoTier(o.greatStayOdds, h)} size={22} specialOnly />
          <Text style={{ fontSize: 23, lineHeight: 28, fontWeight: HEAVY, letterSpacing: -0.8, color: isDark ? '#FF8B5E' : '#E8501A' }} maxFontSizeMultiplier={1.2}>
            {o.greatStayOdds != null ? `${o.greatStayOdds}%` : award ? '★' : ''}
          </Text>
        </View>
        )}
        <View style={{ flexDirection: tight ? 'column' : 'row', marginRight: tight ? -5 : -7, marginLeft: tight ? -8 : 0, marginBottom: tight ? 0 : -7 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t(saved ? 'Manage trip shortlists' : 'Save to shortlist')} onPress={() => onHeart(h)} hitSlop={4} style={({ pressed }) => [st.tap, { opacity: pressed ? 0.5 : 1 }]}>
            <Ionicons name={saved ? 'heart' : 'heart-outline'} size={21} color={saved ? '#E11D48' : colors.inkSecondary} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('More for {0}', { 0: h.name })} onPress={more} hitSlop={4} style={({ pressed }) => [st.tap, { opacity: pressed ? 0.5 : 1 }]}>
            <Ionicons name="ellipsis-horizontal" size={19} color={colors.inkSecondary} />
          </Pressable>
        </View>
      </View>
    </PressableBounce>
  );
});

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, borderRadius: 20, minHeight: 104 },
  photo: { width: 100, borderRadius: 13, overflow: 'hidden' },
  film: { position: 'absolute', left: 6, bottom: 6, width: 21, height: 21, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DC2626' },
  tap: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
