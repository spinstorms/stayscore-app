import React from 'react';
import { withSimple } from '../components/SimplePages';
import { SimpleWatch } from '../components/SimplePagesMore';
import { UnchartedHubScreen } from '../components/UnchartedHubScreen';

// Unified sliding hub starting on Watch (Episodes & Shorts)
export default withSimple('watch', () => <UnchartedHubScreen initialSection="watch" />, SimpleWatch, undefined, true);
