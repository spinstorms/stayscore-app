import type { GoogleMaps } from 'expo-maps';
import { forwardRef, type ComponentProps } from 'react';

/** Google maps are only in the Android app: see GoogleMap.native.tsx. */
export function GoogleMapsStarter() {
  return null;
}

export const GoogleMapView = forwardRef<GoogleMaps.MapView, ComponentProps<typeof GoogleMaps.View>>(function GoogleMapView() {
  return null;
});
