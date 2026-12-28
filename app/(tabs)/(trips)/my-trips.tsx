import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useCallback, useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';
import { lazyTab } from '../../../components/LazyTab';
import { SimpleTrips, withSimple } from '../../../components/SimplePages';
import { RailShortcuts, withRailShortcuts } from '../../../components/RailShortcuts';
import { sendTripsCommand, TripsBuilderScreen } from '../../../components/TripsBuilderScreen';
import { noWatchHeader, watchIconHeader } from '../../../components/WatchHeader';
import { lightImpact } from '../../../lib/haptics';
import { backToSimplePage, usePageView } from '../../../lib/simpleHome';
import { useThemeColors } from '../../../lib/theme';

function MyTrips() {
  const { isDark } = useThemeColors();
  const navigation = useNavigation();
  // the red Watch in the phone's own header, gone again with this page: the simple Trips has its own
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    navigation.setOptions(watchIconHeader(isDark, true) as never);
    return () => navigation.setOptions(noWatchHeader as never);
  }, [navigation, isDark]);
  // a way back to where the trip was opened (Oliver, 28 Dec 2026: "I had no way of getting back. There was no back button.
  // The trip button didn't go anywhere"): the flight it came from, else all the trips on Quick view
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const visiting = usePageView('trips') === 'visit';
  const fromFlights = from === 'flights';
  const goBack = useCallback(() => {
    lightImpact();
    if (fromFlights) {
      navigation.setParams({ from: undefined } as never);
      router.push('/flights' as never);
    } else backToSimplePage('trips');
  }, [fromFlights, navigation, router]);
  const back = fromFlights || visiting ? goBack : undefined;
  // left by another tab, it is an ordinary page again
  useEffect(() => (fromFlights ? navigation.addListener('blur', () => navigation.setParams({ from: undefined } as never)) : undefined), [fromFlights, navigation]);
  useEffect(() => {
    if (!fromFlights || Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => sub.remove();
  }, [fromFlights, goBack]);
  // Trips tapped again: all the trips
  useEffect(() => {
    const tabs = navigation.getParent();
    return tabs?.addListener('tabPress' as never, () => {
      if (!tabs.isFocused()) return;
      if (visiting) backToSimplePage('trips');
      else sendTripsCommand('trips');
    });
  }, [navigation, visiting]);
  return (
    <>
      {/* import, weather, trips and sharing are on the page's Tools tab */}
      <RailShortcuts back={back} />
      <TripsBuilderScreen onBack={Platform.OS === 'ios' ? undefined : back} />
    </>
  );
}

export default lazyTab(withSimple('trips', MyTrips, withRailShortcuts(SimpleTrips), (p) => [p.trip, p.add, p.weather, p.edit, p.tab].filter(Boolean).join('|')));
