import React from 'react';
import { photoBox } from '../lib/floatBox';
import { StyleSheet, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { t } from '../lib/i18n';
import { getBestMonths } from '../lib/insights';
import { monthsLabel } from '../lib/priceYear';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { gapInfo, shortGap } from './GapChip';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { ScoreLogo } from './ScoreLogo';
import { logoTier, weStayed } from '../lib/scoreLogo';

/** A hotel found by a search: a big photo with its score on top (Oliver, 26 Dec 2026: "bigger pictures of the hotels
 *  with the scores"). The same card on Home and in Ask StayOdds, where the phone's AI adds a line on why it fits. */
export function HotelPhotoCard({ h, width, ratio, onPress, note }: { h: Hotel; width: number; ratio: number; onPress: () => void; note?: string }) {
  const { colors } = useThemeColors();
  const o = computeStayOdds(h);
  const odds = o.greatStayOdds ?? h.verifiedGuest?.licensed?.normalized100 ?? 0;
  // in the same words as every other card ("-6 Gap" said nothing, 30 Dec 2026)
  const gap = gapInfo(h);
  const extras = [
    `☀ ${monthsLabel(getBestMonths(h).shortLabel)}`,
    gap && gap.tone !== 'eq' ? shortGap(gap) : null,
    weStayed(h) ? `▶ ${t('Filmed stay')}` : null,
  ].filter(Boolean) as string[];
  return (
    <PressableBounce
      scaleTo={0.97}
      wrapStyle={{ width }}
      // beside another card both are as tall as the taller one: the photo takes the extra, never a gap under a short card
      style={{ width, flexGrow: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: note ? colors.bgWhite : '#2A2724', ...(note ? photoBox : null) }}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${h.name}, ${h.location}. StayOdds score ${odds} percent${note ? `. ${note}` : ''}`}
    >
      <View style={{ minHeight: Math.round(width * ratio), flexGrow: 1, justifyContent: 'flex-end', backgroundColor: '#2A2724' }}>
        <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={h.id} transition={150} />
        <SmoothShade stops={[[0, 0], [0.35, 0], [0.55, 0.28], [0.78, 0.64], [1, 0.86]]} />
        <BrandPlate brand={h.brand} hotelId={h.id} height={22} maxWidth={120} style={{ position: 'absolute', top: 14, left: 14 }} />
        <View style={{ position: 'absolute', top: 12, right: 12, backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center', flexDirection: 'row', gap: 8 }}>
          <ScoreLogo tier={logoTier(odds, h)} size={30} specialOnly />
          <View style={{ alignItems: 'center' }}>
          <Text style={{ color: '#D9430F', fontSize: 24, lineHeight: 28, fontWeight: '900' }} maxFontSizeMultiplier={1.2}>{odds ? `${odds}%` : '—'}</Text>
          <Text style={{ color: '#C2410C', fontSize: 11, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>ODDS</Text>
          </View>
        </View>
        <View style={{ padding: 16, gap: 3 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 21, lineHeight: 27, fontWeight: '800' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{h.name}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.94)', fontSize: 15, fontWeight: '600' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3}>{[h.location, h.country].filter(Boolean).join(', ')}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.94)', fontSize: 14, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3}>{extras.join('  ·  ')}</Text>
        </View>
      </View>
      {note ? <Text style={{ color: colors.inkPrimary, fontSize: 16, lineHeight: 22, paddingHorizontal: 16, paddingVertical: 13 }}>{note}</Text> : null}
    </PressableBounce>
  );
}
