import { useNavigation } from 'expo-router';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { lazyTab } from '../../../components/LazyTab';
import { SimpleTrips, withSimple } from '../../../components/SimplePages';
import { RailShortcuts, withRailShortcuts } from '../../../components/RailShortcuts';
import { TripsBuilderScreen } from '../../../components/TripsBuilderScreen';
import { noWatchHeader, watchIconHeader } from '../../../components/WatchHeader';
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
  return (
    <>
      {/* import, weather, trips and sharing are on the page's Tools tab */}
      <RailShortcuts />
      <TripsBuilderScreen />
    </>
  );
}

export default lazyTab(withSimple('trips', MyTrips, withRailShortcuts(SimpleTrips), (p) => [p.trip, p.add, p.weather, p.edit, p.tab].filter(Boolean).join('|')));
