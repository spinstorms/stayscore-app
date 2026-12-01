import { fmtNum } from '../lib/format';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { cameraFor } from './map/types';

const IOS = process.env.EXPO_OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17;

export interface TripRouteMapProps {
  stops: Hotel[];
  totalNights: number;
  estimatedTotal: number | null;
  estimatedTotalLabel?: string | null;
  avgOdds: number | null;
  height?: number;
  fullBleed?: boolean;
  fillParent?: boolean;
  rightInset?: number;
  bottomInset?: number;
  searchPins?: Hotel[];
  focusHotel?: Hotel | null;
  onSelectStop?: (hotel: Hotel) => void;
  onSelectSearchPin?: (hotel: Hotel) => void;
  onOpenFullMap?: () => void;
}

export function TripRouteMap({
  stops,
  totalNights,
  estimatedTotal,
  estimatedTotalLabel,
  avgOdds,
  height = 240,
  fullBleed = false,
  fillParent = false,
  rightInset = 0,
  bottomInset = 34,
  searchPins = [],
  focusHotel = null,
  onSelectStop,
  onSelectSearchPin,
  onOpenFullMap,
}: TripRouteMapProps) {
  const { isDark } = useThemeColors();
  const appleRef = useRef<AppleMaps.MapView | null>(null);
  const googleRef = useRef<GoogleMaps.MapView | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const geoStops = useMemo(
    () =>
      stops.filter(
        (h) =>
          typeof h.lat === 'number' &&
          typeof h.lng === 'number' &&
          Number.isFinite(h.lat) &&
          Number.isFinite(h.lng)
      ),
    [stops]
  );

  const geoSearchPins = useMemo(() => {
    const stopIds = new Set(geoStops.map((h) => h.id));
    return searchPins
      .filter(
        (h) =>
          !stopIds.has(h.id) &&
          typeof h.lat === 'number' &&
          typeof h.lng === 'number' &&
          Number.isFinite(h.lat) &&
          Number.isFinite(h.lng)
      )
      .slice(0, 18);
  }, [searchPins, geoStops]);

  const bounds = useMemo(() => {
    const allPts = geoSearchPins.length ? [...geoSearchPins] : geoStops;
    if (!allPts.length) return { minLat: -10, maxLat: 45, minLng: -10, maxLng: 110 };
    const lats = allPts.map((h) => h.lat);
    const lngs = allPts.map((h) => h.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const padFactor = fullBleed ? 0.45 : 0.28;
    const padLat = Math.max(0.35, (maxLat - minLat) * padFactor);
    const padLng = Math.max(0.35, (maxLng - minLng) * padFactor);
    return {
      minLat: minLat - padLat,
      maxLat: maxLat + padLat,
      minLng: minLng - padLng,
      maxLng: maxLng + padLng,
    };
  }, [geoStops, geoSearchPins, fullBleed]);

  const camera = useMemo(() => {
    if (
      focusHotel &&
      typeof focusHotel.lat === 'number' &&
      typeof focusHotel.lng === 'number' &&
      Number.isFinite(focusHotel.lat) &&
      Number.isFinite(focusHotel.lng)
    ) {
      return {
        coordinates: { latitude: focusHotel.lat, longitude: focusHotel.lng },
        zoom: 12.5,
      };
    }
    const allPts = geoSearchPins.length ? geoSearchPins : geoStops;
    if (allPts.length === 1) {
      return {
        coordinates: { latitude: allPts[0].lat, longitude: allPts[0].lng },
        zoom: 11,
      };
    }
    return cameraFor(bounds);
  }, [geoStops, geoSearchPins, focusHotel, bounds]);

  const stopKey = `${geoStops.map((h) => h.id).join(',')}|${geoSearchPins.map((h) => h.id).join(',')}|${focusHotel?.id || ''}`;

  useEffect(() => {
    if ((!geoStops.length && !geoSearchPins.length && !focusHotel) || !mountedRef.current) return;
    try {
      if (IOS) {
        Promise.resolve(appleRef.current?.setCameraPosition(camera)).catch(() => {});
      } else {
        Promise.resolve(googleRef.current?.setCameraPosition({ ...camera, duration: 550 })).catch(() => {});
      }
    } catch {
      // Ignore native view tag race on unmount
    }
  }, [stopKey, camera, geoStops.length, geoSearchPins.length, focusHotel]);

  const polylineCoords = useMemo(
    () => geoStops.map((h) => ({ latitude: h.lat, longitude: h.lng })),
    [geoStops]
  );

  const sc = {
    border: isDark ? '#342B24' : '#F2D7C3',
    pillBg: isDark ? 'rgba(31, 27, 24, 0.94)' : 'rgba(255, 239, 228, 0.95)',
    btnBg: isDark ? '#2B2521' : '#FFFFFF',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    deep: isDark ? '#FF7A47' : '#C2410C',
    orange: '#E8501A',
  };

  if (!geoStops.length && !fillParent) return null;

  const summaryBits = [
    `${stops.length} ${stops.length === 1 ? 'Stop' : 'Stops'}`,
    `${totalNights} ${totalNights === 1 ? 'Night' : 'Nights'}`,
    estimatedTotalLabel
      ? `Est. ${estimatedTotalLabel}`
      : estimatedTotal != null && estimatedTotal > 0
        ? `Est. $${fmtNum(estimatedTotal)}`
        : null,
    avgOdds != null ? `${avgOdds}% Avg` : null,
  ].filter(Boolean);

  return (
    <View
      style={[
        styles.wrap,
        fillParent ? StyleSheet.absoluteFill : { height },
        { borderColor: sc.border },
        (fullBleed || fillParent) && { borderRadius: 0, borderWidth: 0 },
      ]}
    >
      {IOS ? (
        <AppleMaps.View
          ref={appleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={camera}
          colorScheme={'LIGHT' as never}
          markers={[]}
          annotations={[
            ...geoStops.map((h, i) => ({
              id: h.id,
              coordinates: { latitude: h.lat, longitude: h.lng },
              text: String(i + 1),
              backgroundColor: '#E8501A',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
            ...geoSearchPins.map((h) => ({
              id: `search:${h.id}`,
              coordinates: { latitude: h.lat, longitude: h.lng },
              text: '+',
              backgroundColor: '#0F766E',
              textColor: '#FFFFFF',
              anchor: { x: 0.5, y: 0.5 },
            })),
          ]}
          polylines={
            polylineCoords.length >= 2
              ? [
                  {
                    id: 'trip-route',
                    coordinates: polylineCoords,
                    color: '#E8501A',
                    width: 3.5,
                  },
                ]
              : []
          }
          onAnnotationClick={(a) => {
            if (typeof a.id === 'string' && a.id.startsWith('search:')) {
              const rawId = a.id.slice(7);
              const found = geoSearchPins.find((h) => h.id === rawId);
              if (found && onSelectSearchPin) {
                lightImpact();
                onSelectSearchPin(found);
              }
              return;
            }
            const found = geoStops.find((h) => h.id === a.id);
            if (found && onSelectStop) {
              lightImpact();
              onSelectStop(found);
            }
          }}
          properties={{
            mapType: (fullBleed || fillParent ? 'HYBRID' : 'STANDARD') as never,
            elevation: 'REALISTIC' as never,
          }}
          uiSettings={{
            compassEnabled: false,
            scaleBarEnabled: false,
            myLocationButtonEnabled: false,
            togglePitchEnabled: false,
          }}
        />
      ) : (
        <GoogleMaps.View
          ref={googleRef}
          style={StyleSheet.absoluteFill}
          cameraPosition={camera}
          colorScheme={isDark ? ('DARK' as never) : ('LIGHT' as never)}
          markers={geoStops.map((h, i) => ({
            id: h.id,
            coordinates: { latitude: h.lat, longitude: h.lng },
            title: `Stop ${i + 1}: ${h.name}`,
            snippet: `${h.location}, ${h.country}`,
            anchor: { x: 0.5, y: 0.5 },
            zIndex: 20 + i,
          }))}
          polylines={
            polylineCoords.length >= 2
              ? [
                  {
                    id: 'trip-route',
                    coordinates: polylineCoords,
                    color: '#E8501A',
                    width: 6,
                    geodesic: true,
                  },
                ]
              : []
          }
          onMarkerClick={(m) => {
            const found = geoStops.find((h) => h.id === m.id);
            if (found && onSelectStop) {
              lightImpact();
              onSelectStop(found);
            }
          }}
          properties={{ mapType: 'NORMAL' as never }}
          uiSettings={{
            compassEnabled: false,
            mapToolbarEnabled: false,
            zoomControlsEnabled: false,
          }}
        />
      )}

      {onOpenFullMap ? (
        <Pressable
          onPress={() => {
            lightImpact();
            onOpenFullMap();
          }}
          style={[
            styles.fullMapBtn,
            { backgroundColor: sc.btnBg, borderColor: sc.border },
            fullBleed
              ? { top: undefined, bottom: bottomInset, right: 14 + rightInset }
              : null,
          ]}
        >
          <Text style={[styles.fullMapText, { color: sc.ink }]}>Full Map →</Text>
        </Pressable>
      ) : null}

      {!fullBleed ? (
        <View style={[styles.summaryStrip, { backgroundColor: sc.pillBg, borderColor: sc.border }]}>
          <Text style={[styles.summaryText, { color: sc.ink }]} numberOfLines={1}>
            {summaryBits.join(' · ')}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  fullMapBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  fullMapText: {
    fontSize: 12,
    fontWeight: '800',
  },
  summaryStrip: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  summaryText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
