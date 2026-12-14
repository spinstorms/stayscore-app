import React from 'react';
import { UnchartedHubScreen } from '../components/UnchartedHubScreen';

// Unified sliding hub starting on Watch (Episodes & Shorts)
export default function VideosRoute() {
  return <UnchartedHubScreen initialSection="watch" />;
}
