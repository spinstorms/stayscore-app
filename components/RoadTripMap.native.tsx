import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { boundsOf, haversineKm, type LatLng } from '../lib/roadTrip';
import { appleZoomFor, cameraForView } from './map/types';
import { LOGO_PINS_FULL_SIZE, useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import type { RoadTripMapProps } from './RoadTripMap.types';

export type { RoadTripMapProps } from './RoadTripMap.types';

const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;

const CORAL = '#E8501A';
const START = '#0B7A7A';
const STOP = '#334155';

type Pin = { id: string; at: LatLng; text: string; bg: string; z: number };

/**
 * The road trip on a real map: the driving line in coral, Start and Finish, any stops on the way, numbered night
 * pins, and the chosen day's hotels as their own logo plates. iPhone: Apple Maps; Android: Google Maps (pills drawn
 * as pictures there, because Google Maps has no text markers and would show its default red pin).
 */
export default function RoadTripMap({ line, start, finish, stops, nights, focus, hotels, isDark, coverBottom = 0, onPressNight, onPressHotel }: RoadTripMapProps) {
  const appleRef = useRef<AppleMaps.MapView | null>(null);
  const googleRef = useRef<GoogleMaps.MapView | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const allPins = useMemo<Pin[]>(() => {
    const out: Pin[] = [];
    if (start) out.push({ id: 'start', at: start, text: t('Start'), bg: START, z: 10 });
    stops.forEach((s, i) => out.push({ id: `stop:${i}`, at: s, text: stops.length > 1 ? `${t('Stop')} ${i + 1}` : t('Stop'), bg: STOP, z: 11 }));
    nights.forEach((n) => out.push({ id: `night:${n.n}`, at: n.at, text: n.label, bg: CORAL, z: 20 + n.n }));
    if (finish) out.push({ id: 'finish', at: finish, text: t('Finish'), bg: START, z: 12 });
    return out;
  }, [start, finish, stops, nights]);

  // A night (or the finish) with its hotel's plate right beside it showed the pill half over the plate (QA 12 Dec
  // 2026: "Night 1" under Grantley Hall, "Finish" under Fingal). One marker instead: the plate carries the label as
  // its badge and the pill goes. Only where plates are drawn full size (the 50 pt squares have no badge).
  const badgeFor = useMemo(() => {
    const out = new Map<string, string>(); // hotel id -> label
    const gone = new Set<string>(); // pin ids now shown on a plate
    if (!LOGO_PINS_FULL_SIZE) return { out, gone };
    for (const p of allPins) {
      if (!(p.id.startsWith('night:') || p.id === 'finish')) continue;
      const h = hotels.find((x) => !out.has(x.id) && haversineKm(x, p.at) <= 40);
      if (!h) continue;
      out.set(h.id, p.text);
      gone.add(p.id);
    }
    return { out, gone };
  }, [allPins, hotels]);
  const pins = useMemo(() => allPins.filter((p) => !badgeFor.gone.has(p.id)), [allPins, badgeFor]);

  // hotel logo plates for the chosen night, Android pills for every pin
  const logoItems = useMemo<LogoPinItem[]>(
    () => hotels.map((h) => ({ id: h.id, brand: h.brand, name: h.name, pct: h.pct, num: badgeFor.out.get(h.id) ?? null })),
    [hotels, badgeFor],
  );
  const { icons: logoIcons, factory: logoFactory } = useLogoPinIcons(logoItems, true);
  const pillItems = useMemo<LogoPinItem[]>(() => (IOS ? [] : pins.map((p) => ({ id: `pill:${p.id}`, name: '', pill: { text: p.text, bg: p.bg } }))), [pins]);
  const { icons: pillIcons, factory: pillFactory } = useLogoPinIcons(pillItems, !IOS);

  // fit the whole route, or fly to the chosen night
  const fitKey = `${line.length}|${line[0]?.lat}|${line[line.length - 1]?.lat}|${size.w}x${size.h}|${coverBottom}`;
  const camera = useMemo(() => {
    const pts = line.length ? line : ([start, finish].filter(Boolean) as LatLng[]);
    if (!pts.length) return { coordinates: { latitude: 48, longitude: 5 }, zoom: 3.5 };
    const b = boundsOf(pts);
    const pad = 0.04;
    const cam = cameraForView(
      { minLat: b.minLat - pad, maxLat: b.maxLat + pad, minLng: b.minLng - pad, maxLng: b.maxLng + pad },
      size.w,
      size.h,
      { top: 30, right: 20, bottom: 30 + coverBottom, left: 20 },
      12,
    );
    // Apple Maps reads zoom differently from Google's tiles (see appleZoomFor)
    return IOS ? { ...cam, zoom: appleZoomFor(cam.zoom, size.w, size.h, cam.coordinates.latitude) } : cam;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  // the chosen night, or the whole route
  const target = useMemo(() => {
    if (!focus) return camera;
    const z = 9.3;
    return { coordinates: { latitude: focus.lat, longitude: focus.lng }, zoom: IOS ? appleZoomFor(z, size.w, size.h, focus.lat) : z };
  }, [camera, focus, size.w, size.h]);
  // The map is only made once its size is known, and its camera prop follows the route: it opened on the whole of
  // Europe with London to Edinburgh squeezed against the top edge and the pills on top of each other (QA 12 Dec 2026,
  // iPhone 17 Pro Max), because the first camera was the empty-route default and the later moves were dropped
  const ready = size.w > 0 && size.h > 0;

  useEffect(() => {
    if (!ready) return;
    const move = () => {
      if (IOS) Promise.resolve(appleRef.current?.setCameraPosition(target)).catch(() => {});
      else Promise.resolve(googleRef.current?.setCameraPosition({ ...target, duration: 650 })).catch(() => {});
    };
    // once straight away and once more after the map has settled (a call made while MapKit is still loading is dropped)
    const a = setTimeout(move, 60);
    const b = setTimeout(move, 450);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [target, ready]);

  const coords = useMemo(() => line.map((p) => ({ latitude: p.lat, longitude: p.lng })), [line]);
  const pick = (rawId?: string) => {
    if (!rawId) return;
    if (rawId.startsWith('night:')) {
      lightImpact();
      onPressNight?.(Number(rawId.slice(6)));
      return;
    }
    const hid = rawId.replace(/^logo:/, '');
    if (hotels.some((h) => h.id === hid)) {
      lightImpact();
      onPressHotel?.(hid);
    }
  };

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
      }}
    >
      {logoFactory}
      {pillFactory}
      {!ready ? null : IOS ? (
        <AppleMaps.View
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={target}
          colorScheme={(isDark ? 'DARK' : 'LIGHT') as never}
          markers={[]}
          annotations={[
            ...pins.map((p) => ({
              id: p.id,
              coordinates: { latitude: p.at.lat, longitude: p.at.lng },
              text: p.text,
              backgroundColor: p.bg,
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
            ...hotels
              .filter((h) => logoIcons[h.id])
              .map((h) => ({
                id: `logo:${h.id}`,
                coordinates: { latitude: h.lat, longitude: h.lng },
                text: '',
                icon: logoIcons[h.id].ref,
                anchor: logoIcons[h.id].anchor,
              })),
          ]}
          polylines={coords.length >= 2 ? [{ id: 'road', coordinates: coords, color: CORAL, width: 4.5 }] : []}
          onAnnotationClick={(a) => pick(typeof a.id === 'string' ? a.id : undefined)}
          properties={{
            mapType: 'STANDARD' as never,
            elevation: 'REALISTIC' as never,
            emphasis: 'MUTED' as never,
            pointsOfInterest: { excluding: ['HOTEL'] } as never,
          }}
          uiSettings={{ compassEnabled: true, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
        />
      ) : (
        <GoogleMaps.View
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={target}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          markers={[
            ...pins
              .filter((p) => pillIcons[`pill:${p.id}`])
              .map((p) => ({
                id: p.id,
                coordinates: { latitude: p.at.lat, longitude: p.at.lng },
                title: p.text,
                icon: pillIcons[`pill:${p.id}`].ref,
                anchor: { x: 0.5, y: 0.5 },
                zIndex: p.z,
              })),
            ...hotels
              .filter((h) => logoIcons[h.id])
              .map((h, i) => ({
                id: `logo:${h.id}`,
                coordinates: { latitude: h.lat, longitude: h.lng },
                title: h.name,
                snippet: h.pct != null ? `${h.pct}% StayOdds` : undefined,
                icon: logoIcons[h.id].ref,
                anchor: logoIcons[h.id].anchor,
                zIndex: 40 + i,
              })),
          ]}
          polylines={coords.length >= 2 ? [{ id: 'road', coordinates: coords, color: CORAL, width: 8 }] : []}
          onMarkerClick={(m) => pick(typeof m.id === 'string' ? m.id : undefined)}
          properties={{ mapType: 'NORMAL' as never }}
          uiSettings={{ compassEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false }}
        />
      )}
    </View>
  );
}
