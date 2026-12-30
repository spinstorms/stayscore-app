import React, { useState } from 'react';
import { View } from 'react-native';
import { sharpHotelPhoto } from '../lib/bundledMedia';
import { sharpPhotoUri } from '../lib/collections';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { ordinal, type RankEntry } from '../lib/ranks';
import { Ionicons } from '../lib/SystemIcon';
import { HEAVY, STRONG } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { ScorePlate } from './GapChip';
import { Pic, type Photo } from './HotelPhotoWall';
import type { SectionColors } from './HotelSections';
import { PressableBounce } from './Motion';
import { FromPrice } from '../lib/fromPrice';

/**
 * How a hotel does against others: big ranks, bars and photos instead of two columns of small print (Oliver, 28 Dec 2026: "the
 * colors all kind of blended into the page ... we need it to not have text-heavy areas").
 */
const GAP = 12;
const Head = ({ children, c }: { children: string; c: SectionColors }) => <Text accessibilityRole="header" style={{ fontSize: 26, lineHeight: 31, fontWeight: STRONG, letterSpacing: -0.6, color: c.ink }}>{children}</Text>;

export interface Rank { r: RankEntry; /** the country for the area, the hotel for the price */ photo: Photo; /** "in Bangkok", "at £1,000+ a night in Asia" */ where: string; onPress: () => void }
/** a hotel to hold this one against, by what guests say */
export interface Near { id: string; name: string; g: number; note?: string; me?: boolean; onPress?: () => void }

export function HotelRanks({ ranks, near, nearTitle, c }: { ranks: Rank[]; near: Near[]; nearTitle: string; c: SectionColors }) {
  const [w, setW] = useState(0);
  const across = w >= 520 && ranks.length > 1 ? 2 : 1;
  // the bars start a little under the lowest score, so 97 and 94 don't look the same
  const from = near.length ? Math.max(0, Math.min(...near.map((x) => x.g)) - 8) : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: GAP }}>
      <Head c={c}>{t('How guests rank it')}</Head>
      {w ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
          {ranks.map((x) => {
            const ink = '#FFFFFF';
            const pos = x.r.of <= 1 ? 0 : (x.r.rank - 1) / (x.r.of - 1);
            return (
              <PressableBounce key={x.where} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`${ordinal(x.r.rank)} ${t('of {0}', { 0: x.r.of })} ${x.where}. ${t('See all')}`} onPress={() => { lightImpact(); x.onPress(); }} wrapStyle={{ width: Math.floor((w - GAP * (across - 1)) / across) }} style={{ height: 190, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 24, padding: 18, gap: 9, backgroundColor: '#2A2420' }}>
                <Pic photo={x.photo} />
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 9 }}>
                  <Text style={{ color: ink, fontSize: 58, lineHeight: 62, fontWeight: HEAVY, letterSpacing: -2 }} maxFontSizeMultiplier={1.1}>{ordinal(x.r.rank)}</Text>
                  <Text style={{ flex: 1, color: ink, fontSize: 21, fontWeight: STRONG }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{t('of {0}', { 0: x.r.of })}</Text>
                  <Ionicons name="chevron-forward" size={20} color={ink} />
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)', marginRight: 16 }}>
                  <View style={{ position: 'absolute', top: -4, left: `${pos * 100}%`, width: 16, height: 16, borderRadius: 8, backgroundColor: ink }} />
                </View>
                <Text style={{ color: ink, fontSize: 16, lineHeight: 21, fontWeight: '600' }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{x.where}</Text>
              </PressableBounce>
            );
          })}
        </View>
      ) : null}
      {near.length > 1 ? (
        <View style={{ borderRadius: 24, padding: 18, gap: 14, backgroundColor: c.isDark ? c.card : '#FFFFFF' }}>
          <Text style={{ color: c.ink, fontSize: 19, lineHeight: 24, fontWeight: STRONG }} maxFontSizeMultiplier={1.2}>{nearTitle}</Text>
          {near.map((x) => (
            <PressableBounce key={x.id} scaleTo={0.98} disabled={!x.onPress} accessibilityRole={x.onPress ? 'button' : undefined} accessibilityLabel={`${x.name} ${x.g}%`} onPress={() => { lightImpact(); x.onPress?.(); }} style={{ gap: 6, minHeight: 40 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ flex: 1, color: c.ink, fontSize: 16, fontWeight: x.me ? HEAVY : '600' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{x.name}</Text>
                {x.note ? <Text style={{ color: c.sub, fontSize: 13.5 }} maxFontSizeMultiplier={1.2}>{x.note}</Text> : null}
                <Text style={{ color: c.isDark ? '#FF8B5E' : '#E8501A', fontSize: 18, fontWeight: HEAVY }} maxFontSizeMultiplier={1.2}>{`${x.g}%`}</Text>
              </View>
              <View style={{ height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: c.isDark ? '#3A322B' : '#F1E7D8' }}>
                <View style={{ height: 10, borderRadius: 5, width: `${Math.max(6, ((x.g - from) / Math.max(1, 100 - from)) * 100)}%`, backgroundColor: x.me ? '#E8501A' : c.isDark ? '#2FA37F' : '#0F7A5C' }} />
              </View>
            </PressableBounce>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function RivalPhotos({ rivals, scoreOf, all, onOne, onAll, c }: { rivals: Hotel[]; scoreOf: (h: Hotel) => number | null; /** the words on the button that takes them all */ all: string; onOne: (h: Hotel) => void; onAll: () => void; c: SectionColors }) {
  const [w, setW] = useState(0);
  const wide = w >= 520;
  // whole points only: a sum a hair over the row pushed the last tile onto the next line
  const third = Math.floor((w - GAP * (rivals.length - 1)) / rivals.length);
  const half = Math.floor((w - GAP) / 2);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: GAP }}>
      <Head c={c}>{t('Compare it with')}</Head>
      {w ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
          {rivals.map((h, i) => {
            const p = sharpHotelPhoto(h.id, h.thumbnail, sharpPhotoUri(h.id));
            const v = scoreOf(h);
            const full = !wide && (rivals.length < 2 || (rivals.length === 3 && i === 0));
            return (
              <PressableBounce key={h.id} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={[t('Compare with {name}', { name: h.name }), v != null ? `${v}%` : ''].filter(Boolean).join(', ')} onPress={() => { lightImpact(); onOne(h); }} wrapStyle={{ width: wide ? third : full ? w : half }} style={{ height: wide ? 230 : 190, borderRadius: 24, overflow: 'hidden', backgroundColor: '#2A2420' }}>
                <Pic photo={{ source: p.source, placeholder: p.placeholder }} />
                {v != null ? <View pointerEvents="none" style={{ position: 'absolute', top: 12, right: 12 }}><ScorePlate value={v} size={21} logoFor={h} /></View> : null}
                <View pointerEvents="none" style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 22, fontWeight: STRONG }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{h.name}</Text>
                  <Text style={{ color: '#FFFFFF', fontSize: 15, lineHeight: 19, fontWeight: '600' }} numberOfLines={1} maxFontSizeMultiplier={1.2}><FromPrice h={h} /></Text>
                </View>
              </PressableBounce>
            );
          })}
        </View>
      ) : null}
      <PressableBounce scaleTo={0.98} accessibilityRole="button" onPress={() => { lightImpact(); onAll(); }} style={{ minHeight: 54, borderRadius: 27, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#E8501A' }}>
        <Ionicons name="git-compare-outline" size={20} color="#FFFFFF" />
        <Text style={{ flexShrink: 1, color: '#FFFFFF', fontSize: 17, fontWeight: STRONG, textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.2}>{all}</Text>
      </PressableBounce>
    </View>
  );
}
