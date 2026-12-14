import { Stack } from 'expo-router';
import React from 'react';
import RoadTripPlanner from '../components/RoadTripPlanner';
import { t } from '../lib/i18n';

/** Road trip hotels: the best StayOdds hotels for every night of a drive (opened from Explore). */
export default function RoadTripScreen() {
  return (
    <>
      <Stack.Screen options={{ title: t('Road trip'), headerBackTitle: 'Back' }} />
      <RoadTripPlanner />
    </>
  );
}
