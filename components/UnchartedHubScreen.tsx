import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { DealsScreen } from '../app/(tabs)/(deals)/deals';
import { HolidaysScreen } from '../app/(tabs)/(holidays)/holidays';
import { WatchScreen } from '../app/(tabs)/(watch)/watch';
import { routes } from '../lib/nav';

export type HubSection = 'watch' | 'deals' | 'holidays';

/**
 * Watch, Deals and Holidays opened over the tabs. They used to slide sideways between each other, with a button for each
 * in the header; now each is a page of its own with its own tabs (Oliver, 27 Dec 2026, the calmer full pages).
 */
export function UnchartedHubScreen({ initialSection }: { initialSection: HubSection | 'trips' }) {
  const router = useRouter();
  useEffect(() => {
    if (initialSection === 'trips') router.replace(routes.trips() as never);
  }, [initialSection, router]);
  if (initialSection === 'watch') return <WatchScreen embedded />;
  if (initialSection === 'deals') return <DealsScreen embedded />;
  if (initialSection === 'holidays') return <HolidaysScreen embedded />;
  return <View style={{ flex: 1 }} />;
}
