import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GoogleMapView } from './map/GoogleMap';
import { t } from '../lib/i18n';
import { boundsOf, type LatLng } from '../lib/roadTrip';
import { appleCameraForView, cameraForView, mx, my } from './map/types';
import { useMapSafeArea } from './map/useMapSafeArea';
import { useAppleCameraFix } from './map/useAppleCameraFix';
import { useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { useClearMapInset } from './map/useClearMapInset';
import type { DirectionsMapProps } from './DirectionsMap.types';
import ApplePinMap from './map/ApplePinMap';

export type { DirectionsMapProps } from './DirectionsMap.types';

const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;
const CORAL = '#E8501A';
const WALK = '#0B7A7A';
const YOU = '#0A84FF';

/**
 * The directions sheet's map: the route in coral (teal for a walk), a blue You pin where the phone is, and the
 * hotel's own brand logo plate at the end (the same plates as the trip maps). iPhone: Apple Maps; Android: Google
 * Maps, with the You pill drawn as a picture there (Google Maps has no text markers).
 */
export default function DirectionsMap({ from, to, line, destId, destBrand, destName, destPct, walking, isDark, coverTop = 0, follow = null }: DirectionsMapProps) {
  const appleRef = useRef<AppleMaps.MapView | null>(null);
  const googleRef = useRef<GoogleMaps.MapView | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // this map has nothing over its bottom edge: drop the inset a trip page or Explore may have left for its sheet
  useClearMapInset();
  // Apple's map fits inside its safe area (the Duo's clock column overlaps this sheet's map on the right)
  const { ref: frameRef, onLayout: measureFrame, safe, safeKey } = useMapSafeArea();

  const plates = useMemo<LogoPinItem[]>(
    () => [
      { id: destId, brand: destBrand ?? null, name: destName, pct: destPct ?? null, showName: !destBrand },
      ...(IOS ? [] : [{ id: 'pill:you', name: '', pill: { text: t('You'), bg: YOU } }]),
    ],
    [destId, destBrand, destName, destPct],
  );
  const { icons, factory } = useLogoPinIcons(plates, true);
  const destIcon = icons[destId];
  const youIcon = icons['pill:you'];

  const fitKey = `${follow ? `f${follow.lat.toFixed(5)},${follow.lng.toFixed(5)}` : ''}|${line.length}|${line[0]?.lat}|${line[line.length - 1]?.lng}|${from?.lat}|${to.lat}|${size.w}x${size.h}|${coverTop}|${safeKey}`;
  const camera = useMemo(() => {
    // live directions: a few streets round where you are, centred on you
    // (straight onto you: the measured Apple offset is for the route view's size and zoom, and threw this ~1 km north)
    if (follow) return { coordinates: { latitude: follow.lat, longitude: follow.lng }, zoom: IOS ? 16.2 : 16.5 };
    const pts: LatLng[] = line.length ? [...line, to] : ([from, to].filter(Boolean) as LatLng[]);
    const b = boundsOf(pts);
    // a little room round the route, and never closer than a few streets
    const padLat = Math.max(0.0015, (b.maxLat - b.minLat) * 0.08);
    const padLng = Math.max(0.0015, (b.maxLng - b.minLng) * 0.08);
    const box = { minLat: b.minLat - padLat, maxLat: b.maxLat + padLat, minLng: b.minLng - padLng, maxLng: b.maxLng + padLng };
    // the logo plate sits above its point and is about 200 pt wide, so leave room at the top and on both sides for it
    // (Oliver 11 Dec: London's plate ran off the left edge under the close button)
    const cover = { top: 64 + coverTop, right: 100, bottom: 30, left: 100 };
    const fitted = cameraForView(box, size.w, size.h, cover, 16);
    // a short walk (140 yd to Taksin Bridge) zoomed in so far that the blue You pill sat on the hotel's plate (QA 12
    // Dec): zoom out until the two are at least a plate's width apart on screen
    let backOff = 0;
    if (from) {
      const world = 256 * Math.pow(2, fitted.zoom);
      const gap = Math.hypot((mx(to.lng) - mx(from.lng)) * world, (my(to.lat) - my(from.lat)) * world);
      const need = 140;
      if (gap > 0.5 && gap < need) backOff = Math.min(4, Math.log2(need / gap));
    }
    const view = { ...fitted, zoom: fitted.zoom - backOff };
    if (!IOS) return view;
    // Apple Maps reads zoom differently from Google's tiles and fits inside its safe area: its zoom from that, and the
    // centre measured from the view (useAppleCameraFix then moves it to where MapKit really puts the middle)
    return { ...view, zoom: appleCameraForView(box, size.w, size.h, cover, 16, safe).zoom - backOff };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  // the native map is only made once we know its real size, so its first camera already fits the route
  const ready = size.w > 0 && size.h > 0 && (!IOS || safe != null);
  const fix = useAppleCameraFix(size.w);
  const initialCamera = useRef(camera);
  const made = useRef(false);
  if (!made.current) initialCamera.current = camera;
  if (ready) made.current = true;

  useEffect(() => {
    if (!ready) return;
    const move = () => {
      if (IOS && follow) {
        Promise.resolve(appleRef.current?.setCameraPosition(camera)).catch(() => {});
      } else if (IOS) {
        const cam = fix.adjust(camera);
        fix.markSent(cam);
        Promise.resolve(appleRef.current?.setCameraPosition(cam)).catch(() => {});
      }
      else Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 600 })).catch(() => {});
    };
    // once straight away and once more after the map has settled (a call made while MapKit is still loading is dropped)
    const a = setTimeout(move, 60);
    const b = setTimeout(move, 450);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [camera, ready, fix.version]);

  const coords = useMemo(() => line.map((p) => ({ latitude: p.lat, longitude: p.lng })), [line]);
  const color = walking ? WALK : CORAL;

  return (
    <View
      ref={frameRef}
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        measureFrame();
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
      }}
    >
      {factory}
      {!ready ? null : IOS ? (
        <ApplePinMap
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          onCameraMove={fix.onCameraMove as never}
          colorScheme={(isDark ? 'DARK' : 'LIGHT') as never}
          markers={[]}
          annotations={[
            ...(from
              ? [{ id: 'you', coordinates: { latitude: from.lat, longitude: from.lng }, text: t('You'), backgroundColor: YOU, textColor: '#FFFFFF', anchor: { x: 0.5, y: 0.5 } }]
              : []),
            destIcon
              ? { id: 'dest', coordinates: { latitude: to.lat, longitude: to.lng }, text: '', icon: destIcon.ref, anchor: destIcon.anchor }
              : { id: 'dest', coordinates: { latitude: to.lat, longitude: to.lng }, text: destName, backgroundColor: CORAL, textColor: '#FFFFFF', anchor: { x: 0.5, y: 1 } },
          ]}
          polylines={coords.length >= 2 ? [{ id: 'route', coordinates: coords, color, width: 6 }] : []}
          properties={{
            mapType: 'HYBRID' as never,
            elevation: 'REALISTIC' as never,
            emphasis: 'MUTED' as never,
            pointsOfInterest: { excluding: ['HOTEL'] } as never,
          }}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
        />
      ) : (
        <GoogleMapView
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          markers={[
            ...(from && youIcon
              ? [{ id: 'you', coordinates: { latitude: from.lat, longitude: from.lng }, title: t('You'), icon: youIcon.ref, anchor: { x: 0.5, y: 0.5 }, zIndex: 20 }]
              : []),
            ...(destIcon
              ? [{ id: 'dest', coordinates: { latitude: to.lat, longitude: to.lng }, title: destName, icon: destIcon.ref, anchor: destIcon.anchor, zIndex: 30 }]
              : []),
          ]}
          polylines={coords.length >= 2 ? [{ id: 'route', coordinates: coords, color, width: 11 }] : []}
          properties={{ mapType: 'HYBRID' as never }}
          uiSettings={{ compassEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, myLocationButtonEnabled: false }}
        />
      )}
    </View>
  );
}
