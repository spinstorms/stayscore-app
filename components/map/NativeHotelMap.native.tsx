import Constants from 'expo-constants';
import { GoogleMapView } from './GoogleMap';
import { useReduceMotion } from '../../lib/reduceMotion';
import { useImage } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { lightImpact } from '../../lib/haptics';
import { useThemeColors } from '../../lib/theme';
import { plateBoxFor, useLogoPinIcons, type LogoPinItem } from '../LogoPinIcons';
import { t } from '../../lib/i18n';
import { clusterHotels, mergeOnScreen, type HotelClusterBubble, type HotelScorePin } from '../../lib/mapCluster';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { useAppleCameraFix } from './useAppleCameraFix';
import { mapKitSafeArea } from './MapKitSafeProbe';
import { useFocusEffect } from 'expo-router';
import { currentMapBottomInset, currentMapLeadingInset, onMapInsetChange, onMapLeadingInsetChange, setMapLeadingInset } from '../../lib/widgetSync';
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
// the widest a camera is aimed: at zoom 1 Apple's region spans 180 deg and MapKit sometimes drew the far side of the
// Earth, half a turn from the centre sent (final check 12 Dec, iPad 11: the World view turned onto the Pacific)
const GLOBE_MIN_ZOOM = 1.25;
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
      priceFor,
      mapStyle,
      satellite,
      pinKind,
      showUserLocation,
      coverInsets,
      places,
      onPlacePress,
      focusId,
      avoidRects,
      leadingInset,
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
    // the opening camera too (cold launch on the iPad 11 opened on the Pacific)
    if (IOS && startCam.zoom != null && startCam.zoom < GLOBE_MIN_ZOOM) startCam.zoom = GLOBE_MIN_ZOOM;

    const [quantizedZoom, setQuantizedZoom] = useState<number>(
      Math.round((startCam.zoom ?? 2) * 2) / 2
    );
    const currentZoomRef = useRef<number>(startCam.zoom ?? 2);
    // where the map last came to rest (MapKit's own centre), to tell which plates would sit under the top bar
    const [restCam, setRestCam] = useState<{ lat: number; lng: number; zoom: number; lonD?: number; latD?: number } | null>(null);
    // the Legal inset is read by the native map when it redraws: a new value redraws it
    const [legalInset, setLegalInset] = useState(() => currentMapBottomInset());
    useEffect(() => onMapInsetChange(setLegalInset), []);
    // N132: the side panel's width on the left (iPad landscape, open Duo), sent to the native map while this screen is
    // in front, so MapKit centres right of the panel and keeps Apple's mark beside it. Set before the side-panel
    // effect below runs, which takes the native shift into account.
    useFocusEffect(
      useCallback(() => {
        if (!IOS || leadingInset == null) return;
        setMapLeadingInset(leadingInset);
        return () => setMapLeadingInset(0);
      }, [leadingInset])
    );
    const [leading, setLeading] = useState(() => currentMapLeadingInset());
    // every change redraws the native map, even one that ends where it began (another screen's 0 and back in the
    // same moment), as the map reads the inset only when it redraws
    const [leadingDraws, setLeadingDraws] = useState(0);
    useEffect(
      () =>
        onMapLeadingInsetChange((v) => {
          setLeading(v);
          setLeadingDraws((n) => n + 1);
        }),
      []
    );
    // the zoom the map reports at rest spans the view's WIDTH (360 deg / 2^zoom across it): measured on the iPad in
    // landscape, where the shorter side put every pin a third too close to the middle (QA 12 Dec, retest)
    // MapKit reports its camera for the part of the map inside its own safe area (our leading inset, the side rail,
    // the top and bottom bars): the centre is that part's middle and the zoom spans that part's width. On the open
    // iPhone Duo the map also measures those insets about 1.38 x larger than our points (QA 17 Dec: Capella's plate
    // was left off as if under the stays list, and every pin sat ~1.9 x too far from the middle). The scale is read
    // from the shape of the area MapKit reports: its width over its height is known from the two spans, and only one
    // inset scale fits that shape. Elsewhere it comes out at 1.
    const mkSafe = mapKitSafeArea();
    const insL = (safeInsets.left ?? 0) + (IOS ? currentMapLeadingInset() : 0);
    const insR = safeInsets.right ?? 0;
    const insT = mkSafe?.top ?? safeInsets.top;
    const insB = (mkSafe?.bottom ?? safeInsets.bottom) + (IOS ? currentMapBottomInset() : 0);
    const mapInsetScale = (() => {
      if (!IOS || !restCam?.lonD || !restCam?.latD) return 1;
      const mercSpan = my(restCam.lat - restCam.latD / 2) - my(restCam.lat + restCam.latD / 2);
      if (!(mercSpan > 0)) return 1;
      const aspect = restCam.lonD / 360 / mercSpan;
      const den = insL + insR - aspect * (insT + insB);
      if (Math.abs(den) < 40) return 1;
      const k = (winW - aspect * winH) / den;
      return Number.isFinite(k) && k > 0.9 && k < 2.5 ? (Math.abs(k - 1) < 0.04 ? 1 : k) : 1;
    })();
    const restWorld = Math.max(320, winW - mapInsetScale * (insL + insR));
    const restCamRef = useRef(restCam);
    restCamRef.current = restCam;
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

    // MapKit fits a camera's zoom into the shorter side of its SAFE area, not of the view: with the Around sheet up
    // that is ~240 pt tall instead of 440 wide, so a fit landed almost a whole zoom level too far out and its pins
    // piled up (QA 12 Dec: aimed 11.8, landed 10.9). This is the zoom to send for the scale we mean across the view.
    const mapKitZoom = (zoom: number) => {
      const s = { ...safeRef.current, ...(mapKitSafeArea() ?? {}) };
      const minView = Math.max(320, Math.min(winW, winH));
      const minSafe = Math.min(winW - s.left - s.right - currentMapLeadingInset(), winH - s.top - s.bottom - currentMapBottomInset());
      return minSafe > 60 && minSafe < minView ? Math.min(20, zoom + Math.log2(minView / minSafe)) : zoom;
    };

    // Reduce Motion / Remove animations: the map jumps instead of gliding
    const stillMap = useReduceMotion();
    const stillMapRef = useRef(stillMap);
    stillMapRef.current = stillMap;
    const googleWorldAimRef = useRef<{ lat: number; lng: number; zoom: number; cover: { top: number; right: number; bottom: number; left: number }; at: number } | null>(null);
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
            const cam = fix.adjust({ coordinates: coords, zoom: mapKitZoom(zoom) });
            fix.markSent(cam);
            Promise.resolve(
              appleRef.current?.setCameraPosition(cam)
            ).catch(() => {});
          } else {
            Promise.resolve(
              googleRef.current?.setCameraPosition({ coordinates: coords, zoom, duration: stillMapRef.current ? 1 : duration })
            ).catch(() => {});
          }
        } catch {
          // Ignore native view tag race when map unmounts during tab/fold switch
        }
      },
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [updateViewBox, winW, winH]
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
        // (the side panel's leading inset moves it right the same way)
        const dx = (s.left + currentMapLeadingInset() - s.right) / 2;
        const world = Math.max(320, Math.min(winW, winH)) * Math.pow(2, zoom);
        const y = Math.max(0.001, Math.min(0.999, my(lat) + dy / world));
        const x = mx(lng) + dx / world;
        return { lat: latOf(y), lng: lngOf(((x % 1) + 1) % 1) };
      },
      [winW, winH]
    );
    // a new Legal inset redraws the map, which cuts short a move it is animating: the camera then rests part-way and
    // reports that spot, which was read as a ~400 pt offset that sent every later camera kilometres off (final test 12
    // Dec: Around Capella opened on Dao Khanong, Map of Capella on Samut Sakhon). Don't measure that report, and send
    // a camera aimed a moment ago once more so it still lands.
    const aimedAtRef = useRef(0);
    const insetSeen = useRef(`${legalInset}|${leading}`);
    React.useEffect(() => {
      if (!IOS || insetSeen.current === `${legalInset}|${leading}`) return;
      insetSeen.current = `${legalInset}|${leading}`;
      fix.cancel();
      const a = lastAimRef.current;
      if (!a || Date.now() - aimedAtRef.current > 3000) return;
      const t = setTimeout(() => setCamera(a.lat, a.lng, a.zoom, 500), 60);
      return () => clearTimeout(t);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [legalInset, leading]);
    // the offset changed: send the last camera we aimed again, now aimed right (only within a moment of aiming it)
    React.useEffect(() => {
      const a = lastAimRef.current;
      if (!IOS || !a || fix.version === 0 || Date.now() - aimedAtRef.current > 4000) return;
      const cam = fix.adjust({ coordinates: { latitude: a.lat, longitude: a.lng }, zoom: mapKitZoom(a.zoom) });
      fix.markSent(cam);
      Promise.resolve(appleRef.current?.setCameraPosition(cam)).catch(() => {});
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fix.version]);

    // Apple's zoom z shows 360 / 2^z degrees across the map's shorter side, Google's 256-point tiles far less: the
    // slide clear of the panels is worked out at the tile zoom with the same on-screen scale (it slid ~1.7x too far)
    /** camera that shows (lat, lng) in the middle of the open part of the map when Apple draws the globe (zoom < 5):
     * the globe's radius is ~1.1 x the flat scale at the equator (see the view's projection), and an offset on it is a
     * turn of the Earth; MapKit's own safe-area offset (the sheet's Legal inset) is turned back the same way */
    // where a region's stays are on the globe (their mean on the sphere): the zoomed-out globe faces the stays, not
    // the box's middle (final check 12 Dec, z-ipad-03: World faced the Pacific with Asia under the panel)
    const hotelsRef = useRef(hotels);
    hotelsRef.current = hotels;
    const staysCentre = (b: MapBounds) => {
      const r = Math.PI / 180;
      let x = 0;
      let y = 0;
      let z = 0;
      let n = 0;
      for (const h of hotelsRef.current ?? []) {
        if (h.lat < b.minLat || h.lat > b.maxLat || h.lng < b.minLng || h.lng > b.maxLng) continue;
        const cl = Math.cos(h.lat * r);
        x += cl * Math.cos(h.lng * r);
        y += cl * Math.sin(h.lng * r);
        z += Math.sin(h.lat * r);
        n += 1;
      }
      if (n < 3 || Math.hypot(x, y, z) < 1e-6) return { lat: (b.minLat + b.maxLat) / 2, lng: (b.minLng + b.maxLng) / 2 };
      return { lat: Math.atan2(z, Math.hypot(x, y)) / r, lng: Math.atan2(y, x) / r };
    };
    const flatStaysCentre = (b: MapBounds) => {
      const r = Math.PI / 180;
      let sx = 0;
      let sy = 0;
      let sl = 0;
      let n = 0;
      for (const h of hotelsRef.current ?? []) {
        if (h.lat < b.minLat || h.lat > b.maxLat || h.lng < b.minLng || h.lng > b.maxLng) continue;
        sx += Math.cos(h.lng * r);
        sy += Math.sin(h.lng * r);
        sl += h.lat;
        n += 1;
      }
      if (n < 3 || Math.hypot(sx, sy) < 1e-6) return { lat: (b.minLat + b.maxLat) / 2, lng: (b.minLng + b.maxLng) / 2 };
      return { lat: Math.max(-35, Math.min(45, sl / n)), lng: Math.atan2(sy, sx) / r };
    };
    const globeCamera = (lat: number, lng: number, zoom: number, cover: { top: number; right: number; bottom: number; left: number }) => {
      const R = (1.1 * Math.max(320, winW) * Math.pow(2, zoom)) / (2 * Math.PI);
      const turn = (pts: number) => (Math.asin(Math.max(-0.8, Math.min(0.8, pts / R))) * 180) / Math.PI;
      const s = { ...safeRef.current, ...(mapKitSafeArea() ?? {}) };
      const dy = (s.top - s.bottom - currentMapBottomInset()) / 2;
      const la = lat + turn((cover.top - cover.bottom) / 2) + turn(-dy);
      // MapKit draws the globe in the middle of its safe area, which the side panel's leading inset already moved right
      const lo = lng - turn((cover.left - currentMapLeadingInset() - cover.right) / 2);
      return { lat: Math.max(-80, Math.min(80, la)), lng: ((((lo + 180) % 360) + 360) % 360) - 180 };
    };

    const shiftZoom = useCallback(
      (z: number) => (IOS ? z + Math.log2(Math.max(320, Math.min(winW, winH)) / 256) : z),
      [winW, winH]
    );

    const projectRef = useRef<((lat: number, lng: number) => { x: number; y: number } | null) | null>(null);
    useImperativeHandle(
      ref,
      () => ({
        project: (lat: number, lng: number) => projectRef.current?.(lat, lng) ?? null,
        flyToBounds(nextBounds: MapBounds, opts?: { exact?: boolean }) {
          // fit into the part of the map our panels leave open (never under the side panel or the sheet), with room
          // for the logo plates: a plate stands ~76 pt above its hotel and is ~140 pt wide, and Apple's Legal label
          // sits just above the sheet (QA 12 Dec, shot 22: plates over the top bar and the Legal label)
          const c0 = coverRef.current ?? { top: 0, right: 0, bottom: 0, left: 0 };
          // a short strip of map (the iPhone's Around sheet leaves ~180 pt) gets just a pill's room, or the fit lands
          // a whole city out and every place pin piles up (QA 12 Dec); the hotel sits mid-box, so its plate fits
          const strip = winH - c0.top - c0.bottom < 280;
          const cover = strip
            ? // a pin's middle must stand 12 pt clear of the panels to be drawn at all, so the fit keeps a pill's height
              // clear of them (Oliver 17 Dec, folded Duo: "Map of Rovaniemi" put every hotel on the top edge, hidden)
              { top: c0.top + 30, right: c0.right + 30, bottom: c0.bottom + 26, left: c0.left + 30 }
            : { top: c0.top + 76, right: c0.right + 70, bottom: c0.bottom + 26, left: c0.left + 70 };
          aimedAtRef.current = Date.now();
          // iPhone always uses Apple's own zoom (Google's tile zoom showed Apple maps ~1.7x too close, pushing the
          // edge hotels under the bars); the centre is aimed at the view's middle and useAppleCameraFix moves it to
          // where MapKit really puts it
          const view = cameraForView(nextBounds, winW, winH, cover, opts?.exact ? 16 : 15);
          const target = IOS
            ? { ...view, zoom: appleCameraForView(nextBounds, winW, winH, cover, opts?.exact ? 16 : 15, safeRef.current).zoom }
            : view;
          if (IOS && target.zoom < 5) {
            // zoomed out Apple Maps draws a globe that stays in the middle of the screen: a panel's width can't be
            // slid clear of, so the globe is turned instead, putting the middle of the box in the middle of the open
            // part (final check 12 Dec, fin-ipad-01a: the flat-map shift turned the globe ~170 deg, onto the Pacific,
            // with Asia under the stays panel)
            const gz = Math.max(GLOBE_MIN_ZOOM, target.zoom);
            const mid = staysCentre(nextBounds);
            const g = globeCamera(mid.lat, mid.lng, gz, c0);
            setCamera(g.lat, g.lng, gz, 700);
            return;
          }
          if (!IOS && nextBounds.maxLng - nextBounds.minLng > 180) {
            // Android (Google Maps): a box wider than half the world can't be slid clear of the side panel, and the
            // shift for it wrapped the map round to the Americas with Europe and Asia under the panel (Oliver 17 Dec,
            // open Pixel Fold: "when I open the map it automatically goes to America"). Put the middle of the stays
            // in the middle of the open part instead, as the iPhone globe does.
            // the flat map's own middle of the stays: their mean latitude and the circular mean of their longitudes.
            // The globe's 3D mean (staysCentre) lands near the North Pole for stays spread round the world, which on
            // Google's flat map opened the World view over Canada and Greenland (Oliver 21 Dec, open Pixel Fold:
            // "it's moving over to Nantucket"; not the GPS: the emulator in the UK did the same)
            // The whole World (Oliver 21 Dec, second look: with so many US stays even their flat mean sat over the
            // Atlantic and opened on America): face your own part of the world, from the phone's time zone (15° of
            // longitude an hour, no GPS needed), so a phone in the UK opens on Europe with Asia to the right.
            const whole = nextBounds.maxLng - nextBounds.minLng > 300;
            const homeLng = Math.max(-150, Math.min(150, (-new Date().getTimezoneOffset() / 60) * 15));
            const mid = whole ? { lat: 28, lng: homeLng } : flatStaysCentre(nextBounds);
            // Google Maps won't zoom out past the world filling the map's height, so a World fit asking for 1.2 was
            // drawn nearer 2, and the slide clear of the side panel, worked out at 1.2, swung the map ~160° west onto
            // the Americas (the real cause of "it opens on America", 17 and 21 Dec). Slide at the zoom Google draws.
            const gMin = Math.log2(Math.max(256, winH) / 256) + 0.15;
            const z = Math.max(target.zoom, gMin);
            const c = shiftForCover(mid.lat, mid.lng, z, cover);
            // and if Google still draws it closer than asked (it did on the open Pixel 10 Pro Fold: asked 1.9, drew
            // 3.1), the first camera report after landing re-aims the slide at the zoom it really drew (see
            // handleCameraEvent)
            googleWorldAimRef.current = { lat: mid.lat, lng: mid.lng, zoom: z, cover, at: Date.now() };
            setCamera(c.coordinates.latitude, c.coordinates.longitude, z, 700);
            return;
          }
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

    // a price a night for your dates (Map's "Prices for your dates"): it rides on the plate beside the % and replaces
    // the % on the small pills. Plates and the overlap spacing are worked out again when prices arrive.
    const resolvePrice = useCallback((h: (typeof hotels)[number]): string | null => (priceFor ? priceFor(h) : null), [priceFor]);
    const resolveScore = useCallback(
      (h: (typeof hotels)[number]): number | null => (scoreFor ? scoreFor(h) : null),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [scoreFor, priceFor]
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
    // MapKit can rest a little further out than the rounded zoom; spacing pins by the rounded one left the "6" pill
    // touching the Ritz-Carlton plate (QA 12 Dec), so the spacing uses whichever is further out
    const fitDegPerPx =
      IOS && restCam && restCam.zoom < quantizedZoom
        ? 360 / (Math.pow(2, Math.floor(restCam.zoom * 4) / 4) * restWorld)
        : degPerPx;
    const boxFor = useCallback(
      (h: (typeof hotels)[number], selected: boolean) =>
        quantizedZoom < 5
          ? { w: 50, up: 14, down: 14 }
          : plateBoxFor({ id: h.id, brand: h.brand, name: h.name, pct: resolveScore(h), price: resolvePrice(h), selected }),
      [quantizedZoom, resolveScore]
    );
    // the hotel the map is about: the Around [hotel] stay while its places are up, else the picked one. Its plate is
    // placed first and always shows; neighbours, bubbles and place pins make way (QA 12 Dec: Capella and St. Regis
    // were swallowed by a neighbour or a group pin)
    const anchorId = focusId ?? selectedId;
    const rawClusters = useMemo(
      () => clusterHotels(hotels, quantizedZoom, resolvePinKind, resolveScore, anchorId, viewBox, fitDegPerPx, boxFor),
      [hotels, quantizedZoom, resolvePinKind, resolveScore, anchorId, viewBox, fitDegPerPx, boxFor]
    );

    // Zoomed in, each hotel is a white plate with its brand logo, name and StayOdds % (the same look as the trip
    // maps), drawn by the map itself so it stays put. Zoomed out, or with many hotels on screen, the % pills stay.
    // a hotel squeezed in beside the selected plate stays a small % pill (lib/mapCluster.ts)
    const view = useMemo(() => {
      const c = coverInsets;
      if (!restCam || !c) return null;
      const world = IOS ? restWorld * Math.pow(2, restCam.zoom) : 256 * Math.pow(2, restCam.zoom);
      // MapKit's centre sits in the middle of its safe area; the view's middle is that much off it
      const dy = IOS ? (mapInsetScale * (insT - insB)) / 2 : 0;
      const dx = IOS ? (mapInsetScale * (insL - insR)) / 2 : 0;
      const midY = my(restCam.lat) - dy / world;
      const midX = mx(restCam.lng) - dx / world;
      const at = (lat: number, lng: number) => {
        let ddx = mx(lng) - midX;
        if (ddx > 0.5) ddx -= 1;
        if (ddx < -0.5) ddx += 1;
        return { x: winW / 2 + ddx * world, y: winH / 2 + (my(lat) - midY) * world };
      };
      // the open part of the map; the side edges only where a panel covers them (a pin cut by the screen's own edge
      // is normal on a map)
      const rects = avoidRects ?? [];
      const band = {
        top: c.top,
        bottom: winH - c.bottom,
        left: c.left > 40 ? c.left : -Infinity,
        right: c.right > 40 ? winW - c.right : Infinity,
      };
      // Zoomed out Apple Maps draws a globe (QA 12 Dec, final: pins piled up towards its rim): a point's screen spot is
      // its orthographic projection about the camera's centre, and round the back of the globe it is not drawn
      const globe = IOS && restCam.zoom < 5;
      // the globe's screen radius (measured on the iPhone: ~1.1 x the flat map's scale at the equator)
      const R = (1.1 * world) / (2 * Math.PI);
      const rad = Math.PI / 180;
      // The camera's centre is the middle of MapKit's safe area, dy above or below the view's middle; on a globe that
      // offset is a turn of the Earth, not a shift: the latitude at the view's middle is found by turning back
      const lat0 = restCam.lat * rad - Math.asin(Math.max(-1, Math.min(1, -dy / R)));
      const project = (lat: number, lng: number) => {
        if (!globe) return at(lat, lng);
        const la = lat * rad;
        const dl = (lng - restCam.lng) * rad;
        const cosc = Math.sin(lat0) * Math.sin(la) + Math.cos(lat0) * Math.cos(la) * Math.cos(dl);
        if (cosc < 0.08) return null;
        return {
          x: winW / 2 + dx + R * Math.cos(la) * Math.sin(dl),
          // (and the disc sits a fifth of that offset lower, measured on the iPhone with the sheet up)
          y: winH / 2 - 0.2 * dy - R * (Math.cos(lat0) * Math.sin(la) - Math.sin(lat0) * Math.cos(la) * Math.cos(dl)),
        };
      };
      /** a plate standing on this point would reach under a panel */
      const plateOut = (it: HotelScorePin) => {
        const q = project(it.lat, it.lng);
        if (!q) return true;
        const { x, y } = q;
        const box = plateBoxFor({ id: it.id, brand: it.hotel.brand, name: it.hotel.name, pct: it.scorePct, price: resolvePrice(it.hotel), selected: it.id === selectedId });
        if (y - box.up < band.top || y > band.bottom || x - box.w / 2 < band.left || x + box.w / 2 > band.right) return true;
        // the focused hotel's plate stays even under the "Search this area" pill (it is what the map is about)
        // (only an Around hotel: a hotel that is merely picked moves clear instead; QA 12 Dec, final: Siri Sala's plate
        // under the pill)
        if (focusId && it.id === focusId) return false;
        return rects.some((r) => x + box.w / 2 > r.x && x - box.w / 2 < r.x + r.w && y > r.y && y - box.up < r.y + r.h);
      };
      /** a pill or bubble centred on this point has its middle under a panel */
      const pinOut = (lat: number, lng: number) => {
        const q = project(lat, lng);
        if (!q) return true;
        const { x, y } = q;
        if (y < band.top + 12 || y > band.bottom - 12 || x < band.left + 16 || x > band.right - 16) return true;
        // a whole pin clear of it (a "1 +3" pin is ~56 pt wide), not just its middle (QA 12 Dec, final)
        // (half a pin's height, 17, plus the usual gap: QA 12 Dec, retest: a "1 +3" pin touched the pill's bottom)
        return rects.some((r) => x > r.x - 36 && x < r.x + r.w + 36 && y > r.y - 24 && y < r.y + r.h + 24);
      };
      return { plateOut, pinOut, at, project };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [restCam, coverInsets?.top, coverInsets?.bottom, coverInsets?.left, coverInsets?.right, winW, winH, safeInsets.top, safeInsets.bottom, selectedId, anchorId, JSON.stringify(avoidRects ?? null), leading, resolvePrice, mapInsetScale, restWorld, insL, insR, insT, insB]);
    // A side panel opening or closing (iPad, open Duo) moves the open part of the map: what was in the middle of it
    // stays in the middle (QA 12 Dec, retest: opening the stays panel left the Bali pins underneath it)
    const prevSidesRef = useRef<{ left: number; right: number; lead: number } | null>(null);
    useEffect(() => {
      const c = coverInsets;
      if (!c) return;
      const prev = prevSidesRef.current;
      const lead = currentMapLeadingInset();
      prevSidesRef.current = { left: c.left, right: c.right, lead };
      const cam = restCamRef.current;
      if (!prev || !cam) return;
      const dl = c.left - prev.left;
      const dr = c.right - prev.right;
      if (Math.abs(dl) < 100 && Math.abs(dr) < 100) return;
      if (IOS && cam.zoom < 5) {
        // the globe can't slide: the region is aimed again, turned for the new open part (final check 12 Dec,
        // fin-ipad-01a/b). Turning the camera it rests on instead sometimes showed the far side of the Earth: at
        // world zoom MapKit's reported centre and the side it draws can be half a turn apart
        if (!bounds) return;
        const gz = Math.max(GLOBE_MIN_ZOOM, cam.zoom);
        const mid = staysCentre(bounds);
        const g = globeCamera(mid.lat, mid.lng, gz, c);
        setCamera(g.lat, g.lng, gz, 450);
        return;
      }
      if (cam.zoom < 3) return;
      const world = IOS ? restWorld * Math.pow(2, cam.zoom) : 256 * Math.pow(2, cam.zoom);
      // the camera moves by half the change, so the old open middle lands on the new one (less what the native map
      // moved by itself: a new leading inset shifts MapKit's centre by half its change)
      const shift = (dl - mapInsetScale * (lead - prev.lead) - dr) / 2;
      if (Math.abs(shift) < 8) return;
      const x = mx(cam.lng) - shift / world;
      setCamera(cam.lat, lngOf(((x % 1) + 1) % 1), cam.zoom, 450);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [coverInsets?.left, coverInsets?.right]);
    // last pass zoomed out and on the globe: nothing may touch on screen (lib/mapCluster.ts mergeOnScreen)
    const clusterItems = useMemo(() => {
      if (!view || quantizedZoom >= 6.5) return rawClusters;
      return mergeOnScreen(
        rawClusters,
        view.project,
        (it) =>
          it.type === 'cluster'
            ? { w: 18 + 9 * String(it.count).length, up: 17, down: 17 }
            : quantizedZoom >= 5
              ? plateBoxFor({ id: it.id, brand: it.hotel.brand, name: it.hotel.name, pct: it.scorePct, price: resolvePrice(it.hotel), selected: it.id === anchorId })
              : { w: 50, up: 14, down: 14 },
        anchorId
      );
    }, [rawClusters, view, quantizedZoom, anchorId]);
    useEffect(() => {
      // the globe's sums are right for the whole world; over one country the flat map's are (measured over Britain at 4.99)
      projectRef.current = view ? ((restCam?.zoom ?? 0) >= 4 ? view.at : view.project) : null;
    }, [view, restCam]);
    const singles = clusterItems.filter((i): i is HotelScorePin => i.type === 'hotel' && !i.compact);
    // QA 12 Dec (Around Capella Bangkok, Ritz-Carlton under the sheet): pins stood under the see-through top bar and
    // slid under the bottom sheet. Once the map comes to rest, every pin is placed on screen: a plate that would reach
    // under our panels stays the small % pill, and a pill, count bubble or place pin whose middle is under them is left
    // off until the map moves again (the selected hotel's card is in the sheet anyway).
    const plateItems = useMemo<LogoPinItem[]>(() => {
      if (quantizedZoom < 5) return [];
      const many = singles.length > 40;
      return singles.filter((it) => (it.id === anchorId || !many) && !view?.plateOut(it)).map((it) => {
        // Apple HIG (Maps): "clearly identify elements that people select": the picked hotel's plate gets the
        // orange outline. Only that one plate is redrawn (the others come from the cache), and the hotel card opens
        // straight away without waiting for it.
        return { id: it.id, brand: it.hotel.brand, name: it.hotel.name, pct: it.scorePct, price: resolvePrice(it.hotel), selected: it.id === selectedId };
      });
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clusterItems, quantizedZoom, selectedId, anchorId, view, resolvePrice]);
    const { icons: plateIcons, factory: plateFactory } = useLogoPinIcons(plateItems, plateItems.length > 0);

    // pins drawn on the map: plates (already inside the open part) and pills, bubbles whose middle is in the open part
    const shownItems = useMemo(
      () => (view ? clusterItems.filter((it) => (it.type === 'hotel' && plateIcons[it.id]) || !view.pinOut(it.lat, it.lng)) : clusterItems),
      [clusterItems, plateIcons, view]
    );

    // Around [hotel] place pins (QA 12 Dec: with the Around sheet open they piled on top of each other): places whose
    // numbered pins would touch join the best-ranked one's pin ("1 +3", tap to zoom in), and a pin that would sit on a
    // hotel's plate is left off. The list in the sheet still has every place.
    const placeLayout = useMemo(() => {
      const list = places ?? [];
      if (!list.length) return { pins: [] as { id: string; lat: number; lng: number; label: string; color: string; ink?: string; name: string; about: string; group?: MapBounds; leadId?: string }[], hide: new Set<string>() };
      // the zoom the map really came to rest at (the aimed one can be a little off)
      const dpp = restCam && IOS ? 360 / (Math.pow(2, restCam.zoom) * restWorld) : degPerPx;
      const latPer = (lat: number) => dpp * Math.max(0.05, Math.cos((lat * Math.PI) / 180));
      const pillW = (label: string) => 14 + 9 * label.length;
      const touch = (a: { lat: number; lng: number }, aw: number, ah: number, aUp: boolean, b: { lat: number; lng: number }, bw: number) => {
        const x = (b.lng - a.lng) / dpp;
        const y = (b.lat - a.lat) / latPer(a.lat);
        // a plate keeps a clear 8 pt gap round it, pills 6 pt
        const gap = aUp ? 8 : 6;
        if (Math.abs(x) >= (aw + bw) / 2 + gap) return false;
        // b is a 24 pt pill centred on its point; a is a pill like it, or a plate standing above its point
        return aUp ? y + 12 > -gap && y - 12 < ah + gap : Math.abs(y) < (ah + 24) / 2 + gap;
      };
      const plates = shownItems.filter((it): it is HotelScorePin => it.type === 'hotel' && Boolean(plateIcons[it.id]));
      // with the Around places up, the places win over other hotels' % pills and count bubbles (QA 12 Dec: a "5"
      // bubble pushed places 3 and 4 off): a pill or bubble a place pin touches steps aside (below), plates stay
      const dots = shownItems.filter((it) => !(it.type === 'hotel' && plateIcons[it.id]));
      const groups: { lead: (typeof list)[number]; list: (typeof list)[number][] }[] = [];
      const blocked: { pl: (typeof list)[number]; h: HotelScorePin }[] = [];
      for (const pl of list) {
        if (view?.pinOut(pl.lat, pl.lng)) continue;
        const w = pillW(pl.label);
        const onHotel = plates.find((h) => {
          const box = plateBoxFor({ id: h.id, brand: h.hotel.brand, name: h.hotel.name, pct: h.scorePct, price: resolvePrice(h.hotel), selected: h.id === selectedId });
          return touch(h, box.w, box.up, true, pl, w);
        });
        if (onHotel) {
          blocked.push({ pl, h: onHotel });
          continue;
        }
        // the group's pin grows by its "+N", so allow for that
        const g = groups.find((x) => touch(x.lead, pillW(x.lead.label) + 22, 24, false, pl, w));
        if (g) g.list.push(pl);
        else groups.push({ lead: pl, list: [pl] });
      }
      // places hidden behind a hotel's plate (QA 12 Dec: the St. Regis's own spa, bar and cafes) get one pin just
      // under that hotel's point, clear of its plate; if a place pin already stands there they join it
      const under = new Map<string, (typeof groups)[number]>();
      const later: (typeof list)[number][] = [];
      for (const { pl, h } of blocked) {
        let g = under.get(h.id);
        if (!g) {
          const spot = { ...pl, lat: h.lat - 22 * latPer(h.lat), lng: h.lng };
          g = groups.find((x) => touch(x.lead, pillW(x.lead.label) + 22, 24, false, spot, pillW(pl.label) + 22));
          if (!g) {
            const sw = pillW(pl.label) + 22;
            const onPlate = (q: { lat: number; lng: number }) =>
              plates.some((o) => {
                const box = plateBoxFor({ id: o.id, brand: o.hotel.brand, name: o.hotel.name, pct: o.scorePct, price: resolvePrice(o.hotel), selected: o.id === selectedId });
                return touch(o, box.w, box.up, true, q, sw);
              });
            if (view?.pinOut(spot.lat, spot.lng) || onPlate(spot)) {
              // no room under this hotel (another plate stands there): it joins the nearest place pin within ~90 pt
              // once every hotel's own pin is placed (else it is only in the sheet's list)
              later.push(pl);
              continue;
            } else {
              g = { lead: spot, list: [] };
              groups.push(g);
            }
          }
          under.set(h.id, g);
        }
        g.list.push(pl);
      }
      for (const pl of later) {
        let best: { g: (typeof groups)[number]; d: number } | null = null;
        for (const x of groups) {
          const d = Math.hypot((x.lead.lng - pl.lng) / dpp, (x.lead.lat - pl.lat) / latPer(pl.lat));
          if (d < 90 && (!best || d < best.d)) best = { g: x, d };
        }
        best?.g.list.push(pl);
      }
      const pins = groups.map((g) => {
        const p0 = g.lead;
        if (g.list.length === 1) return { id: `place:${p0.id}`, lat: p0.lat, lng: p0.lng, label: p0.label, color: p0.color, ink: p0.ink, name: p0.name, about: p0.about ?? '' };
        const lats = g.list.map((x) => x.lat);
        const lngs = g.list.map((x) => x.lng);
        return {
          id: `placegroup:${p0.id}`,
          leadId: g.list.reduce((m, x) => (Number(x.label) < Number(m.label) ? x : m), p0).id,
          lat: p0.lat,
          lng: p0.lng,
          // the best-ranked place's number (lists are ranked), wherever the pin stands
          label: `${g.list.reduce((m, x) => (Number(x.label) < Number(m) ? x.label : m), p0.label)} +${g.list.length - 1}`,
          color: p0.color,
          ink: p0.ink,
          name: g.list.map((x) => `${x.label}. ${x.name}`).join(', '),
          about: '',
          group: { minLat: Math.min(...lats), maxLat: Math.max(...lats), minLng: Math.min(...lngs), maxLng: Math.max(...lngs) },
        };
      });
      const hide = new Set(
        dots.filter((d) => pins.some((p) => touch(d, d.type === 'cluster' ? 74 : 48, 26, false, p, pillW(p.label)))).map((d) => d.id)
      );
      return { pins, hide };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [places, degPerPx, view, shownItems, plateIcons, selectedId, restCam, winW, winH]);
    const placePins = placeLayout.pins;
    // the hotels drawn: everything on screen but the pills and bubbles a place pin has the spot of
    const drawnItems = useMemo(
      () => (placeLayout.hide.size ? shownItems.filter((it) => !placeLayout.hide.has(it.id)) : shownItems),
      [shownItems, placeLayout]
    );
    const placeGroupLookup = useMemo(() => new Map(placePins.filter((p) => p.group).map((p) => [p.id, p])), [placePins]);

    // Android: Google Maps has no text markers, so clusters and hotels without a logo plate were plain dots (Oliver
    // 21 Dec: "the way the hotels are shown on Android is different"). They are now the iPhone's number bubbles and
    // % / price pills, drawn as pictures. Each picture is keyed by its text and colour, so "4" in orange is drawn once
    // and shared by every bubble that shows it.
    // beside the numbered places a bare "2" read as place 2 (Oliver's iPad, 28 Dec 2026)
    const numbered = Boolean(places?.length);
    const groupText = useCallback((n: number) => (numbered ? t('{0} hotels', { 0: n }) : String(n)), [numbered]);
    const pillOf = useCallback(
      (item: (typeof drawnItems)[number]): { text: string; bg: string } | null => {
        if (item.type === 'cluster') {
          return { text: groupText(item.count), bg: item.hasSaved ? '#E11D48' : item.hasOurs ? '#E8501A' : '#3A342E' };
        }
        if (plateIcons[item.id]) return null;
        const price = resolvePrice(item.hotel);
        const text = price ?? (item.scorePct != null ? `${item.scorePct}%` : '★');
        const bg = item.id === selectedId ? '#1B1A17' : item.kind === 'saved' ? '#E11D48' : item.kind === 'ours' ? '#C2410C' : '#E8501A';
        return { text, bg };
      },
      [plateIcons, resolvePrice, selectedId, groupText]
    );
    const pillItems = useMemo<LogoPinItem[]>(() => {
      if (IOS) return [];
      const seen = new Set<string>();
      const out: LogoPinItem[] = [];
      const add = (pill: { text: string; bg: string; ink?: string } | null) => {
        if (!pill) return;
        const id = `pill:${pill.text}~${pill.bg}`;
        if (seen.has(id)) return;
        seen.add(id);
        out.push({ id, name: '', pill });
      };
      for (const it of drawnItems) add(pillOf(it));
      for (const p of placePins) add({ text: p.label, bg: p.color, ink: p.ink });
      return out;
    }, [drawnItems, placePins, pillOf]);
    const { icons: pillIcons, factory: pillFactory } = useLogoPinIcons(pillItems, pillItems.length > 0);
    const pillIcon = (pill: { text: string; bg: string; ink?: string } | null) => (pill ? pillIcons[`pill:${pill.text}~${pill.bg}`] : undefined);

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
        if (rawId?.startsWith('placegroup:')) {
          const pin = placeGroupLookup.get(rawId);
          const g = pin?.group;
          if (g) {
            lightImpact();
            // always a real step in (at least 1.6 zoom levels), up to street level; places that still share one
            // spot there (same building) open the best-ranked one, so a tap never does nothing
            const now = restCamRef.current?.zoom ?? currentZoomRef.current;
            if (now >= 19.2 && pin.leadId) {
              onPlacePress?.(pin.leadId);
              return;
            }
            const nextZoom = Math.min(20, Math.max(cameraFor(g).zoom, now + 1.6));
            setCamera((g.minLat + g.maxLat) / 2, (g.minLng + g.maxLng) / 2, nextZoom, 550);
          }
          return;
        }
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
      [clusterLookup, onSelect, setCamera, onPlacePress, placeGroupLookup]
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
        for (const it of drawnItems) {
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
      [drawnItems, plateIcons, handleItemTap]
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
        if (IOS && aim) fix.onCameraMove(e, typeof e.zoom === 'number' && Math.abs(e.zoom - aim.zoom) < 0.15);
        const z = typeof e.zoom === 'number' && !Number.isNaN(e.zoom) ? e.zoom : currentZoomRef.current;
        const wa = googleWorldAimRef.current;
        if (!IOS && wa) {
          if (Date.now() - wa.at > 4000) googleWorldAimRef.current = null;
          else if (Date.now() - wa.at > 650 && z > wa.zoom + 0.25) {
            googleWorldAimRef.current = null;
            const c = shiftForCover(wa.lat, wa.lng, z, wa.cover);
            setCamera(c.coordinates.latitude, c.coordinates.longitude, z, 350);
          }
        }
        currentZoomRef.current = z;
        const qz = Math.round(z * 2) / 2;
        setQuantizedZoom((prev) => (prev === qz ? prev : qz));
        if (typeof e.coordinates?.latitude === 'number' && typeof e.coordinates?.longitude === 'number') {
          const rest = { lat: e.coordinates.latitude, lng: e.coordinates.longitude, zoom: z, lonD: e.longitudeDelta, latD: e.latitudeDelta };
          setRestCam((prev) => (prev && prev.lat === rest.lat && prev.lng === rest.lng && prev.zoom === rest.zoom && prev.latD === rest.latD ? prev : rest));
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
      const appleAnnotations = drawnItems.map((item) => {
        if (item.type === 'cluster') {
          return {
            id: item.id,
            coordinates: { latitude: item.lat, longitude: item.lng },
            text: groupText(item.count),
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
        const pillPrice = resolvePrice(item.hotel);
        const pillText = pillPrice ?? (item.scorePct != null ? `${item.scorePct}%` : '★');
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

      for (const p of placePins) {
        appleAnnotations.push({
          id: p.id,
          coordinates: { latitude: p.lat, longitude: p.lng },
          text: p.label,
          backgroundColor: p.color,
          textColor: p.ink ?? '#FFFFFF',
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
            // not read by the map: a changed value makes it redraw and pick up the new Legal inset
            stayoddsLegalInset: legalInset,
            stayoddsLeadingInset: `${leading}:${leadingDraws}`,
          } as never}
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

    const googleMarkers = drawnItems.map((item) => {
      if (item.type === 'cluster') {
        const k: PinKind = item.hasSaved ? 'saved' : item.hasOurs ? 'ours' : 'global';
        const pi = pillIcon(pillOf(item));
        return {
          // a new id once the bubble's picture is ready, so the map swaps the dot for it
          id: pi ? `pill:${item.id}` : item.id,
          coordinates: { latitude: item.lat, longitude: item.lng },
          title: `${item.count} stays`,
          snippet: 'Tap to zoom in & view StayOdds % scores',
          icon: pi ? pi.ref : iconForKind(k),
          anchor: { x: 0.5, y: 0.5 },
          zIndex: 10,
        };
      }
      const isSelected = item.id === selectedId;
      const gPrice = resolvePrice(item.hotel);
      const pct = `${item.scorePct != null ? `${item.scorePct}% · ` : ''}${gPrice ? `${gPrice} · ` : ''}`;
      const plate = plateIcons[item.id];
      const pi = plate ? undefined : pillIcon(pillOf(item));
      return {
        id: plate ? `logo:${item.id}` : pi ? `pill:${item.id}` : item.id,
        coordinates: { latitude: item.lat, longitude: item.lng },
        title: `${pct}${item.hotel.name}`,
        snippet: `${item.hotel.location}, ${item.hotel.country}`,
        icon: plate ? plate.ref : pi ? pi.ref : iconForKind(item.kind),
        anchor: plate ? plate.anchor : { x: 0.5, y: 0.5 },
        zIndex: isSelected ? 30 : item.kind === 'ours' ? 5 : 1,
      };
    });

    for (const p of placePins) {
      // the numbered place pins as the iPhone's numbered pills (they were Google's plain red pin)
      const pi = pillIcon({ text: p.label, bg: p.color });
      googleMarkers.push({
        id: pi ? `pill:${p.id}` : p.id,
        coordinates: { latitude: p.lat, longitude: p.lng },
        title: `${p.label}. ${p.name}`,
        snippet: p.about ?? '',
        icon: (pi ? pi.ref : undefined) as never,
        anchor: pi ? { x: 0.5, y: 0.5 } : { x: 0.5, y: 1 },
        zIndex: 20,
      });
    }

    return (
      <>
      {plateFactory}
      {pillFactory}
      <GoogleMapView
        ref={googleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={startCam}
        colorScheme={styleMode === 'standard' ? ('FOLLOW_SYSTEM' as never) : ('DARK' as never)}
        markers={googleMarkers}
        onMarkerClick={(m) => handleItemTap(m.id?.replace(/^pill:/, ''))}
        onCameraMove={handleCameraEvent}
        properties={{
          mapType: googleMapType as never,
          isBuildingEnabled: true,
          isMyLocationEnabled: Boolean(showUserLocation),
        }}
        uiSettings={{ myLocationButtonEnabled: false,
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
