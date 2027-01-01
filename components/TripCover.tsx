import { inTime } from '../lib/countdown';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from './SafeImage';
import { facePhoto } from '../lib/photoSharp';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { Modal } from './SheetModal';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from '../lib/safeArea';
import { setCoverFirst, useCoverFirst } from '../lib/coverFirst';
import { airportCountry } from '../lib/airports';
import { FLAG_IMAGES } from '../lib/flagImages';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { countryName, isoForCountry } from '../lib/regionFlags';
import { addDaysIso, formatShortDateIso } from '../lib/tripExport';
import { Text } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { OwnStay } from '../lib/ownStays';
import { tripSpan } from '../lib/tripSpan';
import type { Hotel } from '../lib/types';
import { airlineCode } from '../lib/aircraft';
import { AIRLINE_LOGO_ASSETS } from '../lib/airlineLogoAssets';
import { BrandPlate } from './BrandPlate';
import { GlassSurface } from './GlassSurface';
import { ScorePlate } from './GapChip';

/**
 * A trip's cover (Oliver 15 Dec 2026, from Tripsy's trip page): the first hotel's photo across the top, a round flag
 * for home and for every country on the trip, the trip's name big, how far off it is and how long, the dates, round
 * buttons for what you do next, then the stops in a white card. Opens over the trip planner when you tap the trip's name.
 */
const NONE: OwnStay[] = [];
export type TripCoverStop = { hotel: Hotel; nights: number; checkIn: string; odds: number | null };
/** a flight, for a trip with no hotels yet */
export type TripCoverFlight = { from: string; to: string; number: string; date: string; departs?: string };

export function TripCover({
  photo: chosen,
  onPhoto,
  visible,
  instant,
  onShown,
  onClose,
  name,
  stops,
  own = NONE,
  homeAirport,
  leaves,
  ends,
  odds,
  total,
  flights,
  legs = [],
  onSwitch,
  onAddHotel,
  onFlights,
  onWeather,
  onShare,
  onStop,
}: {
  /** the trip's photo (lib/tripCover.ts) */
  photo?: React.ComponentProps<typeof Image>['source'];
  onPhoto?: () => void;
  visible: boolean;
  /** up at once, without sliding in (tapped in Quick view); it still slides away */
  instant?: boolean;
  onShown?: () => void;
  onClose: () => void;
  name: string;
  stops: TripCoverStop[];
  /** hotels they added themselves, which StayOdds does not have */
  own?: OwnStay[];
  /** the airport the trip starts from (its country's flag goes first, as Tripsy shows home) */
  homeAirport?: string | null;
  /** the day you leave home, when the flight goes before the first check-in */
  leaves?: string;
  /** its last day, for a trip with no hotels yet */
  ends?: string;
  odds: number | null;
  total: string;
  flights: number;
  legs?: TripCoverFlight[];
  onSwitch: () => void;
  onAddHotel: () => void;
  onFlights: () => void;
  onWeather: () => void;
  onShare: () => void;
  onStop: (h: Hotel) => void;
}) {
  const insets = useSafeAreaInsets();
  const coverFirst = useCoverFirst();
  // Android makes a new window when this changes, which blinked: the way it opened stays until it has closed
  const [soft, setSoft] = useState(false);
  if (visible && instant && !soft) setSoft(true);
  if (!visible && !instant && soft) setSoft(false);
  const { width } = useWindowDimensions();
  const { isDark } = useThemeColors();
  const first = stops[0]?.hotel;
  // the first gallery photo is sometimes a small one, or the hotel's logo: its sharp face instead
  const face = !chosen && first ? facePhoto(first) : null;
  const photo = chosen ?? face?.source;
  const span = tripSpan(stops.map((s) => ({ ...s, checkOut: addDaysIso(s.checkIn, s.nights) })), stops.length ? own : []);
  const stays = stops.length + (stops.length ? own.length : 0);
  const start = span.start || leaves;
  const away = leaves || start;
  const end = stops.length ? span.end : (ends ?? leaves);
  const nights = span.nights;

  // home first, then each country in the order you reach it
  const flags = useMemo(() => {
    const out: string[] = [];
    const home = airportCountry(homeAirport);
    if (home) out.push(home);
    for (const s of stops) {
      const iso = isoForCountry(s.hotel.country);
      if (iso && !out.includes(iso)) out.push(iso);
    }
    if (!stops.length) for (const l of legs) for (const c of [l.from, l.to]) {
      const iso = airportCountry(c);
      if (iso && !out.includes(iso)) out.push(iso);
    }
    return out.filter((iso) => FLAG_IMAGES[iso]).slice(0, 6);
  }, [homeAirport, stops, legs]);

  const when = useMemo(() => {
    if (!start || !end) return '';
    const today = new Date();
    const d0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const days = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - d0) / 86400000);
    const toStart = days(away ?? start);
    const sinceEnd = -days(end);
    const length = nights === 1 ? t('1-night trip') : t('{0}-night trip', { 0: nights });
    if (!nights) return toStart > 1 ? inTime(toStart) : toStart === 1 ? t('Tomorrow') : toStart === 0 ? t('Today') : sinceEnd <= 0 ? t('Now') : sinceEnd === 1 ? t('Just ended') : t('{0} days ago', { 0: sinceEnd });
    if (toStart > 1) return `${inTime(toStart)} · ${length}`;
    if (toStart === 1) return `${t('Tomorrow')} · ${length}`;
    if (toStart === 0) return `${t('Starts today')} · ${length}`;
    if (sinceEnd < 0) return `${t('Day {0} of {1}', { 0: 1 - toStart, 1: nights + 1 })}`;
    return `${sinceEnd <= 1 ? t('Just ended') : t('{0} days ago', { 0: sinceEnd })} · ${length}`;
  }, [start, end, nights, away]);

  // a shut Duo keeps its clock down one side: the words stay clear of it (Oliver's film, 31 Dec 2026)
  const side = Math.max(insets.left, insets.right) > 40 ? insets.left + insets.right : 0;
  // the title as big as fits on one or two lines
  const longest = Math.max(1, ...name.split(/\s+/).map((w) => w.length));
  const titleSize = Math.max(28, Math.min(46, Math.floor((Math.min(width - side, 640) - 64) / (longest * 0.6))));
  const card = isDark ? '#1C1C1E' : '#FFFFFF';
  const ink = isDark ? '#FFFFFF' : '#111111';
  const sub = isDark ? '#98989F' : '#6D6D72';
  const line = isDark ? '#38383A' : '#E5E5EA';

  const Round = ({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) => (
    <Pressable
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [{ alignItems: 'center', gap: 8, width: 78 }, pressed && { opacity: 0.7 }]}
    >
      <GlassSurface style={s.round} fallbackBackground="rgba(255,255,255,0.28)" fallbackBorderColor="rgba(255,255,255,0.35)" colorScheme="dark" interactive>
        <Ionicons name={icon} size={28} color="#FFFFFF" />
      </GlassSurface>
      <Text style={s.roundLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal bar="light" visible={visible} animationType={Platform.OS === 'android' ? (soft ? 'fade' : 'slide') : instant ? 'none' : 'slide'} onShow={onShown} presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#2B2B2E' }}>
        {photo ? <Image source={photo} placeholder={face?.placeholder} placeholderContentFit="cover" style={[StyleSheet.absoluteFill, { height: 560 }]} contentFit="cover" transition={instant ? 0 : 200} /> : null}
        {/* the photo fades into the dark grey below it, so the white text and buttons always read */}
        <View pointerEvents="none" style={s.fade} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: 560, bottom: 0, backgroundColor: '#2B2B2E' }} />

        <ScrollView contentContainerStyle={{ paddingTop: (Platform.OS === 'ios' ? 20 : insets.top) + 70, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}>
          <SafeAreaView edges={['left', 'right']} mode="padding" style={{ alignItems: 'center' }}>
          {flags.length ? (
            <View style={{ flexDirection: 'row', marginBottom: 14 }}>
              {flags.map((iso, i) => (
                <View key={iso} style={[s.flag, i > 0 && { marginLeft: -14 }]} accessibilityLabel={countryName(iso)}>
                  <Image source={{ uri: FLAG_IMAGES[iso] }} style={{ width: '100%', height: '100%' }} />
                </View>
              ))}
            </View>
          ) : null}
          <Text style={[s.title, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.1) }]} numberOfLines={2} adjustsFontSizeToFit>
            {name}
          </Text>
          {when ? <Text style={s.when}>{when}</Text> : null}
          {start && end ? <Text style={s.dates}>{start === end ? formatShortDateIso(start) : `${formatShortDateIso(start)} → ${formatShortDateIso(end)}`}</Text> : null}
          {odds != null ? (
            <View style={{ marginTop: 14 }}><ScorePlate value={odds} size={26} /></View>
          ) : null}
          {total ? <Text style={s.total} numberOfLines={2}>{total}</Text> : null}

          <View style={s.rounds}>
            <Round icon="add" label={t('Add hotel')} onPress={onAddHotel} />
            <Round icon="airplane" label={flights ? t('Flights ({0})', { 0: flights }) : t('Flights')} onPress={onFlights} />
            <Round icon="partly-sunny" label={t('Weather')} onPress={onWeather} />
            <Round icon="share-outline" label={t('Share')} onPress={onShare} />
          </View>

          <View style={[s.card, { backgroundColor: card }]}>
            <View style={s.cardHead}>
              <View style={[s.cardIcon, { backgroundColor: isDark ? '#3A2418' : '#FFF1E8' }]}>
                <Ionicons name="calendar-outline" size={20} color="#E8501A" />
              </View>
              <Text style={[s.cardTitle, { color: ink }]}>{t('Itinerary')}</Text>
              <Text style={[s.cardValue, { color: sub }]} numberOfLines={1}>
                {!stops.length ? (legs.length ? (legs.length === 1 ? t('1 flight') : t('{n} flights', { n: legs.length })) : '') : stays === 1 ? t('1 stay') : t('{0} stays', { 0: stays })}
              </Text>
            </View>
            {!stops.length ? legs.slice(0, 6).map((l) => {
              const logo = AIRLINE_LOGO_ASSETS[airlineCode(l.number)];
              return (
                <Pressable key={`${l.number}${l.date}${l.from}`} onPress={() => { lightImpact(); onFlights(); }} accessibilityRole="button" style={({ pressed }) => [s.stop, { borderTopColor: line }, pressed && { opacity: 0.6 }]}>
                  <View style={[s.stopPhoto, { width: 74, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: line, padding: 6 }]}>
                    {logo ? <Image source={logo.src} style={{ width: '100%', height: '100%' }} contentFit="contain" /> : <Ionicons name="airplane" size={24} color="#E8501A" />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={[s.stopName, { color: ink }]} numberOfLines={1}>{`${l.from} → ${l.to}`}</Text>
                    <Text style={[s.stopSub, { color: sub }]} numberOfLines={1}>{[l.date ? formatShortDateIso(l.date) : '', l.departs, l.number].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={sub} />
                </Pressable>
              );
            }) : null}
            {!stops.length && !legs.length ? (
              <Pressable onPress={() => { lightImpact(); onAddHotel(); }} accessibilityRole="button" style={({ pressed }) => [s.stop, { borderTopColor: line, minHeight: 60 }, pressed && { opacity: 0.6 }]}>
                <Ionicons name="add-circle" size={26} color="#E8501A" />
                <Text style={[s.stopName, { color: ink, flex: 1 }]}>{t('Add hotel')}</Text>
              </Pressable>
            ) : null}
            {stops.map((st, i) => (
              <Pressable
                key={`${st.hotel.id}:${i}`}
                onPress={() => {
                  lightImpact();
                  onStop(st.hotel);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${st.hotel.name}, ${st.nights} ${st.nights === 1 ? t('night') : t('nights')}`}
                style={({ pressed }) => [s.stop, { borderTopColor: line }, pressed && { opacity: 0.6 }]}
              >
                <View style={s.stopNum}>
                  <Text style={s.stopNumText}>{i + 1}</Text>
                </View>
                <Image source={st.hotel.thumbnail} style={s.stopPhoto} contentFit="cover" />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <BrandPlate brand={st.hotel.brand} hotelId={st.hotel.id} height={18} maxWidth={110} bare />
                  <Text style={[s.stopName, { color: ink }]} numberOfLines={2}>{st.hotel.name}</Text>
                  <Text style={[s.stopSub, { color: sub }]} numberOfLines={1}>
                    {`${formatShortDateIso(st.checkIn)} · ${st.nights} ${st.nights === 1 ? t('night') : t('nights')}`}
                  </Text>
                </View>
                {st.odds != null ? <Text style={s.stopOdds}>{`${st.odds}%`}</Text> : null}
              </Pressable>
            ))}
            {stops.length ? own.map((o, i) => (
              <View key={`own${i}`} style={[s.stop, { borderTopColor: line }]}>
                <View style={s.stopNum}>
                  <Text style={s.stopNumText}>{String.fromCharCode(65 + i)}</Text>
                </View>
                <View style={[s.stopPhoto, { backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="bed" size={24} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={[s.stopName, { color: ink }]} numberOfLines={2}>{o.hotelName}</Text>
                  {o.checkIn ? <Text style={[s.stopSub, { color: sub }]} numberOfLines={1}>{[formatShortDateIso(o.checkIn), o.nights ? `${o.nights} ${o.nights === 1 ? t('night') : t('nights')}` : ''].filter(Boolean).join(' · ')}</Text> : null}
                </View>
              </View>
            )) : null}
          </View>

          <View style={[s.card, s.first, { backgroundColor: card }]}>
            <Text style={{ flex: 1, color: ink, fontSize: 16, lineHeight: 21, fontWeight: '700' }} maxFontSizeMultiplier={1.4}>{t('Show this cover first')}</Text>
            <Switch value={coverFirst} onValueChange={(v) => { lightImpact(); setCoverFirst(v); }} trackColor={{ true: '#E8501A', false: isDark ? '#4A443C' : '#D9CFC2' }} thumbColor="#FFFFFF" accessibilityLabel={t('Show this cover first')} />
          </View>
          </SafeAreaView>
        </ScrollView>

        {/* close and switch trip, top right like Tripsy */}
        {onPhoto ? (
          <Pressable onPress={() => { lightImpact(); onPhoto(); }} accessibilityRole="button" accessibilityLabel={t('Change photo')} hitSlop={6} style={{ position: 'absolute', left: 16, top: Platform.OS === 'ios' ? 14 : insets.top + 8 }}>
            <GlassSurface style={[s.topBtn, { width: undefined, paddingHorizontal: 15, flexDirection: 'row', gap: 8 }]} fallbackBackground="rgba(0,0,0,0.35)" colorScheme="dark" interactive>
              <Ionicons name="image-outline" size={20} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{t('Change photo')}</Text>
            </GlassSurface>
          </Pressable>
        ) : null}
        {/* clear of a shut Duo's clock column, which hid Close (31 Dec 2026) */}
        <SafeAreaView edges={['right']} mode="padding" pointerEvents="box-none" style={[s.topBtns, { top: (Platform.OS === 'ios' ? 14 : insets.top + 8) }]}>
          <Pressable onPress={onSwitch} accessibilityRole="button" accessibilityLabel={t('My trips')} hitSlop={6}>
            <GlassSurface style={s.topBtn} fallbackBackground="rgba(0,0,0,0.35)" colorScheme="dark" interactive>
              <Ionicons name="albums-outline" size={21} color="#FFFFFF" />
            </GlassSurface>
          </Pressable>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} hitSlop={6}>
            <GlassSurface style={s.topBtn} fallbackBackground="rgba(0,0,0,0.35)" colorScheme="dark" interactive>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </GlassSurface>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  // one smooth fade: the strips it replaced showed as bands on pale photos
  fade: { position: 'absolute', left: 0, right: 0, top: 0, height: 561, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(18,15,13,0.36) 0%, rgba(18,15,13,0.24) 45%, rgba(30,28,28,0.42) 70%, #2B2B2E 100%)' } as never,
  flag: { width: 58, height: 58, borderRadius: 29, borderWidth: 2.5, borderColor: '#FFFFFF', overflow: 'hidden', backgroundColor: '#FFFFFF' },
  title: { color: '#FFFFFF', fontWeight: '800', textAlign: 'center', letterSpacing: -0.5, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 },
  when: { color: 'rgba(255,255,255,0.92)', fontSize: 19, fontWeight: '600', marginTop: 8, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  dates: { color: '#FFFFFF', fontSize: 17, fontWeight: '600', marginTop: 4, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6 },
  total: { color: 'rgba(255,255,255,0.88)', fontSize: 14.5, fontWeight: '600', marginTop: 8, textAlign: 'center', maxWidth: 320, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 },
  rounds: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 26, marginBottom: 26 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  roundLabel: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '500' },
  card: { alignSelf: 'stretch', borderRadius: 26, paddingVertical: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  cardIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 20, fontWeight: '700', flex: 1 },
  cardValue: { fontSize: 16 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  stopNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  stopNumText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  stopPhoto: { width: 52, height: 52, borderRadius: 12 },
  stopName: { fontSize: 16, lineHeight: 20, fontWeight: '700' },
  stopSub: { fontSize: 13.5 },
  stopOdds: { color: '#E8501A', fontSize: 18, fontWeight: '900' },
  first: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, marginTop: 12 },
  topBtns: { position: 'absolute', left: 0, right: 0, paddingRight: 16, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  topBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
