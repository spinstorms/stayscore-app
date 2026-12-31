import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GoogleMapView } from './map/GoogleMap';
import { airportByCode, airportCountry } from '../lib/airports';
import { decodeRings } from '../lib/countryAt';
import { COUNTRY_SHAPES } from '../lib/countryShapes';
import { selectionTick } from '../lib/haptics';
import { countryWindow } from '../lib/mapPicture';
import { countryName, flagEmoji } from '../lib/regionFlags';
import { distKm, smoothFlightPath } from '../lib/flightPath';
import { Text } from '../lib/TText';
import type { FlightItem } from './FlightsScreen';
import { useLogoPinIcons } from './LogoPinIcons';
import ApplePinMap from './map/ApplePinMap';

/**
 * How far above (plus) or below (minus) the middle a place stands on Apple's globe, on a card that is wider than tall, as a
 * part of the card's height; null round the back. The camera is about 3.5 globe radii from the middle, so it sees less than
 * half the globe (measured on an iPhone, 31 Dec 2026).
 */
const upOnGlobe = (p: { lat: number; lng: number }, camLat: number, camLng: number): number | null => {
  const R = Math.PI / 180;
  const d = (p.lng - camLng) * R;
  const facing = Math.sin(camLat * R) * Math.sin(p.lat * R) + Math.cos(camLat * R) * Math.cos(p.lat * R) * Math.cos(d);
  if (facing < 0.3) return null;
  return (1.865 * (Math.cos(camLat * R) * Math.sin(p.lat * R) - Math.sin(camLat * R) * Math.cos(p.lat * R) * Math.cos(d))) / (3.54 - facing);
};

/**
 * Passport: a live globe with every route you've flown or booked (Oliver 13 Dec: "the other half of the screen should
 * open up with a globe with all of the places that you've flown to ... that should be a live map"). Satellite
 * globe, one line per route, a code on each airport. Follows the year picked in the Passport.
 */
export default function PassportGlobe({ flights, dark, height, edge, covered = 0, beside = 0, onNear, onTap, onFreeCorner }: { /** which top corner has no flag in it, for the full-screen button */ onFreeCorner?: (side: 'left' | 'right') => void; /** a tap on the empty map */ onTap?: () => void; /** true while the map is flown in to one country */ onNear?: (near: boolean) => void; flights: FlightItem[]; dark: boolean; height?: number; edge?: boolean; /** Android: how much of the bottom a card hides, so the map centres above it */ covered?: number; /** Android, open screens: how much of the left a list hides */ beside?: number }) {
  const [landscape, setLandscape] = useState<boolean | null>(null);
  const { width: winW, height: winH } = useWindowDimensions();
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
    const R = Math.PI / 180;
    // then the middle of the area they cover, not of the airports: ten airports in Asia and one in London put London on
    // the very edge (Oliver 25 Dec, folded Duo: "not centered"). Steps towards the farthest one, smaller each time. A year
    // right round the world has no such middle: that keeps facing where most of the airports are.
    const c = [x, y, z];
    const unit = pts.map((q) => [Math.cos(q.lat * R) * Math.cos(q.lng * R), Math.cos(q.lat * R) * Math.sin(q.lng * R), Math.sin(q.lat * R)]);
    let least = 1;
    for (let i = 0; i < 300 && unit.length; i++) {
      const m = Math.hypot(c[0], c[1], c[2]) || 1;
      for (let k = 0; k < 3; k++) c[k] /= m;
      let far = c;
      least = 2;
      for (const v of unit) {
        const dot = v[0] * c[0] + v[1] * c[1] + v[2] * c[2];
        if (dot < least) { least = dot; far = v; }
      }
      const step = 0.5 / (i + 2);
      for (let k = 0; k < 3; k++) c[k] += (far[k] - c[k]) * step;
    }
    if (unit.length && least > Math.cos(65 * R)) [x, y, z] = c;
    const lat = pts.length ? (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI : 20;
    const lng = pts.length ? (Math.atan2(y, x) * 180) / Math.PI : 20;
    // zoom out until the farthest airport fits: far-flung routes show the whole globe
    // nobody's flights yet: the whole globe
    let spread = pts.length ? 0 : 180;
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
    // A map wider than it is tall (open Duo, iPad on its side): Apple stretches the span sideways to fill it, and past
    // about 130 degrees it drops the region and shows the Americas (23 Dec, London to Bali). 104 draws the same globe.
    const widest = Math.log2(360 / Math.min(landscape ? 104 : 359, 2 * (84 - Math.abs(cLat))));
    const want = spread > 25 ? (Platform.OS === 'ios' ? widest : 0.5) : spread > 10 ? 2.5 : 3.5;
    const zoom = Platform.OS === 'ios' ? Math.max(want, widest) : want;
    let camLng = lng;
    let camZoom = zoom;
    let camLat = cLat;
    if (Platform.OS === 'android' && edge && pts.length) {
      // Google's Android map can't zoom out past the world filling the longer side in screen pixels, so on a phone or
      // beside a list there is room for only part of a far-flung year: show the part with the most airports, in the middle of that space
      // (contentPadding.start moves the camera twice over, so the shift is worked out here)
      const world = 256 * Math.pow(2, Math.max(zoom, Math.log2((Math.max(winW, winH) * PixelRatio.get()) / 256)));
      const room = Math.min(359, (360 * (winW - beside) * 0.85) / world);
      let best = { n: 0, mid: lng };
      for (const a of pts) {
        const east = pts.map((q) => (q.lng - a.lng + 360) % 360).filter((d) => d <= room);
        if (east.length > best.n) best = { n: east.length, mid: a.lng + Math.max(...east) / 2 };
      }
      // contentPadding (it keeps Google's name above the panel) moves the map up twice as far as it should: half of it back
      const my = Math.asinh(Math.tan(cLat * R)) + (covered * Math.PI) / world;
      camLat = Math.min(80, Math.atan(Math.sinh(my)) / R);
      camLng = ((best.mid - ((beside / 2) * 360) / world + 540) % 360) - 180;
    }
    if (Platform.OS === 'ios' && landscape && !edge && height && spread > 25) {
      // a year round the world faces its middle, which left Australia's flag cut in half on Apple's "Legal" link (31 Dec
      // 2026): the globe tips up or down, as little as it can, until every flag on this side has room
      const by = new Map<string, { lat: number; lng: number; n: number }>();
      for (const [code, p] of ap) {
        const iso = airportCountry(code);
        if (!iso) continue;
        const o = by.get(iso) ?? { lat: 0, lng: 0, n: 0 };
        by.set(iso, { lat: o.lat + p.lat, lng: o.lng + p.lng, n: o.n + 1 });
      }
      const flags = [...by.values()].map((o) => ({ lat: o.lat / o.n, lng: o.lng / o.n }));
      const front = flags.filter((q) => upOnGlobe(q, cLat, lng) !== null);
      let best = Infinity;
      for (let la = -31; la <= 31; la += 1) for (let turn = -30; turn <= 30; turn += 2) {
        let out = 0;
        for (const q of front) {
          const up = upOnGlobe(q, la, lng + turn);
          // never by turning another flag out of sight
          if (up === null) { out += 1000; continue; }
          const y = up * height;
          // 30 points for the flag itself; under it Apple's logo and Legal link too
          out += Math.max(0, y - (height / 2 - 30)) + Math.max(0, -y - (height / 2 - 44));
        }
        const cost = out * 100 + Math.abs(la - cLat) + Math.abs(turn);
        if (cost < best) { best = cost; camLat = la; camLng = ((lng + turn + 540) % 360) - 180; }
      }
    }
    if (Platform.OS === 'android' && !edge && height && pts.length && spread > 25) {
      // the card in the Passport is smaller still: London to Cape Town showed a line over the desert and no flag. It
      // stands over the most airports that fit together, and between equals over a place you went to, not home
      const world = 256 * Math.pow(2, Math.log2((Math.max(winW, winH) * PixelRatio.get()) / 256));
      const across = Math.min(359, (360 * winW * 0.7) / world);
      const down = across * Math.min(1, (height * 0.7) / (winW * 0.7));
      const away = (a: number, b: number) => ((a - b + 540) % 360) - 180;
      let group: typeof pts = [];
      // around each airport, and around halfway between any two: Bangkok and Bali both fit, but not from either of them
      for (const [i, a] of pts.entries()) for (const b of pts.slice(0, i + 1)) {
        const c = { lat: (a.lat + b.lat) / 2, lng: a.lng + away(b.lng, a.lng) / 2 };
        const near = pts.filter((q) => Math.abs(away(q.lng, c.lng)) <= across / 2 && Math.abs(q.lat - c.lat) <= down / 2);
        if (near.length > group.length || (a === b && near.length === group.length)) group = near;
      }
      // asked for less than Google can show, the map drew itself near the equator first
      camZoom = Math.log2(world / 256);
      const o = group[0];
      // halfway between the outermost, not their average: three airports in Indonesia pushed Thailand's flag off the top
      const half = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
      camLat = Math.max(-70, Math.min(70, half(group.map((q) => q.lat))));
      camLng = ((o.lng + half(group.map((q) => away(q.lng, o.lng))) + 540) % 360) - 180;
    }
    return { lines, airports: [...ap.entries()], cam: { coordinates: { latitude: camLat, longitude: camLng }, zoom: camZoom } };
  }, [flights, landscape, beside, covered, edge, height, winW, winH]);

  // one round flag per country you flew to or from, in the middle of its airports, with the country's name under it
  // (Oliver 15 Dec, from Tripsy's visited-countries globe)
  const countries = useMemo(() => {
    const by = new Map<string, { lat: number; lng: number; n: number }>();
    for (const [code, p] of airports) {
      const iso = airportCountry(code);
      if (!iso) continue;
      const c = by.get(iso) || { lat: 0, lng: 0, n: 0 };
      c.lat += p.lat; c.lng += p.lng; c.n += 1;
      by.set(iso, c);
    }
    // most flown first
    const times = new Map<string, number>();
    for (const f of flights) for (const iso of [airportCountry(f.leg.fromCode), airportCountry(f.leg.toCode)]) if (iso) times.set(iso, (times.get(iso) ?? 0) + 1);
    return [...by.entries()]
      .map(([iso, c]) => ({ iso, lat: c.lat / c.n, lng: c.lng / c.n }))
      .sort((a, b) => (times.get(b.iso) ?? 0) - (times.get(a.iso) ?? 0));
  }, [airports, flights]);
  // names under the flags while there are few enough to read; past that small flags on their own, and where countries
  // crowd together (Europe) the ones you fly to most (Oliver 25 Dec: "we should have country flags on the passport";
  // they used to vanish past 8 countries). Every flag is in the row on the flight log.
  const named = countries.length <= 8 && lines.length <= 14;
  // how far each place is from the middle of Apple's card, in points (0 on any other map, or round the back)
  const fromMiddle = useMemo(() => (c: { lat: number; lng: number }) => (
    Platform.OS === 'ios' && landscape && !edge && height ? (upOnGlobe(c, cam.coordinates.latitude, cam.coordinates.longitude) ?? 0) * height : 0
  ), [landscape, edge, height, cam]);
  const flagged = useMemo(() => {
    if (named) return countries;
    const kept: typeof countries = [];
    // one that the card's edge would slice through is left to the row of flags too
    const whole = (c: (typeof countries)[number]) => !height || Math.abs(fromMiddle(c)) < height / 2 - 16;
    for (const c of countries) if (whole(c) && kept.every((k) => distKm(k, c) > 950)) kept.push(c);
    return kept;
  }, [countries, named, fromMiddle, height]);
  // a name stands over its flag where the next country's flag would cover it ("Thaila", with Indonesia's flag on the end)
  const above = useMemo(() => {
    const world = 256 * Math.pow(2, cam.zoom ?? 0);
    const perDeg = Platform.OS === 'ios' ? Math.max(2.2, ((height || winH) * Math.pow(2, cam.zoom ?? 0)) / 360) : world / 360;
    const gap = (a: (typeof flagged)[number], b: (typeof flagged)[number]) => ({
      x: Math.abs(((b.lng - a.lng + 540) % 360) - 180) * perDeg * (Platform.OS === 'ios' ? Math.cos((a.lat * Math.PI) / 180) : 1),
      down: (a.lat - b.lat) * perDeg,
    });
    const hits = (c: (typeof flagged)[number], way: 1 | -1) => flagged.some((k) => {
      if (k === c) return false;
      const g = gap(c, k);
      return g.x < countryName(c.iso).length * 4.5 + 22 && g.down * way > 0 && g.down * way < 66;
    });
    // near the foot of the card the name goes over the flag too, clear of Apple's Legal link
    const low = (c: (typeof flagged)[number]) => !!height && -fromMiddle(c) > height / 2 - 68;
    // and never over a flag at the top, where the card's edge would cut the name off
    const high = (c: (typeof flagged)[number]) => !!height && fromMiddle(c) > height / 2 - 48;
    return new Set(named ? flagged.filter((c) => !high(c) && (hits(c, 1) || low(c)) && !hits(c, -1)).map((c) => c.iso) : []);
  }, [flagged, named, cam, height, winH, fromMiddle]);
  // an airport right under its country's flag needs no tag of its own: its ends stuck out behind the flag (Oliver's
  // Pixel Fold, 25 Dec)
  // Android's tags are as wide as a flag: from far out they stood on it, so there they wait until you tap the flag
  const [inside, setInside] = useState(false);
  const reach = Platform.OS === 'ios' || inside ? 90 : Math.max(90, (40 / ((256 * Math.pow(2, cam.zoom ?? 0)) / 360)) * 111);
  const tagged = useMemo(() => airports.filter(([, p]) => !flagged.some((c) => distKm(c, p) < reach)), [airports, flagged, reach]);
  // Android: the planner's navy plane tags, not Google's red pins (Oliver 14 Dec, Pixel Fold); the flags on both
  const tagItems = useMemo(
    () => [
      ...(Platform.OS !== 'ios' ? tagged.map(([code]) => ({ id: `pp:ap:${code}`, name: '', pill: { text: `✈ ${code}`, bg: '#0B3B5C' } })) : []),
      ...flagged.map((c) => ({ id: `pp:fl:${c.iso}`, name: '', flag: { iso: c.iso, emoji: flagEmoji(c.iso), label: named ? countryName(c.iso) : '', above: above.has(c.iso) } })),
    ],
    [tagged, flagged, named, above],
  );
  const { icons: tagIcons, factory: tagFactory } = useLogoPinIcons(tagItems);
  const flagMarkers = flagged
    .filter((c) => tagIcons[`pp:fl:${c.iso}`])
    .map((c) => { const ic = tagIcons[`pp:fl:${c.iso}`]; return { id: `pp:fl:${c.iso}`, coordinates: { latitude: c.lat, longitude: c.lng }, title: countryName(c.iso), icon: ic.ref, anchor: ic.anchor, showCallout: false }; });
  // the full-screen button stood on the United States' flag: it takes the top corner with no flag in it
  const freeCorner = useMemo(() => {
    const R = Math.PI / 180;
    const { latitude: la, longitude: lo } = cam.coordinates;
    const taken = { left: 0, right: 0 };
    for (const c of flagged) {
      const d = (c.lng - lo) * R;
      if (Math.sin(la * R) * Math.sin(c.lat * R) + Math.cos(la * R) * Math.cos(c.lat * R) * Math.cos(d) < 0) continue; // round the back
      const x = Math.cos(c.lat * R) * Math.sin(d);
      const y = Math.cos(la * R) * Math.sin(c.lat * R) - Math.sin(la * R) * Math.cos(c.lat * R) * Math.cos(d);
      if (y > 0.1 && Math.abs(x) > 0.25) taken[x > 0 ? 'right' : 'left'] = Math.max(taken[x > 0 ? 'right' : 'left'], Math.abs(x) + y);
    }
    return taken.right > 0 && taken.left < taken.right ? 'left' : 'right';
  }, [flagged, cam]);
  useEffect(() => { onFreeCorner?.(freeCorner); }, [freeCorner, onFreeCorner]);
  // tap a flag and the globe flies in to that country, tap it again and it flies back out (Oliver, 27 Dec 2026)
  const map = useRef<{ setCameraPosition: (c: object) => Promise<void> } | null>(null);
  const near = useRef<string | null>(null);
  const filled = useRef(false);
  const born = useRef(Date.now());
  const tell = (on: boolean) => { filled.current = on; setInside(on); onNear?.(on); };
  // another year, another globe (by its value: the list is a new one on every draw)
  const camKey = JSON.stringify(cam);
  // the map takes a new object as an order to go back there, so it keeps the same one until the place really changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const home = useMemo(() => cam, [camKey]);
  useEffect(() => { near.current = null; filled.current = false; setInside(false); onNear?.(false); }, [camKey, onNear]);
  const flyTo = (id?: string) => {
    if (!id?.startsWith('pp:fl:')) return;
    const iso = id.slice(6);
    selectionTick();
    if (near.current === iso) {
      near.current = null;
      tell(false);
      map.current?.setCameraPosition({ ...cam, duration: 900 }).catch(() => undefined);
      return;
    }
    near.current = iso;
    tell(true);
    const mine = airports.filter(([code]) => airportCountry(code) === iso).map(([, p]) => p);
    const span = Math.max(4, 0.65 * countryWindow(decodeRings({ [iso]: COUNTRY_SHAPES[iso] ?? '' }).filter((r) => r.pts.length > 4), iso, mine).s * 360);
    const lat = mine.reduce((n, p) => n + p.lat, 0) / mine.length, lng = mine.reduce((n, p) => n + p.lng, 0) / mine.length;
    const zoom = Platform.OS === 'ios' ? Math.log2(360 / Math.min(60, span)) : Math.log2((360 * Math.min(winW - beside, winH)) / 256 / Math.min(60, span));
    // Google centres on the whole screen, so the flag is moved to the middle of the part you can see, as for the whole trip above
    const world = 256 * Math.pow(2, zoom);
    const to = Platform.OS === 'ios' ? { latitude: lat, longitude: lng } : { latitude: (Math.atan(Math.sinh(Math.asinh(Math.tan((lat * Math.PI) / 180)) + (covered * Math.PI) / world)) * 180) / Math.PI, longitude: ((lng - (beside * 180) / world + 540) % 360) - 180 };
    map.current?.setCameraPosition({ coordinates: to, zoom, duration: 900 }).catch(() => undefined);
  };
  const style = [styles.wrap, edge ? { flex: 1, borderRadius: 0 } : height ? { height } : { flex: 1 }];
  // filling a screen, the globe itself shows with no flights on it (it was a plain beige box on a new phone, 26 Dec 2026)
  if (!airports.length && !edge) {
    return (
      <View style={[style, { alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? '#0B0F14' : '#E9E2D8' }]}>
        <Text style={{ color: dark ? '#FFFFFF' : '#1B1A17', fontWeight: '800' }}>Your flights show here on the globe</Text>
      </View>
    );
  }
  return (
    <View style={style} onLayout={(e) => {
      // filling the screen while flown in is not a new shape to start again from: that sent it back to the whole globe
      if (!filled.current) setLandscape(e.nativeEvent.layout.width > e.nativeEvent.layout.height);
    }}>
      {tagFactory}
      {Platform.OS === 'ios' && landscape === null ? null : Platform.OS === 'ios' ? (
        <ApplePinMap
          ref={map as never}
          onAnnotationClick={(a) => flyTo(a.id)}
          // pinched in by hand the map is flat too, and needs the whole screen just the same
          {...(onTap ? { onMapClick: onTap } : null)}
          onCameraMove={((e: { zoom?: number }) => {
            if (!near.current && Date.now() > born.current + 3000 && typeof e?.zoom === 'number' && filled.current !== e.zoom > cam.zoom + 1.2) tell(!filled.current);
          }) as never}
          key={`${cam.zoom}|${lines.map((l) => l.id).join("|")}`}
          style={StyleSheet.absoluteFill}
          cameraPosition={home}
          colorScheme={'DARK' as never}
          markers={[]}
          // Apple's map takes pictures as annotations (markers draw its own red pin)
          annotations={flagMarkers.map((m) => ({ id: m.id, coordinates: m.coordinates, text: '', icon: m.icon, anchor: m.anchor })) as never}
          // thin pale arcs and small dots, calm on the satellite globe (no code labels crowding Asia)
          circles={airports.map(([code, p]) => ({ id: `pp:ap:${code}`, center: { latitude: p.lat, longitude: p.lng }, radius: named ? 45000 : 60000, color: '#B9D7FF', lineColor: '#FFFFFF', lineWidth: 2 }))}
          // Flighty's Passport: a soft wide glow under a bright line on every route
          polylines={[
            ...lines.map((l) => ({ ...l, id: `${l.id}:glow`, color: 'rgba(170,205,255,0.28)', width: 11, contourStyle: 'GEODESIC' as never })),
            ...lines.map((l) => ({ ...l, color: '#FFFFFF', width: 4.5, contourStyle: 'GEODESIC' as never })),
          ]}
          properties={{ mapType: 'HYBRID', elevation: 'REALISTIC', pointsOfInterest: { including: [] } } as never}
          uiSettings={{ compassEnabled: false, scaleBarEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false } as never}
        />
      ) : (
        <GoogleMapView
          {...(onTap ? { onMapClick: onTap } : null)}
          ref={map as never}
          onMarkerClick={(m) => flyTo(m.id)}
          // a new screen size (folding or opening the phone) draws a new map: a change of contentPadding on a live one
          // drags its camera along, and opening a fold left the map over the Antarctic (25 Dec)
          key={`${winW}|${cam.zoom}|${lines.map((l) => l.id).join("|")}`}
          style={StyleSheet.absoluteFill}
          cameraPosition={home}
          // the trip planner's map on Android: Google's ordinary map in the app's light or dark (Oliver 14 Dec)
          colorScheme={(dark ? 'DARK' : 'LIGHT') as never}
          properties={{ mapType: 'HYBRID' } as never}
          markers={[...tagged.filter(([code]) => tagIcons[`pp:ap:${code}`]).map(([code, p]) => ({ id: `pp:ap:${code}`, coordinates: { latitude: p.lat, longitude: p.lng }, title: code, icon: tagIcons[`pp:ap:${code}`].ref, anchor: { x: 0.5, y: 0.5 } })), ...flagMarkers] as never}
          // thick white lines in light and dark: the map is a satellite picture either way, and navy vanished on the sea
          // (Oliver 25 Dec, Pixel Fold: "thick white lines would be better"). The dark edge keeps them clear over snow.
          polylines={[
            ...lines.map((l) => ({ ...l, id: `${l.id}:glow`, color: 'rgba(6,20,40,0.45)', width: 9 * PixelRatio.get(), geodesic: true })),
            ...lines.map((l) => ({ ...l, color: '#FFFFFF', width: 5.5 * PixelRatio.get(), geodesic: true })),
          ]}
          contentPadding={covered ? { bottom: covered } : undefined}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, mapToolbarEnabled: false, zoomControlsEnabled: false } as never}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 26, overflow: 'hidden', backgroundColor: '#0B0F14' },
});
