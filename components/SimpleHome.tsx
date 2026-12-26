import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ImageSource } from 'expo-image';
import { sharpHotelPhoto } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { REGIONAL_PHOTO_ASSETS } from '../lib/regionalPhotoAssets';
import { setSimpleHome, visitFullHome } from '../lib/simpleHome';
import type { TripCollection } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { DemoLiveBanner } from './DemoLiveBanner';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { FlightIslandCard, useNextFlight } from './WideHome';

type Photo = ImageSource | number | undefined;
// the Earth at night (NASA Black Marble 2016, public domain) with London to Bangkok drawn on it
// eslint-disable-next-line @typescript-eslint/no-require-imports
const GLOBE = require('../assets/images/home-flights.webp') as number;
const GAP = 12;
const DAY = 24 * 3600000;

/** One big photo with its name, filling the room it is given. */
function Choice({ title, sub, photo, placeholder, onPress, big }: { title: string; sub: string; photo: Photo; placeholder?: Photo; onPress: () => void; big?: boolean }) {
  return (
    <PressableBounce
      scaleTo={0.98}
      wrapStyle={{ flex: 1 }}
      style={styles.card}
      onPress={() => {
        lightImpact();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
    >
      <Image source={photo} placeholder={placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      <SmoothShade stops={[[0, 0], [0.3, 0], [1, 0.95]]} />
      <View style={styles.words}>
        <Text style={[styles.title, big && { fontSize: 32 }]} maxFontSizeMultiplier={1.4} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Text>
        <Text style={[styles.sub, big && { fontSize: 18 }]} maxFontSizeMultiplier={1.4} numberOfLines={2}>
          {sub}
        </Text>
      </View>
    </PressableBounce>
  );
}

/**
 * The simple Home (Oliver, 26 Dec 2026): Hotels, Flights and Trips, nothing else. Hotels opens today's full Home; on
 * the day you fly your flight takes the top. It fills whatever it is given: three in a column on a phone, one big and
 * two beside or under it on an open foldable or an iPad. lib/simpleHome.ts remembers who has switched it off.
 */
export function SimpleHome({ hotels, trips, width, height, dark }: { hotels: Hotel[]; trips: TripCollection[]; width: number; /** room for the page, down to the bar */ height: number; dark: boolean }) {
  const { colors } = useThemeColors();
  const next = useNextFlight(trips);
  // eslint-disable-next-line react-hooks/purity
  const soon = next && !next.demo && next.at - Date.now() < DAY ? next : null;
  const flightTrip = soon ? trips.find((x) => x.id === soon.tripId) : undefined;
  const villa = useMemo(() => hotels.find((h) => h.id === 'soneva-jani'), [hotels]);
  const villaPhoto = sharpHotelPhoto('soneva-jani', villa?.thumbnail);
  const count = hotels.length >= 1000 ? `${(Math.floor(hotels.length / 1000) * 1000).toLocaleString('en-GB')}+` : '4,000+';

  const wide = width >= 600;
  const beside = wide && width > height * 1.15;
  // room for the button under the cards
  const room = Math.max(beside ? 300 : wide ? 420 : 3 * 118 + 2 * GAP, height - 62);

  const hotelsCard = (big?: boolean) => (
    <Choice key="h" big={big} title={t('Hotels')} sub={t('{count} hotels scored, so you know before you book').replace('{count}', count)} photo={villaPhoto.source} placeholder={villaPhoto.placeholder} onPress={visitFullHome} />
  );
  const tripsCard = <Choice key="t" title={t('Trips')} sub={t('Hotels and flights in one place')} photo={REGIONAL_PHOTO_ASSETS.italy} onPress={() => router.push('/my-trips' as never)} />;
  const flightsCard = <Choice key="f" title={t('Flights')} sub={t('Gate, delays and landing time')} photo={GLOBE} onPress={() => router.push('/flights' as never)} />;
  const today = soon && flightTrip ? <FlightIslandCard hotels={hotels} trip={flightTrip} next={soon} onOpen={() => router.push('/flights' as never)} fill={beside} hideRing={!wide} marginBottom={0} /> : null;

  let cards: React.ReactNode;
  if (beside) {
    cards = (
      <View style={{ flexDirection: 'row', gap: GAP, height: room }}>
        <View style={{ flex: 1.35 }}>{today ?? hotelsCard(true)}</View>
        <View style={{ flex: 1, gap: GAP }}>
          {today ? hotelsCard() : flightsCard}
          {tripsCard}
        </View>
      </View>
    );
  } else if (wide) {
    cards = (
      <View style={{ gap: GAP, height: room }}>
        {today ?? <View style={{ flex: 1.3 }}>{hotelsCard(true)}</View>}
        <View style={{ flex: 1, flexDirection: 'row', gap: GAP }}>
          {today ? hotelsCard() : flightsCard}
          {tripsCard}
        </View>
      </View>
    );
  } else if (today) {
    cards = (
      <View style={{ gap: GAP, minHeight: room }}>
        {today}
        <View style={{ flex: 1, minHeight: 2 * 118 + GAP, gap: GAP }}>
          {hotelsCard()}
          {tripsCard}
        </View>
      </View>
    );
  } else {
    cards = (
      <View style={{ gap: GAP, height: room }}>
        {hotelsCard()}
        {flightsCard}
        {tripsCard}
      </View>
    );
  }

  return (
    <View>
      <DemoLiveBanner />
      {cards}
      <PressableBounce
        scaleTo={0.95}
        wrapStyle={{ alignSelf: 'center', marginTop: 14 }}
        style={[styles.full, { borderColor: dark ? '#FF8B5E' : '#E8501A' }]}
        onPress={() => {
          lightImpact();
          setSimpleHome(false);
        }}
        accessibilityRole="button"
        accessibilityLabel={t('Get the full experience')}
      >
        <Ionicons name="sparkles" size={17} color={dark ? '#FF8B5E' : '#E8501A'} />
        <Text style={[styles.fullText, { color: colors.inkPrimary }]} maxFontSizeMultiplier={1.3}>
          {t('Get the full experience')}
        </Text>
      </PressableBounce>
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
      style={[styles.back, { borderColor: dark ? '#FF8B5E' : '#E8501A' }]}
      onPress={() => {
        lightImpact();
        setSimpleHome(true);
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={t('Back to simple Home')}
    >
      <Ionicons name="chevron-back" size={16} color={dark ? '#FF8B5E' : '#E8501A'} />
      <Text style={[styles.backText, { color: colors.inkPrimary }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
        {t('Simple Home')}
      </Text>
    </PressableBounce>
  );
}

const styles = StyleSheet.create({
  // the globe's own night blue shows while a picture loads
  card: { flex: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: '#0B1430', justifyContent: 'flex-end' },
  words: { paddingHorizontal: 20, paddingBottom: 16 },
  title: { color: '#FFFFFF', fontSize: 27, fontWeight: '900', letterSpacing: -0.4 },
  sub: { color: '#FFFFFF', fontSize: 16, lineHeight: 21, fontWeight: '600', marginTop: 2 },
  full: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, paddingHorizontal: 20, borderRadius: 23, borderWidth: 1.5 },
  fullText: { fontSize: 16, fontWeight: '800' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingLeft: 9, paddingRight: 14, borderRadius: 18, borderWidth: 1.5 },
  backText: { fontSize: 15, fontWeight: '800' },
});
