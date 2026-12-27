import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image as RNImage, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { canReadPhotoPlaces, canReadPlacesFromFiles, readPhotoPlaces } from '../../lib/bookingImportNative';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { makeCountryAt } from '../../lib/countryAt';
import { COUNTRY_SHAPES } from '../../lib/countryShapes';
import { FLAG_IMAGES } from '../../lib/flagImages';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { savePastPlaces, usePastPlaces, type SavedVisit } from '../../lib/pastPlaces';
import { getHomeTimeZone } from '../../lib/homeTime';
import { mergeVisits, visitsFromPhotos } from '../../lib/photoTrips';
import { ZONE_COUNTRY } from '../../lib/zoneCountry';
import { countryName, flagEmoji } from '../../lib/regionFlags';
import { useStayOdds } from '../../lib/store';
import { Ionicons } from '../../lib/SystemIcon';
import { Text } from '../../lib/TText';
import { BrandPlate } from '../BrandPlate';
import { useFS } from '../FlightsScreen';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "3 to 12 Mar 2019", "28 Feb to 4 Mar 2019", "3 Mar 2019" */
export function visitDates(v: { from: string; to: string }): string {
  const [ay, am, ad] = v.from.split('-').map(Number);
  const [by, bm, bd] = v.to.split('-').map(Number);
  const end = `${bd} ${t(MONTHS[bm - 1])} ${by}`;
  if (v.from === v.to) return end;
  return t('{a} to {b}', { a: ay !== by ? `${ad} ${t(MONTHS[am - 1])} ${ay}` : am !== bm ? `${ad} ${t(MONTHS[am - 1])}` : String(ad), b: end });
}
const nTrips = (n: number) => (n === 1 ? t('1 trip') : t('{n} trips', { n }));

/** The row on the Passport: looks through your photos for past trips, or opens the ones you kept */
export function PhotoTripsRow({ home }: { home: string | null }) {
  const { s, p } = useFS();
  const { hotels } = useStayOdds();
  const kept = usePastPlaces();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<SavedVisit[] | null>(null);
  const [open, setOpen] = useState(false);
  if (!canReadPhotoPlaces() && !kept.length) return null;
  const look = async (fromFiles = false) => {
    if (busy || !canReadPhotoPlaces()) return;
    setBusy(true);
    const r = await readPhotoPlaces(fromFiles);
    if (r.status === 'denied') {
      setBusy(false);
      Alert.alert(t('StayOdds cannot see your photos'), t('Allow photos for StayOdds in Settings, then try again. It only reads when and where they were taken, on this phone.'), [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Open Settings'), onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
    if (r.status !== 'ok' && r.status !== 'limited') return setBusy(false);
    // let the spinner draw before the sums
    await new Promise((f) => setTimeout(f, 30));
    // no flights yet to tell where you live: your home clock does. Never guessed from the photos you picked
    const at = home ?? ZONE_COUNTRY[await getHomeTimeZone().catch(() => '')] ?? null;
    const { visits } = visitsFromPhotos(r.points, makeCountryAt(COUNTRY_SHAPES), hotels.map((h) => ({ id: h.id, lat: Number(h.lat), lng: Number(h.lng) })), at, Platform.OS !== 'android');
    setBusy(false);
    const fresh = visits.map((v) => ({ ...v, stayed: [] as string[] }));
    // on Android you pick the photos, so the trips kept before stay as they were
    const all = mergeVisits(kept, fresh);
    if (!r.points.length && r.looked && !fromFiles && canReadPlacesFromFiles()) {
      Alert.alert(t('No trips found'), t('Those photos came without the place they were taken. Photos saved on this phone may still have it.'), [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Choose from files'), onPress: () => void look(true) },
      ]);
      return;
    }
    if (!fresh.length) {
      Alert.alert(t('No trips found'), r.points.length ? t('All the places in your photos are at home.') : t('Your photos do not say where they were taken.'));
      return;
    }
    setFound(all);
    setOpen(true);
  };
  const start = () => {
    lightImpact();
    if (Platform.OS !== 'android') return void look();
    Alert.alert(t('Pick photos from your trips'), canReadPlacesFromFiles() ? t('Pick a few from each trip. If Android asks, let StayOdds see where they were taken. They stay on your phone.') : t('Hold one photo, then tap a few from each trip. StayOdds reads only when and where they were taken. They stay on your phone.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Pick photos'), onPress: () => void look() },
    ]);
  };
  const countries = new Set(kept.map((v) => v.country)).size;
  return (
    <>
      <Pressable
        disabled={busy}
        onPress={() => { if (kept.length) { lightImpact(); setFound(null); setOpen(true); } else start(); }}
        accessibilityRole="button"
        accessibilityLabel={`${t('Past trips from your photos')}${kept.length ? `, ${nTrips(kept.length)}` : ''}`}
        style={({ pressed }) => [s.addBar, { opacity: pressed ? 0.75 : 1 }]}
      >
        <View style={[s.addPlus, { backgroundColor: '#C2417C' }]}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="images-outline" size={18} color="#FFFFFF" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.addTitle, { color: p.INK }]}>{busy ? t('Looking through your photos') : t('Past trips from your photos')}</Text>
          <Text style={s.small}>{kept.length ? `${nTrips(kept.length)} · ${countries === 1 ? t('1 country') : t('{n} countries', { n: countries })}` : t('Finds the countries you have been to. Photos stay on your phone.')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={p.SUB} />
      </Pressable>
      {open ? <PhotoTripsSheet start={found ?? kept} isNew={!!found} onAgain={canReadPhotoPlaces() ? () => { setOpen(false); setTimeout(start, 450); } : undefined} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PhotoTripsSheet({ start, isNew, onAgain, onClose }: { start: SavedVisit[]; isNew: boolean; onAgain?: () => void; onClose: () => void }) {
  const { s, p } = useFS();
  const insets = useSafeAreaInsets();
  const { hotels } = useStayOdds();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  const [list, setList] = useState(start);
  const change = (next: SavedVisit[]) => {
    setList(next);
    // the ones already kept change at once; new ones wait for the button
    if (!isNew) void savePastPlaces(next);
  };
  const toggle = (v: SavedVisit, id: string) => {
    lightImpact();
    change(list.map((x) => (x.id === v.id ? { ...x, stayed: x.stayed.includes(id) ? x.stayed.filter((y) => y !== id) : [...x.stayed, id] } : x)));
  };
  const countries = new Set(list.map((v) => v.country)).size;
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={['right', 'left']} mode="padding" style={{ flex: 1, backgroundColor: p.BG }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 20 + (Platform.OS === 'android' ? insets.top : 0), paddingBottom: (isNew ? 120 : 40) + insets.bottom, maxWidth: 680, width: '100%', alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: p.INK, fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.6 }}>{t('Trips from your photos')}</Text>
              <Text style={{ color: p.SUB, fontSize: 15.5, fontWeight: '600', marginTop: 4, lineHeight: 21 }}>
                {`${nTrips(list.length)} · ${countries === 1 ? t('1 country') : t('{n} countries', { n: countries })}. ${t('Tap a hotel if you stayed there.')}`}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: p.TILE }}>
              <Ionicons name="close" size={22} color={p.INK} />
            </Pressable>
          </View>
          {list.map((v) => {
            const near = v.hotelIds.map((id) => byId.get(id)).filter((h): h is NonNullable<typeof h> => !!h);
            return (
              <View key={v.id} style={{ marginTop: 14, padding: 16, borderRadius: 24, backgroundColor: p.CARD, borderWidth: 1, borderColor: p.LINE }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
                  {FLAG_IMAGES[v.country] ? <RNImage source={{ uri: FLAG_IMAGES[v.country] }} style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' }} /> : <Text allowFontScaling={false} style={{ fontSize: 32 }}>{flagEmoji(v.country)}</Text>}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: p.INK, fontSize: 18, fontWeight: '800' }} numberOfLines={2}>{t(countryName(v.country))}</Text>
                    <Text style={{ color: p.SUB, fontSize: 14.5, fontWeight: '600', marginTop: 1 }}>{visitDates(v)}</Text>
                  </View>
                  <Pressable onPress={() => { lightImpact(); change(list.filter((x) => x.id !== v.id)); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${t('Remove')}, ${t(countryName(v.country))}, ${visitDates(v)}`} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="trash-outline" size={19} color={p.SUB} />
                  </Pressable>
                </View>
                {near.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 14 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, ...(near.length === 1 ? { flexGrow: 1 } : null) }}>
                    {near.map((h) => {
                      const on = v.stayed.includes(h.id);
                      return (
                        <Pressable key={h.id} onPress={() => toggle(v, h.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${h.name}. ${t('Did you stay here?')}`} style={({ pressed }) => ({ ...(near.length === 1 ? { flex: 1 } : { width: 196 }), borderRadius: 18, overflow: 'hidden', backgroundColor: p.TILE, borderWidth: 2, borderColor: on ? '#1B8A5A' : p.LINE, opacity: pressed ? 0.8 : 1 })}>
                          <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) ?? undefined} style={{ width: '100%', height: near.length === 1 ? 150 : 104 }} contentFit="cover" cachePolicy="memory-disk" />
                          <BrandPlate brand={h.brand} hotelId={h.id} style={{ position: 'absolute', top: 8, left: 8 }} />
                          <View style={{ padding: 11, gap: 5 }}>
                            <Text style={{ color: p.INK, fontSize: 14.5, fontWeight: '800' }} numberOfLines={2}>{h.name}</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={19} color={on ? '#1B8A5A' : p.SUB} />
                              <Text style={{ color: on ? p.INK : p.SUB, fontSize: 14, fontWeight: '700' }}>{on ? t('Stayed here') : t('Did you stay here?')}</Text>
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </View>
            );
          })}
          {!isNew && onAgain ? (
            <Pressable onPress={onAgain} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: p.TILE, marginTop: 16, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={[s.famGoText, { color: p.INK }]}>{t('Look through my photos again')}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
        {isNew && list.length ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 14 + insets.bottom, backgroundColor: p.BG, borderTopWidth: 1, borderTopColor: p.LINE }}>
            <Pressable onPress={() => { lightImpact(); void savePastPlaces(list).then(onClose); }} accessibilityRole="button" style={({ pressed }) => [s.famGo, { backgroundColor: '#E8501C', marginTop: 0, maxWidth: 648, width: '100%', alignSelf: 'center', opacity: pressed ? 0.8 : 1 }]}>
              <Text style={[s.famGoText, { color: '#FFFFFF' }]}>{t('Add {trips} to my Passport', { trips: nTrips(list.length) })}</Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
