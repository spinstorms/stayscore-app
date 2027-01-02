import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { routes } from '../lib/nav';
import { fmtNum } from '../lib/format';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import type { ImageSource } from 'expo-image';
import { airportCountry } from '../lib/airports';
import { sharpPhotoUri } from '../lib/collections';
import { calendarDaysUntil, inTime } from '../lib/countdown';
import { cityPhoto, countryPhoto, countryPhotoOnline } from '../lib/countryPhotos';
import { lightImpact } from '../lib/haptics';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { askAddFlight } from '../lib/addFlightAsk';
import { walkRef, type WalkSpot } from '../lib/homeWalk';
import { homeLanding, legTimes, useHomeTimeZone } from '../lib/homeTime';
import { t } from '../lib/i18n';
import { airportTown } from '../lib/legSlots';
import { flightNow } from '../lib/flightNow';
import { archivedFlights, onHomeFlights } from '../lib/homeArchive';
import { loadPastFlights, onPastFlights } from '../lib/pastFlights';
import { isoForCountry } from '../lib/regionFlags';
import { SHOWCASE_ID } from '../lib/demoTrip';
import { tripLeaves } from '../lib/pastTrips';
import { REGIONAL_COUNTRY_KEYS, REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { tripCover, useTripCovers } from '../lib/tripCover';
import { goesTo, hotelsNearPlace } from '../lib/tripPlace';
import { usePastTrips } from '../lib/usePastTrips';
import { useSplashVisible } from '../lib/splashState';
import { setSimpleHome, visitFullHome } from '../lib/simpleHome';
import { useMainUse } from '../lib/mainUse';
import { useStayOdds, type TripCollection } from '../lib/store';
import { flightLegKey } from '../lib/tripExport';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { DemoLiveBanner } from './DemoLiveBanner';
import { useFlightHold } from './FlightHold';
import { InsightBox } from './InsightBox';
import { AirlinesPhoto } from './flights/AirlinesPhoto';
import { FlightFact } from './flights/FlightInsights';
import { RoutesCard } from './FlightsAtHome';
import { PressableBounce, useCardOpening } from './Motion';
import { Image } from './SafeImage';
import { FullButton } from './SimplePageBar';
import { SmoothShade } from './SmoothShade';
import { FlightIslandCard, useNextFlight, type NextFlight } from './WideHome';

type Photo = ImageSource | number | undefined;
// the Earth at night (NASA Black Marble 2016, public domain) with London to Bangkok drawn on it
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const GLOBE = require('../assets/images/home-flights.webp') as number;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PLANE = require('../assets/plane-photos-native/BA-boeing-787-9.webp') as number;
const GAP = 12;
// a new pair of photos each time the app opens (Oliver, 27 Dec 2026: "it'd be nice if these images rotated"). Every one
// is 1,900 px or wider: Soneva Jani's small copy was soft on the open Duo
// All of them are packed in the app (Oliver, 27 Dec 2026: "why not just package them in")
const HOTEL_PHOTOS = Object.keys(HOME_HOTEL_PHOTOS);
const TRIP_PHOTOS = ['italy', 'greece', 'japan', 'thailand', 'morocco', 'iceland', 'portugal'] as const;
const TURN = Math.floor(Math.random() * HOTEL_PHOTOS.length * TRIP_PHOTOS.length);
const NO_TRIP = { id: '', name: '', hotelIds: [] } as unknown as TripCollection;
const DAY = 24 * 3600000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The size at which the longest word still fits on one line. Asked to fit two lines, the phone would rather cut a word in
 * half than make it smaller: "MICHELI / N Keys" on a closed iPhone Duo (Oliver, 27 Dec 2026).
 */
function wholeWordSize(title: string, base: number, room: number, scale: number): number {
  if (!room) return base;
  const wide = (w: string) => [...w].reduce((n, ch) => n + (/[MW@%]/.test(ch) ? 0.95 : /[mw]/.test(ch) ? 0.9 : /[Iil.,'’|!]/.test(ch) ? 0.34 : /[fjrt]/.test(ch) ? 0.44 : /\p{Lu}|\d/u.test(ch) ? 0.72 : /[\u3000-\u9fff\uac00-\ud7af]/.test(ch) ? 0 : 0.62), 0);
  const longest = Math.max(...title.split(/[\s\u00ad]+/).map(wide));
  return longest * base * scale > room ? Math.max(17, Math.floor(room / (longest * scale))) : base;
}

// only photos that still make sense as a low, wide strip, each with `y`: how far down the picture its subject is (Oliver, 29 Dec
// 2026: "weirdly cropped, or the mountain's in the wrong position ... a bit of sky or a bit of the ground"). The Matterhorn is
// tall and thin: a strip showed its tip and blue sky, so snow is a whole range, the Andes
const WEATHER_FACES: { key: string; words: [string, string]; y: number }[] = [
  { key: 'maldives', words: ['Warm sea', 'Blue skies'], y: 38 },
  { key: 'egypt', words: ['Hot', 'Little rain'], y: 41 },
  { key: 'argentina', words: ['Cold', 'Snow'], y: 28 },
  { key: 'croatia', words: ['Warm', 'Blue skies'], y: 72 },
  { key: 'canada', words: ['Mild', 'Not humid'], y: 0 },
];
/** The weather finder's photo changes: sea, desert, snow, islands, lakes, each with its own weather in words (Oliver, 29 Dec 2026: "that should rotate, so it's not just a mountain") */
export function useWeatherFace(skip?: string) {
  const here = useIsFocused();
  const still = useReducedMotion();
  // another one first each time the app opens
  const [at, setAt] = useState(() => Math.floor(Date.now() / 60000) % WEATHER_FACES.length);
  useEffect(() => {
    if (!here || still) return undefined;
    const timer = setInterval(() => setAt((n) => n + 1), 6000);
    return () => clearInterval(timer);
  }, [here, still]);
  const faces = WEATHER_FACES.filter((f) => f.key !== skip);
  const face = faces[at % faces.length];
  return { photo: REGIONAL_PHOTO_ASSETS[face.key], sub: face.words.map((w) => t(w)).join(' · '), fade: true, focus: face.y };
}

/** One big photo with its name, filling the room it is given. */
export function Choice({ title, sub, photo, tiny, backup, onPress, onError, big, top, badge, badgeColor, score, logo, dim, clear, calm, fromTop, fade, focus, hold }: { /** what pressing and holding opens (useFlightHold) */ hold?: ReturnType<typeof useFlightHold>; /** how far down the photo its subject is, in percent: a low strip shows that part */ focus?: number; /** the photo changes while you look: the next one fades in over it */ fade?: boolean; /** a wide strip of a photo whose subject reaches its top edge: never cut there */ fromTop?: boolean; /** the StayOdds score, on the same white plate as everywhere else */ score?: React.ReactNode; /** a row of a long list: there at once, with no opening of its own */ calm?: boolean; /** room kept free at the right of the words, for a button on the card */ clear?: number; title: string; sub: string; photo: Photo; /** a very small copy inside the code itself, shown until the photo is there */ tiny?: Photo | string; /** the same photo online, if the phone cannot read its own copy */ backup?: Photo; onPress: () => void; onError?: () => void; big?: boolean; /** a small plane and word above the title */ top?: string; badge?: string; badgeColor?: string; /** the hotel's logo, top left */ logo?: React.ReactNode; /** a darker shade under the words, for pale photos in smaller boxes */ dim?: boolean }) {
  // a photo that fails, or has not come after 2.5 seconds, is asked for again, then taken from the web (Oliver's Pixel,
  // 27 Dec 2026: Flights and Trips stayed plain blue)
  const [turn, setTurn] = useState(0);
  const [there, setThere] = useState(false);
  // three hotels on a phone: too low for two lines of name under the logo, so the name takes one
  const [low, setLow] = useState(false);
  const [width, setWidth] = useState(0);
  const [tall, setTall] = useState(0);
  const { fontScale } = useWindowDimensions();
  // behind the opening screen nobody would see it
  const splashUp = useSplashVisible();
  const opening = useCardOpening(useIsFocused() && !splashUp, calm);
  // two short cards side by side (a closed Duo): less room at the edges, and a third line for the words under the title
  const narrow = width > 0 && width < 200;
  const twoLines = logo ? !low : !top && !big && title.includes(' ');
  const base = logo ? (big ? 26 : 23) : big ? 32 : 27;
  const size = twoLines ? wholeWordSize(title, base, width ? width - (narrow ? 32 : 40) - (clear ? clear - 20 : 0) : 0, Math.min(fontScale, 1.4)) : base;
  // the label never lies over the name ("Gran Canaria" on two lines went under "Where next?" on an iPhone 17, 29 Dec
  // 2026): measured, the name first takes one line, and only a name too long for one line drops the label
  const [labelEnd, setLabelEnd] = useState(0);
  const [wordsTop, setWordsTop] = useState<number | null>(null);
  const fit = `${title}|${sub}|${badge ?? ''}|${width}|${tall}|${fontScale}`;
  const [tight, setTight] = useState<{ fit: string; step: 1 | 2 } | null>(null);
  const step = tight?.fit === fit ? tight.step : 0;
  useEffect(() => {
    if (!badge || !width || !labelEnd || wordsTop == null || step === 2 || wordsTop >= labelEnd - 2) return undefined;
    const oneLine = title.length * base * 0.54 * Math.min(fontScale, 1.4) * 0.7 <= width - (narrow ? 32 : 40);
    // after the frame, so a card still finding its size is measured once it stands
    const frame = requestAnimationFrame(() => setTight({ fit, step: step === 0 && twoLines && oneLine ? 1 : 2 }));
    return () => cancelAnimationFrame(frame);
  }, [badge, width, labelEnd, wordsTop, step, fit, title, base, fontScale, narrow, twoLines]);
  const soft = tiny != null && typeof tiny !== 'string';
  const again = () => setTurn((n) => (n < 2 ? n + 1 : n));
  useEffect(() => {
    // a soft photo is already on the card: the full-size one may take its time on slow internet
    if (there || soft || turn >= 2) return undefined;
    const timer = setTimeout(again, 2500);
    return () => clearTimeout(timer);
  }, [there, turn, soft]);
  return (
    <Animated.View style={[{ flex: 1 }, opening.card]} onLayout={(e) => { setWidth(Math.round(e.nativeEvent.layout.width)); setTall(Math.round(e.nativeEvent.layout.height)); }}>
    <PressableBounce
      scaleTo={0.98}
      wrapStyle={{ flex: 1 }}
      style={simpleStyles.card}
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={[top, title, sub, badge].filter(Boolean).join('. ')}
      {...hold?.press}
    >
      {hold?.sheet}
      <Animated.View style={[StyleSheet.absoluteFill, opening.photo]}>
      <Image
        key={turn}
        source={turn === 2 && backup ? backup : photo}
        placeholder={typeof tiny === 'string' ? { uri: tiny } : tiny}
        placeholderContentFit="cover"
        style={StyleSheet.absoluteFill}
        onLayout={logo ? (e) => setLow(e.nativeEvent.layout.height < 150) : undefined}
        contentFit="cover"
        contentPosition={focus != null ? { top: `${focus}%`, left: '50%' } : fromTop ? 'top' : 'center'}
        transition={fade ? 900 : undefined}
        cachePolicy="memory-disk"
        onLoad={() => setThere(true)}
        onError={() => {
          onError?.();
          again();
        }}
      />
      </Animated.View>
      {/* a flight has three lines of words, so the shade starts higher */}
      <SmoothShade stops={top ? [[0, 0], [0.12, 0], [0.5, 0.62], [1, 0.95]] : dim ? [[0, 0], [0.18, 0.05], [0.52, 0.52], [1, 0.92]] : [[0, 0], [0.3, 0], [1, 0.95]]} />
      {badge && step < 2 ? (
        <View onLayout={(e) => setLabelEnd(Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height))} style={[simpleStyles.badge, width ? { maxWidth: width - 28 } : null, badgeColor ? { backgroundColor: badgeColor } : null]}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }} maxFontSizeMultiplier={1.3}>{badge}</Text>
        </View>
      ) : null}
      {score ? <View style={{ position: 'absolute', top: 12, right: 12 }}>{score}</View> : null}
      {logo ? <View style={{ position: 'absolute', top: 12, left: 12 }}>{logo}</View> : null}
      <View onLayout={(e) => setWordsTop(Math.round(e.nativeEvent.layout.y))} style={[simpleStyles.words, narrow ? { paddingHorizontal: 16 } : null, clear ? { paddingRight: clear } : null]}>
        {top ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="airplane" size={14} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '900' }} maxFontSizeMultiplier={1.3}>{top}</Text>
          </View>
        ) : null}
        <Text style={[simpleStyles.title, { fontSize: size }, logo ? { lineHeight: Math.round(size * 1.18) } : null]} maxFontSizeMultiplier={1.4} numberOfLines={twoLines && step !== 1 ? 2 : 1} adjustsFontSizeToFit minimumFontScale={logo ? (low ? 0.66 : 0.75) : step === 1 ? 0.65 : twoLines ? 0.8 : undefined}>
          {title}
        </Text>
        {sub ? <Text style={[simpleStyles.sub, big && { fontSize: 18 }]} maxFontSizeMultiplier={1.4} numberOfLines={narrow ? 3 : 2}>
          {sub}
        </Text> : null}
      </View>
    </PressableBounce>
    </Animated.View>
  );
}

/** a flight added by its number belongs to no trip: the soonest of those, until 3 hours after landing */
export function useLooseFlight(/** also the ones archived from Home */ archived = false): NextFlight | null {
  const home = useHomeTimeZone();
  const [best, setBest] = useState<NextFlight | null>(null);
  const read = useCallback(() => {
    Promise.all([loadPastFlights(), archived ? {} : archivedFlights()])
      .then(([list, away]: [Awaited<ReturnType<typeof loadPastFlights>>, Record<string, number>]) => {
        const all: (NextFlight & { lands: number })[] = [];
        for (const leg of list) {
          const lt = legTimes(leg, home);
          const at = lt.depart?.getTime();
          if (!at || away[flightLegKey(leg)] || (lt.arrive?.getTime() ?? at + 4 * 3600000) + 3 * 3600000 < Date.now()) continue;
          all.push({ leg, tripId: '', at, lands: lt.arrive?.getTime() ?? at + 4 * 3600000, demo: false });
        }
        setBest(flightNow(all));
      })
      .catch(() => undefined);
  }, [home, archived]);
  useFocusEffect(read);
  useEffect(() => onPastFlights(read), [read]);
  useEffect(() => onHomeFlights(read), [read]);
  return best;
}

/** a flight opens its own page (Oliver, 30 Dec 2026) */
const toFlight = (leg: NextFlight['leg']) => router.navigate(routes.flights(leg) as never);

/** Your next flight on the Flights card, over a photo of where it goes (Oliver, 27 Dec 2026: "I do have flight details in the app, so why isn't it showing it?") */
export function NextFlightChoice({ f, big, lands, onPress }: { f: NextFlight; big?: boolean; /** when it lands, on a line of its own */ lands?: boolean; onPress?: () => void }) {
  const home = useHomeTimeZone();
  const { allCollections: trips } = useStayOdds();
  const iso = airportCountry((f.leg.toCode || '').toUpperCase());
  const [noFile, setNoFile] = useState(false);
  const city = cityPhoto(f.leg.toCode);
  const own = city && !noFile ? city : iso ? (noFile && !city ? countryPhotoOnline(iso) : countryPhoto(iso)) : undefined;
  const hold = useFlightHold(f, trips.find((x) => x.id === f.tripId)?.name ?? '');
  const lt = legTimes(f.leg, home);
  const time = (lt.departLocal || f.leg.departTime || '').split(' ')[0];
  const [y, m, d] = (f.leg.date || '').split('-').map(Number);
  const day = y ? `${d} ${t(MONTHS[m - 1])}` : '';
  const days = calendarDaysUntil(f.leg.date);
  const when = days == null || days < 0 ? undefined : inTime(days);
  return (
    <Choice
      title={`${airportTown(f.leg.fromCode)} → ${airportTown(f.leg.toCode)}`}
      sub={[[day, time, f.leg.carrier].filter(Boolean).join(' · '), lands && lt.arriveLocal ? [t('Lands {time}', { time: lt.arriveLocal }), homeLanding(lt) ? t('{time} at home', { time: homeLanding(lt)! }) : ''].filter(Boolean).join(' · ') : ''].filter(Boolean).join('\n')}
      big={big}
      top={big ? undefined : t('Next flight')}
      dim={big}
      badge={when}
      photo={(own as Photo) ?? GLOBE}
      tiny={HOME_TINY.globe}
      backup={iso ? countryPhotoOnline(iso) : undefined}
      onError={() => setNoFile(true)}
      onPress={onPress ?? (() => toFlight(f.leg))}
      hold={hold}
    />
  );
}

const ANDROID = Platform.OS === 'android';
/** the flight things that need no internet look-up of ours, for somebody who came for the flights (lib/mainUse.ts) */
function useFlightTiles(/** countries already on the page */ taken: (string | null | undefined)[]) {
  const place = (list: (keyof typeof REGIONAL_PHOTO_ASSETS)[]) => {
    const k = list.find((x) => !taken.includes(isoForCountry(String(x)))) ?? list[0];
    const iso = isoForCountry(String(k));
    return { photo: REGIONAL_PHOTO_ASSETS[k], tiny: HOME_TINY[k as string], backup: iso ? countryPhotoOnline(iso) : undefined };
  };
  const add = (big?: boolean) => <Choice key="add" big={big} title={t('Add a flight')} sub={big ? t('Gate, delays and landing time') : ''} dim photo={PLANE} onPress={() => { askAddFlight(); router.navigate((ANDROID ? '/flights?add=1' : { pathname: '/my-flights', params: { add: '1', tap: String(Date.now()) } }) as never); }} />;
  const boards = <Choice key="boards" title={t('Airport boards')} sub="" dim {...place(['norway', 'canada'])} onPress={() => router.push('/airport-board' as never)} />;
  const passport = <Choice key="pass" title={t('Passport')} sub="" dim {...place(['japan', 'greece', 'iceland', 'portugal'])} onPress={() => (ANDROID ? router.push('/flights?tab=passport' as never) : router.navigate({ pathname: '/my-flights', params: { tab: 'passport', tap: String(Date.now()) } } as never))} />;
  const family = <Choice key="fam" title={t("Family's flights")} sub="" dim {...place(['indonesia', 'thailand'])} onPress={() => (ANDROID ? router.push('/flights?tab=family' as never) : router.navigate({ pathname: '/my-flights', params: { tab: 'family', tap: String(Date.now()) } } as never))} />;
  return { add, boards, passport, family };
}

/** Two of them on the full Home, where the Passport has a card of its own with your numbers (FlightsAtHome). With no flight
 *  yet, Add a flight is already the big card above (AddFlightBig), so following family takes its place */
export function FlightTiles({ two, gap, none }: { /** in the right-hand column they share its height */ two?: boolean; gap: number; /** no flight yet */ none?: boolean }) {
  const { add, boards, family } = useFlightTiles([]);
  return <View style={{ flexDirection: 'row', gap, ...(two ? { flexGrow: 1, minHeight: 140 } : { height: 128 }) }}>{none ? family : add()}{boards}</View>;
}
export function AddFlightBig() {
  const { add } = useFlightTiles([]);
  return <View style={{ height: 230 }}>{add(true)}</View>;
}

/** Home's three cards, and today's flight if there is one */
function useHomeCards(hotels: Hotel[], trips: TripCollection[]) {
  const tripFlight = useNextFlight(trips);
  const loose = useLooseFlight();
  const mine = tripFlight && !tripFlight.demo ? tripFlight : null;
  const next = mine && loose ? (loose.at < mine.at ? loose : mine) : (mine ?? loose);
  // eslint-disable-next-line react-hooks/purity
  const soon = next && next.at - Date.now() < DAY ? next : null;
  const flightTrip = soon ? (trips.find((x) => x.id === soon.tripId) ?? NO_TRIP) : undefined;
  const face = HOTEL_PHOTOS[TURN % HOTEL_PHOTOS.length];
  const villaOnline = sharpPhotoUri(face);
  // never the country of your next flight twice
  const place = TRIP_PHOTOS[Math.floor(TURN / HOTEL_PHOTOS.length) % TRIP_PHOTOS.length];
  const count = hotels.length >= 1000 ? `${fmtNum(Math.floor(hotels.length / 1000) * 1000)}+` : `${fmtNum(4000)}+`;

  const spot = (k: WalkSpot, card: React.ReactNode) => <View key={k} ref={walkRef(k)} collapsable={false} style={{ flex: 1 }}>{card}</View>;
  const hotelsCard = (big?: boolean, /** a low strip: only its name */ strip?: boolean) => spot('hotels',
    <Choice key="h" big={big} title={t('Hotels')} sub={strip ? '' : t('{count} hotels scored, so you know before you book').replace('{count}', count)} photo={HOME_HOTEL_PHOTOS[face]} tiny={HOME_TINY[face]} backup={villaOnline ? { uri: villaOnline } : undefined} onPress={visitFullHome} />
  );
  const other = !!next && isoForCountry(place) === airportCountry((next.leg.toCode || '').toUpperCase());
  const tripPlace = other ? (place === 'italy' ? 'greece' : 'italy') : place;
  const tripIso = isoForCountry(tripPlace);
  // your own trips: the next one's name and photo, and how many there are (28 Dec 2026)
  const { ahead, meta } = usePastTrips(trips);
  const covers = useTripCovers();
  const own = useMemo(() => ahead
    .filter((c) => c.id !== SHOWCASE_ID && (c.hotelIds.length || tripLeaves(meta[c.id])))
    .sort((a, b) => (tripLeaves(meta[a.id]) || '9999').localeCompare(tripLeaves(meta[b.id]) || '9999')), [ahead, meta]);
  const nextTrip = own[0];
  const inDays = nextTrip ? calendarDaysUntil(tripLeaves(meta[nextTrip.id])) : null;
  const flightLand = next ? airportCountry((next.leg.toCode || '').toUpperCase()) : null;
  const tripFace = useMemo(() => {
    if (!nextTrip) return null;
    const byId = new Map(hotels.map((h) => [h.id, h] as const));
    const stays = nextTrip.hotelIds.map((id) => byId.get(id.split('#')[0])).filter((h): h is Hotel => !!h);
    // the flight's card shows that country already: this one shows the hotel
    const key = stays[0] ? REGIONAL_COUNTRY_KEYS[stays[0].country] : undefined;
    const twice = key && isoForCountry(stays[0].country) === flightLand ? new Set([`country:${key}`]) : undefined;
    if (stays.length) return tripCover(covers[nextTrip.id], stays, twice);
    // only a flight so far: the place it goes to, or a hotel there when the flight's card shows that country already
    const goes = goesTo(meta[nextTrip.id], nextTrip.name);
    return tripCover(covers[nextTrip.id], hotelsNearPlace(hotels, goes), goes && goes.iso === flightLand ? new Set([`place:${goes.iso}`]) : undefined, goes);
  }, [nextTrip, hotels, covers, flightLand, meta]);
  const toTrips = () => router.push('/my-trips' as never);
  const tripsCard = spot('trips', nextTrip && tripFace?.source ? (
    <Choice
      key="mine"
      title={t('Trips')}
      sub={own.length > 1 ? `${nextTrip.name} · ${t('{n} trips', { n: own.length })}` : nextTrip.name}
      badge={inDays == null ? undefined : inDays < 0 ? t('Now') : inTime(inDays)}
      photo={tripFace.source as Photo}
      tiny={tripFace.placeholder as Photo}
      dim
      onPress={toTrips}
    />
  ) : <Choice key="t" title={t('Trips')} sub={t('Hotels and flights in one place')} photo={REGIONAL_PHOTO_ASSETS[tripPlace]} dim tiny={HOME_TINY[tripPlace]} backup={tripIso ? countryPhotoOnline(tripIso) : undefined} onPress={toTrips} />);
  const flightsCard = (big?: boolean) => spot('flights', next ? <NextFlightChoice key="f" f={next} big={big} lands={big} /> : <Choice key="f" big={big} title={t('Flights')} sub={t('Gate, delays and landing time')} photo={GLOBE} tiny={HOME_TINY.globe} backup={countryPhotoOnline('globe')} onPress={() => router.navigate(routes.flights() as never)} />);
  // find a place by its weather, a card of its own (Oliver, 29 Dec 2026: "should be a tile and not hidden away. It's
  // useful"). No Matterhorn when the flight or the trip beside it is going there too
  const alps = flightLand === 'CH' || nextTrip?.hotelIds.some((id) => hotels.find((h) => h.id === id.split('#')[0])?.country === 'Switzerland');
  const weatherFace = useWeatherFace(alps ? 'argentina' : undefined);
  const weatherCard = <Choice key="w" title={t('Weather')} {...weatherFace} dim onPress={() => router.push('/by-weather' as never)} />;
  // somebody who came for the flights sees them first, in the big place (lib/mainUse.ts)
  const flightsFirst = useMainUse() === 'flights';
  const first = flightsFirst ? flightsCard : hotelsCard;
  const second = flightsFirst ? hotelsCard : flightsCard;
  const tiles = useFlightTiles([flightLand, tripIso, nextTrip ? isoForCountry(hotels.find((h) => h.id === nextTrip.hotelIds[0]?.split('#')[0])?.country ?? '') : null]);
  return { soon, flightTrip, hotelsCard, first, second, tripsCard, weatherCard, flightsFirst, tiles };
}

/** Quick view's top half while the phone is folded like a laptop: today's flight, or one big photo */
export function SimpleHomeTop({ hotels, trips }: { hotels: Hotel[]; trips: TripCollection[] }) {
  const { soon, flightTrip, first } = useHomeCards(hotels, trips);
  if (!soon || !flightTrip) return <>{first(true)}</>;
  return <View ref={walkRef('flights')} collapsable={false} style={{ flex: 1 }}><FlightIslandCard hotels={hotels} trip={flightTrip} next={soon} onOpen={() => toFlight(soon.leg)} fill marginBottom={0} /></View>;
}

/**
 * The simple Home (Oliver, 26 Dec 2026): Hotels, Flights and Trips, and since 29 Dec the weather finder. Hotels opens today's full Home; on
 * the day you fly your flight takes the top. It fills whatever it is given: three in a column on a phone, one big and
 * two beside or under it on an open foldable or an iPad. lib/simpleHome.ts remembers who has switched it off.
 */
export function SimpleHome({ hotels, trips, width, height, lap }: { hotels: Hotel[]; trips: TripCollection[]; width: number; /** room for the page, down to the bar */ height: number; dark: boolean; /** half folded like a laptop: the first card stands in the top half (SimpleHomeTop) */ lap?: boolean }) {
  const { soon, flightTrip, hotelsCard, first, second, tripsCard, weatherCard, flightsFirst, tiles } = useHomeCards(hotels, trips);
  // side by side in one place of the column, so the other cards keep their size
  const pair = <View key="pair" style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{tripsCard}{weatherCard}</View>;

  const wide = width >= 600;
  const beside = wide && width > height * 1.15;
  // room for the button under the cards
  // one fact from Insights (Oliver, 27 Dec 2026: "all over the place"): beside the button on a wide screen, over it on a
  // phone where the three photos keep their size
  const factOver = !flightsFirst && !wide && !soon && height - 62 - 78 - GAP >= 3 * 128 + 2 * GAP;
  const room = Math.max(beside ? 300 : wide ? 420 : 3 * 118 + 2 * GAP, height - (wide ? 106 : 62) - (factOver ? 78 + GAP : 0));

  const today = soon && flightTrip ? <View ref={walkRef('flights')} collapsable={false} style={beside ? { flex: 1 } : undefined}><FlightIslandCard hotels={hotels} trip={flightTrip} next={soon} onOpen={() => toFlight(soon.leg)} fill={beside} marginBottom={0} /></View> : null;

  // each arrangement is its own set of boxes: a phone being opened kept the closed one's heights, and the cards ran under
  // the box below them (28 Dec 2026)
  let cards: React.ReactNode;
  if (flightsFirst) {
    // came for the flights (Oliver, 2 Jan 2027: "if you click on flights, now maybe the hotel information gets pushed down and
    // maybe more flight information appears"): your flight, what else there is for flights, then the trips, and the hotels last
    const row = (k: string, h: number | null, ...x: React.ReactNode[]) => <View key={k} style={{ ...(h ? { height: h } : { flex: 1 }), flexDirection: 'row', gap: GAP }}>{x}</View>;
    const rows = (h: number | null) => [row('a', h, tiles.add(), tiles.boards), row('b', h, tiles.passport, tripsCard)];
    // the globe of every airline's routes is the highlight, straight under your flight (Oliver, 2 Jan 2027: "Flights mode it should be the
    // highlight"); the page is that much longer
    const globe = wide ? 440 : 344;
    // the tiles' height is worked out, and the flight takes the rest: shared out by the phone, its card was squashed
    const full = Math.max(wide ? 200 + 3 * 124 + 3 * GAP : 176 + 2 * 118 + 72 + 3 * GAP, room);
    const tile = wide ? Math.max(124, Math.round((full - 3 * GAP) * 0.2)) : Math.max(118, Math.round((full - 72 - 3 * GAP) * 0.28));
    if (lap) cards = <View key="f-lap" style={{ flexDirection: 'row', gap: GAP, height: Math.max(152, height - 106) }}>{tiles.add()}{tiles.boards}{tiles.passport}{tripsCard}</View>;
    else if (beside) cards = (
      <View key="f-beside" style={{ flexDirection: 'row', gap: GAP, height: Math.max(600, room) }}>
        <View style={{ flex: 1, gap: GAP }}>{today ?? <View style={{ flex: 1 }}>{first(true)}</View>}<RoutesCard /></View>
        <View style={{ flex: 1, gap: GAP }}>{rows(null)}{row('c', null, hotelsCard(false, true), weatherCard)}</View>
      </View>
    );
    else cards = (
      <View key="f-down" style={{ gap: GAP, ...(today ? null : { height: full + globe + GAP }) }}>
        {today ?? <View style={{ flex: 1 }}>{first(true)}</View>}
        <RoutesCard height={globe} />
        {rows(tile)}
        {wide ? row('c', tile, hotelsCard(false, true), weatherCard) : <View style={{ height: 72 }}>{hotelsCard(false, true)}</View>}
      </View>
    );
  } else if (lap) {
    cards = <View key="lap" style={{ flexDirection: 'row', gap: GAP, height: Math.max(152, height - 106) }}>{soon ? hotelsCard() : second()}{tripsCard}{weatherCard}</View>;
  } else if (beside) {
    cards = (
      <View key="beside" style={{ flexDirection: 'row', gap: GAP, height: room }}>
        <View style={{ flex: 1.35 }}>{today ?? first(true)}</View>
        <View style={{ flex: 1, gap: GAP }}>
          {today ? hotelsCard() : second()}
          {pair}
        </View>
      </View>
    );
  } else if (wide) {
    cards = (
      <View key="wide" style={{ gap: GAP, height: room }}>
        {today ?? <View style={{ flex: 1.3 }}>{first(true)}</View>}
        <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>
          {today ? hotelsCard() : second()}
          {tripsCard}
          {weatherCard}
        </View>
      </View>
    );
  } else if (today) {
    cards = (
      <View key="today" style={{ gap: GAP, minHeight: room }}>
        {today}
        <View style={{ flex: 1, minHeight: 2 * 118 + GAP, gap: GAP }}>
          {hotelsCard()}
          {pair}
        </View>
      </View>
    );
  } else {
    cards = (
      <View key="three" style={{ gap: GAP, height: room }}>
        {first()}
        {second()}
        {pair}
      </View>
    );
  }

  return (
    <View>
      <DemoLiveBanner />
      {cards}
      {factOver ? <InsightBox page="home" style={{ marginTop: GAP }} /> : null}
      {/* the same columns as the cards above, so every edge lines up (Oliver's Duo, 29 Dec 2026) */}
      <View style={wide ? { marginTop: GAP, flexDirection: 'row', alignItems: 'stretch', gap: GAP } : { marginTop: 14, alignItems: 'center' }}>
        {wide ? <View style={{ flexGrow: beside && !lap ? 1.35 : 1, flexShrink: 1, flexBasis: 0 }}>{flightsFirst ? lap ? <View style={{ flex: 1, minHeight: 84 }}><AirlinesPhoto low /></View> : <FlightFact fill style={{ flex: 1 }} /> : <InsightBox page="home" fill style={{ flex: 1 }} />}</View> : null}
        <View ref={walkRef('full')} collapsable={false} style={wide ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, justifyContent: 'center' } : undefined}><FullButton page="home" fill={wide} /></View>
      </View>
    </View>
  );
}

/** At the top of the full Home, for anyone who finds it too much (Oliver, 26 Dec 2026). */
export function SimpleHomeButton({ dark, inHeader }: { dark: boolean; inHeader?: boolean }) {
  const { colors } = useThemeColors();
  return (
    <PressableBounce
      scaleTo={0.95}
      wrapStyle={inHeader ? undefined : { alignSelf: 'flex-start', marginBottom: 10 }}
      style={[simpleStyles.back, { borderColor: dark ? '#FF8B5E' : '#E8501A' }]}
      onPress={() => {
        lightImpact();
        setSimpleHome(true);
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t('Back to Quick view')}
    >
      <Ionicons name="chevron-back" size={16} color={dark ? '#FF8B5E' : '#E8501A'} />
      <Text style={[simpleStyles.backText, { color: colors.inkPrimary }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {t('Quick view')}
      </Text>
    </PressableBounce>
  );
}

const simpleStyles = StyleSheet.create({
  // the globe's own night blue shows while a picture loads
  card: { flex: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: '#0B1430', justifyContent: 'flex-end' },
  badge: { position: 'absolute', top: 14, right: 14, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 6 },
  words: { paddingHorizontal: 20, paddingBottom: 16 },
  title: { color: '#FFFFFF', fontSize: 27, fontWeight: '900', letterSpacing: -0.4 },
  sub: { color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '600', marginTop: 2 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingLeft: 9, paddingRight: 14, borderRadius: 18, borderWidth: 1.5 },
  backText: { fontSize: 15, fontWeight: '800' },
});
