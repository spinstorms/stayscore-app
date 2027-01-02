import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { nameSpan, roomFor } from '../../lib/airportPins';
import { airportCountry } from '../../lib/airports';
import { useReducedMotion } from 'react-native-reanimated';
import { apart, between, bold, facing, NEARER, OUTLINED, overTop, spanOf, thin } from '../../lib/globeFace';
import { selectionTick } from '../../lib/haptics';
import { useLogoPinIcons } from '../LogoPinIcons';
import ApplePinMap from '../map/ApplePinMap';
import { GoogleMapView } from '../map/GoogleMap';
import type { WorldAirportsMapProps } from './WorldAirportsMap';

const IOS = Platform.OS === 'ios';
/** as many lines and dots as Apple's map turns smoothly */
const MOST = 600, DOTS = 260;
const LOOK = { mapType: 'IMAGERY', elevation: 'REALISTIC', pointsOfInterest: { including: [] }, polylineTapThreshold: 0 } as never;
const PLAIN = { compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never;
const NAVY = '#0B3B5C', ORANGE = '#E8501A';

type Look3 = { coordinates: { latitude: number; longitude: number }; zoom: number };
type Pilot = (at: Look3) => void;
/** Apple's map, which can be put somewhere straight away. On its own, so that only the map is drawn again for each picture of the flight */
function FlownMap({ pilotRef, map, cameraPosition, ...rest }: Omit<React.ComponentProps<typeof ApplePinMap>, 'ref'> & { pilotRef: React.RefObject<Pilot | null>; map: never; cameraPosition: Look3 }) {
  const [at, setAt] = useState(cameraPosition);
  useEffect(() => { pilotRef.current = setAt; return () => { pilotRef.current = null; }; }, [pilotRef]);
  return <ApplePinMap ref={map} {...rest} cameraPosition={at} />;
}
/**
 * The world's airports on a live satellite globe (Oliver, 2 Jan 2027: "the map showing the biggest international airports on it").
 * Every airport is a dot; as many as there is room for have the same white plate as our hotels (flag, code, and how many people use it), the busiest first, and more as you come closer.
 */
export default function WorldAirportsAtlas({ pins, picked, onPick, still, covered = 0, past, under = 0, onClose, tell, ways, hubs }: WorldAirportsMapProps) {
  const [whole0, setBox] = useState({ w: 0, h: 0 });
  // what is open of it: on an iPhone the map reaches past the screen, as far as the page over it covers
  const px = IOS ? past ?? 0 : 0, box = useMemo(() => (whole0.w ? { w: Math.max(200, whole0.w - 2 * px), h: Math.max(200, whole0.h - under) } : whole0), [whole0, px, under]);
  // Apple puts a place in the middle of what is clear of the page and its mark, half the page's width right of the globe's own middle. So it is asked for a place as far east as that
  const east = (z: number) => { if (!px) return 0; const half = Math.min(whole0.w, whole0.h) / 2, d = Math.min(90, 180 / Math.pow(2, z)), R = half / Math.sin((d * Math.PI) / 180); return (Math.asin(Math.min(0.9, px / 2 / R)) * 180) / Math.PI; };
  const turn = (lng: number, by: number) => ((lng + by + 540) % 360) - 180;
  // the whole globe, Europe and Asia on its face, where most of them are
  const [first] = useState(() => pins.find((p) => p.code === (picked ?? hubs?.[0])));
  const [face0] = useState(() => facing(first, pins));
  // with a card over its foot Apple still draws the globe in the middle of the whole box, and bigger: so far enough away to stand clear of the card
  const far = IOS && !still && box.h && covered ? Math.log2(box.h / Math.max(120, box.h - covered)) + 0.3 : IOS && box.w ? Math.log2(Math.min(whole0.w, whole0.h) / Math.min(box.w, box.h)) : 0;
  const whole = IOS ? Math.log2(360 / (box.h > box.w * 1.15 ? 122 : 104)) - far : Math.max(0, Math.log2((Math.max(box.w, box.h) * PixelRatio.get()) / 256));
  // one route alone and a short one: as near as shows both its ends
  const fit = (p: typeof pins) => { const d = IOS ? spanOf(p) : null; return d ? Math.log2(360 / d) - far : p.length === 2 ? (IOS && box.w < 700 ? Math.log2(360 / 130) - far : whole) : whole + (still ? 0 : Math.log2(NEARER)); };
  const lean = still ? 0.6 : 0.8;
  // on a phone the globe cannot be drawn whole from as far north as on an iPad
  const cap = box.w < 700 ? 38 : 45;
  // Apple comes closer the taller the map is, so over the Pole a tall phone lost one end of the route: there the map is a little lower
  const low = IOS && !still && pins.length === 2 && box.w < 700 && box.h > box.w * 1.3 && overTop(pins[0], pins[1]).length ? Math.round(box.w * 1.4) : 0;
  const start = { coordinates: face0, zoom: whole };
  // where the map opens, once. A new one whenever the panel changed its height threw the globe back to the first airport while it was turning to the
  // route just tapped (Oliver, 2 Jan 2027: "it zooms onto another part of the world and not the actual route")
  const [opens, setOpens] = useState<{ at: { coordinates: { latitude: number; longitude: number }; zoom: number } } | null>(null);
  if (box.w && !opens) { const c = facing(pins.find((p) => p.code === (picked ?? hubs?.[0])) ?? first, pins, false, cap, lean), z = fit(pins); setOpens({ at: { coordinates: { latitude: c.latitude, longitude: turn(c.longitude, east(z)) }, zoom: z } }); }
  const [zoom, setZoom] = useState<number | null>(null);
  const near = (zoom ?? start.zoom) + far;
  const [face, setFace] = useState<{ lat: number; lng: number } | null>(null);
  const middle = useMemo(() => (IOS && near < 2.4 ? face ?? { lat: start.coordinates.latitude, lng: start.coordinates.longitude } : null), [near, face, start.coordinates.latitude, start.coordinates.longitude]);
  // the number goes on the plate once you are near enough for it, and always on the one you tapped
  const close = !!tell && !still && near >= (IOS ? 3 : 3.5);
  // Apple fits its span to the shorter side
  const shown = useMemo(() => pins.length === 2 ? pins : roomFor(pins, nameSpan(IOS, near, Math.min(box.w, box.h) || 360, close ? 150 : 84), picked, middle), [pins, near, box.w, box.h, picked, middle, close]);
  const items = useMemo(() => shown.map((p) => ({ id: `wa:${p.code}`, name: p.code, showName: true, compact: true, badge: airportCountry(p.code), price: close || p.code === picked ? tell?.[p.code] ?? null : null, selected: p.code === picked })), [shown, picked, close, tell]);
  const { icons, factory } = useLogoPinIcons(items);
  const marks = useMemo(() => shown.flatMap((p) => { const ic = icons[`wa:${p.code}`]; return ic ? [{ id: `wa:${p.code}`, text: '', coordinates: { latitude: p.lat, longitude: p.lng }, icon: ic.ref, anchor: ic.anchor }] : []; }), [shown, icons]);
  // thinner when there are hundreds, so each can still be followed
  const drawn = useMemo(() => thin(ways ?? [], MOST), [ways]), many = drawn.length;
  // thousands of routes as a few long lines: out to one place and back, then to the next. One line each made the map slow
  const runs = useMemo(() => {
    const by = new Map<string, { color: string; pts: { latitude: number; longitude: number }[] }>(), full: { id: string; color: string; pts: { latitude: number; longitude: number }[] }[] = [];
    drawn.forEach((w) => {
      const k = `${w.a.code}${w.color}`, hub = { latitude: w.a.lat, longitude: w.a.lng }, r = by.get(k) ?? { color: w.color, pts: [hub] };
      const over = IOS ? overTop(w.a, w.b).map((p) => ({ latitude: p.lat, longitude: p.lng })) : [];
      r.pts.push(...over, { latitude: w.b.lat, longitude: w.b.lng }, ...[...over].reverse(), hub);
      by.set(k, r);
      if (r.pts.length > 80) { full.push({ id: `${k}${full.length}`, ...r }); by.delete(k); }
    });
    return [...full, ...[...by].map(([id, r]) => ({ id, ...r }))];
  }, [drawn]);
  const outline = many > 0 && many <= OUTLINED, thick = (many > 400 ? 0.9 : many > 150 ? 2 : many > 1 ? 2.3 : 3.4) * (box.w >= 700 && !still ? 1.35 : 1) * (many <= 60 && near >= (IOS ? 3 : 3.5) ? 1.5 : 1);
  // every outline first and every colour over them, so where the routes meet the colour wins
  const lines = useMemo(() => {
    const one = (w: (typeof runs)[number], k: string, color: string, t: number) => ({ id: `wa:${k}:${w.id}`, coordinates: w.pts, color, width: IOS ? t : t * PixelRatio.get(), ...(IOS ? { contourStyle: 'GEODESIC' as never } : { geodesic: true }) });
    return [...(outline ? runs.map((w) => one(w, 'edge', `${bold(w.color).edge}E6`, thick + 1.6)) : []), ...runs.map((w) => one(w, 'way', outline ? bold(w.color).core : many <= 400 ? bold(w.color, true).core : `${w.color}E6`, thick))];
  }, [runs, thick, outline, many]);
  const map = useRef<{ setCameraPosition: (c: object) => Promise<void> } | null>(null);
  const last = useRef<{ coordinates: { latitude: number; longitude: number }; zoom: number } | null>(null);
  // Apple answers with a wider view than the one it was given, and from a view that wide the globe shows its other side: so what it says first after
  // we put it somewhere counts as that
  const put = useRef<number | null>(null), heard = useRef<number | null>(null);
  // Apple's map goes to a new place in under half a second however far it is, and it looked like a jump (Oliver, 2 Jan 2027: "It doesn't smoothly zoom").
  // So it is flown there, each picture put in its place. setCameraPosition cannot do that: it starts Apple's own movement again at every step, and the
  // globe stood still until the steps were over
  const pilot = useRef<Pilot | null>(null), flying = useRef<number | null>(null), slow = useReducedMotion();
  useEffect(() => () => { if (flying.current !== null) cancelAnimationFrame(flying.current); }, []);
  // close to the ground the map runs on behind the card over its foot (`under`), far away the globe stands above it: the same place at the same size in both
  useEffect(() => { if (IOS && !still && zoom !== null) onClose?.(near >= 2.5 ? true : near < 2.1 ? false : null); }, [near, zoom, still, onClose]);
  const wasUnder = useRef({ under, far });
  useEffect(() => {
    const o = wasUnder.current;
    wasUnder.current = { under, far };
    if (!IOS || o.under === under || !last.current || flying.current !== null) return undefined;
    const c = { ...last.current, zoom: last.current.zoom + o.far - far };
    last.current = c; put.current = c.zoom; heard.current = null;
    const ids = [30, 160].map((ms) => setTimeout(() => { map.current?.setCameraPosition({ ...c, duration: 0 }).catch(() => undefined); }, ms));
    return () => ids.forEach(clearTimeout);
  }, [under, far]);
  // how far back the card over the globe's foot needs it, as it is now: the card changes its height while the globe is on its way
  const back = useRef(far);
  useEffect(() => { back.current = far; });
  const fly = (lat: number, lng: number, close: number) => {
    if (flying.current !== null) cancelAnimationFrame(flying.current);
    flying.current = null;
    const from = last.current ?? opens?.at, to = { lat, lng: turn(lng, east(close - far)), zoom: close - far };
    if (!IOS || slow || !from) { map.current?.setCameraPosition({ coordinates: { latitude: lat, longitude: lng }, zoom: to.zoom, duration: 900 }).catch(() => undefined); return; }
    const a = { lat: from.coordinates.latitude, lng: from.coordinates.longitude, zoom: Math.max(1.1, from.zoom) }, time = Math.min(1900, 900 + apart(a, to) * 9);
    let t0 = 0, was = 0;
    const step = (now: number) => {
      if (!t0) t0 = now;
      const t = Math.min(1, (now - t0) / time);
      if (t >= 1 || now - was >= 30) {
        was = now;
        const v = between(a, { ...to, zoom: close - back.current }, t);
        last.current = { coordinates: { latitude: v.lat, longitude: v.lng }, zoom: v.zoom };
        pilot.current?.(last.current);
        put.current = v.zoom; heard.current = null;
      }
      flying.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    flying.current = requestAnimationFrame(step);
  };
  // where it is turning to now
  const aim = useRef<{ t: number; coordinates: { latitude: number; longitude: number }; near: number } | null>(null);
  useEffect(() => { if (opens) aim.current = { t: Date.now(), coordinates: opens.at.coordinates, near: opens.at.zoom + far }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opens]);
  const at = pins.find((p) => p.code === picked);
  useEffect(() => {
    if (!at || still || (at === first && zoom === null)) return;
    const z = Math.max(near, IOS ? 2.5 : 4);
    aim.current = { t: Date.now(), coordinates: { latitude: at.lat, longitude: at.lng }, near: z };
    fly(at.lat, at.lng, z);
    // only when another airport is chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);
  // another airline: the globe turns to its first main airport
  const hub = hubs?.[0], key = `${hub ?? ''}${pins.length === 2 ? pins[1].code : ''}`, turned = useRef(key);
  useEffect(() => {
    if (!hub || turned.current === key) return;
    turned.current = key;
    const h = pins.find((p) => p.code === hub);
    if (!h) return;
    const to = facing(h, pins, false, cap, lean), z = fit(pins);
    aim.current = { t: Date.now(), coordinates: to, near: z + far };
    fly(to.latitude, to.longitude, z + far);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub, key, pins]);
  // the panel grew or shrank: the same place again, in the middle of what is open now
  const room = covered, was = useRef(room);
  useEffect(() => {
    if (!IOS || still || was.current === room) return undefined;
    was.current = room;
    if (flying.current !== null) return undefined;
    // on its way to a place just chosen: there, not back to where it was
    const a = aim.current, c = a && Date.now() - a.t < 1500 ? { coordinates: a.coordinates, zoom: a.near - far } : last.current, id = setTimeout(() => { if (c) map.current?.setCameraPosition({ ...c, duration: 400 }).catch(() => undefined); }, 60);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, still]);
  // half steps: the names change as you come closer, not on every move
  const moved = (e: { zoom?: number; coordinates?: { latitude?: number; longitude?: number } }) => {
    if (typeof e?.zoom === 'number') { const z = Math.round(e.zoom * 2) / 2; if (z !== zoom) setZoom(z); }
    const la = e?.coordinates?.latitude, lo = e?.coordinates?.longitude;
    if (flying.current === null && typeof e?.zoom === 'number' && la != null && lo != null) {
      if (heard.current === null) { heard.current = e.zoom; put.current ??= opens?.at.zoom ?? e.zoom; }
      last.current = { coordinates: { latitude: la, longitude: lo }, zoom: (put.current ?? e.zoom) + e.zoom - heard.current };
    }
    if (!IOS || la == null || lo == null) return;
    const q = { lat: Math.round(la / 10) * 10, lng: Math.round(turn(lo, typeof e?.zoom === 'number' ? -east(e.zoom) : 0) / 10) * 10 };
    setFace((o) => (o && o.lat === q.lat && o.lng === q.lng ? o : q));
  };
  const tap = (id?: string) => { const code = /^wa:([A-Z]{3})/.exec(id ?? '')?.[1]; if (code) { selectionTick(); onPick?.(code); } };
  // circles and lines together kept Apple's map painting for ever, and the phone hot (2 Jan 2027): with routes on the globe their ends and the plates
  // say where the places are, and a tap anywhere finds the nearest one
  const nearest = (e: { coordinates?: { latitude?: number; longitude?: number } }) => {
    const lat = e?.coordinates?.latitude, lng = e?.coordinates?.longitude;
    if (lat == null || lng == null || !many) return;
    const p = pins.map((x) => ({ x, d: apart(x, { lat, lng }) })).reduce((x, y) => (y.d < x.d ? y : x));
    // as far as a fingertip covers
    if (p.d < (360 / Math.pow(2, near)) * 0.06) { selectionTick(); onPick?.(p.x.code); }
  };
  const step = Math.floor(Math.max(0, near - (IOS ? 1.6 : 1.5)));
  const circles = useMemo(() => (IOS && many ? [] : step < 2 ? pins.slice(0, DOTS) : pins.slice(0, DOTS * 2)).map((p) => ({ id: `wa:${p.code}:dot`, center: { latitude: p.lat, longitude: p.lng }, radius: (many ? 26000 : 60000) / Math.pow(2, step), color: p.code === picked ? ORANGE : '#FFFFFF', lineColor: many ? '#FFFFFF' : NAVY, lineWidth: many ? (IOS ? 1 : 0) : IOS ? 1.5 : 1.5 * PixelRatio.get() })), [pins, step, many, picked]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={still ? 'none' : 'auto'} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setBox((o) => (Math.abs(o.w - width) < 2 && Math.abs(o.h - height) < 2 ? o : { w: width, h: height })); }}>
      {factory}
      {!box.w || !opens ? null : IOS ? (
        <FlownMap
          pilotRef={pilot}
          map={map as never}
          style={low ? { position: 'absolute', left: 0, right: 0, bottom: 0, height: low } : StyleSheet.absoluteFill}
          cameraPosition={opens.at}
          colorScheme={'DARK' as never}
          onAnnotationClick={(a) => tap(a.id)}
          onCircleClick={((c: { id?: string }) => tap(c.id)) as never}
          onMapClick={nearest as never}
          onCameraMove={moved as never}
          annotations={marks as never}
          polylines={lines}
          circles={circles}
          properties={LOOK}
          uiSettings={PLAIN}
        />
      ) : (
        <GoogleMapView
          ref={map as never}
          key={`${box.w}`}
          style={StyleSheet.absoluteFill}
          cameraPosition={opens.at}
          onMarkerClick={(m) => tap(m.id)}
          onCameraMove={moved as never}
          properties={{ mapType: 'SATELLITE' } as never}
          markers={marks.map((m) => ({ ...m, title: '', showCallout: false }))}
          polylines={lines}
          circles={circles}
          contentPadding={covered ? { bottom: covered } : undefined}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false, rotationGesturesEnabled: false, tiltGesturesEnabled: false } as never}
        />
      )}
    </View>
  );
}
