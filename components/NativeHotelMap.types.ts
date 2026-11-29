import type { Hotel } from '../lib/types';

export type MapStyleMode = 'hybrid' | 'satellite' | 'standard';

export interface MapCameraRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface NativeHotelMapRef {
  flyToRegion: (region: MapCameraRegion, durationMs?: number) => void;
  flyToHotel: (hotel: Hotel, durationMs?: number) => void;
}

export interface NativeHotelMapProps {
  hotels: Hotel[];
  selectedHotelId: string | null;
  shortlistSet: Set<string>;
  mapStyle: MapStyleMode;
  initialRegion: MapCameraRegion;
  onSelectHotel: (hotel: Hotel) => void;
}
