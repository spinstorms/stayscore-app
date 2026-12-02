import type { Hotel } from '../../lib/types';

export type MapStyleMode = 'hybrid' | 'satellite' | 'standard';

export type PinKind = 'ours' | 'global' | 'saved';

export interface MapBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface MapCameraState {
  latitude: number;
  longitude: number;
  zoom: number;
  latitudeDelta?: number;
  longitudeDelta?: number;
}

export interface NativeHotelMapHandle {
  flyToBounds: (bounds: MapBounds) => void;
  flyToHotel: (hotel: Hotel, zoom?: number) => void;
  flyToCoordinates?: (latitude: number, longitude: number, zoom: number) => void;
}

export interface HotelMapProps {
  hotels: Hotel[];
  /** show the blue "you are here" dot (location permission already granted) */
  showUserLocation?: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  colorFor: (h: Hotel) => string;
  /** bounds of the chosen region, used for the starting camera */
  bounds: MapBounds;
  /** optional persisted camera state restored across fold/unfold transitions */
  initialCamera?: MapCameraState | null;
  /** called as the user pans/zooms so camera state can be preserved */
  onCameraMove?: (cam: MapCameraState) => void;
  /** StayOdds % score (0-100) for zoomed-in score-pill pins */
  scoreFor?: (h: Hotel) => number | null;
  /** map imagery style: hybrid (satellite + labels), satellite (imagery only), or standard streets */
  mapStyle?: MapStyleMode;
  /** legacy boolean alias for satellite/hybrid vs street */
  satellite?: boolean;
  /** which StayOdds pin to draw: our filmed stays (orange), every other hotel (teal), or saved (rose) */
  pinKind?: (h: Hotel) => PinKind;
}

export function cameraFor(b: MapBounds) {
  const lat = (b.minLat + b.maxLat) / 2;
  const lng = (b.minLng + b.maxLng) / 2;
  const span = Math.max(b.maxLat - b.minLat, (b.maxLng - b.minLng) / 2);
  // rough zoom from the region's size: world ~1.4, a country ~5, an island group ~7
  const zoom = Math.max(1.2, Math.min(9.5, Math.log2(360 / Math.max(span, 0.4)) - 0.4));
  return { coordinates: { latitude: lat, longitude: lng }, zoom };
}
