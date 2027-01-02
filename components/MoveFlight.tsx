import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { airportCountry } from '../lib/airports';
import { cityPhoto, countryPhoto } from '../lib/countryPhotos';
import { readTripMeta, SHOWCASE_ID } from '../lib/demoTrip';
import { isOnlyThisFlight } from '../lib/flightOnlyTrip';
import { tripHoldsMore } from '../lib/tripHolds';
import { moveFlight } from '../lib/flightTrips';
import { lightImpact, mediumImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { daysApart, type ImportTrip } from '../lib/importTrip';
import { importTripsOf } from '../lib/importTripsOf';
import { airportTown } from '../lib/legSlots';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useStayOdds } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { baseHotelId, flightLegKey, legFlights, type TransportLeg, type TripPlanMeta } from '../lib/tripExport';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { goesTo, hotelsNearPlace } from '../lib/tripPlace';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { Modal } from './FadeModal';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { useSwipeAway } from './SwipeAway';
import { stayRange } from './trips/tripFormat';

/**
 * A flight in the wrong trip: pick the right one, or a new one (Oliver, 31 Dec 2026: "there should definitely be an option to move
 * it out of a trip if it does go into the wrong trip by mistake"). The nearest trips in time come first.
 */
export function MoveFlightSheet({ leg, tripId, onClose, onMoved, ask }: { /** straight after adding it: a question, with a way to say no */ ask?: boolean; leg: TransportLeg; tripId: string; onClose: () => void; onMoved: (tripId: string) => void }) {
  const { hotels, tripCollections, allCollections, createTripCollection, deleteTripCollection, makeTripOf } = useStayOdds();
  /** a flight on its own: this puts it in a trip for the first time (Oliver, 1 Jan 2027) */
  const solo = !!allCollections.find((x) => x.id === tripId)?.flightOnly;
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pull = useSwipeAway(onClose, 'y');
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  const [meta, setMeta] = useState<Record<string, TripPlanMeta>>({});
  const covers = useTripCovers();
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  /** straight after adding: new trip, one you have, or neither. The list of trips is the step after (Oliver, 1 Jan 2027: "1 step at a time") */
  const [choosing, setChoosing] = useState(!ask);
  useEffect(() => { void AsyncStorage.getItem('stayodds_trip_plan_meta_v2').catch(() => null).then((raw) => setMeta(readTripMeta(raw))); }, []);
  const day = leg.date ?? '';
  const trips = useMemo(() => {
    const far = (x: ImportTrip) => (day ? daysApart({ from: day, to: day }, x) : 0);
    return importTripsOf(tripCollections.filter((x) => x.id !== SHOWCASE_ID && x.id !== tripId), meta, byId).sort((a, b) => { const x = far(a), y = far(b); return x === y ? 0 : x - y; });
  }, [tripCollections, meta, byId, day, tripId]);
  // the same photo the trip has on every other page: the one somebody chose, else where it goes
  const photos = useMemo(() => new Map(trips.map(({ id }) => {
    const trip = tripCollections.find((x) => x.id === id);
    const stays = (trip?.hotelIds ?? []).map((x) => byId.get(baseHotelId(x))).filter((h): h is Hotel => !!h);
    const goes = stays.length ? null : goesTo(meta[id], trip?.name);
    return [id, (tripCover(covers[id], stays.length ? stays : hotelsNearPlace(hotels, goes), undefined, goes)?.source ?? null) as React.ComponentProps<typeof Image>['source'] | null] as const;
  })), [trips, tripCollections, byId, meta, covers, hotels]);
  const ownTrip = !solo && isOnlyThisFlight(tripCollections.find((x) => x.id === tripId), meta[tripId], flightLegKey(leg), airportTown(leg.fromCode), airportTown(leg.toCode), (l) => legFlights(l).map(flightLegKey));
  const move = async (to: { id: string; name: string } | null) => {
    if (busy) return;
    setBusy(true);
    mediumImpact();
    // it has its own place already: it only has to be called a trip
    if (solo && !to) { makeTripOf(tripId); setDone(`${airportTown(leg.fromCode)} ${t('to')} ${airportTown(leg.toCode)}`); setTimeout(() => onMoved(tripId), 1100); return; }
    const key = flightLegKey(leg);
    const from = airportTown(leg.fromCode), dest = airportTown(leg.toCode);
    const target = to ? tripCollections.find((x) => x.id === to.id) : createTripCollection(`${from} ${t('to')} ${dest}`);
    const old = allCollections.find((x) => x.id === tripId);
    const alone = isOnlyThisFlight(old, meta[tripId], key, from, dest, (l) => legFlights(l).map(flightLegKey)) && !(await tripHoldsMore(tripId));
    const ok = target ? await moveFlight(key, tripId, target, (id) => byId.get(baseHotelId(id))?.name ?? id, (id) => byId.get(baseHotelId(id))).catch(() => false) : false;
    if (!ok || !target) return onClose();
    // a trip that was only ever this flight has nothing left in it
    if (alone) deleteTripCollection(tripId);
    else if (solo) makeTripOf(tripId);
    setDone(target.name);
    setTimeout(() => onMoved(target.id), 1100);
  };
  const land = airportCountry((leg.toCode || '').toUpperCase());
  const padL = 16 + (insets.left > 40 && width < 700 ? insets.left : 0);
  const padR = 16 + (insets.right > 40 && width < 700 ? insets.right : 0);
  const row = (k: string, title: string, sub: string, photo: React.ComponentProps<typeof Image>['source'] | null, fresh: boolean, go: () => void) => (
    <PressableBounce key={k} scaleTo={0.97} onPress={() => { lightImpact(); go(); }} accessibilityRole="button" accessibilityLabel={[title, sub].filter(Boolean).join('. ')} style={[st.row, { backgroundColor: isDark ? '#26211D' : '#FFFFFF' }]}>
      <View style={[st.pic, { backgroundColor: isDark ? '#3A342E' : '#F1E7DA' }]}>{photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : <Ionicons name={fresh ? 'add' : 'airplane-outline'} size={26} color={isDark ? '#FF8B5E' : '#C2410C'} />}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: fresh ? (isDark ? '#FF8B5E' : '#C2410C') : colors.inkPrimary, fontSize: 18, lineHeight: 23, fontWeight: '800' }} numberOfLines={2} maxFontSizeMultiplier={1.3}>{title}</Text>
        {sub ? <Text style={{ color: colors.inkSecondary, fontSize: 15, lineHeight: 20 }} numberOfLines={1} maxFontSizeMultiplier={1.3}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} />
    </PressableBounce>
  );
  return (
    <Modal visible transparent reachesClock animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={st.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
        <Animated.View style={[{ width: Math.min(width, 560) }, pull.style]}>
          <View style={[st.sheet, { backgroundColor: colors.sand, maxHeight: Math.round((height - insets.top) * 0.86), paddingBottom: Math.max(16, Math.min(insets.bottom, 60) + 4) }]}>
            <View {...pull.handlers} style={{ paddingTop: 22, paddingLeft: padL + 4, paddingRight: padR, paddingBottom: 14 }}>
              <View style={[st.handle, { backgroundColor: isDark ? '#5A524A' : '#D8CBB9' }]} />
              <Text style={{ color: colors.inkPrimary, fontSize: 25, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{done ? (solo ? t('Added') : t('Moved')) : ask ? (choosing ? t('Which trip?') : t('Add it to a trip?')) : solo ? t('Add to a trip') : t('Move to which trip?')}</Text>
              <Text style={{ color: colors.inkSecondary, fontSize: 16, lineHeight: 21, marginTop: 2 }} maxFontSizeMultiplier={1.3}>{done || [leg.carrier, t('{from} to {to}', { from: airportTown(leg.fromCode), to: airportTown(leg.toCode) })].filter(Boolean).join(' · ')}</Text>
            </View>
            {done ? (
              <View style={{ alignItems: 'center', paddingVertical: 26 }}><Ionicons name="checkmark-circle" size={64} color={isDark ? '#4ADE80' : '#0F7A5C'} /></View>
            ) : (
              <>
              <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 10, paddingLeft: padL, paddingRight: padR }}>
                {(choosing ? trips : []).map((x) => row(x.id, x.name, x.start ? stayRange(x.start, x.end ?? x.start) : '', photos.get(x.id) ?? null, false, () => void move(x)))}
              </ScrollView>
              {/* always in view, however many trips there are; not for a flight that is already a trip of its own (1 Jan 2027) */}
              {(ownTrip && trips.length) || (ask && choosing) ? null : <View style={{ paddingLeft: padL, paddingRight: padR, gap: 10, paddingTop: trips.length && choosing ? 10 : 0 }}>
                {row('new', t('Make a new trip'), `${airportTown(leg.fromCode)} ${t('to')} ${airportTown(leg.toCode)}`, land && !trips.length ? cityPhoto(leg.toCode) ?? countryPhoto(land) : null, true, () => void move(null))}
                {ask && trips.length ? row('have', t('Add to a trip I have'), trips.length === 1 ? trips[0].name : '', photos.get(trips[0].id) ?? null, false, () => (trips.length === 1 ? void move(trips[0]) : setChoosing(true))) : null}
              </View>}
              {ask ? (
                <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); onClose(); }} accessibilityRole="button" accessibilityLabel={t('Keep it on its own')} style={{ minHeight: 58, marginTop: 10, marginLeft: padL, marginRight: padR, borderRadius: 22, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 18.5, lineHeight: 24, fontWeight: '900', textAlign: 'center' }} maxFontSizeMultiplier={1.3}>{t('Keep it on its own')}</Text>
                </PressableBounce>
              ) : null}
              </>
            )}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(10,6,4,0.55)' },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' },
  handle: { position: 'absolute', top: 10, alignSelf: 'center', width: 44, height: 5, borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 76, paddingLeft: 10, paddingRight: 14, paddingVertical: 10, borderRadius: 22 },
  pic: { width: 78, height: 56, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
