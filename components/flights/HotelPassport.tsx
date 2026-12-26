import { useRouter } from 'expo-router';
import { passportUsesCloud } from '../../lib/cloudPassport';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as RNImage, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';
import ViewShot from 'react-native-view-shot';
import { CARD_PHOTO_ASSETS, resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { lightImpact } from '../../lib/haptics';
import { hotelPassport, type Stay } from '../../lib/hotelPassport';
import { t } from '../../lib/i18n';
import { countryName, flagEmoji, isoForCountry } from '../../lib/regionFlags';
import { computeStayOdds } from '../../lib/scoring';
import { shareImageFile } from '../../lib/shareImage';
import { useStayOdds } from '../../lib/store';
import { useStays } from '../../lib/useStays';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { brandKey, brandLogoSource } from '../../lib/widgetSync';
import { BrandPlate } from '../BrandPlate';
import { GlowCard, useFS } from '../FlightsScreen';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';
import { visitDates } from './PhotoTrips';

const score = (h: Hotel) => computeStayOdds(h).greatStayOdds ?? 0;
const nHotels = (n: number) => (n === 1 ? t('1 hotel') : t('{n} hotels', { n }));
const nStays = (n: number) => (n === 1 ? t('1 stay') : t('{n} stays', { n }));
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** The hotel passport: a card like the flight log, for the places you slept (Oliver 25 Dec) */
export function HotelPassport({ year, openNow }: { year: number | 'all'; /** came from a Hotel passport button elsewhere in the app */ openNow?: boolean }) {
  const { s } = useFS();
  const { hotels } = useStayOdds();
  const stays = useStays();
  const [open, setOpen] = useState(false);
  const has = stays.length > 0;
  useEffect(() => {
    // after the page has slid in: a sheet opened during the push is dropped on iPhone
    if (!openNow || !has) return;
    const id = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(id);
  }, [openNow, has]);
  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  const { st, shown } = useMemo(() => {
    const of = (id: string) => { const h = byId.get(id); return h ? { id, brand: h.brand, iso: isoForCountry(h.country), score: score(h) } : undefined; };
    const inYear = hotelPassport(stays, of, year, brandKey);
    // no hotels that year: all of them, so your card never hides behind the year you happen to be looking at
    return inYear.hotels || year === 'all' ? { st: inYear, shown: year } : { st: hotelPassport(stays, of, 'all', brandKey), shown: 'all' as const };
  }, [stays, byId, year]);
  // no stays yet: say that it exists and how it fills (Oliver 26 Dec 2026: "people wouldn't realize there's a hotel passport too")
  if (!st.hotels) {
    const teaser = hotels.filter((h) => CARD_PHOTO_ASSETS[h.id]).sort((a, b) => score(b) - score(a)).slice(0, 3);
    return (
      <View style={{ borderRadius: 26, overflow: 'hidden', backgroundColor: '#0E5E57' }}>
        <View style={{ flexDirection: 'row', height: 120, gap: 3 }}>
          {teaser.map((h) => <Image key={h.id} source={CARD_PHOTO_ASSETS[h.id]} style={{ flex: 1, height: 120 }} contentFit="cover" />)}
        </View>
        <View style={{ padding: 18 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 21, lineHeight: 26, fontWeight: '900' }}>{t('Your hotel passport')}</Text>
          <Text style={{ color: '#FFFFFF', fontSize: 15.5, lineHeight: 21, marginTop: 4 }}>{t('Every hotel you stay in goes on one card, with your nights, countries and favourite brands. Your trips add to it by themselves, or find past stays from your photos below.')}</Text>
        </View>
      </View>
    );
  }
  const pics = [...new Set(st.stays.map((x) => x.hotelId))].map((id) => byId.get(id)!).sort((a, b) => score(b) - score(a)).slice(0, 3);
  const title = shown === 'all' ? t('Hotel passport') : t('Hotel passport {year}', { year: shown });
  const share = async () => {
    lightImpact();
    try {
      const uri = await shot.current?.capture?.();
      if (uri) await shareImageFile(uri, { title: t('Hotel passport'), mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      // nothing to share
    }
  };
  const stat = (label: string, value: string, flex: object) => (
    <View style={flex}>
      <View style={{ height: 18, justifyContent: 'center' }}><Text style={s.logLabel} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{label.toLocaleUpperCase()}</Text></View>
      <Text style={s.logBig} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{value}</Text>
    </View>
  );
  const logos = st.brands.filter((b) => brandLogoSource(b.brand, null)).slice(0, 5);
  return (
    <>
      <ViewShot ref={shot} options={{ format: 'png', quality: 1 }}>
        <Pressable onPress={() => { lightImpact(); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`${title}. ${nHotels(st.hotels)}`} style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}>
          <GlowCard light="#1F8A7A" base="#0E5E57" deep="#062E33" style={{ padding: 0 }}>
            <View style={{ flexDirection: 'row', height: 158, gap: 3 }}>
              {pics.map((h, i) => (
                <View key={h.id} style={{ flex: i === 0 && pics.length > 1 ? 1.5 : 1, backgroundColor: '#0B3F3D' }}>
                  <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />
                  <BrandPlate brand={h.brand} hotelId={h.id} height={12} maxWidth={58} style={{ position: 'absolute', top: 10, left: i === 0 ? 14 : 8 }} />
                </View>
              ))}
              <View pointerEvents="none" style={[FILL, { experimental_backgroundImage: 'linear-gradient(to bottom, rgba(14,94,87,0) 45%, rgba(12,82,77,0.95) 100%)' } as never]} />
            </View>
            <View style={{ padding: 20, paddingTop: 8 }}>
              <View style={s.rowBetween}>
                <Text style={[s.logTitle, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>{title.toLocaleUpperCase()}</Text>
                <Pressable onPress={share} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Share your hotel passport')}>
                  <Ionicons name="share-outline" size={22} color="#FFFFFF" />
                </Pressable>
              </View>
              <View style={[s.logGrid, { marginTop: 12 }]}>
                {stat(st.hotels === 1 ? t('Hotel') : t('Hotels'), String(st.hotels), { flex: 1 })}
                {stat(st.nights === 1 ? t('Night') : t('Nights'), String(st.nights), { flex: 1.25 })}
                {stat(st.countries.length === 1 ? t('Country') : t('Countries'), String(st.countries.length), { flex: 1.1 })}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 16 }}>
                <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {logos.map((b) => <BrandPlate key={b.brand} brand={b.brand} height={18} maxWidth={84} />)}
                </View>
                <Text style={[s.flagBrand, { alignSelf: 'flex-end' }]}>StayOdds</Text>
              </View>
            </View>
          </GlowCard>
        </Pressable>
      </ViewShot>
      {open ? <HotelPassportSheet stays={stays} first={shown} byId={byId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function HotelPassportSheet({ stays, first, byId, onClose }: { stays: Stay[]; first: number | 'all'; byId: Map<string, Hotel>; onClose: () => void }) {
  const { s, p } = useFS();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [year, setYear] = useState<number | 'all'>(first);
  const [more, setMore] = useState(false);
  const known = useMemo(() => stays.filter((x) => byId.has(x.hotelId)), [stays, byId]);
  const years = useMemo(() => [...new Set(known.map((x) => Number(x.from.slice(0, 4))))].sort((a, b) => b - a), [known]);
  const st = useMemo(() => hotelPassport(known, (id) => { const h = byId.get(id)!; return { id, brand: h.brand, iso: isoForCountry(h.country), score: score(h) }; }, year, brandKey), [known, byId, year]);
  const open = (h: Hotel) => { lightImpact(); onClose(); router.push({ pathname: '/hotel/[id]', params: { id: h.id } } as never); };
  const best = st.best ? byId.get(st.best.id)! : byId.get(st.stays[0]?.hotelId);
  const again = st.again ? byId.get(st.again.id) : null;
  const card = { backgroundColor: p.CARD, borderRadius: 24, borderWidth: 1, borderColor: p.LINE, padding: 18, marginTop: 14 } as const;
  const tiles: [string, number][] = [
    [st.hotels === 1 ? t('Hotel') : t('Hotels'), st.hotels],
    [st.nights === 1 ? t('Night away') : t('Nights away'), st.nights],
    [st.countries.length === 1 ? t('Country') : t('Countries'), st.countries.length],
  ];
  const list = more ? st.stays : st.stays.slice(0, 30);
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: p.BG }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 16 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 40 + insets.bottom, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
          <View style={{ height: 220, borderRadius: 26, overflow: 'hidden', backgroundColor: '#0B3F3D', justifyContent: 'flex-end' }}>
            {best ? <Image source={resolveHotelPhotoSource(best.id, best.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <View style={[FILL, { experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.05) 25%, rgba(0,0,0,0.78) 100%)' } as never]} />
            <View style={{ padding: 18 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: -0.5 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.3}>{t('Hotel passport')}</Text>
              {best && st.best ? <Text style={{ color: 'rgba(255,255,255,0.94)', fontSize: 14.5, fontWeight: '700', marginTop: 2 }} numberOfLines={4} maxFontSizeMultiplier={1.3}>{t('Your best stay: {hotel}, {n}%', { hotel: best.name, n: st.best.score })}</Text> : null}
            </View>
            {best ? <BrandPlate brand={best.brand} hotelId={best.id} height={16} maxWidth={92} style={{ position: 'absolute', top: 14, left: 14 }} /> : null}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={10} style={{ position: 'absolute', top: 12, right: 12, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,14,10,0.62)' }}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
          {years.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {(['all', ...years] as const).map((y) => (
                <Pressable key={y} onPress={() => { lightImpact(); setYear(y); setMore(false); }} accessibilityRole="button" accessibilityState={{ selected: y === year }} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 20, backgroundColor: y === year ? p.INK : p.TILE }}>
                  <Text style={{ color: y === year ? p.BG : p.SUB, fontSize: 15, fontWeight: '800' }}>{y === 'all' ? t('All time') : y}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            {tiles.map(([k, v]) => (
              <View key={k} style={{ flex: 1, backgroundColor: p.CARD, borderRadius: 20, borderWidth: 1, borderColor: p.LINE, paddingVertical: 13, paddingHorizontal: 12 }}>
                <Text style={{ color: p.INK, fontSize: 24, lineHeight: 30, fontWeight: '900', letterSpacing: -0.6 }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{v}</Text>
                <Text style={[s.small, { fontSize: 13, marginTop: 1 }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{k}</Text>
              </View>
            ))}
          </View>
          {again && st.again ? (
            <Pressable onPress={() => open(again)} accessibilityRole="button" style={[card, { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14 }]}>
              <Image source={resolveHotelPhotoSource(again.id, again.thumbnail) ?? undefined} style={{ width: 72, height: 72, borderRadius: 16, backgroundColor: p.TILE }} contentFit="cover" cachePolicy="memory-disk" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: p.CORAL, fontSize: 14, fontWeight: '800' }}>{t('You keep going back')}</Text>
                <Text style={{ color: p.INK, fontSize: 16.5, fontWeight: '800', marginTop: 1 }} numberOfLines={2}>{again.name}</Text>
                <Text style={[s.small, { fontSize: 13.5, marginTop: 1 }]}>{nStays(st.again.n)}</Text>
              </View>
            </Pressable>
          ) : null}
          {st.brands.length ? (
            <View style={card}>
              <Text style={[s.section, { marginLeft: 0 }]}>{t('Brands you stay with')}</Text>
              {st.brands.slice(0, 8).map((b) => (
                <View key={b.brand} accessible accessibilityLabel={`${b.brand}, ${nStays(b.n)}`} style={{ marginTop: 13 }}>
                  <View style={[s.rowBetween, { gap: 12 }]}>
                    {brandLogoSource(b.brand, null) ? <BrandPlate brand={b.brand} height={27} maxWidth={140} style={{ marginLeft: -8 }} /> : <Text style={{ flexShrink: 1, color: p.INK, fontSize: 15.5, fontWeight: '700' }} numberOfLines={1}>{b.brand}</Text>}
                    <Text style={{ color: p.INK, fontSize: 15.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{b.n}</Text>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: p.TILE, marginTop: 5, overflow: 'hidden' }}>
                    <View style={{ height: 8, borderRadius: 4, width: `${Math.max(4, (b.n / st.brands[0].n) * 100)}%`, backgroundColor: '#1F8A7A' }} />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <View style={[s.rowBetween, { marginTop: 24, marginBottom: 4 }]}>
            <Text style={s.section}>{t('Where you stayed')}</Text>
            <Text style={[s.small, { fontWeight: '700' }]}>{nStays(st.stays.length)}</Text>
          </View>
          {list.map((x) => {
            const h = byId.get(x.hotelId)!;
            const iso = isoForCountry(h.country);
            const n = score(h);
            return (
              <Pressable key={`${x.hotelId}${x.from}`} onPress={() => open(h)} accessibilityRole="button" accessibilityLabel={`${h.name}, ${h.location}, ${visitDates(x)}`} style={({ pressed }) => ({ marginTop: 12, borderRadius: 22, overflow: 'hidden', backgroundColor: p.CARD, borderWidth: 1, borderColor: p.LINE, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ height: 136, backgroundColor: p.TILE }}>
                  <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />
                  <BrandPlate brand={h.brand} hotelId={h.id} style={{ position: 'absolute', top: 10, left: 10 }} />
                  {n ? <View style={{ position: 'absolute', top: 10, right: 10, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}><Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' }}>{n}%</Text></View> : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13 }}>
                  {iso ? (FLAG_IMAGES[iso] ? <RNImage source={{ uri: FLAG_IMAGES[iso] }} style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' }} accessibilityLabel={t(countryName(iso))} /> : <Text allowFontScaling={false} style={{ fontSize: 25 }}>{flagEmoji(iso)}</Text>) : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: p.INK, fontSize: 16, fontWeight: '800' }} numberOfLines={2}>{h.name}</Text>
                    <Text style={[s.small, { fontSize: 13.5, marginTop: 1 }]}>{visitDates(x)}</Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
          {st.stays.length > list.length ? (
            <Pressable onPress={() => { lightImpact(); setMore(true); }} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.TILE, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[s.famGoText, { color: p.INK }]}>{t('Show all {n} stays', { n: st.stays.length })}</Text>
            </Pressable>
          ) : null}
          <Text style={[s.small, { textAlign: 'center', marginTop: 20, lineHeight: 18 }]}>{passportUsesCloud() ? t('From the hotels you ticked in your photo trips and your own past trips. Kept on your phone and in your own iCloud.') : t('From the hotels you ticked in your photo trips and your own past trips. It stays on this phone.')}</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
