/**
 * What is round one hotel: the well-known sights, the beach, the town, shops and the airport, each with its distance (Oliver,
 * 27 Dec 2026: "what's nearby? You need to give a bit more information"). The same places as Compare's map, and a tap opens
 * that map on the place.
 */
import { isWhereYouAre } from '../lib/whereYouAre';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { knownSights, type AroundPlace } from '../lib/aroundYou';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { ISLAND_USE, privateIslands } from '../lib/privateIslands';
import { distanceKm } from '../lib/nearby';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { AroundHotelMap, dist, KIND, KindIcon, useRows } from './CompareMapSheet';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { PhotoViewerModal } from './PhotoViewerModal';
import { SmoothShade } from './SmoothShade';
import { HotelLine } from './HotelLine';

/** The best-known sight, for the Nearby photo; null while it is being looked up and where there is none. */
export function useTopSights(hotel: Hotel, on: boolean): AroundPlace[] {
  const [got, setGot] = useState<{ id: string; list: AroundPlace[] } | null>(null);
  useEffect(() => {
    if (!on || !Number.isFinite(hotel.lat) || !Number.isFinite(hotel.lng) || !(hotel.lat || hotel.lng)) return undefined;
    let live = true;
    knownSights({ lat: hotel.lat, lng: hotel.lng })
      .then((list) => live && setGot({ id: hotel.id, list }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hotel.id, hotel.lat, hotel.lng, on]);
  const own: AroundPlace[] = privateIslands(hotel).map((x) => ({ id: `island:${x.name}`, name: x.name, about: null, photo: x.photo ?? '', lat: x.at?.lat ?? hotel.lat, lng: x.at?.lng ?? hotel.lng, km: x.km ?? NaN, url: '' }));
  return [...own, ...(got?.id === hotel.id ? got.list : [])].filter((x) => !isWhereYouAre(x.name, hotel));
}

export const awayText = (km: number) => t('{distance} away', { distance: dist(km) });

export function NearbyPlaces({ hotel, light = false, above }: { hotel: Hotel; /** the place whose photo already heads the page, not shown again under it */ above?: string; /** on the long hotel page: the sights and the airport only, so scrolling past asks for little; the map has the rest */ light?: boolean }) {
  const { colors, isDark } = useThemeColors();
  const one = useMemo(() => [hotel], [hotel]);
  const { rows, loading, failed, retry } = useRows(one, !light);
  const known = useTopSights(hotel, light);
  const [w, setW] = useState(0);
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  const [open, setOpen] = useState<{ pick: string | null } | null>(null);
  const line = isDark ? '#342B24' : '#E6D6C5';
  const shown = rows.filter((r) => r.km[0] != null && !(r.kind === 'sight' && isWhereYouAre(r.place?.name ?? '', hotel)));
  const sights = light
    ? known.filter((x) => !x.id.startsWith('island:')).map((x) => ({ id: `sight:${x.id}`, place: { lat: x.lat, lng: x.lng, name: x.name }, photo: x.photo, km: [x.km] as (number | null)[] }))
    : shown.filter((r) => r.kind === 'sight');
  // a sight without a photo is a line like the rest, not an empty picture
  const islands = privateIslands(hotel).filter((x) => `island:${x.name}` !== above);
  // the island that heads the page: our other pictures of it, under its big one (Oliver, 29 Dec 2026: "it is beautiful")
  const headed = privateIslands(hotel).find((x) => `island:${x.name}` === above);
  const album = headed?.photos ?? [];
  // hotels we have been to within a boat trip or a drive (Oliver, 27 Dec 2026: the two Gili Islands reviews by The Sira)
  const { hotels } = useStayOdds();
  const reviewed = useMemo(
    () =>
      hotels
        .filter((h) => h.id !== hotel.id && (h.lat || h.lng) && computeStayOdds(h).visited)
        .map((h) => ({ h, km: distanceKm(hotel, h) }))
        .filter((x) => x.km <= 30)
        .sort((a, b) => a.km - b.km)
        .slice(0, 4),
    [hotels, hotel],
  );
  // each one belongs to the sight it is nearest to, so "2 hotels we reviewed" sits on the Gili Islands photo
  const count: Record<string, number> = {};
  for (const { h } of reviewed) {
    const s = sights.map((r) => ({ id: r.id, km: distanceKm(h, r.place!) })).sort((a, b) => a.km - b.km)[0];
    if (s && s.km <= 4) count[s.id] = (count[s.id] ?? 0) + 1;
  }
  const pictured = sights.filter((r) => r.photo && r.id !== `sight:${above}`);
  const plain = sights.filter((r) => !r.photo).slice(0, 4).map((r) => ({ ...r, kind: 'sight' as const, own: undefined }));
  const rest = [...plain, ...shown.filter((r) => r.kind !== 'sight' && r.kind !== 'island')];
  const across = w >= 760 ? 4 : w >= 520 ? 3 : 2;
  const cell = Math.floor((w - 10 * (across - 1)) / across);
  // whole lines only, so the last one never ends in a hole
  const pics = pictured.slice(0, pictured.length >= across ? Math.floor(Math.min(pictured.length, 8) / across) * across : pictured.length);
  const see = (pick: string | null) => {
    lightImpact();
    setOpen({ pick });
  };
  return (
    <View style={{ gap: 12 }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 }}>
        <Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{t('Around the hotel')}</Text>
        <PressableBounce scaleTo={0.95} onPress={() => see(null)} accessibilityRole="button" style={st.map}>
          <Ionicons name="map" size={17} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{t('See it on the map')}</Text>
        </PressableBounce>
      </View>
      {w && headed && album.length > 1 ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {album.slice(1).map((uri, i) => (
            <PressableBounce key={uri} scaleTo={0.97} wrapStyle={{ flex: 1 }} onPress={() => { lightImpact(); setPhotoAt(i + 1); }} accessibilityRole="imagebutton" accessibilityLabel={`${headed.name}, ${t('Photos')} ${i + 2}`} style={{ height: w >= 640 ? 230 : 190, borderRadius: 20, overflow: 'hidden', backgroundColor: line }}>
              <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: '62%', left: '50%' }} cachePolicy="memory-disk" transition={200} />
            </PressableBounce>
          ))}
          <PhotoViewerModal photos={album} start={photoAt} name={headed.name} onClose={() => setPhotoAt(null)} />
        </View>
      ) : null}
      {w && islands.length ? (
        <View style={{ flexDirection: w >= 640 ? 'row' : 'column', gap: 10 }}>
          {islands.map((x) => (
            <PressableBounce key={x.name} scaleTo={0.98} wrapStyle={w >= 640 ? { flex: 1 } : undefined} onPress={() => see(x.at ? `island:${x.name}` : null)} accessibilityRole="button" accessibilityLabel={[x.name, t(ISLAND_USE[x.use]), x.km == null ? '' : awayText(x.km)].filter(Boolean).join(', ')} style={{ minHeight: x.photo ? 200 : 108, flexDirection: 'row', alignItems: x.photo ? 'flex-end' : 'center', gap: 14, padding: 16, borderRadius: 20, overflow: 'hidden', backgroundColor: '#0B6E80', experimental_backgroundImage: 'linear-gradient(100deg, #0A4F66 0%, #0B7285 55%, #14919B 100%)' }}>
              {x.photo ? (
                <>
                  <Image source={{ uri: x.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} />
                  <SmoothShade stops={[[0, 0], [0.3, 0.05], [0.75, 0.62], [1, 0.82]]} />
                </>
              ) : null}
              {/* a boat until there is a real photo of the island itself: none of the hotels' own pictures shows it */}
              {x.photo ? null : <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}><Ionicons name="boat" size={28} color="#0A4F66" /></View>}
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 23, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4 }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>{x.name}</Text>
                <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '600' }} maxFontSizeMultiplier={1.25}>{[t(ISLAND_USE[x.use]), x.km == null ? '' : awayText(x.km)].filter(Boolean).join(' · ')}</Text>
              </View>
            </PressableBounce>
          ))}
        </View>
      ) : null}
      {w && pics.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {pics.map((r) => (
            <PressableBounce key={r.id} scaleTo={0.97} onPress={() => see(r.id)} accessibilityRole="button" accessibilityLabel={`${r.place!.name}, ${awayText(r.km[0]!)}`} style={{ width: pics.length < across ? Math.floor((w - 10 * (pics.length - 1)) / pics.length) : cell, height: 156, borderRadius: 20, overflow: 'hidden', backgroundColor: '#2A221D', justifyContent: 'flex-end' }}>
              <Image source={{ uri: r.photo! }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={200} />
              <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 35%, rgba(0,0,0,0.78) 100%)' }]} />
              <View style={{ padding: 12 }}>
                <Text style={st.name} numberOfLines={2} maxFontSizeMultiplier={1.2}>{r.place!.name}</Text>
                <Text style={st.away} numberOfLines={1} maxFontSizeMultiplier={1.2}>{awayText(r.km[0]!)}</Text>
                {count[r.id] ? <Text style={st.away} numberOfLines={2} maxFontSizeMultiplier={1.2}>{count[r.id] === 1 ? t('1 hotel we reviewed') : t('{n} hotels we reviewed', { n: count[r.id] })}</Text> : null}
              </View>
            </PressableBounce>
          ))}
        </View>
      ) : null}
      {w ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {rest.map((r, i) => {
            const k = KIND[r.kind];
            // two to a line where there is room; an odd one at the end takes the whole line
            const half = w >= 520 && !(rest.length % 2 && i === rest.length - 1);
            return (
              <PressableBounce key={r.id} scaleTo={0.98} onPress={() => see(r.id)} accessibilityRole="button" style={{ width: half ? Math.floor((w - 10) / 2) : w, minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: line, backgroundColor: colors.bgWhite }}>
                <KindIcon kind={r.kind} size={19} style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 17, lineHeight: 21, fontWeight: '800', color: colors.inkPrimary }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{r.place?.name ?? r.own?.[0]?.name}</Text>
                  <Text style={{ fontSize: 15, lineHeight: 20, color: colors.inkSecondary }} maxFontSizeMultiplier={1.3}>{t(k.label)}</Text>
                </View>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.2}>{dist(r.km[0]!)}</Text>
              </PressableBounce>
            );
          })}
        </View>
      ) : null}
      {loading ? (
        <View style={st.wait}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.inkSecondary, fontSize: 15 }}>{t('Finding the town, shops and sights')}</Text></View>
      ) : failed ? (
        <PressableBounce onPress={retry} accessibilityRole="button" style={st.wait}><Ionicons name="refresh" size={17} color={colors.accent} /><Text style={{ color: colors.inkPrimary, fontSize: 15, fontWeight: '700', flexShrink: 1 }}>{t("Some places didn't load. Tap to try again")}</Text></PressableBounce>
      ) : null}
      {w && reviewed.length ? (
        <View style={{ gap: 10, marginTop: 6 }}>
          <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{t("Hotels we've reviewed nearby")}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {reviewed.map((x, i) => (
              <HotelLine key={x.h.id} hotel={x.h} sub={awayText(x.km)} width={w >= 520 && !(reviewed.length % 2 && i === reviewed.length - 1) ? Math.floor((w - 10) / 2) : w} />
            ))}
          </View>
        </View>
      ) : null}
      <Text style={{ color: colors.inkSecondary, fontSize: 12.5, lineHeight: 17 }}>{t('Distances are in a straight line, so the drive is a little longer. Places from OpenStreetMap and Wikipedia.')}</Text>
      <AroundHotelMap hotel={hotel} open={Boolean(open)} pick={open?.pick} onClose={() => setOpen(null)} />
    </View>
  );
}

const st = StyleSheet.create({
  map: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 22, backgroundColor: '#E8501A' },
  name: { color: '#FFFFFF', fontSize: 17, lineHeight: 21, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  away: { color: '#FFFFFF', fontSize: 15, lineHeight: 19, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  wait: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 12, minHeight: 44 },
});
