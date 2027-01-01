import { Image } from 'expo-image';
import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AirlineBadge } from './AirlineBadge';
import { BrandPlate } from './BrandPlate';
import { PressableBounce } from './Motion';
import { BigAnswer, QuietLink, StepBody, StepButton, useStepColors } from './Steps';
import type { ImportedItem } from '../lib/bookingImport';
import { shortDate } from '../lib/dates';
import { dayName } from '../lib/priceYear';
import { bookingSentence, routeOf } from '../lib/foundBooking';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { NEW_TRIP, type ImportTrip } from '../lib/importTrip';
import { airportTown } from '../lib/legSlots';
import { Ionicons } from '../lib/SystemIcon';
import { tripCover } from '../lib/tripCover';
import { useTripPhotos } from '../lib/tripPhotos';
import { hotelsNearPlace, tripPlace } from '../lib/tripPlace';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { stayRange } from './trips/tripFormat';

const ICON: Record<string, keyof typeof Ionicons.glyphMap> = { flight: 'airplane', seaplane: 'airplane', boat: 'boat', train: 'train', transfer: 'car', stay: 'bed' };

/** is it right, what is wrong, which ones are yours, which trip */
export type FoundStep = 'right' | 'wrong' | 'untick' | 'trip';
export const isFoundStep = (s: string): s is FoundStep => s === 'right' || s === 'wrong' || s === 'untick' || s === 'trip';
export const foundTitle = (s: FoundStep) => (s === 'right' ? t('Is this right?') : s === 'wrong' ? t('What is wrong?') : s === 'untick' ? t('Untick what is not yours') : t('Where does it go?'));

/**
 * A booking we read, said back in one sentence over a photo of where it goes (Oliver, 31 Dec 2026: "it should say, we found a
 * trip. You're flying from Singapore to Bali... do you want to make a trip?"), then which trip it goes in: one thing at a time.
 */
export function FoundTrip({ step, onStep, items, picked, onPick, hotels, trips, into, fresh, sent, onAdd, onWrong }: {
  step: FoundStep;
  onStep: (s: FoundStep) => void;
  items: ImportedItem[];
  picked: Record<number, boolean>;
  onPick: (i: number) => void;
  hotels: Hotel[];
  trips: ImportTrip[];
  /** the trip that fits best: it comes first */
  into: string;
  /** "New trip" was already chosen, so which trip is not asked again */
  fresh: boolean;
  /** the trip it is going into right now */
  sent: string | null;
  onAdd: (into: string) => void;
  /** the booking was read wrong: the words, and the other ways in */
  onWrong: () => void;
}) {
  const c = useStepColors();
  const { height } = useWindowDimensions();
  const photos = useTripPhotos(trips.map((x) => x.id), true);
  const ticks = step === 'untick';
  // a folded phone with two or more bookings: everything a little smaller, so both flights show without scrolling
  const tight = height < 720 && items.length > 1;

  const cover = useMemo(() => {
    const stays = items.flatMap((i) => (i.kind === 'stay' && i.hotelId ? hotels.filter((h) => h.id === i.hotelId) : []));
    const to = routeOf(items)?.to;
    const place = to ? tripPlace({ arrivalLeg: { mode: 'flight', toCode: to } }) : null;
    return tripCover(undefined, stays.length ? stays : hotelsNearPlace(hotels, place), undefined, place);
  }, [items, hotels]);
  const says = bookingSentence(items);
  const n = items.filter((_, i) => picked[i]).length;
  /** nothing to choose between: it makes a new trip */
  const straight = fresh || !trips.length;
  const next = () => (straight ? onAdd(NEW_TRIP) : onStep('trip'));

  const rows = items.map((it, i) => {
    const on = Boolean(picked[i]);
    const fly = it.kind === 'transport' && it.mode === 'flight';
    const day = it.kind === 'stay' ? it.checkIn : it.date;
    const hotel = it.kind === 'stay' && it.hotelId ? hotels.find((h) => h.id === it.hotelId) : undefined;
    const top = it.kind === 'stay'
      ? it.hotelName
      : it.fromCode && it.toCode ? `${airportTown(it.fromCode)} → ${airportTown(it.toCode)}` : it.fromName && it.toName ? `${it.fromName} → ${it.toName}` : it.carrier || it.code || '';
    const when = it.kind === 'stay'
      ? [it.checkIn, it.checkOut].filter(Boolean).map((d) => shortDate(d!)).join(' → ')
      : day ? `${dayName(day)} ${shortDate(day)}` : '';
    const clock = it.kind === 'transport' ? [it.departTime, it.arriveTime].filter(Boolean).join(' → ') : it.nights ? (it.nights === 1 ? t('1 night') : t('{n} nights', { n: it.nights })) : '';
    return (
      <PressableBounce
        key={i}
        scaleTo={ticks ? 0.98 : 1}
        disabled={!ticks}
        onPress={() => { lightImpact(); onPick(i); }}
        accessibilityRole={ticks ? 'checkbox' : 'text'}
        accessibilityState={ticks ? { checked: on } : undefined}
        accessibilityLabel={[top, when, clock].filter(Boolean).join(', ')}
        style={[st.row, tight ? { minHeight: 60, paddingVertical: 8 } : null, { backgroundColor: c.tile, borderColor: c.line, opacity: on ? 1 : 0.5 }]}
      >
        <View style={st.logo}>
          {fly && it.code ? <AirlineBadge carrier={it.code} height={34} orCode maxWidth={84} /> : hotel?.brand ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={22} maxWidth={76} /> : <Ionicons name={ICON[it.kind === 'stay' ? 'stay' : it.mode]} size={26} color={c.tap} />}
        </View>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: 1 }}>
          <Text style={[st.big, { color: c.ink }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{clock && it.kind === 'transport' ? clock : top}</Text>
          <Text style={[st.small, { color: c.sub }]} numberOfLines={tight ? 1 : 2} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit={tight} minimumFontScale={0.85}>
            {[items.length > 1 && it.kind === 'transport' && clock ? top : '', when, it.kind === 'stay' ? clock : '', fly && !tight ? it.code : ''].filter(Boolean).join(' · ')}
          </Text>
          {it.kind === 'stay' && !it.hotelId ? <Text style={[st.small, { color: c.sub }]} numberOfLines={2}>{t('Not in StayOdds yet, so no score. It still goes in your trip.')}</Text> : null}
        </View>
        {ticks ? <Ionicons name={on ? 'checkbox' : 'square-outline'} size={26} color={on ? c.tap : c.sub} /> : null}
      </PressableBounce>
    );
  });

  if (step === 'wrong') {
    return (
      <StepBody step={step}>
        {items.length > 1 ? <BigAnswer label={t('Some of it is not mine')} icon="checkbox-outline" onPress={() => onStep('untick')} /> : null}
        {fresh && trips.length ? <BigAnswer label={t('It goes in a trip I have')} icon="briefcase-outline" onPress={() => onStep('trip')} /> : null}
        <BigAnswer label={t('It was read wrong')} icon="document-text-outline" onPress={onWrong} />
      </StepBody>
    );
  }

  if (step === 'trip') {
    const list = into === NEW_TRIP && !fresh ? [null, ...trips] : [...trips, null];
    return (
      <StepBody step={step}>
        {list.map((x) => x ? (
          <BigAnswer
            key={x.id}
            label={x.name}
            sub={x.start ? (x.end && x.end >= x.start ? stayRange(x.start, x.end) : shortDate(x.start)) : null}
            photo={photos[x.id]}
            icon="briefcase-outline"
            busy={sent === x.id}
            disabled={Boolean(sent)}
            onPress={() => onAdd(x.id)}
          />
        ) : (
          <BigAnswer key={NEW_TRIP} label={t('New trip')} icon="add" busy={sent === NEW_TRIP} disabled={Boolean(sent)} onPress={() => onAdd(NEW_TRIP)} />
        ))}
      </StepBody>
    );
  }

  return (
    <>
      <StepBody step={step}>
        {ticks ? null : cover ? (
          <View style={[st.photo, tight ? { height: 128, padding: 14 } : { height: Math.max(150, Math.min(230, height * 0.25)) }]}>
            <Image source={cover.source} placeholder={cover.placeholder} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} />
            <View style={st.shade} />
            {says ? <Text style={[st.says, tight ? { fontSize: 22, lineHeight: 26 } : null]} maxFontSizeMultiplier={1.25}>{says}</Text> : null}
          </View>
        ) : says ? <Text style={[st.plain, { color: c.ink }]}>{says}</Text> : null}
        {rows}
      </StepBody>
      <StepButton label={straight ? t('Make a trip') : ticks ? t('Next') : n > 1 ? t('Yes, add them') : t('Yes, add it')} off={!n} busy={Boolean(sent)} onPress={next} />
      {ticks ? null : <QuietLink label={t('Something wrong?')} onPress={() => (items.length > 1 || (fresh && trips.length) ? onStep('wrong') : onWrong())} />}
    </>
  );
}

const st = StyleSheet.create({
  photo: { borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', padding: 18 },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0) 25%, rgba(0,0,0,0.62) 100%)' } as never,
  says: { color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '800' },
  plain: { fontSize: 24, lineHeight: 30, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 20, padding: 14, minHeight: 72 },
  logo: { width: 84, alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 21, lineHeight: 26, fontWeight: '800' },
  small: { fontSize: 15.5, lineHeight: 21, fontWeight: '600' },
});
