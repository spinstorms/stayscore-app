/**
 * Plan it like Oliver (stayodds://plan-like-oliver, optional ?q=): type "a week in Thailand in March" and get a route
 * made only of hotels Oliver stayed in and filmed himself, with nights at each stop, the StayOdds score, his own words
 * on why it's in and a link to his video. "Make it a trip" puts it in the Trip Planner with the nights and start date.
 * The phone's AI only reads the sentence (places, month); the route, nights and scores are plain code over our data.
 */
import { useLaptop } from '../lib/laptop';
import { photoBox } from '../lib/floatBox';
import { LaptopTop } from './LaptopTop';
import { ScorePlate } from './GapChip';
import { Ionicons } from '../lib/SystemIcon';
import { fmtNum } from '../lib/format';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { usePageInsets } from '../lib/layout';
import { openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useOnDeviceAI } from '../lib/onDeviceAI';
import { monthName, oliverHotels, planLikeOliver, planSuggestions, savePlanMeta, type OliverPlan, type PlanStop } from '../lib/planLikeOliver';
import { useStayOdds } from '../lib/store';
import { Text, TextInput } from '../lib/TText';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';

const ORANGE = '#E8501A';
const IOS = Platform.OS === 'ios';

/** "Chao Phraya River, Bangkok, Thailand" → "Bangkok" */
function town(h: Hotel): string {
  const parts = String(h.location || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return h.country || '';
  const pick = parts.length >= 3 ? parts[parts.length - 2] : parts.length === 2 && parts[1] === h.country ? parts[0] : parts[parts.length - 1];
  const one = pick === h.country && parts.length > 1 ? parts[0] : pick;
  // "Tubkaak / Krabi" → "Krabi"
  return one.split('/').map((x) => x.trim()).filter(Boolean).pop() || one;
}

const nightsLabel = (n: number) => `${n} ${n === 1 ? t('night') : t('nights')}`;

export default function PlanLikeOliverScreen() {
  const { isDark } = useThemeColors();
  const insets = usePageInsets();
  const router = useRouter();
  const { width: winW } = useWindowDimensions();
  const ai = useOnDeviceAI();
  const { hotels, createTripCollection, setCollectionHotelIds } = useStayOdds();
  const { q } = useLocalSearchParams<{ q?: string }>();

  const bg = isDark ? '#14110F' : '#F7F0E3';
  const card = isDark ? '#1F1B18' : '#FFFFFF';
  const label = isDark ? '#FFFFFF' : '#1D1916';
  const secondary = isDark ? 'rgba(255,255,255,0.68)' : 'rgba(29,25,22,0.64)';
  const hairline = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(29,25,22,0.08)';
  const accent = ORANGE;
  const chipBg = isDark ? 'rgba(255,122,69,0.16)' : 'rgba(232,80,26,0.09)';

  const mine = useMemo(() => oliverHotels(hotels), [hotels]);
  const suggestions = useMemo(() => planSuggestions(hotels), [hotels]);
  // the hero photo: the plan's first stop, else Oliver's best-scored filmed hotel
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<OliverPlan | null>(null);
  const [asked, setAsked] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const heroHotel = plan?.stops[0]?.hotel ?? mine.find((h) => h.overall != null) ?? mine[0];
  const wide = winW >= 700;
  const lap = useLaptop();
  const lapOn = lap.on;
  const contentW = Math.min(winW - insets.left - insets.right, 760);

  const run = useCallback(
    async (words: string) => {
      const query = words.trim();
      if (!query || !hotels.length) return;
      lightImpact();
      setBusy(true);
      setSaved(null);
      setAsked(query);
      try {
        const p = await planLikeOliver(query, hotels);
        setPlan(p);
        setText('');
        setTimeout(() => scrollRef.current?.scrollTo({ y: lapOn ? 0 : wide ? 280 : 330, animated: true }), 250);
      } finally {
        setBusy(false);
      }
    },
    [hotels, wide, lapOn]
  );

  // opened with words already (Ask StayOdds, a link): plan straight away once the hotels are here
  const ranQ = useRef(false);
  useEffect(() => {
    if (ranQ.current || typeof q !== 'string' || !q.trim() || !hotels.length) return;
    ranQ.current = true;
    void run(q);
  }, [q, hotels.length, run]);

  const makeTrip = async () => {
    if (!plan?.stops.length) return;
    lightImpact();
    const ids = plan.stops.map((s) => s.hotel.id);
    const created = createTripCollection(plan.title, ids[0], plan.ask.month);
    if (!created) return;
    setCollectionHotelIds(created.id, ids);
    await savePlanMeta(created.id, plan);
    setSaved(created.id);
  };

  const openTrip = () => {
    if (!saved) return;
    lightImpact();
    router.push({ pathname: '/my-trips', params: { trip: saved } } as never);
  };

  const openHotel = (h: Hotel) => {
    selectionTick();
    router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
  };

  const heroH = wide ? 260 : 300;
  const hero = (
    <View style={[s.hero, lap.on ? { flex: 1, borderRadius: 0 } : { height: heroH }, { backgroundColor: card }]}>
      {heroHotel ? (
        <Image source={resolveHotelPhotoSource(heroHotel.id, heroHotel.thumbnail) as never} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
      ) : null}
      <SmoothShade stops={[[0, 0.35], [0.35, 0.05], [0.55, 0.2], [1, 0.92]]} />
      <View style={s.heroTop}>
        <View style={s.heroBadge}>
          <Ionicons name="videocam" size={14} color="#fff" />
          <Text style={s.heroBadgeText}>{t('{0} hotels we filmed', { 0: mine.length })}</Text>
        </View>
        {heroHotel ? <BrandPlate brand={heroHotel.brand} hotelId={heroHotel.id} height={16} maxWidth={90} /> : null}
      </View>
      <View style={s.heroBottom}>
        <Text style={s.heroTitle}>{t('Plan it like Uncharted Itinerary')}</Text>
        <Text style={s.heroSub}>{t('A route made only of hotels Uncharted Itinerary stayed in and reviewed on film.')}</Text>
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: t('Plan it like Uncharted Itinerary'),
          // the photo says it in full; up here it was cut off after "Itinera..."
          headerTitle: '',
          headerShown: true,
          headerBackTitle: t('Back'),
          headerTintColor: isDark ? '#FFFFFF' : ORANGE,
          headerStyle: { backgroundColor: bg },
          headerTitleStyle: { color: label },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: bg },
        }}
      />
      <ScrollView keyboardDismissMode="on-drag"
        ref={scrollRef}
        style={[{ flex: 1, backgroundColor: bg }, lap.body]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 48, paddingLeft: insets.left, paddingRight: insets.right }}
      >
        <View style={{ width: contentW, alignSelf: 'center', paddingHorizontal: 16, gap: 18, paddingTop: 8 }}>
          {/* hero: a real photo from one of Oliver's own stays */}
          {lap.on ? null : hero}

          {/* the ask */}
          <View style={[s.askCard, { backgroundColor: card, borderColor: hairline }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="sparkles" size={18} color={accent} />
              <Text style={[s.h2, { color: label }]}>{t('Where and how long?')}</Text>
            </View>
            <Text style={[s.body, { color: secondary }]}>
              {ai.available ? t('Say it your way. Your phone reads the places and the month; the route comes from StayOdds data.') : t('Name the places, the nights and the month if you know it.')}
            </Text>
            <View style={[s.inputRow, { borderColor: busy ? accent : hairline, backgroundColor: isDark ? '#15120F' : '#F7F0E3' }]}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('A week in Thailand in March')}
                placeholderTextColor={secondary}
                style={[s.input, { color: label }]}
                returnKeyType="go"
                onSubmitEditing={() => run(text)}
                editable={!busy}
                multiline={false}
                accessibilityLabel={t('Describe your trip')}
              />
              <Pressable
                onPress={() => run(text)}
                disabled={busy || !text.trim()}
                accessibilityRole="button"
                accessibilityLabel={t('Plan my trip')}
                style={[s.goBtn, { backgroundColor: accent, opacity: busy || !text.trim() ? 0.45 : 1 }]}
              >
                {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="arrow-forward" size={22} color="#fff" />}
              </Pressable>
            </View>
            <View style={s.chips}>
              {suggestions.map((sug) => (
                <Pressable key={sug} onPress={() => run(sug)} disabled={busy} style={[s.chip, { backgroundColor: chipBg }]}>
                  <Text style={[s.chipText, { color: accent }]}>{sug}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {busy && !plan ? <ActivityIndicator color={accent} style={{ marginTop: 12 }} /> : null}

          {plan ? <PlanView plan={plan} asked={asked} colours={{ card, label, secondary, hairline, accent, chipBg, isDark }} wide={wide} onHotel={openHotel} /> : null}

          {plan?.stops.length ? (
            <View style={{ gap: 10 }}>
              {saved ? (
                <Pressable onPress={openTrip} style={[s.bigBtn, { backgroundColor: isDark ? '#2A2420' : '#1D1916' }]} accessibilityRole="button">
                  <Ionicons name="checkmark-circle" size={22} color="#5DD39E" />
                  <Text style={s.bigBtnText}>{t('Trip made. Open it')}</Text>
                  <Ionicons name="chevron-forward" size={20} color="#fff" />
                </Pressable>
              ) : (
                <Pressable onPress={makeTrip} style={[s.bigBtn, { backgroundColor: accent }]} accessibilityRole="button">
                  <Ionicons name="map" size={20} color="#fff" />
                  <Text style={s.bigBtnText}>{t('Make it a trip')}</Text>
                </Pressable>
              )}
              <Text style={[s.small, { color: secondary }]}>
                {t('Hotels, order and nights come from StayOdds data. Change anything in the Trip Planner.')}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
      <LaptopTop lap={lap}>{hero}</LaptopTop>
    </>
  );
}

type Colours = { card: string; label: string; secondary: string; hairline: string; accent: string; chipBg: string; isDark: boolean };

function PlanView({ plan, asked, colours: c, wide, onHotel }: { plan: OliverPlan; asked: string; colours: Colours; wide: boolean; onHotel: (h: Hotel) => void }) {
  if (!plan.stops.length) {
    const where = plan.ask.places.length ? plan.ask.places.join(', ') : '';
    return (
      <View style={[s.askCard, { backgroundColor: c.card, borderColor: c.hairline, alignItems: 'center', paddingVertical: 28 }]}>
        <Ionicons name="compass-outline" size={34} color={c.accent} />
        <Text style={[s.h2, { color: c.label, textAlign: 'center' }]}>
          {where ? t('We haven’t filmed a stay in {0} yet', { 0: where }) : t('Which places?')}
        </Text>
        <Text style={[s.body, { color: c.secondary, textAlign: 'center' }]}>
          {where ? t('Try another country or island. The ideas above are all places we have stayed.') : t('Name a country, island or city, like Bali, Maldives or Japan.')}
        </Text>
      </View>
    );
  }
  const places = [...new Set(plan.stops.map((x) => x.place))];
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 4 }}>
        <Text style={[s.kicker, { color: c.accent }]}>{t('Uncharted Itinerary’s route')}</Text>
        <Text style={[s.planTitle, { color: c.label }]}>{plan.title}</Text>
        <Text style={[s.body, { color: c.secondary }]}>
          {[nightsLabel(plan.totalNights), `${plan.stops.length} ${plan.stops.length === 1 ? t('stop') : t('stops')}`, places.length > 1 ? places.join(' · ') : '']
            .filter(Boolean)
            .join('  ·  ')}
          {!plan.ask.nightsGiven ? `  ·  ${t('a week, as no length was given')}` : ''}
        </Text>
        <Text style={[s.small, { color: c.secondary, textAlign: 'left' }]} numberOfLines={2}>
          “{asked}”
        </Text>
      </View>

      <RouteLine stops={plan.stops} c={c} />

      {plan.missing.length ? (
        <View style={[s.note, { backgroundColor: c.chipBg }]}>
          <Ionicons name="information-circle" size={18} color={c.accent} />
          <Text style={[s.noteText, { color: c.label }]}>{t('No filmed stay in {0} yet, so the nights go to the other places.', { 0: plan.missing.join(', ') })}</Text>
        </View>
      ) : null}

      <View style={{ gap: 0 }}>
        {plan.stops.map((stop, i) => (
          <StopCard key={stop.hotel.id} stop={stop} index={i} last={i === plan.stops.length - 1} c={c} wide={wide} month={plan.ask.month} onHotel={onHotel} />
        ))}
      </View>
    </View>
  );
}

/** The route at a glance: a line of stops, each a photo circle with its town and nights. */
function RouteLine({ stops, c }: { stops: PlanStop[]; c: Colours }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4, paddingRight: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        {stops.map((st, i) => (
          <View key={st.hotel.id} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ alignItems: 'center', width: 92, gap: 6 }}>
              <View style={[s.dotRing, { borderColor: c.accent }]}>
                <Image source={resolveHotelPhotoSource(st.hotel.id, st.hotel.thumbnail) as never} style={s.dotPhoto} contentFit="cover" />
                <View style={[s.dotNum, { backgroundColor: c.accent }]}>
                  <Text style={s.dotNumText}>{i + 1}</Text>
                </View>
              </View>
              <Text style={[s.dotTown, { color: c.label }]} numberOfLines={1}>
                {town(st.hotel)}
              </Text>
              <Text style={[s.dotNights, { color: c.accent }]}>{nightsLabel(st.nights)}</Text>
            </View>
            {i < stops.length - 1 ? (
              <View style={{ width: 28, height: 64, justifyContent: 'center', alignItems: 'center' }}>
                <View style={{ height: 3, width: 28, borderRadius: 2, backgroundColor: c.accent, opacity: 0.55 }} />
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function StopCard({ stop, index, last, c, wide, month, onHotel }: { stop: PlanStop; index: number; last: boolean; c: Colours; wide: boolean; month?: number; onHotel: (h: Hotel) => void }) {
  const h = stop.hotel;
  const photoH = wide ? 230 : 200;
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      {/* the route line down the side */}
      <View style={{ width: 30, alignItems: 'center' }}>
        <View style={[s.railDot, { backgroundColor: c.accent }]}>
          <Text style={s.railDotText}>{index + 1}</Text>
        </View>
        {!last ? <View style={{ flex: 1, width: 3, borderRadius: 2, backgroundColor: c.accent, opacity: 0.35, marginVertical: 4 }} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : 18, gap: 8 }}>
        {stop.kmFromPrev != null && stop.kmFromPrev > 0 ? (
          <Text style={[s.small, { color: c.secondary, textAlign: 'left', marginTop: 4 }]}>{t('About {0} km from the last stop', { 0: fmtNum(stop.kmFromPrev) })}</Text>
        ) : null}
        <Pressable onPress={() => onHotel(h)} style={[s.stopCard, { backgroundColor: c.card, borderColor: c.hairline }]} accessibilityRole="button" accessibilityLabel={h.name}>
          <View style={{ height: photoH }}>
            <Image source={resolveHotelPhotoSource(h.id, h.thumbnail) as never} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
            <SmoothShade stops={[[0, 0.3], [0.3, 0], [0.55, 0.1], [1, 0.85]]} />
            <View style={s.photoTop}>
              <View style={s.logoPlate}>
                <BrandPlate brand={h.brand} hotelId={h.id} height={18} maxWidth={96} />
              </View>
              {stop.score != null ? (
                <ScorePlate value={stop.score} size={22} logoFor={h} />
              ) : null}
            </View>
            <View style={s.photoBottom}>
              <Text style={s.stopName} numberOfLines={2}>
                {h.name}
              </Text>
              <Text style={s.stopPlace} numberOfLines={1}>
                {[town(h), h.country].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')}
              </Text>
            </View>
          </View>
          <View style={{ padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <View style={[s.pill, { backgroundColor: c.chipBg }]}>
                <Ionicons name="moon" size={13} color={c.accent} />
                <Text style={[s.pillText, { color: c.accent }]}>{nightsLabel(stop.nights)}</Text>
              </View>
              <View style={[s.pill, { backgroundColor: c.chipBg }]}>
                <Ionicons name="checkmark-done" size={14} color={c.accent} />
                <Text style={[s.pillText, { color: c.accent }]}>{t('We stayed here')}</Text>
              </View>
              {month && stop.goodMonth != null ? (
                <View style={[s.pill, { backgroundColor: stop.goodMonth ? 'rgba(46,160,110,0.14)' : 'rgba(200,140,20,0.14)' }]}>
                  <Ionicons name={stop.goodMonth ? 'sunny' : 'partly-sunny'} size={13} color={stop.goodMonth ? '#2EA06E' : '#C88C14'} />
                  <Text style={[s.pillText, { color: stop.goodMonth ? '#2EA06E' : '#B07A10' }]}>
                    {stop.goodMonth ? t('Good in {0}', { 0: monthName(month) }) : t('Off season in {0}', { 0: monthName(month) })}
                  </Text>
                </View>
              ) : null}
            </View>
            {stop.why ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ width: 3, borderRadius: 2, backgroundColor: c.accent }} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[s.why, { color: c.label }]}>{t(stop.why)}</Text>
                  {stop.verdict ? <Text style={[s.verdict, { color: c.secondary }]}>{t(stop.verdict)}</Text> : null}
                </View>
              </View>
            ) : null}
            {stop.videoUrl ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  void openExternalUrl(stop.videoUrl!);
                }}
                style={[s.watchBtn, { borderColor: c.hairline }]}
                accessibilityRole="link"
                accessibilityLabel={t('Watch the review')}
              >
                <View style={s.playIcon}>
                  <Ionicons name="play" size={14} color="#fff" />
                </View>
                <Text style={[s.watchText, { color: c.label }]}>{t('Watch the review')}</Text>
                <Ionicons name="open-outline" size={16} color={c.secondary} />
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: 24, overflow: 'hidden', justifyContent: 'space-between' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  heroBadgeText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  heroBottom: { padding: 18, gap: 6 },
  heroTitle: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: -0.5 },
  heroSub: { color: 'rgba(255,255,255,0.92)', fontSize: 16, lineHeight: 22, fontWeight: '500' },
  askCard: { borderRadius: 20, padding: 16, gap: 12, borderWidth: StyleSheet.hairlineWidth },
  h2: { fontSize: 20, fontWeight: '800' },
  body: { fontSize: 16, lineHeight: 22 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, borderWidth: 1.5, paddingLeft: 14, paddingRight: 6, minHeight: 58 },
  input: { flex: 1, fontSize: 18, paddingVertical: 12 },
  goBtn: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  chipText: { fontSize: 15, fontWeight: '700' },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  planTitle: { fontSize: 30, fontWeight: '800', letterSpacing: -0.4 },
  small: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: 14 },
  noteText: { flex: 1, fontSize: 15, lineHeight: 20 },
  dotRing: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, padding: 2 },
  dotPhoto: { width: 54, height: 54, borderRadius: 27 },
  dotNum: { position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  dotNumText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  dotTown: { fontSize: 14, fontWeight: '700', maxWidth: 92 },
  dotNights: { fontSize: 13, fontWeight: '700', marginTop: -4 },
  railDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  railDotText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  stopCard: { borderRadius: 20, overflow: 'hidden', ...photoBox },
  photoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 12 },
  logoPlate: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  scorePill: { borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center' },
  scoreText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  scoreSub: { color: 'rgba(255,255,255,0.9)', fontSize: 10, fontWeight: '700', marginTop: -2 },
  photoBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 14, gap: 2 },
  stopName: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.2 },
  stopPlace: { color: 'rgba(255,255,255,0.92)', fontSize: 15, fontWeight: '600' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  pillText: { fontSize: 14, fontWeight: '700' },
  why: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  verdict: { fontSize: 15, lineHeight: 21 },
  watchBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11 },
  playIcon: { width: 28, height: 20, borderRadius: 6, backgroundColor: '#FF0000', alignItems: 'center', justifyContent: 'center' },
  watchText: { flex: 1, fontSize: 16, fontWeight: '700' },
  bigBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 18, paddingVertical: 17 },
  bigBtnText: { color: '#fff', fontSize: 18, fontWeight: '800' },
});
