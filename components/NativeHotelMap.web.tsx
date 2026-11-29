import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef, useImperativeHandle, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { isVisitedProperty } from '../lib/scoring';
import { Colors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import type {
  MapCameraRegion,
  NativeHotelMapProps,
  NativeHotelMapRef,
} from './NativeHotelMap.types';

/**
 * Web fallback for NativeHotelMap so `expo start --web` and static web exports
 * never attempt to bundle native-only react-native-maps modules.
 */
export const NativeHotelMap = forwardRef<NativeHotelMapRef, NativeHotelMapProps>(
  function NativeHotelMapWeb(
    { hotels, selectedHotelId, shortlistSet, initialRegion, onSelectHotel },
    ref
  ) {
    const [region, setRegion] = useState<MapCameraRegion>(initialRegion);
    const [canvasSize, setCanvasSize] = useState({ width: 900, height: 640 });

    useImperativeHandle(ref, () => ({
      flyToRegion(next: MapCameraRegion) {
        setRegion(next);
      },
      flyToHotel(hotel: Hotel) {
        setRegion({
          latitude: hotel.lat,
          longitude: hotel.lng,
          latitudeDelta: 8,
          longitudeDelta: 12,
        });
      },
    }));

    const onLayout = (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      if (width > 0 && height > 0) {
        setCanvasSize({ width, height });
      }
    };

    const minLat = region.latitude - region.latitudeDelta / 2;
    const maxLat = region.latitude + region.latitudeDelta / 2;
    const minLng = region.longitude - region.longitudeDelta / 2;
    const maxLng = region.longitude + region.longitudeDelta / 2;

    const project = (lat: number, lng: number) => {
      const padX = 28;
      const padY = 28;
      const w = Math.max(1, canvasSize.width - padX * 2);
      const h = Math.max(1, canvasSize.height - padY * 2);
      const xRatio = (lng - minLng) / Math.max(0.1, maxLng - minLng);
      const yRatio = (maxLat - lat) / Math.max(0.1, maxLat - minLat);
      return {
        x: padX + Math.max(0, Math.min(1, xRatio)) * w,
        y: padY + Math.max(0, Math.min(1, yRatio)) * h,
      };
    };

    return (
      <View style={styles.canvas} onLayout={onLayout}>
        {[0.2, 0.4, 0.6, 0.8].map((frac) => (
          <React.Fragment key={frac}>
            <View style={[styles.gridLineH, { top: `${frac * 100}%` }]} pointerEvents="none" />
            <View style={[styles.gridLineV, { left: `${frac * 100}%` }]} pointerEvents="none" />
          </React.Fragment>
        ))}

        {hotels.map((hotel) => {
          const pos = project(hotel.lat, hotel.lng);
          const isSelected = hotel.id === selectedHotelId;
          const isSaved = shortlistSet.has(hotel.id);
          const isVisited = isVisitedProperty(hotel);
          const size = isSelected ? 30 : 20;
          const bgColor = isSelected
            ? '#9333EA'
            : isSaved
              ? '#F43F5E'
              : isVisited
                ? Colors.accent
                : '#14B8A6';

          return (
            <Pressable
              key={hotel.id}
              onPress={() => onSelectHotel(hotel)}
              hitSlop={8}
              style={[
                styles.pin,
                {
                  left: pos.x - size / 2,
                  top: pos.y - size / 2,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: bgColor,
                  borderWidth: isSelected ? 2.5 : 1.5,
                  borderColor: isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.75)',
                  zIndex: isSelected ? 40 : isVisited ? 20 : 10,
                },
              ]}
            >
              <Ionicons name="bed" size={isSelected ? 14 : 10} color="#FFFFFF" />
            </Pressable>
          );
        })}

        <View style={styles.webHint} pointerEvents="none">
          <Text style={styles.webHintText}>
            3D Satellite Globe active on iOS (Apple Maps) & Android (Google Maps)
          </Text>
        </View>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  canvas: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#050B14',
    overflow: 'hidden',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  pin: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webHint: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  webHintText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
});
