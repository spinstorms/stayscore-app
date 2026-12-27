import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { dkTone } from '../lib/appearance';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import type { Suggestion } from '../lib/searchSuggest';
import { Ionicons } from '../lib/SystemIcon';
import { Text } from '../lib/TText';
import { BrandPlate } from './BrandPlate';
import { FloatIn } from './Motion';
import { Image } from './SafeImage';
import { SwipeAway } from './SwipeAway';

/**
 * What you might be typing, under a search box: a photo, the name and how many hotels; one tap searches for it (Oliver,
 * 6 Dec 2026, and 27 Dec: "make the search results look better when you type in the box"). Swiping the list away clears
 * the box. `over` lies on the page under it, so the page does not jump while you type.
 */
export function SearchSuggestions({ items, onPick, onClear, isDark, over, countOf }: { /** how many hotels that search really finds here, so the list and the results agree */ countOf?: (label: string) => number; items: Suggestion[]; onPick: (label: string) => void; onClear: () => void; isDark?: boolean; over?: boolean }) {
  const { height } = useWindowDimensions();
  if (!items.length) return null;
  const ink = isDark ? '#F5F2EC' : '#1B1A17';
  const sub = isDark ? '#C9BEB2' : '#5F564C';
  const line = isDark ? dkTone('#3E322A') : '#EADFD3';
  // a low screen (a closed Duo, a phone on its side): what fits above the keyboard
  const rows = items.slice(0, height < 720 ? 3 : 5);
  const list = (
    <SwipeAway onGone={onClear}>
      <FloatIn>
        <View style={[styles.panel, { backgroundColor: isDark ? dkTone('#221D19') : '#FFFFFF', borderColor: line }]} accessibilityLabel={t('Suggestions')}>
          {rows.map((s, i) => {
            const n = (s.kind !== 'hotel' && countOf?.(s.label)) || s.count;
            const many = n === 1 ? `1 ${t('hotel')}` : t('{0} hotels', { 0: n });
            const words = s.kind === 'hotel' ? s.where : [s.where ? t(s.where) : '', many].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={`${s.kind}:${s.label}`}
                accessibilityRole="button"
                accessibilityLabel={`${s.label}, ${words}`}
                onPress={() => {
                  lightImpact();
                  onPick(s.label);
                }}
                style={({ pressed }) => [styles.row, i ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line } : null, pressed ? { backgroundColor: isDark ? dkTone('#332A23') : '#FFF3EC' } : null]}
              >
                <View style={styles.photo}>
                  <Image source={resolveHotelPhotoSource(s.id, s.photo)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={s.id} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: ink, fontSize: 17, fontWeight: '800' }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{s.label}</Text>
                  <Text style={{ color: sub, fontSize: 14.5, fontWeight: '600', lineHeight: 18, marginTop: 1 }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{words}</Text>
                </View>
                {s.kind === 'place' ? null : <BrandPlate brand={s.brand} hotelId={s.kind === 'hotel' ? s.id : undefined} height={22} maxWidth={60} style={{ alignSelf: 'center' }} />}
                <Ionicons name="chevron-forward" size={18} color="#E8501A" />
              </Pressable>
            );
          })}
        </View>
      </FloatIn>
    </SwipeAway>
  );
  if (!over) return <View style={{ marginTop: 8 }}>{list}</View>;
  return (
    <View style={styles.over}>
      <View style={styles.float}>{list}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  over: { height: 0, zIndex: 40, elevation: 14 },
  float: { position: 'absolute', top: 8, left: 0, right: 0, },
  panel: { borderRadius: 22, borderWidth: 1, overflow: 'hidden', boxShadow: '0 10 28 rgba(40, 22, 10, 0.16)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingHorizontal: 10, paddingVertical: 7 },
  photo: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden', backgroundColor: '#D9CBBB' },
});
