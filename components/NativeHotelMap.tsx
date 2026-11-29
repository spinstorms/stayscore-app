import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, type MapType } from 'react-native-maps';
import { isVisitedProperty } from '../lib/scoring';
import { Colors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import type {
  MapCameraRegion,
  MapStyleMode,
  NativeHotelMapProps,
  NativeHotelMapRef,
} from './NativeHotelMap.types';

function resolveNativeMapType(mode: MapStyleMode): MapType {
  if (mode === 'hybrid') {
    return Platform.OS === 'ios' ? 'hybridFlyover' : 'hybrid';
  }
  if (mode === 'satellite') {
    return Platform.OS === 'ios' ? 'satelliteFlyover' : 'satellite';
  }
  return 'standard';
}

export const NativeHotelMap = forwardRef<NativeHotelMapRef, NativeHotelMapProps>(
  function NativeHotelMap(
    { hotels, selectedHotelId, shortlistSet, mapStyle, initialRegion, onSelectHotel },
    ref
  ) {
    const mapRef = useRef<MapView | null>(null);

    useImperativeHandle(ref, () => ({
      flyToRegion(region: MapCameraRegion, durationMs = 750) {
        mapRef.current?.animateToRegion(region, durationMs);
      },
      flyToHotel(hotel: Hotel, durationMs = 850) {
        if (Platform.OS === 'ios') {
          mapRef.current?.animateCamera(
            {
              center: { latitude: hotel.lat, longitude: hotel.lng },
              pitch: 42,
              altitude: 1200,
              heading: 0,
            },
            { duration: durationMs }
          );
        } else {
          mapRef.current?.animateCamera(
            {
              center: { latitude: hotel.lat, longitude: hotel.lng },
              pitch: 38,
              zoom: 16,
              heading: 0,
            },
            { duration: durationMs }
          );
        }
      },
    }));

    return (
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        mapType={resolveNativeMapType(mapStyle)}
        userInterfaceStyle="dark"
        showsBuildings
        showsCompass={false}
        showsScale={false}
        showsIndoors={false}
        showsPointsOfInterests
        rotateEnabled
        pitchEnabled
        toolbarEnabled={false}
      >
        {hotels.map((hotel) => {
          const isSelected = hotel.id === selectedHotelId;
          const isSaved = shortlistSet.has(hotel.id);
          const isVisited = isVisitedProperty(hotel);
          const hasAward = (hotel.officialAwards || []).length > 0;

          const pinBg = isSelected
            ? '#9333EA'
            : isSaved
              ? '#F43F5E'
              : isVisited
                ? Colors.accent
                : '#14B8A6';

          return (
            <Marker
              key={hotel.id}
              identifier={hotel.id}
              coordinate={{ latitude: hotel.lat, longitude: hotel.lng }}
              onPress={() => onSelectHotel(hotel)}
              tracksViewChanges={isSelected}
              zIndex={isSelected ? 100 : isVisited ? 20 : 10}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <View style={styles.markerOuter} pointerEvents="none">
                <View
                  style={[
                    styles.pinCircle,
                    isSelected ? styles.pinCircleSelected : styles.pinCircleRegular,
                    {
                      backgroundColor: pinBg,
                      borderColor: isSelected
                        ? '#FFFFFF'
                        : hasAward
                          ? '#FDE047'
                          : 'rgba(255,255,255,0.85)',
                    },
                  ]}
                >
                  <Ionicons
                    name="bed"
                    size={isSelected ? 16 : 11}
                    color="#FFFFFF"
                  />
                </View>

                {isSelected ? (
                  <View style={styles.selectedPill}>
                    <Text style={styles.selectedPillText} numberOfLines={1}>
                      {hotel.name}
                    </Text>
                  </View>
                ) : null}
              </View>
            </Marker>
          );
        })}
      </MapView>
    );
  }
);

const styles = StyleSheet.create({
  markerOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.55,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  pinCircleRegular: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  pinCircleSelected: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2.5,
  },
  selectedPill: {
    marginTop: 4,
    maxWidth: 180,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 20, 30, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(192, 132, 252, 0.55)',
  },
  selectedPillText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
