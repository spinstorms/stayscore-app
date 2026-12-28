import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { boundsOf } from '../lib/roadTrip';
import type { CompareMapProps } from './CompareMap.types';
import { plateBoxFor, useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import { appleCameraForView, cameraForView, mx, my } from './map/types';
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
export default function CompareMap({ hotels, places, lines, fit, isDark, coverTop = 0, coverBottom = 0, coverLeft = 0, onTap, still = false }: CompareMapProps) {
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

  const fitKey = `${hotels.map((h) => h.id).join(',')}|${fit.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';')}|${size.w}x${size.h}|${coverTop}|${coverBottom}|${coverLeft}|${safeKey}|${places.map((p) => `${p.id}${p.dot ? 'd' : ''}`).join(',')}`;
  const { camera, lift, miles } = useMemo(() => {
    const b = boundsOf(fit);
    const padLat = Math.max(0.002, (b.maxLat - b.minLat) * 0.06);
    const padLng = Math.max(0.002, (b.maxLng - b.minLng) * 0.06);
    const box = { minLat: b.minLat - padLat, maxLat: b.maxLat + padLat, minLng: b.minLng - padLng, maxLng: b.maxLng + padLng };
    // plates stand above their point and are up to 200 pt wide: room for them at the top and sides
    const side = Math.min(100, size.w * 0.2);
    const aim = (up: number) => {
      const cover = { top: 60 + up + coverTop, right: side, bottom: 34 + coverBottom, left: coverLeft + side };
      const view = cameraForView(box, size.w, size.h, cover, 15);
      return { view, camera: IOS ? appleCameraForView(box, size.w, size.h, cover, 15, safe) : view };
    };
    // two plates that would cover each other: the one further north stands higher (Oliver 24 Dec 2026, Bulgari's
    // score was behind The Ungasan's logo)
    const lifts = (zoom: number) => {
      const world = 256 * 2 ** zoom;
      const k = still ? 0.72 : 1;
      const set: { x: number; y: number; w: number; up: number }[] = [];
      const out: Record<string, number> = {};
      // the place somebody picked: its name hangs under its point (not with every place on the map: clearing them all
      // took the plates far off their hotels and the map zoomed out)
      const spots = (places.filter((p) => !p.dot && !p.mid).length <= hotels.length ? places : []).filter((p) => !p.dot && !p.mid).map((p) => {
        const y = my(p.lat) * world;
        return { x: mx(p.lng) * world, w: p.name.length * 8.5 + 14, top: y, bottom: y + 32 };
      });
      for (const h of [...hotels].sort((a, b) => a.lat - b.lat)) {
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
        out[h.id] = l;
        set.push({ ...me, up: me.up + l });
      }
      return out;
    };
    const first = aim(0);
    const need = Math.max(0, ...Object.values(lifts(first.view.zoom)));
    const at = need > 0 ? aim(need) : first;
    const lift = lifts(at.view.zoom);
    // each hotel's miles: on its line where nothing covers them, else just beside it (on a short phone a plate stood on them)
    const world = 256 * 2 ** at.view.zoom;
    const wide = (s: string) => s.length * (IOS ? 9.5 : 8) + 18;
    const tall = IOS ? 32 : 26;
    const taken = [
      ...hotels.map((h) => { const b1 = plateBoxFor({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null }); const foot = my(h.lat) * world - (lift[h.id] ?? 0); return { x: mx(h.lng) * world, w: b1.w, top: foot - b1.up, bottom: foot }; }),
      ...places.filter((p) => !p.mid).map((p) => { const y = my(p.lat) * world; return p.dot ? { x: mx(p.lng) * world, w: 38, top: y - 19, bottom: y + 19 } : { x: mx(p.lng) * world, w: wide(p.name), top: y, bottom: y + tall }; }),
    ];
    const miles: Record<string, { lat: number; lng: number }> = {};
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
      ...hotels.map((h) => ({ id: h.id, brand: h.brand ?? null, name: h.name, pct: h.pct ?? null, showName: !h.brand, compact: still, lift: lift[h.id] || undefined })),
      // one picture per kind of place: two sights share the camera
      ...places.flatMap((p, i): LogoPinItem[] => (p.dot && places.findIndex((q) => q.dot && q.icon === p.icon) < i ? [] : p.dot ? [{ id: `dot:${p.icon}`, name: '', dot: { icon: p.icon ?? 'location', bg: p.bg, ink: p.ink } }] : IOS ? [] : [{ id: `pill:${p.id}:${p.name}`, name: '', pill: { text: p.name, bg: p.bg, ink: p.ink } }])),
    ],
    [hotels, places, still, lift],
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
          uiSettings={{ compassEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, myLocationButtonEnabled: false }}
        />
      )}
    </View>
  );
}
