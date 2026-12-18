import type { LatLng } from '../lib/roadTrip';

export type DirectionsMapProps = {
  from: LatLng | null;
  to: LatLng;
  /** the route line (empty while loading, or for transit) */
  line: LatLng[];
  /** the destination plate: a StayOdds hotel's id shows its brand logo */
  destId: string;
  destBrand?: string | null;
  destName: string;
  destPct?: number | null;
  /** dashed look for a walk */
  walking?: boolean;
  isDark: boolean;
  /** room the overlaid header covers at the top of the map */
  coverTop?: number;
  /** live directions: keep the map on this point (where you are now), close in, as you move */
  follow?: LatLng | null;
};
