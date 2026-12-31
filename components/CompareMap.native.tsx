import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { GoogleMapView } from './map/GoogleMap';
import { boundsOf } from '../lib/roadTrip';
import type { CompareMapProps } from './CompareMap.types';
import { plateBoxFor, useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { appleCameraForView, appleZoomFor, cameraForView, mx, my, shiftForCover } from './map/types';
import { useClearMapInset } from './map/useClearMapInset';
import { useMapSafeArea } from './map/useMapSafeArea';
import ApplePinMap from './map/ApplePinMap';
import { currentMapBottomInset, onMapInsetChange } from '../lib/widgetSync';

const NOTHING = { top: 0, right: 0, bottom: 0, left: 0 };
const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;

/**
 * The comparison map: each hotel on its brand logo plate, the airport, town centre, shops and sights round them, and a
 * line from every hotel to the place you tapped. Same camera handling as the directions map (DirectionsMap.native.tsx).
 */
export default function CompareMap({ hotels, places, lines, fit, isDark, coverTop = 0, coverBottom = 0, coverLeft = 0, coverRight = 0, onTap, still, tiny = false }: CompareMapProps) {
  const appleRef = useRef<AppleMaps.MapView | null>(null);
  const googleRef = useRef<GoogleMaps.MapView | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useClearMapInset(!coverBottom);
  const { ref: frameRef, onLayout: measureFrame, safe: measured, safeKey: measuredKey } = useMapSafeArea();
  // the card starts below the bottom of the screen, which read as "covered up": the camera was aimed to clear it and
  // went to Antarctica as the page scrolled (Oliver 24 Dec 2026). Nothing covers the card.
  // the room the page asked Apple to keep clear at the foot counts too: Apple centres above it, and counting it twice pushed
  // the hotels up under the tabs (28 Dec 2026)
  const [inset, setInset] = useState(currentMapBottomInset());
  useEffect(() => onMapInsetChange(() => setInset(currentMapBottomInset())), []);
  const extra = IOS && !still && coverBottom ? inset : 0;
  const safe = useMemo(() => (still ? NOTHING : measured && extra ? { ...measured, bottom: measured.bottom + extra } : measured), [still, measured, extra]);
  const safeKey = still ? '' : `${measuredKey}+${extra}`;

  const fitKey = `${hotels.map((h) => h.id).join(',')}|${fit.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';')}|${size.w}x${size.h}|${coverTop}|${coverBottom}|${coverLeft}|${coverRight}|${safeKey}|${places.map((p) => `${p.id}${p.dot ? 'd' : ''}`).join(',')}`;
  // Make a widget's small and medium pictures: drawn larger and shrunk (Apple's map cannot zoom out far enough in a tiny frame)
  const small = !!tiny && size.h > 0;
  // little map in sight (a phone's box of distances covers most of it): the smaller plates, or three of them stood on each other and
  // under the full-screen button (a shut Duo, 30 Dec 2026)
  const snug = !still && size.h > 0 && size.w < 600 && size.h - coverTop - coverBottom < 400;
  const { camera, lift, miles } = useMemo(() => {
    const b = boundsOf(fit);
    const padLat = Math.max(0.002, (b.maxLat - b.minLat) * 0.06);
    const padLng = Math.max(0.002, (b.maxLng - b.minLng) * 0.06);
    const box = { minLat: b.minLat - padLat, maxLat: b.maxLat + padLat, minLng: b.minLng - padLng, maxLng: b.maxLng + padLng };
    // plates stand above their point and are up to 200 pt wide: room for them at the top and sides
    // a small still picture has small plates: just their own height and half their width (Oliver, 28 Dec 2026: "it looks like
    // the map doesn't fit", Make a widget)
    const plate = small ? hotels.map((h) => plateBoxFor({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null })) : [];
    const side = small ? Math.min(size.w * 0.34, Math.max(0, ...plate.map((x) => x.w)) * 0.5 + 8) : Math.min(size.w * 0.3, Math.max(Math.min(100, size.w * 0.2), ...hotels.map((h) => (plateBoxFor({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null }).w * (snug ? 0.72 : 1)) / 2 + 10)));
    const aim = (up: number) => {
      const cover = small ? { top: 58 + up, right: side, bottom: 14, left: side } : { top: (snug ? 44 : 60) + up + coverTop, right: side + coverRight, bottom: 34 + coverBottom, left: coverLeft + side };
      let view = cameraForView(box, size.w, size.h, cover, 15);
      // the phones' maps stop zooming out here: a trip across countries stands on the picture's foot, its lowest hotel in sight
      if (small && size.w > 400 && view.zoom < 3) view = shiftForCover(b.minLat, (b.minLng + b.maxLng) / 2, 3, { top: size.h - 32, right: 0, bottom: 0, left: 0 });
      return { view, camera: small && IOS && view.zoom === 3 ? { ...view, zoom: appleZoomFor(3, size.w, size.h, view.coordinates.latitude) } : IOS ? appleCameraForView(box, size.w, size.h, cover, 15, safe) : view };
    };
    // two plates that would cover each other: the one further north stands higher (Oliver 24 Dec 2026, Bulgari's
    // score was behind The Ungasan's logo)
    const lifts = (zoom: number, mid = 0, midLng = 0) => {
      const world = 256 * 2 ** zoom;
      const k = snug || (still && !small) ? 0.72 : 1;
      const set: { x: number; y: number; w: number; up: number }[] = [];
      const out: Record<string, number> = {};
      // the place somebody picked: its name hangs under its point (not with every place on the map: clearing them all
      // took the plates far off their hotels and the map zoomed out)
      const spots = (places.filter((p) => !p.dot && !p.mid).length <= hotels.length ? places : []).filter((p) => !p.dot && !p.mid).map((p) => {
        const y = my(p.lat) * world;
        return { x: mx(p.lng) * world, w: p.name.length * 8.5 + 14, top: y, bottom: y + 32 };
      });
      // a small picture has room for a stalk of a third of its height at most: a plate that needs more is left to the bigger
      // sizes, the best scores staying (a five-stop trip threw every plate off the top)
      const most = small ? (hotels.length > 2 ? 0 : size.h * 0.4) : Infinity; // with more, a stalk would cross a score
      for (const h of [...hotels].sort((a, b) => (small && hotels.length > 3 ? (b.pct ?? 0) - (a.pct ?? 0) : a.lat - b.lat))) {
        const b1 = plateBoxFor({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null });
        const me = { x: mx(h.lng) * world, y: my(h.lat) * world, w: b1.w * k, up: b1.up * k };
        let l = 0;
        for (const o of [...set].sort((p, q) => q.y - p.y)) {
          const wide = Math.abs(o.x - me.x) < (o.w + me.w) / 2 + 8;
          // the plate's foot has to be above the other plate's top
          if (wide && me.y - l > o.y - o.up - 6 && me.y - l - me.up < o.y + 6) l = Math.ceil(me.y - (o.y - o.up - 6));
        }
        // a place right behind the plate ("Show on map" showed nothing, 27 Dec 2026): stand higher if that uncovers more
        const hides = (at: number) => spots.filter((s) => Math.abs(s.x - me.x) < (s.w + me.w) / 2 + 2 && me.y - at > s.top + 2 && me.y - at - me.up < s.bottom - 2).length;
        const clash = (at: number) => set.some((o) => Math.abs(o.x - me.x) < (o.w + me.w) / 2 + 8 && me.y - at > o.y - o.up - 6 && me.y - at - me.up < o.y + 6);
        let best = hides(l);
        const base = l;
        for (const at of spots.map((s) => Math.ceil(me.y - s.top + 4)).filter((c) => c > base && c <= base + 110).sort((a, b) => a - b)) {
          if (best && hides(at) < best && !clash(at)) {
            best = hides(at);
            l = at;
          }
        }
        if (l > most) continue;
        // it would be cut off at a side, the top or the foot of the picture
        if (small && Math.abs((mx(h.lng) - mx(midLng)) * world) > size.w / 2 - b1.w / 2) continue;
        if (small && size.h / 2 + (my(h.lat) - my(mid)) * world - l - b1.up < 1) continue;
        if (small && size.h / 2 + (my(h.lat) - my(mid)) * world > size.h - 2) continue;
        out[h.id] = l;
        set.push({ ...me, up: me.up + l });
      }
      return out;
    };
    const liftsAt = (a: ReturnType<typeof aim>) => lifts(a.view.zoom, a.view.coordinates.latitude, a.view.coordinates.longitude);
    const first = aim(0);
    const need = Math.max(0, ...Object.values(liftsAt(first)));
    let at = need > 0 ? aim(need) : first;
    // the small picture: whichever of these shows the most hotels
    if (small) for (const a of [first, aim(12), aim(24), aim(36)]) if (Object.keys(liftsAt(a)).length > Object.keys(liftsAt(at)).length) at = a;
    const lift = liftsAt(at);
    // each hotel's miles: on its line where nothing covers them, else just beside it (on a short phone a plate stood on them)
    const world = 256 * 2 ** at.view.zoom;
    const wide = (s: string) => s.length * (IOS ? 9.5 : 8) + 18;
    const tall = IOS ? 32 : 26;
    const miles: Record<string, { lat: number; lng: number }> = {};
    // a raised plate stands on a stalk, which ran straight through the place's name ("Chaw|eng", Oliver's Duo, 28 Dec 2026): the
    // name moves just beside it, to the side where it fits. No name runs off the screen ("Central Festival Shoppin", 30 Dec 2026)
    const mid = mx(at.view.coordinates.longitude) * world, edge = size.w / 2 - 8;
    for (const p of places) {
      if (p.mid || p.dot || !p.name) continue;
      const w = wide(p.name), x = mx(p.lng) * world, y = my(p.lat) * world;
      const fits = (c: number) => c - w / 2 >= mid - edge + coverLeft && c + w / 2 <= mid + edge - coverRight;
      const inside = (c: number) => Math.max(mid - edge + coverLeft + w / 2, Math.min(mid + edge - coverRight - w / 2, c));
      const stalk = hotels.find((h) => { const hx = mx(h.lng) * world, hy = my(h.lat) * world; return (lift[h.id] ?? 0) > 0 && Math.abs(hx - x) < w / 2 + 4 && hy > y && hy - (lift[h.id] ?? 0) < y + tall; });
      let nx = x;
      if (stalk) {
        const hx = mx(stalk.lng) * world, sides = [hx - w / 2 - 5, hx + w / 2 + 5];
        if (x > hx) sides.reverse();
        nx = sides.find(fits) ?? sides[0];
      }
      if (!small) nx = inside(nx);
      if (Math.abs(nx - x) > 0.5) miles[p.id] = { lat: p.lat, lng: (nx / world) * 360 - 180 };
    }
    const nameX = (p: { id: string; lng: number }) => mx(miles[p.id]?.lng ?? p.lng) * world;
    const taken = [
      ...hotels.map((h) => { const b1 = plateBoxFor({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null }); const foot = my(h.lat) * world - (lift[h.id] ?? 0); const k = snug ? 0.72 : 1; return { x: mx(h.lng) * world, w: b1.w * k, top: foot - b1.up * k, bottom: foot }; }),
      // the stalk under a raised plate ran through the miles
      ...hotels.filter((h) => (lift[h.id] ?? 0) > 0).map((h) => { const y = my(h.lat) * world; return { x: mx(h.lng) * world, w: 6, top: y - (lift[h.id] ?? 0), bottom: y }; }),
      ...places.filter((p) => !p.mid).map((p) => { const y = my(p.lat) * world; return p.dot ? { x: mx(p.lng) * world, w: 38, top: y - 19, bottom: y + 19 } : { x: nameX(p), w: wide(p.name), top: y, bottom: y + tall }; }),
    ];
    for (const p of places) {
      if (!p.mid) continue;
      const a = { x: mx(p.mid.from.lng) * world, y: my(p.mid.from.lat) * world }, b2 = { x: mx(p.mid.to.lng) * world, y: my(p.mid.to.lat) * world };
      const w = wide(p.name);
      let best = { hit: Infinity, x: 0, y: 0 };
      for (const dx of [0, w / 2 + 8, -w / 2 - 8, w + 8, -w - 8]) for (const f of [0.5, 0.6, 0.4, 0.7, 0.3, 0.8, 0.2]) {
        const x = a.x + (b2.x - a.x) * f + dx, y = a.y + (b2.y - a.y) * f;
        const hit = taken.reduce((n, o) => n + Math.max(0, (o.w + w) / 2 + 3 - Math.abs(o.x - x)) * Math.max(0, Math.min(o.bottom, y + tall / 2) - Math.max(o.top, y - tall / 2) + 3), 0);
        if (hit < best.hit - 0.5) best = { hit, x, y };
      }
      taken.push({ x: best.x, w, top: best.y - tall / 2, bottom: best.y + tall / 2 });
      miles[p.id] = { lng: (best.x / world) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * best.y) / world))) * 180) / Math.PI };
    }
    return { camera: at.camera, lift, miles };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  const plates = useMemo<LogoPinItem[]>(
    () => [
      ...hotels.filter((h) => lift[h.id] != null).map((h) => ({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null, showName: !h.brand, compact: snug || (still && !small), lift: lift[h.id] || undefined })),
      // one picture per kind of place: two sights share the camera
      ...places.flatMap((p, i): LogoPinItem[] => (p.dot && places.findIndex((q) => q.dot && q.icon === p.icon) < i ? [] : p.dot ? [{ id: `dot:${p.icon}`, name: '', dot: { icon: p.icon ?? 'location', bg: p.bg, ink: p.ink } }] : IOS ? [] : [{ id: `pill:${p.id}:${p.name}`, name: '', pill: { text: p.name, bg: p.bg, ink: p.ink } }])),
    ],
    [hotels, places, still, small, snug, lift],
  );
  const { icons, factory } = useLogoPinIcons(plates, true);

  const ready = size.w > 0 && size.h > 0 && (!IOS || safe != null);
  const initialCamera = useRef(camera);
  const made = useRef(false);
  if (!made.current) initialCamera.current = camera;
  if (ready) made.current = true;

  useEffect(() => {
    if (!ready || still) return undefined;
    const move = () => {
      // aimed at the middle of the part Apple's map really uses (safe), so nothing is left to correct
      if (IOS) Promise.resolve(appleRef.current?.setCameraPosition(camera)).catch(() => {}); else Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 600 })).catch(() => {});
    };
    const a = setTimeout(move, 60);
    const b = setTimeout(move, 450);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, ready, still]);

  // the page's own colour lies over the map until it is drawn, then fades: it opened black, with the hotels' labels in a corner (31 Dec 2026)
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (!ready || drawn) return undefined;
    const id = setTimeout(() => setDrawn(true), IOS ? 1000 : 2200);
    return () => clearTimeout(id);
  }, [ready, drawn]);

  const at = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });
  const polylines = lines.map((l) => ({ id: l.id, coordinates: l.path.map(at), color: l.color, width: IOS ? 2 : 10 }));

  return (
    <View
      ref={frameRef}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
      pointerEvents={still ? 'none' : 'auto'}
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
          {...(onTap ? { onMapClick: onTap } : null)}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          colorScheme={(isDark ? 'DARK' : 'LIGHT') as never}
          markers={[]}
          annotations={[
            ...places.flatMap((p): NonNullable<React.ComponentProps<typeof AppleMaps.View>['annotations']> => {
              if (!p.dot) return [{ id: p.id, coordinates: at(miles[p.id] ?? p), text: p.name, backgroundColor: p.bg, textColor: p.ink, anchor: { x: 0.5, y: p.mid ? 0.5 : 0 } }];
              const icon = icons[`dot:${p.icon}`];
              return icon ? [{ id: `${p.id}:dot`, coordinates: at(p), text: '', icon: icon.ref, anchor: icon.anchor }] : [];
            }),
            ...hotels.filter((h) => lift[h.id] != null).map((h) => {
              const icon = icons[h.id];
              return icon
                ? { id: h.id, coordinates: at(h), text: '', icon: icon.ref, anchor: icon.anchor }
                : { id: h.id, coordinates: at(h), text: h.name, backgroundColor: h.color, textColor: '#FFFFFF', anchor: { x: 0.5, y: 1 } };
            }),
          ]}
          polylines={polylines}
          properties={{ mapType: 'HYBRID' as never, elevation: (small ? 'FLAT' : 'REALISTIC') as never, emphasis: 'MUTED' as never, pointsOfInterest: { excluding: ['HOTEL'] } as never }}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
        />
      ) : (
        <GoogleMapView
          ref={googleRef}
          {...(onTap ? { onMapClick: onTap } : null)}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          markers={[
            ...places.flatMap((p) => {
              const icon = icons[p.dot ? `dot:${p.icon}` : `pill:${p.id}:${p.name}`];
              return icon ? [{ id: p.id, coordinates: at(miles[p.id] ?? p), title: p.name, icon: icon.ref, anchor: p.dot ? icon.anchor : { x: 0.5, y: p.mid ? 0.5 : 0 }, zIndex: p.mid ? 35 : !p.dot && places.length <= hotels.length ? 40 : 10 }] : [];
            }),
            ...hotels.flatMap((h) => {
              const icon = icons[h.id];
              return icon ? [{ id: h.id, coordinates: at(h), title: h.name, icon: icon.ref, anchor: icon.anchor, zIndex: 30 }] : [];
            }),
          ]}
          polylines={polylines}
          properties={{ mapType: 'HYBRID' as never }}
          onMapLoaded={() => setDrawn(true)}
          uiSettings={{ compassEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, myLocationButtonEnabled: false }}
        />
      )}
      {drawn || still ? null : <Animated.View pointerEvents="none" exiting={FadeOut.duration(420)} style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? '#141312' : '#F7F0E3' }]} />}
    </View>
  );
}
