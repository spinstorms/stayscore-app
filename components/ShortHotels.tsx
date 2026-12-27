/**
 * DRAFT (Oliver, 26 Dec 2026: "I like the simple home, but once you go through, there's a lot of information there again").
 * The Hotels page behind the simple Home, made short: the score of the day, places that are warm, dry and good value this
 * month, popular places, and everything else behind one "See more" button on the same page.
 * Shown in development only until Oliver says yes (SHORT_HOTELS below).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { monthLong, num1 } from '../lib/priceYear';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { loadSiteInsights, type YearInsightsData } from '../lib/siteInsights';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp, useTempUnit } from '../lib/temperature';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SotdPhotoTile } from './ScoreOfTheDay';
import { SmoothShade } from './SmoothShade';

export const SHORT_HOTELS = __DEV__;

type Photo = React.ComponentProps<typeof Image>['source'];
const GAP = 12;
const POPULAR: [string, string][] = [['Maldives', 'maldives'], ['Thailand', 'thailand'], ['Italy', 'italy'], ['Japan', 'japan'], ['Greece', 'greece'], ['Indonesia', 'indonesia']];

function Place({ w, h, name, line, badge, good, photo, onPress }: { w: number; h: number; name: string; line?: string; badge?: string; good?: boolean; photo: Photo; onPress: () => void }) {
  return (
    <PressableBounce
      scaleTo={0.97}
      wrapStyle={{ width: w }}
      style={{ width: w, height: h, borderRadius: 22, overflow: 'hidden', backgroundColor: '#2A231E', justifyContent: 'flex-end' }}
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={[name, badge, line].filter(Boolean).join(', ')}
    >
      <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      <SmoothShade stops={[[0, 0], [0.35, 0], [0.6, 0.35], [1, 0.88]]} />
      {badge ? (
        <View style={{ position: 'absolute', top: 10, left: 10, backgroundColor: good ? '#15803D' : '#1D1916', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{badge}</Text>
        </View>
      ) : null}
      <View style={{ padding: 13, gap: 1 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 20, lineHeight: 24, fontWeight: '900' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{name}</Text>
        {line ? <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3}>{line}</Text> : null}
      </View>
    </PressableBounce>
  );
}

export function ShortHotels({ hotels, onOpen, onPlace, onMore }: { hotels: Hotel[]; onOpen: (h: Hotel) => void; onPlace: (name: string) => void; onMore: () => void }) {
  const { colors } = useThemeColors();
  const inches = useTempUnit() === 'F';
  const [w, setW] = useState(0);
  const [year, setYear] = useState<YearInsightsData | null>(null);
  useEffect(() => {
    let on = true;
    loadSiteInsights().then((d) => on && setYear(d?.year ?? null)).catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  // from the middle of the month, people look at the next one
  const [month] = useState(() => new Date(Date.now() + 14 * 24 * 3600000).getMonth());
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  // never a place at a more expensive time than usual, nor in Ramadan (many restaurants are closed by day: Insights says so)
  const good = (year?.months[month] ?? []).filter((x) => x.p <= 0 && !x.ramadan);
  const wide = w >= 560;
  const cols = (n: number) => (wide ? Math.min(n, w >= 1000 ? 6 : 3) : 2);
  const size = (n: number) => Math.floor((w - GAP * (n - 1)) / n);
  const h2 = { fontSize: 22, fontWeight: '900' as const, color: colors.inkPrimary };

  return (
    <View style={{ gap: 22, paddingBottom: 20 }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {w ? (
        <>
          <View style={{ flexDirection: 'row', marginTop: 10 }}>
            <SotdPhotoTile hotels={hotels} onOpenHotel={onOpen} height={wide ? 340 : 240} />
          </View>
          {good.length ? (
            <View style={{ gap: 10 }}>
              <Text style={h2}>{t('Good to go in {0}', { 0: monthLong(month) })}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
                {good.map((x, i) => {
                  const n = wide ? good.length : 2;
                  const last = !wide && good.length % 2 === 1 && i === good.length - 1;
                  return (
                    <Place
                      key={x.place}
                      w={last ? w : size(n)}
                      h={wide ? 220 : 178}
                      name={t(x.place)}
                      line={`${showTemp(x.t, true)} · ${inches ? `${num1(x.r / 25.4)} ${t('inches of rain')}` : `${x.r} ${t('mm of rain')}`}`}
                      badge={x.p < 0 ? t('{0}% below usual', { 0: -x.p }) : t('Usual price')}
                      good={x.p < 0}
                      photo={resolveHotelPhotoSource(x.id, byId.get(x.id)?.thumbnail)}
                      onPress={() => onPlace(x.place)}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}
          <View style={{ gap: 10 }}>
            <Text style={h2}>{t('Popular places')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
              {POPULAR.map(([name, photo]) => (
                <Place key={name} w={size(cols(6))} h={wide ? 150 : 120} name={t(name)} photo={REGIONAL_PHOTO_ASSETS[photo as keyof typeof REGIONAL_PHOTO_ASSETS] as Photo} onPress={() => onPlace(name)} />
              ))}
            </View>
          </View>
          <PressableBounce
            scaleTo={0.97}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 28, backgroundColor: '#E8501A', paddingHorizontal: 20 }}
            onPress={() => {
              lightImpact();
              onMore();
            }}
            accessibilityRole="button"
          >
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{t('See more')}</Text>
            <Ionicons name="chevron-down" size={18} color="#FFFFFF" />
          </PressableBounce>
        </>
      ) : null}
    </View>
  );
}
