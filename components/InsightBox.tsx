import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { FACT_PHOTOS } from '../lib/factPhotos';
import { builtInHotelPhoto } from '../lib/hotelPhotos';
import { insightFacts } from '../lib/insightFacts';
import { routes } from '../lib/nav';
import { factFor } from '../lib/pickFact';
import { PLACE_PHOTOS } from '../lib/placePhotos';
import { loadSiteInsights, SITE_URL, type SiteInsights } from '../lib/siteInsights';
import { Ionicons } from '../lib/SystemIcon';
import { useTempUnit } from '../lib/temperature';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import { FloatIn, PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { withBuiltIn } from './YearInsights';

// another fact each time the app opens
const TURN = Math.floor(Math.random() * 997);

/**
 * One interesting fact from Insights, which opens the part of Insights it comes from (Oliver, 27 Dec 2026: "add like a little
 * box which would grab an interesting fact from the Insights ... and then you can click on it to get more"). On a hotel's
 * page the fact is about its own place or country where we have one.
 */
export function InsightBox({ hotel, style, page = '', onSky, nearOnly, fill }: { /** as tall as what is beside it, with a wider photo */ fill?: boolean; /** which page it is on: each page has its own fact */ page?: string; /** on the weather's sky: glass, white words */ onSky?: boolean; /** nothing at all, rather than a fact about somewhere else */ nearOnly?: boolean; hotel?: { location?: string | null; country?: string | null }; style?: React.ComponentProps<typeof View>['style'] }) {
  const { colors, isDark } = useThemeColors();
  const inches = useTempUnit() === 'F';
  const [d, setD] = useState<SiteInsights | null>(null);
  useEffect(() => {
    let on = true;
    loadSiteInsights().then((x) => on && setD(x)).catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  const fact = useMemo(() => (d?.year ? factFor(insightFacts(withBuiltIn(d.year), inches), TURN + [...page].reduce((n, ch) => n + ch.charCodeAt(0), 0), hotel, nearOnly) : null), [d, inches, hotel, page, nearOnly]);
  if (!fact) return null;
  const ink = onSky ? '#FFFFFF' : colors.inkPrimary;
  const site = d?.photos?.[fact.id] ?? `/assets/thumbs/${fact.id}.webp`;
  // on the phone already, so the square is never empty while the real photo comes down (Oliver, 27 Dec 2026, on 4G)
  const own = PLACE_PHOTOS[fact.id] ?? FACT_PHOTOS[fact.id];
  const small = own ? { uri: own } : builtInHotelPhoto(fact.id) ?? undefined;
  return (
    <FloatIn style={style}>
    <PressableBounce
      scaleTo={0.98}
      onPress={() => {
        lightImpact();
        router.push({ pathname: routes.insights(), params: { tab: fact.tab, topic: fact.topic ?? '' } } as never);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${t('Did you know?')} ${fact.text}`}
      wrapStyle={fill ? { flex: 1 } : undefined}
      style={[st.box, fill ? { flex: 1 } : null, onSky ? { backgroundColor: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.22)' } : { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#E4D6C6' }]}
    >
      <Image source={{ uri: site.startsWith('http') ? site : SITE_URL + site }} placeholder={small} placeholderContentFit="cover" style={[st.photo, fill ? { width: 128 } : null]} contentFit="cover" cachePolicy="memory-disk" />
      <View style={{ flex: 1, minWidth: 0, gap: 2, paddingVertical: 11 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: onSky ? '#FFD9A8' : isDark ? '#FF9D6B' : '#C2410C' }} maxFontSizeMultiplier={1.3}>{t('Did you know?')}</Text>
        <Text style={{ fontSize: 16.5, lineHeight: 21, fontWeight: '800', color: ink }} maxFontSizeMultiplier={1.4}>{fact.text}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={onSky ? '#FFFFFF' : colors.inkSecondary} style={{ marginRight: 14 }} />
    </PressableBounce>
    </FloatIn>
  );
}

const st = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 20, borderWidth: 1, overflow: 'hidden', minHeight: 78 },
  photo: { width: 84, alignSelf: 'stretch', backgroundColor: '#E7DCC8' },
});
