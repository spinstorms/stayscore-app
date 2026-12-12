import React from 'react';
import { lazyTab } from '../../../components/LazyTab';
import { TripsToolbar } from '../../../components/RailShortcuts';
import { sendTripsCommand, TripsBuilderScreen } from '../../../components/TripsBuilderScreen';

function MyTrips() {
  return (
    <>
      <TripsToolbar onCommand={sendTripsCommand} />
      <TripsBuilderScreen />
    </>
  );
}

export default lazyTab(MyTrips);
