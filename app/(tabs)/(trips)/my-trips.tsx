import React from 'react';
import { lazyTab } from '../../../components/LazyTab';
import { SimpleTrips, withSimple } from '../../../components/SimplePages';
import { TripsToolbar, withRailShortcuts } from '../../../components/RailShortcuts';
import { sendTripsCommand, TripsBuilderScreen } from '../../../components/TripsBuilderScreen';

function MyTrips() {
  return (
    <>
      <TripsToolbar onCommand={sendTripsCommand} />
      <TripsBuilderScreen />
    </>
  );
}

export default lazyTab(withSimple('trips', MyTrips, withRailShortcuts(SimpleTrips), (p) => [p.trip, p.add, p.weather, p.edit].filter(Boolean).join('|')));
