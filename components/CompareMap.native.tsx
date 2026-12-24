import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { boundsOf } from '../lib/roadTrip';
import type { CompareMapProps } from './CompareMap.types';
import { useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { appleCameraForView, cameraForView } from './map/types';
import { useAppleCameraFix } from './map/useAppleCameraFix';
import { useClearMapInset } from './map/useClearMapInset';
import { useMapSafeArea } from './map/useMapSafeArea';

const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;

/**
 * The comparison map: each hotel on its brand logo plate, the airport, town centre, shops and sights round them, and a
 * line from every hotel to the place you tapped. Same camera handling as the directions map (DirectionsMap.native.tsx).
 */
export default function CompareMap({ hotels, places, lines, fit, isDark, coverTop = 0, preview = false }: CompareMapProps) {
  const appleRef = useRef<AppleMaps.MapView | null>(null);
  const googleRef = useRef<GoogleMaps.MapView | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useClearMapInset(!preview);
  const { ref: frameRef, onLayout: measureFrame, safe, safeKey } = useMapSafeArea();

  const plates = useMemo<LogoPinItem[]>(
    () => [
      ...hotels.map((h) => ({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null, showName: !h.brand, compact: preview })),
      ...(IOS ? [] : places.map((p) => ({ id: `pill:${p.id}:${p.name}`, name: '', pill: { text: p.name, bg: p.bg } }))),
    ],
    [hotels, places, preview],
  );
  const { icons, factory } = useLogoPinIcons(plates, true);

  const fitKey = `${fit.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';')}|${size.w}x${size.h}|${coverTop}|${safeKey}`;
  const camera = useMemo(() => {
    const b = boundsOf(fit);
    const padLat = Math.max(0.002, (b.maxLat - b.minLat) * 0.06);
    const padLng = Math.max(0.002, (b.maxLng - b.minLng) * 0.06);
    const box = { minLat: b.minLat - padLat, maxLat: b.maxLat + padLat, minLng: b.minLng - padLng, maxLng: b.maxLng + padLng };
    // plates stand above their point and are up to 200 pt wide: room for them at the top and sides
    const side = Math.min(100, size.w * 0.2);
    const cover = { top: 60 + coverTop, right: side, bottom: preview ? 36 : 34, left: side };
    const view = cameraForView(box, size.w, size.h, cover, 15);
    return IOS ? { ...view, zoom: appleCameraForView(box, size.w, size.h, cover, 15, safe).zoom } : view;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  const ready = size.w > 0 && size.h > 0 && (!IOS || safe != null);
  const fix = useAppleCameraFix(size.w);
  const initialCamera = useRef(camera);
  const made = useRef(false);
  if (!made.current) initialCamera.current = camera;
  if (ready) made.current = true;

  useEffect(() => {
    if (!ready) return undefined;
    const move = () => {
      if (IOS) {
        const cam = fix.adjust(camera);
        fix.markSent(cam);
        Promise.resolve(appleRef.current?.setCameraPosition(cam)).catch(() => {});
      } else Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 600 })).catch(() => {});
    };
    const a = setTimeout(move, 60);
    const b = setTimeout(move, 450);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, ready, fix.version]);

  // Apple's map never shows any label if its very first draw already has picture pins (the second time a map is opened
  // they are ready at once), so they go on a moment after the map does
  const [pinsOn, setPinsOn] = useState(!IOS);
  useEffect(() => {
    if (!ready || pinsOn) return undefined;
    const id = setTimeout(() => setPinsOn(true), 350);
    return () => clearTimeout(id);
  }, [ready, pinsOn]);

  const at = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });
  const polylines = lines.map((l) => ({ id: l.id, coordinates: l.path.map(at), color: l.color, width: IOS ? 5 : 10 }));

  return (
    <View
      ref={frameRef}
      style={StyleSheet.absoluteFill}
      pointerEvents={preview ? 'none' : 'auto'}
      onLayout={(e) => {
        measureFrame();
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
      }}
    >
      {factory}
      {!ready ? null : IOS ? (
        <AppleMaps.View
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          onCameraMove={fix.onCameraMove as never}
          colorScheme={(isDark ? 'DARK' : 'LIGHT') as never}
          markers={[]}
          annotations={!pinsOn ? [] : [
            ...places.map((p) => ({ id: p.id, coordinates: at(p), text: p.name, backgroundColor: p.bg, textColor: '#FFFFFF', anchor: { x: 0.5, y: 0 } })),
            ...hotels.map((h) => {
              const icon = icons[h.id];
              return icon
                ? { id: h.id, coordinates: at(h), text: '', icon: icon.ref, anchor: icon.anchor }
                : { id: h.id, coordinates: at(h), text: h.name, backgroundColor: h.color, textColor: '#FFFFFF', anchor: { x: 0.5, y: 1 } };
            }),
          ]}
          polylines={polylines}
          properties={{ mapType: 'HYBRID' as never, elevation: 'REALISTIC' as never, emphasis: 'MUTED' as never, pointsOfInterest: { excluding: ['HOTEL'] } as never }}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
        />
      ) : (
        <GoogleMaps.View
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          markers={[
            ...places.flatMap((p) => {
              const icon = icons[`pill:${p.id}:${p.name}`];
              return icon ? [{ id: p.id, coordinates: at(p), title: p.name, icon: icon.ref, anchor: { x: 0.5, y: 0 }, zIndex: 10 }] : [];
            }),
            ...hotels.flatMap((h) => {
              const icon = icons[h.id];
              return icon ? [{ id: h.id, coordinates: at(h), title: h.name, icon: icon.ref, anchor: icon.anchor, zIndex: 30 }] : [];
            }),
          ]}
          polylines={polylines}
          properties={{ mapType: 'HYBRID' as never }}
          uiSettings={{ compassEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, myLocationButtonEnabled: false }}
        />
      )}
    </View>
  );
}
