import type { LatLng } from '../lib/roadTrip';

export type CompareMapHotel = LatLng & { id: string; name: string; brand?: string | null; pct?: number | null; color: string };
export type CompareMapPlace = LatLng & { id: string; name: string; bg: string; /** words and icon on it */ ink: string; icon?: string; /** its round picture only, no name (a narrow map) */ dot?: boolean };
export type CompareMapProps = {
  hotels: CompareMapHotel[];
  places: CompareMapPlace[];
  /** a line from each hotel to the chosen place, in the hotel's colour */
  lines: { id: string; path: LatLng[]; color: string }[];
  /** what the camera fits */
  fit: LatLng[];
  isDark: boolean;
  coverTop?: number;
  /** the card on the Compare page: aimed once at the hotels, then never moved, by hand or by code */
  still?: boolean;
};
