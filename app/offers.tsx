import React from 'react';
import { withSimple } from '../components/SimplePages';
import { SimpleDeals } from '../components/SimplePagesMore';
import { UnchartedHubScreen } from '../components/UnchartedHubScreen';
import { dealsAsked } from './(tabs)/(deals)/deals';

// Unified sliding hub starting on Deals
export default withSimple('deals', () => <UnchartedHubScreen initialSection="deals" />, SimpleDeals, dealsAsked, true);
