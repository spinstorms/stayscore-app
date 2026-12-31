import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AirlineBadge } from './AirlineBadge';
import { BrandPlate } from './BrandPlate';
import { PressableBounce } from './Motion';
import type { ImportedItem } from '../lib/bookingImport';
import { dkTone } from '../lib/appearance';
import { shortDate } from '../lib/dates';
import { dayName } from '../lib/priceYear';
import { bookingSentence, routeOf } from '../lib/foundBooking';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { NEW_TRIP, type ImportTrip } from '../lib/importTrip';
import { airportTown } from '../lib/legSlots';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { tripCover } from '../lib/tripCover';
import { hotelsNearPlace, tripPlace } from '../lib/tripPlace';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';

const ICON: Record<string, keyof typeof Ionicons.glyphMap> = { flight: 'airplane', seaplane: 'airplane', boat: 'boat', train: 'train', transfer: 'car', stay: 'bed' };

/**
 * A booking we read, said back in one sentence over a photo of where it goes, with one button (Oliver, 31 Dec 2026: "it should
 * say, we found a trip. You're flying from Singapore to Bali... do you want to make a trip?").
 */
export function FoundTrip({ items, picked, onPick, hotels, trips, into, intoName, onInto, onAdd, onWrong }: {
  items: ImportedItem[];
  picked: Record<number, boolean>;
  onPick: (i: number) => void;
  hotels: Hotel[];
  trips: ImportTrip[];
  into: string;
  intoName: string;
  onInto: (id: string) => void;
  /** `into`: this trip, whatever was chosen before */
  onAdd: (into?: string) => void;
  /** the booking was read wrong: the words, and the other ways in */
  onWrong: () => void;
}) {
  const { isDark } = useThemeColors();
  const { height } = useWindowDimensions();
  const ink = isDark ? '#F5F2EC' : '#0F2B33';
  const soft = isDark ? '#C4B9AD' : '#4A443C';
  const box = isDark ? dkTone('#26211D') : '#FFFFFF';
  const line = isDark ? dkTone('#3A322B') : '#ECE0D3';
  const tap = isDark ? '#FF8B5E' : '#C2410C';
  const [choose, setChoose] = useState(false);
  const isNew = into === NEW_TRIP;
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
  const twins = new Set(trips.map((x) => x.name).filter((x, i, all) => all.indexOf(x) !== i));

  return (
    <>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: tight ? 8 : 12 }} showsVerticalScrollIndicator={false}>
        {cover ? (
          <View style={[st.photo, tight ? { height: 128, padding: 14 } : { height: Math.max(150, Math.min(230, height * 0.25)) }]}>
            <Image source={cover.source} placeholder={cover.placeholder} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} />
            <View style={st.shade} />
            {says ? <Text style={[st.says, tight ? { fontSize: 22, lineHeight: 26 } : null]} maxFontSizeMultiplier={1.25} accessibilityRole="header">{says}</Text> : null}
          </View>
        ) : says ? <Text style={[st.plain, { color: ink }]}>{says}</Text> : null}

        {items.map((it, i) => {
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
              scaleTo={items.length > 1 ? 0.98 : 1}
              disabled={items.length < 2}
              onPress={() => { lightImpact(); onPick(i); }}
              accessibilityRole={items.length > 1 ? 'checkbox' : 'text'}
              accessibilityState={items.length > 1 ? { checked: on } : undefined}
              accessibilityLabel={[top, when, clock].filter(Boolean).join(', ')}
              style={[st.row, tight ? { minHeight: 60, paddingVertical: 8 } : null, { backgroundColor: box, borderColor: line, opacity: on ? 1 : 0.5 }]}
            >
              <View style={st.logo}>
                {fly && it.code ? <AirlineBadge carrier={it.code} height={34} orCode maxWidth={84} /> : hotel?.brand ? <BrandPlate brand={hotel.brand} hotelId={hotel.id} height={22} maxWidth={76} /> : <Ionicons name={ICON[it.kind === 'stay' ? 'stay' : it.mode]} size={26} color={tap} />}
              </View>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: 1 }}>
                <Text style={[st.big, { color: ink }]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{clock && it.kind === 'transport' ? clock : top}</Text>
                <Text style={[st.small, { color: soft }]} numberOfLines={tight ? 1 : 2} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit={tight} minimumFontScale={0.85}>
                  {[items.length > 1 && it.kind === 'transport' && clock ? top : '', when, it.kind === 'stay' ? clock : '', fly && !tight ? it.code : ''].filter(Boolean).join(' · ')}
                </Text>
                {it.kind === 'stay' && !it.hotelId ? <Text style={[st.small, { color: soft }]} numberOfLines={2}>{t('Not in StayOdds yet, so no score. It still goes in your trip.')}</Text> : null}
              </View>
              {items.length > 1 ? <Ionicons name={on ? 'checkbox' : 'square-outline'} size={26} color={on ? tap : soft} /> : null}
            </PressableBounce>
          );
        })}

        {choose ? (
          <View style={{ gap: 8 }}>
            {[...trips, { id: NEW_TRIP, name: t('New trip') } as ImportTrip].map((x) => {
              const on = x.id === into;
              return (
                <PressableBounce key={x.id} scaleTo={0.98} onPress={() => { lightImpact(); onInto(x.id); setChoose(false); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[st.trip, { backgroundColor: box, borderColor: on ? tap : line }]}>
                  <Ionicons name={x.id === NEW_TRIP ? 'add' : 'briefcase'} size={20} color={tap} />
                  <Text style={[st.tripName, { color: ink }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{x.start && twins.has(x.name) ? `${x.name} · ${shortDate(x.start)}` : x.name}</Text>
                  {on ? <Ionicons name="checkmark" size={20} color={tap} /> : null}
                </PressableBounce>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <PressableBounce scaleTo={0.97} disabled={!n} onPress={() => onAdd()} accessibilityRole="button" style={[st.main, tight ? { minHeight: 50 } : null, { opacity: n ? 1 : 0.45 }]}>
        <Text style={st.mainText} numberOfLines={2} maxFontSizeMultiplier={1.25}>{isNew ? t('Make a trip') : t('Add to {name}', { name: `“${intoName}”` })}</Text>
      </PressableBounce>
      {trips.length && !choose && n ? (
        <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); if (isNew) setChoose(true); else onAdd(NEW_TRIP); }} accessibilityRole="button" style={[st.second, tight ? { minHeight: 46 } : null, { borderColor: tap, backgroundColor: box }]}>
          <Text style={[st.secondText, { color: tap }]} numberOfLines={2} maxFontSizeMultiplier={1.25}>{isNew ? t('Add to a trip I have') : t('Make a new trip')}</Text>
        </PressableBounce>
      ) : null}
      <PressableBounce scaleTo={0.96} onPress={() => { lightImpact(); onWrong(); }} accessibilityRole="button" style={st.quiet}>
        <Text style={[st.quietText, { color: soft }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>{t('Something wrong?')}</Text>
      </PressableBounce>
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
  trip: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 16, minHeight: 52 },
  tripName: { flexGrow: 1, flexShrink: 1, flexBasis: 0, fontSize: 17, fontWeight: '700' },
  main: { minHeight: 56, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C2410C' },
  mainText: { color: '#FFFFFF', fontSize: 19, lineHeight: 24, fontWeight: '800', textAlign: 'center' },
  second: { minHeight: 52, borderRadius: 26, borderWidth: 1.5, paddingHorizontal: 20, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  secondText: { fontSize: 17.5, lineHeight: 22, fontWeight: '800', textAlign: 'center' },
  quiet: { minHeight: 44, alignSelf: 'center', paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  quietText: { fontSize: 16, lineHeight: 20, fontWeight: '700', textAlign: 'center' },
});
