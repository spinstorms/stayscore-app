/**
 * (Oliver, 26 Dec 2026: "I like the simple home, but once you go through, there's a lot of information there again").
 * The Hotels page behind the simple Home, made short: the score of the day, places that are warm, dry and good value this
 * month, popular places, and everything else behind one "See more" button on the same page.
 * Oliver, 27 Dec 2026: "I really like this new one. Yeah, switch on the shorter hotels page."
 */
import { routes } from '../lib/nav';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { findNearby, formatDistance, getCurrentLocation, getLastLocation, getLocationStatus, nearbySupported, requestLocation, type LatLng, type LocationStatus } from '../lib/nearby';
import { monthLong, num1 } from '../lib/priceYear';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { loadSiteInsights, type YearInsightsData } from '../lib/siteInsights';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp, useTempUnit } from '../lib/temperature';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SotdPhotoTile } from './ScoreOfTheDay';
import { SmoothShade } from './SmoothShade';

type Photo = React.ComponentProps<typeof Image>['source'];
const GAP = 12;
const POPULAR: [string, string][] = [['Maldives', 'maldives'], ['Thailand', 'thailand'], ['Italy', 'italy'], ['Japan', 'japan'], ['Greece', 'greece'], ['Indonesia', 'indonesia']];

function Place({ w, h, name, line, badge, good, photo, logo, small, onPress }: { w: number; h: number; name: string; line?: string; badge?: string; good?: boolean; photo: Photo; /** the hotel's brand, at the top right */ logo?: React.ReactNode; /** three across a phone: smaller words */ small?: boolean; onPress: () => void }) {
  // three across a phone: a long word (Ratchaprasong) gets a smaller size, so a name is never cut in the middle of it
  const word = Math.max(11, Math.min(15, Math.floor((w - 20) / (Math.max(...name.split(' ').map((x) => x.length)) * 0.62))));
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
      {logo ? <View style={small ? { position: 'absolute', top: 42, left: 9 } : { position: 'absolute', top: 11, right: 10 }}>{logo}</View> : null}
      <View style={{ padding: small ? 10 : 13, gap: 1 }}>
        <Text style={{ color: '#FFFFFF', fontSize: small ? word : 20, lineHeight: small ? word + 3 : 24, fontWeight: '900' }} numberOfLines={small ? 3 : 2} maxFontSizeMultiplier={1.3}>{name}</Text>
        {line ? <Text style={{ color: '#FFFFFF', fontSize: small ? 14 : 15, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3}>{line}</Text> : null}
      </View>
    </PressableBounce>
  );
}

/**
 * The best scored hotels around you, one line of them: three on a folded phone, more when there is room (Oliver, 27 Dec 2026:
 * "add the location based hotels nearby... just like a line of 3 on the folded screen"). Until the phone's location is on, one
 * button asks for it; where it was refused there is nothing, never a nagging box.
 */
function NearYou({ hotels, w, h2, onOpen }: { hotels: Hotel[]; w: number; h2: object; onOpen: (h: Hotel) => void }) {
  const { colors } = useThemeColors();
  const [status, setStatus] = useState<LocationStatus | null>(null);
  const [here, setHere] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const locate = useCallback(async () => {
    const s = await getLocationStatus();
    setStatus(s);
    if (s !== 'always' && s !== 'whenInUse') return;
    const last = await getLastLocation();
    if (last) setHere((x) => x ?? last);
    const now = await getCurrentLocation();
    if (now) setHere(now);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void locate();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void locate(); });
    return () => sub.remove();
  }, [locate]);
  const n = w >= 1000 ? 6 : w >= 760 ? 5 : w >= 560 ? 4 : 3;
  const near = useMemo(() => (here && hotels.length ? findNearby(hotels, here, n) : []), [hotels, here, n]);
  const allow = async () => {
    lightImpact();
    setBusy(true);
    await requestLocation();
    await locate();
    setBusy(false);
  };
  if (!nearbySupported() || status === null) return null;
  if (!near.length) {
    if (status !== 'notDetermined') return null;
    return (
      <PressableBounce scaleTo={0.97} onPress={allow} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.bgWhite }}>
        <Ionicons name="navigate" size={22} color="#E8501A" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.inkPrimary }}>{t('Near you')}</Text>
          <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.inkSecondary }}>{t('Turn on location to see the best odds near you')}</Text>
        </View>
        {busy ? <ActivityIndicator color="#E8501A" /> : <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} />}
      </PressableBounce>
    );
  }
  const size = Math.floor((w - GAP * (near.length - 1)) / near.length);
  const small = size < 170;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text style={[h2, { flexShrink: 1 }]}>{t('Near you')}</Text>
        <PressableBounce scaleTo={0.94} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('See the hotels near me on the map')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 32 }} onPress={() => { lightImpact(); router.navigate({ pathname: routes.mapPath, params: { near: '1', t: String(Date.now()) } } as never); }}>
          <Ionicons name="map-outline" size={17} color="#E8501A" />
          <Text style={{ fontSize: 16, fontWeight: '800', color: colors.inkPrimary }}>{t('Map')}</Text>
        </PressableBounce>
      </View>
      <View style={{ flexDirection: 'row', gap: GAP }}>
        {near.map((x) => (
          <Place
            key={x.hotel.id}
            w={size}
            h={small ? 190 : 220}
            small={small}
            name={x.hotel.name}
            line={formatDistance(x.distanceKm)}
            badge={`${Math.round(x.score)}%`}
            good
            photo={resolveHotelPhotoSource(x.hotel.id, x.hotel.thumbnail)}
            logo={<BrandPlate brand={x.hotel.brand} hotelId={x.hotel.id} height={small ? 11 : 15} maxWidth={small ? size - 40 : size * 0.42} />}
            onPress={() => onOpen(x.hotel)}
          />
        ))}
      </View>
    </View>
  );
}

export function ShortHotels({ hotels, onOpen, onPlace, onMore, lap }: { /** half folded like a laptop: the score of the day stands in the top half */ lap?: boolean; hotels: Hotel[]; onOpen: (h: Hotel) => void; onPlace: (name: string) => void; onMore: () => void }) {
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
          {lap ? null : (
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <SotdPhotoTile hotels={hotels} onOpenHotel={onOpen} height={wide ? 340 : 240} />
            </View>
          )}
          <NearYou hotels={hotels} w={w} h2={h2} onOpen={onOpen} />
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
