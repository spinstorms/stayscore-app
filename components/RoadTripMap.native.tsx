import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GoogleMapView } from './map/GoogleMap';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { haversineKm, type LatLng } from '../lib/roadTrip';
import { appleZoomFor, latOf, lngOf, mx, my, shiftForCover } from './map/types';
import { useAppleCameraFix } from './map/useAppleCameraFix';
import { useClearMapInset } from './map/useClearMapInset';
import { useMapSafeArea } from './map/useMapSafeArea';
import { LOGO_PINS_FULL_SIZE, useLogoPinIcons, type LogoPinItem } from './LogoPinIcons';
import type { RoadTripMapProps } from './RoadTripMap.types';
import ApplePinMap from './map/ApplePinMap';

export type { RoadTripMapProps } from './RoadTripMap.types';

const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;

const CORAL = '#E8501A';
const START = '#0B7A7A';
const STOP = '#334155';
/** a hotel whose plate had to make way, shown as its StayOdds % on the planner's dark glass colour */
const MINI = '#0F2B33';

type Pin = { id: string; at: LatLng; text: string; bg: string; z: number; /** Android picture key, when not pill:<id> */ key?: string; /** a tap opens this hotel */ hotel?: string };

/**
 * What the fit keeps on screen round the route (points). A logo plate stands above its hotel and is about 200 pt wide
 * by 60 tall, so the fit makes room for each plate's whole picture, not just its point (QA 12 Dec 2026: a focused
 * night cut both plates off at the sides). A plate's real width is used once its picture is drawn (they come from a
 * shared cache, so usually at once); until then this.
 */
const PLATE_FIT = LOGO_PINS_FULL_SIZE ? { w: 260, h: 64 } : { w: 54, h: 54 };
/** the line keeps this far from the map's edges; a labelled point (Start, Night 2) half a pill's width and height */
const EDGE = 12;
const PILL_HALF = { w: 40, h: 18 };

/**
 * Tile-zoom camera that shows every point of `pts` and every plate standing on `plates` inside the part of a w x h map
 * that `cover` leaves open, centred in it. Line points are kept EDGE from the edges, labelled points (pills) half a pill,
 * and plates by their whole footprint.
 */
function fitWithPlates(pts: LatLng[], labels: LatLng[], plates: (LatLng & { w?: number })[], w: number, h: number, cover: { top: number; right: number; bottom: number; left: number }, maxZoom: number) {
  const visW = Math.max(120, w - cover.left - cover.right);
  const visH = Math.max(120, h - cover.top - cover.bottom);
  const ext = (S: number) => {
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const p of pts) {
      const x = mx(p.lng) * S, y = my(p.lat) * S;
      l = Math.min(l, x - EDGE); r = Math.max(r, x + EDGE); t = Math.min(t, y - EDGE); b = Math.max(b, y + EDGE);
    }
    for (const p of labels) {
      const x = mx(p.lng) * S, y = my(p.lat) * S;
      l = Math.min(l, x - PILL_HALF.w); r = Math.max(r, x + PILL_HALF.w); t = Math.min(t, y - PILL_HALF.h); b = Math.max(b, y + PILL_HALF.h);
    }
    for (const p of plates) {
      const x = mx(p.lng) * S, y = my(p.lat) * S;
      const pw = p.w ?? PLATE_FIT.w;
      l = Math.min(l, x - pw / 2); r = Math.max(r, x + pw / 2); t = Math.min(t, y - PLATE_FIT.h); b = Math.max(b, y + 6);
    }
    return { l, r, t, b };
  };
  const fits = (S: number) => {
    const e = ext(S);
    return e.r - e.l <= visW && e.b - e.t <= visH;
  };
  let lo = 256 * Math.pow(2, 1.2);
  let hi = 256 * Math.pow(2, maxZoom);
  let S = hi;
  const ok = fits(lo);
  if (!fits(hi)) {
    for (let i = 0; i < 40; i++) {
      const mid = Math.sqrt(lo * hi);
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    S = lo;
  }
  const e = ext(S);
  const zoom = Math.log2(S / 256);
  const c = { lat: latOf(Math.max(0.001, Math.min(0.999, (e.t + e.b) / 2 / S))), lng: lngOf(((((e.l + e.r) / 2 / S) % 1) + 1) % 1) };
  return { ...shiftForCover(c.lat, c.lng, zoom, cover), ok };
}

type Box = { l: number; t: number; r: number; b: number };
const hits = (a: Box, b: Box, gap = 4) => a.l < b.r + gap && b.l < a.r + gap && a.t < b.b + gap && b.t < a.b + gap;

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

  // hotel logo plates for the chosen night, Android pills for every pin
  const logoItems = useMemo<LogoPinItem[]>(
    () => hotels.map((h) => ({ id: h.id, brand: h.brand, name: h.name, pct: h.pct, num: badgeFor.out.get(h.id) ?? null })),
    [hotels, badgeFor],
  );
  const { icons: logoIcons, factory: logoFactory } = useLogoPinIcons(logoItems, true);
  // every pin may be shown (a night's pill comes back when its hotel's plate has to make way), so draw them all
  // a hotel's plate that has to make way shrinks to its StayOdds % (no empty gap where a hotel is)
  const miniPins = useMemo<Pin[]>(
    () => hotels.filter((h) => h.pct != null).map((h) => ({ id: `mini:${h.id}`, at: h, text: `${h.pct}%`, bg: MINI, z: 30 })),
    [hotels],
  );
  // a night or the finish whose plate had to make way keeps its hotel's % on its pill ("Finish · 95%"), and a tap on
  // the Finish pill opens that hotel (a night's pill still opens the night, which then shows its plates), so the hotel
  // never drops off the map
  const foldedPins = useMemo(() => {
    const out = new Map<string, Pin>(); // pin id -> pin with the hotel folded in
    for (const h of hotels) {
      const label = badgeFor.out.get(h.id);
      const pin = label ? allPins.find((p) => badgeFor.gone.has(p.id) && p.text === label) : undefined;
      if (pin && h.pct != null) out.set(pin.id, { ...pin, text: `${pin.text} · ${h.pct}%`, key: `pill:fold:${pin.id}`, hotel: pin.id.startsWith('night:') ? undefined : h.id });
    }
    return out;
  }, [hotels, allPins, badgeFor]);
  const pillItems = useMemo<LogoPinItem[]>(
    () => (IOS ? [] : [...allPins, ...miniPins, ...foldedPins.values()].map((p) => ({ id: p.key ?? `pill:${p.id}`, name: '', pill: { text: p.text, bg: p.bg } }))),
    [allPins, miniPins, foldedPins],
  );
  const { icons: pillIcons, factory: pillFactory } = useLogoPinIcons(pillItems, !IOS);

  // The road trip page has nothing over the map's bottom edge, but the Map tab may have told every Apple map to keep
  // its bottom 300 pt clear for its sheet: MapKit then fitted the route into a strip at the top and opened on half of
  // Europe (QA 12 Dec 2026). Clear that inset while this map is open, and fit inside Apple's own safe area.
  useClearMapInset();
  const { ref: frameRef, onLayout: measureFrame, safe, safeKey } = useMapSafeArea();

  // what to frame: the whole route with each night's plate, or the chosen night with its hotels
  const frame = useMemo(() => {
    const pts: LatLng[] = focus ? [focus] : line.length ? [...line, ...stops] : ([start, finish, ...stops].filter(Boolean) as LatLng[]);
    // the pills: Start, Finish, the stops and the nights (the chosen night only, when one is chosen)
    const labels: LatLng[] = focus ? [focus] : ([start, finish, ...stops, ...nights.map((n) => n.at)].filter(Boolean) as LatLng[]);
    // the picture's width less its shadow room (rounded, so a redraw doesn't move the camera)
    const plates = hotels.map((h) => {
      const iw = LOGO_PINS_FULL_SIZE ? logoIcons[h.id]?.w : undefined;
      return { lat: h.lat, lng: h.lng, w: iw ? Math.ceil((iw - 10) / 10) * 10 : undefined };
    });
    return { pts, labels, plates };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, start, finish, stops, nights, focus, hotels.map((h) => `${h.id}:${logoIcons[h.id]?.w ?? 0}`).join(',')]);
  const frameKey = `${frame.labels.map((p) => p.lat.toFixed(3)).join(',')}|${frame.pts.length}|${frame.pts[0]?.lat}|${frame.pts[frame.pts.length - 1]?.lng}|${frame.plates.map((p) => `${p.lat.toFixed(4)}:${p.w ?? 0}`).join(',')}`;

  const fitKey = `${frameKey}|${size.w}x${size.h}|${coverBottom}|${safeKey}|${focus ? 1 : 0}`;
  const fit = useMemo(() => {
    if (!frame.pts.length || !(size.w > 0 && size.h > 0)) {
      return { camera: { coordinates: { latitude: 48, longitude: 5 }, zoom: 3.5 }, tileZoom: 3.5, centre: { latitude: 48, longitude: 5 } };
    }
    // the planner's Whole route button sits top left while a night is chosen; Apple's Maps mark and Legal at the bottom
    // sides: a real margin, wider on big maps, so Start and a plate by it sit inside rather than on the edge (iPad 13,
    // QA 12 Dec 2026: the Start pin touched the left edge; MapKit's own placement can drift a few points either way)
    const side = Math.round(Math.max(24, Math.min(56, size.w * 0.04)));
    const cover = { top: focus ? 58 : 14, right: side, bottom: 22 + coverBottom, left: side };
    // one place on its own (only the start picked so far) shows its town, not its streets
    const maxZoom = focus ? 12 : frame.pts.length + frame.plates.length <= 1 ? 9.5 : 12.5;
    // A narrow pane (the open Duo's half, 300 pt) can't hold the plates at any zoom: the fit then fell to the whole
    // world with blank tiles above and below (QA 12 Dec 2026). Then, or when room for the plates would push the route
    // far out, fit the route and its pills only; the plates that don't fit fold into their pills.
    const route = fitWithPlates(frame.pts, frame.labels, [], size.w, size.h, cover, maxZoom);
    const full = fitWithPlates(frame.pts, frame.labels, frame.plates, size.w, size.h, cover, maxZoom);
    const usePlates = full.ok && full.zoom >= route.zoom - 1.5;
    const plates = usePlates ? frame.plates : [];
    const { ok: _ok, ...view } = usePlates ? full : route;
    if (!IOS) return { camera: view, tileZoom: view.zoom, centre: view.coordinates };
    // Apple Maps reads zoom differently from Google's tiles and fits inside its safe area: the scale is worked out in
    // that part of the map; the centre is aimed at the view's middle and useAppleCameraFix moves it to where MapKit
    // really puts it
    const sa = safe ?? { top: 0, right: 0, bottom: 0, left: 0 };
    const W = Math.max(120, size.w - sa.left - sa.right);
    const H = Math.max(120, size.h - sa.top - sa.bottom);
    const inner = fitWithPlates(frame.pts, frame.labels, plates, W, H, {
      top: Math.max(0, cover.top - sa.top),
      right: Math.max(0, cover.right - sa.right),
      bottom: Math.max(0, cover.bottom - sa.bottom),
      left: Math.max(0, cover.left - sa.left),
    }, maxZoom);
    return { camera: { ...view, zoom: appleZoomFor(inner.zoom, W, H, view.coordinates.latitude) }, tileZoom: inner.zoom, centre: view.coordinates };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  const camera = fit.camera;

  // the native map is only made once its size (and on iPhone its safe area) is known, so its first camera already fits
  const ready = size.w > 0 && size.h > 0 && (!IOS || safe != null);
  const fix = useAppleCameraFix(size.w);
  const initialCamera = useRef(camera);
  const made = useRef(false);
  if (!made.current) initialCamera.current = camera;
  if (ready) made.current = true;

  const sentZoom = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const move = () => {
      if (IOS) {
        const cam = fix.adjust(camera);
        fix.markSent(cam);
        sentZoom.current = cam.zoom;
        Promise.resolve(appleRef.current?.setCameraPosition(cam)).catch(() => {});
      } else Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 650 })).catch(() => {});
    };
    // once straight away and once more after the map has settled (a call made while MapKit is still loading is dropped)
    const a = setTimeout(move, 60);
    const b = setTimeout(move, 450);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, ready, fix.version]);

  // How big the world is on screen right now (points across 360 degrees), from the camera the map reports, so the
  // plates can be kept apart at whatever zoom the map is at. Stepped, so a small pinch doesn't redo the layout.
  const [worldPts, setWorldPts] = useState(0);
  // and where the map's middle is (0..1 across the world), so a plate that would hang off an edge folds into its pill
  const [mid, setMid] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    setWorldPts(0);
    setMid(null);
  }, [fitKey]);
  const world = worldPts > 0 ? worldPts : 256 * Math.pow(2, fit.tileZoom);
  const centre = mid ?? { x: mx(fit.centre.longitude ?? 0), y: my(fit.centre.latitude ?? 0) };
  const onCameraMove = (e: { zoom?: number; longitudeDelta?: number; coordinates?: { latitude?: number; longitude?: number } }) => {
    // only a camera that has landed where we aimed counts, and never a near-world view (MapKit frames those its own
    // way): a half-way report from Bangkok to Edinburgh read as a 300 pt offset and threw the next route off screen
    if (IOS && fit.tileZoom >= 4 && typeof e.zoom === 'number' && sentZoom.current != null && Math.abs(e.zoom - sentZoom.current) < 0.15) {
      fix.onCameraMove(e as never);
    }
    let w = 0;
    if (IOS) {
      if (e.longitudeDelta && e.longitudeDelta > 0 && e.longitudeDelta < 360 && size.w > 0) w = (size.w * 360) / e.longitudeDelta;
    } else if (typeof e.zoom === 'number' && !Number.isNaN(e.zoom)) w = 256 * Math.pow(2, e.zoom);
    if (!(w > 0)) return;
    const q = Math.pow(2, Math.round(Math.log2(w) * 4) / 4);
    setWorldPts((p) => (p === q ? p : q));
    const lat = e.coordinates?.latitude;
    const lng = e.coordinates?.longitude;
    if (typeof lat === 'number' && typeof lng === 'number') {
      // stepped by 24 pt, so a small drag doesn't redo the layout
      const step = 24 / q;
      const x = Math.round(mx(lng) / step) * step;
      const y = Math.round(my(lat) / step) * step;
      setMid((m) => (m && Math.abs(m.x - x) < step / 2 && Math.abs(m.y - y) < step / 2 ? m : { x, y }));
    }
  };

  // Plates and pills that would sit on top of each other at this zoom (QA 12 Dec 2026: the night plates piled up over
  // the route) make way, most important first: Start and Finish, the plates that carry a night, the rest of the
  // chosen night's hotels in ranked order, the stops you added, then the other night pills. A night whose plate made
  // way gets its own pill back, so every night stays marked; a hotel whose plate made way shows as its % where that
  // fits; zooming in brings the plates back.
  const layout = useMemo(() => {
    const at = (p: LatLng) => ({ x: mx(p.lng) * world, y: my(p.lat) * world });
    const plateBox = (h: LatLng & { id: string }): Box => {
      const ic = logoIcons[h.id];
      const w = ic?.w ?? 50;
      const hh = ic?.h ?? 50;
      const ay = ic?.anchor.y ?? 1;
      const c = at(h);
      // less the transparent shadow room round the picture
      return { l: c.x - w / 2 + 6, r: c.x + w / 2 - 6, t: c.y - hh * ay + 6, b: c.y + hh * (1 - ay) };
    };
    const pillBox = (p: Pin): Box => {
      const c = at(p.at);
      // Apple's text pills are about 8 pt a letter plus 20, and 30 tall
      const w = p.text.length * 8 + 22;
      return { l: c.x - w / 2, r: c.x + w / 2, t: c.y - 16, b: c.y + 16 };
    };
    const kept: Box[] = [];
    const shownHotels = new Set<string>();
    const shownPins = new Set<string>();
    const tryPut = (b: Box, force = false) => {
      if (!force && kept.some((k) => hits(k, b))) return false;
      kept.push(b);
      return true;
    };
    const drawn = hotels.filter((h) => logoIcons[h.id]);
    // which pills ride on a hotel's plate (a plate whose picture isn't ready yet counts as one that made way)
    const riding = new Map<string, string>(); // pin id -> hotel id
    for (const h of hotels) {
      const label = badgeFor.out.get(h.id);
      const pin = label ? allPins.find((p) => badgeFor.gone.has(p.id) && p.text === label) : undefined;
      if (pin) riding.set(pin.id, h.id);
    }
    const free = allPins.filter((p) => !riding.has(p.id));
    for (const p of free) if (p.id === 'start' || p.id === 'finish') if (tryPut(pillBox(p), true)) shownPins.add(p.id);
    const withBadge = drawn.filter((h) => [...riding.values()].includes(h.id));
    const rest = drawn.filter((h) => !withBadge.includes(h));
    // the part of the map a plate must stay inside: clear of the edges, the planner's Whole route button (top left
    // while a night is chosen) and Apple's Legal mark (QA 12 Dec 2026: plates cut off at the pane's edge and under the
    // header)
    const view: Box = {
      l: centre.x * world - size.w / 2 + 2,
      r: centre.x * world + size.w / 2 - 2,
      t: centre.y * world - size.h / 2 + (focus ? 50 : 2),
      b: centre.y * world + size.h / 2 - 18,
    };
    // (a few points of give: MapKit's reported middle can sit a little off the view's)
    const inside = (b: Box) => !(size.w > 0) || (b.l >= view.l - 8 && b.r <= view.r + 8 && b.t >= view.t - 8 && b.b <= view.b + 8);
    for (const h of [...withBadge, ...rest]) {
      const b = plateBox(h);
      if (inside(b) && tryPut(b)) shownHotels.add(h.id);
    }
    // pills whose plate made way come back
    const back = allPins.filter((p) => riding.has(p.id) && !shownHotels.has(riding.get(p.id)!)).map((p) => foldedPins.get(p.id) ?? p);
    for (const p of back) if ((p.id === 'start' || p.id === 'finish') && tryPut(pillBox(p), true)) shownPins.add(p.id);
    for (const p of [...free, ...back]) {
      if (shownPins.has(p.id)) continue;
      if (tryPut(pillBox(p), p.id.startsWith('stop:'))) shownPins.add(p.id);
    }
    const folded = back.filter((p) => p.key?.startsWith('pill:fold:') && shownPins.has(p.id));
    for (const p of miniPins) {
      const hid = p.id.slice(5);
      if (shownHotels.has(hid)) continue;
      if (tryPut(pillBox(p))) shownPins.add(p.id);
    }
    return { shownHotels, shownPins, folded };
  }, [world, centre.x, centre.y, size.w, size.h, focus, hotels, logoIcons, allPins, miniPins, foldedPins, badgeFor]);
  const pins = useMemo(() => {
    const fold = new Map(layout.folded.map((p) => [p.id, p]));
    return [...allPins, ...miniPins].filter((p) => layout.shownPins.has(p.id)).map((p) => fold.get(p.id) ?? p);
  }, [allPins, miniPins, layout]);
  const plates = useMemo(() => hotels.filter((h) => layout.shownHotels.has(h.id)), [hotels, layout]);

  const coords = useMemo(() => line.map((p) => ({ latitude: p.lat, longitude: p.lng })), [line]);
  const pick = (rawId?: string) => {
    if (!rawId) return;
    // a pill carrying its hotel (Finish · 95%) opens the hotel
    const carried = pins.find((p) => p.id === rawId)?.hotel;
    if (carried) {
      lightImpact();
      onPressHotel?.(carried);
      return;
    }
    if (rawId.startsWith('night:')) {
      lightImpact();
      onPressNight?.(Number(rawId.slice(6)));
      return;
    }
    const hid = rawId.replace(/^(logo|mini):/, '');
    if (hotels.some((h) => h.id === hid)) {
      lightImpact();
      onPressHotel?.(hid);
    }
  };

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
      {logoFactory}
      {pillFactory}
      {!ready ? null : IOS ? (
        <ApplePinMap
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          onCameraMove={onCameraMove as never}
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
            ...plates.map((h) => ({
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
            mapType: 'HYBRID' as never,
            elevation: 'REALISTIC' as never,
            emphasis: 'MUTED' as never,
            pointsOfInterest: { excluding: ['HOTEL'] } as never,
          }}
          uiSettings={{ compassEnabled: true, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
        />
      ) : (
        <GoogleMapView
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera.current}
          onCameraMove={onCameraMove as never}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          markers={[
            ...pins
              .filter((p) => pillIcons[p.key ?? `pill:${p.id}`])
              .map((p) => ({
                id: p.id,
                coordinates: { latitude: p.at.lat, longitude: p.at.lng },
                title: p.text,
                icon: pillIcons[p.key ?? `pill:${p.id}`].ref,
                anchor: { x: 0.5, y: 0.5 },
                zIndex: p.z,
              })),
            ...plates.map((h, i) => ({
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
          properties={{ mapType: 'HYBRID' as never }}
          uiSettings={{ compassEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false }}
        />
      )}
    </View>
  );
}
