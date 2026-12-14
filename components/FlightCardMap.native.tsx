import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { smoothFlightPath } from '../lib/flightPath';
import { appleZoomFor } from './map/types';

type P = { lat: number; lng: number };

/**
 * The flight card's map: the same live satellite globe as the Passport (Oliver 14 Dec: the cream map should look like
 * the actual globe), with the route in thin pale white and the part already flown in the status colour. It doesn't
 * move under your finger: the card opens the trip planner when tapped, so touches go to the card above it.
 */
export default function FlightCardMap({ from, to, width, height, progress, color }: { from: P; to: P; width: number; height: number; progress: number | null; color: string }) {
  const { path, cam } = useMemo(() => {
    const raw = smoothFlightPath(from, to);
    // unwrap longitudes so a route over the date line doesn't span the whole world
    const path: P[] = [];
    for (const p of raw) {
      const prev = path[path.length - 1];
      let lng = p.lng;
      if (prev) while (lng - prev.lng > 180) lng -= 360;
      if (prev) while (lng - prev.lng < -180) lng += 360;
      path.push({ lat: p.lat, lng });
    }
    const lats = path.map((p) => p.lat);
    const lngs = path.map((p) => p.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const cLat = (minLat + maxLat) / 2;
    let cLng = (minLng + maxLng) / 2;
    cLng = ((cLng + 540) % 360) - 180;
    // the tile zoom that fits the route with room round it (the bottom chips take about 50 points)
    const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
    const fx = (width * 0.62) / 256 / (Math.max(0.5, maxLng - minLng) / 360);
    const fy = ((height - 60) * 0.6) / 256 / (Math.max(0.005, my(maxLat) - my(minLat)) / (2 * Math.PI));
    const tileZoom = Math.max(0.5, Math.min(9, Math.log2(Math.min(fx, fy))));
    const zoom = Platform.OS === 'ios' ? appleZoomFor(tileZoom, width, height, cLat) : tileZoom;
    // look a little north of the middle so the route sits clear of the chips at the bottom
    return { path, cam: { coordinates: { latitude: cLat - (maxLat - minLat) * 0.05, longitude: cLng }, zoom } };
  }, [from.lat, from.lng, to.lat, to.lng, width, height]);

  const coords = path.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const cut = progress != null ? Math.max(1, Math.round(progress * (coords.length - 1))) : 0;
  const lines = [
    { id: 'fc:all', coordinates: coords, color: 'rgba(235,243,255,0.9)', width: 3 },
    ...(cut > 0 ? [{ id: 'fc:flown', coordinates: coords.slice(0, cut + 1), color, width: 4 }] : []),
  ];
  const ends = [from, to];
  const key = `${width}|${height}|${cam.zoom.toFixed(2)}|${cut}`;
  return (
    <View style={{ width, height, backgroundColor: '#0B0F14' }} pointerEvents="none">
      {Platform.OS === 'ios' ? (
        <AppleMaps.View
          key={key}
          style={StyleSheet.absoluteFill}
          cameraPosition={cam}
          colorScheme={'DARK' as never}
          circles={ends.map((p, i) => ({ id: `fc:ap:${i}`, center: { latitude: p.lat, longitude: p.lng }, radius: 22000 * Math.max(1, 2 ** (4 - cam.zoom)), color: '#FFFFFF', lineColor: color, lineWidth: 2 }))}
          polylines={lines.map((l) => ({ ...l, contourStyle: 'GEODESIC' as never }))}
          properties={{ mapType: 'HYBRID', elevation: 'REALISTIC', pointsOfInterest: { including: [] } } as never}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
        />
      ) : (
        <GoogleMaps.View
          key={key}
          style={StyleSheet.absoluteFill}
          cameraPosition={cam}
          properties={{ mapType: 'HYBRID' } as never}
          polylines={lines.map((l) => ({ ...l, width: l.width * 2, geodesic: true }))}
          markers={ends.map((p, i) => ({ id: `fc:ap:${i}`, coordinates: { latitude: p.lat, longitude: p.lng } })) as never}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, scrollGesturesEnabled: false, zoomGesturesEnabled: false, rotationGesturesEnabled: false, tiltGesturesEnabled: false } as never}
        />
      )}
    </View>
  );
}
