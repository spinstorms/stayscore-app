import React from 'react';
import { StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { normText } from '../lib/fuzzy';
import { t } from '../lib/i18n';
import { REGIONAL_COUNTRY_KEYS, REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { FloatIn, PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';

// what the packed photos really show, so a town never gets a picture of somewhere else in its country
const TOWN: Record<string, string> = {
  bali: 'indonesia', ubud: 'indonesia', london: 'united-kingdom', paris: 'france', 'new york': 'united-states', kyoto: 'japan', dubai: 'united-arab-emirates',
  santorini: 'greece', amalfi: 'italy', 'amalfi coast': 'italy', sydney: 'australia', budapest: 'hungary', prague: 'czech-republic', porto: 'portugal', copenhagen: 'denmark',
  stockholm: 'sweden', taipei: 'taiwan', zermatt: 'switzerland', cappadocia: 'turkey', 'kuala lumpur': 'malaysia', dubrovnik: 'croatia', agra: 'india', doha: 'qatar', salzburg: 'austria', bruges: 'belgium', 'bora bora': 'french-polynesia', 'cape town': 'south-africa',
};
const COUNTRY = new Map(Object.entries(REGIONAL_COUNTRY_KEYS).map(([name, key]) => [normText(name), key]));

/** The top of the search results: where or what you asked for, on a photo of it, with how many hotels fit. */
export function SearchHeader({ query, chips, count, spare, onMap, onClose }: { query: string; chips: string[]; /** hotels found; null while there are none to show */ count: number | null; /** a hotel from the results that is not in the list below yet */ spare?: Hotel; onMap?: () => void; onClose: () => void }) {
  const { colors, isDark } = useThemeColors();
  const place = chips.find((c) => c.startsWith('📍'))?.slice(2).trim();
  const title = place || query.charAt(0).toUpperCase() + query.slice(1);
  // the place is the title already; a name in quotation marks is what was typed
  const rest = chips.filter((c) => !c.startsWith('📍') && !c.includes(`"${query}"`) && normText(c.replace(/^\S+ /, '')) !== normText(title));
  const first = normText((place || query).split(',')[0]);
  const key = TOWN[first] ?? COUNTRY.get(normText(place || query));
  const photo = (key ? REGIONAL_PHOTO_ASSETS[key] : undefined) ?? (spare ? resolveHotelPhotoSource(spare.id, spare.thumbnail) : undefined);
  const ink = photo ? '#FFFFFF' : colors.inkPrimary;
  const chipBg = photo ? 'rgba(255,255,255,0.24)' : isDark ? '#3A2A20' : '#FFE8DD';
  return (
    <FloatIn>
      <View style={[st.card, { backgroundColor: photo ? '#2A2724' : colors.bgWhite, borderColor: colors.border, borderWidth: photo ? 0 : 1, minHeight: photo ? 158 : 0 }]}>
        {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
        {photo ? <SmoothShade stops={[[0, 0.1], [0.2, 0.1], [0.6, 0.56], [1, 0.92]]} /> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={{ color: ink, fontSize: 28, lineHeight: 33, fontWeight: '900', letterSpacing: -0.5, paddingEnd: 44 }} numberOfLines={2} maxFontSizeMultiplier={1.3} accessibilityRole="header">{title}</Text>
          {rest.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 3 }}>
              {rest.map((c) => (
                <Text key={c} style={{ color: ink, backgroundColor: chipBg, fontSize: 14, fontWeight: '700', borderRadius: 12, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 4 }} maxFontSizeMultiplier={1.3}>{c}</Text>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              {count ? <Text style={{ color: ink, fontSize: 17, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{count === 1 ? `1 ${t('hotel')}` : t('{0} hotels, best first', { 0: count })}</Text> : null}
              <Text style={{ color: photo ? 'rgba(255,255,255,0.88)' : colors.inkSecondary, fontSize: 14, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{t('Swipe away to close')}</Text>
            </View>
            {onMap ? (
              <PressableBounce scaleTo={0.94} onPress={() => { lightImpact(); onMap(); }} accessibilityRole="button" accessibilityLabel={t('Show {area} on the map').replace('{area}', title)} style={[st.map, { backgroundColor: photo ? '#FFFFFF' : isDark ? '#F5F2EC' : '#1B1A17' }]}>
                <Ionicons name="map" size={17} color={photo || isDark ? '#1B1A17' : '#FFFFFF'} />
                <Text style={{ color: photo || isDark ? '#1B1A17' : '#FFFFFF', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{t('Map')}</Text>
              </PressableBounce>
            ) : null}
          </View>
        </View>
        <PressableBounce scaleTo={0.9} wrapStyle={{ position: 'absolute', top: 12, right: 12 }} hitSlop={8} onPress={() => { lightImpact(); onClose(); }} accessibilityRole="button" accessibilityLabel={t('Clear search')} style={[st.close, { backgroundColor: photo ? 'rgba(20,14,10,0.5)' : chipBg }]}>
          <Ionicons name="close" size={18} color={ink} />
        </PressableBounce>
      </View>
    </FloatIn>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 24, overflow: 'hidden', padding: 16, flexDirection: 'row', alignItems: 'flex-end' },
  map: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 42, paddingHorizontal: 16, borderRadius: 21 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
