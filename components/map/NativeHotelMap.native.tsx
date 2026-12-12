import Constants from 'expo-constants';
import { useImage } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { useThemeColors } from '../../lib/theme';
import { plateBoxFor, useLogoPinIcons, type LogoPinItem } from '../LogoPinIcons';
import { clusterHotels, type HotelClusterBubble, type HotelScorePin } from '../../lib/mapCluster';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppleCameraFix } from './useAppleCameraFix';
import { mapKitSafeArea } from './MapKitSafeProbe';
import { currentMapBottomInset } from '../../lib/widgetSync';
import {
  appleCameraForView,
  cameraFor,
  cameraForView,
  latOf,
  lngOf,
  mx,
  my,
  shiftForCover,
  type HotelMapProps,
  type MapBounds,
  type MapStyleMode,
  type NativeHotelMapHandle,
  type PinKind,
} from './types';

// Apple Maps through expo-maps needs iOS 17+ (the app itself supports 16.4+)
const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;
const googleKey = (
  Constants.expoConfig?.android as { config?: { googleMaps?: { apiKey?: string } } } | undefined
)?.config?.googleMaps?.apiKey;

/**
 * The phone's own map: Apple Maps on iPhone (no setup), Google Maps on Android once a
 * Google Maps key is in app.json (android.config.googleMaps.apiKey). Without a key Android
 * falls back to the built-in dot map.
 */

/** Screen area around a camera, padded by one screen each way and snapped to a grid so small pans don't rebuild pins. Null = no culling (zoomed out / across the date line). */
function paddedViewBox(lat: number, lng: number, zoom: number, latDelta?: number, lngDelta?: number): MapBounds | null {
  if (!(zoom >= 4.8)) return null;
  const latSpan = latDelta && latDelta > 0 ? latDelta : 180 / Math.pow(2, Math.max(1, zoom));
  const lngSpan = lngDelta && lngDelta > 0 ? lngDelta : 360 / Math.pow(2, Math.max(1, zoom));
  const step = Math.max(latSpan, lngSpan) / 2;
  const snap = (v: number) => Math.round(v / step) * step;
  const cLat = snap(lat);
  const cLng = snap(lng);
  const minLng = cLng - lngSpan * 1.5;
  const maxLng = cLng + lngSpan * 1.5;
  if (minLng < -180 || maxLng > 180) return null;
  return {
    minLat: Math.max(-90, cLat - latSpan * 1.5),
    maxLat: Math.min(90, cLat + latSpan * 1.5),
    minLng,
    maxLng,
  };
}

export const nativeMapAvailable = IOS || process.env.EXPO_OS === 'android' || Boolean(googleKey);

const PIN_ANDROID = { maxWidth: 44, maxHeight: 44 };
const PIN_SRC = IOS
  ? {
      ours: require('../../assets/images/pins/dot-ours.png'),
      global: require('../../assets/images/pins/dot-global.png'),
      saved: require('../../assets/images/pins/dot-saved.png'),
    }
  : {
      ours: require('../../assets/images/pins/dot-ours-android.png'),
      global: require('../../assets/images/pins/dot-global-android.png'),
      saved: require('../../assets/images/pins/dot-saved-android.png'),
    };
const PIN_OPTS = IOS ? undefined : PIN_ANDROID;

function resolveStyle(mapStyle?: MapStyleMode, satellite?: boolean): MapStyleMode {
  if (mapStyle) return mapStyle;
  return satellite === false ? 'standard' : 'hybrid';
}

export const NativeHotelMap = forwardRef<NativeHotelMapHandle, HotelMapProps>(
  function NativeHotelMap(
    {
      hotels,
      selectedId,
      onSelect,
      colorFor,
      bounds,
      initialCamera: persistedCamera,
      onCameraMove,
      scoreFor,
      mapStyle,
      satellite,
      pinKind,
      showUserLocation,
      coverInsets,
      places,
      onPlacePress,
    },
    ref
  ) {
    const { width: winW, height: winH } = useWindowDimensions();
    const coverRef = useRef(coverInsets);
    coverRef.current = coverInsets;
    // the map fills the screen, so the window's safe area is the part Apple's map keeps clear (see appleCameraForView)
    const safeInsets = useSafeAreaInsets();
    const safeRef = useRef(safeInsets);
    safeRef.current = safeInsets;
    // HIG Maps: the map follows Light/Dark like the rest of the app (our white logo plates read on both)
    const { isDark: mapDark } = useThemeColors();
    const appleRef = useRef<AppleMaps.MapView | null>(null);
    const googleRef = useRef<GoogleMaps.MapView | null>(null);
    const mountedRef = useRef(true);
    React.useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
      };
    }, []);

    const startCam = useRef(
      persistedCamera
        ? {
            coordinates: {
              latitude: persistedCamera.latitude,
              longitude: persistedCamera.longitude,
            },
            zoom: persistedCamera.zoom,
          }
        : cameraFor(bounds)
    ).current;

    const [quantizedZoom, setQuantizedZoom] = useState<number>(
      Math.round((startCam.zoom ?? 2) * 2) / 2
    );
    const currentZoomRef = useRef<number>(startCam.zoom ?? 2);
    // where the map last came to rest (MapKit's own centre), to tell which plates would sit under the top bar
    const [restCam, setRestCam] = useState<{ lat: number; lng: number; zoom: number } | null>(null);
    // Visible area (padded, snapped to a coarse grid) so we only build pins near the screen.
    // Without this, zooming in turned all ~4,000 hotels into individual native annotations.
    const [viewBox, setViewBox] = useState<MapBounds | null>(() =>
      paddedViewBox(startCam.coordinates.latitude, startCam.coordinates.longitude, startCam.zoom ?? 2)
    );
    const updateViewBox = useCallback(
      (lat: number, lng: number, zoom: number, latDelta?: number, lngDelta?: number) => {
        const next = paddedViewBox(lat, lng, zoom, latDelta, lngDelta);
        setViewBox((prev) =>
          prev && next &&
          prev.minLat === next.minLat && prev.maxLat === next.maxLat &&
          prev.minLng === next.minLng && prev.maxLng === next.maxLng
            ? prev
            : next
        );
      },
      []
    );
    const styleMode = resolveStyle(mapStyle, satellite);
    // Apple's map puts the camera's centre in the middle of its own safe area (the sheet's Legal inset moves it up), so
    // a fit landed high and the pins bunched under the top bar (QA 12 Dec, shots 22/23): measure that offset after each
    // move and aim every camera by it, sending the last one again once it is known
    const fix = useAppleCameraFix(winW);
    const lastAimRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null);

    const setCamera = useCallback(
      (lat: number, lng: number, zoom: number, duration = 700) => {
        if (!mountedRef.current) return;
        currentZoomRef.current = zoom;
        setQuantizedZoom(Math.round(zoom * 2) / 2);
        updateViewBox(lat, lng, zoom);
        const coords = { latitude: lat, longitude: lng };
        try {
          if (IOS) {
            lastAimRef.current = { lat, lng, zoom };
            const cam = fix.adjust({ coordinates: coords, zoom });
            fix.markSent(cam);
            Promise.resolve(
              appleRef.current?.setCameraPosition(cam)
            ).catch(() => {});
          } else {
            Promise.resolve(
              googleRef.current?.setCameraPosition({ coordinates: coords, zoom, duration })
            ).catch(() => {});
          }
        } catch {
          // Ignore native view tag race when map unmounts during tab/fold switch
        }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [updateViewBox]
    );
    // MapKit puts the camera's centre in the middle of its safe area, not of the view, and our sheet's bottom inset
    // (setMapBottomInset, kept clear for Apple's Legal mark) is part of that safe area: with the stays sheet up the
    // centre sat ~200 pt above the middle, so a hotel aimed at the gap between the bars landed under the top bar (QA 12
    // Dec, shot 22). MapKit reports the same centre back, so it can't be measured: work it out. Takes a camera aimed at
    // the view's middle and gives the one that puts that point there.
    const forMapKit = useCallback(
      (lat: number, lng: number, zoom: number) => {
        if (!IOS) return { lat, lng };
        // the screen's own safe area (it has the tab bar), as MapKit sees it (MapKitSafeProbe)
        const s = { ...safeRef.current, ...(mapKitSafeArea() ?? {}) };
        const dy = (s.top - s.bottom - currentMapBottomInset()) / 2;
        const dx = (s.left - s.right) / 2;
        const world = Math.max(320, Math.min(winW, winH)) * Math.pow(2, zoom);
        const y = Math.max(0.001, Math.min(0.999, my(lat) + dy / world));
        const x = mx(lng) + dx / world;
        return { lat: latOf(y), lng: lngOf(((x % 1) + 1) % 1) };
      },
      [winW, winH]
    );
    // the offset changed: send the last camera we aimed again, now aimed right (only within a moment of aiming it)
    const aimedAtRef = useRef(0);
    React.useEffect(() => {
      const a = lastAimRef.current;
      if (!IOS || !a || fix.version === 0 || Date.now() - aimedAtRef.current > 4000) return;
      const cam = fix.adjust({ coordinates: { latitude: a.lat, longitude: a.lng }, zoom: a.zoom });
      fix.markSent(cam);
      Promise.resolve(appleRef.current?.setCameraPosition(cam)).catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fix.version]);

    // Apple's zoom z shows 360 / 2^z degrees across the map's shorter side, Google's 256-point tiles far less: the
    // slide clear of the panels is worked out at the tile zoom with the same on-screen scale (it slid ~1.7x too far)
    const shiftZoom = useCallback(
      (z: number) => (IOS ? z + Math.log2(Math.max(320, Math.min(winW, winH)) / 256) : z),
      [winW, winH]
    );

    useImperativeHandle(
      ref,
      () => ({
        flyToBounds(nextBounds: MapBounds, opts?: { exact?: boolean }) {
          // fit into the part of the map our panels leave open (never under the side panel or the sheet), with room
          // for the logo plates: a plate stands ~76 pt above its hotel and is ~140 pt wide, and Apple's Legal label
          // sits just above the sheet (QA 12 Dec, shot 22: plates over the top bar and the Legal label)
          const c0 = coverRef.current ?? { top: 0, right: 0, bottom: 0, left: 0 };
          const cover = { top: c0.top + 76, right: c0.right + 70, bottom: c0.bottom + 26, left: c0.left + 70 };
          aimedAtRef.current = Date.now();
          // iPhone always uses Apple's own zoom (Google's tile zoom showed Apple maps ~1.7x too close, pushing the
          // edge hotels under the bars); the centre is aimed at the view's middle and useAppleCameraFix moves it to
          // where MapKit really puts it
          const view = cameraForView(nextBounds, winW, winH, cover, opts?.exact ? 16 : 15);
          const target = IOS
            ? { ...view, zoom: appleCameraForView(nextBounds, winW, winH, cover, opts?.exact ? 16 : 15, safeRef.current).zoom }
            : view;
          const m = forMapKit(target.coordinates.latitude, target.coordinates.longitude, target.zoom);
          setCamera(m.lat, m.lng, target.zoom, 700);
        },
        flyToHotel(hotel, zoom = 14.5) {
          aimedAtRef.current = Date.now();
          const c = shiftForCover(hotel.lat, hotel.lng, shiftZoom(zoom), coverRef.current);
          const m = forMapKit(c.coordinates.latitude, c.coordinates.longitude, zoom);
          setCamera(m.lat, m.lng, zoom, 800);
        },
        flyToCoordinates(latitude: number, longitude: number, zoom: number) {
          aimedAtRef.current = Date.now();
          const c = shiftForCover(latitude, longitude, shiftZoom(zoom), coverRef.current);
          const m = forMapKit(c.coordinates.latitude, c.coordinates.longitude, zoom);
          setCamera(m.lat, m.lng, zoom, 650);
        },
      }),
      [setCamera, winW, winH, shiftZoom]
    );

    const pinOurs = useImage(PIN_SRC.ours, PIN_OPTS);
    const pinGlobal = useImage(PIN_SRC.global, PIN_OPTS);
    const pinSaved = useImage(PIN_SRC.saved, PIN_OPTS);

    const resolvePinKind = useCallback(
      (h: (typeof hotels)[number]): PinKind => (pinKind ? pinKind(h) : 'global'),
      [pinKind]
    );

    const resolveScore = useCallback(
      (h: (typeof hotels)[number]): number | null => (scoreFor ? scoreFor(h) : null),
      [scoreFor]
    );

    const iconForKind = useCallback(
      (k: PinKind) => (k === 'ours' ? pinOurs : k === 'saved' ? pinSaved : pinGlobal) ?? undefined,
      [pinOurs, pinGlobal, pinSaved]
    );

    // screen points per degree for the overlap clustering: Apple's zoom fits a 360 / 2^zoom degree square into the
    // map (so it scales with the map's height), Google's is the 256-point tile zoom
    const degPerPx = IOS ? 360 / (Math.pow(2, quantizedZoom) * Math.max(320, Math.min(winW, winH))) : 360 / (256 * Math.pow(2, quantizedZoom));
    // each hotel's own plate size (a 7:1 logo makes a 200 pt plate), so no two plates ever overlap; zoomed out the
    // pins are the small % pills
    const boxFor = useCallback(
      (h: (typeof hotels)[number], selected: boolean) =>
        quantizedZoom < 5
          ? { w: 50, up: 14, down: 14 }
          : plateBoxFor({ id: h.id, brand: h.brand, name: h.name, pct: resolveScore(h), selected }),
      [quantizedZoom, resolveScore]
    );
    const clusterItems = useMemo(
      () => clusterHotels(hotels, quantizedZoom, resolvePinKind, resolveScore, selectedId, viewBox, degPerPx, boxFor),
      [hotels, quantizedZoom, resolvePinKind, resolveScore, selectedId, viewBox, degPerPx, boxFor]
    );

    // Zoomed in, each hotel is a white plate with its brand logo, name and StayOdds % (the same look as the trip
    // maps), drawn by the map itself so it stays put. Zoomed out, or with many hotels on screen, the % pills stay.
    // a hotel squeezed in beside the selected plate stays a small % pill (lib/mapCluster.ts)
    const singles = clusterItems.filter((i): i is HotelScorePin => i.type === 'hotel' && !i.compact);
    // QA 12 Dec (Around Capella Bangkok): hotels further north stood their plates under the see-through top bar. A
    // plate that would reach under the bar stays the small % pill (the selected one too: its card is in the sheet).
    const underTopBar = useMemo(() => {
      const barBottom = coverInsets?.top ?? 0;
      if (!restCam || !(barBottom > 0)) return null;
      const world = IOS ? Math.max(320, Math.min(winW, winH)) * Math.pow(2, restCam.zoom) : 256 * Math.pow(2, restCam.zoom);
      // MapKit's centre sits in the middle of its safe area; the view's middle is that much lower or higher
      const s = { ...safeInsets, ...(mapKitSafeArea() ?? {}) };
      const dy = IOS ? (s.top - s.bottom - currentMapBottomInset()) / 2 : 0;
      const midY = my(restCam.lat) - dy / world;
      return (it: HotelScorePin) => {
        const y = winH / 2 + (my(it.lat) - midY) * world;
        const up = plateBoxFor({ id: it.id, brand: it.hotel.brand, name: it.hotel.name, pct: it.scorePct }).up;
        return y - up < barBottom;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [restCam, coverInsets?.top, winW, winH, safeInsets.top, safeInsets.bottom]);
    const plateItems = useMemo<LogoPinItem[]>(() => {
      if (quantizedZoom < 5 || singles.length > 40) return [];
      return singles.filter((it) => !underTopBar?.(it)).map((it) => {
        // Apple HIG (Maps): "clearly identify elements that people select": the picked hotel's plate gets the
        // orange outline. Only that one plate is redrawn (the others come from the cache), and the hotel card opens
        // straight away without waiting for it.
        return { id: it.id, brand: it.hotel.brand, name: it.hotel.name, pct: it.scorePct, selected: it.id === selectedId };
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clusterItems, quantizedZoom, selectedId, underTopBar]);
    const { icons: plateIcons, factory: plateFactory } = useLogoPinIcons(plateItems, plateItems.length > 0);

    const clusterLookup = useMemo(() => {
      const map = new Map<string, HotelClusterBubble>();
      for (const item of clusterItems) {
        if (item.type === 'cluster') map.set(item.id, item);
      }
      return map;
    }, [clusterItems]);

    const handleItemTap = useCallback(
      (rawId?: string) => {
        // logo pins carry a "logo:" id so the map redraws them when the logo picture arrives
        if (rawId?.startsWith('place:')) {
          lightImpact();
          onPlacePress?.(rawId.slice(6));
          return;
        }
        const id = rawId?.replace(/^logo:/, '');
        if (!id) return;
        const cluster = clusterLookup.get(id);
        if (cluster) {
          lightImpact();
          const boundsCam = cameraFor(cluster.bounds);
          const nextZoom = Math.min(18, Math.max(boundsCam.zoom, currentZoomRef.current + 2.4));
          setCamera(cluster.lat, cluster.lng, nextZoom, 550);
          return;
        }
        lightImpact();
        onSelect(id);
      },
      [clusterLookup, onSelect, setCamera, onPlacePress]
    );

    // A tap near a logo plate that the map didn't hand to the plate itself (Apple's own labels under it, or a tap
    // on the plate's edge): pick the nearest hotel whose plate covers that spot. Plates stand above their point.
    const lastItemTapRef = useRef(0);
    const tapItem = useCallback(
      (id?: string) => {
        lastItemTapRef.current = Date.now();
        handleItemTap(id);
      },
      [handleItemTap]
    );
    const handleMapClick = useCallback(
      (e: { coordinates?: { latitude?: number; longitude?: number } }) => {
        if (Date.now() - lastItemTapRef.current < 400) return;
        const lat = e.coordinates?.latitude;
        const lng = e.coordinates?.longitude;
        if (typeof lat !== 'number' || typeof lng !== 'number') return;
        const z = currentZoomRef.current;
        const degPerPt = 360 / (256 * Math.pow(2, z));
        const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
        let best: { id: string; d: number } | null = null;
        for (const it of clusterItems) {
          if (it.type !== 'hotel') continue;
          const plate = plateIcons[it.id];
          // points to the right (+) and above (+) the hotel's coordinate
          const dx = (lng - it.lng) / degPerPt;
          const dy = (lat - it.lat) / (degPerPt * cosLat);
          const halfW = plate ? 34 : 26;
          const top = plate ? 64 : 22;
          const bottom = plate ? -8 : -22;
          if (Math.abs(dx) > halfW || dy > top || dy < bottom) continue;
          const d = Math.hypot(dx, dy - (plate ? 30 : 0));
          if (!best || d < best.d) best = { id: it.id, d };
        }
        if (best) handleItemTap(best.id);
      },
      [clusterItems, plateIcons, handleItemTap]
    );

    const handleCameraEvent = useCallback(
      (e: {
        coordinates: { latitude?: number; longitude?: number };
        zoom: number;
        latitudeDelta?: number;
        longitudeDelta?: number;
      }) => {
        // only a camera that has landed where we aimed counts: Apple animates long moves (world to street), and a
        // report from the middle of one read as a huge offset that threw every later camera off
        const aim = lastAimRef.current;
        if (IOS && aim && typeof e.zoom === 'number' && Math.abs(e.zoom - aim.zoom) < 0.15) fix.onCameraMove(e);
        const z = typeof e.zoom === 'number' && !Number.isNaN(e.zoom) ? e.zoom : currentZoomRef.current;
        currentZoomRef.current = z;
        const qz = Math.round(z * 2) / 2;
        setQuantizedZoom((prev) => (prev === qz ? prev : qz));
        if (typeof e.coordinates?.latitude === 'number' && typeof e.coordinates?.longitude === 'number') {
          const rest = { lat: e.coordinates.latitude, lng: e.coordinates.longitude, zoom: z };
          setRestCam((prev) => (prev && prev.lat === rest.lat && prev.lng === rest.lng && prev.zoom === rest.zoom ? prev : rest));
          updateViewBox(e.coordinates.latitude, e.coordinates.longitude, z, e.latitudeDelta, e.longitudeDelta);
        }
        if (
          onCameraMove &&
          typeof e.coordinates?.latitude === 'number' &&
          typeof e.coordinates?.longitude === 'number'
        ) {
          onCameraMove({
            latitude: e.coordinates.latitude,
            longitude: e.coordinates.longitude,
            zoom: z,
            latitudeDelta: e.latitudeDelta,
            longitudeDelta: e.longitudeDelta,
          });
        }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [onCameraMove, updateViewBox]
    );

    if (IOS) {
      const appleMapType =
        styleMode === 'hybrid'
          ? 'HYBRID'
          : styleMode === 'satellite'
            ? 'IMAGERY'
            : 'STANDARD';

      // Score-pill & cluster-bubble native annotations on Apple Maps (ShareCardV2 burnt orange)
      const appleAnnotations = clusterItems.map((item) => {
        if (item.type === 'cluster') {
          return {
            id: item.id,
            coordinates: { latitude: item.lat, longitude: item.lng },
            text: String(item.count),
            backgroundColor: item.hasSaved
              ? '#E11D48'
              : item.hasOurs
                ? '#E8501A'
                : '#3A342E',
            textColor: '#FFFFFF',
            anchor: { x: 0.5, y: 0.5 },
          };
        }
        const isSelected = item.id === selectedId;
        const pillBg = isSelected
          ? '#FFFFFF'
          : item.kind === 'saved'
            ? '#E11D48'
            : item.kind === 'ours'
              ? '#C2410C'
              : '#E8501A';
        const pillText = item.scorePct != null ? `${item.scorePct}%` : '★';
        const plate = plateIcons[item.id];
        if (plate) {
          return { id: `logo:${item.id}`, coordinates: { latitude: item.lat, longitude: item.lng }, text: '', icon: plate.ref, anchor: plate.anchor };
        }
        return {
          id: item.id,
          coordinates: { latitude: item.lat, longitude: item.lng },
          text: pillText,
          backgroundColor: pillBg,
          textColor: isSelected ? '#1B1A17' : '#FFFFFF',
          anchor: { x: 0.5, y: 0.5 },
        };
      });

      for (const p of places ?? []) {
        appleAnnotations.push({
          id: `place:${p.id}`,
          coordinates: { latitude: p.lat, longitude: p.lng },
          text: p.label,
          backgroundColor: p.color,
          textColor: '#FFFFFF',
          anchor: { x: 0.5, y: 0.5 },
        });
      }

      return (
        <>
        {plateFactory}
        <AppleMaps.View
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={startCam}
          colorScheme={(mapDark ? 'DARK' : 'LIGHT') as never}
          markers={[]}
          annotations={appleAnnotations}
          onMarkerClick={(m) => tapItem(m.id)}
          onAnnotationClick={(m) => tapItem(m.id)}
          onMapClick={handleMapClick}
          onCameraMove={handleCameraEvent}
          properties={{
            mapType: appleMapType as never,
            // Apple's own hotel labels sat under our plates (the same hotel twice) and took the taps
            pointsOfInterest: { excluding: ['HOTEL'] } as never,
            elevation: 'REALISTIC' as never,
            // HIG Maps: a muted base map lets our logo plates stand out (only applies to the standard map)
            emphasis: (appleMapType === 'STANDARD' ? 'MUTED' : 'AUTOMATIC') as never,
            isMyLocationEnabled: Boolean(showUserLocation),
          }}
          uiSettings={{
            // HIG Maps: once the map is turned, the compass appears so you can tap back to north (hidden when north-up)
            compassEnabled: true,
            scaleBarEnabled: false,
            myLocationButtonEnabled: false,
            togglePitchEnabled: false,
          }}
        />
        </>
      );
    }

    const googleMapType =
      styleMode === 'hybrid'
        ? 'HYBRID'
        : styleMode === 'satellite'
          ? 'SATELLITE'
          : 'NORMAL';

    const googleMarkers = clusterItems.map((item) => {
      if (item.type === 'cluster') {
        const k: PinKind = item.hasSaved ? 'saved' : item.hasOurs ? 'ours' : 'global';
        return {
          id: item.id,
          coordinates: { latitude: item.lat, longitude: item.lng },
          title: `${item.count} stays`,
          snippet: 'Tap to zoom in & view StayOdds % scores',
          icon: iconForKind(k),
          anchor: { x: 0.5, y: 0.5 },
          zIndex: 10,
        };
      }
      const isSelected = item.id === selectedId;
      const pct = item.scorePct != null ? `${item.scorePct}% · ` : '';
      const plate = plateIcons[item.id];
      return {
        id: plate ? `logo:${item.id}` : item.id,
        coordinates: { latitude: item.lat, longitude: item.lng },
        title: `${pct}${item.hotel.name}`,
        snippet: `${item.hotel.location}, ${item.hotel.country}`,
        icon: plate ? plate.ref : iconForKind(item.kind),
        anchor: plate ? plate.anchor : { x: 0.5, y: 0.5 },
        zIndex: isSelected ? 30 : item.kind === 'ours' ? 5 : 1,
      };
    });

    for (const p of places ?? []) {
      googleMarkers.push({
        id: `place:${p.id}`,
        coordinates: { latitude: p.lat, longitude: p.lng },
        title: `${p.label}. ${p.name}`,
        snippet: p.about ?? '',
        icon: undefined as never,
        anchor: { x: 0.5, y: 1 },
        zIndex: 20,
      });
    }

    return (
      <>
      {plateFactory}
      <GoogleMaps.View
        ref={googleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={startCam}
        colorScheme={styleMode === 'standard' ? ('FOLLOW_SYSTEM' as never) : ('DARK' as never)}
        markers={googleMarkers}
        onMarkerClick={(m) => handleItemTap(m.id)}
        onCameraMove={handleCameraEvent}
        properties={{
          mapType: googleMapType as never,
          isBuildingEnabled: true,
          isMyLocationEnabled: Boolean(showUserLocation),
        }}
        uiSettings={{
          compassEnabled: false,
          mapToolbarEnabled: false,
          zoomControlsEnabled: false,
          zoomGesturesEnabled: true,
          scrollGesturesEnabled: true,
          rotationGesturesEnabled: true,
          tiltGesturesEnabled: true,
        }}
      />
      </>
    );
  }
);
