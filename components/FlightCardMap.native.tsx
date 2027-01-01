import React, { useEffect, useMemo, useRef } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { GoogleMapView } from './map/GoogleMap';
import { in180, runOn } from '../lib/dateLimits';
import { flightLine, flownParts, smoothFlightPath } from '../lib/flightPath';
import { onScreen, type MapSpots } from '../lib/mapCorner';
import { followView } from '../lib/planeMath';
import { appleZoomFor } from './map/types';
import { useLogoPinIcons } from './LogoPinIcons';
import { airportCountry } from '../lib/airports';
import { countryName, flagEmoji } from '../lib/regionFlags';
import ApplePinMap from './map/ApplePinMap';

type P = { lat: number; lng: number };

/** half way to white */
const paler = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, '0')).join('')}` : hex);

/**
 * The flight card's map: the same live satellite globe as the Passport (Oliver 14 Dec: the cream map should look like
 * the actual globe), with the route in thin pale white and the part already flown in the status colour. You can drag,
 * zoom and spin it (Oliver 14 Dec: keep it interactive); the trip planner opens from its own chip.
 */
export default function FlightCardMap({ from, to, width, height, progress, color, box, open, fly, north = 0, flyLift = 0, flyZoomMin = 0, codes, dark = true, bleed, plane, onNear, onTap, onSpots, flagNames = true, underButtons }: { /** the Trip and Weather buttons lie over the top of this map */ underButtons?: boolean; /** where the plane and the line are on screen, as the map moves */ onSpots?: (s: MapSpots) => void; /** the country's name under its flag; off where the card right below says where it goes */ flagNames?: boolean; /** a tap on the empty map */ onTap?: () => void; /** zoomed in by hand past the globe (iPhone and iPad): the map is flat now and needs the whole screen */ onNear?: (near: boolean) => void; /** where the plane really is (lib/planePosition.ts), with its flight number */ plane?: (P & { name: string; trail?: [number, number][] }) | null; /** iOS, open card: how far the screen runs past this map on each side (x, y); the map is drawn that much larger, round the same middle, so a zoomed-in globe is never cut off where the moved map ends */ bleed?: { x: number; y: number; /** also while the whole globe shows */ always?: boolean }; from: P; to: P; width: number; height: number; progress: number | null; color: string; /** where on the map the route should sit (the full-screen map behind the Flights screen): x, y, w, h in points */ box?: { x: number; y: number; w: number; h: number }; /** false: the whole globe with the route on it (no card open) */ open?: boolean; /** bump to fly the camera along the route */ fly?: number; /** degrees to look further north when the whole globe shows (Apple tilts a short, wide map's globe south) */ north?: number; /** while flying, show each point this many points above the map's middle (the card covers the lower part) */ flyLift?: number; /** zoom in at least this far while flying */ flyZoomMin?: number; /** the two airports' codes, shown on the trip planner's navy tags */ codes?: [string, string]; /** Android: the map follows the app's light or dark */ dark?: boolean }) {
  const isOpen = open !== false;
  const appleRef = useRef<any>(null);
  const googleRef = useRef<any>(null);
  // where the plane is, in steps of 2 degrees so the camera isn't nudged at every reading
  const flownTo = plane ?? (progress != null && progress > 0 && progress < 1 ? ((pts) => pts[Math.round(progress * (pts.length - 1))])(smoothFlightPath(from, to)) : null);
  const planeLng = flownTo ? Math.round(flownTo.lng / 2) * 2 : null;
  const planeLat = flownTo ? Math.round(flownTo.lat / 2) * 2 : 0;
  const { path, cam, globeCam, flyZoom } = useMemo(() => {
    const raw = smoothFlightPath(from, to);
    // unwrap longitudes so a route over the date line doesn't span the whole world
    const path: P[] = [];
    for (const p of raw) {
      path.push({ lat: p.lat, lng: runOn(p.lng, path[path.length - 1]?.lng) });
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
    const bw = box ? box.w : width;
    const bh = box ? box.h + 60 : height;
    // the route fills about half the box either way, so both ends stay well clear of the list, the card and the edge
    // (Oliver 14 Dec: Bangkok sat on the screen's edge, London under the card)
    const fx = (bw * 0.5) / 256 / (Math.max(0.5, maxLng - minLng) / 360);
    const fy = ((bh - 60) * 0.5) / 256 / (Math.max(0.005, my(maxLat) - my(minLat)) / (2 * Math.PI));
    // full-screen map: a little further out, so the route has room round it (Oliver 14 Dec)
    const tileZoom = Math.max(0.5, Math.min(9, Math.log2(Math.min(fx, fy)) - (box ? 0.6 : 0)));
    // Apple Maps drops a region that reaches a pole and shows somewhere else (KEF to LHR showed Africa, Oliver's
    // phone 14 Dec): the span stops 2 degrees short of the nearer pole
    const poleSafe = Math.log2(360 / Math.min(359, 2 * (88 - Math.min(80, Math.abs(cLat)))));
    // and one that takes in more than half the world from side to side lands on the far side of it: on the open Duo the
    // second tap on Singapore to Sydney (127 E) showed South America (53 W), half a turn away (Oliver, 27 Dec 2026)
    // (MapKit fits the region into the part no panel covers, which can be under two thirds of the height. Measured on the
    // Duo: 1.6 flips, 2 and closer do not, and the globe is drawn the same size)
    const halfSafe = Math.log2((360 * Math.max(1, width / Math.max(1, height * 0.62))) / 168);
    // the whole globe beside the list on a wide screen: 92 degrees high came out 158 across on the open Duo, still under half
    // the world. Closer in, Bangkok ended up under the buttons
    const wholeGlobe = Math.log2(360 / 92);
    const zoom = Platform.OS === 'ios' ? Math.max(poleSafe, halfSafe, appleZoomFor(tileZoom, width, height, cLat)) : tileZoom;
    // no card open: the whole globe, turned to the route (Oliver 14 Dec: zoomed out until you open a flight)
    // how far above the globe's middle a place is drawn, as a share of its radius, when the globe is looked at from that far north
    const up = (p: { lat: number; lng: number }, at: number) => {
      const r = Math.PI / 180, d = (p.lng - (minLng + maxLng) / 2) * r;
      return Math.cos(at * r) * Math.sin(p.lat * r) - Math.sin(at * r) * Math.cos(p.lat * r) * Math.cos(d);
    };
    let gLat = Math.max(-75, Math.min(75, Math.max(-30, Math.min(30, cLat)) + north));
    // the Trip and Weather buttons lie over the top of the globe: turn it until the northern airport's name is below them, unless
    // that would put the other one behind the card (LHR to SIN had "LHR" half under Trip, 31 Dec 2026)
    if (underButtons && Platform.OS === 'ios') {
      const two = [path[0], path[path.length - 1]];
      while (gLat < 70 && Math.max(...two.map((p) => up(p, gLat))) > 0.42 && Math.min(...two.map((p) => up(p, gLat + 1))) > -0.52) gLat += 1;
    }
    const globeCam = { coordinates: { latitude: gLat, longitude: cLng }, zoom: Platform.OS === 'ios' ? Math.max(Math.min(halfSafe, wholeGlobe), Math.log2(360 / Math.min(359, 2 * (88 - Math.abs(gLat))))) : 0.6 };
    // following the line: closer in, but not so close the route runs off the screen (Oliver 14 Dec)
    const flyZoom = zoom + 0.8;
    if (!box) return { path, globeCam, flyZoom, cam: { coordinates: { latitude: cLat - (maxLat - minLat) * 0.05, longitude: cLng }, zoom } };
    // move the camera so the route's middle lands in the middle of the box, not of the screen
    // Google's Android map never zooms out past the world filling its longer side in screen pixels (about 3 on a fold), so
    // the shift is worked out at the zoom it really shows (London to New York hid New York behind the list, 25 Dec)
    const shownZoom = Platform.OS === 'ios' ? tileZoom : Math.max(tileZoom, Math.log2((Math.max(width, height) * PixelRatio.get()) / 256));
    const scale = 256 * Math.pow(2, shownZoom);
    const dx = box.x + box.w / 2 - width / 2;
    const dy = box.y + box.h / 2 - height / 2;
    // zoomed out, Apple Maps draws a 3D globe no smaller than about 58% of the screen's height across its radius, so a
    // point on screen moves far fewer degrees than the flat map's maths says (the flat sum turned LHR to BKK to Africa)
    const flatDeg = 360 / scale;
    // (Google's Android map stays flat, so only the flat sum counts there)
    const globeDeg = Platform.OS !== 'ios' ? Infinity : 180 / Math.PI / Math.max(scale / (2 * Math.PI), 0.58 * Math.min(width, height * 1.1));
    // (zoomed in, both sums are the same number bar a rounding crumb, which took London to Dublin 14 degrees too far north)
    const onGlobe = globeDeg < flatDeg * 0.999;
    const degPerPt = onGlobe ? globeDeg : flatDeg;
    // a long flight is wider than a narrow Android screen however far out Google's map goes (Bangkok to London on a folded
    // Pixel had the plane half off the left edge, 28 Dec 2026): the plane stays well inside, and the rest of the line runs off
    let camLng = cLng - dx * degPerPt;
    if (planeLng != null && Platform.OS !== 'ios' && (maxLng - minLng) / flatDeg > box.w * 0.9) {
      const pl = cLng + ((((planeLng - cLng) % 360) + 540) % 360) - 180;
      const px = width / 2 + (pl - camLng) / flatDeg;
      camLng += (px - Math.max(box.x + box.w * 0.35, Math.min(box.x + box.w * 0.65, px))) * flatDeg;
      // (the whole-globe view behind the flight's page looks there too: it shows the same flat map)
      globeCam.coordinates = { latitude: Math.max(-60, Math.min(60, (Math.atan(Math.sinh(my(planeLat) + (dy * 2 * Math.PI) / scale)) * 180) / Math.PI)), longitude: ((camLng + 540) % 360) - 180 };
    }
    const camLat = onGlobe ? cLat + dy * degPerPt : (Math.atan(Math.sinh(my(cLat) + (dy * 2 * Math.PI) / scale)) * 180) / Math.PI;
    // the zoomed-out globe sits the route above the middle (LHR to BKK had London at the top edge): look a little north
    const lift = onGlobe ? (maxLat - minLat) * 0.3 + north : 0;
    return { path, globeCam, flyZoom, cam: { coordinates: { latitude: Math.max(-75, Math.min(75, camLat + lift)), longitude: ((camLng + 540) % 360) - 180 }, zoom } };
  }, [from.lat, from.lng, to.lat, to.lng, width, height, box?.x, box?.y, box?.w, box?.h, north, underButtons, planeLng, planeLat]);

  const bent = plane ? flightLine(path, plane, plane.trail) : null;
  // Apple only knows longitudes up to 180: past that it drew Los Angeles to Sydney as a thick green band (30 Dec 2026)
  const coords = (bent?.path ?? path).map((p) => ({ latitude: p.lat, longitude: Platform.OS === 'ios' ? in180(p.lng) : p.lng }));
  const cut = bent ? bent.cut : progress != null ? Math.max(1, Math.round(progress * (coords.length - 1))) : 0;
  // each stretch is named by what it holds: Apple's map keeps an old line under the same name, so only the stretches that changed
  // are drawn again, and the map itself stays (it was built again, with a flash, each time the plane moved on; 30 Dec 2026).
  // No stretch lies over another, so it never matters which was drawn last
  const named = (id: string, part: typeof coords) => `${id}:${part.length}:${part[0]?.latitude.toFixed(3)},${part[0]?.longitude.toFixed(3)}:${part[part.length - 1]?.latitude.toFixed(3)},${part[part.length - 1]?.longitude.toFixed(3)}`;
  const ahead = coords.slice(cut);
  const lines = [
    ...(ahead.length > 1 ? [{ id: named('fc:all', ahead), coordinates: ahead, color: '#FFFFFF', width: 4.5 }] : []),
    // the flown part in the colour of on time, late or very late; paler where no receiver heard the plane, so only the
    // way it really went is drawn as fact. With no plane heard at all, the whole of it is worked out from the times
    ...(cut > 0
      ? flownParts(cut, bent ? bent.gaps : progress != null && progress < 1 ? [[0, cut]] : []).map((x) => {
          const part = coords.slice(x.from, x.to + 1), c = x.heard ? color : paler(color);
          return { id: `${named('fc:flown', part)}:${c}`, coordinates: part, color: c, width: 5 };
        })
      : []),
  ];
  const ends = [from, to];
  // one map per route, so opening and closing the card glides the camera instead of redrawing the map
  const key = `${width}|${height}|${from.lat},${from.lng}|${to.lat},${to.lng}`;
  // the plane is really heard: look at the plane, closer the nearer it gets to landing (never at a place worked out from times)
  const look = plane ? followView(plane, to) : null;
  const followCam = (() => {
    if (!look) return null;
    const bx = box ?? { x: 0, y: 0, w: width, h: height };
    const cos = Math.max(0.2, Math.cos((look.lat * Math.PI) / 180));
    // points across the open part of the map for that many kilometres
    const tile = Math.max(3, Math.min(11, Math.log2(((Math.min(bx.w, bx.h) / look.kmAcross) * 40075 * cos) / 256)));
    const s = 256 * 2 ** tile, dx = bx.x + bx.w / 2 - width / 2, dy = bx.y + bx.h / 2 - height / 2;
    const m = Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(80, look.lat)) * Math.PI) / 360)) + (dy * 2 * Math.PI) / s;
    const lat = (Math.atan(Math.sinh(m)) * 180) / Math.PI;
    return { coordinates: { latitude: lat, longitude: ((look.lng - (dx * 360) / s + 540) % 360) - 180 }, zoom: Platform.OS === 'ios' ? appleZoomFor(tile, width, height, lat) : tile };
  })();
  const following = !!followCam;
  // moved by hand: the map stays where it was put until another flight is chosen
  const held = useRef<typeof cam | null>(null);
  const route = `${from.lat},${from.lng}|${to.lat},${to.lng}`;
  const heldFor = useRef(route);
  if (heldFor.current !== route) { heldFor.current = route; held.current = null; }
  const target = followCam ?? (isOpen ? cam : globeCam);
  // a new route's map starts where the camera should be
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const firstCam = { current: useMemo(() => (following && held.current) || target, [key]) };
  // our own moves are not a pinch: nothing is read from the map until it has settled after one
  const quietTill = useRef(Date.now() + 3000);
  const move = (c: typeof cam) => {
    quietTill.current = Date.now() + 2500;
    if (Platform.OS === 'ios') Promise.resolve(appleRef.current?.setCameraPosition?.(c)).catch(() => {});
    else Promise.resolve(googleRef.current?.setCameraPosition?.({ ...c, duration: 900 })).catch(() => {});
  };
  const byHand = (e: { zoom?: number; longitudeDelta?: number; latitudeDelta?: number; coordinates?: { latitude?: number; longitude?: number } }) => {
    if (!following || Date.now() <= quietTill.current || typeof e?.zoom !== 'number' || e.coordinates?.latitude == null || e.coordinates.longitude == null) return;
    // Apple says how wide the map is, but takes the side of a square that has to fit in it
    const side = Math.min(e.longitudeDelta ?? 360, e.latitudeDelta ?? 360);
    held.current = { coordinates: { latitude: e.coordinates.latitude, longitude: e.coordinates.longitude }, zoom: Platform.OS === 'ios' && side > 0 && side < 360 ? Math.log2(360 / side) : e.zoom };
  };
  useEffect(() => { onNear?.(following && !isOpen); }, [key, isOpen, onNear, following]);
  const flying = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    flying.current.forEach(clearTimeout);
    flying.current = [];
    if (following && held.current) return;
    // sent twice: Apple Maps drops a move made while it's still settling
    move(target);
    const t = setTimeout(() => move(target), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, following, target.coordinates.latitude, target.coordinates.longitude, target.zoom]);
  // fly the route: the camera follows the line from take-off to landing, then settles on the whole route
  useEffect(() => {
    // the folded screen keeps the whole globe, but still flies the route when a flight opens (Oliver 14 Dec)
    if (!fly) return;
    flying.current.forEach(clearTimeout);
    const n = 7;
    const steps = Array.from({ length: n }, (_, i) => path[Math.round((i / (n - 1)) * (path.length - 1))]);
    const z = Math.max(flyZoom, flyZoomMin);
    // aim south of the point so it shows flyLift points above the middle (Mercator, as the zoomed-in map is flat)
    const aim = (lat: number) => {
      if (!flyLift) return lat;
      const m = Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(80, lat)) * Math.PI) / 360));
      const m2 = m - (flyLift * 2 * Math.PI) / (256 * 2 ** z);
      return Math.max(-80, Math.min(80, (Math.atan(Math.sinh(m2)) * 180) / Math.PI));
    };
    flying.current = steps.map((pt, i) =>
      setTimeout(() => move({ coordinates: { latitude: aim(pt.lat), longitude: ((pt.lng + 540) % 360) - 180 }, zoom: z }), 700 + i * 850)
    );
    flying.current.push(setTimeout(() => move(target), 700 + n * 850 + 300));
    return () => flying.current.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fly]);
  // the airports as the trip planner draws them: a navy tag with a plane and the code (Oliver 14 Dec: the white circles
  // looked odd, make it consistent with the planner)
  const tags = [
    ...ends.map((p, i) => ({ id: `fc:ap:${i}`, p, text: codes?.[i] ? `✈ ${codes[i]}` : '✈', bg: '#0B3B5C' })),
  ];
  const tagItems = useMemo(() => tags.map((t) => ({ id: t.id, name: '', pill: { text: t.text, bg: t.bg } })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tags.map((t) => t.text).join('|')]);
  // the plane rides the line at the very place the colour ends: where it was heard, else where its times put it
  const flying01 = progress != null && progress > 0 && progress < 1;
  const jetAt = plane ?? (flying01 && coords[cut] ? { lat: coords[cut].latitude, lng: coords[cut].longitude } : null);
  const turn = useMemo(() => {
    const at = coords[Math.max(0, cut - 1)], on = coords[Math.min(coords.length - 1, cut + 1)];
    if (!at || !on) return 90;
    const my = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
    const dx = (((on.longitude - at.longitude + 540) % 360) - 180) * (Math.PI / 180), dy = my(on.latitude) - my(at.latitude);
    return (((Math.round((Math.atan2(dx, dy) * 180) / Math.PI / 5) * 5) % 360) + 360) % 360;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cut, key]);
  // "Over the North Sea" lay under the AMS tag and across "United Kingdom": a short route has no room for it, and the card says it
  const over = useMemo(() => {
    const a = coords[0], b = coords[coords.length - 1];
    if (!a || !b) return undefined;
    const x = ((((b.longitude - a.longitude + 540) % 360) - 180) * Math.cos(((a.latitude + b.latitude) * Math.PI) / 360)), y = b.latitude - a.latitude;
    return Math.hypot(x, y) * 111 < 1200 ? undefined : plane?.name;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, plane?.name]);
  const jetItems = useMemo(() => (jetAt ? [{ id: 'fc:plane', name: '', jet: { turn, label: over } }] : []), [!!jetAt, turn, over]);
  const { icons: jetIcons, factory: jetFactory } = useLogoPinIcons(jetItems);
  const { icons: tagIcons, factory: tagFactory } = useLogoPinIcons(tagItems, Platform.OS !== 'ios');
  // where all that is on screen, for the panel that keeps out of its way
  const view = useRef<{ lat: number; lng: number; perPt: number } | null>(null);
  const saidAt = useRef(0);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tellSpots = () => {
    if (!onSpots) return;
    const side = Math.min(width, height);
    const v = view.current ?? { lat: target.coordinates.latitude, lng: target.coordinates.longitude, perPt: Platform.OS === 'ios' ? 360 / 2 ** target.zoom / side : 360 / (256 * 2 ** target.zoom) };
    const put = (c: P) => onScreen(c, v, v.perPt, width, height);
    const step = Math.max(1, Math.floor(coords.length / 60));
    const some = coords.filter((_, i) => i % step === 0 || i === coords.length - 1);
    saidAt.current = Date.now();
    onSpots({ plane: jetAt ? put(jetAt) : null, path: some.map((c) => put({ lat: c.latitude, lng: c.longitude })), at: Math.min(some.length - 1, Math.floor(cut / step)) });
  };
  const tell = useRef(tellSpots);
  useEffect(() => { tell.current = tellSpots; });
  const seeSpots = (e: { zoom?: number; longitudeDelta?: number; coordinates?: { latitude?: number; longitude?: number } }) => {
    if (!onSpots || e?.coordinates?.latitude == null || e.coordinates.longitude == null) return;
    const perPt = Platform.OS === 'ios' ? (e.longitudeDelta ?? 0) / (width + (bleed && (isOpen || bleed.always) ? 2 * bleed.x : 0)) : 360 / (256 * 2 ** (e.zoom ?? 1));
    if (!(perPt > 0)) return;
    view.current = { lat: e.coordinates.latitude, lng: e.coordinates.longitude, perPt };
    // a few times a second while it moves, and once when it stops
    if (later.current) clearTimeout(later.current);
    if (Date.now() - saidAt.current > 300) tell.current();
    else later.current = setTimeout(() => tell.current(), 320);
  };
  useEffect(() => () => { if (later.current) clearTimeout(later.current); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => tell.current(), [key, jetAt?.lat, jetAt?.lng, !!onSpots]);
  // the country you leave and the one you land in, as round flags with their names under the airports (Oliver 15 Dec:
  // "I wanted the flags on the flights"); a domestic flight shows its one flag once, where you land
  const flagEnds = useMemo(() => {
    const out: { id: string; p: P; iso: string }[] = [];
    const isos = (codes || []).map((c) => airportCountry(c) || null);
    ends.forEach((p, i) => {
      const iso = isos[i];
      if (!iso || (i === 0 && isos[1] === iso)) return;
      out.push({ id: `fc:fl:${i}:${iso}`, p, iso });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(codes || []).join('|'), ends.map((e) => `${e.lat},${e.lng}`).join('|')]);
  const flagItems = useMemo(() => flagEnds.map((f) => ({ id: f.id, name: '', flag: { iso: f.iso, emoji: flagEmoji(f.iso), label: flagNames ? countryName(f.iso) : '' } })), [flagEnds, flagNames]);
  const { icons: flagIcons, factory: flagFactory } = useLogoPinIcons(flagItems);
  // (hung under the airport tag: the flag's top a little below the airport)
  const flagMarks = flagEnds.filter((f) => flagIcons[f.id]).map((f) => ({ id: f.id, coordinates: { latitude: f.p.lat, longitude: f.p.lng }, title: countryName(f.iso), text: '', icon: flagIcons[f.id].ref, anchor: { x: 0.5, y: -0.12 } }));
  return (
    <View style={{ width, height, backgroundColor: '#0B0F14' }}>
      {tagFactory}
      {jetFactory}
      {flagFactory}
      {Platform.OS === 'ios' ? (
        <ApplePinMap
          key={key}
          ref={appleRef}
          style={bleed && (isOpen || bleed.always) ? { position: 'absolute', left: -bleed.x, top: -bleed.y, width: width + 2 * bleed.x, height: height + 2 * bleed.y } : StyleSheet.absoluteFill}
          cameraPosition={firstCam.current}
          {...(onTap ? { onMapClick: onTap } : null)}
          onCameraMove={((e: { zoom?: number; longitudeDelta?: number; latitudeDelta?: number; coordinates?: { latitude?: number; longitude?: number } }) => {
            byHand(e);
            seeSpots(e);
            if (typeof e?.zoom === 'number' && Date.now() > quietTill.current) onNear?.(!isOpen && e.zoom > globeCam.zoom + 1.2);
          }) as never}
          colorScheme={'DARK' as never}
          // (without a markers list Apple's map drew no annotations at all: the airport tags never showed either)
          markers={[]}
          // (no title: Apple's map wrote the country's name a second time under the flag)
          annotations={[...flagMarks.map((f) => ({ ...f, title: undefined })), ...(jetAt && jetIcons['fc:plane'] ? [{ id: 'fc:plane', coordinates: { latitude: jetAt.lat, longitude: jetAt.lng }, text: '', icon: jetIcons['fc:plane'].ref, anchor: jetIcons['fc:plane'].anchor }] : []), ...tags.map((t) => ({ id: t.id, coordinates: { latitude: t.p.lat, longitude: t.p.lng }, text: t.text, backgroundColor: t.bg, textColor: '#FFFFFF', anchor: { x: 0.5, y: 0.5 } }))] as never}
          polylines={lines.map((l) => ({ ...l, contourStyle: 'GEODESIC' as never }))}
          properties={{ mapType: 'HYBRID', elevation: 'REALISTIC', pointsOfInterest: { including: [] } } as never}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
        />
      ) : (
        <GoogleMapView
          key={key}
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={firstCam.current}
          {...(onTap ? { onMapClick: onTap } : null)}
          onCameraMove={((e: Parameters<typeof byHand>[0]) => { byHand(e); seeSpots(e); }) as never}
          // the trip planner's map on Android: Google's ordinary map in the app's light or dark (Oliver 14 Dec)
          colorScheme={(dark ? 'DARK' : 'LIGHT') as never}
          properties={{ mapType: 'HYBRID' } as never}
          // Oliver 22 Dec 2026: "a really narrow blue line, not very obvious". Google's Android map takes the width in
          // screen pixels, so 6 was about 2 points on a phone. Points now. White since
          // 25 Dec ("thick white lines would be better for the maps"), with a dark edge so it reads over snow and sand too.
          polylines={[
            { id: 'fc:edge', coordinates: coords, color: 'rgba(6,20,40,0.45)', width: 8 * PixelRatio.get(), geodesic: true },
            ...lines.map((l) => ({ ...l, width: (l.id.startsWith('fc:all') ? 5 : 6) * PixelRatio.get(), geodesic: true })),
          ]}
          markers={[...flagMarks.map((f) => ({ ...f, zIndex: 4 })), ...(jetAt && jetIcons['fc:plane'] ? [{ id: 'fc:plane', coordinates: { latitude: jetAt.lat, longitude: jetAt.lng }, title: plane?.name ?? '', icon: jetIcons['fc:plane'].ref, anchor: jetIcons['fc:plane'].anchor, zIndex: 9 }] : []), ...tags.filter((t) => tagIcons[t.id]).map((t) => ({ id: t.id, coordinates: { latitude: t.p.lat, longitude: t.p.lng }, title: t.text, icon: tagIcons[t.id].ref, anchor: { x: 0.5, y: 0.5 }, zIndex: 5 }))] as never}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false } as never}
        />
      )}
    </View>
  );
}
