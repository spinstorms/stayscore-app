import { Stack } from 'expo-router';
import React from 'react';
import HigherLowerScreen from '../components/HigherLowerScreen';

/** Higher or Lower: guess whether the next hotel's StayOdds is higher or lower (stayodds://higher-lower). */
export default function HigherLowerRoute() {
  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          statusBarStyle: 'light',
          // full-bleed photos: none of the stack's side or bottom padding
          contentStyle: { backgroundColor: '#0E0B09', paddingLeft: 0, paddingRight: 0, paddingBottom: 0 },
          animation: 'fade',
        }}
      />
      <HigherLowerScreen />
    </>
  );
}
