import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { airportByCode } from '../lib/airports';
import { flightStatusColor } from '../lib/flightColors';
import { alongRoute } from '../lib/flightPath';
import { usePlanePosition } from '../lib/planePosition';
import { greatCircle, prepareSatelliteForRoute } from '../lib/satelliteCorridor';
import { OfflineRouteMap } from './OfflineRouteMap';

type LL = { lat: number; lng: number };

/** up to about `n` points of a line, always with its two ends: a long-haul route has hundreds */
const thin = (pts: LL[], n: number) => {
  const step = Math.max(1, Math.ceil(pts.length / n));
  return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
};

/** which way the plane faces on the map, as a compass bearing */
function facing(path: LL[], f: number) {
  const a = alongRoute(path, Math.max(0, f - 0.01));
  const b = alongRoute(path, Math.min(1, f + 0.01));
  const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
  const dLng = ((b.lng - a.lng + 540) % 360) - 180;
  return (Math.atan2((dLng * Math.PI) / 180, y(b.lat) - y(a.lat)) * 180) / Math.PI;
}

/** both airports known, so there is a route to draw */
export const canMapFlight = (from?: string | null, to?: string | null) => !!airportByCode(from) && !!airportByCode(to) && from !== to;

/**
 * The flight on a small map, for the wide flight card on open phones and tablets (Oliver, 28 Dec 2026: the card took
 * half the screen with "nothing else on there"). It uses the map that ships inside the app with saved satellite
 * pictures on top, so it is light, never blank on a plane, and shows the plane where it was last heard, else where its times put it. It only draws: a tap
 * goes to the card, which opens the flight.
 */
export function FlightMiniMap({ carrier, fromCode, toCode, stage, part, now, delay, cancelled, demo }: { carrier?: string; fromCode?: string; toCode?: string; stage: 'before' | 'air' | 'landed'; /** how far along by its times, 0 to 1 */ part: number; now: number; delay?: number; cancelled?: boolean; demo?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const from = airportByCode(fromCode);
  const to = airportByCode(toCode);
  const path = useMemo(() => (from && to ? greatCircle({ lat: from.lat, lng: from.lng }, { lat: to.lat, lng: to.lng }) : []), [from, to]);
  // the satellite pictures for this small size, once; the built-in map shows until they are there
  useEffect(() => {
    if (from && to) void prepareSatelliteForRoute(from, to, 5);
  }, [from, to]);
  const heard = usePlanePosition(carrier, from, to, stage === 'air' && !demo, now, part);
  const f = Math.max(0, Math.min(1, heard?.part ?? part));
  const air = stage === 'air' && path.length >= 2;
  const plane = air ? (heard ? { lat: heard.lat, lng: heard.lng } : alongRoute(path, f)) : null;
  const cut = Math.floor(f * (path.length - 1));
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ flex: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: '#111B26' }}
      onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setSize((s) => (Math.abs(s.w - w) < 1 && Math.abs(s.h - h) < 1 ? s : { w, h })); }}
    >
      {from && to && size.w > 60 && size.h > 60 ? (
        <OfflineRouteMap
          noCredit
          width={size.w}
          height={size.h}
          cover={{ top: 14, left: 26, right: 26, bottom: 14 }}
          path={path}
          flown={plane ? [...thin(path.slice(0, cut + 1), 24), plane] : stage === 'landed' ? thin(path, 40) : []}
          ahead={plane ? [plane, ...thin(path.slice(cut + 1), 40)] : stage === 'landed' ? [] : thin(path, 48)}
          plane={plane}
          heading={air ? heard?.said.track ?? facing(path, f) : 90}
          from={{ lat: from.lat, lng: from.lng }}
          to={{ lat: to.lat, lng: to.lng }}
          fromCode={String(fromCode).toUpperCase()}
          toCode={String(toCode).toUpperCase()}
          flightColor={flightStatusColor(delay, cancelled)}
        />
      ) : null}
    </View>
  );
}
