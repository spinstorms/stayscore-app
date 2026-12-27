import React from 'react';
import RoadTripPlanner from '../components/RoadTripPlanner';
import { withSimple } from '../components/SimplePages';
import { FullHead, SimpleRoadTrip } from '../components/SimplePagesMore';
import { t } from '../lib/i18n';

/** Road trip hotels: the best StayOdds hotels for every night of a drive (opened from Explore). */
function RoadTripScreen() {
  return (
    <>
      <FullHead title={t('Road trip')} />
      <RoadTripPlanner />
    </>
  );
}

export default withSimple('roadtrip', RoadTripScreen, SimpleRoadTrip, (p) => [p.from, p.to, p.own].filter(Boolean).join('|'), true);
