import React from 'react';
import { SimpleByWeather } from '../components/SimplePages';
import { PushedHead } from '../components/SimplePagesMore';

/** Find a place by its weather and month, from Trips, Hotels and the four squares. */
export default function ByWeather() {
  return (
    <>
      <PushedHead />
      <SimpleByWeather />
    </>
  );
}
