import React, { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { getHotelVideoUrl, openExternalUrl } from '../lib/api';
import { awardShortLabel } from '../lib/awards';
import { shortMoney } from '../lib/datePrices';
import { fmtNum } from '../lib/format';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getMonthShortName, isBestInMonth } from '../lib/insights';
import { formatPersonalScore } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import type { LiveStopRate, TripCurrencyCode } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { brandLogoSource } from '../lib/widgetSync';
import { AwardLink } from './AwardLink';
import { BrandPlate } from './BrandPlate';
import { ExploreCardGallery } from './ExploreCardGallery';
import { PressableBounce } from './Motion';
import { ScoreLogo } from './ScoreLogo';
import { logoTier } from '../lib/scoreLogo';
import { AwardMark } from './AwardMark';

/** dark only behind the words and the heart, so the photo keeps its colours */
const SHADE = 'linear-gradient(to bottom, rgba(18,15,13,0.30) 0%, rgba(18,15,13,0) 26%, rgba(18,15,13,0) 44%, rgba(18,15,13,0.86) 100%)';
const onPhoto = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;

/**
 * A hotel in Explore (Oliver, 27 Dec 2026: "big photos, one line of facts each"): the photo with the logo, the name, the
 * place and the StayOdds %, then one line: guests, our own stay, our film. Prices and awards add a line only when there
 * are any. The three dots (or a long press) hold everything else you can do with it. Memoised: the list has 4,344 of them.
 */
export const ExploreHotelCard = React.memo(function ExploreHotelCard({ h, height, active, second, saved, rate, noRooms, currency, tripMonth, onOpen, onMore, onHeart }: {
  h: Hotel;
  /** the photo's */
  height: number;
  /** the hotel shown beside the list */
  active?: boolean;
  /** the other hotel of the quick compare beside the list */
  second?: boolean;
  saved: boolean;
  /** the live price for your dates: null when there are no rooms, undefined when nobody asked */
  rate?: LiveStopRate | null;
  /** the dates in words, for "No rooms ..." */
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
  const hasLogo = Boolean(brandLogoSource(h.brand, h.id));
  const place = [h.location, h.country].filter(Boolean).join(', ');
  const open = useCallback(() => onOpen(h), [onOpen, h]);
  const more = useCallback(() => {
    lightImpact();
    onMore(h);
  }, [onMore, h]);
  const good = tripMonth ? isBestInMonth(h, tripMonth) : null;
  const ring = second ? colors.inkPrimary : active ? '#E8501A' : null;
  const fact = { fontSize: 15, lineHeight: 21, color: colors.inkSecondary } as const;
  const strong = { fontWeight: '800', color: colors.inkPrimary } as const;
  return (
    <PressableBounce scaleTo={0.98} accessibilityRole="button" accessibilityLabel={[h.name, place, o.greatStayOdds != null ? `${o.greatStayOdds}%` : ''].filter(Boolean).join(', ')} onPress={open} onLongPress={more} delayLongPress={320}>
      <View style={[st.photo, { height, backgroundColor: isDark ? '#2A2420' : '#EFE0D0' }]}>
        {/* the dots sit at the top, clear of the name */}
        <ExploreCardGallery thumbnail={h.thumbnail} gallery={h.gallery} height={height} dotsBottom={height - 32} onPress={open} onLongPress={more} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 2 }, { backgroundImage: SHADE, experimental_backgroundImage: SHADE } as object]} />
        <View pointerEvents="none" style={st.words}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 7 }}>
              <BrandPlate brand={h.brand} hotelId={h.id} height={17} maxWidth={100} />
              {tripMonth ? (
                <View style={[st.pill, { backgroundColor: good ? '#047857' : '#9A4A07' }]}>
                  <Text style={st.pillText} maxFontSizeMultiplier={1.3}>{good ? `Best Season ✓ ${getMonthShortName(tripMonth)}` : `Off-Peak ⚠ ${getMonthShortName(tripMonth)}`}</Text>
                </View>
              ) : null}
              {second ? <View style={[st.pill, { backgroundColor: '#0F2B33' }]}><Text style={st.pillText} maxFontSizeMultiplier={1.3}>VS B</Text></View> : null}
            </View>
            <Text style={[onPhoto, { fontSize: h.name.length > 38 ? 18 : 21, lineHeight: h.name.length > 38 ? 22 : 25, fontWeight: '800', letterSpacing: -0.3 }]} numberOfLines={3} maxFontSizeMultiplier={1.35}>{h.name}</Text>
            <Text style={[onPhoto, { fontSize: 15, lineHeight: 20, fontWeight: '500', marginTop: 1 }]} numberOfLines={2} maxFontSizeMultiplier={1.35}>
              {place}{h.brand && !hasLogo ? ` · ${h.brand}` : ''}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 5 }}>
            <ScoreLogo tier={logoTier(o.greatStayOdds, h)} size={32} specialOnly />
            <Text style={[onPhoto, { fontSize: 32, lineHeight: 36, fontWeight: '900', letterSpacing: -1.2 }]} maxFontSizeMultiplier={1.2}>
              {o.greatStayOdds != null ? `${o.greatStayOdds}%` : award ? '★' : ''}
            </Text>
          </View>
        </View>
        {ring ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 6, borderRadius: 24, borderWidth: 3, borderColor: ring }]} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(saved ? 'Manage trip shortlists' : 'Save to shortlist')}
          onPress={(e) => {
            e.stopPropagation?.();
            onHeart(h);
          }}
          hitSlop={4}
          style={({ pressed }) => [st.heart, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name={saved ? 'heart' : 'heart-outline'} size={25} color={saved ? '#FF4D6A' : '#FFFFFF'} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 4, paddingTop: 9 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 3 }}>
            {guest ? (
              <Text style={fact}>
                <Text style={strong}>{guest.rating.toFixed(1)}{guest.scale === 10 ? '' : `/${guest.scale}`}</Text>{' '}
                {guest.reviewCount ? t('from {0} guests', { 0: fmtNum(guest.reviewCount) }) : t('guests')}
              </Text>
            ) : null}
            {o.firstHand ? (
              <Text style={fact}>
                <Text style={strong}>{o.personalScoreLabel ? o.personalScoreLabel.replace(/ /g, '') : `${formatPersonalScore(h.overall)}/5`}</Text>{' '}
                {t('our stay')}
              </Text>
            ) : null}
            {h.videoId ? (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation?.();
                  lightImpact();
                  const url = getHotelVideoUrl(h);
                  if (url) openExternalUrl(url);
                }}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={`Watch our video of ${h.name}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pressed ? 0.6 : 1 })}
              >
                <View style={st.play}><Ionicons name="play" size={11} color="#FFFFFF" /></View>
                <Text style={[fact, strong]}>{t('Film')}</Text>
              </Pressable>
            ) : null}
            {!guest && !o.firstHand && !h.videoId ? <Text style={fact}>{o.scoreTrackLabel}</Text> : null}
          </View>
          {rate ? (
            <Text style={fact}>
              <Text style={{ fontWeight: '900', color: deep }}>{shortMoney(rate.perNight, currency)}</Text>
              {` ${t('a night')} · ${t('{0} total', { 0: shortMoney(rate.total, currency) })}`}
            </Text>
          ) : rate === null ? (
            <Text style={fact}>{t('No rooms {0}', { 0: noRooms })}</Text>
          ) : null}
          {award ? (
            <AwardLink award={award} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%' }}>
              <AwardMark award={award} height={26} />
              <Text style={{ flexShrink: 1, fontSize: 14, lineHeight: 19, fontWeight: '700', color: deep }}>{awardShortLabel(award)}</Text>
            </AwardLink>
          ) : null}
        </View>
        <Pressable onPress={more} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('More for {0}', { 0: h.name })} style={({ pressed }) => [st.more, { opacity: pressed ? 0.5 : 1 }]}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.inkSecondary} />
        </Pressable>
      </View>
    </PressableBounce>
  );
});

const st = StyleSheet.create({
  photo: { borderRadius: 24, overflow: 'hidden' },
  words: { position: 'absolute', zIndex: 5, left: 16, right: 16, bottom: 13, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  heart: { position: 'absolute', zIndex: 7, top: 4, right: 4, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  play: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DC2626' },
  more: { width: 40, height: 40, marginTop: -9, alignItems: 'center', justifyContent: 'center' },
});
