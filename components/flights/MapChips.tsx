import { Image } from 'expo-image';
import React from 'react';
import { View } from 'react-native';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { lightImpact } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { Ionicons } from '../../lib/SystemIcon';
import { showTemp } from '../../lib/temperature';
import { useThemeColors } from '../../lib/theme';
import { Text } from '../../lib/TText';
import type { Hotel } from '../../lib/types';
import { dayShade } from '../../lib/weatherColours';
import type { FlightItem } from '../FlightsScreen';
import { PressableBounce } from '../Motion';
import { useLandingWeather } from './ComingUp';


/** a white button on the map with something real at its start (Oliver, 28 Dec 2026, on the old dark ones: "I really hate" them) */
function Chip({ start, text, label, onPress }: { start: React.ReactNode; text: string; label: string; onPress: () => void }) {
  const { isDark } = useThemeColors();
  return (
    <PressableBounce scaleTo={0.94} onPress={() => { lightImpact(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} style={{ height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 9, paddingStart: 5, paddingEnd: 17, backgroundColor: isDark ? '#26221F' : '#FFFFFF', boxShadow: '0 3px 12px rgba(0,0,0,0.28)' }}>
      <View style={{ minWidth: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{start}</View>
      <Text style={{ color: isDark ? '#FFFFFF' : '#14110E', fontSize: 16, fontWeight: '700' }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{text}</Text>
    </PressableBounce>
  );
}

/** the trip, by the photo of its first hotel */
export function TripChip({ hotel, onPress }: { hotel?: Hotel; onPress: () => void }) {
  const photo = hotel ? resolveHotelPhotoSource(hotel.id, hotel.thumbnail) : undefined;
  return <Chip text={t('Trip')} label={t('Open this trip in the trip planner')} onPress={onPress} start={photo ? <Image source={photo} style={{ width: 40, height: 40 }} contentFit="cover" cachePolicy="memory-disk" /> : <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}><Ionicons name="briefcase" size={20} color="#FFFFFF" /></View>} />;
}

/** the weather where it lands: the temperature on that day's colour, as on the weather pages */
export function WeatherChip({ f, onPress }: { f: FlightItem; onPress: () => void }) {
  const day = useLandingWeather(f, true)?.days[0];
  const shade = day ? dayShade(day.max, day.rain) : { bg: '#F9C74F', ink: '#14110E' };
  return <Chip text={t('Weather')} label={t('Weather for this trip')} onPress={onPress} start={<View style={{ minWidth: 40, height: 40, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: shade.bg }}>{day ? <Text style={{ color: shade.ink, fontSize: 17, fontWeight: '800', letterSpacing: -0.4 }} maxFontSizeMultiplier={1}>{showTemp(day.max, false)}</Text> : <Ionicons name="partly-sunny" size={21} color={shade.ink} />}</View>} />;
}

export function ShareChip({ onPress }: { onPress: () => void }) {
  return <Chip text={t('Share')} label={t('Share this flight with friends and family')} onPress={onPress} start={<View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8501A' }}><Ionicons name="share-social" size={19} color="#FFFFFF" /></View>} />;
}
