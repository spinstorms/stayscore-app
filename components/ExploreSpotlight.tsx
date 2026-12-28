import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HEAVY, STRONG } from '../lib/theme';
import { FlatList, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { ANDROID_RAIL_HEIGHT, ANDROID_RAIL_PILL, ANDROID_RAIL_WIDTH } from '../lib/layout';
import { getHotelVideoUrl, openExternalUrl } from '../lib/api';
import { awardShortLabel } from '../lib/awards';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { facePhoto, isOccasion, isSharp } from '../lib/photoSharp';
import { useHotelClimate } from '../lib/climateYear';
import { lightImpact } from '../lib/haptics';
import { galleryWithoutHero, photoKey } from '../lib/heroPhotos';
import { t } from '../lib/i18n';
import { monthShort, useCheapest } from '../lib/priceYear';
import { recordHotelView } from '../lib/recentHotels';
import { computeStayOdds } from '../lib/scoring';
import { Ionicons } from '../lib/SystemIcon';
import { showTemp } from '../lib/temperature';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { brandLogoSource } from '../lib/widgetSync';
import { BrandPlate } from './BrandPlate';
import { pinHotelPhoto } from './HotelDetailContent';
import { ScorePlate } from './GapChip';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';

const onPhoto = { color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 7 } as const;
const BOTTOM = 'linear-gradient(to bottom, rgba(18,15,13,0) 0%, rgba(18,15,13,0.62) 52%, rgba(18,15,13,0.9) 100%)';
const TOP = 'linear-gradient(to bottom, rgba(18,15,13,0.46) 0%, rgba(18,15,13,0) 100%)';

/**
 * Explore's other half on an open folding phone (Oliver, 27 Dec 2026: "go for A with one big photo"): the chosen hotel's
 * photo from edge to edge, with the few facts that matter. "See the hotel", the photo itself or pulling it up opens the
 * hotel on the whole screen: list, photo and details side by side were too busy.
 */
export function ExploreSpotlight({ hotel, width, height, railRight, railLeft = 0, top, bottom, saved, comparing, onHeart, onCompare, onOpen }: {
  hotel: Hotel;
  /** the whole half, out to the screen's edge */
  width: number;
  height: number;
  /** what the clock and the buttons cover on the right */
  railRight: number;
  /** Android: the menu floats over the photo's left edge */
  railLeft?: number;
  /** what the status bar covers at the top (Android) */
  top: number;
  bottom: number;
  saved: boolean;
  comparing: boolean;
  onHeart: () => void;
  onCompare: () => void;
  onOpen: () => void;
}) {
  const o = computeStayOdds(hotel);
  const climate = useHotelClimate(hotel.id);
  const month = new Date().getMonth();
  const film = getHotelVideoUrl(hotel);
  const award = o.officialAwards?.[0];
  const cheapest = useCheapest(hotel.id);
  const price = cheapest ?? (hotel.priceRange || '').match(/[£$€][\d,]+/)?.[0];
  const [at, setAt] = useState(0);
  const right = Math.max(14, railRight + 8);
  // the menu sits in the middle between the status bar and the bottom (FloatingTabBar's railWrap)
  const railTop = top + 14 + (height - top - bottom - 28 - ANDROID_RAIL_HEIGHT) / 2;

  // "You looked at" on Home
  useEffect(() => {
    void recordHotelView(hotel.id);
  }, [hotel.id]);
  // another hotel: its first photo again
  const [photosOf, setPhotosOf] = useState(hotel.id);
  if (photosOf !== hotel.id) {
    setPhotosOf(hotel.id);
    setAt(0);
  }

  const face = useMemo(() => facePhoto(hotel), [hotel]);
  const photos = useMemo(() => {
    const rest = galleryWithoutHero(hotel.id, hotel.thumbnail, hotel.gallery);
    const copy = !!hotel.thumbnail && /\/assets\/thumbs\//.test(hotel.thumbnail) && rest.length > 0;
    // half a screen each: the hotel's face first, then its sharp photos, never the face again
    const all = (copy ? rest : [hotel.thumbnail, ...rest]).filter(Boolean) as string[];
    const first = (face.source as { uri?: string } | undefined)?.uri ?? all[0] ?? '';
    const more = all.slice(copy ? 0 : 1).filter((u) => photoKey(u) !== photoKey(first) && !isOccasion(u));
    const sharp = more.filter((u) => isSharp(u));
    return [first, ...(sharp.length >= 2 ? sharp : more)].filter(Boolean);
  }, [hotel, face]);
  // the hotel page opens with these: fetched while you look at this one, so it doesn't start empty
  useEffect(() => {
    if (photos.length > 1) void Image.prefetch(photos.slice(1, 6), 'disk').catch(() => false);
  }, [photos]);

  const go = useCallback(() => {
    lightImpact();
    onOpen();
  }, [onOpen]);
  // pulling the photo up opens the hotel too
  const pull = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => g.dy < -14 && Math.abs(g.dy) > Math.abs(g.dx) * 1.6,
        onPanResponderRelease: (_e, g) => {
          if (g.dy < -50 || g.vy < -0.4) go();
        },
      }),
    [go]
  );

  const place = [hotel.location, hotel.country].filter(Boolean).join(', ');
  const facts = [
    price ? { v: price, u: t('from {0}'), l: t('a night') } : null,
    climate?.sea ? { v: showTemp(climate.sea[month], false), u: '', l: t('sea in {0}', { 0: monthShort(month) }) } : null,
  ].filter((x): x is { v: string; u: string; l: string } => x != null);
  const roundBtn = (icon: React.ComponentProps<typeof Ionicons>['name'], label: string, run: () => void, on = false) => (
    <PressableBounce
      scaleTo={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        lightImpact();
        run();
      }}
      style={[st.round, { backgroundColor: on ? '#E8501A' : 'rgba(255,255,255,0.94)' }]}
    >
      <Ionicons name={icon} size={20} color={on ? '#FFFFFF' : '#1B1A17'} />
    </PressableBounce>
  );

  return (
    <View style={{ width, height, backgroundColor: '#1E1B18', overflow: 'hidden' }}>
      <View style={StyleSheet.absoluteFill} {...pull.panHandlers}>
        <FlatList
          key={`${hotel.id}-${width}`}
          data={photos.length ? photos : ['']}
          keyExtractor={(u, i) => `${i}-${u}`}
          horizontal
          pagingEnabled
          bounces={photos.length > 1}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          initialNumToRender={1}
          maxToRenderPerBatch={1}
          windowSize={3}
          onMomentumScrollEnd={(e) => setAt(Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))))}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={go}
              onLongPress={() => void pinHotelPhoto(hotel)}
              delayLongPress={380}
              style={{ width, height }}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${hotel.name}, ${t('Photo')} ${index + 1}`}
            >
              <Image
                // half a screen, edge to edge: the full-size photo, over the 800 px card photo (Oliver, 28 Dec 2026: "not sharp")
                source={index === 0 ? face.source : { uri: item }}
                placeholder={index === 0 ? resolveHotelPhotoSource(hotel.id, hotel.thumbnail) : undefined}
                placeholderContentFit="cover"
                style={{ width, height }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={180}
              />
            </Pressable>
          )}
        />
        {/* Android's menu floats over the photo: a still, softly blurred copy of the photo sits right behind it, so the menu
            looks like frosted glass. Blurred once per photo, never live: the live blur made the Fold slow (22 Dec 2026) */}
        {railLeft ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: railLeft - ANDROID_RAIL_WIDTH + 10, top: railTop, width: ANDROID_RAIL_PILL, height: ANDROID_RAIL_HEIGHT, borderRadius: 36, overflow: 'hidden' }}>
            <Image
              source={photos[at] ? { uri: photos[at] } : resolveHotelPhotoSource(hotel.id, hotel.thumbnail)}
              style={{ position: 'absolute', left: -(railLeft - ANDROID_RAIL_WIDTH + 10), top: -railTop, width, height }}
              contentFit="cover"
              cachePolicy="memory-disk"
              blurRadius={14}
              transition={180}
            />
          </View>
        ) : null}
      </View>
      <View pointerEvents="none" style={[st.shade, { top: 0, height: 150 }, { backgroundImage: TOP, experimental_backgroundImage: TOP } as object]} />
      <View pointerEvents="none" style={[st.shade, { bottom: 0, height: Math.min(380, height * 0.62) }, { backgroundImage: BOTTOM, experimental_backgroundImage: BOTTOM } as object]} />

      <View pointerEvents="box-none" style={{ position: 'absolute', left: railLeft + 18, right, top: top + 18, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View pointerEvents="none" style={{ flex: 1, alignItems: 'flex-start' }}>
          {brandLogoSource(hotel.brand, hotel.id) ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={30} maxWidth={150} /> : null}
        </View>
        {roundBtn('git-compare-outline', t('Compare'), onCompare, comparing)}
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', left: railLeft + 20, right: right + 4, bottom: bottom + 22, gap: 12 }}>
        <View pointerEvents="none" style={{ gap: 3 }}>
          {photos.length > 1 && height >= 340 ? (
            <View style={st.count}>
              <Ionicons name="images-outline" size={13} color="#FFFFFF" />
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{at + 1} / {photos.length}</Text>
            </View>
          ) : null}
          <Text style={[onPhoto, { fontSize: hotel.name.length > 34 ? 25 : 30, lineHeight: hotel.name.length > 34 ? 29 : 34, fontWeight: STRONG, letterSpacing: -0.6 }]} numberOfLines={3} maxFontSizeMultiplier={1.25} accessibilityRole="header">{hotel.name}</Text>
          <Text style={[onPhoto, { fontSize: 16, lineHeight: 21, fontWeight: '600' }]} numberOfLines={3} maxFontSizeMultiplier={1.3}>
            {[place, award ? awardShortLabel(award) : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {facts.length || o.greatStayOdds != null ? (
          <View pointerEvents="none" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 6 }}>
            {o.greatStayOdds != null ? <ScorePlate value={o.greatStayOdds} size={34} hotel={hotel} /> : null}
            {facts.map((f) => (
              <View key={f.l}>
                <Text style={[onPhoto, { fontSize: 25, lineHeight: 29, fontWeight: HEAVY, letterSpacing: -0.6 }]} maxFontSizeMultiplier={1.2}>
                  {/* "from £265": the small word sits where each language puts it */}
                  {(f.u || '{0}').split(/(\{0\})/).map((x, i) => (x === '{0}' ? f.v : x ? <Text key={i} style={{ fontSize: 15, fontWeight: '700', letterSpacing: 0 }}>{x}</Text> : null))}
                </Text>
                <Text style={[onPhoto, { fontSize: 14, lineHeight: 18, fontWeight: '600' }]} maxFontSizeMultiplier={1.25}>{f.l}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
          <PressableBounce scaleTo={0.95} accessibilityRole="button" onPress={go} style={[st.btn, { backgroundColor: '#E8501A' }]}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.2}>{t('See the hotel')}</Text>
          </PressableBounce>
          {film ? (
            <PressableBounce scaleTo={0.95} accessibilityRole="button" accessibilityLabel={t('Watch our film')} onPress={() => { lightImpact(); openExternalUrl(film); }} style={[st.btn, { backgroundColor: '#FFFFFF' }]}>
              <View style={st.play}><Ionicons name="play" size={11} color="#FFFFFF" /></View>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#1B1A17' }} maxFontSizeMultiplier={1.2}>{t('Film')}</Text>
            </PressableBounce>
          ) : null}
          <PressableBounce scaleTo={0.9} accessibilityRole="button" accessibilityLabel={t(saved ? 'Manage trip shortlists' : 'Save to shortlist')} onPress={onHeart} style={[st.round, { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF' }]}>
            <Ionicons name={saved ? 'heart' : 'heart-outline'} size={23} color={saved ? '#E11D48' : '#1B1A17'} />
          </PressableBounce>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  shade: { position: 'absolute', left: 0, right: 0 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 24, paddingHorizontal: 20 },
  play: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DC2626' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginBottom: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(18,15,13,0.55)' },
});
