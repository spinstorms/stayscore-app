import React from 'react';
import { TabStack } from '../../../components/TabStack';

// the map can open in this tab too: without this, Android, which loads the tabs before you open them, started on the map (30 Dec 2026)
export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  return <TabStack screen="index" title="StayOdds" transparentHeader tone="map" back="sand" scrollEdge="soft" map />;
}
