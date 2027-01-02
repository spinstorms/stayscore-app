import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { airportCountry } from '../lib/airports';
import { cityPhoto, countryPhoto } from '../lib/countryPhotos';
import { readTripMeta } from '../lib/demoTrip';
import { removeFamilyFlight } from '../lib/familyFlights';
import { isOnlyThisFlight } from '../lib/flightOnlyTrip';
import { tripHoldsMore } from '../lib/tripHolds';
import { cachedLiveFlight, legEnds } from '../lib/flightStatus';
import { removeFlightFromTrips } from '../lib/flightTrips';
import { lightImpact } from '../lib/haptics';
import { archiveFlight, homeFlightsChanged } from '../lib/homeArchive';
import { t } from '../lib/i18n';
import { airportTown } from '../lib/legSlots';
import { removePastFlight } from '../lib/pastFlights';
import { planePhotos } from '../lib/planePhotos';
import { useSafeAreaInsets } from '../lib/safeArea';
import { useStayOdds } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { flightLegKey, legFlights, type TransportLeg } from '../lib/tripExport';
import { Text } from '../lib/TText';
import { Modal } from './FadeModal';
import { PressableBounce } from './Motion';
import { MoveFlightSheet } from './MoveFlight';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { useSwipeAway } from './SwipeAway';

const WEB = Platform.OS === 'web';
const IOS = Platform.OS === 'ios';

/** what a flight needs to be deleted: in a trip, on its own (logId) or a family member's (familyId) */
export type DeletableFlight = { key: string; leg: TransportLeg; tripId: string; tripName: string; logId?: string; familyId?: string };

/** web has no Alert buttons: the browser's own confirm */
export function askDelete(title: string, body: string, yes: string, onYes: () => void) {
  if (WEB) {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${body}`)) onYes();
    return;
  }
  Alert.alert(title, body, [
    { text: t('Cancel'), style: 'cancel' },
    { text: yes, style: 'destructive', onPress: onYes },
  ]);
}


/** the one way a flight is deleted: the swipe, the button on its card and the one under Edit all ask the same thing */
export function useDeleteFlight() {
  const { allCollections: tripCollections, deleteTripCollection, makeTripOf } = useStayOdds();
  return async (f: DeletableFlight, done: () => void) => {
    const no = (f.leg.carrier || t('This flight')).toUpperCase();
    const ask = (why: string, go: () => void) => askDelete(t('Delete {flight}?', { flight: no }), why, t('Delete'), go);
    if (f.familyId) return ask(t('{flight} comes off your Family flights and the widget.', { flight: no }), () => void removeFamilyFlight(f.familyId!).then(done));
    if (f.logId) return ask(t('It comes off your flights and your Passport.'), () => void removePastFlight(f.logId!).then(done));
    // a trip that was only ever this flight goes with it, and the question says so
    const trip = tripCollections.find((c) => c.id === f.tripId);
    const meta = readTripMeta(await AsyncStorage.getItem('stayodds_trip_plan_meta_v2').catch(() => null));
    const alone = !!trip && isOnlyThisFlight(trip, meta[trip.id], f.key, airportTown(f.leg.fromCode), airportTown(f.leg.toCode), (l) => legFlights(l).map(flightLegKey)) && !(await tripHoldsMore(trip.id));
    ask(trip?.flightOnly ? t('It comes off Home and your flights.') : alone ? t('The trip {trip} goes too, as nothing else is in it.', { trip: f.tripName }) : t('It comes off {trip} too.', { trip: f.tripName }), () => {
      void removeFlightFromTrips(f.key).then(() => {
        if (alone) deleteTripCollection(trip.id);
        // a flight on its own with plans beside it: the plans stay, where they can be seen
        else if (trip?.flightOnly) makeTripOf(trip.id);
        done();
      });
    });
  };
}


/**
 * Press and hold a flight on Home: archive it (Home only, it stays in Flights and its trip) or delete it, without opening it
 * first (Oliver, 31 Dec 2026). Spread `press` on the card's button and put `sheet` inside the card. The example flight has none.
 */
export function useFlightHold(next: { leg: TransportLeg; tripId: string; demo: boolean }, tripName: string) {
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const remove = useDeleteFlight();
  const { allCollections: all } = useStayOdds();
  if (next.demo || WEB) return { press: {}, sheet: null };
  const { leg, tripId } = next;
  const solo = !!all.find((c) => c.id === tripId)?.flightOnly;
  const key = flightLegKey(leg);
  // the sheet goes first: iOS drops a question asked while a window is still closing
  const then = (go: () => void) => { setOpen(false); setTimeout(go, 320); };
  const archive = () => then(() => void archiveFlight(key, true));
  const del = () => then(() => void remove({ key, leg, tripId, tripName, logId: tripId ? undefined : (leg as { id?: string }).id ?? key }, homeFlightsChanged));
  const press = {
    onLongPress: () => { lightImpact(); setOpen(true); },
    delayLongPress: 380,
    // VoiceOver and TalkBack offer both without a long press
    accessibilityActions: [{ name: 'archive', label: t('Archive') }, { name: 'delete', label: t('Delete this flight') }],
    onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => (e.nativeEvent.actionName === 'archive' ? archive() : e.nativeEvent.actionName === 'delete' ? del() : undefined),
  };
  return { press, sheet: moving ? <MoveFlightSheet leg={leg} tripId={tripId} onClose={() => setMoving(false)} onMoved={() => { setMoving(false); homeFlightsChanged(); }} />
    : open ? <HoldSheet leg={leg} inTrip={!!tripId && !solo} onArchive={archive} onMove={tripId ? () => then(() => setMoving(true)) : undefined} onDelete={del} onClose={() => setOpen(false)} /> : null };
}

function HoldSheet({ leg, inTrip, onArchive, onMove, onDelete, onClose }: { leg: TransportLeg; inTrip: boolean; onArchive: () => void; onMove?: () => void; onDelete: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { colors, isDark } = useThemeColors();
  const pull = useSwipeAway(onClose, 'y');
  const [bad, setBad] = useState(false);
  // the plane the airline really sends (the trip may name another), else the place it flies to, from inside the app
  const plane = bad ? undefined : planePhotos(leg.carrier, cachedLiveFlight(leg.carrier, leg.date, legEnds(leg))?.aircraft ?? leg.aircraft)[0];
  const land = airportCountry((leg.toCode || '').toUpperCase());
  const photo = plane ? { uri: plane.uri } : land ? cityPhoto(leg.toCode) ?? countryPhoto(land) : null;
  const red = isDark ? '#FF9A8A' : '#B3261E';
  const padL = 16 + (insets.left > 40 && width < 700 ? insets.left : 0);
  const padR = 16 + (insets.right > 40 && width < 700 ? insets.right : 0);
  const row = (icon: React.ComponentProps<typeof Ionicons>['name'], title: string, sub: string, ink: string, back: string, go: () => void) => (
    <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); go(); }} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} style={[st.row, { backgroundColor: isDark ? '#26211D' : '#FFFFFF' }]}>
      <View style={[st.icon, { backgroundColor: back }]}><Ionicons name={icon} size={22} color={ink} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: ink, fontSize: 18, lineHeight: 23, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{title}</Text>
        <Text style={{ color: colors.inkSecondary, fontSize: 15, lineHeight: 20 }} maxFontSizeMultiplier={1.3}>{sub}</Text>
      </View>
    </PressableBounce>
  );
  return (
    <Modal visible transparent reachesClock animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={st.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
        <Animated.View style={[{ width: Math.min(width, 560), maxHeight: height - insets.top - 12 }, pull.style]}>
          <View style={[st.sheet, { backgroundColor: colors.sand }]}>
            <View {...pull.handlers} style={{ height: Math.min(190, Math.round(height * 0.3)), backgroundColor: plane ? '#8FB4D8' : '#0C3F69', justifyContent: 'flex-end' }}>
              {photo ? <Image source={photo} onError={plane ? () => setBad(true) : undefined} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={plane ? { top: '35%', left: '50%' } : 'center'} cachePolicy="memory-disk" /> : null}
              <SmoothShade stops={[[0, 0], [0.45, 0.05], [1, 0.85]]} />
              <View style={st.handle} />
              <View style={{ paddingLeft: padL, paddingRight: padR, paddingBottom: 14 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 25, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 }} maxFontSizeMultiplier={1.3} accessibilityRole="header">{t('{from} to {to}', { from: airportTown(leg.fromCode), to: airportTown(leg.toCode) })}</Text>
                {leg.carrier ? <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{leg.carrier}</Text> : null}
              </View>
            </View>
            <View style={{ paddingLeft: padL, paddingRight: padR, paddingTop: 14, paddingBottom: Math.max(16, Math.min(insets.bottom, IOS ? 34 : 60) + 4) /* inside a tab the inset counts the bar too, which this sheet covers */, gap: 10 }}>
              {row('archive-outline', t('Archive'), inTrip ? t('Off Home. It stays in Flights and your trip.') : t('Off Home. It stays in Flights.'), colors.inkPrimary, isDark ? '#3A342E' : '#F1E7DA', onArchive)}
              {onMove ? row('briefcase-outline', inTrip ? t('Move to another trip') : t('Add to a trip'), t('With its seat, booking code and notes.'), colors.inkPrimary, isDark ? '#3A342E' : '#F1E7DA', onMove) : null}
              {row('trash-outline', t('Delete this flight'), inTrip ? t('Off Home, Flights and your trip.') : t('Off Home and Flights.'), red, isDark ? '#3A2220' : '#FBE9E7', onDelete)}
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(10,6,4,0.55)' },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' },
  handle: { position: 'absolute', top: 10, alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.85)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 68, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 22 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
