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
import { useFS } from '../FlightsScreen';
import { Choice } from '../SimpleHome';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';
import { visitDates } from './PhotoTrips';

const score = (h: Hotel) => computeStayOdds(h).greatStayOdds ?? 0;
const nHotels = (n: number) => (n === 1 ? t('1 hotel') : t('{n} hotels', { n }));
const nNights = (n: number) => (n === 1 ? t('1 night') : t('{n} nights', { n }));
/** a photo trip's hotels share its dates: nights are only said when the hotel was the only one that trip */
const nightsOf = (x: Stay, all: Stay[]) => (all.filter((y) => y.trip === x.trip).length === 1 ? Math.round((Date.parse(x.to) - Date.parse(x.from)) / 86400000) : 0);
const nStays = (n: number) => (n === 1 ? t('1 stay') : t('{n} stays', { n }));
const GOLD = '#E9C77F', CREAM = '#F7EFDD', DARK = '#1D1A16', SOFT = '#5F5547';
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** a hotel's page in the opened passport: its photo, and an ink stamp with its logo, name and nights */
function StampRow({ x, h, nights, onPress }: { x: Stay; h: Hotel; nights: number; onPress: () => void }) {
  const [w, setW] = useState(0);
  const k = [...h.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const ink = ['#1B7A66', '#2450C4', '#6B2F96', '#B3313A', '#96601A'][k % 5];
  const tilt = ((k >> 4) % 7) - 3 || 2;
  const when = visitDates(x);
  const pic = Math.min(230, Math.round(w * 0.42));
  return (
    <Pressable onLayout={(e) => setW(e.nativeEvent.layout.width)} onPress={onPress} accessibilityRole="button" accessibilityLabel={[h.name, h.location, nights ? nNights(nights) : '', when].filter(Boolean).join(', ')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, marginTop: 12, borderRadius: 24, backgroundColor: CREAM, opacity: pressed ? 0.88 : 1 })}>
      <View style={{ width: pic || '42%', alignSelf: 'stretch', minHeight: 132, borderRadius: 16, overflow: 'hidden', backgroundColor: '#E1D5BC' }}>
        <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={FILL} contentFit="cover" cachePolicy="memory-disk" />
      </View>
      <View style={{ flex: 1, minWidth: 0, borderWidth: 2.5, borderColor: ink, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 9, gap: 3, transform: [{ rotate: `${tilt}deg` }] }}>
        <BrandPlate brand={h.brand} hotelId={h.id} height={24} maxWidth={118} style={{ alignSelf: 'center' }} />
        <Text style={{ color: ink, fontSize: 16.5, lineHeight: 20.5, fontWeight: '900', textAlign: 'center' }} numberOfLines={3} maxFontSizeMultiplier={1.25}>{h.name}</Text>
        {nights ? <Text style={{ color: ink, fontSize: 14, fontWeight: '800' }} maxFontSizeMultiplier={1.25}>{nNights(nights).toLocaleUpperCase()}</Text> : null}
        <Text style={{ color: ink, fontSize: 13, lineHeight: 17, fontWeight: '700', textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.25}>{when}</Text>
      </View>
    </Pressable>
  );
}

/** The hotel passport: a card like the flight log, for the places you slept (Oliver 25 Dec) */
export function HotelPassport({ year, openNow }: { year: number | 'all'; /** came from a Hotel passport button elsewhere in the app */ openNow?: boolean }) {
  const { p } = useFS();
  const [w, setW] = useState(0);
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
  const title = shown === 'all' ? t('Hotel passport') : t('Hotel passport {year}', { year: shown });
  const rowH = 208;
  const pics = [...new Set(st.stays.map((x) => x.hotelId))].slice(0, w >= 860 ? 4 : w >= 560 ? 3 : 2);
  const show = () => { lightImpact(); setOpen(true); };
  return (
    <>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <Pressable onPress={show} accessibilityRole="button" accessibilityLabel={`${title}. ${nHotels(st.hotels)}, ${nNights(st.nights)}`} style={({ pressed }) => ({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginTop: 8, marginBottom: 10, opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ color: p.INK, fontSize: 22, lineHeight: 28, fontWeight: '900', letterSpacing: -0.4 }} maxFontSizeMultiplier={1.4}>{title}</Text>
          <Text style={{ color: p.SUB, fontSize: 15, lineHeight: 21, fontWeight: '700' }} maxFontSizeMultiplier={1.4}>{`${nHotels(st.hotels)}, ${nNights(st.nights)}`}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {pics.map((id) => {
            const h = byId.get(id)!;
            const x = st.stays.find((y) => y.hotelId === id)!;
            const n = nightsOf(x, st.stays);
            return (
              <View key={id} style={{ flex: 1, height: rowH }}>
                <Choice dim title={h.name} sub={n ? nNights(n) : visitDates(x)} photo={resolveHotelPhotoSource(h.id, h.thumbnail)} logo={<BrandPlate brand={h.brand} hotelId={h.id} height={16} maxWidth={96} />} onPress={show} />
              </View>
            );
          })}
        </View>
      </View>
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
  const [snap, setSnap] = useState(false);
  const known = useMemo(() => stays.filter((x) => byId.has(x.hotelId)), [stays, byId]);
  const years = useMemo(() => [...new Set(known.map((x) => Number(x.from.slice(0, 4))))].sort((a, b) => b - a), [known]);
  const st = useMemo(() => hotelPassport(known, (id) => { const h = byId.get(id)!; return { id, brand: h.brand, iso: isoForCountry(h.country), score: score(h) }; }, year, brandKey), [known, byId, year]);
  const open = (h: Hotel) => { lightImpact(); onClose(); router.push({ pathname: '/hotel/[id]', params: { id: h.id } } as never); };
  const best = st.best ? byId.get(st.best.id)! : byId.get(st.stays[0]?.hotelId);
  const again = st.again ? byId.get(st.again.id) : null;
  const card = { backgroundColor: CREAM, borderRadius: 24, padding: 16, marginTop: 12 } as const;
  const tiles: [string, number][] = [
    [st.hotels === 1 ? t('Hotel') : t('Hotels'), st.hotels],
    [st.nights === 1 ? t('Night away') : t('Nights away'), st.nights],
    [st.countries.length === 1 ? t('Country') : t('Countries'), st.countries.length],
  ];
  const list = more ? st.stays : st.stays.slice(0, 30);
  const shot = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const share = async () => {
    lightImpact();
    // the picture needs its own green behind it; on the page the green runs through
    setSnap(true);
    await new Promise((f) => setTimeout(f, 80));
    try {
      const uri = await shot.current?.capture?.();
      setSnap(false);
      if (uri) await shareImageFile(uri, { title: t('Hotel passport'), mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      setSnap(false);
      // nothing to share
    }
  };
  const green = { backgroundColor: '#0B4F49', experimental_backgroundImage: 'linear-gradient(to bottom, #14705F 0%, #0B4F49 45%, #06302F 100%)' } as never;
  const round = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' } as const;
  const rowOf = (x: Stay) => <StampRow key={`${x.hotelId}${x.from}`} x={x} h={byId.get(x.hotelId)!} nights={nightsOf(x, st.stays)} onPress={() => open(byId.get(x.hotelId)!)} />;
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={[{ flex: 1 }, green]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 12 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: 4 }}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={8} style={round}><Ionicons name="close" size={24} color="#FFFFFF" /></Pressable>
          <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={t('Share your hotel passport')} hitSlop={8} style={round}><Ionicons name="share-outline" size={22} color="#FFFFFF" /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 + insets.bottom, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
          {years.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {(['all', ...years] as const).map((y) => (
                <Pressable key={y} onPress={() => { lightImpact(); setYear(y); setMore(false); }} accessibilityRole="button" accessibilityState={{ selected: y === year }} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 17, borderRadius: 21, backgroundColor: y === year ? GOLD : 'rgba(255,255,255,0.14)' }}>
                  <Text style={{ color: y === year ? '#0B3F3D' : '#FFFFFF', fontSize: 15.5, fontWeight: '800' }}>{y === 'all' ? t('All time') : y}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {/* the picture people share: the title, the numbers and the first stamps */}
          <ViewShot ref={shot} options={{ format: 'png', quality: 1 }}>
            <View style={[{ paddingHorizontal: 16, paddingBottom: 6 }, snap ? { backgroundColor: '#0F6055', paddingBottom: 18 } : null]}>
              <Text style={{ color: GOLD, fontSize: 34, lineHeight: 42, fontWeight: '900', letterSpacing: -0.7, marginTop: 12 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.3} accessibilityRole="header">{year === 'all' ? t('Hotel passport') : t('Hotel passport {year}', { year })}</Text>
              <View style={{ flexDirection: 'row', marginTop: 8, marginBottom: 4 }}>
                {tiles.map(([k, v]) => (
                  <View key={k} style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 32, lineHeight: 38, fontWeight: '900' }} maxFontSizeMultiplier={1.3}>{v}</Text>
                    <Text style={{ color: '#DCEDE8', fontSize: 15, fontWeight: '700', textAlign: 'center' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{k}</Text>
                  </View>
                ))}
              </View>
              {list.slice(0, 5).map(rowOf)}
            </View>
          </ViewShot>
          <View style={{ paddingHorizontal: 16 }}>
          {list.slice(5).map(rowOf)}
          {st.stays.length > list.length ? (
            <Pressable onPress={() => { lightImpact(); setMore(true); }} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.TILE, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[s.famGoText, { color: p.INK }]}>{t('Show all {n} stays', { n: st.stays.length })}</Text>
            </Pressable>
          ) : null}
          {again && st.again ? (
            <Pressable onPress={() => open(again)} accessibilityRole="button" style={[card, { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14 }]}>
              <Image source={resolveHotelPhotoSource(again.id, again.thumbnail) ?? undefined} style={{ width: 72, height: 72, borderRadius: 16, backgroundColor: '#E7DCC4' }} contentFit="cover" cachePolicy="memory-disk" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: '#B0400F', fontSize: 14, fontWeight: '800' }}>{t('You keep going back')}</Text>
                <Text style={{ color: DARK, fontSize: 16.5, fontWeight: '800', marginTop: 1 }} numberOfLines={2}>{again.name}</Text>
                <Text style={{ color: SOFT, fontSize: 14, marginTop: 1 }}>{nStays(st.again.n)}</Text>
              </View>
            </Pressable>
          ) : null}
          {st.brands.length > 1 ? (
            <View style={card}>
              <Text style={{ color: DARK, fontSize: 19, fontWeight: '900' }}>{t('Brands you stay with')}</Text>
              {st.brands.slice(0, 8).map((b) => (
                <View key={b.brand} accessible accessibilityLabel={`${b.brand}, ${nStays(b.n)}`} style={{ marginTop: 13 }}>
                  <View style={[s.rowBetween, { gap: 12 }]}>
                    {brandLogoSource(b.brand, null) ? <BrandPlate brand={b.brand} height={27} maxWidth={140} style={{ marginLeft: -8 }} /> : <Text style={{ flexShrink: 1, color: DARK, fontSize: 15.5, fontWeight: '700' }} numberOfLines={1}>{b.brand}</Text>}
                    <Text style={{ color: DARK, fontSize: 15.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{b.n}</Text>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: '#E7DCC4', marginTop: 5, overflow: 'hidden' }}>
                    <View style={{ height: 8, borderRadius: 4, width: `${Math.max(4, (b.n / st.brands[0].n) * 100)}%`, backgroundColor: '#1F8A7A' }} />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <Text style={{ color: '#CFE4DE', fontSize: 14, textAlign: 'center', marginTop: 20, lineHeight: 20 }}>{passportUsesCloud() ? t('From the hotels you ticked in your photo trips and your own past trips. Kept on your phone and in your own iCloud.') : t('From the hotels you ticked in your photo trips and your own past trips. It stays on this phone.')}</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
