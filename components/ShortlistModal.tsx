import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { Modal } from './FadeModal';
import { MonthPicks } from './FilterSteps';
import { BigAnswer, QuietLink, StepBody, StepButton, StepHead, useStepColors } from './Steps';
import { TextInput } from '../lib/TText';
import { useSafeAreaInsets } from '../lib/safeArea';
import { getMonthShortName } from '../lib/insights';
import { shareTripShortlist } from '../lib/shareShortlist';
import { useStayOdds, type TripCollection } from '../lib/store';
import { usePastTrips } from '../lib/usePastTrips';
import { baseHotelId } from '../lib/tripExport';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { goesTo, hotelsNearPlace } from '../lib/tripPlace';
import { t } from '../lib/i18n';
import { closeUnlessTyping } from '../lib/tapAway';

interface ShortlistModalProps {
  visible: boolean;
  hotelId: string | null;
  hotelName?: string;
  onClose: () => void;
}

const SUGGESTED_TRIPS = [
  { name: 'Maldives 2027', month: 2 },
  { name: 'Japan & Vietnam', month: 4 },
  { name: 'Europe Summer', month: 7 },
  { name: 'Winter Sun', month: 1 },
];

type Step = 'trips' | 'past' | 'in' | 'name' | 'month' | 'trip' | 'tripMonth';

/**
 * Save a hotel to a trip, one question at a time (Oliver, 1 Jan 2027). With a hotel: which trip, or none. Without one
 * (Explore, Trip Shortlists): pick a trip, then change its month (for the Best Season weather badges), share or delete it.
 */
export function ShortlistModal({ visible, hotelId, hotelName, onClose }: ShortlistModalProps) {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const c = useStepColors();
  const {
    hotels,
    tripCollections,
    isShortlisted,
    toggleShortlist,
    createTripCollection,
    setTripCollectionMonth,
    deleteTripCollection,
    toggleHotelInCollection,
  } = useStayOdds();

  const { ahead, past, meta } = usePastTrips(tripCollections, visible);
  const covers = useTripCovers();
  // each trip wears the same photo as on the Trips page, never the same one twice (Oliver: real photos, not plain icons)
  const photos = useMemo(() => {
    const out: Record<string, ReturnType<typeof tripCover>> = {};
    if (!visible) return out;
    const byId = new Map(hotels.map((h) => [h.id, h]));
    const used = new Set<string>();
    for (const c of [...ahead, ...past]) {
      const own = c.hotelIds.flatMap((id) => byId.get(baseHotelId(id)) ?? byId.get(id) ?? []);
      const goes = own.length ? null : goesTo(meta[c.id], c.name);
      const near = own.length ? own : hotelsNearPlace(hotels, goes);
      // its hotel is not in our list: a hotel of the country in the trip's name, as on the Trips page
      const named = near.length || goes ? undefined : hotels.find((h) => h.country && c.name.toLowerCase().includes(h.country.toLowerCase()));
      const pic = tripCover(covers[c.id], named ? [named] : near, used, goes);
      if (pic) used.add(pic.k);
      out[c.id] = pic;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, hotels, tripCollections, meta, covers]);
  const [path, setPath] = useState<Step[]>([]);
  const [tripId, setTripId] = useState<string | null>(null);
  const [newTripName, setNewTripName] = useState('');
  /** the trip the hotel has just gone into: its tick shows for a moment, then the sheet closes */
  const [just, setJust] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [keys, setKeys] = useState(0);
  const [room, setRoom] = useState({ w: 0, full: 0, now: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [was, setWas] = useState(visible);
  if (was !== visible) {
    setWas(visible);
    if (visible) {
      setPath([]);
      setTripId(null);
      setNewTripName('');
      setJust(null);
      setShared(false);
    }
  }
  useEffect(() => {
    if (!visible) return undefined;
    // Android: some phones make the window shorter for the keyboard, some lay it over the sheet (see `under`)
    const up = Platform.OS === 'android' ? Keyboard.addListener('keyboardDidShow', (e) => setKeys(e.endCoordinates.height)) : null;
    const down = Platform.OS === 'android' ? Keyboard.addListener('keyboardDidHide', () => setKeys(0)) : null;
    return () => {
      up?.remove();
      down?.remove();
      setKeys(0);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [visible]);

  /** how much of the window the keyboard still covers */
  const under = Math.max(0, keys - (room.full - room.now));

  const saved = hotelId ? isShortlisted(hotelId) : false;
  const step: Step = path[path.length - 1] ?? 'trips';
  const go = (next: Step) => setPath((p) => [...p, next]);
  const back = () => {
    Keyboard.dismiss();
    setPath((p) => p.slice(0, -1));
  };
  const trip = tripCollections.find((x) => x.id === tripId) ?? null;
  const inAny = hotelId ? tripCollections.some((x) => x.hotelIds.includes(hotelId)) : false;

  /** show the tick, then close */
  const added = (id: string) => {
    setJust(id);
    timer.current = setTimeout(onClose, 700);
  };

  const pickTrip = (col: TripCollection) => {
    if (just) return;
    if (!hotelId) {
      setTripId(col.id);
      setShared(false);
      go('trip');
    } else if (col.hotelIds.includes(hotelId)) {
      setTripId(col.id);
      go('in');
    } else {
      toggleHotelInCollection(col.id, hotelId);
      added(col.id);
    }
  };

  const handleCreate = (name: string, month: number) => {
    const raw = name.trim();
    if (!raw || just) return;
    const made = createTripCollection(raw, hotelId ?? undefined, month > 0 ? month : undefined);
    setNewTripName('');
    setPath([]);
    if (made && hotelId) added(made.id);
  };

  const handleShareTrip = async (col: TripCollection) => {
    const idSet = new Set(col.hotelIds);
    const matched = hotels.filter((h) => idSet.has(h.id));
    if (!matched.length) return;
    await shareTripShortlist({ tripName: col.name, hotels: matched, targetMonth: col.targetMonth });
    setShared(true);
  };

  const askDelete = (col: TripCollection) =>
    Alert.alert(t('Delete trip?'), t('Remove “{name}” from your trips?', { name: col.name }), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Delete'), style: 'destructive', onPress: () => { deleteTripCollection(col.id); setPath([]); } },
    ]);

  const toMonth = () => {
    if (!newTripName.trim()) return;
    Keyboard.dismiss();
    go('month');
  };

  const about = (col: TripCollection) => [!col.hotelIds.length ? '' : col.hotelIds.length === 1 ? t('1 hotel') : t('{0} hotels', { 0: col.hotelIds.length }), col.targetMonth ? getMonthShortName(col.targetMonth) : ''].filter(Boolean).join(' · ');
  const tripRow = (col: TripCollection) => (
    <BigAnswer
      key={col.id}
      label={col.name}
      sub={about(col)}
      icon="briefcase-outline"
      photo={photos[col.id]?.source as ImageSourcePropType | undefined}
      value={just === col.id || (hotelId && col.hotelIds.includes(hotelId)) ? `✓ ${t('Added')}` : null}
      onPress={() => pickTrip(col)}
    />
  );

  const title =
    step === 'past' ? t('Past trips')
      : step === 'in' || step === 'trip' ? trip?.name ?? t('Trip')
        : step === 'name' ? t('What shall we call it?')
          : step === 'month' || step === 'tripMonth' ? t('When are you going?')
            : !hotelId ? t('Trip Shortlists')
              : saved ? t('Saved. Add it to a trip?') : t('Add it to a trip?');
  const sub = step === 'month' ? newTripName.trim() : step === 'tripMonth' ? trip?.name : step === 'trips' || step === 'in' ? hotelName : null;

  return (
    <Modal
      visible={visible}
      transparent
      reachesClock
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => (path.length ? back() : onClose())}
    >
      <KeyboardAvoidingView
        onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (Platform.OS === 'android') setRoom((r) => ({ w, full: w === r.w ? Math.max(r.full, h) : h, now: h })); }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { paddingTop: insets.top + 12 }, under ? { paddingBottom: under } : null]}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} accessibilityLabel={t('Close')} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: c.card,
              borderColor: c.line,
              maxHeight: Math.round(winH * 0.86),
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              /* the folded Duo's clock and camera stand down one side */
              paddingLeft: 18 + (insets.left > 40 ? insets.left : 0),
              paddingRight: 18 + (insets.right > 40 ? insets.right : 0),
            },
          ]}
        >
          <StepHead title={title} sub={sub} icon={hotelId && saved ? 'heart' : 'briefcase'} onBack={path.length ? back : null} onClose={onClose} />
          <StepBody key={path.join('/')} step={step}>
            {step === 'trips' ? (
              <>
                {/* first, so a long list of trips never hides it */}
                <BigAnswer icon="add" label={t('New trip')} onPress={() => { if (!just) go('name'); }} />
                {ahead.map(tripRow)}
                {past.length ? <BigAnswer icon="time-outline" label={t('Past trips')} value={String(past.length)} onPress={() => { if (!just) go('past'); }} /> : null}
              </>
            ) : step === 'past' ? (
              past.map(tripRow)
            ) : step === 'name' ? (
              <>
                <TextInput
                  value={newTripName}
                  onChangeText={setNewTripName}
                  onSubmitEditing={toMonth}
                  submitBehavior="submit"
                  placeholder={t('Thailand, or summer with Mum')}
                  placeholderTextColor={c.sub}
                  returnKeyType="next"
                  accessibilityLabel={t('Trip name')}
                  style={[styles.input, { backgroundColor: c.tile, borderColor: c.line, color: c.ink }]}
                />
                {/* ideas for somebody with no trips yet */}
                {tripCollections.length === 0 && !newTripName.trim() ? SUGGESTED_TRIPS.map((idea) => <BigAnswer key={idea.name} icon="sparkles-outline" label={t(idea.name)} sub={getMonthShortName(idea.month)} onPress={() => handleCreate(idea.name, idea.month)} />) : null}
              </>
            ) : step === 'month' ? (
              <MonthPicks onPick={(m) => handleCreate(newTripName, m)} />
            ) : step === 'tripMonth' ? (
              <MonthPicks value={trip?.targetMonth ?? 0} onPick={(m) => { if (trip) setTripCollectionMonth(trip.id, m > 0 ? m : undefined); back(); }} />
            ) : step === 'in' ? (
              <>
                <BigAnswer icon="checkmark" label={t('Keep it in this trip')} onPress={back} />
                <BigAnswer icon="trash-outline" bad label={t('Take it out of this trip')} onPress={() => { if (trip && hotelId && trip.hotelIds.includes(hotelId)) toggleHotelInCollection(trip.id, hotelId); back(); }} />
              </>
            ) : trip ? (
              <>
                <BigAnswer icon="calendar-outline" label={t('When')} value={trip.targetMonth ? getMonthShortName(trip.targetMonth) : t('Any month')} onPress={() => go('tripMonth')} />
                {trip.hotelIds.length ? <BigAnswer icon="share-outline" label={t('Share')} value={shared ? t('Link copied') : null} onPress={() => void handleShareTrip(trip)} /> : null}
                <BigAnswer icon="trash-outline" bad label={t('Delete')} onPress={() => askDelete(trip)} />
              </>
            ) : null}
          </StepBody>
          {/* outside the scrolling part, so they are always there */}
          {step === 'name' ? <StepButton label={t('Next')} off={!newTripName.trim()} onPress={toMonth} /> : null}
          {step === 'trips' && hotelId ? (
            saved ? (
              <>
                <StepButton label={t('No, just saved')} onPress={onClose} />
                {/* taking it off the saved list takes it out of its trips too, so it says so */}
                <QuietLink bad label={inAny ? t('Remove from saved and from trips') : t('Remove from saved')} onPress={() => { toggleShortlist(hotelId); onClose(); }} />
              </>
            ) : <StepButton label={t('Save')} onPress={() => { toggleShortlist(hotelId); onClose(); }} />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 14, 0.62)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 640,
    flexShrink: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingTop: 18,
  },
  input: {
    minHeight: 60,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: '700',
  },
});
