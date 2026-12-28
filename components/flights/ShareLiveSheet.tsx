/**
 * Share a flight from the Flights rail (Oliver, 26 Dec 2026: "there should absolutely be a share button on the rail"). The sheet's
 * first button sends the stayodds.com/flight/ link: live times, the map and the landing in the friend's own time, no app needed.
 */
import React from 'react';
import { applyLiveTimes, useLiveFlight, legEnds } from '../../lib/flightStatus';
import { FlightShareCardModal } from '../FlightShareCardModal';
import type { FlightItem } from '../FlightsScreen';

export function ShareLiveSheet({ f, onClose }: { f: FlightItem; onClose: () => void }) {
  const live = useLiveFlight(f.leg.carrier, f.leg.date, f.lt.depart, f.lt.arrive, legEnds(f.leg));
  return (
    <FlightShareCardModal
      visible
      onClose={onClose}
      info={{ lt: applyLiveTimes(f.lt, live), live, carrier: f.leg.carrier, date: f.leg.date, fromCode: f.leg.fromCode, toCode: f.leg.toCode }}
    />
  );
}
