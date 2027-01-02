import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { nameSpan, roomFor } from '../../lib/airportPins';
import { airportCountry } from '../../lib/airports';
import { facing } from '../../lib/globeFace';
import { selectionTick } from '../../lib/haptics';
import { useLogoPinIcons } from '../LogoPinIcons';
import ApplePinMap from '../map/ApplePinMap';
import { GoogleMapView } from '../map/GoogleMap';
import type { WorldAirportsMapProps } from './WorldAirportsMap';

const IOS = Platform.OS === 'ios';
const NAVY = '#0B3B5C', ORANGE = '#E8501A';

/**
 * The world's airports on a live satellite globe (Oliver, 2 Jan 2027: "the map showing the biggest international airports on it").
 * Every airport is a dot; as many as there is room for have the same white plate as our hotels (flag, code, and how many people use it), the busiest first, and more as you come closer.
 */
export default function WorldAirportsAtlas({ pins, picked, onPick, still, covered = 0, tell, ways, hubs }: WorldAirportsMapProps) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  // the whole globe, Europe and Asia on its face, where most of them are
  const wide = box.w > box.h;
  const [first] = useState(() => pins.find((p) => p.code === (picked ?? hubs?.[0])));
  const [face0] = useState(() => facing(first, pins));
  // with a card over its foot Apple still draws the globe in the middle of the whole box, and bigger: so far enough away to stand clear of the card
  const far = IOS && !still && box.h && covered ? Math.log2(box.h / Math.max(120, box.h - covered)) + 0.3 : 0;
  const start = useMemo(() => ({
    coordinates: face0,
    zoom: IOS ? Math.log2(360 / (wide ? 104 : 100)) - far : Math.max(0, Math.log2((Math.max(box.w, box.h) * PixelRatio.get()) / 256)),
  }), [wide, box.w, box.h, face0, far]);
  const [zoom, setZoom] = useState<number | null>(null);
  const near = (zoom ?? start.zoom) + far;
  const [face, setFace] = useState<{ lat: number; lng: number } | null>(null);
  const middle = useMemo(() => (IOS && near < 2.4 ? face ?? { lat: start.coordinates.latitude, lng: start.coordinates.longitude } : null), [near, face, start]);
  // the number goes on the plate once you are near enough for it, and always on the one you tapped
  const close = !!tell && !still && near >= (IOS ? 3 : 3.5);
  // Apple fits its span to the shorter side
  const shown = useMemo(() => roomFor(pins, nameSpan(IOS, near, Math.min(box.w, box.h) || 360, close ? 150 : 84), picked, middle), [pins, near, box.w, box.h, picked, middle, close]);
  const items = useMemo(() => shown.map((p) => ({ id: `wa:${p.code}`, name: p.code, showName: true, compact: true, badge: airportCountry(p.code), price: close || p.code === picked ? tell?.[p.code] ?? null : null, selected: p.code === picked })), [shown, picked, close, tell]);
  const { icons, factory } = useLogoPinIcons(items);
  const marks = shown.flatMap((p) => { const ic = icons[`wa:${p.code}`]; return ic ? [{ id: `wa:${p.code}`, coordinates: { latitude: p.lat, longitude: p.lng }, icon: ic.ref, anchor: ic.anchor }] : []; });
  // thinner when there are hundreds, so each can still be followed
  const many = ways?.length ?? 0;
  // thousands of routes as a few long lines: out to one place and back, then to the next. One line each made the map slow
  const runs = useMemo(() => {
    const by = new Map<string, { color: string; pts: { latitude: number; longitude: number }[] }>(), full: { id: string; color: string; pts: { latitude: number; longitude: number }[] }[] = [];
    (ways ?? []).forEach((w) => {
      const k = `${w.a.code}${w.color}`, hub = { latitude: w.a.lat, longitude: w.a.lng }, r = by.get(k) ?? { color: w.color, pts: [hub] };
      r.pts.push({ latitude: w.b.lat, longitude: w.b.lng }, hub);
      by.set(k, r);
      if (r.pts.length > 80) { full.push({ id: `${k}${full.length}`, ...r }); by.delete(k); }
    });
    return [...full, ...[...by].map(([id, r]) => ({ id, ...r }))];
  }, [ways]);
  const thick = (many > 1500 ? 0.5 : many > 400 ? 0.7 : many > 150 ? 0.9 : 1.3) * (near >= (IOS ? 3 : 3.5) ? (many > 60 ? 1.15 : 1.7) : 1);
  const lines = useMemo(() => runs.map((w) => ({ id: `wa:way:${w.id}`, coordinates: w.pts, color: `${w.color}${many > 1500 ? '80' : many > 400 ? 'A6' : 'D9'}`, width: IOS ? thick : thick * PixelRatio.get() })), [runs, thick, many]);
  const map = useRef<{ setCameraPosition: (c: object) => Promise<void> } | null>(null);
  const at = pins.find((p) => p.code === picked);
  useEffect(() => {
    if (!at || still || (at === first && zoom === null)) return;
    const z = Math.max(near, IOS ? 3.2 : 4);
    map.current?.setCameraPosition({ coordinates: { latitude: at.lat, longitude: at.lng }, zoom: z - far, duration: 800 }).catch(() => undefined);
    // only when another airport is chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);
  // another airline: the globe turns to its first main airport
  const hub = hubs?.[0], key = `${hub ?? ''}${pins.length === 2 ? pins[1].code : ''}`, turned = useRef(key);
  useEffect(() => {
    if (!hub || turned.current === key) return;
    turned.current = key;
    const h = pins.find((p) => p.code === hub);
    if (h) map.current?.setCameraPosition({ coordinates: facing(h, pins), zoom: start.zoom, duration: 900 }).catch(() => undefined);
  }, [hub, key, pins, start.zoom]);
  // the panel grew or shrank: the same place again, in the middle of what is open now
  const last = useRef<{ coordinates: { latitude: number; longitude: number }; zoom: number } | null>(null), room = covered, was = useRef(room);
  useEffect(() => {
    if (!IOS || still || was.current === room) return undefined;
    was.current = room;
    // an airport just tapped moves the map by itself
    const c = last.current, id = setTimeout(() => { if (c) map.current?.setCameraPosition({ ...c, duration: 400 }).catch(() => undefined); }, 60);
    return () => clearTimeout(id);
  }, [room, still]);
  // half steps: the names change as you come closer, not on every move
  const moved = (e: { zoom?: number; coordinates?: { latitude?: number; longitude?: number } }) => {
    if (typeof e?.zoom === 'number') { const z = Math.round(e.zoom * 2) / 2; if (z !== zoom) setZoom(z); }
    const la = e?.coordinates?.latitude, lo = e?.coordinates?.longitude;
    if (typeof e?.zoom === 'number' && la != null && lo != null) last.current = { coordinates: { latitude: la, longitude: lo }, zoom: e.zoom };
    if (!IOS || la == null || lo == null) return;
    const q = { lat: Math.round(la / 10) * 10, lng: Math.round(lo / 10) * 10 };
    setFace((o) => (o && o.lat === q.lat && o.lng === q.lng ? o : q));
  };
  const tap = (id?: string) => { const code = /^wa:([A-Z]{3})/.exec(id ?? '')?.[1]; if (code) { selectionTick(); onPick?.(code); } };
  const dot = (many ? 26000 : 60000) / Math.pow(2, Math.max(0, near - (IOS ? 1.6 : 1.5)));
  // the smallest places are dots only once you come closer, when there are more than a thousand
  const circles = (pins.length > 700 && near < (IOS ? 2.6 : 3) ? pins.slice(0, 700) : pins).map((p) => ({ id: `wa:${p.code}:dot`, center: { latitude: p.lat, longitude: p.lng }, radius: dot, color: p.code === picked ? ORANGE : '#FFFFFF', lineColor: many ? '#FFFFFF' : NAVY, lineWidth: many ? (IOS ? 1 : 0) : IOS ? 1.5 : 1.5 * PixelRatio.get() }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={still ? 'none' : 'auto'} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox((o) => (Math.abs(o.w - width) < 2 && Math.abs(o.h - height) < 2 ? o : { w: width, h: height })); }}>
      {factory}
      {!box.w ? null : IOS ? (
        <ApplePinMap
          ref={map as never}
          key={wide ? 'wide' : 'tall'}
          style={StyleSheet.absoluteFill}
          cameraPosition={start}
          colorScheme={'DARK' as never}
          onAnnotationClick={(a) => tap(a.id)}
          onCircleClick={((c: { id?: string }) => tap(c.id)) as never}
          onCameraMove={moved as never}
          annotations={marks.map((m) => ({ ...m, text: '' })) as never}
          polylines={lines.map((w) => ({ ...w, contourStyle: 'GEODESIC' as never }))}
          circles={circles}
          properties={{ mapType: 'IMAGERY', elevation: 'REALISTIC', pointsOfInterest: { including: [] } } as never}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
        />
      ) : (
        <GoogleMapView
          ref={map as never}
          key={`${box.w}`}
          style={StyleSheet.absoluteFill}
          cameraPosition={start}
          onMarkerClick={(m) => tap(m.id)}
          onCameraMove={moved as never}
          properties={{ mapType: 'SATELLITE' } as never}
          markers={marks.map((m) => ({ ...m, title: '', showCallout: false }))}
          polylines={lines.map((w) => ({ ...w, geodesic: true }))}
          circles={circles}
          contentPadding={covered ? { bottom: covered } : undefined}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, rotationGesturesEnabled: false, tiltGesturesEnabled: false } as never}
        />
      )}
    </View>
  );
}
