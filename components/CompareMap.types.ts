import type { LatLng } from '../lib/roadTrip';

export type CompareMapHotel = LatLng & { id: string; name: string; brand?: string | null; pct?: number | null; color: string };
export type CompareMapPlace = LatLng & { id: string; name: string; bg: string; /** words and icon on it */ ink: string; icon?: string; /** its round picture only, no name (a narrow map) */ dot?: boolean; /** the miles, standing in the middle of a line */ mid?: { from: LatLng; to: LatLng } };
export type CompareMapProps = {
  hotels: CompareMapHotel[];
  places: CompareMapPlace[];
  /** a line from each hotel to the chosen place, in the hotel's colour */
  lines: { id: string; path: LatLng[]; color: string }[];
  /** what the camera fits */
  fit: LatLng[];
  isDark: boolean;
  coverTop?: number;
  /** a box floating over the map's foot */
  coverBottom?: number;
  /** or beside it, on an open phone or a tablet */
  coverLeft?: number;
  /** a shut Duo's side column, and the full-screen button */
  coverRight?: number;
  /** a tap on the empty map */
  onTap?: () => void;
  /** the card on the Compare page: aimed once at the hotels, then never moved, by hand or by code */
  still?: boolean;
  /** Make a widget's small and medium pictures: drawn larger, then shrunk to fit */
  tiny?: boolean;
};
