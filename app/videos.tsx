import React from 'react';
import { withSimple } from '../components/SimplePages';
import { SimpleWatch } from '../components/SimplePagesMore';
import { UnchartedHubScreen } from '../components/UnchartedHubScreen';

// The page itself: components/UnchartedHubScreen.tsx
export default withSimple('watch', () => <UnchartedHubScreen initialSection="watch" />, SimpleWatch, undefined, true);
