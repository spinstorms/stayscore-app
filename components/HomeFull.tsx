/**
 * The full Home as tabs (Oliver, 27 Dec 2026: "I really like these, and I like the tabs. I think that's a great way of not
 * overloading the information on the page"): Today (your flight, where you sleep, the score of the day, prices, packing),
 * Near you (map, list, alert), Discover (collections, best scores, every other page) and Films. Only the open tab is built.
 */
import { useMainUse } from '../lib/mainUse';
import { router } from 'expo-router';
import { photoBox } from '../lib/floatBox';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Switch } from './Switch';
import { openExternalUrl } from '../lib/api';
import { BRAND } from '../lib/brand';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { collectionPhoto, useCollections } from '../lib/collections';
import { calendarDaysUntil, inTime } from '../lib/countdown';
import { shortDate } from '../lib/dates';
import { applyLiveTimes, useLiveFlight, legEnds } from '../lib/flightStatus';
import { fmtNum } from '../lib/format';
import { HOME_TINY } from '../lib/homePhotos';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { lightImpact } from '../lib/haptics';
import { legTimes, useHomeTimeZone } from '../lib/homeTime';
import { getLanguage, t } from '../lib/i18n';
import { routes } from '../lib/nav';
import { formatDistance } from '../lib/nearby';
import { planePhotos } from '../lib/planePhotos';
import { usePriceWatches, watchKey } from '../lib/priceWatch';
import { computeStayOdds } from '../lib/scoring';
import { useStayOdds, type TripCollection } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { getCurrencySymbol } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel, VideoItem } from '../lib/types';
import { AILogoRow } from './AILogos';
import { AirlineBadge } from './AirlineBadge';
import { AskHomeCard } from './AskHomeCard';
import { HomeTripMap } from './HomeTripMap';
import { BrandPlate } from './BrandPlate';
import CompareMap from './CompareMap';
import { DemoLiveBanner } from './DemoLiveBanner';
import { FeatureTip } from './FeatureTip';
import { Group, LineRow, ToolGrid } from './FullPage';
import { LaptopHotel, LaptopPhoto } from './LaptopTop';
import { gapInfo, GapTag, ScorePlate } from './GapChip';
import { openGuide } from './GuideSheet';
import { InsightBox } from './InsightBox';
import { RoutesCard, ComingFlights, FlyingCard, useMyFlights } from './FlightsAtHome';
import { AddFlightBig, Choice, FlightTiles, NextFlightChoice, useLooseFlight, useWeatherFace } from './SimpleHome';
import { BoxIn, PressableBounce } from './Motion';
import { PackingCard } from './PackingCard';
import { PriceDropCards } from './PriceDropCard';
import { Private } from './Private';
import { RateScoutHomeCard, useHomeScout } from './RateScoutHomeCard';
import { Image } from './SafeImage';
import { SotdPhotoTile, TripPhotoTile, useHomeTrip, useSotdPick } from './ScoreOfTheDay';
import { SmoothShade } from './SmoothShade';
import { openFeedback, openSuggestHotel } from './SupportModals';
import { TipBubble } from './TipBubble';
import { useNearYou } from './useNearYou';
import { openWhatsNew } from './WelcomeTour';
import { useFlightHold } from './FlightHold';
import { CheckInCard, filmPhoto, FlightIslandCard, NextFlightCard, ShareFlightChip, TripMapTile, TripPager, useDemoFlightState, useTripFlights, useTripList, type NextFlight } from './WideHome';
import { widgetMakerAvailable } from './WidgetMakerScreen';

export type HomeTab = 'today' | 'near' | 'discover' | 'films';
export const HOME_TABS = [
  { k: 'today', n: 'Today' },
  { k: 'near', n: 'Near you' },
  { k: 'discover', n: 'Discover' },
  { k: 'films', n: 'Films' },
] as const;

const GAP = 14;
const go = (to: unknown) => {
  lightImpact();
  router.push(to as never);
};

type Props = {
  tab: HomeTab;
  hotels: Hotel[];
  /** hotels scored by at least two guest sources */
  detailed: Hotel[];
  trips: TripCollection[];
  videos: VideoItem[];
  top: { hotel: Hotel; odds: number }[];
  recentIds: string[];
  focused: boolean;
  /** the standing-phone tip, on a phone with a flight soon */
  tentTip: boolean;
  /** the hinge of a book foldable: the two columns keep this far apart */
  foldGap: number;
  onOpen: (h: Hotel) => void;
  onAsk: (q: string) => void;
  /** half folded like a laptop: the open tab's first picture stands in the top half (HomeFullTop) */
  lap?: boolean;
};

export function HomeFull(p: Props) {
  // the page's own width, whatever the device: side bars and split screens are already taken off
  const [w, setW] = useState(0);
  return (
    <View style={{ marginTop: 4 }} onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}>
      {!w ? null : p.tab === 'today' ? <Today {...p} w={w} /> : p.tab === 'near' ? <Near {...p} w={w} /> : p.tab === 'discover' ? <Discover {...p} w={w} /> : <Films {...p} w={w} />}
    </View>
  );
}

/** your own flight, from the day before until after landing: it has the top half of the page */
function useFlightOnTop(trips: TripCollection[], hotels: Hotel[]): { next: NextFlight; trip: TripCollection } | null {
  const next = useTripFlights(trips).best;
  const trip = next && !next.demo ? trips.find((x) => x.id === next.tripId) : undefined;
  // eslint-disable-next-line react-hooks/purity
  return next && trip && hotels.length && next.at - Date.now() < 24 * 3600000 ? { next, trip } : null;
}

/** The top half of the full Home while the phone is folded like a laptop: the open tab's own main thing. */
export function HomeFullTop({ tab, hotels, detailed, trips, videos, top, onOpen }: Pick<Props, 'tab' | 'hotels' | 'detailed' | 'trips' | 'videos' | 'top' | 'onOpen'>) {
  return tab === 'near' ? <NearTop hotels={detailed.length ? detailed : hotels} top={top} onOpen={onOpen} />
    : tab === 'discover' ? <DiscoverTop hotels={hotels} />
    : tab === 'films' ? <FilmsTop hotels={hotels} videos={videos} />
    : <TodayTop hotels={hotels} trips={trips} onOpen={onOpen} />;
}

/** the score of the day, over the whole top half (also on the short Hotels page) */
export function SotdTop({ hotels, onOpen }: { hotels: Hotel[]; onOpen: (h: Hotel) => void }) {
  const sotd = useSotdPick(hotels);
  if (!sotd) return null;
  return <LaptopHotel h={sotd.h} line={[t('Score of the day'), sotd.h.location || sotd.h.country].filter(Boolean).join(' · ')} onPress={() => onOpen(sotd.h)} />;
}

/** a flight opens its own page, never Trips: one added by its number is in no trip (Oliver, 30 Dec 2026) */
const toFlight = (leg: NextFlight['leg']) => { lightImpact(); router.navigate(routes.flights(leg) as never); };

function TodayTop({ hotels, trips, onOpen }: Pick<Props, 'hotels' | 'trips' | 'onOpen'>) {
  const flight = useFlightOnTop(trips, hotels);
  if (!flight) return <SotdTop hotels={hotels} onOpen={onOpen} />;
  return <FlightIslandCard hotels={hotels} trip={flight.trip} next={flight.next} onOpen={() => toFlight(flight.next.leg)} fill hideRing marginBottom={0} />;
}

function NearTop({ hotels, top, onOpen }: Pick<Props, 'hotels' | 'top' | 'onOpen'>) {
  const { isDark } = useThemeColors();
  const near = useNearYou(hotels);
  const pins = useMemo(() => nearPins(near.nearby), [near.nearby]);
  if (pins.length) {
    return (
      <Pressable onPress={openNearMap} accessibilityRole="button" accessibilityLabel={t('See the hotels near me on the map')} style={{ flex: 1 }}>
        <CompareMap key={pins.map((x) => x.id).join('|')} hotels={pins} places={[]} lines={[]} fit={pins} isDark={isDark} still />
        <OpenMapPill />
      </Pressable>
    );
  }
  return top[0] ? <LaptopHotel h={top[0].hotel} onPress={() => onOpen(top[0].hotel)} /> : null;
}

function DiscoverTop({ hotels }: { hotels: Hotel[] }) {
  const first = useCovers(hotels)[0];
  if (!first) return null;
  return <LaptopPhoto title={first.c.short} sub={t('{0} hotels', { 0: fmtNum(first.count) })} photo={collectionPhoto(first.first.id, first.first.thumbnail)} logo={<BrandPlate brand={first.first.brand} hotelId={first.first.id} height={26} maxWidth={140} />} onPress={() => router.push({ pathname: '/collections', params: { c: first.c.slug } } as never)} />;
}

function FilmsTop({ hotels, videos }: Pick<Props, 'hotels' | 'videos'>) {
  const v = videos.find((x) => !x.isShort);
  if (!v) return null;
  const [name, ...rest] = v.title.split(' | ');
  return <LaptopPhoto title={name} sub={rest.join(' · ')} photo={filmPhoto(v, hotels)} logo={<View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={26} color="#FFFFFF" /></View>} onPress={() => openExternalUrl(v.url)} />;
}

function Thumb({ h, size = 56 }: { h: Hotel; size?: number }) {
  const { isDark } = useThemeColors();
  const src = resolveHotelPhotoSource(h.id, h.thumbnail);
  return (
    <View style={{ width: size, height: size, borderRadius: 14, overflow: 'hidden', backgroundColor: isDark ? '#2B2521' : '#F3E3D6' }}>
      {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
    </View>
  );
}

function Title({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  const { colors, isDark } = useThemeColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 12, minHeight: 34 }}>
      <Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{children}</Text>
      {action ? (
        <Pressable onPress={() => { lightImpact(); onAction?.(); }} hitSlop={12} accessibilityRole="button">
          <Text style={{ fontSize: 16, fontWeight: '700', color: isDark ? '#FF8B5E' : '#C2410C' }} maxFontSizeMultiplier={1.4}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A photo with its name on it: a collection, a hotel, a film. */
function PhotoCard({ w, h, photo, name, line, score, brand, hotelId, play, onPress }: { w: number; h: number; photo: React.ComponentProps<typeof Image>['source']; name: string; line?: string; score?: number; brand?: string | null; hotelId?: string; play?: boolean; onPress: () => void }) {
  return (
    <BoxIn style={{ width: w }}>
    <PressableBounce
      scaleTo={0.97}
      wrapStyle={{ width: w }}
      style={{ width: w, minHeight: h, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1D1916', justifyContent: 'space-between' }}
      onPress={() => { lightImpact(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={[play ? t('Watch') : null, name, line, score != null ? `${score}%` : null].filter(Boolean).join(', ')}
    >
      {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <SmoothShade stops={[[0, 0.3], [0.3, 0], [0.45, 0.1], [1, 1]]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 11, minHeight: 42 }}>
        {play ? <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play" size={16} color="#FFFFFF" /></View> : <BrandPlate brand={brand} hotelId={hotelId} height={17} maxWidth={Math.min(96, w * 0.5)} />}
      </View>
      <View style={{ padding: 13, flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 }}>
        <View style={{ flexShrink: 1, flexGrow: 1, flexBasis: 90, gap: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 22, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{name}</Text>
          {line ? <Text style={{ color: '#FFFFFF', fontSize: 14.5, lineHeight: 19, fontWeight: '600' }} maxFontSizeMultiplier={1.4}>{line}</Text> : null}
        </View>
        {score != null ? <ScorePlate value={score} size={20} /> : null}
      </View>
    </PressableBounce>
    </BoxIn>
  );
}

// ---------------------------------------------------------------- Today

/** No trip yet (or the example one was hidden): somewhere to start, so the room beside the photo is never empty. */
function StartTrip({ hotels, avoid, stretch }: { hotels: Hotel[]; /** already on the page */ avoid?: string; stretch?: boolean }) {
  const { showExampleTrip } = useStayOdds();
  const h = useMemo(() => {
    let best: Hotel | undefined;
    let top = -1;
    for (const x of hotels) {
      const own = computeStayOdds(x);
      if (x.id === avoid || !own.firstHand || !x.thumbnail) continue;
      if ((own.greatStayOdds ?? 0) > top) { best = x; top = own.greatStayOdds ?? 0; }
    }
    return best;
  }, [hotels, avoid]);
  const src = h ? resolveHotelPhotoSource(h.id, h.thumbnail) : undefined;
  const btn = { minHeight: 46, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 18, borderRadius: 23 };
  return (
    <BoxIn style={{ flexGrow: stretch ? 1 : 0, minHeight: 230, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1D1916', justifyContent: 'flex-end' }}>
      {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <SmoothShade stops={[[0, 0], [0.35, 0.12], [1, 0.95]]} />
      <View style={{ padding: 16, gap: 4 }}>
        <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 25, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 }} maxFontSizeMultiplier={1.3}>{t('Where next?')}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '600' }} maxFontSizeMultiplier={1.3}>{t('Put your hotels and flights in one place, with the weather and prices for every stop.')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 10 }}>
          <PressableBounce scaleTo={0.95} onPress={() => go(routes.trips())} accessibilityRole="button" style={[btn, { backgroundColor: '#E8501A' }]}>
            <Ionicons name="briefcase" size={17} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{t('Plan a trip')}</Text>
          </PressableBounce>
          <PressableBounce scaleTo={0.95} onPress={() => { lightImpact(); showExampleTrip(); }} accessibilityRole="button" style={[btn, { backgroundColor: 'rgba(255,255,255,0.94)' }]}>
            <Ionicons name="eye-outline" size={17} color="#1B1A17" />
            <Text style={{ color: '#1B1A17', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{t('See an example trip')}</Text>
          </PressableBounce>
        </View>
      </View>
    </BoxIn>
  );
}

/** The next flight: your plane, where and when. On the day it follows the flight like the Lock Screen (FlightIslandCard). */
function FlightToday({ hotels, trip, next, onOpenTrips }: { hotels: Hotel[]; trip: TripCollection; next: NextFlight; onOpenTrips: () => void }) {
  const { colors, isDark } = useThemeColors();
  const homeZone = useHomeTimeZone();
  const { leg, demo } = next;
  const hold = useFlightHold(next, trip.name);
  const planned = legTimes(leg, homeZone);
  const live = useLiveFlight(demo ? undefined : leg.carrier, leg.date, planned.depart ?? undefined, planned.arrive && !planned.estimated ? planned.arrive : undefined, legEnds(leg));
  const lt = applyLiveTimes(planned, live);
  const demoOn = useDemoFlightState(demo);
  const stay = useMemo(() => trip.hotelIds.map((id) => hotels.find((h) => h.id === id)).find((h): h is Hotel => Boolean(h)), [trip.hotelIds, hotels]);
  const planes = planePhotos(leg.carrier, live?.aircraft ?? leg.aircraft);
  const [failed, setFailed] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const dep = lt.depart?.getTime();
  if (demoOn || (!demo && dep != null && now > dep - 24 * 3600000)) return <FlightIslandCard hotels={hotels} trip={trip} next={next} onOpen={() => toFlight(leg)} hideRing marginBottom={0} />;
  const plane = planes.find((x) => !failed.includes(x.uri));
  const photo = plane ? { uri: plane.uri } : stay ? resolveHotelPhotoSource(stay.id, stay.thumbnail) : undefined;
  const place = lt.arrivePlace || leg.toCode || trip.name;
  const days = calendarDaysUntil(leg.date);
  const when = days != null && days >= 0 ? inTime(days) : '';
  // "Bangkok in 6 months" reads as one line in English; other languages keep the two apart
  const title = !when ? place : getLanguage() === 'en' ? `${place} ${when.charAt(0).toLowerCase()}${when.slice(1)}` : `${place} · ${when}`;
  const [lands, ...later] = (lt.arriveLocal || leg.arriveTime || '').split(' ');
  const plus = later.join(' ').replace(/d$/, '');
  const leaves = (lt.departLocal || leg.departTime || '').split(' ')[0];
  const soft = { fontSize: 15, lineHeight: 20, color: colors.inkSecondary } as const;
  const big = { fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, color: colors.inkPrimary, fontVariant: ['tabular-nums' as const] } as const;
  const end = (name: string | undefined, code: string | undefined, time: string, more: string, right?: boolean) => (
    <View style={{ flexShrink: 1, alignItems: right ? 'flex-end' : 'flex-start' }}>
      <Text style={[soft, right ? { textAlign: 'right' } : null]} maxFontSizeMultiplier={1.4}>{[name, code].filter((x, i, a) => x && a.indexOf(x) === i).join(' ')}</Text>
      {time ? (
        <Text style={big} maxFontSizeMultiplier={1.3}>
          {time}
          {more ? <Text style={{ fontSize: 15, fontWeight: '800', color: colors.inkPrimary }}>{` ${more}`}</Text> : null}
        </Text>
      ) : null}
    </View>
  );
  // drawn dot by dot: iOS turned one of two dotted borders into a solid line
  const dots = <View style={{ flex: 1, height: 3, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden', gap: 4 }}>{Array.from({ length: 60 }, (_, i) => <View key={i} style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: isDark ? '#5B5047' : '#CDBFAE' }} />)}</View>;
  return (
    <BoxIn style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', ...photoBox }}>
      {hold.sheet}
      <PressableBounce
        scaleTo={0.98}
        {...hold.press}
        onPress={() => toFlight(leg)}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${[leg.carrier, `${leg.fromCode ?? ''} ${leaves}`, `${leg.toCode ?? ''} ${lands}`].filter(Boolean).join(', ')}`}
        accessibilityHint={t('Opens this flight in Flights')}
      >
        {/* the shape inside, the height limit outside: together on one box they made it narrower than the card on a tablet, with
            a white strip beside the plane (28 Dec 2026) */}
        <View style={{ maxHeight: 260, width: '100%', overflow: 'hidden', justifyContent: 'center', backgroundColor: '#8FB4D8' }}>
          <View style={{ aspectRatio: 1.95, width: '100%', flexShrink: 0 }}>
            {photo ? <Image source={photo} onError={plane ? () => setFailed((m) => [...m, plane.uri]) : undefined} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={plane ? { top: '28%', left: '50%' } : 'center'} cachePolicy="memory-disk" /> : null}
          </View>
          {demo ? <View style={{ position: 'absolute', left: 12, top: 12, backgroundColor: 'rgba(20,17,15,0.78)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 }}><Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }} maxFontSizeMultiplier={1.3}>{t('Demo trip')}</Text></View> : null}
        </View>
        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.4, color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{title}</Text>
            <AirlineBadge carrier={leg.carrier} height={34} orCode />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            {end(lt.departPlace, leg.fromCode, leaves, '')}
            <View style={{ flex: 1, minWidth: 40, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 9 }}>
              {dots}
              <Ionicons name="airplane" size={19} color="#E8501A" />
              {dots}
            </View>
            {end(lt.arrivePlace, leg.toCode, lands, plus, true)}
          </View>
          {live?.flightStatus === 'cancelled' ? <Text style={{ fontSize: 16, fontWeight: '800', color: isDark ? '#FCA5A5' : '#B91C1C' }}>{t('Cancelled')}</Text> : null}
        </View>
      </PressableBounce>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16, paddingBottom: 14 }}>
        <Pressable onPress={() => { lightImpact(); onOpenTrips(); }} hitSlop={12} accessibilityRole="button" accessibilityHint={t('Opens this trip in the trip planner')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ flexShrink: 1, fontSize: 16, lineHeight: 21, fontWeight: '700', color: isDark ? '#FF8B5E' : '#C2410C' }} maxFontSizeMultiplier={1.4}>{[leg.carrier, trip.name].filter(Boolean).join(' · ')}</Text>
          <Ionicons name="chevron-forward" size={15} color={isDark ? '#FF8B5E' : '#C2410C'} />
        </Pressable>
        <ShareFlightChip leg={leg} stayHotel={stay ?? null} demo={demo} />
      </View>
    </BoxIn>
  );
}

/** The example trip's flight: one small line. A big card with a plane is only for a flight of your own (Oliver, 28 Dec 2026). */
function ExampleFlightRow({ next }: { next: NextFlight }) {
  const { leg } = next;
  const plane = planePhotos(leg.carrier, leg.aircraft)[0];
  const days = calendarDaysUntil(leg.date);
  return (
    <LineRow
      lead={
        <View style={{ width: 56, height: 56, borderRadius: 14, overflow: 'hidden', backgroundColor: '#8FB4D8', alignItems: 'center', justifyContent: 'center' }}>
          {plane ? <Image source={{ uri: plane.uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : <Ionicons name="airplane" size={24} color="#FFFFFF" />}
        </View>
      }
      title={leg.fromCode && leg.toCode ? `${leg.fromCode} → ${leg.toCode}` : leg.carrier || t('Flights')}
      sub={[t('Example flight'), days != null && days >= 0 ? inTime(days) : ''].filter(Boolean).join(' · ')}
      onPress={() => toFlight(leg)}
    />
  );
}

/** a photo across both columns: never thinner than a fifth of its width, or only a slice of the picture shows (29 Dec 2026) */
const stripH = (w: number) => Math.round(Math.min(290, Math.max(210, w * 0.21)));

/** The weather finder as a photo of its own: it was one line far down Discover (Oliver, 29 Dec 2026: "should be a tile and not hidden away. It's useful") */
function WeatherTile({ height }: { height: number }) {
  const face = useWeatherFace();
  return (
    <View style={{ height, flexDirection: 'row' }}>
      <Choice title={t('Find a place by its weather')} {...face} dim fromTop onPress={() => router.push('/by-weather' as never)} />
    </View>
  );
}

function Today({ w, hotels, trips, recentIds, focused, tentTip, foldGap, onOpen, onAsk, lap }: Props & { w: number }) {
  const flying = useFlightOnTop(trips, hotels);
  const { isDark, colors } = useThemeColors();
  const two = w >= 600;
  // (folded like a laptop the fold runs across, not down between the columns)
  const gap = two ? Math.max(16, lap ? 0 : foldGap) : GAP;
  const half = two ? Math.floor((w - gap) / 2) : w;
  const list = useTripList(hotels, trips);
  const flights = useTripFlights(trips);
  const home = useHomeTrip(hotels, trips, 0);
  // came for the flights: those first, the hotels after them (lib/mainUse.ts)
  const flightsFirst = useMainUse() === 'flights';
  const mine = useMyFlights(flightsFirst);
  const alone = useLooseFlight();
  // the trip whose flight comes next; on a big screen the arrows on the map change it
  const [sel, setSel] = useState(0);
  const at = list.length ? Math.min(sel, list.length - 1) : 0;
  // a flight added without a hotel (an imported booking) has no place in that list: from the day before until it lands it
  // comes first all the same, where the example trip's flight used to stand
  const loose = flying && !list.some((x) => x.id === flying.trip.id) ? flying.trip : null;
  const trip = (sel === 0 ? loose : null) ?? list[at] ?? home.trip;
  const next = trip ? flights.byTrip[trip.id] : undefined;
  const openTrip = () => go(routes.trips());
  // the example flight is a small line, until its demo is playing
  const demoOn = useDemoFlightState(Boolean(next?.demo));
  const example = Boolean(next?.demo) && !demoOn;
  const sotd = useSotdPick(hotels);
  // a line on a phone, a photo card where there are two columns
  const scout = useHomeScout(hotels, trips, recentIds, focused);
  const watches = usePriceWatches().filter((x) => !x.booked && !(x.dropFrom && x.dropFrom > x.lastTotal)).slice(0, 3);
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  const price = (n: number, cur: string) => (
    <Private align="right"><Text style={{ fontSize: 18, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{`${getCurrencySymbol(cur as never)}${fmtNum(Math.round(n))}`}</Text></Private>
  );
  const best = scout.res.results?.[0];
  const perks = best?.perks;
  const lines: React.ReactNode[] = [];
  if (sotd && !two && !example) {
    const g = gapInfo(sotd.h);
    lines.push(
      <LineRow
        key="sotd"
        lead={<Thumb h={sotd.h} />}
        title={sotd.h.name}
        sub={t('Score of the day')}
        end={
          <View style={{ alignItems: 'flex-end', gap: 3 }}>
            <Text style={{ fontSize: 22, lineHeight: 26, fontWeight: '900', letterSpacing: -0.6, color: isDark ? '#FF8B5E' : '#E8501A' }} maxFontSizeMultiplier={1.4}>{sotd.odds}%</Text>
            <GapTag hotel={sotd.h} />
          </View>
        }
        onPress={() => onOpen(sotd.h)}
        label={[t('Score of the day'), sotd.h.name, `${sotd.odds}%`, g?.text].filter(Boolean).join(', ')}
      />,
    );
  }
  if (scout.pick && !two) {
    const h = scout.pick.h;
    lines.push(
      <LineRow
        key="scout"
        lead={<Thumb h={h} />}
        title={h.name}
        sub={best ? t('Price for {from} to {to}', { from: shortDate(best.checkIn), to: shortDate(best.checkOut) }) : scout.res.state === 'none' ? t('Tap for live prices') : t('Checking prices')}
        end={best ? (
          <View style={{ alignItems: 'flex-end' }}>
            {price(best.total, best.currency)}
            {perks ? (
              <Pressable onPress={() => { lightImpact(); openExternalUrl(perks.rate.url); }} hitSlop={{ top: 6, bottom: 14, left: 14, right: 14 }} accessibilityRole="link" accessibilityLabel={t('Book with VIP perks')}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#FF9A6B' : '#C2410C' }} maxFontSizeMultiplier={1.4}>{t('VIP perks')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : scout.res.state === 'none' ? undefined : <ActivityIndicator color="#E8501A" />}
        onPress={() => onOpen(h)}
      />,
    );
  }
  for (const x of watches) {
    const h = byId.get(x.hotelId);
    if (!h) continue;
    lines.push(<LineRow key={watchKey(x)} lead={<Thumb h={h} />} title={h.name} sub={`${t('Price you are watching')} · ${t('{0} to {1}', { 0: shortDate(x.checkIn), 1: shortDate(x.checkOut) })}`} end={price(x.lastTotal, x.currency)} onPress={() => onOpen(h)} />);
  }
  if (example && next) lines.push(<ExampleFlightRow key="example-flight" next={next} />);
  const flightOfTrip = example || (lap && flying && flying.trip.id === trip?.id) ? null : trip && next ? <FlightToday key={trip.id} hotels={hotels} trip={trip} next={next} onOpenTrips={() => (trip.id && trip.hotelIds.length ? go({ pathname: '/my-trips', params: { trip: trip.id } }) : toFlight(next.leg))} /> : trip ? (
    // without a flight this photo is all there is in its column, so it stands as tall as the column beside it
    <BoxIn style={{ flexDirection: 'row', flexGrow: two ? 1 : 0 }}><TripPhotoTile hotels={hotels} trips={trips} tripId={trip.id} onOpenTrips={openTrip} height={two ? 280 : 230} stretch={two} /></BoxIn>
  ) : <NextFlightCard hotels={hotels} trips={trips} onOpen={openTrip} />;
  // a flight added by its number is in no trip, and this page only knew the trips' flights
  // (a trip with no hotel yet is not in the list above either, so its flight is looked at here too)
  const ofTrip = flights.best && !flights.best.demo ? flights.best : null;
  const soonest = !ofTrip ? alone : !alone || ofTrip.at <= alone.at ? ofTrip : alone;
  const own = flightsFirst && soonest && (!next || next.demo || soonest.at < next.at) ? soonest : null;
  // eslint-disable-next-line react-hooks/purity
  const ownToday = own && own.at - Date.now() < 24 * 3600000;
  // nothing coming up: one big way to add the first one
  const none = flightsFirst && !own && (!next || next.demo);
  const flight = none ? <AddFlightBig /> : !own ? flightOfTrip : ownToday ? (
    <FlightIslandCard hotels={hotels} trip={trips.find((x) => x.id === own.tripId) ?? ({ id: '', name: '', hotelIds: [] } as unknown as TripCollection)} next={own} onOpen={() => toFlight(own.leg)} hideRing marginBottom={0} />
  ) : <View style={{ height: 230 }}><NextFlightChoice f={own} big lands /></View>;
  const coming = flightsFirst ? <ComingFlights list={mine} lead={own?.leg ?? (next?.demo ? undefined : next?.leg)} /> : null;
  // without a flight the photo above is the hotel already
  const checkIn = trip && next && trip.hotelIds.length ? <CheckInCard hotels={hotels} trips={trips} tripId={trip.id} onOpen={openTrip} fill={two} marginBottom={0} /> : null;
  const group = lines.length ? <Group>{lines}</Group> : null;
  const top = (
    <>
      <DemoLiveBanner />
      <TipBubble tip="tent-flight-board" when={tentTip} />
      {/* only when a price has fallen, or a booked stay is watched */}
      <PriceDropCards hotels={hotels} trips={trips} onOpenHotel={onOpen} />
    </>
  );
  const tip = Platform.OS === 'ios' ? (
    <FeatureTip id="home_siri" icon="mic-outline" pointer="none" title="Ask Siri for a score" body={'Say "Hey Siri, what\'s a hotel\'s score in StayOdds" or "Show Bali hotels in StayOdds". More in Guide.'} />
  ) : Platform.OS === 'android' ? (
    <FeatureTip id="home_widgets" icon="apps-outline" pointer="none" title="Scores on your home screen" body="Long-press your home screen, tap Widgets and pick StayOdds, e.g. Best odds near you. More in Guide." />
  ) : null;
  // folded like a laptop, the flight has gone to the top half and left its column empty (Oliver's Pixel, 30 Dec 2026: "lots
  // of wasted space"): the score of the day takes that column, the weather the one beside it
  const moved = Boolean(lap && flying && two && !flight && !checkIn && trip);
  if (!two) {
    return (
      <View>
        {top}
        <View style={{ gap: GAP }}>
          {example && sotd && !flightsFirst ? <BoxIn style={{ flexDirection: 'row' }}><SotdPhotoTile hotels={hotels} onOpenHotel={onOpen} height={300} /></BoxIn> : flight}
          {/* the highlight of a flights-first Home, straight under your flight (Oliver, 2 Jan 2027) */}
          {flightsFirst ? <RoutesCard height={350} /> : null}
          {coming}
          {flightsFirst ? <FlightTiles gap={GAP} none={none} /> : null}
          {flightsFirst ? <FlyingCard list={mine} /> : null}
          {flightsFirst ? null : group}
          {flightsFirst ? null : <InsightBox page="home" />}
          {checkIn}
          <WeatherTile height={176} />
          {trip ? null : <StartTrip hotels={hotels} avoid={sotd?.h.id} />}
          <PackingCard trips={trips} hotels={hotels} />
          {/* the hotels come after everything about the journey */}
          {flightsFirst ? group : null}
          {flightsFirst ? <InsightBox page="home" /> : null}
          {tip}
        </View>
      </View>
    );
  }
  return (
    <View>
      {top}
      <View style={{ gap }}>
        <View style={{ flexDirection: 'row', gap, alignItems: 'stretch' }}>
          <View style={{ width: half, gap }}>
            {flight}
            {coming}
            {checkIn}
            {moved ? <BoxIn style={{ flexGrow: 1, flexDirection: 'row' }}><SotdPhotoTile hotels={hotels} onOpenHotel={onOpen} height={280} stretch /></BoxIn> : null}
            {trip ? null : <StartTrip hotels={hotels} avoid={sotd?.h.id} stretch />}
          </View>
          <View style={{ width: half, gap }}>
            {/* takes the height the cards beside it leave, so both sides end level */}
            {flightsFirst ? <FlightTiles two gap={GAP} none={none} /> : null}
            {flightsFirst ? <FlyingCard list={mine} grow /> : null}
            {flightsFirst || (lap && !flying) || moved ? null : <BoxIn style={{ flexGrow: 1, flexDirection: 'row' }}><SotdPhotoTile hotels={hotels} onOpenHotel={onOpen} height={280} stretch /></BoxIn>}
            {moved ? <WeatherTile height={176} /> : null}
            {flightsFirst ? null : group}
            {flightsFirst ? null : <InsightBox page="home" />}
          </View>
        </View>
        {flightsFirst ? <RoutesCard height={440} /> : null}
        {flightsFirst ? (
          <View style={{ flexDirection: 'row', gap, alignItems: 'stretch' }}>
            <BoxIn style={{ width: half, flexDirection: 'row' }}><SotdPhotoTile hotels={hotels} onOpenHotel={onOpen} height={230} stretch /></BoxIn>
            <View style={{ width: half, gap, justifyContent: 'center' }}>{group}<InsightBox page="home" fill={!group} style={group ? undefined : { flex: 1 }} /></View>
          </View>
        ) : null}
        {moved ? null : <WeatherTile height={stripH(w)} />}
        {trip && list.length ? <HomeTripMap w={w} hotels={hotels} trips={trips} list={list} idx={at} onPick={setSel} onOpenTrip={openTrip} onOpenHotel={onOpen} /> : null}
        {/* the same two columns as above: the prices over the packing, both as tall as Ask StayOdds beside them */}
        <View style={{ flexDirection: 'row', gap, alignItems: 'stretch' }}>
          {scout.pick ? (
            <View style={{ width: half, gap }}>
              <RateScoutHomeCard scout={scout} onOpenHotel={onOpen} grow seen={trip?.hotelIds} />
              <PackingCard trips={trips} hotels={hotels} grow />
            </View>
          ) : null}
          <BoxIn style={{ width: scout.pick ? half : w, flexDirection: 'row' }}><AskHomeCard onAsk={onAsk} /></BoxIn>
        </View>
        {tip}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Near you

const nearPins = (list: ReturnType<typeof useNearYou>['nearby']) => [...list].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 5).map((n) => ({ id: n.hotel.id, name: n.hotel.name, brand: n.hotel.brand, pct: n.score, color: '#E8501A', lat: n.hotel.lat as number, lng: n.hotel.lng as number }));
const openNearMap = () => {
  lightImpact();
  router.navigate({ pathname: routes.mapPath, params: { near: '1', t: String(Date.now()) } } as never);
};
const OpenMapPill = () => (
  <View pointerEvents="none" style={{ position: 'absolute', right: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, borderRadius: 20, paddingHorizontal: 15, backgroundColor: '#FFFFFF' }}>
    <Ionicons name="expand" size={16} color="#1B1A17" />
    <Text style={{ fontSize: 16, fontWeight: '700', color: '#1B1A17' }} maxFontSizeMultiplier={1.3}>{t('Open map')}</Text>
  </View>
);

function Near({ w, detailed, hotels, top, onOpen, lap }: Props & { w: number }) {
  const { colors, isDark } = useThemeColors();
  const from = detailed.length ? detailed : hotels;
  const near = useNearYou(from);
  const two = w >= 700;
  const side = two ? Math.floor((w - 18) / 2) : w;
  const rows = near.nearby.length
    ? near.nearby.map((n) => ({ h: n.hotel, score: n.score, sub: [formatDistance(n.distanceKm), n.hotel.location || n.hotel.country].filter(Boolean).join(' · ') }))
    // no location: our best scored hotels, so the page is never empty
    : top.slice(lap ? 1 : 0).map((x) => ({ h: x.hotel, score: x.odds, sub: [t('Top pick'), x.hotel.location || x.hotel.country].filter(Boolean).join(' · ') }));
  // the nearest few: with all eight the map is too far out to read
  const pins = useMemo(() => nearPins(near.nearby), [near.nearby]);
  const openMap = openNearMap;
  const map = pins.length ? (
    <Pressable onPress={openMap} accessibilityRole="button" accessibilityLabel={t('See the hotels near me on the map')} style={{ ...(two ? { flexGrow: 1, minHeight: 420 } : { height: 250 }), borderRadius: 24, overflow: 'hidden', backgroundColor: isDark ? '#12333B' : '#DCE9E2' }}>
      <CompareMap key={pins.map((x) => x.id).join('|')} hotels={pins} places={[]} lines={[]} fit={pins} isDark={isDark} still />
      <OpenMapPill />
    </Pressable>
  ) : (
    <Group>
      {near.canAsk ? <LineRow icon="navigate" iconColor="#E8501A" title={t('Best odds near you')} sub={t('See the highest-scoring hotels around you. StayOdds never saves your location on its servers.')} end={near.busy ? <ActivityIndicator color="#E8501A" /> : undefined} onPress={near.allow} label={t('Show the top-scoring hotels near me')} /> : null}
      <LineRow icon="map-outline" title={t('Open map')} onPress={openMap} />
    </Group>
  );
  const alert = near.alerts.supported ? (
    <Group>
      <LineRow
        icon="notifications-outline"
        title={t('Tell me when I am near one')}
        sub={near.alerts.enabled ? undefined : Platform.OS === 'ios' ? t('A heads-up when you pass a hotel scoring 85%+. Choose "Always" when asked.') : t('A heads-up when you pass a hotel scoring 85%+. Choose "Allow all the time" when asked.')}
        end={<Switch value={near.alerts.enabled} onValueChange={(v) => void near.toggleAlerts(v)} trackColor={{ true: '#E8501A', false: isDark ? '#4A3F37' : '#D9CBBE' }} accessibilityLabel={t('Nearby alerts')} />}
      />
    </Group>
  ) : null;
  const rowsCard = rows.length ? (
    <Group>
      {rows.map((x) => (
        <LineRow
          key={x.h.id}
          lead={<Thumb h={x.h} />}
          title={x.h.name}
          sub={x.sub}
          end={(
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Text style={{ fontSize: 21, lineHeight: 25, fontWeight: '900', letterSpacing: -0.5, color: isDark ? '#FF8B5E' : '#E8501A' }} maxFontSizeMultiplier={1.4}>{x.score}%</Text>
              <BrandPlate brand={x.h.brand} hotelId={x.h.id} height={13} maxWidth={72} />
            </View>
          )}
          onPress={() => onOpen(x.h)}
          label={`${x.h.name}, ${x.score}%, ${x.sub}`}
        />
      ))}
    </Group>
  ) : null;
  // the map stands in the top half: the hotels have the whole width
  if (lap && pins.length) return <View style={{ gap: GAP }}>{rowsCard}{alert}</View>;
  return (
    <View style={two ? { flexDirection: 'row', gap: 18, alignItems: pins.length ? 'stretch' : 'flex-start' } : { gap: GAP }}>
      {/* the map is as tall as the list beside it, so nothing is empty under it (Oliver, 28 Dec 2026) */}
      <View style={{ width: side, gap: GAP }}>
        {map}
        {two ? alert : null}
      </View>
      <View style={{ width: side, gap: GAP }}>
        {near.nearby.length ? null : <Title>{t('Top picks')}</Title>}
        {rowsCard}
        {two ? null : alert}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Discover

/** Hand-picked covers where the top hotel's photo crops badly. Oliver 11 Dec: VIP perks showed the corner of Fairmont
 *  Peace Hotel's roof and a lot of sky. */
const COVER: Record<string, string> = { 'vip-perks': 'baros-maldives' };

/** each collection with a photo of its own */
function useCovers(hotels: Hotel[]) {
  const collections = useCollections();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h] as const)), [hotels]);
  return useMemo(() => {
    // every tile its own cover: Top 10 and Guest favourites both opened with the same hotel (QA 12 Dec)
    const used = new Set<string>();
    return collections
      .map((c) => {
        const chosen = COVER[c.slug] && c.ids.includes(COVER[c.slug]) ? byId.get(COVER[c.slug]) : undefined;
        const withPhoto = c.ids.map((id) => byId.get(id)).filter((h): h is Hotel => Boolean(h && (h.thumbnail || resolveHotelPhotoSource(h.id))));
        const first = chosen ?? withPhoto.find((h) => !used.has(h.id)) ?? withPhoto[0];
        if (first) used.add(first.id);
        const count = c.ids.filter((id) => byId.has(id)).length;
        return first && count ? { c, first, count } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [collections, byId]);
}

function Discover({ w, hotels, top, onOpen, lap }: Props & { w: number }) {
  const all = useCovers(hotels);
  const covers = lap ? all.slice(1) : all;
  const cols = w >= 900 ? 4 : w >= 600 ? 3 : 2;
  const card = Math.floor((w - 12 * (cols - 1)) / cols);
  const high = Math.max(150, Math.min(210, Math.round(card * 0.86)));
  // whole rows only: the last place is always the way to all of them
  const shown = covers.slice(0, cols === 4 ? 7 : 5);
  const spare = covers[shown.length]?.first ?? top.find((x) => !shown.some((s) => s.first.id === x.hotel.id))?.hotel;
  const topShown = top.slice(0, cols === 3 ? 6 : cols === 4 ? 8 : 4);
  const two = w >= 700;
  const col = two ? Math.floor((w - GAP) / 2) : w;
  const ai = <LineRow icon="sparkles" title={t('Connect your AI')} sub={t('ChatGPT, Claude and more')} end={col >= 400 ? <AILogoRow size={19} style={{ gap: 6 }} /> : undefined} onPress={() => go('/connect-ai')} />;
  return (
    <View style={{ gap: 20 }}>
      <WeatherTile height={two ? stripH(w) : 176} />
      {shown.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {shown.map(({ c, first, count }) => (
            <PhotoCard key={c.slug} w={card} h={high} photo={collectionPhoto(first.id, first.thumbnail)} name={c.short} line={t('{0} hotels', { 0: fmtNum(count) })} brand={first.brand} hotelId={first.id} onPress={() => router.push({ pathname: '/collections', params: { c: c.slug } } as never)} />
          ))}
          {spare ? <PhotoCard w={card} h={high} photo={collectionPhoto(spare.id, spare.thumbnail)} name={t('All collections')} line={t('See every one')} onPress={() => router.push('/collections' as never)} /> : null}
        </View>
      ) : null}
      <View style={two ? { flexDirection: 'row', gap: GAP, alignItems: 'flex-start' } : { gap: GAP }}>
        <Group style={{ width: col }}>
          <LineRow icon="stats-chart" title={t('Insights')} sub={t('Prices, weather and what guests love')} onPress={() => go(routes.insights())} />
          <LineRow icon="ribbon-outline" title={t('Brands')} sub={t('How guests rate each one')} onPress={() => go('/brands')} />
          {two ? null : ai}
        </Group>
        <Group style={{ width: col }}>
          <LineRow icon="pricetag-outline" title={t('Deals')} onPress={() => go(routes.deals())} />
          <LineRow icon="gift-outline" title={t('Holiday dates')} onPress={() => go(routes.holidays())} />
        </Group>
      </View>
      {/* two columns: the same number of lines on both sides, and this one under them */}
      {two ? <Group>{ai}</Group> : null}
      {topShown.length ? (
        <View style={{ gap: 10 }}>
          <Title action={t('See all')} onAction={() => router.push('/explore' as never)}>{t('Top StayOdds right now')}</Title>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {topShown.map(({ hotel: h, odds }) => <PhotoCard key={h.id} w={card} h={high} photo={resolveHotelPhotoSource(h.id, h.thumbnail)} name={h.name} line={h.location || h.country} score={odds} brand={h.brand} hotelId={h.id} onPress={() => onOpen(h)} />)}
          </View>
        </View>
      ) : null}
      <ToolGrid
        title="More"
        width={w}
        items={[
          { icon: 'car-outline', name: 'Road trip', onPress: () => router.push('/road-trip' as never) },
          { icon: 'game-controller-outline', name: 'Higher or Lower', onPress: () => router.push('/higher-lower' as never) },
          ...(widgetMakerAvailable() ? [{ icon: 'color-wand-outline' as const, name: 'Make a widget', onPress: () => router.push('/widget-maker' as never) }] : []),
          { icon: 'sparkles-outline', name: "What's new", onPress: () => openWhatsNew() },
          { icon: 'add-circle-outline', name: 'Suggest a hotel', onPress: () => openSuggestHotel() },
          { icon: 'chatbubble-ellipses-outline', name: 'Feedback', onPress: () => openFeedback() },
          { icon: 'help-circle-outline', name: 'Guide', onPress: () => openGuide() },
          { icon: 'settings-outline', name: 'Settings', onPress: () => router.push('/settings' as never) },
        ]}
      />
    </View>
  );
}

// ---------------------------------------------------------------- Films

function Films({ w, hotels, videos, lap }: Props & { w: number }) {
  const { colors, isDark } = useThemeColors();
  const cols = w >= 900 ? 3 : w >= 560 ? 2 : 1;
  const card = Math.floor((w - 14 * (cols - 1)) / cols);
  const films = useMemo(() => videos.filter((v) => !v.isShort).slice(lap ? 1 : 0, (cols === 1 ? 6 : cols === 2 ? 8 : 9) + (lap ? 1 : 0)), [videos, cols, lap]);
  const photos = useMemo(() => new Map(films.map((v) => [v.id, filmPhoto(v, hotels)] as const)), [films, hotels]);
  return (
    <View style={{ gap: 16 }}>
      <Title>{t('Our latest films')}</Title>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {films.map((v) => {
          const [name, ...rest] = v.title.split(' | ');
          return <PhotoCard key={v.id} w={card} h={Math.round(card * 0.6)} photo={photos.get(v.id)} name={name} line={rest.join(' · ') || undefined} play onPress={() => openExternalUrl(v.url)} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <PressableBounce wrapStyle={{ flexGrow: 1 }} onPress={() => { lightImpact(); openExternalUrl(`${BRAND.youtubeChannelUrl}?sub_confirmation=1`); }} accessibilityRole="link" accessibilityLabel={t('Subscribe on YouTube')} style={[st.btn, { backgroundColor: '#DC2626', borderColor: '#DC2626' }]}>
          <Ionicons name="logo-youtube" size={19} color="#FFFFFF" />
          <Text style={{ flexShrink: 1, fontSize: 17, fontWeight: '800', color: '#FFFFFF' }} maxFontSizeMultiplier={1.4}>{t('Subscribe')}</Text>
        </PressableBounce>
        <PressableBounce wrapStyle={{ flexGrow: 1 }} onPress={() => go(routes.watch())} accessibilityRole="button" style={[st.btn, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#4A4038' : '#E0CDB8' }]}>
          <Text style={{ flexShrink: 1, fontSize: 17, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{t('Watch our stays')}</Text>
        </PressableBounce>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 25, borderWidth: 1.5, paddingHorizontal: 20, paddingVertical: 10 },
});
