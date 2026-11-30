import Constants from 'expo-constants';
import { useImage } from 'expo-image';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  cameraFor,
  type HotelMapProps,
  type MapBounds,
  type MapStyleMode,
  type NativeHotelMapHandle,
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
// The key in app.json is built into the Android app, but the copy of the config the app can
// read at run time leaves it out, so checking it here wrongly fell back to the dot map.
export const nativeMapAvailable = IOS || process.env.EXPO_OS === 'android' || Boolean(googleKey);

// Small round dots (a white ring around the colour), so the globe stays readable with 1,600 hotels.
// iPhone: 13pt dots from @2x/@3x files, so iOS draws them sharp at their true size.
// Android: the bitmap is drawn in pixels, so it keeps its own file.
const PIN_ANDROID = { maxWidth: 40, maxHeight: 40 };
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
    { hotels, selectedId, onSelect, colorFor, bounds, mapStyle, satellite, pinKind },
    ref
  ) {
    const appleRef = useRef<AppleMaps.MapView | null>(null);
    const googleRef = useRef<GoogleMaps.MapView | null>(null);

    const initialCamera = useRef(cameraFor(bounds)).current;
    const styleMode = resolveStyle(mapStyle, satellite);

    useImperativeHandle(ref, () => ({
      flyToBounds(nextBounds: MapBounds) {
        const target = cameraFor(nextBounds);
        if (IOS) {
          appleRef.current?.setCameraPosition(target);
        } else {
          googleRef.current?.setCameraPosition({ ...target, duration: 700 });
        }
      },
      flyToHotel(hotel, zoom = 15.5) {
        const coords = { latitude: hotel.lat, longitude: hotel.lng };
        if (IOS) {
          appleRef.current?.setCameraPosition({ coordinates: coords, zoom });
        } else {
          googleRef.current?.setCameraPosition({ coordinates: coords, zoom, duration: 800 });
        }
      },
    }));

    // StayOdds' own pins instead of the stock ones: orange with the key for our filmed stays,
    // lagoon teal for every other hotel, pink with a heart for saved ones
    const pinOurs = useImage(PIN_SRC.ours, PIN_OPTS);
    const pinGlobal = useImage(PIN_SRC.global, PIN_OPTS);
    const pinSaved = useImage(PIN_SRC.saved, PIN_OPTS);

    const iconFor = useCallback(
      (h: (typeof hotels)[number]) => {
        const k = pinKind ? pinKind(h) : 'global';
        return (k === 'ours' ? pinOurs : k === 'saved' ? pinSaved : pinGlobal) ?? undefined;
      },
      [pinKind, pinOurs, pinGlobal, pinSaved]
    );

    const iconsReady = Boolean(pinOurs && pinGlobal && pinSaved);

    // Markers only change with the hotel list (not on every selection), so the map stays smooth.
    const markers = useMemo(
      () =>
        hotels.map((h) => ({
          id: h.id,
          coordinates: { latitude: h.lat, longitude: h.lng },
          // no title on iPhone: a titled pin opens Apple's own place sheet over the app; the
          // app's floating hotel sheet shows the details instead
          ...(IOS ? null : { title: h.name, snippet: `${h.location}, ${h.country}` }),
          tintColor: colorFor(h),
          icon: iconFor(h),
        })),
      [hotels, colorFor, iconFor]
    );

    if (IOS) {
      const appleMapType =
        styleMode === 'hybrid'
          ? 'HYBRID'
          : styleMode === 'satellite'
            ? 'IMAGERY'
            : 'STANDARD';

      return (
        <AppleMaps.View
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={initialCamera}
          colorScheme={styleMode === 'standard' ? ('AUTOMATIC' as never) : ('DARK' as never)}
          // StayOdds pins once their pictures are loaded (a moment after opening); the stock tinted
          // pins until then
          markers={iconsReady ? [] : markers.map(({ icon: _i, ...m }) => m)}
          annotations={
            iconsReady
              ? markers.map(({ tintColor: _t, ...m }) => ({ ...m, anchor: { x: 0.5, y: 0.5 } }))
              : []
          }
          onMarkerClick={(m) => m.id && onSelect(m.id)}
          onAnnotationClick={(m) => m.id && onSelect(m.id)}
          // REALISTIC elevation enables Apple's 3D globe when zoomed out and 3D buildings zoomed in
          properties={{
            mapType: appleMapType as never,
            elevation: 'REALISTIC' as never,
            emphasis: 'AUTOMATIC' as never,
          }}
          uiSettings={{
            compassEnabled: false,
            scaleBarEnabled: false,
            myLocationButtonEnabled: false,
          }}
        />
      );
    }

    const googleMapType =
      styleMode === 'hybrid'
        ? 'HYBRID'
        : styleMode === 'satellite'
          ? 'SATELLITE'
          : 'NORMAL';

    return (
      <GoogleMaps.View
        ref={googleRef}
        style={StyleSheet.absoluteFill}
        cameraPosition={initialCamera}
        colorScheme={styleMode === 'standard' ? ('FOLLOW_SYSTEM' as never) : ('DARK' as never)}
        markers={markers.map(({ tintColor: _t, ...m }) => ({
          ...m,
          anchor: { x: 0.5, y: 0.5 },
          zIndex: m.id === selectedId ? 20 : 1,
        }))}
        onMarkerClick={(m) => m.id && onSelect(m.id)}
        properties={{
          mapType: googleMapType as never,
          isBuildingEnabled: true,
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
    );
  }
);
