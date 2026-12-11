import type { LatLng } from '../lib/roadTrip';

export interface RoadTripMapHotel extends LatLng {
  id: string;
  name: string;
  brand?: string | null;
  pct: number | null;
}

export interface RoadTripMapProps {
  /** the driving line (already thinned for the map) */
  line: LatLng[];
  start: LatLng | null;
  finish: LatLng | null;
  stops: LatLng[];
  /** night stops on the road, numbered from 1 */
  nights: { n: number; at: LatLng; label: string }[];
  /** fly here (the chosen night); null shows the whole route */
  focus: LatLng | null;
  /** the chosen night's hotels, drawn as logo plates */
  hotels: RoadTripMapHotel[];
  isDark: boolean;
  /** points of the map's lower edge covered by our own panel */
  coverBottom?: number;
  onPressNight?: (n: number) => void;
  onPressHotel?: (id: string) => void;
}
