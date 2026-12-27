import React from 'react';
import { withSimple } from '../components/SimplePages';
import { SimpleDeals } from '../components/SimplePagesMore';
import { UnchartedHubScreen } from '../components/UnchartedHubScreen';
import { dealsAsked } from './(tabs)/(deals)/deals';

// The page itself: components/UnchartedHubScreen.tsx
export default withSimple('deals', () => <UnchartedHubScreen initialSection="deals" />, SimpleDeals, dealsAsked, true);
