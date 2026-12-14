import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { airportByCode } from '../lib/airports';
import { smoothFlightPath } from '../lib/flightPath';
import { Text } from '../lib/TText';
import type { FlightItem } from './FlightsScreen';
import { useLogoPinIcons } from './LogoPinIcons';

/**
 * Passport: a live globe with every route you've flown or booked (Oliver 13 Dec: "the other half of the screen should
 * open up with a globe with all of the places that you've flown to ... that should be a live map"). Satellite
 * globe, one line per route, a code on each airport. Follows the year picked in the Passport.
 */
export default function PassportGlobe({ flights, dark, height, edge }: { flights: FlightItem[]; dark: boolean; height?: number; edge?: boolean }) {
  const { lines, airports, cam } = useMemo(() => {
    const seen = new Set<string>();
    const lines: { id: string; coordinates: { latitude: number; longitude: number }[] }[] = [];
    const ap = new Map<string, { lat: number; lng: number }>();
    for (const f of flights) {
      const a = airportByCode(f.leg.fromCode);
      const b = airportByCode(f.leg.toCode);
      if (!a || !b) continue;
      ap.set(f.leg.fromCode!, a);
      ap.set(f.leg.toCode!, b);
      const k = [f.leg.fromCode, f.leg.toCode].sort().join('-');
      if (seen.has(k)) continue;
      seen.add(k);
      const path = smoothFlightPath({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
      lines.push({ id: `pp:${k}`, coordinates: path.map((p) => ({ latitude: p.lat, longitude: p.lng })) });
    }
    const pts = [...ap.values()];
    // the middle of everything you've flown, by direction on the globe (so routes across the date line centre right)
    let x = 0, y = 0, z = 0;
    for (const p of pts) {
      const la = (p.lat * Math.PI) / 180, lo = (p.lng * Math.PI) / 180;
      x += Math.cos(la) * Math.cos(lo); y += Math.cos(la) * Math.sin(lo); z += Math.sin(la);
    }
    const lat = pts.length ? (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI : 20;
    const lng = pts.length ? (Math.atan2(y, x) * 180) / Math.PI : 20;
    // zoom out until the farthest airport fits: far-flung routes show the whole globe
    const R = Math.PI / 180;
    let spread = 0;
    for (const p of pts) {
      const c = Math.sin(lat * R) * Math.sin(p.lat * R) + Math.cos(lat * R) * Math.cos(p.lat * R) * Math.cos((p.lng - lng) * R);
      spread = Math.max(spread, Math.acos(Math.max(-1, Math.min(1, c))) / R);
    }
    // the whole globe in space, as a passport should look (Flighty's Passport, sent by Oliver 13 Dec); only a trip
    // that stays in one small region zooms in a little
    // (expo-maps on iPhone turns zoom into a square region of 360/2^zoom degrees, and MapKit drops a region that runs
    // past a pole, so the widest view is the largest span that stays clear of both poles at this latitude)
    // far-flung routes: the whole globe, centred near the equator; a trip in one region (London and Reykjavik) is
    // centred on itself. Apple Maps drops a region that reaches a pole (it then showed Antarctica, Oliver's phone
    // 14 Dec), so the span always stops 6 degrees short of the nearer pole.
    const cLat = spread > 25 ? Math.max(-25, Math.min(25, lat)) : Math.max(-70, Math.min(70, lat));
    const widest = Math.log2(360 / Math.min(359, 2 * (84 - Math.abs(cLat))));
    const want = spread > 25 ? (Platform.OS === 'ios' ? widest : 0.5) : spread > 10 ? 2.5 : 3.5;
    const zoom = Platform.OS === 'ios' ? Math.max(want, widest) : want;
    return { lines, airports: [...ap.entries()], cam: { coordinates: { latitude: cLat, longitude: lng }, zoom } };
  }, [flights]);

  // Android: the planner's navy plane tags, not Google's red pins (Oliver 14 Dec, Pixel Fold)
  const tagItems = useMemo(() => airports.map(([code]) => ({ id: `pp:ap:${code}`, name: '', pill: { text: `✈ ${code}`, bg: '#0B3B5C' } })), [airports]);
  const { icons: tagIcons, factory: tagFactory } = useLogoPinIcons(tagItems, Platform.OS !== 'ios');
  const style = [styles.wrap, edge ? { flex: 1, borderRadius: 0 } : height ? { height } : { flex: 1 }];
  if (!airports.length) {
    return (
      <View style={[style, { alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? '#0B0F14' : '#E9E2D8' }]}>
        <Text style={{ color: dark ? '#FFFFFF' : '#1B1A17', fontWeight: '800' }}>Your flights show here on the globe</Text>
      </View>
    );
  }
  return (
    <View style={style}>
      {tagFactory}
      {Platform.OS === 'ios' ? (
        <AppleMaps.View
          key={`${cam.zoom}|${lines.map((l) => l.id).join("|")}`}
          style={StyleSheet.absoluteFill}
          cameraPosition={cam}
          colorScheme={'DARK' as never}
          markers={[]}
          // thin pale arcs and small dots, calm on the satellite globe (no code labels crowding Asia)
          circles={airports.map(([code, p]) => ({ id: `pp:ap:${code}`, center: { latitude: p.lat, longitude: p.lng }, radius: 55000, color: '#9CC8FF', lineColor: '#FFFFFF', lineWidth: 1.5 }))}
          polylines={lines.map((l) => ({ ...l, color: 'rgba(214,230,255,0.92)', width: 2.5, contourStyle: 'GEODESIC' as never }))}
          properties={{ mapType: 'HYBRID', elevation: 'REALISTIC', pointsOfInterest: { including: [] } } as never}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
        />
      ) : (
        <GoogleMaps.View
          key={`${cam.zoom}|${lines.map((l) => l.id).join("|")}`}
          style={StyleSheet.absoluteFill}
          cameraPosition={cam}
          // the trip planner's map on Android: Google's ordinary map in the app's light or dark (Oliver 14 Dec)
          colorScheme={(dark ? 'DARK' : 'LIGHT') as never}
          properties={{ mapType: 'NORMAL' } as never}
          markers={airports.filter(([code]) => tagIcons[`pp:ap:${code}`]).map(([code, p]) => ({ id: `pp:ap:${code}`, coordinates: { latitude: p.lat, longitude: p.lng }, title: code, icon: tagIcons[`pp:ap:${code}`].ref, anchor: { x: 0.5, y: 0.5 } })) as never}
          polylines={lines.map((l) => ({ ...l, color: dark ? '#D6E6FF' : 'rgba(11,59,92,0.75)', width: 5, geodesic: true }))}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false } as never}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#0B0F14' },
});
