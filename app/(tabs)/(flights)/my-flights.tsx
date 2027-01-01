import { Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import FlightsScreen from '../../../components/FlightsScreen';
import { lazyTab } from '../../../components/LazyTab';
import { withRailShortcuts } from '../../../components/RailShortcuts';
import { duoColumn, withSimple } from '../../../components/SimplePages';
import { SimpleFlights } from '../../../components/SimplePagesMore';
import { useTabFrame } from '../../../components/TabStack';
import { useSafeAreaInsets } from '../../../lib/safeArea';
import { useThemeColors } from '../../../lib/theme';

const IOS = process.env.EXPO_OS === 'ios';

/** Flights, one of the five in the bar (Oliver, 30 Dec 2026). /flights is the same page opened over another one, with a way back. */
function MyFlights() {
  const { colors } = useThemeColors();
  const { add, hotels, carrier, date, tab, tap } = useLocalSearchParams<{ add?: string; hotels?: string; carrier?: string; date?: string; tab?: string; tap?: string }>();
  return (
    <>
      <Stack.Screen
        options={{
          headerTransparent: IOS,
          headerStyle: { backgroundColor: IOS ? 'transparent' : colors.sand },
          contentStyle: { backgroundColor: colors.sand },
          ...(IOS ? { title: '', headerTitle: '', scrollEdgeEffects: { top: 'hidden' as const } } : { headerTintColor: colors.inkPrimary }),
        }}
      />
      <FlightsScreen key={add === '1' ? `add ${tap}` : 'flights'} openAdd={add === '1'} openHotels={hotels === '1'} openCarrier={carrier} openDate={date} openTap={tap} openTab={tab === 'passport' || tab === 'family' || tab === 'map' ? tab : undefined} openList={tab === 'list'} />
    </>
  );
}

/** the full page lets its map run under the bar: Quick view takes the tab's own frame back */
function QuickFlights() {
  const { options } = useTabFrame({ tone: 'sand' });
  const insets = useSafeAreaInsets();
  return (
    <>
      <Stack.Screen options={{ ...options, ...(IOS ? { scrollEdgeEffects: undefined, title: '', headerTitle: '', headerTransparent: duoColumn(insets) } : null) }} />
      <SimpleFlights />
    </>
  );
}

export default lazyTab(withSimple('flights', MyFlights, withRailShortcuts(QuickFlights), (p) => [p.add, p.hotels, p.carrier, p.date, p.tab, p.tap].filter(Boolean).join('|')));
