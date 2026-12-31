import { inTime } from '../lib/countdown';
import { Ionicons } from '../lib/SystemIcon';
import { Image } from './SafeImage';
import { facePhoto } from '../lib/photoSharp';
import React, { useMemo } from 'react';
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
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { GlassSurface } from './GlassSurface';

/**
 * A trip's cover (Oliver 15 Dec 2026, from Tripsy's trip page): the first hotel's photo across the top, a round flag
 * for home and for every country on the trip, the trip's name big, how far off it is and how long, the dates, round
 * buttons for what you do next, then the stops in a white card. Opens over the trip planner when you tap the trip's name.
 */
export type TripCoverStop = { hotel: Hotel; nights: number; checkIn: string; odds: number | null };

export function TripCover({
  photo: chosen,
  onPhoto,
  visible,
  onClose,
  name,
  stops,
  homeAirport,
  leaves,
  odds,
  total,
  flights,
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
  onClose: () => void;
  name: string;
  stops: TripCoverStop[];
  /** the airport the trip starts from (its country's flag goes first, as Tripsy shows home) */
  homeAirport?: string | null;
  /** the day you leave home, when the flight goes before the first check-in */
  leaves?: string;
  odds: number | null;
  total: string;
  flights: number;
  onSwitch: () => void;
  onAddHotel: () => void;
  onFlights: () => void;
  onWeather: () => void;
  onShare: () => void;
  onStop: (h: Hotel) => void;
}) {
  const insets = useSafeAreaInsets();
  const coverFirst = useCoverFirst();
  const { width } = useWindowDimensions();
  const { isDark } = useThemeColors();
  const first = stops[0]?.hotel;
  // the first gallery photo is sometimes a small one, or the hotel's logo: its sharp face instead
  const face = !chosen && first ? facePhoto(first) : null;
  const photo = chosen ?? face?.source;
  const start = stops[0]?.checkIn;
  const away = leaves || start;
  const end = stops.length ? addDaysIso(stops[stops.length - 1].checkIn, stops[stops.length - 1].nights) : undefined;
  const nights = stops.reduce((n, s) => n + s.nights, 0);

  // home first, then each country in the order you reach it
  const flags = useMemo(() => {
    const out: string[] = [];
    const home = airportCountry(homeAirport);
    if (home) out.push(home);
    for (const s of stops) {
      const iso = isoForCountry(s.hotel.country);
      if (iso && !out.includes(iso)) out.push(iso);
    }
    return out.filter((iso) => FLAG_IMAGES[iso]).slice(0, 6);
  }, [homeAirport, stops]);

  const when = useMemo(() => {
    if (!start || !end) return '';
    const today = new Date();
    const d0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const days = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - d0) / 86400000);
    const toStart = days(away ?? start);
    const sinceEnd = -days(end);
    const length = nights === 1 ? t('1-night trip') : t('{0}-night trip', { 0: nights });
    if (toStart > 1) return `${inTime(toStart)} · ${length}`;
    if (toStart === 1) return `${t('Tomorrow')} · ${length}`;
    if (toStart === 0) return `${t('Starts today')} · ${length}`;
    if (sinceEnd < 0) return `${t('Day {0} of {1}', { 0: 1 - toStart, 1: nights + 1 })}`;
    return `${sinceEnd <= 1 ? t('Just ended') : t('{0} days ago', { 0: sinceEnd })} · ${length}`;
  }, [start, end, nights, away]);

  // the title as big as fits on one or two lines
  const longest = Math.max(1, ...name.split(/\s+/).map((w) => w.length));
  const titleSize = Math.max(28, Math.min(46, Math.floor((Math.min(width, 640) - 64) / (longest * 0.6))));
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
    <Modal bar="light" visible={visible} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#2B2B2E' }}>
        {photo ? <Image source={photo} placeholder={face?.placeholder} placeholderContentFit="cover" style={[StyleSheet.absoluteFill, { height: 560 }]} contentFit="cover" transition={200} /> : null}
        {/* the photo fades into the dark grey below it, so the white text and buttons always read */}
        <View style={[StyleSheet.absoluteFill, { height: 560, backgroundColor: 'rgba(0,0,0,0.30)' }]} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: 380 + i * 30, height: 30, backgroundColor: `rgba(43,43,46,${0.15 + i * 0.17})` }} />
        ))}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 560, bottom: 0, backgroundColor: '#2B2B2E' }} />

        <ScrollView contentContainerStyle={{ paddingTop: (Platform.OS === 'ios' ? 20 : insets.top) + 70, paddingBottom: insets.bottom + 40, paddingHorizontal: 20, alignItems: 'center' }}>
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
          {start && end ? <Text style={s.dates}>{`${formatShortDateIso(start)} → ${formatShortDateIso(end)}`}</Text> : null}
          {odds != null ? (
            <View style={s.scorePill}>
              <Text style={s.scoreText}>{`${odds}%`}</Text>
              <Text style={s.scoreSub} numberOfLines={1}>StayOdds</Text>
            </View>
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
                {stops.length === 1 ? t('1 stay') : t('{0} stays', { 0: stops.length })}
              </Text>
            </View>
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
                  <BrandPlate brand={st.hotel.brand} hotelId={st.hotel.id} height={13} maxWidth={90} bare />
                  <Text style={[s.stopName, { color: ink }]} numberOfLines={1}>{st.hotel.name}</Text>
                  <Text style={[s.stopSub, { color: sub }]} numberOfLines={1}>
                    {`${formatShortDateIso(st.checkIn)} · ${st.nights} ${st.nights === 1 ? t('night') : t('nights')}`}
                  </Text>
                </View>
                {st.odds != null ? <Text style={s.stopOdds}>{`${st.odds}%`}</Text> : null}
              </Pressable>
            ))}
          </View>

          <View style={[s.card, s.first, { backgroundColor: card }]}>
            <Text style={{ flex: 1, color: ink, fontSize: 16, lineHeight: 21, fontWeight: '700' }} maxFontSizeMultiplier={1.4}>{t('Show this cover first')}</Text>
            <Switch value={coverFirst} onValueChange={(v) => { lightImpact(); setCoverFirst(v); }} trackColor={{ true: '#E8501A', false: isDark ? '#4A443C' : '#D9CFC2' }} thumbColor="#FFFFFF" accessibilityLabel={t('Show this cover first')} />
          </View>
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
  flag: { width: 58, height: 58, borderRadius: 29, borderWidth: 2.5, borderColor: '#FFFFFF', overflow: 'hidden', backgroundColor: '#FFFFFF' },
  title: { color: '#FFFFFF', fontWeight: '800', textAlign: 'center', letterSpacing: -0.5, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 8 },
  when: { color: 'rgba(255,255,255,0.92)', fontSize: 19, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  dates: { color: 'rgba(255,255,255,0.85)', fontSize: 17, marginTop: 4, textAlign: 'center' },
  scorePill: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 14, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)' },
  scoreText: { color: '#FF8B5E', fontSize: 20, fontWeight: '900' },
  total: { color: 'rgba(255,255,255,0.88)', fontSize: 14.5, fontWeight: '600', marginTop: 8, textAlign: 'center', maxWidth: 320, textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 6 },
  scoreSub: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', maxWidth: 220 },
  rounds: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 26, marginBottom: 26 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  roundLabel: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '500' },
  card: { alignSelf: 'stretch', borderRadius: 26, paddingVertical: 6, maxWidth: 640, width: '100%' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  cardIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 20, fontWeight: '700', flex: 1 },
  cardValue: { fontSize: 16 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  stopNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#E8501A', alignItems: 'center', justifyContent: 'center' },
  stopNumText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  stopPhoto: { width: 52, height: 52, borderRadius: 12 },
  stopName: { fontSize: 16, fontWeight: '700' },
  stopSub: { fontSize: 13.5 },
  stopOdds: { color: '#E8501A', fontSize: 18, fontWeight: '900' },
  first: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, marginTop: 12 },
  topBtns: { position: 'absolute', left: 0, right: 0, paddingRight: 16, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  topBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
